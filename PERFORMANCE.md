# Memory use

[Расход памяти](#расход-памяти)

Put devices that use the same domains and strategy in one profile. Each active profile starts one nfqws2 process and one shell watcher. Adding another device to that profile reuses both processes. On systems without the required BusyBox timer features the watcher also runs a sleep process.

| Devices | Profiles | Processes | Median PSS | Range |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 1 | 2 | 1,510 KiB | 1,506–1,513 KiB |
| 3 | 1 | 2 | 1,530 KiB | 1,498–1,539 KiB |
| 3 | 3 | 6 | 4,291 KiB | 4,273–4,291 KiB |

These are idle measurements on ARM64 with OpenWrt 24.10.4 and nfqws2 0.9.20260307, before the thumbnail domain was added. Each sample sums [PSS](https://docs.kernel.org/filesystems/proc.html) for the profile processes and their children. Three readings were taken one second apart. The figures exclude the main Zapret2 instance, kernel buffers and playback peaks.

## Расход памяти

Если нескольким устройствам нужны одни и те же домены и стратегия, добавьте их в один профиль. Профиль запускает один процесс nfqws2 и один скрипт. При добавлении устройств в этот профиль число процессов не меняется. Если в BusyBox нет нужных функций таймера, скрипт дополнительно запускает `sleep`.

Для трёх устройств в одном профиле расход памяти составил около 1,5 МиБ, в трёх отдельных профилях — около 4,2 МиБ. В таблице приведены медиана и диапазон трёх замеров с интервалом в секунду.

Замеры проводили в простое на ARM64 с OpenWrt 24.10.4 и nfqws2 0.9.20260307, до добавления домена для обложек. В расчёт вошли процессы профилей и их дочерние процессы. Память основной службы Zapret2 и буферы ядра не учитывали. Пиковую нагрузку при просмотре видео не измеряли.
