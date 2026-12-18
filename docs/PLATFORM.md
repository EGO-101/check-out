# CHECK-OUT platformasi — arxitektura

**Think. Check. Pay.** · PARADOX CORE — Three Minds. One Core.

## Nima haqiqiy, nima lokal, nima simulyatsiya

| Qism | Holat | Izoh |
|---|---|---|
| Risk Engine (6 tekshiruv + Intelligence) | **Ishlaydi** | `packages/risk/`. Qoidalar ochiq va tushuntiriladi. Brauzerda ham, serverda ham bir xil kod ishlaydi |
| Havola tekshiruvi | **Ishlaydi** | Manzil tarkibi: format, https, IP, punycode, o‘xshatilgan brend, subdomen, qisqartirgich, zona, aldov so‘zlari. Havola **hech qachon ochilmaydi** — SSRF imkoni yo‘q |
| Karta tekshiruvi | **Ishlaydi (format + demo + hamjamiyat)** | Luhn va tizim aniqlanadi. Raqam brauzerda SHA-256 qilinadi, serverga faqat xesh, oxirgi 4 raqam va tizim yuboriladi. Yozuv topilmasa: **“Ma’lumot yetarli emas”** |
| Telefon, Telegram nomi, Sotuvchi | **Ishlaydi** | Format, chet el kodi, rasmiy xizmatga o‘xshatish, reputatsiya |
| Xabar va skrinshot | **Ishlaydi, faqat qurilmada** | OCR (Tesseract.js, `uzb` + `uzb_cyrl`) qurilmada. Matn serverga yuborilmaydi. Reputatsiya uchun faqat minimallashtirilgan kalitlar ketadi |
| Demo baza | **Sun’iy** | `apps/api/services/reputation.js` → `DEMO_SEED`. Natijada har doim “Demo baza (sun’iy)” deb belgilanadi |
| Hamjamiyat shikoyatlari | **Ishlaydi** | Moderatsiyadan keyin faqat “tasdiqlanmagan foydalanuvchi shikoyati: N” sifatida ko‘rinadi |
| Google Web Risk | **Adapter tayyor, o‘chiq** | `WEB_RISK_API_KEY` serverda bo‘lmasa yoqilmaydi. Kalit brauzerga hech qachon berilmaydi |
| Bank / CERT-CBU / IIV registri | **Ulanmagan** | Adapter joyi bor, lekin rasmiy kelishuv va tasdiqlangan APIsiz yoqib bo‘lmaydi (server 409 qaytaradi). Kod hech qanday yopiq tizimga o‘zi ulanmaydi |
| AI izohlar | **Ixtiyoriy, o‘chiq** | Qoidalar AIsiz to‘liq ishlaydi |
| To‘lov / Telegram (Classic “Sinov bitimi”) | **Simulyator** | `/classic.html` — avvalgi hakaton namoyishi, real pul yo‘q |

## Modullar

```
packages/risk/         Risk Engine (brauzer + server)
  core.js              darajalar, qoidalar katalogi (RULES), finalize, reputation interfeysi
  link.js              Link Check, rasmiy domenlar ro‘yxati, homoglif/Levenshtein
  identifiers.js       Card (prepareCard → xesh), Phone, Telegram username
  checks.js            checkLink/Card/Phone/Username/Message/Seller + intelligence()
  summary.js           shaxsiy statistika (server va qurilma uchun bir xil)
packages/analysis/     avvalgi muzlatilgan xabar tahlilchisi + cards.js (karta topish/maskalash)
packages/ocr/          lokal OCR
apps/api/
  server.js            node:http, CSP, Origin/CSRF, rate-limit, marshrutlar
  accounts.js          Auth Service (scrypt, HttpOnly cookie, CSRF, bloklash)
  services/scan.js     Scan Service (serverda Risk Engine)
  services/reputation.js  demo + hamjamiyat manbalari
  services/history.js  History Service + Purchase Sessions
  services/community.js   Report Service, Notification Service, Alerts
  services/admin.js    Admin Service: statistika, qoidalar, integratsiyalar, audit, xatolar, rollar
  db.js                migratsiyalar (004_platform)
apps/web/              PWA: index.html + app/ (router, views, i18n, platform.css), admin.html, sw.js, manifest
apps/extension/        MV3 kengaytma: popup, yon panel, Edge Assist (faqat foydalanuvchi bosganda)
```

## Risk Engine natijasi

```json
{ "kind": "link", "level": "high", "score": 89,
  "signals": [{ "id": "link_brand_subdomain", "sev": "high", "source": "rules", "params": { "brand": "olx.uz", "domain": "secure-pay.top" } }],
  "sources": ["rules"], "recommendations": ["rec_dont_pay", "…"], "subject": "olx.uz.secure-pay.top/login",
  "checkedAt": "…", "engine": "checkout-risk 1.0.0", "demo": false, "insufficient": false }
```

Darajalar: **HIGH** (jiddiy signal), **CAUTION** (o‘rta signal yoki ikkita kuchsiz), **LOW** (tekshirildi, jiddiy alomat yo‘q — kafolat emas), **UNKNOWN** (ma’lumot yetarli emas). `score` — vizual indikator, statistik ehtimollik emas; UI buni yozib qo‘yadi. Admin qoidani o‘chirishi yoki darajasini o‘zgartirishi mumkin (`risk_rules`).

## Ma’lumotlar bazasi (SQLite, `004_platform`)

| Model | Jadval | Nima saqlanadi |
|---|---|---|
| Users (+ rol) | `users.role` | user / moderator / admin |
| UserPreferences | `users.settings` (JSON) | mavzu, rejim, til, tarix, Privacy Mode, Edge Assist |
| ScanResults | `scans` | tur, daraja, ball, **maskalangan** qisqa natija, sessiya, demo |
| RiskSignals | `risk_signals` | qaysi qoida ishladi (id, daraja) |
| PurchaseSessions | `purchase_sessions`, `session_events` | nom, holat, qaror, timeline |
| Reports | `reports` | hodisa, minimallashtirilgan kalit, izoh, moderatsiya holati |
| Notifications | `notifications` | shikoyat holati |
| RiskRules | `risk_rules` | admin o‘zgartirgan qoidalar |
| Integrations | `integrations` | adapter yoqilganmi (sirlar emas) |
| AuditLogs | `audit_logs` | admin/moderator amallari, rad etilgan urinishlar |
| DemoFixtures | `demo_fixtures` | sun’iy kalitlar (karta — xesh) |
| — | `error_logs` | 5xx xatolar: marshrut shabloni, kod, correlationId |

Hech bir jadvalda to‘liq karta raqami, xabar matni yoki rasm yo‘q. Server qisqa natijadagi 12+ xonali raqamlarni qo‘shimcha ravishda maskalaydi.

## API

Ommaviy (hisobsiz): `GET /api/config` · `POST /api/scan` · `POST /api/reputation` · `GET /api/alerts` · `POST /api/reports`.
Hisob: `/api/auth/{register,login,logout,password,me}` · `/api/me/{scans,stats,sessions,reports,notifications,export,settings}` · `DELETE /api/me`.
Admin (`role` serverda tekshiriladi, har o‘zgarish auditga yoziladi): `/api/admin/{stats,reports,rules,integrations,fixtures,alerts,audit,errors,users}`.

## Xavfsizlik

Input validatsiya (har servisda) · rate limiting (umumiy, auth, scan, report) · scrypt parollar + bloklash · HttpOnly SameSite=Strict cookie (+Secure HTTPS’da) · CSRF token · Origin tekshiruvi · RBAC · qat’iy CSP (`default-src 'self'`, inline skript yo‘q) · SSRF yo‘q (server tashqi URL ochmaydi) · fayl yuklash serverga bormaydi (OCR qurilmada, imzo bo‘yicha tekshiriladi) · loglarda faqat ruxsat etilgan maydonlar · API kalitlari faqat serverda (env). Tahlil qilinayotgan matndagi “buyruqlar” bajarilmaydi — test `PLAT-R07`.

## Stek bo‘yicha qaror

Topshiriqda Next.js/PostgreSQL/Prisma tavsiya qilingan, lekin “mavjud samarali texnologiyani keraksiz almashtirma” degan shart ham bor. Mavjud loyiha bog‘liqliksiz Node (`node:http`, `node:sqlite`) da ishlaydi va internetsiz ZIP sifatida tarqatiladi. Shu sababli stek saqlandi: servislar alohida modullarda, ma’lumotlar sxemasi migratsiyalar bilan. PostgreSQL’ga o‘tish uchun faqat `db.js` va servislardagi SQL qatlamini almashtirish kifoya.
