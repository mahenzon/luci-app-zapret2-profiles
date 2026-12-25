# Zapret2 Profiles

Preserve staged and unstaged work. Only commit, tag, push, publish or access a live router when explicitly requested.

- `app/` mirrors OpenWrt. Use BusyBox ash in `app/usr/libexec/zapret2-profiles/`. Keep LuCI validation and status parsing in sync with the scripts. Keep `status` read-only and argument-free.
- Leave the main Zapret2 configuration and queue 300 intact. Profiles use queues 302–304 for selected DHCP clients on IPv4 TCP 443. Preserve exact TLS hostname checks.
- Recheck leases and queue ownership after DNS resolution. Remove only the affected profile’s rules and sets. Never flush the shared nftables table.
- Ship with the master switch off and device lists empty. Use synthetic test data. Exclude credentials, backups and engine binaries.
- Update the allowlists in `tools/build.py` when adding or renaming files. Use `.yaml` for workflows. Keep English and Russian user docs in sync.

## Checks

- Runtime and packaging — `sh tests/runtime.sh && python3 tools/build.py && python3 tests/release.py`
- LuCI — `npm test` after [test setup](docs/DEVELOPMENT.en.md#form-tests-and-screenshots)
- Workflow — `actionlint .github/workflows/build.yaml`

Run `tests/openwrt.sh` **only in the [disposable offline lab](docs/DEVELOPMENT.en.md#optional-isolated-integration-lab)**. It changes services and firewall rules.
