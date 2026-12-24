# Setup and troubleshooting

[Installation](../README.en.md) · [По-русски](COMPATIBILITY.ru.md)

## Compatibility

Use OpenWrt with LuCI, `opkg`, `firewall4` and [remittor's Zapret2](https://github.com/remittor/zapret-openwrt). The original Zapret and firmware with only `apk` are unsupported.

The router must send packets to the main Zapret2 service through queue 300. After installation, open **Services → Zapret2 Profiles** and click **Refresh status**. The message `Main Zapret2 is running on queue 300.` confirms that the app found the main service and its rules.

Profiles cover IPv4 TCP port 443 only. IPv6 and QUIC keep their existing handling. If two sites share an IP address, the first packets for the other site on the selected device can also enter the profile queue.

### Why the example uses a TV

On a Samsung Tizen TV (2024), YouTube worked over IPv6 in the browser. When the official YouTube app opened on the same TV, IPv4 connections to YouTube stalled. The app showed a network error after about 30 seconds.

With a separate profile on a pre-release build, the app signed in, loaded the feed and thumbnails, and started 4K playback. Results depend on the ISP and device. Test the app that originally failed.

| Router | OpenWrt | nfqws2 |
| --- | --- | --- |
| Cudy WR3000S v1 | 24.10.4 | 0.9.20260307 |

## Troubleshooting

Open **Services → Zapret2 Profiles** and click **Refresh status**. [Fresh installations](images/setup.png) start with profiles off. If you reinstall, `opkg` may retain earlier settings.

| Symptom | What to check |
| --- | --- |
| Dependencies missing during installation | Go to **System → Software**, click **Update lists…** and retry the IPK installation. |
| Titles load but thumbnails stay gray | Add `i.ytimg.com` to **Exact domains** if missing. Save, wait 30 seconds and scroll to new rows. |
| The YouTube feed won't load | Check for both `www.youtube.com` and `youtube.com` in the profile. Confirm you selected the right device under **Devices**. |
| No matching DHCP lease | Turn on the device and check its MAC address. Wi-Fi and Ethernet use different addresses. DHCP reservations work. A static IP set on the device without a DHCP lease won't match. |
| No IPv4 DNS answers | Check domain spelling and the router's DNS. At least one public IPv4 address is required. |
| Active but the packet count stays flat | Reopen the app and click **Refresh status**. Check for IPv6, QUIC, different DNS answers on the device or traffic offloading. |
| Waiting for Zapret2 | Check the main service, queue 300 and the Zapret2 files. |
| Check worker or queue conflict, Firewall update failed or Refresh overdue | Check the system log and queues 302–304. After fixing the cause, restart `zapret2-profiles` under **System → Startup**. |
| Cannot read live status | Sign out of LuCI and sign back in. |

### Router checks

Run `/usr/libexec/zapret2-profiles/status` over SSH for a read-only summary. The line `core ready` confirms the required files, queue 300 owner and main rules. You still need to test playback.

- Check for `luci-base`, `rpcd-mod-file`, `rpcd-mod-luci`, `flock`, nftables with NFQUEUE and connection accounting.
- Under `/opt/zapret2/`, check for `nfq2/nfqws2`, `lua/zapret-lib.lua`, `lua/zapret-antidpi.lua` and `files/fake/tls_clienthello_www_google_com.bin`.
- The `inet zapret2` table needs IPv4 TCP 443 rules on queue 300 in both `postnat` and `prenat`. Profiles use queues 302, 303 and 304, packet mark `0x20000000` and connection mark `0x40000000`.
- The router must record DHCPv4 leases in `/tmp/dhcp.leases` and answer DNS requests on `127.0.0.1`.

## Other devices and domains

To use the YouTube preset on another device, select it under **Profile 1 → Devices**. Add any other devices that need the same settings to this list. Devices in one profile share an nfqws2 process. [Resource use](../PERFORMANCE.md)

For different domains or a different strategy, open **Profile 2** or **Profile 3**. Check **Use this profile**, select devices under **Devices** and choose a **Strategy**. Add each hostname separately under **Exact domains**. Use ASCII or Punycode without `https://`, paths or wildcards.

Each profile supports up to 16 devices and 8 domains. Each device can belong to one enabled profile. Uncheck **Use this profile** on any empty profiles. Check **Enable profiles** and click **Save & Apply**.

## Verify a download

Compare the installer’s SHA-256 with its entry in `SHA256SUMS` from the same release. If you downloaded `luci-app-zapret2-profiles_1.0.0.zip`, extract it into an empty folder. In that folder, run `sha256sum -c SHA256SUMS` on Linux or `shasum -a 256 -c SHA256SUMS` on macOS.

## Backup

Settings live in `/etc/config/zapret2_profiles`. Before flashing firmware, run this command on your computer. Replace `ROUTER` with the router's address. Keep the backup private because it contains MAC addresses and domains.

```sh
ssh root@ROUTER 'uci export zapret2_profiles' > my-profiles.uci
```

After a clean installation of Zapret2 and the IPK, review your backup. The following command replaces the profile settings and leaves profiles off. Check the device list in LuCI before enabling them again.

```sh
ssh root@ROUTER 'uci import zapret2_profiles && uci set zapret2_profiles.main.enabled=0 && uci commit zapret2_profiles && /etc/init.d/zapret2-profiles reload' < my-profiles.uci
```

## Uninstall

Uncheck **Enable profiles** and click **Save & Apply**. Under **System → Software → Installed**, remove `luci-app-zapret2-profiles`. The main Zapret2 installation stays in place. A modified configuration file may remain.
