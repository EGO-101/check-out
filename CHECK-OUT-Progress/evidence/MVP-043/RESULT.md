# MVP-043 — Windows OCR va mini risk panel (PARTIAL, 2026-12-20)

## Ishlash tartibi
- WebView2 lokal sahifani `https://checkout.local/desktop.html` manzilida ochadi. Bu virtual host, `dist/web` papkasidan beriladi.
- OCR uchun web ilovadagi kodning o‘zi ishlatiladi: `packages/ocr` (Tesseract, uzb + uzb_cyrl), keyin `prepareCanvas` va `flagTokens`.
- Xavf `packages/risk/quickscan.js` bilan, `surface: 'windows'` parametri bilan hisoblanadi.
- Natija tasdiqlangan dizaynda chiqadi (platform.css, 3 mavzu, kun/tun, uz/ru/en). Ekranda quyidagilar bor:
  - daraja va ball;
  - signallar va tavsiyalar;
  - noaniq tokenlar ro‘yxati;
  - tahrirlanadigan OCR matni va "Qayta tekshirish" tugmasi.
- Qo‘lda matn kiritish rejimi bor. Ovozli o‘qish standart holatda o‘chiq; yoqilsa, faqat daraja va tavsiya o‘qiladi, kod va raqamlar hech qachon o‘qilmaydi.
- Rasm faqat xotirada turadi: base64 → canvas → OCR. Shundan keyin canvas 0×0 ga tushiriladi, hech narsa saqlanmaydi.

## Self-test natijalari (`selftest.json`, 20/20 PASS)

| Nishon | Natija | Vaqt |
|---|---|---|
| Sintetik suhbat (WPF oyna) | high 90/100 | ~4,8 s |
| Chrome oynasi (`--app`, sintetik chat sahifasi) | high 70/100 | 3,6 s |
| Notepad (sintetik suhbat .txt) | high 90/100 | 4,8 s |

Har bir holatda `frameDisposed: true`.

Skrinshotlar: `panel-result.png`, `panel-chrome.png`, `panel-notepad.png`, `panel-ai.png`.

## Qolgan
- Telegram Desktop, Word va PDF ko‘ruvchi bu kompyuterda o‘rnatilmagan. Ularda haqiqiy suhbat yoki hujjat bilan qo‘lda sinov o‘tkazish kerak.
