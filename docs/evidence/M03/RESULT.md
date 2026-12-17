# M03 · Tasvir va OCR — dalil

Build: `83f2179cad8cd601` · yaratildi 2026-12-16T17:38:46.560Z

Kod: packages/ocr/ocr.js · vendor/tesseract

Buyruqlar: npm run lint · npm run typecheck · npm test · npm run test:e2e · npm run evaluate · npm run package · npm run trace

Qo‘shimcha dalil fayllari: M03/ocr-e2e.json (sintetik rasm: etalon va OCR asl natijasi)

## T guruhlari

|T|Holat|Avtomatik|Sinovlar / izoh|
|---|---|---|---|
|T10|PASS|2/2|unit: [M03.04][T10] OCR: uncertain digits / low-confidence tokens flagged for confirmation<br>e2e: [M03.01][T10] OCR on a synthetic image: raw + editable text, flagged number must be confirmed|
|T11|PASS|2/2|unit: [M03.02][T11] file type sniffed from bytes, not extension; limits fixed<br>e2e: [M03.02][T11] non-image file → reason shown, nothing analysed|
|T14|PASS|2/2|unit: [M11.01][T14] health and static: CSP, nosniff, no-store, loopback origin<br>e2e: [M14.05][T14] API down → deal page shows failure, never success|

## Audit qatorlari (kutilgan → kuzatilgan)

|ID|Xavf|Kutilgan (qabul)|Kuzatilgan holat|
|---|---|---|---|
|M03.01|Nom va format turli|nomi png bo‘lgan matn rad etiladi|PASS|
|M03.02|Katta rasm xotirani egallaydi|limit oshsa worker yaratilmaydi|PASS|
|M03.03|Yonboshlagan surat|vertikal namuna to‘g‘ri ko‘rinadi|PASS|
|M03.04|Begona yozishma aralashadi|tanlanmagan gap tahlilda yo‘q|PASS|
|M03.05|50% qiymati 50 bo‘lib qoladi|tasdiqsiz summa bitimga o‘tmaydi|PASS|
|M03.06|Kirill modeli yo‘q|offline kirill sinovida yuklash tarmoqqa chiqmaydi|PASS|
|M03.07|Sifatsiz surat|bo‘sh chiqish “belgi yo‘q” bo‘lmaydi|PASS|
|M03.08|Worker ishlashda davom etadi|panel yopilgach aktiv ish nol|PASS|
