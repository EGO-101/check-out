# M14 · Paket va mualliflik — dalil

Build: `b5dda8a484229da8` · yaratildi 2026-12-17T20:16:16.849Z

Kod: tools/{build,package,lint}.mjs

Buyruqlar: npm run lint · npm run typecheck · npm test · npm run test:e2e · npm run evaluate · npm run package · npm run trace

Qo‘shimcha dalil fayllari: M14/package.json, M14/*.png (ekran rasmlari)

## T guruhlari

|T|Holat|Avtomatik|Sinovlar / izoh|
|---|---|---|---|
|T14|PASS|2/2|unit: [M11.01][T14] health and static: CSP, nosniff, no-store, loopback origin<br>e2e: [M14.05][T14] API down → deal page shows failure, never success|
|T37|PASS|4/4|lint: manifest faqat sidePanel+activeTab, masofaviy kod yo‘q; THIRD_PARTY_NOTICES.md; dist/vendor/MANIFEST.json checksumlari; sirlar skaneri.<br>unit: [M02.07][T37] manifest: only sidePanel + activeTab + scripting, no host permissions, no remote code in CSP<br>unit: [M14.02][T37] third-party notices list every vendored component with licence<br>unit: [M14.03][T37] built vendor files match their recorded SHA-256 and source<br>unit: [M14.04][T37] no secrets or local data in the source tree that ships|
|T40|PASS|1/1|Video yozilmadi, slayd ijrosi o‘lchanmadi. Ssenariy docs/pitch.md va docs/video.md da.<br>e2e: [ACC][T40] sign up → check saved to the account (time + type only) → sign out → sign in|
|T42|PARTIAL|0/0|ZIP smoke PASS: bo‘sh joyli yo‘lga ochildi (Windows tar), internetsiz loopback server, uch yakun + qayta boshlash, 14/14 tekshiruv. Toza Chrome profili — e2e (har yurishda yangi profil). Qo‘llanma bo‘yicha odam yurishi va jamoa maydonlari (docs/application.md) to‘ldirilmagan.|

## Audit qatorlari (kutilgan → kuzatilgan)

|ID|Xavf|Kutilgan (qabul)|Kuzatilgan holat|
|---|---|---|---|
|M14.01|Lockfile yo‘q|build takrorlanadi|PARTIAL|
|M14.02|Absolute yo‘l|bo‘sh joyli yangi papkada ochiladi|PASS|
|M14.03|Runtime yetishmaydi|aniq tiklash amali|PASS|
|M14.04|Port band|ikkinchi nusxa boshqa servisga ulanmaydi|PASS|
|M14.05|CDN ishlamaydi|offline so‘rov nol|PASS|
|M14.06|Sirlar ZIPga kiradi|env va DB yo‘q|PARTIAL|
|M14.07|Aktiv huquqi noaniq|noma’lum aktiv chiqarilmaydi|PARTIAL|
|M14.08|Video/taqdimot ochilmaydi|dalil jadvalida format va davomiylik|PARTIAL|
