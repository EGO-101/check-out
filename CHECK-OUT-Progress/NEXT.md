# NEXT.md — davom ettirish nuqtasi

**Oxirgi yangilanish:** 2026-12-18 · branch `claude/checkout-mvp2` · asos commit `d44dd15` (undan keyingi commitlar: `git log --oneline`)
**Muhit:** node 22.23, linux, Playwright/Chrome hali sinalmagan bu sessiyada.

## Bajarilgan (dalil bilan)
- Klon va boshlang'ich baza o'lchandi. `npm run lint` 0 muammo, `npm run typecheck` OK.
- **Topilgan va tuzatilgan:** Node 22.23 da `undefined` SQLite'ga bog'lanmaydi → `Engine.audit` correlationId (`apps/api/engine.js`). 19 ta unit test yiqilgan edi, tuzatishdan so'ng hammasi o'tdi.
- **Topilgan va tuzatilgan:** `npm test` skripti `tests/unit/` katalogini berardi (Node 22 da ishlamaydi) → `tests/unit/*.test.mjs`.
- **MVP-001 PASS:** `reports.targetDisplay` to'liq karta saqlardi. Regressiya testi `tests/unit/mvp001-card-display.test.mjs` (avval yiqildi, keyin o'tdi), server `maskCard()`, migratsiya `005_mask_card_display`.
- Unit: 102 pass / 0 fail / 1 skip.
- `tools/coverage.mjs` (193 ID auditi) va `CHECK-OUT-Progress/TRACK.csv` (ishchi nusxa, + OtaID/Muhit/Sana ustunlari) yaratildi. Hozir: PASS=1, TODO=192.

## KEYINGI ANIQ QADAMLAR (tartib bilan)
1. `CHECK-OUT-Claude-Code/TECHNICAL-SPEC.md` ni (160 KB) bo'laklab to'liq o'qish: 0-bo'lim, I–IV qismlar. HALI O'QILMAGAN.
2. TRACK.csv dagi 192 TODO ni mavjud kod bilan solishtirish: `docs/STATUS.md` va `docs/evidence/M01..M15` ga tayanib, haqiqatan o'tganlarni qayta tekshirib PASS/PARTIAL qilish.
3. Quyi talablar (19 ekran, API metodlari, tillar, rollar, offline...) uchun alohida qatorlar qo'shish (OtaID bilan), `node tools/coverage.mjs` ni moslashtirish.
4. PAKET 1 qolgani: server validatsiya, admin/MFA, sessiyalar, toza klonda Docker/CI. (CLAUDE-CODE-PROMPT.txt 4-bo'lim)
5. Keyin PAKET 2→6 (prompt tartibida). `npm run test:e2e` uchun Chrome kerak (T08 BLOCKED: qo'lda sinov kerak).

## To'siqlar
- **GitHub push:** bu sessiyada akkaunt ulanmagan edi → push bo'lmadi, `tools/checkpoint.sh` bundle yaratadi.
- Tashqi: AI provider kaliti, hamkor sandbox, haqiqiy Windows/Android/iPhone qurilma, mustaqil auditor — tegishli ID lar TRACK.csv `Tosiq` ustunida yoziladi.

## Qoidalar (o'zgarmas)
Real pul/push/deploy yo'q. Kalitlar kodga yozilmaydi. Testni yengillashtirib PASS qilma. Hisobotlar o'zbekcha.
Har bosqichdan keyin: `node tools/coverage.mjs && tools/checkpoint.sh "xabar"` va shu faylni yangila.
