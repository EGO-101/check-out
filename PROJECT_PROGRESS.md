# PROJECT_PROGRESS — CHECK-OUT MVP 2.0

Yangilangan: 2026-12-18 (Sessiya 1). Batafsil reyestr: `CHECK-OUT-Progress/TRACK.csv`.

## Umumiy holat
Mavjud kod bazasi (web/PWA, API, Risk Engine, OCR, Chrome/Edge MV3, Android overlay, Classic Pay simulyatori) ishlaydi. MVP 2.0 talablarining katta qismi hali bajarilmagan. Tarixiy STATUS: `docs/STATUS.md`.

## Tekshiruvlar (2026-12-18, Linux, Node 22.23.5, Google Chrome)
| Buyruq | Natija |
|---|---|
| sha256sum -c SHA256SUMS.txt | 10/10 OK |
| npm ci | OK |
| npm run lint | 0 muammo |
| npm run typecheck | OK |
| npm run build | OK |
| npm test | boshida 82/101 (glob + SQLite xatosi) → tuzatildi: hozir 104/104 |
| npm run test:e2e | 36/36 (Chrome) |

## Tugallangan
- MVP-001 karta raqami maskalash (PASS, regressiya testi bilan).
- Test infratuzilmasi tuzatildi (Node 22 glob, SQLite undefined).

## Tugallanmagan
- 193 banddan qolgan 192 tasi TODO (reyestrga qarang). Ustuvorlik: Paket 1 (MVP-002…006), Paket 3 AI gateway (MVP-007…014).

## Tahrirlangan fayllar
`apps/api/services/privacy.js` (yangi), `apps/api/services/community.js`, `apps/api/services/history.js`, `apps/api/accounts.js`, `apps/api/db.js`, `apps/api/engine.js`, `package.json`, `tests/unit/privacy-pan.test.mjs` (yangi).

## Aniqlangan xatolar
- (yopildi) Node 22’da `node --test tests/unit/` ishlamaydi.
- (yopildi) `Engine.audit()` undefined → SQLite TypeError.
- (yopildi) MVP-001 to‘liq PAN saqlanishi.
