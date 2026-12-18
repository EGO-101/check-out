# M02 · Chrome ruxsati — dalil

Build: `b5dda8a484229da8` · yaratildi 2026-12-17T20:16:16.849Z

Kod: apps/extension/{worker,scan-guard,sidepanel}.js · manifest.json

Buyruqlar: npm run lint · npm run typecheck · npm test · npm run test:e2e · npm run evaluate · npm run package · npm run trace


## T guruhlari

|T|Holat|Avtomatik|Sinovlar / izoh|
|---|---|---|---|
|T08|BLOCKED|0/0|Haqiqiy Chrome’da ikonka bosish → captureVisibleTab avtomatik sinovda bajarilmadi (brended Chrome --load-extension ni o‘chirgan; foydalanuvchi imo-ishorasi kerak). Qo‘riqchi mantiq T09 da soxta chrome API bilan sinalgan. “Chrome tasdiqlandi” deb yozilmaydi.|
|T09|PASS|3/3|unit: [M02.03][T09] scan needs fresh grant; tab switch / navigation / reuse cancel it<br>unit: [M02.04][T09] page changing during capture discards the image<br>unit: [M02.05][T09] browser-internal pages cannot be scanned|
|T14|PASS|2/2|unit: [M11.01][T14] health and static: CSP, nosniff, no-store, loopback origin<br>e2e: [M14.05][T14] API down → deal page shows failure, never success|
|T37|PASS|4/4|lint: manifest faqat sidePanel+activeTab, masofaviy kod yo‘q; THIRD_PARTY_NOTICES.md; dist/vendor/MANIFEST.json checksumlari; sirlar skaneri.<br>unit: [M02.07][T37] manifest: only sidePanel + activeTab + scripting, no host permissions, no remote code in CSP<br>unit: [M14.02][T37] third-party notices list every vendored component with licence<br>unit: [M14.03][T37] built vendor files match their recorded SHA-256 and source<br>unit: [M14.04][T37] no secrets or local data in the source tree that ships|

## Audit qatorlari (kutilgan → kuzatilgan)

|ID|Xavf|Kutilgan (qabul)|Kuzatilgan holat|
|---|---|---|---|
|M02.01|Keng host ruxsati|all_urls va doimiy content script yo‘q|PARTIAL|
|M02.02|Panelning o‘zi ruxsat deb olinadi|ruxsatsiz holat qo‘lda kirishga qaytadi|PARTIAL|
|M02.03|Boshqa oyna faollashadi|boshqa oynaning rasmi chiqmaydi|PASS|
|M02.04|Bir tab qayta yuklanadi|bir xil URL bilan ham qayta rozilik|PASS|
|M02.05|Sahifada maxfiy qism ko‘rinadi|bekor qilishda capture chaqirilmaydi|PASS|
|M02.06|Service worker uxlaydi|tiklanganda eski vazifa bajarilmaydi|PARTIAL|
|M02.07|Cheklangan sahifa|fayl va browser sozlamasi uchun paste ko‘rinadi|PASS|
|M02.08|Bir nechta skan ustma-ust|avvalgi javob yangi tasvirni almashtirmaydi|PARTIAL|
