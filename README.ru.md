# Zapret2 Profiles для OpenWrt

[English](README.md)

Если на телевизоре не загружается лента YouTube, задайте ему отдельную стратегию Zapret2. Телефоны и компьютеры продолжат работать с прежними настройками.

Для установки нужны LuCI и `opkg`. [Zapret2](https://github.com/remittor/zapret-openwrt/wiki/Installing-zapret%E2%80%90openwrt-packages) уже должен работать с очередью 300. Телевизор должен получать IPv4-адрес по DHCP. [Совместимость](docs/COMPATIBILITY.ru.md)

## Установка

1. Скачайте `luci-app-zapret2-profiles_1.0.0_all.ipk` из [Releases](https://github.com/mahenzon/luci-app-zapret2-profiles/releases). Если у вас ZIP, распакуйте его и возьмите оттуда файл `.ipk`.
2. В LuCI откройте **Система → Пакеты** (System → Software). Нажмите **Загрузить пакет…** (Upload Package…), выберите файл `.ipk` и подтвердите установку.
3. Откройте **Службы → Zapret2 Profiles** (Services → Zapret2 Profiles). Если пункт не появился, выйдите из LuCI и войдите снова.

## YouTube на телевизоре

1. Включите телевизор и выберите его в **Profile 1 → Devices**. Если телевизора нет в списке, введите MAC-адрес его текущего подключения (Wi-Fi или Ethernet).
2. Оставьте галочку **Use this profile**. Стратегия `YouTube TV · fake + multisplit` и три домена уже заданы.
3. Включите **Enable profiles** и нажмите **Сохранить и применить** (Save & Apply).

Примерно через 30 секунд нажмите **Refresh status**. Если у первого профиля статус `Active`, заново откройте YouTube на телевизоре, прокрутите ленту и запустите видео.

[Пример настроенного профиля](docs/images/active.png) · [Что делать, если не работает](docs/COMPATIBILITY.ru.md#диагностика)

## Как отключить

Снимите галочку **Enable profiles** и нажмите «Сохранить и применить». Списки устройств и доменов останутся на роутере.

[Другие устройства и домены](docs/COMPATIBILITY.ru.md#другие-устройства-и-домены) · [Резервная копия](docs/COMPATIBILITY.ru.md#резервная-копия) · [Лицензия MIT](LICENSE)
