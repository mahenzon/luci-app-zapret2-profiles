# Zapret2 Profiles 1.0.0 · OpenWrt IPK r3

Choose a separate IPv4 HTTPS strategy for a TV or another DHCP client in LuCI. Three profiles share the existing Zapret2 installation. Each supports up to 16 devices and eight exact hostnames. A fresh installation starts with profiles off and no devices selected.

**Download** `luci-app-zapret2-profiles_1.0.0-r3.zip` for the installer, guides in English and Russian, screenshots, source, MIT license and checksums. For just the installer, use `luci-app-zapret2-profiles_1.0.0-r3_all.ipk`. Verify downloads against `SHA256SUMS`.

**Requirements** include opkg, firewall4 and an existing compatible Zapret2 installation using queue 300. The TV preset was tested with OpenWrt 24.10.4 on Cudy WR3000S v1 and nfqws2 0.9.20260307. Check the compatibility table in the guide before enabling profiles.

1. Upload the IPK in **System → Software → Upload Package**.
2. Open **Services → Zapret2 Profiles**. Select the TV in **Profile 1 → Devices**. Keep the preset domains and strategy.
3. Turn on **Enable profiles** and click **Save & Apply**. Wait about 30 seconds, reopen YouTube, scroll to a new row and play a video.

The official YouTube app on a Samsung Tizen TV (2024) loaded the feed, thumbnails and a 4K video. If titles load without thumbnails, check that **Exact domains** includes `i.ytimg.com`. IPv6 and QUIC are outside the profile.

## Установка

В архиве `luci-app-zapret2-profiles_1.0.0-r3.zip` есть установщик, инструкции на двух языках, снимки экрана, исходный код, лицензия MIT и контрольные суммы. Если нужен только установщик, скачайте `luci-app-zapret2-profiles_1.0.0-r3_all.ipk`. Сверьте контрольные суммы скачанных файлов со значениями в `SHA256SUMS`.

Нужны opkg, firewall4 и работающий Zapret2 с очередью 300. Настройки для телевизора проверили на Cudy WR3000S v1 с OpenWrt 24.10.4 и nfqws2 0.9.20260307. Перед установкой проверьте по таблице совместимости в инструкции, подходит ли пакет для вашего роутера.

1. Загрузите IPK через **System → Software → Upload Package**.
2. Откройте **Services → Zapret2 Profiles** и выберите телевизор в **Profile 1 → Devices**. Оставьте исходные домены и стратегию.
3. Включите **Enable profiles** и нажмите **Save & Apply**. Подождите около 30 секунд, заново откройте YouTube, прокрутите ленту до новых роликов и запустите видео.

На телевизоре Samsung с Tizen (2024) официальное приложение YouTube загрузило ленту и обложки. Видео запустилось в 4K. Если видны названия роликов, а обложки не загружаются, проверьте, есть ли `i.ytimg.com` в списке **Exact domains**. Профиль не обрабатывает IPv6 и QUIC.
