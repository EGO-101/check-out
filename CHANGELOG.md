# CHANGELOG — CHECK-OUT MVP 2.0

## 2026-12-18 — Sessiya 1

### Tuzatildi
- **Unit testlar Node 22 da umuman ishlamas edi.** `npm test` `tests/unit/` papkasini modul deb ochishga urinardi. Skript `"tests/unit/*.test.mjs"` glob’iga o‘tkazildi.
- **19 ta test SQLite xatosi bilan yiqilardi** (`Provided value cannot be bound to SQLite parameter 8`): `Engine.audit()` `undefined` qiymat uzatardi. Endi `null` ga aylantiriladi (`apps/api/engine.js`).
- **MVP-001 (P0): shikoyat API’si to‘liq karta raqamini saqlardi.** `targetDisplay` mijozdan kelgan qiymatni deyarli o‘zgarishsiz saqlardi. Endi:
  - yagona server siyosati `apps/api/services/privacy.js` (`maskPan`, `safeCardDisplay`, `containsFullPan`);
  - shikoyat (targetDisplay, description, evidence), tarix xulosasi, xarid sessiyasi nomi va foydalanuvchi ismi maskalanadi;
  - javob, eksport va moderator paneli chiqishda ham qayta maskalanadi;
  - `005_mask_pan` migratsiyasi eski yozuvlarni (reports, scans, session_events, audit_logs) qayta maskalaydi;
  - shikoyat tavsifi 140 belgida jim kesilmaydi (500 gacha saqlanadi).

### Qo‘shildi
- `tests/unit/privacy-pan.test.mjs` — 3 ta regressiya testi (avval yiqildi, tuzatishdan keyin o‘tdi).
- `CHECK-OUT-Progress/` — ishchi reyestr (193 ID), NEXT.md, dalillar.
- `PROJECT_PROGRESS.md`, `NEXT_STEPS.md`, `CHANGELOG.md`.
