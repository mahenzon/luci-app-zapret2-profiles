# Setup and troubleshooting

[Installation](../README.en.md) · [По-русски](COMPATIBILITY.md)

## Compatibility

Use OpenWrt with LuCI, `opkg`, `firewall4` and [remittor’s Zapret2](https://github.com/remittor/zapret-openwrt) on queue 300. The original Zapret and `apk`-only firmware are unsupported.

Profiles cover IPv4 TCP/443 only. IPv6 and QUIC keep their existing rules. Sites sharing an IP address can enter the same queue, but the strategy applies only to exact TLS hostnames.

### Resource use

- **Storage** — about 18 KiB for the IPK and 48 KiB unpacked, plus metadata, settings and missing dependencies.
- **Idle RAM** — about 1.7 MiB for one TV profile or 4.7 MiB total for three profiles with large custom strategies. Figures cover only the add-on in an ARM64 test container.
- **Check your router** — see **Status → Overview** in LuCI for storage and RAM. Run `top` over SSH during playback to check CPU use.

## Other devices and domains

Group devices with the same domains and strategy under **Devices** to save RAM. Otherwise, select **Profile 2** or **Profile 3**, check **Use this profile** and choose the devices and strategy.

- Up to 16 devices and 8 domains per profile. Each device can belong to one enabled profile.
- Under **Exact domains**, enter one ASCII or Punycode hostname per field. Omit schemes, paths and wildcards.
- Disable empty profiles, check **Enable profiles** and click **Save & Apply**.

## Custom strategies

1. Click [**Edit**](images/editor.png) beside **Strategy** to change a copy of a preset, or select **Custom…**.
2. Paste one HTTPS block or **Import** a UTF-8 file. Use one option per line. Blank lines and `#` comments are preserved.
3. Fix any errors, then click **Save & Apply** and test the app. **Syntax checked** confirms syntax only. Engine support varies by version.

To save a preset, click **Save as preset**, enter a name, then click **Add preset → Save & Apply**. Profiles share up to eight presets. Editing or deleting a preset leaves profile copies intact. Unreadable presets stay saved but hidden.

**Restore preset** returns to the last built-in strategy. **Export** includes comments, so review them before sharing. Device and domain lists are omitted.

### Supported options

- One IPv4 TCP/443 TLS block, up to 8 KiB and 64 options of 512 characters each.
- When copying from `NFQWS2_OPT`, stop before `--new`. The profile supplies the filters. You can keep `--filter-tcp=443` and `--filter-l7=tls <HOSTLIST>`. Other ports, queue changes, file paths and arbitrary Lua are rejected.
- `--lua-desync` supports `fake`, `multisplit`, `multidisorder`, `multidisorder_legacy`, `fakedsplit`, `fakeddisorder` and `hostfakesplit`. The TV sample uses `blob=z2p_google`.
- Numeric ranges require a separator. Use `-` for an inclusive upper bound or `<` for an exclusive one. Examples include `--in-range=-d1000`, `--out-range=n1-n4` and `--out-range=n1-`.
- For rotation, put the ranges before `--lua-desync=circular`, then `--payload=tls_client_hello` and actions numbered `strategy=1`, `strategy=2` and so on without gaps. [Zapret2 manual](https://github.com/bol-van/zapret2/blob/master/docs/manual.en.md)

## Troubleshooting

Open **Services → Zapret2 Profiles → Refresh status**. [New installations](images/setup.png) start with profiles off. Reinstalling may retain settings.

| Symptom | What to check |
| --- | --- |
| Missing dependencies | Click **System → Software → Update lists…** and retry installation. |
| **Errors** shows `resolve_conffiles` mentioning `zapret2_profiles-opkg` during upgrade | `opkg` kept your settings and saved the new defaults in a separate file. Check the version under **System → Software → Installed**, then click **Refresh status** in Zapret2 Profiles. |
| No feed or thumbnails | Check **Devices** and **Exact domains**. Use `www.youtube.com` and `youtube.com` for the feed and `i.ytimg.com` for thumbnails. Apply changes and retry after 30 seconds. |
| No matching DHCP lease | Turn on the device and check its Wi-Fi or Ethernet MAC. DHCP reservations work. A static IP without a lease won't match. |
| No IPv4 DNS answers | Check spelling and router DNS. At least one public IPv4 address is required. |
| Active, packet count unchanged | Reopen the app and refresh status. Check IPv6, QUIC, different DNS answers and traffic offloading. |
| Waiting for Zapret2 | Check the main service, queue 300, `flock` and files in `/opt/zapret2/`. |
| Circular needs zapret-auto.lua | Check `/opt/zapret2/lua/zapret-auto.lua` or disable rotation. |
| Queue conflict, firewall failure or overdue refresh | Check system logs and queues 302–304. Fix the issue, then restart `zapret2-profiles` under **System → Startup**. |
| Cannot read live status | Sign out of LuCI and back in. |
| Invalid strategy blocks shutdown | Uncheck **Use this profile** or **Enable profiles**, click **Save & Apply** and confirm discarding invalid edits. Saved strategies remain. |

Over SSH, `/usr/libexec/zapret2-profiles/status` is read-only. `core ready` confirms the files, queue 300 owner and firewall rules.

## Verify a download

Compare the IPK’s SHA-256 with the release’s `SHA256SUMS`. For a ZIP, extract it into an empty folder. In that folder, run `sha256sum -c SHA256SUMS` on Linux or `shasum -a 256 -c SHA256SUMS` on macOS.

## Backup

Run on your computer with the router’s address in place of `ROUTER`. Keep the backup private. It contains MAC addresses and domains.

```sh
ssh root@ROUTER 'uci export zapret2_profiles' > my-profiles.uci
```

After reinstalling Zapret2 and the IPK, review the backup. The command below replaces the profile settings and leaves profiles off. Check devices before enabling them.

```sh
ssh root@ROUTER 'uci import zapret2_profiles && uci set zapret2_profiles.main.enabled=0 && uci commit zapret2_profiles && /etc/init.d/zapret2-profiles reload' < my-profiles.uci
```

## Uninstall

Uncheck **Enable profiles**, click **Save & Apply** and remove `luci-app-zapret2-profiles` under **System → Software → Installed**. Zapret2 remains installed. Modified settings may remain in `/etc/config/zapret2_profiles`.
