#!/bin/sh
# Destructive fixture for a disposable, offline OpenWrt container ONLY.
set -e
[ "$Z2P_DISPOSABLE_LAB" = yes ] && [ -f /engine.tar ] && [ -f /libs.tar ] &&
    [ ! -e /etc/config/zapret2_profiles ] &&
    [ ! -e /opt/zapret2 ] && [ ! -e /tmp/dhcp.leases ] &&
    [ ! -e /sys/class/net/br-lan ] && [ -z "$(nft list tables)" ] ||
    { echo "Requires a clean, offline disposable container" >&2; exit 1; }
mkdir -p /var/run/ubus /var/lock /var/opkg-lists /tmp/.uci /opt/zapret2
tar -C /usr/lib -xf /libs.tar
tar -C /opt/zapret2 -xf /engine.tar
ubusd >/tmp/ubus.log 2>&1 &
sleep 1
procd >/tmp/procd.log 2>&1 &
sleep 1
/etc/init.d/rpcd start
dnsmasq --no-resolv --no-hosts --no-poll --conf-file=/dev/null \
    --address=/youtube.com/198.51.100.15 --address=/example.org/198.51.100.16 \
    --address=/i.ytimg.com/198.51.100.17
/opt/zapret2/nfq2/nfqws2 --qnum=300 --user=daemon >/tmp/primary.log 2>&1 &
primary=$!
sleep 1
nft -f - <<'BATCH'
add table inet zapret2
add chain inet zapret2 postnat
add chain inet zapret2 prenat
add rule inet zapret2 postnat meta nfproto ipv4 tcp dport { 80, 443 } queue flags bypass to 300
add rule inet zapret2 prenat meta nfproto ipv4 tcp sport { 80, 443 } queue flags bypass to 300
BATCH
baseline=$(nft list table inet zapret2)
cat >/tmp/dhcp.leases <<'LEASES'
0 02:00:00:00:00:01 192.0.2.10 TV *
0 02:00:00:00:00:02 192.0.2.11 Laptop *
0 02:00:00:00:00:03 192.0.2.12 Other *
LEASES
check=/usr/libexec/zapret2-profiles/status
apply() {
    uci commit zapret2_profiles
    ubus call service event '{"type":"config.change","data":{"package":"zapret2_profiles"}}'
    sleep 4
    "$check"
}
unchanged() {
    [ "$(nft list table inet zapret2)" = "$baseline" ]
    [ "$(awk '{print $1, $2}' /proc/net/netfilter/nfnetlink_queue)" = "300 $primary" ]
}
opkg install /packages/*.ipk
"$check" | grep -Fx 'core ready'
"$check" | grep -Fx 'enabled 0'
unchanged
uci add_list zapret2_profiles.rules.devices1=02:00:00:00:00:01
apply
"$check" | grep -Fx '1 off'
unchanged
# A resolver that hangs must never keep the watcher alive or block the next one.
sh -c '
    lib=/usr/libexec/zapret2-profiles
    . "$lib/common.sh"
    . "$lib/worker.sh"
    select_slot 3
    prepare "tv|02:00:00:00:00:01|www.youtube.com youtube.com i.ytimg.com"
    owner_ready() { return 0; }
    nslookup() { echo yes >/tmp/dns-started; sleep 20; }
    watch
' &
watch_pid=$!
sleep 2
[ -s /tmp/dns-started ]
kill -TERM "$watch_pid"
sleep 1
if kill -0 "$watch_pid" 2>/dev/null; then echo 'Resolver blocked shutdown'; exit 1; fi
(exec 8>/var/run/zapret2-profiles/3.lock; flock -n 8)
[ ! -e /var/run/zapret2-profiles/3.answers ]
echo 'Resolver shutdown and lock release passed'
# Older BusyBox builds without mkfifo must fall back to sleep.
(
    # shellcheck source=common.sh
    . /usr/libexec/zapret2-profiles/common.sh
    # shellcheck source=worker.sh
    . /usr/libexec/zapret2-profiles/worker.sh
    select_slot 3
    mkfifo() { return 1; }
    if open_timer; then exit 1; fi
)
unchanged
# A different nfqws2 process has reserved the slot. Leave it untouched.
/opt/zapret2/nfq2/nfqws2 --qnum=302 --user=daemon >/tmp/foreign.log 2>&1 &
foreign=$!
sleep 1
uci set zapret2_profiles.main.enabled=1
apply
"$check" | grep -Fx '1 queue'
[ "$(nft list table inet zapret2)" = "$baseline" ]
uci set zapret2_profiles.main.enabled=0
apply
kill -0 "$foreign"
kill -TERM "$foreign"
wait "$foreign" || :
unchanged
echo 'Occupied queue preserved'
uci set zapret2_profiles.main.enabled=1
uci set zapret2_profiles.rules.enabled2=1
uci add_list zapret2_profiles.rules.devices2=02:00:00:00:00:02
uci add_list zapret2_profiles.rules.domains2=example.org
apply
"$check" | grep -Fx '1 active 1 2 0 1'
"$check" | grep -Fx '2 active 1 1 0 1'
watcher=$(ubus call service list '{"name":"zapret2-profiles"}' | jsonfilter -e '@.*.instances.watch1.pid')
if command -v mkfifo >/dev/null 2>&1; then
    [ -p "/proc/$watcher/fd/8" ]
    [ ! -e /var/run/zapret2-profiles/1.timer ]
    echo 'Private timer enabled'
fi
nft list set inet zapret2 z2p1_src4 | grep -F '192.0.2.10 '
nft list set inet zapret2 z2p2_src4 | grep -F '192.0.2.11 '
if nft list table inet zapret2 | grep -Fq '192.0.2.12 '; then exit 1; fi
nft list set inet zapret2 z2p1_dst4 | grep -F '198.51.100.15 '
nft list set inet zapret2 z2p1_dst4 | grep -F '198.51.100.17 '
if nft list set inet zapret2 z2p2_dst4 | grep -Fq '198.51.100.17 '; then exit 1; fi
pid=$(awk '$1==302{print $2}' /proc/net/netfilter/nfnetlink_queue)
tr '\000' '\n' < "/proc/$pid/cmdline" | grep -Fx -e '--hostlist-domains=^www.youtube.com,^youtube.com,^i.ytimg.com'
# Delayed watcher updates must not report expired traffic selectors as active.
state=/var/run/zapret2-profiles/1
saved=$(cat "$state")
echo 'active 1 1 0' > "$state"
"$check" | grep -Fx '1 stale'
echo "$saved" > "$state"
# Pending UCI edits must not change the report of live settings.
uci set zapret2_profiles.main.enabled=0
"$check" | grep -Fx '1 active 1 2 0 1'
uci revert zapret2_profiles
uci set zapret2_profiles.rules.strategy2=disorder
uci add_list zapret2_profiles.rules.devices1=02:00:00:00:00:03
apply
"$check" | grep -Fx '1 active 2 2 0 2'
"$check" | grep -Fx '2 active 1 1 0 1'
uci set zapret2_profiles.main.enabled=0
apply
unchanged
opkg install --force-reinstall /packages/*.ipk
[ "$(uci get zapret2_profiles.rules.devices1)" = '02:00:00:00:00:01 02:00:00:00:00:03' ]
uci set zapret2_profiles.main.enabled=1
apply
"$check" | grep -Fx '1 active 2 2 0 2'
opkg remove luci-app-zapret2-profiles
sleep 2
unchanged
[ ! -e /etc/init.d/zapret2-profiles ]
echo 'OpenWrt installation, profile changes, reinstallation and removal passed'
if [ -f /fixtures/previous.ipk ]; then
    # Start with a saved configuration that contains only the two frontend names.
    uci del_list zapret2_profiles.rules.domains1=i.ytimg.com
    uci commit zapret2_profiles
    opkg install /fixtures/previous.ipk
    sleep 3
    "$check" | grep -Fx '1 active 2 1 0 2'
    opkg install /packages/*.ipk
    sleep 3
    "$check" | grep -Fx '1 active 2 1 0 2'
    uci add_list zapret2_profiles.rules.domains1=i.ytimg.com
    apply
    "$check" | grep -Fx '1 active 2 2 0 2'
    [ "$(nft list table inet zapret2 | grep -c 'comment "z2p1_out"')" = 1 ]
    opkg remove luci-app-zapret2-profiles
    sleep 2
    unchanged
    opkg install /fixtures/previous.ipk
    /etc/init.d/zapret2-profiles stop
    /etc/init.d/zapret2-profiles disable
    opkg install /packages/*.ipk
    sleep 2
    if /etc/init.d/zapret2-profiles enabled; then exit 1; fi
    unchanged
    echo 'Active upgrade and disabled startup preservation passed'
fi
