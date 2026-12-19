# Uchinchi tomon komponentlari

Server Node.js standart modullaridan foydalanadi. Brauzerga quyidagi lokal fayllar qo‘shiladi. Har birining manbasi, hajmi va SHA-256 qiymati `dist/web/vendor/MANIFEST.json` da yozilgan.

| Komponent | Versiya | Litsenziya | Qayerda | Nima uchun |
|---|---|---|---|---|
| tesseract.js | 7.0.0 | Apache-2.0 | `vendor/tesseract/` | Rasmni qurilmaning o‘zida o‘qish (OCR) |
| tesseract.js-core (WASM) | 7.0.0 | Apache-2.0 | `vendor/tesseract-core/` | Tesseract dvigatelining WebAssembly qurilmasi |
| @tesseract.js-data/uzb | 1.0.0 (4.0.0_best_int) | paket: MIT; til modeli: Tesseract tessdata — Apache-2.0 | `vendor/lang/uzb.traineddata.gz` | O‘zbek lotin til modeli |
| @tesseract.js-data/uzb_cyrl | 1.0.0 (4.0.0_best_int) | paket: MIT; til modeli: Tesseract tessdata — Apache-2.0 | `vendor/lang/uzb_cyrl.traineddata.gz` | O‘zbek kirill til modeli |
| tldts | 7.6.9 | MIT | `vendor/osint/` | Public Suffix List asosida domenni qurilmada ajratish |
| jsQR | 1.4.0 | Apache-2.0 | `vendor/jsqr/` | Brauzerda `BarcodeDetector` bo‘lmasa QR kodni qurilmada o‘qish |

Fayllar `tools/build.mjs` orqali nusxalanadi. Litsenziya matnlari `vendor/tesseract/LICENSE.md`, `vendor/tesseract-core/LICENSE`, `vendor/osint/LICENSE` va `vendor/jsqr/LICENSE` da birga tarqatiladi.

Faqat ishlab chiqishda (paketga kirmaydi): TypeScript 5.9 (Apache-2.0) — tur tekshiruvi; @playwright/test 1.66 (Apache-2.0) — Chrome’da E2E sinov; @types/node (MIT).

Shriftlar: tizim shriftlari (Segoe UI / system-ui). Ikonkalar: loyiha ichida chizilgan SVG (`packages/ui/dom.js`). Tashqi shrift yoki CDN yo‘q.
