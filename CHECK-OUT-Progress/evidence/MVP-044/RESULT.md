# MVP-044 — AI roziligi va xavfsiz native bridge (PASS, 2026-12-20)

## Tarmoq chiqishini ikki qatlamda yopish
1. **Sahifa CSP:**
   - `connect-src 'self'`, `frame-src 'none'`, `form-action 'none'`.
   - Self-test natijasi: `fetch('https://example.com')` → `blocked`.
2. **Native WebView2 qatlami:**
   - `WebResourceRequested` faqat `https://checkout.local` ga ruxsat beradi, qolgan so‘rovlarga 403 qaytaradi (sinovda `native_blocked_requests: 1`).
   - `NavigationStarting` tashqi navigatsiyani bekor qiladi.
   - Yangi oyna, yuklab olish va ruxsat so‘rovlari rad etiladi.
   - DevTools, autofill va host-object o‘chirilgan.

## Bridge (`BridgeSchema`)
- Faqat `ready`, `result`, `ai`, `error` va `close` xabarlari qabul qilinadi.
- `captureId` joriy skanga mos bo‘lishi kerak; qo‘lda kiritilgan matn uchun `manual-*` id ishlatiladi.
- `result` xabari `stored:{image:false,text:false}` va ruxsat etilgan darajani talab qiladi. Xabar hajmi 64 KiB dan oshmasligi kerak.
- Self-test: soxta, eskirgan va juda katta xabarlar tashlandi (3/3).

## AI
- AI ixtiyoriy (opt-in) va standart holatda o‘chiq. Har bir so‘rovdan oldin niqoblangan segmentlar ko‘rsatiladi va foydalanuvchi "Roziman, yuborish" tugmasini bosishi kerak.
- Native `EgressPolicy` so‘rovni qayta tekshiradi:
  - `consent: true` bo‘lishi shart;
  - faqat `schemaVersion/language/analysisKind/segments/knownSignals` maydonlari;
  - karta raqami (12–19 ta raqam) bo‘lmasligi;
  - `data:image` yoki uzun base64 bo‘lmasligi;
  - hajmi ≤ 32 KiB.
- So‘rov faqat sozlangan CHECK-OUT origin'ga ketadi: https yoki loopback http, `/api/ai/analyse` yo‘li. Cookie va redirect ishlatilmaydi.
- Self-test (lokal server, `CHECKOUT_AI_PROVIDER=mock`):
  - `ai_consent_roundtrip`: `ai_pending` → `combined_result`.
  - Holatlar: `LocalResult>AiPending>CombinedResult`.
  - `ai_body_masked`: 598 bayt, karta raqami yo‘q.
  - `ai_card_number_refused`.
- AI ishlamasa yoki rad etsa, lokal natija o‘z kuchida qoladi (`ai_fallback:*`, `ai_refused:*`). AI xavf darajasini pasaytira olmaydi (`fuse`).
- Unit testlar: `Egress` (7), `AiBody` (8 holat), `Bridge` (9 holat).
