# M01 · Kirish va panel — dalil

Build: `b5dda8a484229da8` · yaratildi 2026-12-17T20:16:16.849Z

Kod: apps/web/main.js · packages/ui/panel.js

Buyruqlar: npm run lint · npm run typecheck · npm test · npm run test:e2e · npm run evaluate · npm run package · npm run trace


## T guruhlari

|T|Holat|Avtomatik|Sinovlar / izoh|
|---|---|---|---|
|T01|PASS|3/3|unit: [M04.01][T01] “Oldin pul, keyin admin” → paymentBeforeControl only, quote = original slice<br>unit: [M04.09][T01] normalisation maps Cyrillic and apostrophe variants to one form<br>e2e: [M04.01][T01] seller message → risk card, original quote, ask for link<br>fixture: kanal holatlari 24/24|
|T04|PASS|8/8|unit: [M04.04][T04] negation, question and discount are not demands<br>unit: [M04.08][T04] reported speech with warning → need_info not risk<br>unit: [M04.10][T04] Uzcard/Humo/Visa: grouped and solid forms, network and Luhn<br>unit: [M04.10][T04] Uzcard prefix with a typo is kept and flagged; other bad Luhn numbers are ignored<br>unit: [M04.10][T04] phone numbers, amounts, 20-digit accounts and longer runs are not cards<br>unit: [M04.10][T04] masking keeps length and offsets, hides middle digits only<br>unit: [M04.10][T04] analyse returns cards; card digits are never read as an amount<br>e2e: [M04.04][T04] negation/question texts → no risk verdict<br>fixture: kanal holatlari 24/24|
|T35|PASS|6/6|e2e: [M12.01][T35] layout 360px: no horizontal overflow on check, result and deal<br>e2e: [M12.01][T35] layout 390px: no horizontal overflow on check, result and deal<br>e2e: [M12.01][T35] layout 400px: no horizontal overflow on check, result and deal<br>e2e: [M12.01][T35] layout 1366px: no horizontal overflow on check, result and deal<br>e2e: [M12.02][T35] keyboard: skip link, tab order reaches panel, Escape/focus return<br>e2e: [M12.03][T35] dark theme renders and 200% zoom keeps content reachable|
|T36|PARTIAL|0/0|Oddiy web va panel bir xil komponent (packages/ui/panel.js). Telefon/Windows overlay — kelajak pilot, va’da qilinmaydi. Chrome yon paneli haqiqiy brauzerda qo‘lda ko‘rilmadi.|

## Audit qatorlari (kutilgan → kuzatilgan)

|ID|Xavf|Kutilgan (qabul)|Kuzatilgan holat|
|---|---|---|---|
|M01.01|Oddiy webda skan chalkashadi|webdan soxta ruxsat oynasi chiqmaydi|PARTIAL|
|M01.02|Bo‘sh matn tahlilga ketadi|uch bo‘shliq bilan amal o‘chiq|PARTIAL|
|M01.03|Yangi matnda eski hukm qoladi|tahrir bilan avvalgi javob yo‘qoladi|PARTIAL|
|M01.04|Xaridor yozishmaga qaytolmaydi|Escape fokusni qaytaradi|PARTIAL|
|M01.05|Matnni olish yashirin bajariladi|ochilishda clipboard so‘rovi nol|PARTIAL|
|M01.06|Birlamchi amal ko‘p|noaniq kanalda faqat havola kiritish ajralib turadi|PARTIAL|
|M01.07|Kichik ekranda ikki ustun sig‘maydi|360 px da barcha amallar ko‘rinadi|PARTIAL|
|M01.08|Simulyatsiya haqiqiydek ko‘rinadi|ekran kesmasida ham “Sinov” ko‘rinadi|PARTIAL|
