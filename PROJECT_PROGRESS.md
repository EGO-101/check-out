# PROJECT_PROGRESS — CHECK-OUT MVP 2.0

Yangilangan: 2026-12-20 (Sessiya 3, barcha MVP bandlari ko‘rib chiqildi). Batafsil reyestr: `CHECK-OUT-Progress/TRACK.csv`, audit: `CHECK-OUT-Progress/COVERAGE.md`.

## Umumiy holat
Sessiya 3 da Risk Engine v1.1, on-premise AI qatlami, CHECK-OUT Pay v1 UI va operator paneli, lokal himoya modullari (soxta chek, APK/QR, SOS, e’tiroz, hamkorlar, sodda rejim) qurildi. Windows ilovasi, QuickScan kontrakti, korpus va real qurilma/hamkor sinovlari qolgan.

**193 asosiy band:** PASS 87 · PARTIAL 11 · BLOCKED 10 · TODO 85 · FAIL 0 (MVP-001…045: PASS 30 · PARTIAL 5 · BLOCKED 10) (Sessiya 2 oxirida PASS 41 · PARTIAL 8). **19 ekran:** PASS 8 · PARTIAL 11.
Taxminiy umumiy progress: ~39% (PARTIAL yarim hisoblanganda; (87 + 5.5) / 193).

## Sessiya 3 tekshiruvlari (Windows 11, Node 26.14.0, Google Chrome)
| Buyruq | Natija |
|---|---|
| npm run lint / typecheck | 0 muammo (138 fayl) / OK |
| npm test | **183/183** (sessiya boshida 149/149) |
| npm run test:e2e | **56/56** (sessiya boshida 43/43; kengaytma toza Edge profilida) |
| npm run evaluate | SINOV-60 ishchi 36/36, nazorat 24/24, FP 0; kanal 24/24 |
| npm run audit:coverage | 0 muammo |

## Sessiya 3 da tugallangan (PASS)
- MVP-006 CI + staging HTTPS · MVP-035/037/038 Pay v1 UI, hold expiry, operator paneli va apellyatsiya · P17, P21, P24–P30, P34, P36 (P24/P30 real xato tuzatildi)
- Risk Engine v1.1 (6 tuzatish, FP 0) · on-premise AI (O‘RQ-547) · T-bandlar 17 ta aniq test bilan
- MVP-020 AI adversarial va privacy suite (43 holat, release hisobot `npm run ai:adversarial`) va T20; OCR uslubidagi yashirin karta/kod/havola niqoblanmay AI’ga ketishi tuzatildi
- MVP-012 prompt va guidance katalogi: xeshga bog‘langan reviewer tasdig‘i, faollashtirish, rollback (T41), audit; admin panelida «Prompt versiyalari»
- MVP-021 Sessiya Intelligence: telefon va Telegram akkaunt almashishi signali (niqoblangan dalil), T27 ownership testlari, sessiya o‘chirilganda tekshiruvlari ham o‘chadi; M08 PARTIAL (AI sessiya xulosasi yo‘q)
- MVP-017 OCR preprocess va tasdiqlash: sifat ogohlantirishi, burish, kontrast/tungi mavzu/kattalashtirish, har bir raqam/havola tasdig‘i; 7 variantli sintetik to‘plam (aylangan rasm 0 → 0.92)
- MVP-027 accessibility (PARTIAL): WCAG AA kontrast 6 mavzuda (ruby/tun tuzatildi), 15 ekran × 3 til SR tuzilmasi, klaviatura, i18n kalit testlari; real ekran o‘quvchi bilan qo‘lda sinov qoldi
- MVP-028 observability: daqiqalik HTTP metrikalari (p50/p95/p99, 2xx/4xx/5xx), 8 ta ogohlantirish qoidasi (5xx, p95, spike, auth abuse, 429, AI nosozligi, global cap, token budjeti), tarix, admin «Monitoring», ixtiyoriy https webhook
- MVP-029: shifrlangan backup/restore (AES-256-GCM, integrity_check, sxema qo‘riqchisi), T40 restart mashqi, rollback runbook (`docs/RUNBOOK.md`), yuklama testi (40 VU, 346 rps, xato 0%, p95 235 ms)
- Windows mijozi (`apps/windows/`, C# .NET 9 WPF + WebView2): MVP-040 (Windows=web 84/84), MVP-041 WGC capture va MVP-044 AI/bridge — PASS; MVP-042 (ikki tugma, tray, hotkey), MVP-043 (OCR panel: sintetik oyna, Chrome, Notepad) va MVP-045 (portable 84,7 MiB, install/uninstall mashqi 11/11) — PARTIAL (ikkinchi monitor, Telegram/Word, toza VM)
- MVP-002: real karta lookup’i yopildi (tuzsiz SHA-256 qaytariluvchan); production’da karta kaliti qurilmadan chiqmaydi va saqlanmaydi (`docs/PRIVACY-CARD.md`)
- Lokal modullar: soxta chek, APK/QR, SOS, obyekt egasi e’tirozi, hamkorlar sahifasi; A30 sodda rejim PARTIAL

## Qisman (PARTIAL) va BLOCKED
- PARTIAL: M03 (crop, parcha↔rasm), M04, MVP-027/T37 (real SR qo‘lda), M08 (AI sessiya xulosasi), M15, MVP-026 (ikonka orqali real skan qo‘lda), MVP-040 (Windows sirti yo‘q), A30
- BLOCKED: MVP-010, MVP-015, MVP-018/019, MVP-025, MVP-030/031, MVP-032, MVP-034, MVP-039 — NEXT_STEPS.md → “Tashqi resurs”

## Sessiya 2 ma’lumotlari (tarix)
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
