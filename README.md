# Zapret2 Profiles for LuCI

[Русская инструкция](README.ru.md) · [Compatibility](docs/COMPATIBILITY.md) · [Release notes](docs/RELEASE.md) · [Build and test](docs/DEVELOPMENT.md) · [MIT license](LICENSE)

Give your TV a separate IPv4 HTTPS strategy while phones and computers keep using the existing Zapret2 configuration. Manage up to three profiles in **LuCI → Services → Zapret2 Profiles**. Each profile can serve up to 16 devices and eight exact hostnames.

The first profile is set up for the official YouTube app. On a 2024 Samsung Tizen TV, the home feed and thumbnails loaded and 4K playback started with this preset. Results depend on the ISP, device and service.

**Version 1.0.0 · IPK r3** requires opkg and an existing compatible Zapret2 installation. [Check your router](docs/COMPATIBILITY.md) before installing. The TV preset was tested on OpenWrt 24.10.4 on Cudy WR3000S v1 with nfqws2 0.9.20260307.

## Get the installer

From **Releases**, choose `luci-app-zapret2-profiles_1.0.0-r3.zip` for the full offline kit or `luci-app-zapret2-profiles_1.0.0-r3_all.ipk` for just the installer. If you already have the ZIP, extract it into an empty directory. Source snapshots require [a local build](docs/DEVELOPMENT.md).

## Install in LuCI

1. Verify the extracted ZIP on your computer with `shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum -c SHA256SUMS` on Linux. For a standalone IPK, compare its SHA-256 to its line in the release manifest. Compare against a separately trusted hash before installing a copy from another source.
2. In LuCI, go to **System → Software → Upload Package** and upload **luci-app-zapret2-profiles_1.0.0-r3_all.ipk**. Leave forced overwrite options off. On first install the package enables this app's startup entry and reloads rpcd to register permissions. Sign in again if necessary.
3. Open **Services → Zapret2 Profiles**. Check that the main service is running. On a fresh install, **Enable profiles** is off and no profile workers are running. A previous configuration kept by opkg may already be enabled.

   ![Fresh install with profiles off and the main Zapret2 service running](docs/images/setup.png)

4. Under **Profile 1 → Devices**, choose your TV from the list. You can also enter its active Wi-Fi or Ethernet MAC manually. Keep **Use this profile** checked, the three preset domains and **YouTube TV · fake + multisplit**. Leave working phones and computers unselected.
5. Turn on **Enable profiles** and choose **Save & Apply**. Allow about 30 seconds. Click **Refresh status**, reopen the TV app, and refresh the counters again. Check the home feed, sign-in and playback. A rising counter confirms matching traffic. Playback is the final test.

![Active TV profile with the three hostnames and one selected TV](docs/images/active.png)

*The screenshots show this package in the OpenWrt 24.10.4 LuCI Bootstrap theme. Device details and counters are synthetic.*

## If thumbnails stay gray

New installations include `www.youtube.com`, `youtube.com` and `i.ytimg.com` in Profile 1. The first two serve the frontend. The third is the [thumbnail host in the YouTube Data API examples](https://developers.google.com/youtube/data/getting-started). This setting is independent of autoplay.

An upgrade preserves a customized UCI configuration. If titles load but the images stay gray, open the active TV profile in **Services → Zapret2 Profiles**, add `i.ytimg.com` under **Exact domains** if absent, and choose **Save & Apply**. Allow one refresh cycle and scroll to new rows. You can reopen the TV app to force new connections. The same worker handles all three names. Keep the device in just one enabled profile.

## Add devices and domains

- To use the same strategy on another TV, add it to **Devices** in Profile 1. Up to 16 MAC addresses can share a profile and its single worker. Use a stable MAC on that Wi-Fi network. DHCP reservations are fine.
- For a different use case, name Profile 2 or 3, enable it, choose different devices and add up to eight exact ASCII hostnames. Include each subdomain separately. Use Punycode for international names. URLs, paths, IPs, wildcards, arbitrary Lua and shell commands are unsupported.
- A device can belong to one enabled profile. The available presets are **fake + multisplit**, **multisplit only**, and **multidisorder only**. All three passed syntax checks. Only the first strategy has been tested with video on the reference TV.
- Each active profile runs one additional nfqws2 and a small shell watcher. On standard OpenWrt the watcher handles its own timer. Builds missing the required BusyBox features fall back to a sleep process. Unused profiles run no workers. LuCI checks status on page load, shortly after applying settings, and on manual refresh. It reports how many selected devices have matching leases. There is no separate web server.

## Scope and troubleshooting

The watcher looks up active IPv4 DHCP leases and checks for conflicting neighbor entries. It skips DNS when no selected device has a usable lease. Otherwise it requests IPv4 answers locally, two names at a time, then rechecks leases and queue ownership before updating rules. Roughly every 30 seconds it refreshes two nftables sets with 90-second expiry. The rules target the first 20 outbound and 10 reply packets of selected connections. They match original IPv4 source and destination addresses on TCP port 443. The engine filters exact TLS names before applying a preset. IPv6, UDP/QUIC and other clients retain their original handling.

**Shared IPs matter.** If the same device contacts another hostname on one of those destination IPs, its early packets can enter the profile queue and miss the main strategy, even when the profile skips TLS modification. A client using different DNS answers can miss the profile entirely. Use narrow lists and check other apps on each selected device.

| Status or symptom | What to check |
| --- | --- |
| Missing files or waiting for Zapret2 | Check the layout and queue 300. After installing missing dependencies, restart only `zapret2-profiles` in System → Startup. |
| No matching DHCP lease | Wake the device. Confirm its current MAC and IPv4 lease. Conflicting or nearly expired leases are skipped. |
| No IPv4 DNS answers | Check local DNS and exact domain names. At least one public IPv4 result is required. |
| Queue conflict or firewall error | Check for another queue owner or custom nftables rules. Inspect System Log. The app never terminates another queue owner. |
| Refresh overdue | The last successful report is at least 90 seconds old. Check the profile service under System → Startup and then refresh. |
| Only some devices matched | Check the missing devices' leases and active Wi-Fi or Ethernet MACs. |
| Active but zero packets | Restart the client app and refresh status. Check DNS, IPv6, QUIC and offloading. Counters reset when rules are recreated. |

If the page cannot read live status, sign in to LuCI again to refresh permissions. Live status uses committed UCI settings. Pending command-line edits do not change running profiles. After resolving a queue conflict, restart only the profile service if its worker has exhausted the startup retries.

The app leaves the main Zapret2 files and DNS settings unchanged. At runtime this service inserts its own rules into the existing Zapret2 table. Stopping a profile removes its tagged rules and sets. A watcher that loses its dependencies withdraws the rules. If the watcher is killed abruptly, its set entries expire automatically. For a read-only summary over SSH, run `/usr/libexec/zapret2-profiles/status`.

## Keep, restore and share

Keep the ZIP as your installer. Share only the clean release. **Keep your personal backup private** because it contains device MACs and hostnames. The opkg conffile is `/etc/config/zapret2_profiles`. A modified file is normally preserved across package upgrades and can remain after removal. Keep a separate backup before firmware changes. Reinstall compatible Zapret2 and this IPK after a clean firmware installation.

To back up from a computer, replace `ROUTER` with the router's SSH address.

```sh
ssh root@ROUTER 'uci export zapret2_profiles' > my-profiles.uci
```

To restore onto a fresh compatible installation, review the file first. The command replaces this app's settings and leaves the master switch off for review. Verify the device list in LuCI before enabling it again.

```sh
ssh root@ROUTER 'uci import zapret2_profiles && uci set zapret2_profiles.main.enabled=0 && uci commit zapret2_profiles && /etc/init.d/zapret2-profiles reload' < my-profiles.uci
```

To uninstall, switch off profiles, apply, and remove **luci-app-zapret2-profiles** under **System → Software**. That does not uninstall Zapret2.

## After a planned reboot

Once the TV has an IPv4 lease, check that its profile is active. Reopen YouTube and try a fresh row and a video. Automatic startup is enabled but has yet to be verified through a full reboot of the reference router.

## How it fits into OpenWrt

This add-on uses standard LuCI form controls, UCI, rpcd permissions, procd supervision and the existing nfqws2 engine. It ships no Zapret2 binaries. The main engine, its paths, rules and queues must match the [compatibility checklist](docs/COMPATIBILITY.md).

See [resource measurements](PERFORMANCE.md) for the cost of sharing a worker across devices and [development notes](docs/DEVELOPMENT.md) for the build, automated tests and isolated integration lab.
