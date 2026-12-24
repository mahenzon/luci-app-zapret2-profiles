# Build and test

[Release checklist](RELEASE.md) · [Сборка и тесты](#сборка-и-тесты)

Run from the repository root or the extracted source directory. Use Python 3.10+ and an empty output directory. Packaging works offline.

```sh
sh tests/runtime.sh
python3 tools/build.py
python3 tests/release.py
```

The builder writes the IPK, source archive, ZIP and `SHA256SUMS` to `dist/`. For the installer alone, run `python3 tools/build.py --ipk-only`. The release test checks both manifests, links, defaults and permissions, then rebuilds all four files from the shipped source. Keep the file lists in `tools/build.py` current.

## Profile rules

The watcher refreshes DHCPv4 leases and destination addresses about every 30 seconds. Set entries expire after 90 seconds. Rules match the first 20 outbound and 10 reply packets of each selected IPv4 TCP 443 connection. The engine checks the exact TLS hostname. Recheck leases and queue ownership after DNS resolution, and remove only the affected profile's rules and sets.

## Form tests and screenshots

Use Node.js 24, npm and actionlint. The setup script verifies an [OpenWrt 24.10.4 ARM64 image](https://downloads.openwrt.org/releases/24.10.4/targets/armsr/armv8/) and extracts LuCI modules and the Bootstrap stylesheet into `build/luci/`. Pass a local archive path to `tools/luci.py` to reuse a download.

```sh
npm ci --ignore-scripts --no-audit --no-fund
python3 tools/luci.py
npm test
actionlint .github/workflows/build.yaml
```

Run `npm run screenshots` with Chrome or set `CHROME_BIN` to a Chromium executable. The screenshots use simulated devices and counters. Keep real device details out of the repository.

## Optional isolated integration lab

**Run `tests/openwrt.sh` only in a disposable, offline OpenWrt ARM64 container.** It changes services and firewall rules. Isolate the process and network namespaces and start with an empty firewall.

Mount the IPK in `/packages`, the engine, Lua and sample files in `/engine.tar` relative to `/opt/zapret2`, and the required libraries in `/libs.tar` relative to `/usr/lib`. Set `Z2P_DISPOSABLE_LAB=yes` inside the container only. For the upgrade test, mount an earlier two-domain package at `/fixtures/previous.ipk`. CI skips this lab.

## Сборка и тесты

В корне проекта выполните команды из первого блока. Нужен Python 3.10 или новее. Сборка работает без сети. В `dist/` появятся IPK, архив исходников, ZIP и `SHA256SUMS`. Чтобы собрать только установщик, выполните `python3 tools/build.py --ipk-only`.

Для тестов LuCI установите Node.js 24 и npm. Для проверки файла сборки нужен `actionlint`. Команды из второго блока извлекают модули LuCI и стили Bootstrap из образа OpenWrt 24.10.4 для ARM64 и запускают тесты. Снимки экрана можно обновить командой `npm run screenshots` в Chrome или Chromium. Используйте вымышленные адреса устройств.

При изменении правил учитывайте, что скрипт обновляет адреса примерно каждые 30 секунд. Записи в наборах nftables действуют 90 секунд. В очередь попадают первые 20 исходящих и 10 ответных пакетов выбранного соединения IPv4 на TCP-порту 443. Движок проверяет точное имя хоста в TLS. После ответа DNS повторно проверьте аренды DHCP и владельца очереди. При остановке удаляйте только правила и наборы своего профиля.

**Не запускайте `tests/openwrt.sh` на роутере или рабочем компьютере.** Скрипт меняет настройки служб и межсетевого экрана. Для него нужен [отдельный контейнер без доступа к сети](#optional-isolated-integration-lab).

[Как подготовить выпуск](RELEASE.md#как-подготовить-выпуск)
