# Qo‘lda tekshirish ro‘yxati (hakam yoki jamoa uchun)

Avtomatik qism: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run package`, `npm run trace`. Quyidagilar avtomatlashtirilmagan yoki faqat qisman avtomatlashtirilgan.

| # | Qadam | Kutilgan | Holat |
|---|---|---|---|
| 1 | `ISHGA-TUSHIRISH.cmd` ni ZIP dan ochilgan, bo‘sh joyli papkada ikki marta bosish | Brauzer `http://127.0.0.1:5178/` ni ochadi | ZIP smoke avtomatik o‘tdi; odam bilan yurish — NOT RUN |
| 2 | Chrome → `chrome://extensions` → Developer mode → Load unpacked → `extension/` | “CHECK-OUT (sinov)” paydo bo‘ladi, faqat 2 ruxsat | NOT RUN (T08 BLOCKED) |
| 3 | Lokal demo tabida ikonka → yon panel → “Skanerlash” | Aynan shu tab tasviri, domen ko‘rinadi | NOT RUN (T08) |
| 4 | Skan oldidan boshqa tabga o‘tish | Skan bekor, qayta bosish so‘raladi | Mantiq unit-testda (T09); haqiqiy Chrome’da NOT RUN |
| 5 | 200% zoom, ekran o‘qigich bilan natija kartasi | O‘qiladi, fokus to‘g‘ri | Zoom e2e (T35); ekran o‘qigich NOT RUN |
| 6 | Internetni o‘chirib OCR | Ishlaydi (lokal WASM va til modeli) | E2E da tashqi so‘rovlar bloklangan holda o‘tdi; tarmoq adapteri uzilgan holda NOT RUN |
