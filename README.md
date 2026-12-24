# Zapret2 Profiles for OpenWrt

[Русская инструкция](README.ru.md)

If YouTube works on your phone but the TV app won't load the home feed, give the TV its own Zapret2 strategy. Other devices keep their existing settings.

You need LuCI, `opkg` and [Zapret2](https://github.com/remittor/zapret-openwrt/wiki/Installing-zapret%E2%80%90openwrt-packages) running on queue 300. The TV must get its IPv4 address from the router over DHCP. [Check compatibility](docs/COMPATIBILITY.md)

## Install

1. Download `luci-app-zapret2-profiles_1.0.0_all.ipk` from [Releases](https://github.com/mahenzon/luci-app-zapret2-profiles/releases). If you have the ZIP, extract it and use the `.ipk` inside.
2. In your router's web interface, open **System → Software → Upload Package…**. Select the `.ipk` and confirm installation.
3. Open **Services → Zapret2 Profiles**. If the menu entry is missing, sign out of LuCI and sign back in.

## Set up YouTube on your TV

1. Turn on the TV. Under **Profile 1 → Devices**, select your TV. If it's missing, enter the MAC address of its current Wi-Fi or Ethernet connection.
2. Leave **Use this profile** checked. The first profile already has the `YouTube TV · fake + multisplit` strategy and three domains.
3. Check **Enable profiles** and click **Save & Apply**.

Wait about 30 seconds, then click **Refresh status**. When the first profile shows **Active**, reopen YouTube on the TV, scroll to a new row and play a video.

[Example TV profile](docs/images/active.png) · [Troubleshooting](docs/COMPATIBILITY.md#troubleshooting)

## Turn profiles off

Uncheck **Enable profiles** and click **Save & Apply**. Your device and domain lists stay saved.

[Other devices and domains](docs/COMPATIBILITY.md#other-devices-and-domains) · [Backup](docs/COMPATIBILITY.md#backup) · [MIT license](LICENSE)
