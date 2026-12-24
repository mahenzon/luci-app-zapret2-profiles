# Zapret2 Profiles for OpenWrt

[Русская инструкция](README.md)

Zapret2 Profiles lets you choose one or more devices in LuCI and give them a separate Zapret2 strategy for specific domains. Other devices keep their existing settings.

A common example is a TV where YouTube works in the browser but the official app won't load the home feed. If this happens on a phone, set-top box or computer, select that device in the profile instead.

> [!TIP]
> **Check IPv6 first**
>
> If the device already has IPv6 internet access, open **Services → Zapret2 → Settings → Main settings** in LuCI.
> If `DISABLE_IPV6` is checked, uncheck it and click **Save & Apply**. This enables IPv6 processing in the main Zapret2 service for the whole network.
>
> Reopen YouTube. If the feed, thumbnails and videos load, you can skip this package.

You need LuCI, `opkg` and a working [Zapret2](https://github.com/remittor/zapret-openwrt/wiki/Installing-zapret%E2%80%90openwrt-packages) installation. Each device must get its IPv4 address from the router over DHCP. [Check compatibility](docs/COMPATIBILITY.md)

**Resource use.** On a Cudy WR3000S, a pre-release build used about 76 KiB of storage. One profile averaged 0.32% CPU without video playback. In a separate ARM64 test, one idle profile used about 1.5 MiB of RAM. [Check your router](PERFORMANCE.md)

## Install

1. Download `luci-app-zapret2-profiles_1.0.0_all.ipk` from [Releases](https://github.com/mahenzon/luci-app-zapret2-profiles/releases). If you have the ZIP, extract it and use the `.ipk` inside.
2. In your router's web interface, open **System → Software → Upload Package…**. Select the `.ipk` and confirm installation.
3. Open **Services → Zapret2 Profiles**. If the menu entry is missing, sign out of LuCI and sign back in.

## Example setup for the YouTube app on a TV

1. Turn on the TV. Under **Profile 1 → Devices**, select your TV. If it's missing, enter the MAC address of its current Wi-Fi or Ethernet connection.
2. Leave **Use this profile** checked. The first profile already has the `YouTube TV · fake + multisplit` strategy and three domains.
3. Check **Enable profiles** and click **Save & Apply**.

Wait about 30 seconds, then click **Refresh status**. When the first profile shows **Active**, reopen the official YouTube app on the TV. Scroll to a new row, check the thumbnails and play a video.

[Example TV profile](docs/images/active.png) · [Other devices and domains](docs/COMPATIBILITY.md#other-devices-and-domains) · [Troubleshooting](docs/COMPATIBILITY.md#troubleshooting)

## Turn profiles off

Uncheck **Enable profiles** and click **Save & Apply**. Your device and domain lists stay saved.

[Backup](docs/COMPATIBILITY.md#backup) · [MIT license](LICENSE)
