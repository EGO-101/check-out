# M09 · Band va yakun — dalil

Build: `83f2179cad8cd601` · yaratildi 2026-12-16T17:38:46.560Z

Kod: packages/deals/machine.js · engine.ingestEvent/recheck

Buyruqlar: npm run lint · npm run typecheck · npm test · npm run test:e2e · npm run evaluate · npm run package · npm run trace


## T guruhlari

|T|Holat|Avtomatik|Sinovlar / izoh|
|---|---|---|---|
|T20|PASS|2/2|unit: [M09.02][T20] buyer only administrator → wait, payout 0<br>e2e: [M09.02][T20][T21] path 1: admin ≠ owner waits; owner + window → exactly one release|
|T21|PASS|3/3|unit: [M08.01][T21] transition table: finals are terminal, unknown pairs denied<br>unit: [M09.03][T21] buyer creator: wait for dispute window, then exactly one release → released<br>e2e: [M09.02][T20][T21] path 1: admin ≠ owner waits; owner + window → exactly one release|
|T24|PASS|2/2|unit: [M09.01][T24] hold confirmation checks signature, deal, ref, amount, currency, length<br>unit: [M09.08][T24] bad hold confirmations never reach held|
|T25|PASS|2/2|unit: [M09.05][T25] boundary: one second before and after hold expiry<br>unit: [M08.08][T25] hold expiring before send → review, no release|
|T26|PASS|3/3|unit: [M09.09][T26] continuous no-transfer history → one refund after windows<br>unit: [M09.10][T26] history gap → review instead of refund; timeout reading → review<br>e2e: [M09.09][T26] path 2: no transfer by deadline → exactly one refund|
|T30|PASS|1/1|unit: [M10.05][T30] late contrary event after final → recorded conflict, no opposite operation|

## Audit qatorlari (kutilgan → kuzatilgan)

|ID|Xavf|Kutilgan (qabul)|Kuzatilgan holat|
|---|---|---|---|
|M09.01|Noto‘g‘ri band|mismatch da held yo‘q|PASS|
|M09.02|Admin yetarli deb olinadi|administrator holatida chiqim 0|PASS|
|M09.03|Egalik qayta almashdi|eski creator bilan yakun yo‘q|PASS|
|M09.04|Nizo muddati hali ochiq|chegaradan oldin chiqim nol|PASS|
|M09.05|Band tugagan|expired da review|PASS|
|M09.06|Qaytarish uchun dalil kam|bo‘sh kuzatuv bilan refund yo‘q|PASS|
|M09.07|Hamkorning javobi hali kutilmoqda|tasdiqsiz “yakunlandi” ko‘rinmaydi|PASS|
|M09.08|Qarama-qarshi yakun|release va refund birga yaratilmaydi|PASS|
