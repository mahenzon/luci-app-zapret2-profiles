#!/bin/sh
# No network or root access. Data and nft output are synthetic.
set -e
cd "$(dirname "$0")/../app/usr/libexec/zapret2-profiles"
. ./common.sh
. ./worker.sh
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
setting() {
    case "$1" in
        main.enabled) echo 1 ;;
        rules.devices1) echo "$testmac" ;;
        rules.devices2) echo "$a" ;;
        rules.strategy*) echo "$s" ;;
        rules.domains*) echo "$d" ;;
        rules.enabled1) echo 1 ;;
        rules.enabled2) echo "$second" ;;
        *) echo 0 ;;
    esac
}
load_profiles
select_slot 1
reject select_slot '1; echo bad'
equal "$(unique_profile 1)" "tv|$a|$d"
second=1; load_profiles; reject unique_profile 1; reject unique_profile 2; second=0
for testmac in '' '*' '01:00:00:00:00:01' '00:00:00:00:00:00' "invalid $a" 'ab:cd:ef'; do
    reject profile 1
done
testmac="$a $b"
s='--foo'; reject profile 1; s=tv
for d in 'host' '127.0.0.1' 'a;id.example' '-a.com' 'a..com' 'a.com.' '*.example.org' 'a+b.org' \
    'example.org|b' 'a.co b.co c.co d.co e.co f.co g.co h.co i.co'; do
    reject profile 1
done
d='www.youtube.com youtube.com i.ytimg.com'
load_profiles
prepare "$(unique_profile 1)"
equal "$hostlist" '^www.youtube.com,^youtube.com,^i.ytimg.com'
args=$(BIN=/bin/echo; engine_command run --dry-run)
case "$args" in
    *'--qnum=302'*'--hostlist-domains=^www.youtube.com,^youtube.com,^i.ytimg.com'*'--lua-desync=fake:blob=z2p1_google:tcp_seq=-10000:tcp_ack=-66000 --lua-desync=multisplit:pos=1,midsld') ;;
    *) fail "unexpected TV preset" ;;
esac
ip() { echo "192.0.2.3 dev br-lan lladdr $a REACHABLE"; }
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
equal "$(clients)" '192.0.2.5, 192.0.2.6'
nslookup() { printf 'Address: %s\n' 10.1.1.1 ::1 0.0.0.0 169.254.0.1 127.0.0.1 \
    192.168.10.1 172.31.0.1 100.64.5.3 999.0.0.1 198.51.100.11 198.51.100.11; }
resolve_hosts
equal "$(addresses)" 198.51.100.11
port=443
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
        meta nfproto ipv4 tcp dport 443 ct original ip saddr @z2p1_src4 ct original ip daddr @z2p1_dst4 ct original packets 1-20 counter packets 34 bytes 512 queue flags bypass to 302 comment "z2p1_out" # handle 27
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
equal "$(queue_pid 300)" 123
equal "$(queue_pid 302)" 456
: > "$QUEUES"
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
grep -q 'z2p1_src4 { 192.0.2.5, 192.0.2.6 }' "$tmp/batch"
: > "$LEASES"
echo unqueried > "$answers"
refresh
equal "$(cat "$answers")" unqueried
equal "$(cat "$STATE/1")" lease
echo "0 $a 192.0.2.1 TV *" > "$LEASES"
nslookup() { return 1; }
refresh
equal "$(cat "$STATE/1")" dns
echo 'Input, selectors, preset, ownership and fallback checks passed'
