#!/bin/sh
# No network or root access. Data and nft output are synthetic.
set -e
cd "$(dirname "$0")/../app/usr/libexec/zapret2-profiles"
. ./common.sh
. ./worker.sh
COMPILER=./strategy.awk
tmp=$(mktemp -d)
trap 'rm -f "$tmp/leases" "$tmp/queues" "$tmp/1" "$tmp/batch" "$tmp/answers" "$tmp/reads"; rmdir "$tmp"' EXIT
STATE=$tmp
answers=$tmp/answers
LEASES=$tmp/leases
QUEUES=$tmp/queues
fail() { echo "Failed $*" >&2; exit 1; }
equal() { [ "$1" = "$2" ] || fail "expected [$2], got [$1]"; }
reject() { if "$@"; then fail "unexpected success for $*"; fi; }

a=02:00:00:00:00:01
b=02:00:00:00:00:02
d='www.youtube.com youtube.com i.ytimg.com'
s=tv
testmac=$a
second=0
exec_setting() {
    case "$1" in
        main.enabled) echo 1 ;;
        rules.devices1) printf '%s\n' "$testmac" ;;
        rules.devices2) echo "$a" ;;
        rules.strategy*) echo "$s" ;;
        rules.custom*) printf '%s\n' "$custom" ;;
        rules.domains*) printf '%s\n' "$d" ;;
        rules.enabled1) echo 1 ;;
        rules.enabled2) echo "$second" ;;
        *) echo 0 ;;
    esac
}
load_profiles
select_slot 1
reject select_slot '1; echo bad'
select_profile 1
equal "$spec" "tv|$a|$d"
reject select_profile 2
equal "$spec" ''
reject select_profile 9
equal "$spec" ''
second=1; load_profiles; reject select_profile 1; reject select_profile 2; second=0
for testmac in '' '*' '01:00:00:00:00:01' '00:00:00:00:00:00' "invalid $a" 'ab:cd:ef'; do
    reject profile 1
done
testmac="$a $b"
s='--foo'; reject profile 1; s=tv
for d in '' '   ' 'host' '127.0.0.1' 'a;id.example' '-a.com' 'a..com' 'a.com.' '*.example.org' 'a+b.org' \
    'one.org\ntwo.org' 'one.org\x20two.org' 'a.com |bad' \
    'example.org|b' 'a.co b.co c.co d.co e.co f.co g.co h.co i.co'; do
    reject profile 1
done
load_profiles
reject select_profile 1
equal "$spec" ''
d='EXAMPLE.ORG
example.org other.org'
testmac="$a $a
$b"
load_profiles
select_profile 1
equal "$spec" "tv|$a $b|example.org other.org"
testmac="$a $b"
d='www.youtube.com youtube.com i.ytimg.com'
load_profiles
select_profile 1
prepare "$spec"
equal "$hostlist" '^www.youtube.com,^youtube.com,^i.ytimg.com'
expected_args='stale'
prepare "split|$a|example.org"
equal "$hostlist" '^example.org'
equal "$expected_args" ''
select_profile 1
prepare "$spec"
args=$(BIN=/bin/echo; engine_command run --dry-run)
case "$args" in
    *'--qnum=302'*'--hostlist-domains=^www.youtube.com,^youtube.com,^i.ytimg.com'*'--lua-desync=fake:blob=z2p1_google:tcp_seq=-10000:tcp_ack=-66000 --lua-desync=multisplit:pos=1,midsld') ;;
    *) fail "unexpected TV preset" ;;
esac
# An editable copy of the bundled TV strategy compiles to the same argv.
s=custom
custom='# Living room
--filter-tcp=443
--filter-l7=tls <HOSTLIST>
--lua-desync=fake:blob=z2p_google:tcp_seq=-10000:tcp_ack=-66000
--lua-desync=multisplit:pos=1,midsld  # split'
load_profiles
select_profile 1
prepare "$spec"
equal "$(BIN=/bin/echo; engine_command run --dry-run)" "$args"
# The literal command substitution is intentionally untrusted input.
# shellcheck disable=SC2016
for bad in '--new' '--qnum=300' '--hostlist-domains=example.org' '--lua-init=@evil' \
    '--payload=all' '--lua-desync=luaexec:code=1' '--lua-desync=fake:blob=@file' \
    '--lua-desync=multisplit:pos=1|x' '--lua-desync=multisplit:pos=$(id)' \
    '--lua-desync=multisplit:pos=*' '--lua-desync=multisplit --user=root'; do
    custom="--lua-desync=multisplit
$bad"
    reject profile 1
done
custom='--in-range=-d1000
--out-range=-d1000
--lua-desync=circular:fails=1:time=300:retrans=3:nld=2
--payload=tls_client_hello
--lua-desync=multidisorder:pos=1,midsld:strategy=1
--lua-desync=multisplit:pos=midsld+2:strategy=2'
AUTO="$tmp/missing"
load_profiles
code=0
select_profile 1 || code=$?
equal "$code" 4
AUTO="$LEASES"
: > "$AUTO"
select_profile 1
prepare "$spec"
compiled=$(engine_command print)
printf '%s\n' "$compiled" | grep -Fx -e "--lua-init=@$AUTO" >/dev/null
equal "$(printf '%s\n' "$compiled" | tail -n 6)" "$custom"
second=1; load_profiles; reject select_profile 1; reject select_profile 2; second=0
s=tv
load_profiles
select_profile 1
prepare "$spec"
ip() { echo "192.0.2.3 dev br-lan lladdr $a REACHABLE"; }
now=$(date +%s)
printf '%s %s 192.0.2.1 SOON *\n' "$((now+60))" "$a" >"$LEASES"
printf '%s %s 192.0.2.2 FRESH *\n' "$((now+600))" "$b" >>"$LEASES"
equal "$(clients)" '192.0.2.2'
echo "0 $a 192.0.2.1 TV *" >"$LEASES"
echo "1 $b 192.0.2.2 EXPIRED *" >>"$LEASES"
echo "0 $b 192.0.2.3 WRONG *" >>"$LEASES"
equal "$(clients)" '192.0.2.1'
echo "$(( $(date +%s) + 60 )) 02:00:00:00:00:08 192.0.2.1 CONFLICT *" >>"$LEASES"
equal "$(clients)" ''
echo "0 $a 192.0.2.1 TV *" >"$LEASES"
echo "0 $a 192.0.2.4 AMBIGUOUS *" >>"$LEASES"
equal "$(clients)" ''
echo "0 $b 192.0.2.5 SECOND *" >"$LEASES"
echo "0 $a 192.0.2.6 TV *" >>"$LEASES"
equal "$(clients)" '192.0.2.6, 192.0.2.5'
nslookup() { printf 'Address: %s\n' 10.1.1.1 ::1 0.0.0.0 169.254.0.1 127.0.0.1 \
    192.168.10.1 172.31.0.1 100.64.5.3 999.0.0.1 198.51.100.11 198.51.100.11; }
resolve_hosts
equal "$(addresses)" 198.51.100.11
# Deduplicate replies even when the resolver adds different text after the IP.
printf 'Address: 198.51.100.12\nAddress: 198.51.100.11 extra\n' >> "$answers"
equal "$(addresses)" '198.51.100.11, 198.51.100.12'
awk 'BEGIN { for (i=1;i<=140;i++) print "Address: 198.51.100." i }' > "$answers"
equal "$(addresses | awk -F ', ' '{print NF}')" 128
port=443
out_handle=27
nft() {
    case "$*" in
        '-at list table inet zapret2')
            echo read >> "$tmp/reads"
            cat <<EOF
table inet zapret2 {
    set z2p1_src4 {
        comment "unrelated"
    }
    chain postnat {
        meta nfproto ipv4 tcp dport 443 ct original ip saddr @z2p1_src4 ct original ip daddr @z2p1_dst4 ct original packets 1-20 counter packets 34 bytes 512 queue flags bypass to 302 comment "z2p1_out" # handle $out_handle
        meta nfproto ipv4 tcp dport 443 ct original ip saddr @z2p2_src4 ct original ip daddr @z2p2_dst4 queue flags bypass to 303 comment "z2p2_out" # handle 28
        meta nfproto ipv4 tcp dport { 80, $port } counter packets 443 bytes 64000 queue flags bypass to 300 # handle 29
    }
    chain prenat {
        meta nfproto ipv4 tcp sport 443 queue flags bypass to 300 # handle 30
    }
}
EOF
            ;;
        '-f -') cat > "$tmp/batch" ;;
        *) return 1 ;;
    esac
}
snapshot
case "$fw" in *' main '*) ;; *) fail "queue 300 not found" ;; esac
case "$fw" in *' z2p1_out:27:34 '*) ;; *) fail "bad handle or packet count" ;; esac
equal "$(deletions)" 'delete rule inet zapret2 postnat handle 27'
port=8443; snapshot
case "$fw" in *' main '*) fail '8443 accepted as 443' ;; esac
port=443
printf '300 123\n302 456\n' > "$QUEUES"
find_queue 300; equal "$queue_owner" 123
find_queue 302; equal "$queue_owner" 456
printf '302 bad\n' > "$QUEUES"
reject find_queue 302; equal "$queue_owner" ''
printf '  302  789  0 2\n' > "$QUEUES"
find_queue 302; equal "$queue_owner" 789
: > "$QUEUES"
reject find_queue 302; equal "$queue_owner" ''
refresh
equal "$(cat "$STATE/1")" base
main_ready() { return 0; }
owner_ready() { return 1; }
refresh
equal "$(cat "$STATE/1")" queue
owner_ready() { return 0; }
: > "$tmp/reads"
refresh
equal "$(awk 'END {print NR}' "$tmp/reads")" 2
grep -Eq '^active 2 1 [0-9]+$' "$STATE/1"
grep -q 'ct original ip saddr @z2p1_src4 ct original ip daddr @z2p1_dst4' "$tmp/batch"
grep -q 'z2p1_src4 { 192.0.2.6, 192.0.2.5 }' "$tmp/batch"
# A steady refresh must leave rule handles, counters and the other slots alone.
(
    snapshot() { fw=' main z2p1_src4 z2p1_dst4 z2p1_in:22:0 z2p1_out:23:3 z2p2_src4 '; }
    refresh
    equal "$(sed '/^$/d' "$tmp/batch")" 'flush set inet zapret2 z2p1_src4
flush set inet zapret2 z2p1_dst4
add element inet zapret2 z2p1_src4 { 192.0.2.6, 192.0.2.5 }
add element inet zapret2 z2p1_dst4 { 198.51.100.11 }'
)
: > "$LEASES"
echo unqueried > "$answers"
(
    clients() { echo unexpected > "$answers"; }
    refresh
)
equal "$(cat "$answers")" unqueried
equal "$(cat "$STATE/1")" lease
# An unchanged inactive state skips the write, but still removes stale rules.
out_handle=41
(
    report() { fail "redundant inactive state update"; }
    refresh
    equal "$(cat "$tmp/batch")" 'delete rule inet zapret2 postnat handle 41'
)
echo "0 $a 192.0.2.1 TV *" > "$LEASES"
nslookup() { return 1; }
refresh
equal "$(cat "$STATE/1")" dns
# A slow DNS answer cannot authorize queuing for a stale device or a new worker.
# Only this slot's latest handle may be removed, even after a firewall reload.
resolve_hosts() {
    echo 'Address: 198.51.100.11' > "$answers"
    out_handle=$((out_handle + 10))
    case "$lost" in
        lease) : > "$LEASES" ;;
        queue) queue_ok=0 ;;
    esac
}
owner_ready() { [ "$queue_ok" = 1 ]; }
queue_ok=1
for lost in lease queue; do
    echo "0 $a 192.0.2.1 TV *" >"$LEASES"
    : > "$tmp/batch"
    refresh
    if [ "$lost" = lease ]; then expected=lease; else expected=waiting; fi
    equal "$(cat "$STATE/1")" "$expected"
    equal "$(cat "$tmp/batch")" "delete rule inet zapret2 postnat handle $out_handle"
done
echo 'Input, selectors, preset, ownership and fallback checks passed'
