# NEXT_STEPS

Asosiy ishchi holat: `CHECK-OUT-Progress/NEXT.md`. Reyestr: `CHECK-OUT-Progress/TRACK.csv`. Audit: `npm run audit:coverage`.

## Qayerda to‘xtaldi
Sessiya 3: 0, 1A, 1B, 2 va 3-bosqichlar GitHub `main` da (Render avtomatik deploy). Ommaviy demo: https://check-out-jbv6.onrender.com. Keyingisi — 4-bosqich.

## Keyingi vazifa (ustuvorlik tartibida)
1. **MVP-040** umumiy QuickScan kontrakti: web va extension bitta fixture’da bir xil natija (`packages/risk` + `apps/extension`).
2. **MVP-026** extension e2e (toza Chrome profili, lokal yuklangan MV3).
3. **MVP-016** QR uchun JS fallback dekoder (Windows Chrome’da `BarcodeDetector` yo‘q).
4. MVP-020 (T19 OCR injection, T20), MVP-012 (T41 prompt rollback), MVP-021, MVP-017.
5. MVP-027 accessibility, MVP-028 observability, MVP-029 backup/restore/rollback; MVP-002 karta identifikatori privacy hujjati.
6. MVP-041…045 Windows ilovasi (native build va imzo — tashqi resurs).

## Qaysi fayldan davom etish
`packages/risk/` (QuickScan kontrakti) → `apps/extension/` → `tests/fixtures/`.

## Tashqi resurs talab qiladigan ishlar (BLOCKED bo‘lishi mumkin)
- MVP-010: real AI kaliti (`CHECKOUT_AI_API_KEY`).
- MVP-015: Google Web Risk kaliti.
- MVP-025/026: real Android/iPhone, toza Chrome/Edge profili.
- MVP-041…045 (M16): Windows 10/11 native build, imzolangan installer.
- MVP-018/019: 1 200 namunali korpus, 2 annotator.
- MVP-030 pilot, MVP-031 mustaqil audit.
- MVP-034/039: ruxsatli to‘lov hamkori sandbox, yozma shartlar — busiz real pul rejimi yopiq.
- MVP-032: 7 daqiqalik demo video va pitch.
