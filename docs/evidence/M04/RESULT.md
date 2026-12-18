# M04 · O‘zbekcha tahlil — dalil

Build: `b5dda8a484229da8` · yaratildi 2026-12-17T20:16:16.849Z

Kod: packages/analysis/{analyse,normalize,cards}.js

Buyruqlar: npm run lint · npm run typecheck · npm test · npm run test:e2e · npm run evaluate · npm run package · npm run trace

Qo‘shimcha dalil fayllari: M04/channel.json (24 sintetik kanal holati)

## T guruhlari

|T|Holat|Avtomatik|Sinovlar / izoh|
|---|---|---|---|
|T01|PASS|3/3|unit: [M04.01][T01] “Oldin pul, keyin admin” → paymentBeforeControl only, quote = original slice<br>unit: [M04.09][T01] normalisation maps Cyrillic and apostrophe variants to one form<br>e2e: [M04.01][T01] seller message → risk card, original quote, ask for link<br>fixture: kanal holatlari 24/24|
|T02|PASS|1/1|unit: [M04.02][T02] Cyrillic variant equals Latin; reversed order is not pay-first<br>fixture: kanal holatlari 24/24|
|T03|PASS|1/1|unit: [M04.03][T03] urgent advance Latin + Cyrillic → two evidences, safe reply<br>fixture: kanal holatlari 24/24|
|T04|PASS|8/8|unit: [M04.04][T04] negation, question and discount are not demands<br>unit: [M04.08][T04] reported speech with warning → need_info not risk<br>unit: [M04.10][T04] Uzcard/Humo/Visa: grouped and solid forms, network and Luhn<br>unit: [M04.10][T04] Uzcard prefix with a typo is kept and flagged; other bad Luhn numbers are ignored<br>unit: [M04.10][T04] phone numbers, amounts, 20-digit accounts and longer runs are not cards<br>unit: [M04.10][T04] masking keeps length and offsets, hides middle digits only<br>unit: [M04.10][T04] analyse returns cards; card digits are never read as an amount<br>e2e: [M04.04][T04] negation/question texts → no risk verdict<br>fixture: kanal holatlari 24/24|
|T05|PASS|2/2|unit: [M04.05][T05] both rules + sample link → no missing-link question<br>unit: [M04.10][T01-T05] synthetic channel cases C1–C24 (lab/channel-cases.json copy) pass<br>fixture: kanal holatlari 24/24|
|T06|PASS|2/2|unit: [M04.06][T06] emoji, apostrophes, newlines, mixed script: every slice equals quote<br>unit: [M04.06][T06] empty and over-limit input → invalid_input, no positive verdict, no silent cut|
|T38|PASS|0/0|Muzlatilgan baholash bajarildi (nazorat MUSTAQIL EMAS). Natija docs/evidence/M13/evaluation.json — bu o‘lchov bajarilganini bildiradi, sifat chegarasini emas.|

## Audit qatorlari (kutilgan → kuzatilgan)

|ID|Xavf|Kutilgan (qabul)|Kuzatilgan holat|
|---|---|---|---|
|M04.01|Kirill moslashda xato|зудлик va ҳозир mos keladi|PASS|
|M04.02|Emoji indeksni siljitadi|original.slice aynan quote|PASS|
|M04.03|Savol buyruq deb olinadi|“to‘lashim shartmi?” talab emas|PASS|
|M04.04|Inkor butun matnga tarqaladi|“Yetkazish bepul emas. Hozir avans bering” saqlanadi|PASS|
|M04.05|Muddatlar chalkashadi|yetkazish vaqti bosim emas|PASS|
|M04.06|Tartib teskari|“oldin admin, keyin pul” boshqa natija|PASS|
|M04.07|Yakka so‘zga haddan ziyod ishonch|“Avans” uchun savol qaytadi|PASS|
|M04.08|Kalit sizib chiqadi|kutilgan javobni o‘zgartirish tahlilga ta’sir qilmaydi|PASS|
