# TRACE — audit ID → kod → T sinov → dalil → holat

Yaratildi: 2026-12-17T20:16:16.849Z · build b5dda8a484229da8 · `npm run trace` bilan qayta hosil qilinadi.

Avtomatik sinovlar: unit 70/70, e2e (Google Chrome) 19/19. Guruhlar: PASS 38, PARTIAL 2, FAIL 0, BLOCKED 1, NOT RUN 1.

Holat qoidasi: guruh PASS faqat kamida bitta avtomatik sinov o‘tib, hech biri yiqilmaganda. Qo‘lda tekshirilmagan yoki muhit yo‘q bo‘lsa NOT RUN / BLOCKED / PARTIAL qoladi.

## Birinchi sahifa guruhlari

|T|Holat|Avtomatik|Izoh|
|---|---|---|---|
|T01|**PASS**|3/3|unit: [M04.01][T01] “Oldin pul, keyin admin” → paymentBeforeControl only, quote = original slice; unit: [M04.09][T01] normalisation maps Cyrillic and apostrophe variants to one form|
|T04|**PASS**|8/8|unit: [M04.04][T04] negation, question and discount are not demands; unit: [M04.08][T04] reported speech with warning → need_info not risk|
|T08|**BLOCKED**|0/0|Haqiqiy Chrome’da ikonka bosish → captureVisibleTab avtomatik sinovda bajarilmadi (brended Chrome --load-extension ni o‘chirgan; foydalanuvchi imo-ishorasi kerak). Qo‘riqchi mantiq T09 da soxta chrome API bilan sinalgan. “Chrome tasdiqlandi” deb yozilmaydi.|
|T10|**PASS**|2/2|unit: [M03.04][T10] OCR: uncertain digits / low-confidence tokens flagged for confirmation; e2e: [M03.01][T10] OCR on a synthetic image: raw + editable text, flagged number must be confirmed|
|T20|**PASS**|2/2|unit: [M09.02][T20] buyer only administrator → wait, payout 0; e2e: [M09.02][T20][T21] path 1: admin ≠ owner waits; owner + window → exactly one release|
|T21|**PASS**|3/3|unit: [M08.01][T21] transition table: finals are terminal, unknown pairs denied; unit: [M09.03][T21] buyer creator: wait for dispute window, then exactly one release → released|
|T26|**PASS**|3/3|unit: [M09.09][T26] continuous no-transfer history → one refund after windows; unit: [M09.10][T26] history gap → review instead of refund; timeout reading → review|
|T28|**PASS**|1/1|unit: [M10.02][T28] lost release response → reconciling → same key query → released once|
|T31|**PASS**|3/3|unit: [M11.08][T31] full path over HTTP: dispute before payout blocks both directions; unit: [M10.06][T31] dispute saved before worker send → no release, no refund (both orders)|
|T42|**PARTIAL**|0/0|ZIP smoke PASS: bo‘sh joyli yo‘lga ochildi (Windows tar), internetsiz loopback server, uch yakun + qayta boshlash, 14/14 tekshiruv. Toza Chrome profili — e2e (har yurishda yangi profil). Qo‘llanma bo‘yicha odam yurishi va jamoa maydonlari (docs/application.md) to‘ldirilmagan.|

## T01–T42

|T|Holat|Avtomatik|Sinovlar / izoh|
|---|---|---|---|
|T01|PASS|3/3|unit: [M04.01][T01] “Oldin pul, keyin admin” → paymentBeforeControl only, quote = original slice<br>unit: [M04.09][T01] normalisation maps Cyrillic and apostrophe variants to one form<br>e2e: [M04.01][T01] seller message → risk card, original quote, ask for link<br>fixture: kanal holatlari 24/24|
|T02|PASS|1/1|unit: [M04.02][T02] Cyrillic variant equals Latin; reversed order is not pay-first<br>fixture: kanal holatlari 24/24|
|T03|PASS|1/1|unit: [M04.03][T03] urgent advance Latin + Cyrillic → two evidences, safe reply<br>fixture: kanal holatlari 24/24|
|T04|PASS|8/8|unit: [M04.04][T04] negation, question and discount are not demands<br>unit: [M04.08][T04] reported speech with warning → need_info not risk<br>unit: [M04.10][T04] Uzcard/Humo/Visa: grouped and solid forms, network and Luhn<br>unit: [M04.10][T04] Uzcard prefix with a typo is kept and flagged; other bad Luhn numbers are ignored<br>unit: [M04.10][T04] phone numbers, amounts, 20-digit accounts and longer runs are not cards<br>unit: [M04.10][T04] masking keeps length and offsets, hides middle digits only<br>unit: [M04.10][T04] analyse returns cards; card digits are never read as an amount<br>e2e: [M04.04][T04] negation/question texts → no risk verdict<br>fixture: kanal holatlari 24/24|
|T05|PASS|2/2|unit: [M04.05][T05] both rules + sample link → no missing-link question<br>unit: [M04.10][T01-T05] synthetic channel cases C1–C24 (lab/channel-cases.json copy) pass<br>fixture: kanal holatlari 24/24|
|T06|PASS|2/2|unit: [M04.06][T06] emoji, apostrophes, newlines, mixed script: every slice equals quote<br>unit: [M04.06][T06] empty and over-limit input → invalid_input, no positive verdict, no silent cut|
|T07|PASS|2/2|unit: [M04.07][T07] local analysis failure → error, values null, no verdict<br>unit: [M05.06][T07] source adapter timeout/error → explicit status, never a match|
|T08|BLOCKED|0/0|Haqiqiy Chrome’da ikonka bosish → captureVisibleTab avtomatik sinovda bajarilmadi (brended Chrome --load-extension ni o‘chirgan; foydalanuvchi imo-ishorasi kerak). Qo‘riqchi mantiq T09 da soxta chrome API bilan sinalgan. “Chrome tasdiqlandi” deb yozilmaydi.|
|T09|PASS|3/3|unit: [M02.03][T09] scan needs fresh grant; tab switch / navigation / reuse cancel it<br>unit: [M02.04][T09] page changing during capture discards the image<br>unit: [M02.05][T09] browser-internal pages cannot be scanned|
|T10|PASS|2/2|unit: [M03.04][T10] OCR: uncertain digits / low-confidence tokens flagged for confirmation<br>e2e: [M03.01][T10] OCR on a synthetic image: raw + editable text, flagged number must be confirmed|
|T11|PASS|2/2|unit: [M03.02][T11] file type sniffed from bytes, not extension; limits fixed<br>e2e: [M03.02][T11] non-image file → reason shown, nothing analysed|
|T12|PASS|3/3|unit: [M05.01][T12] full URL → host only shown, query/fragment dropped, nothing opened<br>unit: [M05.05][T12] credentials and non-http schemes rejected<br>e2e: [M05.01][T12] URL is compared locally: host only, nothing opened, no query sent|
|T13|PASS|3/3|unit: [M05.02][T13] look-alike domain is a mismatch, not a match<br>unit: [M05.03][T13] @handle gives no ownership verdict; private invite is not forwarded<br>unit: [M05.04][T13] two channels in one text → two candidates (user must choose)|
|T14|PASS|2/2|unit: [M11.01][T14] health and static: CSP, nosniff, no-store, loopback origin<br>e2e: [M14.05][T14] API down → deal page shows failure, never success|
|T15|PASS|3/3|unit: [M12.02][T15] logs contain no bodies, cookies, csrf, ids or amounts<br>unit: [M06.06][T15] history off by default; on → only time+type; limits; clear<br>e2e: [M06.06][T15] history is opt-in and stores time + type only|
|T16|PASS|3/3|unit: [M11.02][T16] session cookie is HttpOnly + SameSite=Strict; GET without session → null, no 401 noise<br>unit: [M11.07][T16] unknown routes / scenarios / path traversal refused<br>e2e: [M06.07][T16] no real payment fields anywhere; demo marks visible|
|T17|PASS|2/2|unit: [M07.02][T17] offer validation: same role, bad amount, currency, windows<br>unit: [M07.04][T17] seller not creator / personal account / bot not admin → no offer, no hold|
|T18|PASS|2/2|unit: [M07.01][T18] termsHash is canonical and changes with any term<br>unit: [M08.02][T18] one consent is not enough; stale terms/version refused; revise = new offer, consents reset|
|T19|PASS|1/1|unit: [M09.06][T19] channel rename keeps same id and terms hash|
|T20|PASS|2/2|unit: [M09.02][T20] buyer only administrator → wait, payout 0<br>e2e: [M09.02][T20][T21] path 1: admin ≠ owner waits; owner + window → exactly one release|
|T21|PASS|3/3|unit: [M08.01][T21] transition table: finals are terminal, unknown pairs denied<br>unit: [M09.03][T21] buyer creator: wait for dispute window, then exactly one release → released<br>e2e: [M09.02][T20][T21] path 1: admin ≠ owner waits; owner + window → exactly one release|
|T22|PASS|1/1|unit: [M09.04][T22] third-party creator / channel id change / telegram timeout → review, no money moves|
|T23|PASS|1/1|unit: [M09.07][T23] bot rights lost → review; restoring does not finish on old evidence|
|T24|PASS|2/2|unit: [M09.01][T24] hold confirmation checks signature, deal, ref, amount, currency, length<br>unit: [M09.08][T24] bad hold confirmations never reach held|
|T25|PASS|2/2|unit: [M09.05][T25] boundary: one second before and after hold expiry<br>unit: [M08.08][T25] hold expiring before send → review, no release|
|T26|PASS|3/3|unit: [M09.09][T26] continuous no-transfer history → one refund after windows<br>unit: [M09.10][T26] history gap → review instead of refund; timeout reading → review<br>e2e: [M09.09][T26] path 2: no transfer by deadline → exactly one refund|
|T27|PASS|2/2|unit: [M11.05][T27] Idempotency-Key: same request replays, different body conflicts<br>unit: [M10.01][T27] duplicate and re-emitted partner events do not create a second effect|
|T28|PASS|1/1|unit: [M10.02][T28] lost release response → reconciling → same key query → released once|
|T29|PASS|3/3|unit: [M11.06][T29] migration upgrade 001 → 002 keeps data<br>unit: [M10.03][T29] crash after outbox write → new process recovers, one effect<br>unit: [M10.04][T29] two workers on the same outbox → one claim, one partner effect|
|T30|PASS|1/1|unit: [M10.05][T30] late contrary event after final → recorded conflict, no opposite operation|
|T31|PASS|3/3|unit: [M11.08][T31] full path over HTTP: dispute before payout blocks both directions<br>unit: [M10.06][T31] dispute saved before worker send → no release, no refund (both orders)<br>e2e: [M10.06][T31] path 3: dispute before payout → release 0, refund 0|
|T32|PASS|1/1|unit: [M10.07][T32] dispute after dispatch is kept; party cannot resolve; operator needs reason|
|T33|PASS|3/3|unit: [M11.03][T33] CSRF and Origin enforced on every mutation<br>unit: [M11.04][T33] another session cannot open my deal (404, no data)<br>unit: [M08.05][T33] one active deal per channel; other session cannot read the deal|
|T34|PASS|1/1|unit: [M08.07][T34] real provider switch refused; personal account never verified|
|T35|PASS|6/6|e2e: [M12.01][T35] layout 360px: no horizontal overflow on check, result and deal<br>e2e: [M12.01][T35] layout 390px: no horizontal overflow on check, result and deal<br>e2e: [M12.01][T35] layout 400px: no horizontal overflow on check, result and deal<br>e2e: [M12.01][T35] layout 1366px: no horizontal overflow on check, result and deal<br>e2e: [M12.02][T35] keyboard: skip link, tab order reaches panel, Escape/focus return<br>e2e: [M12.03][T35] dark theme renders and 200% zoom keeps content reachable|
|T36|PARTIAL|0/0|Oddiy web va panel bir xil komponent (packages/ui/panel.js). Telefon/Windows overlay — kelajak pilot, va’da qilinmaydi. Chrome yon paneli haqiqiy brauzerda qo‘lda ko‘rilmadi.|
|T37|PASS|4/4|lint: manifest faqat sidePanel+activeTab, masofaviy kod yo‘q; THIRD_PARTY_NOTICES.md; dist/vendor/MANIFEST.json checksumlari; sirlar skaneri.<br>unit: [M02.07][T37] manifest: only sidePanel + activeTab + scripting, no host permissions, no remote code in CSP<br>unit: [M14.02][T37] third-party notices list every vendored component with licence<br>unit: [M14.03][T37] built vendor files match their recorded SHA-256 and source<br>unit: [M14.04][T37] no secrets or local data in the source tree that ships|
|T38|PASS|0/0|Muzlatilgan baholash bajarildi (nazorat MUSTAQIL EMAS). Natija docs/evidence/M13/evaluation.json — bu o‘lchov bajarilganini bildiradi, sifat chegarasini emas.|
|T39|NOT RUN|0/0|Rozilik bilan 10 kishilik pilot o‘tkazilmadi. Haqiqiy kuzatuv yo‘q.|
|T40|PASS|1/1|Video yozilmadi, slayd ijrosi o‘lchanmadi. Ssenariy docs/pitch.md va docs/video.md da.<br>e2e: [ACC][T40] sign up → check saved to the account (time + type only) → sign out → sign in|
|T41|PASS|4/4|unit: [M15.01][T41] labour and three volumes reproduce the sheet<br>unit: [M15.02][T41] unknown partner tariff is never 0<br>unit: [M15.03][T41] fee payer and refund amount<br>unit: [M07.03][T41] money is integer minor units; totals per fee payer|
|T42|PARTIAL|0/0|ZIP smoke PASS: bo‘sh joyli yo‘lga ochildi (Windows tar), internetsiz loopback server, uch yakun + qayta boshlash, 14/14 tekshiruv. Toza Chrome profili — e2e (har yurishda yangi profil). Qo‘llanma bo‘yicha odam yurishi va jamoa maydonlari (docs/application.md) to‘ldirilmagan.|

## 120 audit qatori (CHECK-OUT-V2/TRACE.csv)

|ID|Modul|Kod|Qabul mezoni|T|Holat|
|---|---|---|---|---|---|
|M01.01|Kirish va panel|apps/web/main.js · packages/ui/panel.js|webdan soxta ruxsat oynasi chiqmaydi|T01 T04 T35 T36|PARTIAL|
|M01.02|Kirish va panel|apps/web/main.js · packages/ui/panel.js|uch bo‘shliq bilan amal o‘chiq|T01 T04 T35 T36|PARTIAL|
|M01.03|Kirish va panel|apps/web/main.js · packages/ui/panel.js|tahrir bilan avvalgi javob yo‘qoladi|T01 T04 T35 T36|PARTIAL|
|M01.04|Kirish va panel|apps/web/main.js · packages/ui/panel.js|Escape fokusni qaytaradi|T01 T04 T35 T36|PARTIAL|
|M01.05|Kirish va panel|apps/web/main.js · packages/ui/panel.js|ochilishda clipboard so‘rovi nol|T01 T04 T35 T36|PARTIAL|
|M01.06|Kirish va panel|apps/web/main.js · packages/ui/panel.js|noaniq kanalda faqat havola kiritish ajralib turadi|T01 T04 T35 T36|PARTIAL|
|M01.07|Kirish va panel|apps/web/main.js · packages/ui/panel.js|360 px da barcha amallar ko‘rinadi|T01 T04 T35 T36|PARTIAL|
|M01.08|Kirish va panel|apps/web/main.js · packages/ui/panel.js|ekran kesmasida ham “Sinov” ko‘rinadi|T01 T04 T35 T36|PARTIAL|
|M02.01|Chrome ruxsati|apps/extension/{worker,scan-guard,sidepanel}.js · manifest.json|all_urls va doimiy content script yo‘q|T08 T09 T14 T37|PARTIAL|
|M02.02|Chrome ruxsati|apps/extension/{worker,scan-guard,sidepanel}.js · manifest.json|ruxsatsiz holat qo‘lda kirishga qaytadi|T08 T09 T14 T37|PARTIAL|
|M02.03|Chrome ruxsati|apps/extension/{worker,scan-guard,sidepanel}.js · manifest.json|boshqa oynaning rasmi chiqmaydi|T08 T09 T14 T37|PASS|
|M02.04|Chrome ruxsati|apps/extension/{worker,scan-guard,sidepanel}.js · manifest.json|bir xil URL bilan ham qayta rozilik|T08 T09 T14 T37|PASS|
|M02.05|Chrome ruxsati|apps/extension/{worker,scan-guard,sidepanel}.js · manifest.json|bekor qilishda capture chaqirilmaydi|T08 T09 T14 T37|PASS|
|M02.06|Chrome ruxsati|apps/extension/{worker,scan-guard,sidepanel}.js · manifest.json|tiklanganda eski vazifa bajarilmaydi|T08 T09 T14 T37|PARTIAL|
|M02.07|Chrome ruxsati|apps/extension/{worker,scan-guard,sidepanel}.js · manifest.json|fayl va browser sozlamasi uchun paste ko‘rinadi|T08 T09 T14 T37|PASS|
|M02.08|Chrome ruxsati|apps/extension/{worker,scan-guard,sidepanel}.js · manifest.json|avvalgi javob yangi tasvirni almashtirmaydi|T08 T09 T14 T37|PARTIAL|
|M03.01|Tasvir va OCR|packages/ocr/ocr.js · vendor/tesseract|nomi png bo‘lgan matn rad etiladi|T10 T11 T14|PASS|
|M03.02|Tasvir va OCR|packages/ocr/ocr.js · vendor/tesseract|limit oshsa worker yaratilmaydi|T10 T11 T14|PASS|
|M03.03|Tasvir va OCR|packages/ocr/ocr.js · vendor/tesseract|vertikal namuna to‘g‘ri ko‘rinadi|T10 T11 T14|PASS|
|M03.04|Tasvir va OCR|packages/ocr/ocr.js · vendor/tesseract|tanlanmagan gap tahlilda yo‘q|T10 T11 T14|PASS|
|M03.05|Tasvir va OCR|packages/ocr/ocr.js · vendor/tesseract|tasdiqsiz summa bitimga o‘tmaydi|T10 T11 T14|PASS|
|M03.06|Tasvir va OCR|packages/ocr/ocr.js · vendor/tesseract|offline kirill sinovida yuklash tarmoqqa chiqmaydi|T10 T11 T14|PASS|
|M03.07|Tasvir va OCR|packages/ocr/ocr.js · vendor/tesseract|bo‘sh chiqish “belgi yo‘q” bo‘lmaydi|T10 T11 T14|PASS|
|M03.08|Tasvir va OCR|packages/ocr/ocr.js · vendor/tesseract|panel yopilgach aktiv ish nol|T10 T11 T14|PASS|
|M04.01|O‘zbekcha tahlil|packages/analysis/{analyse,normalize,cards}.js|зудлик va ҳозир mos keladi|T01 T02 T03 T04 T05 T06 T38|PASS|
|M04.02|O‘zbekcha tahlil|packages/analysis/{analyse,normalize,cards}.js|original.slice aynan quote|T01 T02 T03 T04 T05 T06 T38|PASS|
|M04.03|O‘zbekcha tahlil|packages/analysis/{analyse,normalize,cards}.js|“to‘lashim shartmi?” talab emas|T01 T02 T03 T04 T05 T06 T38|PASS|
|M04.04|O‘zbekcha tahlil|packages/analysis/{analyse,normalize,cards}.js|“Yetkazish bepul emas. Hozir avans bering” saqlanadi|T01 T02 T03 T04 T05 T06 T38|PASS|
|M04.05|O‘zbekcha tahlil|packages/analysis/{analyse,normalize,cards}.js|yetkazish vaqti bosim emas|T01 T02 T03 T04 T05 T06 T38|PASS|
|M04.06|O‘zbekcha tahlil|packages/analysis/{analyse,normalize,cards}.js|“oldin admin, keyin pul” boshqa natija|T01 T02 T03 T04 T05 T06 T38|PASS|
|M04.07|O‘zbekcha tahlil|packages/analysis/{analyse,normalize,cards}.js|“Avans” uchun savol qaytadi|T01 T02 T03 T04 T05 T06 T38|PASS|
|M04.08|O‘zbekcha tahlil|packages/analysis/{analyse,normalize,cards}.js|kutilgan javobni o‘zgartirish tahlilga ta’sir qilmaydi|T01 T02 T03 T04 T05 T06 T38|PASS|
|M05.01|Havola va ochiq profil|packages/sources/{parse,catalog}.js|shop.example.other.example mos emas|T07 T12 T13|PASS|
|M05.02|Havola va ochiq profil|packages/sources/{parse,catalog}.js|jurnal va adapter ularga ega emas|T07 T12 T13|PASS|
|M05.03|Havola va ochiq profil|packages/sources/{parse,catalog}.js|alternativ oddiy domen so‘raladi|T07 T12 T13|PASS|
|M05.04|Havola va ochiq profil|packages/sources/{parse,catalog}.js|tashqi chaqiruv nol|T07 T12 T13|PASS|
|M05.05|Havola va ochiq profil|packages/sources/{parse,catalog}.js|birinchisi o‘z-o‘zidan tanlanmaydi|T07 T12 T13|PASS|
|M05.06|Havola va ochiq profil|packages/sources/{parse,catalog}.js|“jonli” degan xabar yo‘q|T07 T12 T13|PASS|
|M05.07|Havola va ochiq profil|packages/sources/{parse,catalog}.js|yashil kafolat yo‘q|T07 T12 T13|PASS|
|M05.08|Havola va ochiq profil|packages/sources/{parse,catalog}.js|topilgan kanalda ham egalik hali noma’lum|T07 T12 T13|PASS|
|M06.01|Natija va maxfiylik|packages/ui/{panel,strings,history}.js|xavf va timeout birga ko‘rinadi|T07 T15 T16|PASS|
|M06.02|Natija va maxfiylik|packages/ui/{panel,strings,history}.js|normal xabarda ham mavjud|T07 T15 T16|PASS|
|M06.03|Natija va maxfiylik|packages/ui/{panel,strings,history}.js|rad etilsa matnni belgilash|T07 T15 T16|PASS|
|M06.04|Natija va maxfiylik|packages/ui/{panel,strings,history}.js|telefon va havola ko‘chmaydi|T07 T15 T16|PASS|
|M06.05|Natija va maxfiylik|packages/ui/{panel,strings,history}.js|erkin maydon yo‘q|T07 T15 T16|PASS|
|M06.06|Natija va maxfiylik|packages/ui/{panel,strings,history}.js|kalitlarda matn va rasm yo‘q|T07 T15 T16|PASS|
|M06.07|Natija va maxfiylik|packages/ui/{panel,strings,history}.js|tarix tozalangach bitim izohi qoladi|T07 T15 T16|PASS|
|M06.08|Natija va maxfiylik|packages/ui/{panel,strings,history}.js|tarmoqda murojaat paydo bo‘lmaydi|T07 T15 T16|PASS|
|M07.01|Telegram identifikatsiyasi|apps/api/adapters.js (TelegramAdapter) · engine.createDeal/recheck|kiritilgan boshqa ID rad|T17 T18 T19 T20 T21 T22 T23|PASS|
|M07.02|Telegram identifikatsiyasi|apps/api/adapters.js (TelegramAdapter) · engine.createDeal/recheck|ikkinchi qabul rad|T17 T18 T19 T20 T21 T22 T23|PASS|
|M07.03|Telegram identifikatsiyasi|apps/api/adapters.js (TelegramAdapter) · engine.createDeal/recheck|bitta ID bilan bitim ochilmaydi|T17 T18 T19 T20 T21 T22 T23|PASS|
|M07.04|Telegram identifikatsiyasi|apps/api/adapters.js (TelegramAdapter) · engine.createDeal/recheck|band boshlanmaydi|T17 T18 T19 T20 T21 T22 T23|PASS|
|M07.05|Telegram identifikatsiyasi|apps/api/adapters.js (TelegramAdapter) · engine.createDeal/recheck|yangi nom shartlarni o‘zgartirmaydi|T17 T18 T19 T20 T21 T22 T23|PASS|
|M07.06|Telegram identifikatsiyasi|apps/api/adapters.js (TelegramAdapter) · engine.createDeal/recheck|yo‘q bo‘lsa review|T17 T18 T19 T20 T21 T22 T23|PASS|
|M07.07|Telegram identifikatsiyasi|apps/api/adapters.js (TelegramAdapter) · engine.createDeal/recheck|chat_member yolg‘iz chiqim yaratmaydi|T17 T18 T19 T20 T21 T22 T23|PASS|
|M07.08|Telegram identifikatsiyasi|apps/api/adapters.js (TelegramAdapter) · engine.createDeal/recheck|boshqa aktiv bloklanadi|T17 T18 T19 T20 T21 T22 T23|PASS|
|M08.01|Taklif va shartlar|packages/deals/terms.js · engine.createDeal/accept/revise|manfiy, nol va overflow rad|T17 T18 T24 T33 T41|PASS|
|M08.02|Taklif va shartlar|packages/deals/terms.js · engine.createDeal/accept/revise|boshqa valyutada taklif yo‘q|T17 T18 T24 T33 T41|PASS|
|M08.03|Taklif va shartlar|packages/deals/terms.js · engine.createDeal/accept/revise|ikkala rol yig‘indini bir xil ko‘radi|T17 T18 T24 T33 T41|PASS|
|M08.04|Taklif va shartlar|packages/deals/terms.js · engine.createDeal/accept/revise|ikkinchi tomon o‘rni to‘lmaydi|T17 T18 T24 T33 T41|PASS|
|M08.05|Taklif va shartlar|packages/deals/terms.js · engine.createDeal/accept/revise|bir xil shartlar bir xil hash|T17 T18 T24 T33 T41|PASS|
|M08.06|Taklif va shartlar|packages/deals/terms.js · engine.createDeal/accept/revise|avvalgi rozilik ko‘chmaydi|T17 T18 T24 T33 T41|PASS|
|M08.07|Taklif va shartlar|packages/deals/terms.js · engine.createDeal/accept/revise|parallel so‘rovlardan biri 409|T17 T18 T24 T33 T41|PASS|
|M08.08|Taklif va shartlar|packages/deals/terms.js · engine.createDeal/accept/revise|teng muddat bilan boshlanmaydi|T17 T18 T24 T33 T41|PASS|
|M09.01|Band va yakun|packages/deals/machine.js · engine.ingestEvent/recheck|mismatch da held yo‘q|T20 T21 T24 T25 T26 T30|PASS|
|M09.02|Band va yakun|packages/deals/machine.js · engine.ingestEvent/recheck|administrator holatida chiqim 0|T20 T21 T24 T25 T26 T30|PASS|
|M09.03|Band va yakun|packages/deals/machine.js · engine.ingestEvent/recheck|eski creator bilan yakun yo‘q|T20 T21 T24 T25 T26 T30|PASS|
|M09.04|Band va yakun|packages/deals/machine.js · engine.ingestEvent/recheck|chegaradan oldin chiqim nol|T20 T21 T24 T25 T26 T30|PASS|
|M09.05|Band va yakun|packages/deals/machine.js · engine.ingestEvent/recheck|expired da review|T20 T21 T24 T25 T26 T30|PASS|
|M09.06|Band va yakun|packages/deals/machine.js · engine.ingestEvent/recheck|bo‘sh kuzatuv bilan refund yo‘q|T20 T21 T24 T25 T26 T30|PASS|
|M09.07|Band va yakun|packages/deals/machine.js · engine.ingestEvent/recheck|tasdiqsiz “yakunlandi” ko‘rinmaydi|T20 T21 T24 T25 T26 T30|PASS|
|M09.08|Band va yakun|packages/deals/machine.js · engine.ingestEvent/recheck|release va refund birga yaratilmaydi|T20 T21 T24 T25 T26 T30|PASS|
|M10.01|Nizo va tiklanish|apps/api/engine.js (outbox, worker, reconcile, disputes)|ikkinchi yozuv natijani o‘zgartirmaydi|T27 T28 T29 T30 T31 T32|PASS|
|M10.02|Nizo va tiklanish|apps/api/engine.js (outbox, worker, reconcile, disputes)|o‘zgargan payload 409|T27 T28 T29 T30 T31 T32|PASS|
|M10.03|Nizo va tiklanish|apps/api/engine.js (outbox, worker, reconcile, disputes)|audit va outbox hammasi yoki hech biri|T27 T28 T29 T30 T31 T32|PASS|
|M10.04|Nizo va tiklanish|apps/api/engine.js (outbox, worker, reconcile, disputes)|bitta ishchi yuboradi|T27 T28 T29 T30 T31 T32|PASS|
|M10.05|Nizo va tiklanish|apps/api/engine.js (outbox, worker, reconcile, disputes)|yangi kalit ishlatilmaydi|T27 T28 T29 T30 T31 T32|PASS|
|M10.06|Nizo va tiklanish|apps/api/engine.js (outbox, worker, reconcile, disputes)|avtomatik chiqim nol|T27 T28 T29 T30 T31 T32|PASS|
|M10.07|Nizo va tiklanish|apps/api/engine.js (outbox, worker, reconcile, disputes)|kompensatsiya o‘zidan boshlanmaydi|T27 T28 T29 T30 T31 T32|PASS|
|M10.08|Nizo va tiklanish|apps/api/engine.js (outbox, worker, reconcile, disputes)|sababsiz o‘tish rad|T27 T28 T29 T30 T31 T32|PASS|
|M11.01|Sessiya va saqlash|apps/api/{server,db}.js|begona deal 404|T15 T32 T33 T34|PASS|
|M11.02|Sessiya va saqlash|apps/api/{server,db}.js|oddiy tomon resolve qila olmaydi|T15 T32 T33 T34|PASS|
|M11.03|Sessiya va saqlash|apps/api/{server,db}.js|ruxsatsiz amal rad|T15 T32 T33 T34|PASS|
|M11.04|Sessiya va saqlash|apps/api/{server,db}.js|sintetik sir markerlari yo‘q|T15 T32 T33 T34|PASS|
|M11.05|Sessiya va saqlash|apps/api/{server,db}.js|eskirgan sessiya ochilmaydi|T15 T32 T33 T34|PASS|
|M11.06|Sessiya va saqlash|apps/api/{server,db}.js|oldingi ma’lumot saqlanadi|T15 T32 T33 T34|PASS|
|M11.07|Sessiya va saqlash|apps/api/{server,db}.js|parallel tahrirda aniq konflikt|T15 T32 T33 T34|PASS|
|M11.08|Sessiya va saqlash|apps/api/{server,db}.js|tashqi tarmoq shart emas|T15 T32 T33 T34|PASS|
|M12.01|Dizayn va foydalanish|packages/ui/app.css · apps/web/web.css|kulrangda farqlanadi|T35 T36 T39|PASS|
|M12.02|Dizayn va foydalanish|packages/ui/app.css · apps/web/web.css|touch harakatida qo‘shni amal tegilmaydi|T35 T36 T39|PASS|
|M12.03|Dizayn va foydalanish|packages/ui/app.css · apps/web/web.css|asosiy matn kamida 4.5:1|T35 T36 T39|PASS|
|M12.04|Dizayn va foydalanish|packages/ui/app.css · apps/web/web.css|Tab sikli bashoratli|T35 T36 T39|PARTIAL|
|M12.05|Dizayn va foydalanish|packages/ui/app.css · apps/web/web.css|bir hodisa bir marta e’lon qilinadi|T35 T36 T39|PARTIAL|
|M12.06|Dizayn va foydalanish|packages/ui/app.css · apps/web/web.css|horizontal scroll yo‘q|T35 T36 T39|PARTIAL|
|M12.07|Dizayn va foydalanish|packages/ui/app.css · apps/web/web.css|siljish to‘xtaydi|T35 T36 T39|PARTIAL|
|M12.08|Dizayn va foydalanish|packages/ui/app.css · apps/web/web.css|ovoz o‘chiq bo‘lsa ham admin farqi tushunarli|T35 T36 T39|PARTIAL|
|M13.01|O‘lchov va sifat|tools/evaluate.mjs|kesishma 0|T38 T39|PARTIAL|
|M13.02|O‘lchov va sifat|tools/evaluate.mjs|har yozuvda 6+6 hisoblanadi|T38 T39|PARTIAL|
|M13.03|O‘lchov va sifat|tools/evaluate.mjs|yig‘indi 12|T38 T39|PARTIAL|
|M13.04|O‘lchov va sifat|tools/evaluate.mjs|oldingi nazorat tuningdan keyin alohida|T38 T39|PARTIAL|
|M13.05|O‘lchov va sifat|tools/evaluate.mjs|CER mustaqil|T38 T39|PARTIAL|
|M13.06|O‘lchov va sifat|tools/evaluate.mjs|ikkinchi boshqaruv kombinatsiyaga qo‘shilmaydi|T38 T39|PARTIAL|
|M13.07|O‘lchov va sifat|tools/evaluate.mjs|yordamsiz hisobga kirmaydi|T38 T39|PARTIAL|
|M13.08|O‘lchov va sifat|tools/evaluate.mjs|maxraj 10 bo‘lib qoladi|T38 T39|PARTIAL|
|M14.01|Paket va mualliflik|tools/{build,package,lint}.mjs|build takrorlanadi|T14 T37 T40 T42|PARTIAL|
|M14.02|Paket va mualliflik|tools/{build,package,lint}.mjs|bo‘sh joyli yangi papkada ochiladi|T14 T37 T40 T42|PASS|
|M14.03|Paket va mualliflik|tools/{build,package,lint}.mjs|aniq tiklash amali|T14 T37 T40 T42|PASS|
|M14.04|Paket va mualliflik|tools/{build,package,lint}.mjs|ikkinchi nusxa boshqa servisga ulanmaydi|T14 T37 T40 T42|PASS|
|M14.05|Paket va mualliflik|tools/{build,package,lint}.mjs|offline so‘rov nol|T14 T37 T40 T42|PASS|
|M14.06|Paket va mualliflik|tools/{build,package,lint}.mjs|env va DB yo‘q|T14 T37 T40 T42|PARTIAL|
|M14.07|Paket va mualliflik|tools/{build,package,lint}.mjs|noma’lum aktiv chiqarilmaydi|T14 T37 T40 T42|PARTIAL|
|M14.08|Paket va mualliflik|tools/{build,package,lint}.mjs|dalil jadvalida format va davomiylik|T14 T37 T40 T42|PARTIAL|
|M15.01|Pilot va iqtisod|tools/costs.mjs · docs/pilot.md|logotipsiz, yozma ruxsat maydoni bo‘sh|T34 T39 T40 T41 T42|PASS|
|M15.02|Pilot va iqtisod|tools/costs.mjs · docs/pilot.md|bittasi yetishmasa real savdo yopiq|T34 T39 T40 T41 T42|PASS|
|M15.03|Pilot va iqtisod|tools/costs.mjs · docs/pilot.md|aylanma to‘lov yo‘li yo‘q|T34 T39 T40 T41 T42|PASS|
|M15.04|Pilot va iqtisod|tools/costs.mjs · docs/pilot.md|imzosiz pilot boshlanmaydi|T34 T39 T40 T41 T42|PARTIAL|
|M15.05|Pilot va iqtisod|tools/costs.mjs · docs/pilot.md|to‘liq foyda chiqmaydi|T34 T39 T40 T41 T42|PARTIAL|
|M15.06|Pilot va iqtisod|tools/costs.mjs · docs/pilot.md|N=100 da 1 050 000 so‘m|T34 T39 T40 T41 T42|PARTIAL|
|M15.07|Pilot va iqtisod|tools/costs.mjs · docs/pilot.md|manbasiz da’vo slayddan olinadi|T34 T39 T40 T41 T42|PARTIAL|
|M15.08|Pilot va iqtisod|tools/costs.mjs · docs/pilot.md|uch a’zo va uch artefakt tekshiriladi|T34 T39 T40 T41 T42|PARTIAL|

Qator holati: PASS 86, PARTIAL 34, FAIL 0, BLOCKED 0, NOT RUN 0 (jami 120). Qator o‘z T guruhlari holatidan hosil qilinadi; PARTIAL = bog‘langan guruhlardan kamida bittasi to‘liq yopilmagan.
