# M05 · Havola va ochiq profil — dalil

Build: `b5dda8a484229da8` · yaratildi 2026-12-17T20:16:16.849Z

Kod: packages/sources/{parse,catalog}.js

Buyruqlar: npm run lint · npm run typecheck · npm test · npm run test:e2e · npm run evaluate · npm run package · npm run trace


## T guruhlari

|T|Holat|Avtomatik|Sinovlar / izoh|
|---|---|---|---|
|T07|PASS|2/2|unit: [M04.07][T07] local analysis failure → error, values null, no verdict<br>unit: [M05.06][T07] source adapter timeout/error → explicit status, never a match|
|T12|PASS|3/3|unit: [M05.01][T12] full URL → host only shown, query/fragment dropped, nothing opened<br>unit: [M05.05][T12] credentials and non-http schemes rejected<br>e2e: [M05.01][T12] URL is compared locally: host only, nothing opened, no query sent|
|T13|PASS|3/3|unit: [M05.02][T13] look-alike domain is a mismatch, not a match<br>unit: [M05.03][T13] @handle gives no ownership verdict; private invite is not forwarded<br>unit: [M05.04][T13] two channels in one text → two candidates (user must choose)|

## Audit qatorlari (kutilgan → kuzatilgan)

|ID|Xavf|Kutilgan (qabul)|Kuzatilgan holat|
|---|---|---|---|
|M05.01|Domen o‘xshashligi|shop.example.other.example mos emas|PASS|
|M05.02|URLda maxfiy parametr|jurnal va adapter ularga ega emas|PASS|
|M05.03|Havolada login bor|alternativ oddiy domen so‘raladi|PASS|
|M05.04|Yopiq taklif|tashqi chaqiruv nol|PASS|
|M05.05|Bir necha nomzod|birinchisi o‘z-o‘zidan tanlanmaydi|PASS|
|M05.06|Eski manba|“jonli” degan xabar yo‘q|PASS|
|M05.07|Topilmagan domen|yashil kafolat yo‘q|PASS|
|M05.08|Profil borligi egalikka tenglashadi|topilgan kanalda ham egalik hali noma’lum|PASS|
