# Zapret2 Profiles для OpenWrt

[English](README.en.md) · [Совместимость и ресурсы](docs/COMPATIBILITY.md) · [Диагностика](docs/COMPATIBILITY.md#диагностика)

В LuCI можно выбрать устройства и задать для них отдельную стратегию Zapret2 на нужных доменах. Остальные устройства сохранят свои настройки.

Для установки нужны LuCI, `opkg` и работающий [Zapret2](https://github.com/remittor/zapret-openwrt/wiki/Installing-zapret%E2%80%90openwrt-packages).

> [!TIP]
> Если на устройстве работает IPv6, сначала проверьте **Службы → Zapret2 → Settings → Main settings**. Снимите галочку `DISABLE_IPV6` и примените настройки. Это включит обработку IPv6 для всей сети. Если YouTube заработал, пакет не нужен.

## Установка и обновление

Устанавливайте обновление поверх версии 1.0.x. Если `opkg` упомянет [`zapret2_profiles-opkg`](docs/COMPATIBILITY.md#диагностика), ваши настройки сохранены.

1. Скачайте `luci-app-zapret2-profiles_1.1.0_all.ipk` из [Releases](https://github.com/mahenzon/luci-app-zapret2-profiles/releases) или извлеките IPK из ZIP.
2. В LuCI откройте **Система → Пакеты → Загрузить пакет…**, выберите IPK и подтвердите установку.
3. Откройте **Службы → Zapret2 Profiles**. Если пункта нет, заново войдите в LuCI.

## YouTube на телевизоре

1. Включите телевизор и выберите его в **Profile 1 → Devices**. Если его нет в списке, введите MAC-адрес текущего подключения.
2. Оставьте галочку **Use this profile**, стратегию `YouTube TV · fake + multisplit` и три заданных домена.
3. Включите **Enable profiles** и нажмите **Сохранить и применить**.
4. Через 30 секунд нажмите **Refresh status**. Когда появится [**Active**](docs/images/active.png), заново откройте YouTube на телевизоре и проверьте ленту, обложки и видео.

Чтобы [задать свою стратегию](docs/COMPATIBILITY.md#свои-стратегии), нажмите **Edit** рядом с **Strategy**.

Чтобы отключить профили и сохранить настройки, снимите галочку **Enable profiles** и примените изменения.

[Другие устройства](docs/COMPATIBILITY.md#другие-устройства-и-домены) · [Резервная копия](docs/COMPATIBILITY.md#резервная-копия) · [Лицензия MIT](LICENSE)
