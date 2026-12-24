# Resource use

[Расход ресурсов](#расход-ресурсов)

These figures cover the add-on only. Leave room for the main Zapret2 service, any missing dependencies and peaks during playback.

| Resource | What we measured |
| --- | --- |
| Storage | The 1.0.0 IPK is 10.2 KiB. Its files total 24.6 KiB unpacked. On a Cudy WR3000S v1, `du` reported 76 KiB for a pre-release build including `opkg` metadata. Allocation varies by filesystem. |
| RAM | On the Cudy, the two processes for one profile reported 3.3 MiB of combined RSS. This can count shared memory twice. In a separate ARM64 test, dividing shared memory among processes gave about 1.5 MiB for one idle profile and 4.2 MiB for three. |
| CPU | On the Cudy, one profile averaged 0.32% of total CPU capacity across both cores over two minutes without video playback. This includes the profile processes and their child commands. We did not measure CPU or peak RAM during 4K playback. |

## Check your router

In LuCI, open **Status → Overview**. Under **Storage → Disk space**, compare used space with the total. **Memory → Total Available** shows how much RAM is available.

Over SSH, use `df -h /overlay` for free space and `grep MemAvailable /proc/meminfo` for RAM. After installation, run `top` while opening the feed and playing a video to check CPU use. Press `q` to exit.

## What changes the load

With **Enable profiles** off, the add-on runs no background processes. Each enabled, configured profile starts one `nfqws2` process and a script that checks DHCP leases and firewall rules about every 30 seconds. When a device has a lease, the script also refreshes the domains' IPv4 addresses. Some BusyBox builds need an extra `sleep` process.

For matching IPv4 TCP/443 connections, the profile receives up to the first 20 outgoing packets and 10 replies. It checks the TLS hostname. Later packets bypass the profile, so opening many connections can matter more than video resolution.

Group devices that use the same domains and strategy in one profile. They share the same processes.

| Devices | Profiles | Processes | Median PSS | Range |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 1 | 2 | 1,510 KiB | 1,506–1,513 KiB |
| 3 | 1 | 2 | 1,530 KiB | 1,498–1,539 KiB |
| 3 | 3 | 6 | 4,291 KiB | 4,273–4,291 KiB |

The RAM test used ARM64, OpenWrt 24.10.4 and nfqws2 0.9.20260307 before the thumbnail domain was added. We summed [PSS](https://docs.kernel.org/filesystems/proc.html) for the profile processes and their children three times at one-second intervals. PSS divides shared memory among processes. These figures exclude kernel buffers.

## Расход ресурсов

Замеры относятся только к пакету профилей. Оставьте запас для основного Zapret2, недостающих зависимостей и пиков нагрузки при просмотре видео.

| Ресурс | Результаты замеров |
| --- | --- |
| Место на роутере | Установщик 1.0.0 занимает 10,2 КиБ, распакованные файлы — 24,6 КиБ. На Cudy WR3000S v1 команда `du` показала 76 КиБ для тестовой сборки вместе со служебными файлами `opkg`. Расход места зависит от файловой системы. |
| Оперативная память | На Cudy сумма RSS двух процессов одного профиля составила 3,3 МиБ. При таком подсчёте общие страницы памяти могут учитываться дважды. В отдельном тесте на ARM64 мы учли долю каждого процесса в общей памяти. В простое на один профиль пришлось около 1,5 МиБ, на три — 4,2 МиБ. |
| Процессор | На Cudy один профиль использовал в среднем 0,32% суммарной мощности двух ядер. Замер длился две минуты без воспроизведения видео. Учли и процессы профиля, и команды, которые они запускали. При просмотре 4K нагрузку на процессор и пиковый расход памяти не измеряли. |

### Как проверить свой роутер

В LuCI откройте **Статус → Обзор**. В разделе **Хранилище → Дисковое пространство** сравните занятое место с общим объёмом. Сколько оперативной памяти доступно, видно в разделе **Память → Свободно**.

По SSH команда `df -h /overlay` покажет свободное место, а `grep MemAvailable /proc/meminfo` — доступную оперативную память. Чтобы оценить загрузку процессора после установки, запустите `top`, откройте ленту и включите видео. Для выхода нажмите `q`.

### От чего зависит нагрузка

Пока галочка **Enable profiles** снята, пакет не запускает фоновых процессов. Каждый настроенный и включённый профиль запускает `nfqws2` и скрипт. Примерно раз в 30 секунд скрипт проверяет аренды DHCP и правила файрвола. Если устройство получило адрес по DHCP, скрипт обновляет IPv4-адреса доменов. В некоторых сборках BusyBox для паузы нужен ещё один процесс `sleep`.

Профиль проверяет имя домена в начале TLS-соединения. Для выбранных IPv4-адресов на TCP-порту 443 он получает первые пакеты соединения, до 20 исходящих и до 10 ответных. Остальные пакеты идут мимо профиля. Поэтому число новых соединений может влиять на нагрузку сильнее, чем разрешение видео.

Если нескольким устройствам нужны одинаковые домены и стратегия, добавьте их в один профиль. Они будут использовать общие процессы.

| Устройств | Профилей | Процессов | Медиана PSS | Диапазон |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 1 | 2 | 1 510 КиБ | 1 506–1 513 КиБ |
| 3 | 1 | 2 | 1 530 КиБ | 1 498–1 539 КиБ |
| 3 | 3 | 6 | 4 291 КиБ | 4 273–4 291 КиБ |

Память измеряли на ARM64 с OpenWrt 24.10.4. В профиле для nfqws2 0.9.20260307 тогда ещё не было домена для обложек. В простое сделали три замера с интервалом в секунду. Каждый раз складывали [PSS](https://docs.kernel.org/filesystems/proc.html) процессов профилей и их дочерних процессов. PSS учитывает собственную память процесса и его долю в общей памяти. Буферы ядра в расчёт не входят.
