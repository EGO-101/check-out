# NEXT_STEPS

Asosiy ishchi holat: `CHECK-OUT-Progress/NEXT.md`. Reyestr: `CHECK-OUT-Progress/TRACK.csv`. Audit: `npm run audit:coverage`.

## Qayerda to‘xtaldi
Sessiya 1 yakunlandi: Paket 1 (MVP-001/004/005, MVP-006 qisman) va Paket 3 AI Gateway (MVP-007…014, 023) bajarildi. Hammasi GitHub’ga yuklangan.

## Keyingi vazifa (ustuvorlik tartibida)
1. **MVP-003** demo/production ma’lumot chegarasi testi (`apps/api/services/reputation.js`, `scan.js`).
2. **MVP-022** shikoyat: dublikat, apellyatsiya, parallel moderatsiya (`apps/api/services/community.js`).
3. **MVP-024** hisobni tiklash + maxfiylik markazi (AI roziligi sozlamasi, provider ma’lumoti) — `apps/web/app/views/profile.js`.
4. **Paket 5 / M15 CHECK-OUT Pay v1**: `/api/pay/v1/deals`, ikki alohida hisob, QR taklif, termsHash, webhook imzosi, inbox/outbox, reconciliation (MVP-033…038). Classic `/api/deals` mos qolsin.
5. **MVP-040** umumiy QuickScan kontrakti (web/extension bir fixture natijasi).
6. Admin UI: AI metrikasi va konfiguratsiyasi sahifasi (API tayyor).
7. MVP-028 observability, MVP-029 backup/restore/rollback.

## Qaysi fayldan davom etish
`apps/api/services/community.js` (MVP-022) yoki yangi `apps/api/services/pay/` (M15).

## Tashqi resurs talab qiladigan ishlar (BLOCKED bo‘lishi mumkin)
- MVP-010: real AI kaliti (`CHECKOUT_AI_API_KEY`) — jonli kontrakt testi.
- MVP-015: Google Web Risk yoki boshqa ruxsatli manba kaliti.
- MVP-025/026: real Android/iPhone va toza Chrome/Edge profilida qo‘lda sinov.
- MVP-041…045 (M16): Windows 10/11 qurilma, WGC native build, imzolangan installer.
- MVP-018/019: 1 200 namunali korpus, 2 annotator, mustaqil holdout.
- MVP-030: 10 kishilik UX sinovi; MVP-031: mustaqil xavfsizlik auditi.
- MVP-039: hamkor, huquqiy ruxsat va to‘lov kanali (real pul rejimi shu tufayli yopiq).
- MVP-006: GitHub Actions natijasini ko‘rish (Actions sahifasida), staging + HTTPS.
