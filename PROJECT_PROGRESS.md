# PROJECT_PROGRESS — CHECK-OUT MVP 2.0

Yangilangan: 2026-12-18 (Sessiya 2 yakuni). Batafsil reyestr: `CHECK-OUT-Progress/TRACK.csv`, audit: `CHECK-OUT-Progress/COVERAGE.md`.

## Umumiy holat
Sessiya 2 da Paket 1 (MVP-003), Paket 4 (MVP-022, MVP-024, admin AI sahifasi) va Paket 5 CHECK-OUT Pay v1 backend yadrosi qurildi. Pay v1 UI, Windows ilovasi, korpus va real qurilma/hamkor sinovlari hali qolgan.

**193 asosiy band:** PASS 41 · PARTIAL 8 · TODO 144 · FAIL 0 · BLOCKED 0 (sessiya 1 oxirida PASS 10 · PARTIAL 4). **19 ekran:** PASS 4 · PARTIAL 15.
Taxminiy umumiy progress: ~23% (PARTIAL yarim hisoblanganda; (41 + 4) / 193).

## Sessiya 2 tekshiruvlari (Windows 11, Node 26.14.0, Google Chrome)
| Buyruq | Natija |
|---|---|
| npm ci / lint / typecheck / build | OK / 0 muammo / OK / OK |
| npm test | **149/149** (sessiya boshida 119/119) |
| npm run test:e2e | 42/42 + yangi spec’lar alohida o‘tdi (yakuniy to‘liq natija NEXT.md da) |
| npm run audit:coverage | 0 muammo |

## Sessiya 2 da tugallangan (PASS)
- MVP-003 demo/production ma’lumot chegarasi (+ T38) · MVP-022 shikoyat moderatsiyasi va anti-abuse · MVP-024 hisobni tiklash va maxfiylik markazi
- MVP-033 bitim shartlari va ikki tomon roziligi · MVP-036 webhook, outbox/inbox, reconciliation · P01–P16, P18–P20, P22, P23, P31–P33, P35
- Ekranlar: SCR-13 maxfiylik markazi PASS; SCR-09, SCR-14 yaxshilandi (PARTIAL)

## Qisman (PARTIAL)
- MVP-006 CI (GitHub’da yurish tekshirilmagan) · MVP-010 real AI provider (kalit yo‘q) · MVP-020 adversarial to‘plam · M04
- M15 / MVP-034 (faqat simulyator), MVP-035 (UI yo‘q), MVP-037 (API bor, UI va apellyatsiya yo‘q)

## Sessiya 1 ma’lumotlari (tarix)

## Tekshiruvlar (2026-12-18, Linux, Node 22.23.5, Google Chrome)
| Buyruq | Natija |
|---|---|
| SHA256SUMS | 10/10 OK |
| npm ci / lint / typecheck / build | OK / 0 muammo / OK / OK |
| npm test | **119/119** (boshida 82/101 edi) |
| npm run test:e2e | **38/38** (boshida 36/36) |
| npm run test:checker | OK (Chrome / Pixel 7) |
| npm run evaluate | ishchi 36/36, kanal 24/24 (avval tashqi papka kerak edi — tuzatildi) |
| npm run costs | OK |
| npm run package | ZIP 181 fayl, 16.8 MiB, smoke 14/14 (avval buzilgan edi — tuzatildi) |
| npm run audit:coverage | 0 tuzilma muammosi |
| Toza GitHub klon | barcha yuqoridagi buyruqlar ishladi |

## Tugallangan (PASS)
- MVP-001 karta raqami maskalash · MVP-004 admin MFA va xavfsiz bootstrap · MVP-005 toza klon
- MVP-007 redaction · MVP-008 AI rozilik + preview · MVP-009 AIProvider + Mock · MVP-011 schema/evidence validator
- MVP-013 fusion · MVP-014 AI natija UI va xavfsiz qoralama · MVP-023 AI config, kill switch, rollback, limitlar

## Qisman (PARTIAL)
- MVP-006 CI/Docker (workflow yozildi, GitHub’dagi yurish tekshirilmadi) · MVP-010 real provider (kalit yo‘q)
- MVP-020 adversarial to‘plam (asosiy) · M04 AI Fraud Context Analyzer

## Tahrirlangan/yangi fayllar
Yangi: `apps/api/services/{privacy,ai-analysis,mfa}.js`, `apps/api/services/ai-providers/{mock,hosted}.js`, `packages/ai-contract/contract.js`, `packages/risk/fusion.js`, `prompts/analyse.js`, `tools/coverage-audit.mjs`, `.github/workflows/ci.yml`, `tests/unit/{privacy-pan,ai-gateway,mfa}.test.mjs`, `tests/e2e/ai.spec.mjs`.
O‘zgargan: `apps/api/{server,db,engine,accounts}.js`, `apps/api/services/{community,history}.js`, `apps/web/app/{api.js,views/result.js,views/profile.js,i18n/*.js}`, `tools/{build,e2e,evaluate,package}.mjs`, `package.json`, `Dockerfile`, `.gitignore`, `.dockerignore`, `CLAUDE.md`.

## Aniqlangan va yopilgan xatolar
1. Node 22’da `npm test` umuman ishlamas edi (papka argumenti).
2. 19 test SQLite `undefined` bog‘lash xatosi bilan yiqilardi (`Engine.audit`).
3. MVP-001: shikoyat API’si to‘liq karta raqamini saqlardi; tavsif 140 belgida jim kesilardi.
4. `CHECKOUT_ADMIN_LOGIN` har restartda admin berardi (ommaviy deploy’da ham).
5. `npm run evaluate` repo tashqarisidagi faylga bog‘liq edi.
6. `npm run test:checker` buildsiz ishlamasdi.
7. `npm run package` Linux’da ishlamasdi va API’ning yangi fayllarini (accounts, services) paketga qo‘shmasdi — ZIP’dagi server ishga tushmasdi.

## Oxirgi bajarilgan vazifa
Avtomatik qamrov auditi (`tools/coverage-audit.mjs`) va 19 ekran quyi yozuvlari.
