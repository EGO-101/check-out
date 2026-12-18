# M07 · Telegram identifikatsiyasi — dalil

Build: `b5dda8a484229da8` · yaratildi 2026-12-17T20:16:16.849Z

Kod: apps/api/adapters.js (TelegramAdapter) · engine.createDeal/recheck

Buyruqlar: npm run lint · npm run typecheck · npm test · npm run test:e2e · npm run evaluate · npm run package · npm run trace


## T guruhlari

|T|Holat|Avtomatik|Sinovlar / izoh|
|---|---|---|---|
|T17|PASS|2/2|unit: [M07.02][T17] offer validation: same role, bad amount, currency, windows<br>unit: [M07.04][T17] seller not creator / personal account / bot not admin → no offer, no hold|
|T18|PASS|2/2|unit: [M07.01][T18] termsHash is canonical and changes with any term<br>unit: [M08.02][T18] one consent is not enough; stale terms/version refused; revise = new offer, consents reset|
|T19|PASS|1/1|unit: [M09.06][T19] channel rename keeps same id and terms hash|
|T20|PASS|2/2|unit: [M09.02][T20] buyer only administrator → wait, payout 0<br>e2e: [M09.02][T20][T21] path 1: admin ≠ owner waits; owner + window → exactly one release|
|T21|PASS|3/3|unit: [M08.01][T21] transition table: finals are terminal, unknown pairs denied<br>unit: [M09.03][T21] buyer creator: wait for dispute window, then exactly one release → released<br>e2e: [M09.02][T20][T21] path 1: admin ≠ owner waits; owner + window → exactly one release|
|T22|PASS|1/1|unit: [M09.04][T22] third-party creator / channel id change / telegram timeout → review, no money moves|
|T23|PASS|1/1|unit: [M09.07][T23] bot rights lost → review; restoring does not finish on old evidence|

## Audit qatorlari (kutilgan → kuzatilgan)

|ID|Xavf|Kutilgan (qabul)|Kuzatilgan holat|
|---|---|---|---|
|M07.01|O‘zini xaridor deb tanishtirish|kiritilgan boshqa ID rad|PASS|
|M07.02|Taklifni qayta ishlatish|ikkinchi qabul rad|PASS|
|M07.03|O‘ziga savdo|bitta ID bilan bitim ochilmaydi|PASS|
|M07.04|Sotuvchi faqat administrator|band boshlanmaydi|PASS|
|M07.05|Username o‘zgardi|yangi nom shartlarni o‘zgartirmaydi|PASS|
|M07.06|Bot holati noma’lum|yo‘q bo‘lsa review|PASS|
|M07.07|Hodisa yakun sifatida olindi|chat_member yolg‘iz chiqim yaratmaydi|PASS|
|M07.08|Shaxsiy akkaunt ham sotiladi|boshqa aktiv bloklanadi|PASS|
