# Resource use and stack choice

## Recommendation for 1.0.0

Keep LuCI, UCI, procd and the BusyBox shell watcher. Put devices with the same domains and strategy in one profile. Each active profile costs one more nfqws2 process. Selecting another device in the same profile changes the address set without adding a permanent process.

## Whole service measurements

These measurements predate the third hostname for thumbnails. The default TV profile now makes one additional DNS lookup per active refresh. These are idle process measurements from an isolated ARM64 OpenWrt 24.10.4 environment, using the same nfqws2 0.9.20260307 executable and Lua libraries as the reference installation. The lab used a local DNS fixture, synthetic leases, an independent baseline engine on queue 300 and real nftables and NFQUEUE. The controller and packet-processing engine ran under procd.

| Configuration | Resident processes | Median PSS | Sample range |
| --- | ---: | ---: | ---: |
| Single-device prototype | 3 | 1,619 KiB | 1,598–1,642 KiB |
| Prototype with a separate sleep process | 3 | 1,783 KiB | 1,781–1,784 KiB |
| 1.0.0 with one device | 2 | 1,510 KiB | 1,506–1,513 KiB |
| 1.0.0 with three devices sharing a profile | 2 | 1,530 KiB | 1,498–1,539 KiB |
| 1.0.0 with three devices in separate profiles | 6 | 4,291 KiB | 4,273–4,291 KiB |

For each row, use the running procd instance PIDs, add their descendants, and sum the Pss lines in each process's `/proc/PID/smaps_rollup`. Read three times, a second apart, after the rules are active. The table shows each configuration's median and minimum to maximum. [Linux PSS](https://docs.kernel.org/filesystems/proc.html) apportions shared pages between processes. Other processes sharing those pages and allocator state affect the figures. A separate trial of the same timer optimization reached about 1,646 KiB for one profile. Treat small differences as approximate.

The first version of the measurement counted the watcher and engine alone. The comparison above includes the sleeping child in older implementations. It excludes the pre-existing queue 300 engine, the common LuCI and procd infrastructure, kernel buffers, firewall state and short-lived subprocesses between samples. These measurements do not measure CPU time, peak memory during playback, or the exact change in system-wide free memory.

In the final one-device median sample, nfqws2 used 1,290 KiB and the controller used 220 KiB. Even eliminating the entire controller would save only about 15% of that sample. Sharing a single profile across three devices saved roughly 2.7 MiB compared with three workers.

## What changed

The watcher uses a timed shell read on a [private Linux FIFO](https://man7.org/linux/man-pages/man7/fifo.7.html). The name is unlinked after opening. This keeps the 30-second refresh interval without a separate sleeping process. The watcher falls back to sleep when mkfifo is unavailable or the timed read returns too early. The test covered a changed lease, service shutdown, a stalled resolver, queue conflicts, simultaneous profiles, upgrades and removal.

## Alternative implementations

A separate experiment used tiny ARM64 programs to read one synthetic DHCP lease, check that it contained a known MAC and then wait for 30 seconds. Each ran separately in the OpenWrt lab. The results are the medians of three immediate PSS readings in KiB. These probes exclude nfqws2, actual DNS handling, firewall updates, error recovery and supervision logic. They show rough runtime overhead for this small task. They cannot predict the cost of a full rewrite.

| Probe | Idle PSS | Build or runtime |
| --- | ---: | --- |
| C | 40 KiB | Clang, size optimization, stripped static musl |
| BusyBox ash | 320 KiB | Existing shell, FIFO and timed read |
| Rust | 340 KiB | Standard library, static musl, size optimization, LTO, abort on panic, stripped |
| ucode | 381 KiB | OpenWrt ucode with fs |
| Go | 1,840 KiB | Linux ARM64, CGO disabled, stripped |

- C is the best candidate for a small native controller if profiling later shows that shell process creation costs significant CPU. A full implementation would require builds per target and maintenance of native code. The current package ships one IPK for every supported architecture.
- [ucode](https://ucode-lang.org/) is a good fit for a more complex LuCI backend. The [OpenWrt 24.10 packaging](https://github.com/openwrt/openwrt/blob/openwrt-24.10/package/utils/ucode/Makefile) provides the uloop event module separately. It was absent from the reference root filesystem. A second ucode probe using fs, UCI and an active ubus connection used about 628 KiB.
- Rust is a reasonable native option for maintainability. The small standard-library probe showed little memory advantage over ash. The [Go runtime is linked into ordinary Go programs](https://go.dev/doc/faq#Why_is_my_trivial_program_such_a_large_binary). The measured Go probe alone exceeded the one-profile service's idle PSS.
- The [upstream Zapret2 manual](https://github.com/bol-van/zapret2/blob/master/docs/manual.en.md) documents multiple strategies and packet-mark filters. The tested March 2026 engine accepted multiple profiles but rejected the mark-filter option in a dry run. Sharing a single engine across different per-device strategies needs a reliable discriminator, especially when two profiles target the same hostname. Revisit this after independently testing a compatible engine.
- [dnsmasq nftset](https://thekelleys.org.uk/dnsmasq/docs/dnsmasq-man.html) can populate sets from DNS replies. The reference router and lab reported no-nftset. [OpenWrt packages this feature with dnsmasq-full](https://github.com/openwrt/openwrt/blob/openwrt-24.10/package/network/services/dnsmasq/Makefile). Replacing the resolver would affect the entire network and still require handling clients that use their own DNS.

In a pre-release test, the official YouTube app on a Samsung Tizen TV loaded home feed titles and thumbnails and started 4K playback. A future streaming benchmark should measure sustained playback, CPU time and peak memory before changing the implementation language or merging engines.
