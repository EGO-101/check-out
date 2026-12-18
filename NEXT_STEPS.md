# NEXT_STEPS

Asosiy ishchi holat: `CHECK-OUT-Progress/NEXT.md`. Reyestr: `CHECK-OUT-Progress/TRACK.csv`. Audit: `npm run audit:coverage`.

## Qayerda to‘xtaldi
Sessiya 2: MVP-003, MVP-022, MVP-024, admin AI sahifasi va Pay v1 backend yadrosi (MVP-033/036 PASS, 034/035/037 PARTIAL) tayyor va lokal commit qilingan. **GitHub’ga push qilinmagan** — joriy `gh` hisobi `EGO-101/check-out` ga yozish huquqiga ega emas (403).

## Keyingi vazifa (ustuvorlik tartibida)
0. Push: yozish huquqi bor hisob bilan `git push origin main` (lokal commitlar NEXT.md da).
1. **MVP-038 Pay v1 PWA ekranlari**: taklif yaratish, QR/havola taklif (`#/pay/join/<token>`), rozilik, sandbox “bank ilovasi” handoff, holat/deadline, topshirish, qabul (parol), nizo — `apps/web/app/views/` da yangi `pay.js`; API: `/api/pay/v1/*`.
2. **MVP-037** operator paneli UI (`apps/web/app/admin.js` → “Bitim nizolari”), nizo apellyatsiyasi, P17/P24/P34 testlari.
3. **MVP-035** hold expiry ssenariysi testi (P30), P21 (refund javobi yo‘qolishi) alohida testi.
4. **MVP-040** umumiy QuickScan kontrakti (web/extension bir fixture natijasi).
5. MVP-028 observability, MVP-029 backup/restore/rollback, MVP-027 accessibility.
6. MVP-002 karta identifikatori privacy design hujjati.

## Qaysi fayldan davom etish
`apps/api/services/pay/pay.js` (API tayyor) → yangi `apps/web/app/views/pay.js`.

## Tashqi resurs talab qiladigan ishlar (BLOCKED bo‘lishi mumkin)
- GitHub yozish huquqi (push).
- MVP-010: real AI kaliti (`CHECKOUT_AI_API_KEY`).
- MVP-015: Google Web Risk kaliti.
- MVP-025/026: real Android/iPhone, toza Chrome/Edge profili.
- MVP-041…045 (M16): Windows 10/11 native build, imzolangan installer.
- MVP-018/019: 1 200 namunali korpus, 2 annotator.
- MVP-030 pilot, MVP-031 mustaqil audit.
- MVP-034/039: ruxsatli to‘lov hamkori sandbox, yozma shartlar — busiz real pul rejimi yopiq.
- MVP-006: GitHub Actions natijasi, staging + HTTPS.
