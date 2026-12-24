# Compatibility · Совместимость

[English guide](../README.md) · [Инструкция на русском](../README.ru.md)

## Tested combinations

| OpenWrt and hardware | Zapret2 | Test results |
| --- | --- | --- |
| 24.10.4, Cudy WR3000S v1, firewall4, opkg | remittor package 0.9.20260307-r1, nfqws2 0.9.20260307 | A Samsung Tizen TV (2024) opened the official YouTube home feed with titles and thumbnails and started 4K playback. |
| 24.10.4, isolated ARM64 test system | nfqws2 0.9.20260307, same Lua files, simulated main queue and clients | Tested installation, service supervision, profile updates, nftables, rollback and removal. No live video in this test. |
| 24.10.4, LuCI Bootstrap in a local test browser | Simulated responses from the router | Tested the packaged form and status display. Screenshots use example addresses and counters. |
| Other 24.10 builds or CPU architectures | Same paths, queues and compatible engine | Unverified. Check every requirement below. The package itself contains no native binaries. |
| Any release with different Zapret2 paths, marks or queue numbers | Other installations, including original Zapret | Outside this package's supported configuration. |
| Firmware with only the APK package manager | Any | The supplied IPK requires opkg. |

The TV and ARM64 tests used a pre-release build. The playback result applies to one connection and one TV. Automatic startup on that router after a full reboot, sustained throughput and peak load during playback remain unverified. Only the TV preset has a confirmed playback result. The other two presets passed engine syntax checks.

## Before enabling profiles

- Check for LuCI, `luci-base`, `rpcd-mod-file`, `rpcd-mod-luci`, `firewall4`, `flock`, nftables with NFQUEUE and connection accounting. The main Zapret2 service must already work. The app expects the [remittor layout](https://github.com/remittor/zapret-openwrt).
- Under `/opt/zapret2/`, check for `nfq2/nfqws2`, `lua/zapret-lib.lua`, `lua/zapret-antidpi.lua` and `files/fake/tls_clienthello_www_google_com.bin`.
- Check queue 300 and the IPv4 TCP 443 rules in both `postnat` and `prenat` in the `inet zapret2` table. The profile rules use packet mark `0x20000000` and connection mark `0x40000000`. Reserve queues 302, 303 and 304.
- Use DHCPv4 leases in `/tmp/dhcp.leases` and the router's DNS resolver on `127.0.0.1`. A DHCP reservation works. A manually assigned address without a lease cannot match. A client using different DNS answers may miss the profile.
- Only IPv4 TCP 443 is eligible. IPv6 and QUIC keep their existing handling. Traffic offloading can prevent matches. Another service on a shared destination IP may enter the same queue on the selected device.

After installation, run `/usr/libexec/zapret2-profiles/status` over SSH for a read-only summary or choose **Refresh status** in LuCI. The result `core ready` checks the engine files, queue owner and main rules. It cannot confirm every requirement above. Remove any device identifiers before sharing diagnostic output.

## Что проверено

| OpenWrt и оборудование | Zapret2 | Результат |
| --- | --- | --- |
| 24.10.4, Cudy WR3000S v1, firewall4, opkg | Пакет remittor 0.9.20260307-r1, nfqws2 0.9.20260307 | На Samsung с Tizen (2024) в официальном приложении YouTube загрузились названия и обложки роликов, запустилось видео в 4K. |
| 24.10.4, изолированный стенд ARM64 | nfqws2 0.9.20260307 и те же файлы Lua, тестовые клиенты и основная очередь | Проверили установку, работу служб, изменение профилей, правила nftables, откат и удаление. Видео на стенде не запускали. |
| 24.10.4, LuCI Bootstrap в локальном браузере | Тестовые ответы роутера | Проверили форму и вывод статуса. Адреса и счётчики на снимках вымышленные. |
| Другие сборки 24.10 или архитектуры процессора | Те же пути, очереди и совместимый движок | Не проверяли. В самом IPK нет исполняемых файлов, привязанных к архитектуре процессора. |
| Любая версия с другими путями, метками или очередями | Другие варианты установки, в том числе первый Zapret | Пакет на такую конфигурацию не рассчитан. |
| Прошивка, где есть только пакетный менеджер APK | Любая | Для установки IPK нужен opkg. |

На телевизоре и стенде ARM64 проверяли предварительную сборку. Видео запускали на одном телевизоре с одним подключением к сети. Автозапуск после полной перезагрузки этого роутера пока не проверяли. Скорость и пиковую нагрузку при длительном просмотре не измеряли. Для просмотра использовали первую стратегию. Для двух других проверили синтаксис команд движка.

## Что проверить до включения

- На роутере нужны LuCI, `luci-base`, `rpcd-mod-file`, `rpcd-mod-luci`, `firewall4`, `flock`, nftables с NFQUEUE и подсчётом пакетов в соединениях. Основная служба Zapret2 уже должна работать. Пакет рассчитан на [сборку remittor](https://github.com/remittor/zapret-openwrt).
- В каталоге `/opt/zapret2/` должны быть `nfq2/nfqws2`, `lua/zapret-lib.lua`, `lua/zapret-antidpi.lua` и `files/fake/tls_clienthello_www_google_com.bin`.
- В таблице `inet zapret2` проверьте цепочки `postnat` и `prenat`. В обеих нужны правила IPv4 для TCP-порта 443 с очередью 300. Профили используют метку пакета `0x20000000` и метку соединения `0x40000000`. Оставьте свободными очереди 302, 303 и 304.
- Роутер должен записывать аренды DHCPv4 в `/tmp/dhcp.leases` и отвечать на DNS-запросы по адресу `127.0.0.1`. В DHCP можно закрепить адрес за устройством. Если задать адрес на самом устройстве без аренды, профиль его пропустит. Если клиент получает от DNS другие адреса, правила могут не сработать.
- Профили обрабатывают только IPv4 на TCP-порту 443. Для IPv6 и QUIC остаются прежние правила. Аппаратное или программное ускорение трафика может помешать обработке. Если несколько сайтов делят один IP-адрес, трафик выбранного устройства к другому сайту тоже может попасть в очередь профиля.

После установки нажмите **Refresh status** в LuCI или выполните по SSH команду `/usr/libexec/zapret2-profiles/status`. Она только читает данные. Статус `core ready` означает, что приложение нашло нужные файлы и основные правила, а очередь занял нужный процесс. Остальные условия проверьте отдельно. Перед публикацией вывода команды уберите из него адреса устройств.
