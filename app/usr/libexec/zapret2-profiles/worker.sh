#!/bin/sh
# The engine and the rule refresher are independently supervised by procd.
prepare() {
    local host
    strategy=${1%%|*}
    hosts=${1##*|}
    devices=${1#*|}; devices=${devices%|*}
    hostlist=
    for host in $hosts; do hostlist="${hostlist:+$hostlist,}^$host"; done
    blob="--blob=${tag}_google:@$SAMPLE"
    expected_args=
}
engine_command() {
    local mode
    mode=$1
    shift
    set -- "$@" --qnum="$queue" --user=daemon --fwmark=0x40000000 \
        --lua-init=@/opt/zapret2/lua/zapret-lib.lua \
        --lua-init=@/opt/zapret2/lua/zapret-antidpi.lua
    case "$strategy" in
        custom*" --lua-desync=circular"*) set -- "$@" "--lua-init=@$AUTO" ;;
    esac
    set -- "$@" "$blob" --filter-l3=ipv4 --filter-tcp=443 --filter-l7=tls \
        "--hostlist-domains=$hostlist"
    case "$strategy" in
        tv|split|disorder) set -- "$@" --payload=tls_client_hello ;;
    esac
    case "$strategy" in
        tv) set -- "$@" "--lua-desync=fake:blob=${tag}_google:tcp_seq=-10000:tcp_ack=-66000" \
            --lua-desync=multisplit:pos=1,midsld ;;
        split) set -- "$@" --lua-desync=multisplit:pos=1,midsld ;;
        disorder) set -- "$@" --lua-desync=multidisorder:pos=1,midsld ;;
        "custom "*)
            # Only strategy.awk output reaches here. No shell expansion or reparsing.
            # shellcheck disable=SC2086
            set -- "$@" ${strategy#custom } ;;
        *) return 1 ;;
    esac
    if [ "$mode" = print ]; then
        printf '%s\n' "$BIN" "$@"
    else
        exec "$BIN" "$@"
    fi
}
owner_ready() {
    local args
    engine_ready "$queue" || return 1
    # Only the expected arguments are constant for this watcher.
    [ -n "$expected_args" ] || expected_args=$(engine_command print) || return 1
    args=$(tr '\000' '\n' < "/proc/$queue_owner/cmdline") || return 1
    [ "$args" = "$expected_args" ]
}
# Only unambiguous active DHCPv4 leases. A conflicting neighbor disqualifies a lease.
clients() {
    [ -r "$LEASES" ] || return 1
    # Take one neighbor snapshot for all devices. Count even short-lived
    # claims when rejecting ambiguous addresses, but never select those leases.
    ip -4 neigh show 2>/dev/null | awk -v list="$devices" -v now="${EPOCHSECONDS:-$(date +%s)}" '
        BEGIN { n=split(list, selected, " "); for(i=1;i<=n;i++) wanted[selected[i]]=1 }
        FILENAME=="-" {
            for(i=1;i<NF;i++) if($i=="lladdr") {
                m=tolower($(i+1))
                if (peer[$1] && peer[$1]!=m) conflict[$1]=1
                peer[$1]=m
            }
            next
        }
        $1~/^[0-9]+$/ && ($1==0 || $1>now) &&
        $3~/^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$/ {
            split($3,a,".")
            for(i=1;i<=4;i++) if (a[i]>255 || a[i]~/^0[0-9]/) next
            if(a[1]<1 || a[1]==127 || a[1]>=224) next
            mac=tolower($2); count[$3]++; bymac[mac]++
            if(($1==0 || $1>now+90) && mac in wanted) lease[mac]=$3
        }
        END {
            for(i=1;i<=n;i++) {
                mac=selected[i]; ip=lease[mac]
                if(ip && count[ip]==1 && bymac[mac]==1 && !conflict[ip] && (!peer[ip] || peer[ip]==mac)) {
                    printf "%s%s",sep,ip; sep=", "
                }
            }
        }
    ' - "$LEASES"
}
# Wait in the parent shell so TERM can interrupt a slow resolver. Child
# lookups never inherit the lock. Only the parent can install firewall rules.
resolve_hosts() {
    local h pending pid
    : > "$answers" || return 1
    pending=
    for h in $hosts; do
        (exec 9>&-; nslookup -type=A "$h" 127.0.0.1) >> "$answers" 2>/dev/null &
        pid=$!
        if [ -n "$pending" ]; then
            wait "$pending" || :
            wait "$pid" || :
            pending=
        else
            pending=$pid
        fi
    done
    if [ -n "$pending" ]; then wait "$pending" || :; fi
}
addresses() {
    LC_ALL=C sort -u "$answers" | awk '$1=="Address:" && $2~/^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$/ {
        split($2,a,".")
        if(a[1]<1 || a[1]>=224 || a[2]>255 || a[3]>255 || a[4]>255 ||
           a[1]==10 || a[1]==127 || (a[1]==192 && a[2]==168) ||
           (a[1]==172 && a[2]>=16 && a[2]<=31) || (a[1]==100 && a[2]>=64 && a[2]<=127) ||
           (a[1]==169 && a[2]==254) || (a[1]==198 && (a[2]==18 || a[2]==19))) next
        if (!seen[$2]++) {
            printf "%s%s",sep,$2; sep=", "
            if (++n==128) exit
        }
    }'
}
rules() {
    cat <<EOF
create set inet zapret2 $src { type ipv4_addr; flags timeout; timeout 90s; comment "$tag"; }
create set inet zapret2 $dst { type ipv4_addr; flags timeout; timeout 90s; comment "$tag"; }
insert rule inet zapret2 postnat meta nfproto ipv4 tcp dport 443 ct original ip saddr @$src ct original ip daddr @$dst ct original packets 1-20 counter meta mark set meta mark | 0x20000000 ct mark set ct mark | 0x40000000 queue flags bypass to $queue comment "${tag}_out"
insert rule inet zapret2 prenat meta nfproto ipv4 tcp sport 443 ct original ip saddr @$src ct original ip daddr @$dst ct reply packets 1-10 counter ct mark set ct mark | 0x40000000 queue flags bypass to $queue comment "${tag}_in"
EOF
}
deletions() {
    local item handle name chain
    for item in $fw; do
        case "$item" in
            "${tag}_out:"*) chain=postnat ;;
            "${tag}_in:"*) chain=prenat ;;
            *) continue ;;
        esac
        handle=${item#*:}
        echo "delete rule inet zapret2 $chain handle ${handle%:*}"
    done
    for name in "$src" "$dst"; do
        case "$fw" in *" $name "*) echo "delete set inet zapret2 $name" ;; esac
    done
}
cleanup() {
    local batch
    case "$fw" in *" ${tag}_"*) ;; *) return 0 ;; esac
    batch=$(deletions)
    [ -z "$batch" ] || printf '%s\n' "$batch" | nft -f -
}
active() {
    local item inbound=0 outbound=0
    case "$fw" in *" $src "*) ;; *) return 1 ;; esac
    case "$fw" in *" $dst "*) ;; *) return 1 ;; esac
    for item in $fw; do
        case "$item" in
            "${tag}_out:"*) outbound=$((outbound+1)); packets=${item##*:} ;;
            "${tag}_in:"*) inbound=$((inbound+1)) ;;
        esac
    done
    [ "$inbound" = 1 ] && [ "$outbound" = 1 ]
}
report() {
    printf '%s\n' "$*" > "$STATE/$slot.tmp" && mv "$STATE/$slot.tmp" "$STATE/$slot"
}
suspend_rules() {
    local previous
    cleanup || { report firewall; return; }
    # Inactive states have no expiry. Avoid rewriting the same state every tick.
    if [ -r "$STATE/$slot" ] && read -r previous < "$STATE/$slot" && [ "$previous" = "$1" ]; then return 0; fi
    report "$1"
}
refresh() {
    local client_ips remote_ips setup=
    snapshot
    if ! main_ready; then suspend_rules base; return; fi
    if ! owner_ready; then suspend_rules queue; return; fi
    if [ ! -s "$LEASES" ]; then suspend_rules lease; return; fi
    client_ips=$(clients)
    if [ -z "$client_ips" ]; then suspend_rules lease; return; fi
    resolve_hosts || { suspend_rules dns; return; }
    remote_ips=$(addresses)
    # Recheck dependencies after DNS. Never reuse stale handles for deletion.
    snapshot
    if [ -z "$remote_ips" ]; then suspend_rules dns; return; fi
    if ! owner_ready || ! main_ready; then suspend_rules waiting; return; fi
    client_ips=$(clients)
    if [ -z "$client_ips" ]; then suspend_rules lease; return; fi
    # Submit one atomic batch. Steady refreshes only replace the two sets.
    if ! active; then
        setup=$(deletions; rules) || { report firewall; return; }
    fi
    nft -f - <<EOF || { report firewall; return; }
$setup
flush set inet zapret2 $src
flush set inet zapret2 $dst
add element inet zapret2 $src { $client_ips }
add element inet zapret2 $dst { $remote_ips }
EOF
    local stamp client_count
    stamp=0
    if [ -r /proc/uptime ]; then read -r stamp _ < /proc/uptime; fi
    set -- $client_ips
    client_count=$#
    set -- $remote_ips
    report "active $client_count $# ${stamp%.*}"
}
# A private FIFO lets BusyBox ash wait without a resident sleep process.
# Unlink it immediately. No other service needs a path to the timer.
open_timer() {
    local fifo
    command -v mkfifo >/dev/null 2>&1 || return 1
    fifo="$STATE/$slot.timer"
    if [ -p "$fifo" ]; then rm -f "$fifo"; fi
    mkfifo "$fifo" || return 1
    exec 8<>"$fifo"
    rm -f "$fifo"
}
pause_watch() {
    local before after
    if [ "$timer" = 1 ]; then
        read -r before _ < /proc/uptime
        read -r -t 30 _ <&8 || :
        read -r after _ < /proc/uptime
        # An unsupported timeout must never turn into a tight polling loop.
        if [ "$((${after%.*} - ${before%.*}))" -ge 29 ]; then return; fi
        timer=0
    fi
    (exec 9>&-; exec sleep 30) &
    wait $!
}
watch() {
    umask 077
    mkdir -p "$STATE" || exit 1
    exec 9>"$STATE/$slot.lock"
    flock -n 9 || exit 1
    trap 'exit 0' TERM INT HUP
    timer=0
    if open_timer; then timer=1; fi
    answers="$STATE/$slot.answers"
    trap 'snapshot; cleanup; rm -f "$STATE/$slot" "$STATE/$slot.tmp" "$answers"' EXIT
    snapshot
    cleanup || exit 1
    # Give the paired engine a moment to bind its queue on first start.
    sleep 1
    while :; do
        refresh
        pause_watch
    done
}
