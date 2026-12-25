# Build and test

[По-русски](DEVELOPMENT.md) · [Release checklist](RELEASE.en.md)

Use Python 3.10+ in the repository or extracted source root. Packaging works offline. Start with an empty `dist/`.

```sh
sh tests/runtime.sh
python3 tools/build.py
python3 tests/release.py
```

Output in `dist/` includes the IPK, source archive, ZIP and `SHA256SUMS`. Use `--ipk-only` for just the installer. Update the lists in `tools/build.py` when files change. Release tests verify both manifests, links, defaults, permissions and a reproducible rebuild.

## Form tests and screenshots

Use Node.js 24, npm and actionlint. `tools/luci.py` verifies the [OpenWrt ARM64 image](https://downloads.openwrt.org/releases/24.10.4/targets/armsr/armv8/) and extracts LuCI into `build/luci/`. Pass a local archive path to reuse a download.

```sh
npm ci --ignore-scripts --no-audit --no-fund
python3 tools/luci.py
npm test
actionlint .github/workflows/build.yaml
```

Run `npm run screenshots` with Chrome or point `CHROME_BIN` to Chromium. Use synthetic data only.

## Profile rules

- Keep queue 300 and its IPv4 TCP/443 rules in `inet zapret2` (`postnat` and `prenat`). Profiles use queues 302–304, packet mark `0x20000000` and connection mark `0x40000000`.
- Read `/tmp/dhcp.leases` and refresh destination addresses about every 30 seconds. Set entries expire after 90 seconds. Skip DNS without a matching lease. Recheck leases and queue ownership after DNS resolution on `127.0.0.1`.
- Queue at most 20 outbound packets and 10 replies per matching connection. Check the exact TLS hostname. Remove only the affected profile’s rules and sets.

## Optional isolated integration lab

**Run `tests/openwrt.sh` only in a disposable, offline OpenWrt ARM64 container.** It changes services and firewall rules. Isolate process and network namespaces and start with an empty firewall. CI skips this test.

- Mount the IPK in `/packages`, `/engine.tar` relative to `/opt/zapret2` (engine, Lua including `zapret-auto.lua`, TLS sample) and `/libs.tar` relative to `/usr/lib`.
- Allow access to `/proc/<pid>/exe` after the engine switches to the daemon user. Set `Z2P_DISPOSABLE_LAB=yes` inside the container only.
- For the optional upgrade test, mount the previous IPK at `/fixtures/previous.ipk`.
