# Yangi noutbukda davom ettirish — CHECK-OUT MVP 2.0

Bu fayl ishni boshqa kompyuterda aynan shu joydan davom ettirish uchun. Holat: **2026-12-20**, Sessiya 3: barcha MVP-001…045 bandlari ko‘rib chiqildi (30 PASS, 5 PARTIAL, 10 BLOCKED — tashqi resurs).

## 1. Hozirgi holat (qisqa)

- GitHub: https://github.com/EGO-101/check-out, `main` tarmog‘i. Barcha kod, test va dalillar shu yerda.
- Ommaviy demo: https://check-out-jbv6.onrender.com (Render, bepul reja).
- Tekshiruvlar (Windows 11, Node 26.14.0): lint 0 · typecheck OK · unit 208/208 · Windows xUnit 24/24 · Windows self-test 20/20 · install mashqi 11/11 · e2e 56+ · SINOV-60 FP 0 · audit 0 muammo.
- Reyestr (193 asosiy band): **PASS 87 · PARTIAL 11 · BLOCKED 10 · TODO 85 · FAIL 0**. To‘liq ro‘yxat: `CHECK-OUT-Progress/TRACK.csv`, audit: `CHECK-OUT-Progress/COVERAGE.md`.
- Sessiya 3 da bajarilgan bosqichlar: 0, 1A (Risk Engine v1.1), 1B (on-premise AI), 2 (Pay v1 UI + operator), 3 (soxta chek, APK/QR, SOS, e’tiroz, hamkorlar, sodda rejim), 4 ning bir qismi (MVP-040 QuickScan kontrakti, MVP-026 kengaytma e2e, MVP-016 QR fallback).

### Windows mijozi
- .NET 9 SDK (`winget install Microsoft.DotNet.SDK.9` yoki dotnet-install.ps1) va WebView2 Runtime kerak.
- `npm run build` → `dotnet test apps\windows\Checkout.Tests` → `apps\windows\Packaging\build.ps1 -SkipWeb` → `test-install.ps1`. Batafsil: `apps/windows/README.md`.

## 2. Yangi noutbukni tayyorlash

1. O‘rnating: **Git**, **Node.js 22.13 yoki yangiroq** (`node:sqlite` kerak), **Google Chrome**. Windows bo‘lsa Microsoft Edge allaqachon bor (kengaytma testi Edge’da ishlaydi).
2. Repo’ni oling:
   ```
   git clone https://github.com/EGO-101/check-out.git
   cd check-out
   npm ci
   npx playwright install chrome
   npm run build
   ```
3. GitHub’ga push qilish uchun (GitHub CLI bilan):
   ```
   gh auth login --web
   gh auth setup-git
   ```
   EGO-101 hisobiga kiring. `ci.yml` ni o‘zgartirish kerak bo‘lsa: `gh auth refresh -s workflow`.
4. Tekshirish:
   ```
   npm run lint
   npm run typecheck
   npm test
   npm run test:e2e
   npm run evaluate
   npm run audit:coverage
   ```
   Hammasi yashil bo‘lishi kerak (unit 208, e2e 65, `npm run ai:adversarial` 43/43). Kengaytma testi (`tests/e2e/extension.spec.mjs`) Edge yoki Playwright Chromium’ni talab qiladi; ular bo‘lmasa sababi yozilgan holda **skip** bo‘ladi.
5. Lokal ishga tushirish: `npm run dev` → http://127.0.0.1:5178

## 3. GitHub’da YO‘Q narsalar (qo‘lda ko‘chiring)

| Nima | Qayerda edi | Nima qilish kerak |
|---|---|---|
| Demo video loyihasi (525 MB) | `Desktop/CHECKOUT-VIDEO/` (1_VIDEO, 2_LOYIHA, 3_OVOZ, 4_HUJJATLAR) | Fleshka yoki Google Drive orqali ko‘chiring. Git’ga qo‘ymang (hajm katta). |
| `.env`, kalitlar, `mfa.key`, `.data/` | — | Ataylab yuklanmagan. Demo uchun kerak emas: server ularni o‘zi yaratadi. Haqiqiy kalitlarni faqat environment orqali bering. |
| `node_modules/`, `dist/` | — | `npm ci` va `npm run build` qayta yaratadi. |

## 4. Render (demo sayt) — muhim

- Render push’ni **avtomatik olmaydi**: repo Render GitHub ilovasisiz ulangan. Har push’dan keyin:
  dashboard.render.com → `check-out` xizmati → **Manual Deploy → Deploy latest commit**.
- Tekshirish: saytdagi `/app/app.js` yoki `/packages/risk/quickscan.js` yangi kodni berishi kerak. `/api/health` → `{"ok":true,...}`.
- Doimiy yechim (bir marta, sizning amalingiz): Render’da GitHub ilovasini EGO-101/check-out’ga ulash yoki Settings → Deploy Hook manzilini GitHub Secrets’ga qo‘shish.

## 5. Keyingi vazifalar (tartib bilan)

1. **MVP-026 qo‘lda sinov**: Chrome va Edge’da kengaytmani “Load unpacked” (`dist/extension`) bilan yuklab, ikonkani bosib haqiqiy sahifa skanini sinash; natijani `CHECK-OUT-Progress/evidence/MVP-026/` ga yozish → PASS.
2. ~~MVP-020~~ (2026-12-19 PASS), ~~MVP-012~~, ~~MVP-021~~, ~~MVP-017~~ (2026-12-19 PASS).
3. MVP-027 (avtomatik qismi bajarildi; real ekran o‘quvchi sinovi qoldi), **MVP-028** observability, **MVP-029** backup/restore/rollback, **MVP-002** karta identifikatori privacy hujjati, **EXT-04** migratsiya, **EXT-06** release ZIP tekshiruvi.
4. **MVP-041…045** Windows ilovasi (native build va imzo — tashqi resurs).
5. Demo video tuzatishi: siz “Tuzatish bor” degansiz, lekin nima tuzatilishi yozilmagan.

Tashqi resurs kutayotganlar (BLOCKED): MVP-010 (AI kaliti), MVP-015 (Web Risk kaliti), MVP-018/019 (korpus + annotator), MVP-025 (real telefonlar), MVP-030/031 (pilot, audit), MVP-032, MVP-034/039 (to‘lov hamkori). Batafsil: `NEXT_STEPS.md`.

## 6. Claude Code’da davom ettirish

Repo papkasida Claude Code’ni oching va shu matnni yuboring:

```
@YANGI-NOUTBUKDA-DAVOM.md @MASTER-PROMPT-SESSIYA-3.md o‘qi. Avval CLAUDE.md, PROJECT_PROGRESS.md,
NEXT_STEPS.md, CHECK-OUT-Progress/NEXT.md va TRACK.csv ni ko‘r. npm ci, build va barcha testlarni
yurgizib, holat shu faylga mosligini tekshir. Keyin "5. Keyingi vazifalar" ro‘yxatidan davom et.
Qoida: ISH → TEST → HUJJAT → COMMIT → PUSH → Render Manual Deploy → TEKSHIRUV. Hisobot o‘zbekcha.
```

## 7. O‘zgarmas qoidalar (eslatma)

- Force push yo‘q. `.env`, kalitlar, `mfa.key`, `.data/`, `node_modules` GitHub’ga tushmaydi.
- Karta raqami, OTP, parol va xom skrinshot serverda saqlanmaydi (`apps/api/services/privacy.js`).
- AI: faqat rozilik + niqoblangan matn; AI xavfni pasaytira olmaydi va yolg‘iz o‘zi HIGH bera olmaydi.
- Real pul rejimi yopiq — faqat simulyator yoki ruxsatli sandbox.
- `CHECK-OUT-Claude-Code/` asl fayllari o‘zgartirilmaydi. Dizayn: 3 mavzu, kun/tun, uz/ru/en.
- Windows’da Git Bash heredoc `\\` ni `\` ga aylantiradi: JS escape’li patch’larni fayl orqali yozing.
