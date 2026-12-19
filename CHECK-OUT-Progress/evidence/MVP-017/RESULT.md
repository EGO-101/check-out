# MVP-017 — OCR tasdiqlash va preprocess (M03 qismi)

Sana: 2026-12-19 · Muhit: Windows 11, Node 26.14.0, Google Chrome (Playwright) · Dvigatel: tesseract.js 7, lokal `uzb+uzb_cyrl`, tarmoqsiz

## Nima qilindi
- `packages/ocr/preprocess.js`: sifat bahosi (qorong‘i, yaltirash, past kontrast, xiralik, kichik rasm), kulrang + kontrastni cho‘zish, tungi mavzu skrinshotini invert qilish, chorak burilish, kichik rasmni kattalashtirish. Sof funksiyalar: brauzer, kengaytma va Node testlarida bir xil.
- Ilova oqimi (`#/scan/screenshot`): oldindan ko‘rish → sifat ogohlantirishlari → chapga/o‘ngga burish → «Sifatni yaxshilash» → OCR → tahrirlanadigan matn → har bir raqam, foiz, @nom, havola va OCR ishonchsiz so‘z alohida belgilanmaguncha tahlil tugmasi yopiq.

## Sintetik to‘plam (`tests/e2e/ocr-suite.spec.mjs`, `ocr-suite.json`)
Etalon: «Kanal narxi 450 000 som / Oldindan 50% tolang @shop_uz». Aniqlik = 1 − Levenshtein/uzunlik.

| Variant | O‘lcham | Sifat ogohlantirishi | Preprocess’siz | Preprocess bilan | 450 topildi |
|---|---|---|---|---|---|
| tiniq | 748×150 | — | 0.923 | 0.923 | ha |
| xira (blur 1.8) | 748×150 | blurry | 0.923 | 0.923 | ha |
| tungi mavzu | 748×150 | (yorug‘ matn aniqlandi → invert) | 0.827 | 0.904 | ha |
| past kontrast | 748×150 | low_contrast, blurry | 0.827 | 0.923 | ha |
| kichik (15 px) | 255×51 | small | 0.827 | 0.923 | ha |
| 90° aylangan | 150×748 | — | **0.000** | 0.923 (foydalanuvchi burishi bilan) | faqat preprocess bilan |
| buzilgan PNG | — | «Rasmni ochib bo‘lmadi» | — | — | — |

Qabul shartlari testda: preprocess hech bir variantni yomonlashtirmaydi (−0.05 dan ortiq emas), summa hamma joyda tiklanadi, aylangan rasm +0.3 dan ko‘p yaxshilanadi, OCR tarmoqqa chiqmaydi.

## Ochiq topilma (M03.05 xavfi tasdiqlandi)
Lokal o‘zbek modeli `50%` ni `5090`/`5096`, `@shop_uz` ni `shop uz` deb o‘qiydi — barcha variantlarda. Himoya: bu qiymatlar raqam sifatida belgilanadi va foydalanuvchi rasm bilan solishtirib tasdiqlamaguncha tahlil boshlanmaydi (`ocr-confirm.png`). Modelni almashtirish yoki `%`/`@` uchun maxsus tuzatish — alohida ish.

## M03 PARTIAL sabablari
Ilova oqimida kesish (crop) yo‘q; xavfli parchani rasmdagi joyi bilan bog‘lash yo‘q.

Tekshiruvlar: lint 0 · typecheck OK · unit 192/192 · e2e 60/60 · SINOV-60 FP 0 · AI adversarial 43/43.
