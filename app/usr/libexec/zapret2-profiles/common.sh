#!/bin/sh
# Shared by the service and its read-only LuCI status command.
BIN=/opt/zapret2/nfq2/nfqws2
SAMPLE=/opt/zapret2/files/fake/tls_clienthello_www_google_com.bin
AUTO=/opt/zapret2/lua/zapret-auto.lua
COMPILER=/usr/libexec/zapret2-profiles/strategy.awk
QUEUES=/proc/net/netfilter/nfnetlink_queue
LEASES=/tmp/dhcp.leases
STATE=/var/run/zapret2-profiles
SLOTS="1 2 3"

# Absolute UCI paths read committed settings without pending CLI edits.
# Called only in a substitution or pipeline, where uci can replace the subshell.
exec_setting() { exec uci -q get "/etc/config/zapret2_profiles.$1"; }
files_ready() {
    [ -x "$BIN" ] && [ -r "$SAMPLE" ] && [ -r /opt/zapret2/lua/zapret-lib.lua ] &&
        [ -r /opt/zapret2/lua/zapret-antidpi.lua ] && command -v flock >/dev/null
}
# Read procfs directly on each check. Never carry a queue owner across DNS.
find_queue() {
    local number pid rest
    queue_owner=
    [ -r "$QUEUES" ] || return 1
    while read -r number pid rest; do
        [ "$number" = "$1" ] || continue
        case "$pid" in ''|*[!0-9]*) continue ;; esac
        queue_owner=$pid
        return 0
    done < "$QUEUES"
    return 1
}
engine_ready() {
    # ash compares the executable's device and inode without starting readlink.
    find_queue "$1" && [ "/proc/$queue_owner/exe" -ef "$BIN" ]
}
# Read the table once, omitting the potentially large upstream set contents.
# Only validated metadata leaves awk. Rule handles never come from UCI.
snapshot() {
    fw=$(nft -at list table inet zapret2 2>/dev/null | awk '
        function https(i, x) {
            if ($i!="{") return $i=="443"
            for (++i;i<=NF && $i!="}";i++) {
                x=$i; sub(/,$/,"",x)
                if (x=="443") return 1
            }
            return 0
        }
        $1=="chain" { chain=$2; setname=""; next }
        $1=="set" { setname=$2; chain=""; next }
        $1=="}" { chain=setname=""; next }
        setname~/^z2p[123]_(src|dst)4$/ && $1=="comment" && $2=="\""substr(setname,1,4)"\"" {
            printf " %s",setname
        }
        chain!="postnat" && chain!="prenat" { next }
        {
            out=chain=="postnat"; port=(out?"dport":"sport")
            if (!base[chain] && $0~/ queue (flags bypass )?to 300( |$)/) {
                for(i=1;i<=NF;i++)
                    if ($i=="ipv4" && $(i+1)=="tcp" && $(i+2)==port && https(i+3)) base[chain]=1
            }
            if (NF<5 || $(NF-1)!="handle" || $NF!~/^[0-9]+$/ || $(NF-4)!="comment") next
            label=$(NF-3)
            if (label!~/^"z2p[123]_(out|in)"$/) next
            tag=substr(label,2,4); key=tag (out?"_out":"_in")
            if (label!="\""key"\"" || !index($0,"ct original ip saddr @"tag"_src4 ct original ip daddr @"tag"_dst4 ") ||
                !index($0,"tcp "port" 443 ") || !index($0,"queue flags bypass to " (301+substr(tag,4,1)) " ")) next
            packets=0
            for(i=2;i<NF;i++)
                if ($(i-1)=="counter" && $i=="packets" && $(i+1)~/^[0-9]+$/) packets=$(i+1)
            printf " %s:%s:%s",key,$NF,packets
        }
        END {
            if (base["postnat"] && base["prenat"]) printf " main"
            print " "
        }')
}
main_ready() {
    case "$fw" in *" main "*) engine_ready 300 ;; *) return 1 ;; esac
}
# Serialize only normalized, bounded fields. Never interpret UCI as shell or Lua.
profile() {
    local slot strategy devices hosts selectors
    slot=$1
    strategy=$(exec_setting "rules.strategy$slot") || return 1
    case "$strategy" in
        tv|split|disorder) ;;
        custom)
            strategy=$(exec_setting "rules.custom$slot" | LC_ALL=C awk -v slot="$slot" -f "$COMPILER") || return 1 ;;
        *) return 1 ;;
    esac
    devices=$(exec_setting "rules.devices$slot") || return 1
    hosts=$(exec_setting "rules.domains$slot") || return 1
    # Validate both lists in one pass. ENVIRON keeps the raw values separate
    # and literal, including any backslashes in a malformed UCI entry.
    selectors=$(DEVICES="$devices" HOSTS="$hosts" awk 'BEGIN {
        n=split(ENVIRON["DEVICES"],items," ")
        if (!n) exit 1
        for(i=1;i<=n;i++) {
            v=tolower(items[i])
            if (split(v,a,":")!=6 || a[1]!~/^[0-9a-f][02468ace]$/ || v=="00:00:00:00:00:00") exit 1
            for (j=1;j<=6;j++) if (a[j]!~/^[0-9a-f][0-9a-f]$/) exit 1
            if (!seen[v]++) { if (++macs>16) exit 1; printf "%s%s",sep,v; sep=" " }
        }
        sep="|"
        n=split(ENVIRON["HOSTS"],items," ")
        if (!n) exit 1
        for(i=1;i<=n;i++) {
            v=tolower(items[i])
            k=split(v,a,".")
            if (k<2 || length(v)>253 || a[k]!~/[a-z]/) exit 1
            for(j=1;j<=k;j++)
                if (length(a[j])>63 || a[j]!~/^[a-z0-9-]+$/ || a[j]~/^-|-$/) exit 1
            if (!seen[v]++) { if (++domains>8) exit 1; printf "%s%s",sep,v; sep=" " }
        }
    }') || return 1
    compiled="$strategy|$selectors"
}

# Compile each enabled slot once per invocation, even when comparing all pairs.
read_slot() {
    [ "$(exec_setting "rules.enabled$1")" = 1 ] || { compiled=off; return; }
    profile "$1" || compiled=invalid
}
load_profiles() {
    local compiled
    enabled=$(exec_setting main.enabled)
    [ "$enabled" = 1 ] || return 0
    read_slot 1; profile1=$compiled
    read_slot 2; profile2=$compiled
    read_slot 3; profile3=$compiled
}
cached_profile() {
    case "$1" in
        1) cached=$profile1 ;;
        2) cached=$profile2 ;;
        3) cached=$profile3 ;;
        *) return 1 ;;
    esac
}

# Set spec in the caller only for a valid, non-conflicting slot.
select_profile() {
    local selected devices other mac rest cached
    spec=
    cached_profile "$1" || return 1
    selected=$cached
    case "$selected" in off) return 3 ;; invalid|'') return 1 ;; esac
    rest=${selected#*|}; devices=${rest%|*}
    for other in $SLOTS; do
        [ "$other" != "$1" ] || continue
        cached_profile "$other" || continue
        case "$cached" in off|invalid) continue ;; esac
        rest=${cached#*|}
        for mac in $devices; do
            case " ${rest%|*} " in *" $mac "*) return 2 ;; esac
        done
    done
    case "$selected" in
        custom*" --lua-desync=circular"*) [ -r "$AUTO" ] || return 4 ;;
    esac
    spec=$selected
}

select_slot() {
    case "$1" in 1|2|3) slot=$1 ;; *) return 1 ;; esac
    queue=$((301+slot))
    src=z2p${slot}_src4
    dst=z2p${slot}_dst4
    tag=z2p${slot}
}
