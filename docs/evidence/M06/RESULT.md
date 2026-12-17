# M06 · Natija va maxfiylik — dalil

Build: `83f2179cad8cd601` · yaratildi 2026-12-16T17:38:46.560Z

Kod: packages/ui/{panel,strings,history}.js

Buyruqlar: npm run lint · npm run typecheck · npm test · npm run test:e2e · npm run evaluate · npm run package · npm run trace


## T guruhlari

|T|Holat|Avtomatik|Sinovlar / izoh|
|---|---|---|---|
|T07|PASS|2/2|unit: [M04.07][T07] local analysis failure → error, values null, no verdict<br>unit: [M05.06][T07] source adapter timeout/error → explicit status, never a match|
|T15|PASS|3/3|unit: [M12.02][T15] logs contain no bodies, cookies, csrf, ids or amounts<br>unit: [M06.06][T15] history off by default; on → only time+type; limits; clear<br>e2e: [M06.06][T15] history is opt-in and stores time + type only|
|T16|PASS|3/3|unit: [M11.02][T16] session cookie is HttpOnly + SameSite=Strict; GET without session → null, no 401 noise<br>unit: [M11.07][T16] unknown routes / scenarios / path traversal refused<br>e2e: [M06.07][T16] no real payment fields anywhere; demo marks visible|

## Audit qatorlari (kutilgan → kuzatilgan)

|ID|Xavf|Kutilgan (qabul)|Kuzatilgan holat|
|---|---|---|---|
|M06.01|Ulanish uzilganda signal yo‘qoladi|xavf va timeout birga ko‘rinadi|PASS|
|M06.02|Kafolat taassuroti|normal xabarda ham mavjud|PASS|
|M06.03|Nusxa olinmadi|rad etilsa matnni belgilash|PASS|
|M06.04|Qoralama shaxsni ochadi|telefon va havola ko‘chmaydi|PASS|
|M06.05|Karta raqami yig‘iladi|erkin maydon yo‘q|PASS|
|M06.06|Tarix ortiqcha saqlanadi|kalitlarda matn va rasm yo‘q|PASS|
|M06.07|Tarix va bitimni adashtirish|tarix tozalangach bitim izohi qoladi|PASS|
|M06.08|Noto‘g‘ri tashqi xabar|tarmoqda murojaat paydo bo‘lmaydi|PASS|
