# Zapret2 Profiles for OpenWrt

[По-русски](README.md) · [Compatibility and resources](docs/COMPATIBILITY.en.md) · [Troubleshooting](docs/COMPATIBILITY.en.md#troubleshooting)

Choose devices in LuCI and give them a separate Zapret2 strategy for specific domains. Other devices keep their settings.

You need LuCI, `opkg` and a working [Zapret2](https://github.com/remittor/zapret-openwrt/wiki/Installing-zapret%E2%80%90openwrt-packages) installation.

> [!TIP]
> If the device has IPv6 internet access, first check **Services → Zapret2 → Settings → Main settings**. Uncheck `DISABLE_IPV6` and click **Save & Apply**. This enables IPv6 processing for the whole network. If YouTube works, skip this package.

## Install or upgrade

Install directly over version 1.0.x. If `opkg` mentions [`zapret2_profiles-opkg`](docs/COMPATIBILITY.en.md#troubleshooting), it kept your settings.

1. Download `luci-app-zapret2-profiles_1.1.0_all.ipk` from [Releases](https://github.com/mahenzon/luci-app-zapret2-profiles/releases) or extract the IPK from the ZIP.
2. In LuCI, open **System → Software → Upload Package…**, select the IPK and confirm installation.
3. Open **Services → Zapret2 Profiles**. If the menu entry is missing, sign out and back in.

## YouTube on a TV

1. Turn on the TV and select it under **Profile 1 → Devices**. If it's missing, enter the MAC address of its current connection.
2. Leave **Use this profile** checked. Keep the default `YouTube TV · fake + multisplit` strategy and three domains.
3. Check **Enable profiles** and click **Save & Apply**.
4. After 30 seconds, click **Refresh status**. Once you see [**Active**](docs/images/active.png), reopen YouTube on the TV and check the feed, thumbnails and playback.

To [use your own strategy](docs/COMPATIBILITY.en.md#custom-strategies), click **Edit** beside **Strategy**.

To turn profiles off and keep your settings, uncheck **Enable profiles** and click **Save & Apply**.

[Other devices](docs/COMPATIBILITY.en.md#other-devices-and-domains) · [Backup](docs/COMPATIBILITY.en.md#backup) · [MIT license](LICENSE)
