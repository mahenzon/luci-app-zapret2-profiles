# Building and verifying a release

[English guide](../README.md) · [Инструкция на русском](../README.ru.md) · [Compatibility](COMPATIBILITY.md)

## Local build

Run these commands from the repository root or from the `zapret2-profiles` directory in the extracted source tarball. Packaging uses only Python 3.10+ and its standard library. The committed screenshots are inputs. No browser, router, compiler, root access or network connection is needed to build the installer.

```sh
sh tests/runtime.sh
python3 tools/build.py
python3 tests/release.py
```

By default, the builder writes four assets under `dist/`. Use a fresh directory for each release. An optional output path works with both Python commands. For just the IPK, run `python3 tools/build.py --ipk-only`.

| Output | Use |
| --- | --- |
| `*_all.ipk` | Install with opkg on a compatible router. |
| `*_source.tar.gz` | Extract to rebuild the complete release, including these tests and the CI workflow. |
| `*.zip` | Share as a single file with the installer, guides, screenshots, source, MIT license and an internal checksum manifest. |
| `SHA256SUMS` | Verify the three downloadable assets. The manifest inside the ZIP covers the extracted files. |

Only allowlisted files go into the [OpenWrt IPK](https://github.com/openwrt/openwrt/blob/openwrt-24.10/scripts/ipkg-build) and source archive. The build rejects symlinks, enabled default settings and configured clients. The release test checks checksums, links inside the ZIP, executable modes and the default profile. It builds again from the shipped source and compares all four files byte for byte on the same toolchain. Different compression libraries can produce different bytes. Use the manifest from the same build.

## Form tests and screenshots

Use Node.js 24 and npm on the development computer. The lockfile pins test dependencies. The fixture script downloads the [OpenWrt 24.10.4 ARM64 root filesystem](https://downloads.openwrt.org/releases/24.10.4/targets/armsr/armv8/), checks its SHA-256 and copies only five JavaScript modules and the Bootstrap stylesheet into `build/luci/`. For a cached download, pass the archive path to `python3 tools/luci.py`.

```sh
npm ci --ignore-scripts --no-audit --no-fund
python3 tools/luci.py
npm test
```

The runtime test uses synthetic leases, DNS and nftables output. The form test runs the packaged view with the real LuCI widgets in jsdom and simulated RPC, UCI and status responses. Neither test contacts a router. The form test checks input validation, duplicate devices, saving settings and live counters.

To regenerate the two PNGs, run `npm run screenshots` with Google Chrome installed or set `CHROME_BIN` to a Chromium executable. Playwright starts an isolated browser context with network requests blocked. It uses the same view and fixtures as the form tests. Review the images before committing them. Never substitute a live router screenshot with identifiable addresses.

## GitHub Actions and release checklist

The **Build and test** workflow runs on pushes, pull requests and manual dispatch. It uses a read-only repository token. It checks shell and JavaScript syntax, runs both fixtures, verifies the release and uploads the four files as a downloadable workflow artifact. There is no publishing step. The workflow never installs the IPK on a router.

1. Check that the [MIT license](../LICENSE) is present in the source archive and offline ZIP. Keep the license with the installer when sharing it separately. Check the tracked files, author details, guides, defaults and screenshots for private data. Keep personal backups, logs, engine files and router-specific scripts outside this repository.
2. Check `control/control` and both guides. The first release uses tag `v1.0.0` for package `1.0.0-r3`. Use a new version and tag for subsequent public releases. Keep published artifacts immutable.
3. Run the tests and inspect the output. When publication is authorized, run CI on the intended tag. Download its workflow artifact and extract the outer artifact archive into an empty directory. Keep the inner release ZIP intact. Run `sha256sum -c SHA256SUMS` on Linux or `shasum -a 256 -c SHA256SUMS` on macOS.
4. Use [the bilingual release notes](RELEASE.md) as the draft text. Attach the four files from one verified build. Check the tag and checksums before publishing. The automatic GitHub source snapshots alone do not include an installer.

## Optional isolated integration lab

**Never run `tests/openwrt.sh` on a router or development host.** It changes system services, firewall rules and configuration. It is excluded from automatic CI. Use only a disposable offline OpenWrt ARM64 container with isolated process and network namespaces and a clean firewall.

This lab needs the IPK in `/packages`, a private tar archive of the reference engine and its Lua and sample files at `/engine.tar` relative to `/opt/zapret2`, and the required shared libraries at `/libs.tar` relative to `/usr/lib`. Set `Z2P_DISPOSABLE_LAB=yes` inside that container only. Optionally mount an earlier IPK with the two original frontend domains at `/fixtures/previous.ipk` for the upgrade case. Private dependencies are excluded from the release.

The fixture simulates DNS responses, DHCP leases and a main queue. It exercises opkg, procd, UCI changes, real nfqws2 workers, nftables, rollback and removal. See [the compatibility table](COMPATIBILITY.md) for what has been tested on hardware.

## Design references

[Zaprett](https://github.com/RomanKern89/zaprett-openwrt/blob/main/docs/GUIDE.en.md) offers device filtering. [damocjwj/openwrt-zapret2](https://github.com/damocjwj/openwrt-zapret2) manages its own UCI rules and engine. [quer3q/zapret2-openwrt](https://github.com/quer3q/zapret2-openwrt) edits the main engine configuration. This add-on ships no code from those three projects.

A steady refresh of a single TV profile in the OpenWrt 24.10.4 lab used two nftables read commands, down from ten in the first test build. The runtime fixture checks this command count. It does not measure CPU time.
