# NEXT.md — davom ettirish nuqtasi

> Yangi sessiya: avval `git checkout claude/checkout-mvp2`, `git log --oneline` ni shu fayldagi SHA bilan solishtiring, keyin 'KEYINGI ANIQ QADAMLAR' dan boshlang. Avval `npm ci && npm run lint && npm run typecheck && npm test` yashil bo'lishini tekshiring.

**Oxirgi yangilanish:** 2026-12-18 · branch `claude/checkout-mvp2` · asos commit `d44dd15` (undan keyingi commitlar: `git log --oneline`)
**Muhit:** node 22.23, linux, Playwright/Chrome hali sinalmagan bu sessiyada.

## Bajarilgan (dalil bilan)
- Klon va boshlang'ich baza o'lchandi. `npm run lint` 0 muammo, `npm run typecheck` OK.
- **Topilgan va tuzatilgan:** Node 22.23 da `undefined` SQLite'ga bog'lanmaydi → `Engine.audit` correlationId (`apps/api/engine.js`). 19 ta unit test yiqilgan edi, tuzatishdan so'ng hammasi o'tdi.
- **Topilgan va tuzatilgan:** `npm test` skripti `tests/unit/` katalogini berardi (Node 22 da ishlamaydi) → `tests/unit/*.test.mjs`.
- **MVP-001 PASS:** `reports.targetDisplay` to'liq karta saqlardi. Regressiya testi `tests/unit/mvp001-card-display.test.mjs` (avval yiqildi, keyin o'tdi), server `maskCard()`, migratsiya `005_mask_card_display`.
- Unit: 102 pass / 0 fail / 1 skip.
- **MVP-005 PARTIAL:** `data/eval/SINOV-60.json` (SHA mos), `tools/evaluate.mjs` default yo'li repo ichiga; evaluate toza yo'lda ishladi. test:e2e/costs/package/trace hali toza klonda yurmagan.
- **MVP-003 PASS:** `CHECKOUT_MODE=production` → demo seed yo'q, demo moslik natijaga kirmaydi (`mvp003-demo-boundary.test.mjs`). Unit 105/0.
- **MVP-006 PARTIAL:** `.github/workflows/ci.yml` yozildi; GitHub'da yurmagan, Docker daemon bu muhitda yo'q.
- `tools/coverage.mjs` (193 ID auditi) va `CHECK-OUT-Progress/TRACK.csv` (ishchi nusxa, + OtaID/Muhit/Sana ustunlari) yaratildi. Hozir: PASS=1, TODO=192.

## KEYINGI ANIQ QADAMLAR (tartib bilan)
1. TECHNICAL-SPEC.md: 0-bo'lim (1–115 satr) va 9.1 backlog (796–845) o'qildi. QOLGAN: 116–795, 846–1870 (M01–M16, 4–8, 10–13, II/III/IV qismlar) — bo'laklab o'qing.
1b. PAKET 1 qolgani: MVP-002 (karta tokenizatsiya dizayni), MVP-004 (admin bootstrap + MFA), MVP-039 (hamkor gate hujjati). Keyin PAKET 2 (MVP-016/017/026/040–042).
2. TRACK.csv dagi 192 TODO ni mavjud kod bilan solishtirish: `docs/STATUS.md` va `docs/evidence/M01..M15` ga tayanib, haqiqatan o'tganlarni qayta tekshirib PASS/PARTIAL qilish.
3. Quyi talablar (19 ekran, API metodlari, tillar, rollar, offline...) uchun alohida qatorlar qo'shish (OtaID bilan), `node tools/coverage.mjs` ni moslashtirish.
4. PAKET 1 qolgani: server validatsiya, admin/MFA, sessiyalar, toza klonda Docker/CI. (CLAUDE-CODE-PROMPT.txt 4-bo'lim)
5. Keyin PAKET 2→6 (prompt tartibida). `npm run test:e2e` uchun Chrome kerak (T08 BLOCKED: qo'lda sinov kerak).

## To'siqlar
- GitHub push ulandi (branch `claude/checkout-mvp2` da). Yangi odam o'z akkaunti bilan repoga yozish ruxsatiga ega bo'lishi kerak; bo'lmasa `tools/checkpoint.sh` bundle yaratadi.
- Tashqi: AI provider kaliti, hamkor sandbox, haqiqiy Windows/Android/iPhone qurilma, mustaqil auditor — tegishli ID lar TRACK.csv `Tosiq` ustunida yoziladi.

## Qoidalar (o'zgarmas)
Real pul/push/deploy yo'q. Kalitlar kodga yozilmaydi. Testni yengillashtirib PASS qilma. Hisobotlar o'zbekcha.
Har bosqichdan keyin: `node tools/coverage.mjs && tools/checkpoint.sh "xabar"` va shu faylni yangila.
