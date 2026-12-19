# MVP-028 — Observability va budjet limit (PASS)

Sana: 2026-12-19 · Muhit: Windows 11, Node 26.14.0, Google Chrome (Playwright)

## Nima qilindi
- `apps/api/services/observability.js`: har bir `/api/*` javobi daqiqalik bucket’larga yoziladi (60 daqiqa, xotirada). Faqat marshrut shabloni, metod, status va ms saqlanadi: IP, foydalanuvchi, cookie va so‘rov tanasi yozilmaydi. 4xx javoblar status bo‘yicha guruhlanadi, shunda tasodifiy URL’lar marshrutlar jadvalini to‘ldira olmaydi.
- Ogohlantirish qoidalari (oxirgi 5 daqiqa, TECHNICAL-SPEC §8.3):

| Qoida | Daraja | Chegara |
|---|---|---|
| `http_5xx` | kritik | ≥ 20 so‘rovda 5xx ulushi ≥ 5% |
| `latency_p95` | ogohlantirish | lokal API p95 > 2000 ms (AI marshrutlari hisobga olinmaydi) |
| `traffic_spike` | ogohlantirish | oxirgi daqiqa ≥ 60 va oldingi 15 daqiqa medianasidan 5 baravar ko‘p |
| `auth_abuse` | ogohlantirish | ≥ 20 muvaffaqiyatsiz login |
| `rate_limited` | ogohlantirish | ≥ 50 ta 429 javob |
| `ai_failures` | ogohlantirish | ≥ 5 AI timeout/error/invalid |
| `ai_global_cap` | 80% da ogohlantirish, 100% da kritik | AI konfiguratsiyasidagi `globalDailyLimit` (24 soat) |
| `ai_token_budget` | 80% / 100% | `CHECKOUT_AI_DAILY_TOKENS` (berilmasa o‘chiq) |

- Holat: ochiladi → (daraja oshsa yopilib, yangisi ochiladi) → yopiladi. Tarix `alert_events` jadvalida (migratsiya `014_alert_events`) saqlanadi va server qayta ishga tushganda ochiq ogohlantirishlar tiklanadi. Baholash har 15 soniyada va har bir admin so‘rovida bajariladi.
- Yetkazish: tuzilgan log (`alert.open` / `alert.resolve`), admin paneldagi «Monitoring» bo‘limi va ixtiyoriy webhook `CHECKOUT_ALERT_WEBHOOK` (faqat `https://`, 5 s timeout). Webhook payload’ida faqat qoida nomi, daraja va raqamlar bor.
- `GET /api/admin/observability` faqat admin uchun: anonim → 401, oddiy foydalanuvchi → 403.

## Tekshiruvlar
- Unit `tests/unit/observability.test.mjs` 6/6: percentile; 5xx kritik ogohlantirishi bir marta ochilib, sog‘lom trafikda yopilishi va webhook’da route/IP yo‘qligi; p95 (AI istisno), spike, auth abuse, 429; AI nosozliklari, global cap uchun 80% → 100% eskalatsiyasi, token budjeti; restartdan keyin tiklanish, `http://` webhook rad etilishi; endpoint huquqlari va snapshot’da mijoz ma’lumoti yo‘qligi.
- E2E `tests/e2e/monitoring.spec.mjs`: admin «Monitoring» bo‘limi real trafikni ko‘rsatadi (`admin-monitoring.png`, `snapshot.json`).

## Cheklov
Real tashqi qabul qiluvchi (Telegram, e-mail yoki PagerDuty webhook’i) ulanmagan: webhook test stub’i bilan tekshirildi. Render’da yoqish uchun `CHECKOUT_ALERT_WEBHOOK` qiymatini kiritish kifoya.

Yakuniy: lint 0 · typecheck OK · unit 201/201 · e2e 64/64 · SINOV-60 FP 0 · AI adversarial 43/43.
