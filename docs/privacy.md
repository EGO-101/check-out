# Maxfiylik

| Ma’lumot | Qayerda ishlanadi | Saqlanadimi | Tashqariga chiqadimi |
|---|---|---|---|
| Chat matni | Brauzerda (`packages/analysis`) | Yo‘q (xotirada, tahrir bilan almashtiriladi) | Yo‘q — serverga ham yuborilmaydi |
| Rasm / skrinshot | Brauzerda, lokal OCR (tesseract.js WASM) | Yo‘q; OCR tugagach bitmap yopiladi | Yo‘q |
| Havola | Brauzerda URL parser + lokal katalog | Yo‘q | Yo‘q — havola ochilmaydi, query tashlanadi |
| Shaxsiy taklif havolasi (`t.me/+…`) | Parserda niqoblanadi | Yo‘q | Yo‘q — token xotirada ham qolmaydi |
| Ixtiyoriy tarix | `localStorage` | Faqat vaqt + natija turi, ≤20 ta, ≤7 kun; standart O‘CHIQ | Yo‘q |
| OSINT rasm arxivi | `localStorage`, faqat “Rasmni arxivga qo‘shish” bosilganda | 100 tagacha rasm izi, ochiq manba havolasi va qo‘shilgan vaqt | Mahalliy amallar tashqi so‘rov yubormaydi |
| Sinov bitimi | Lokal server SQLite (`.data/checkout.db`) | Sun’iy ID va summalar; sessiya 24 soat | Yo‘q (loopback) |
| Server jurnali | stdout | Faqat ruxsat etilgan maydonlar: vaqt, daraja, hodisa, marshrut shabloni, status, ms, correlationId | Yo‘q |

Jurnalga hech qachon tushmaydi: so‘rov tanasi, cookie, CSRF, query, bitim/nizo ID (marshrut shablonga almashtiriladi), Telegram ID, summa, chat, rasm. Bu `tests/unit/api.test.mjs` da sinalgan (T15).

Cookie: `co_sid`, HttpOnly, SameSite=Strict, Path=/, 24 soat. Har o‘zgartiruvchi so‘rov CSRF tokeni va Origin tekshiruvidan o‘tadi.

Chrome kengaytmasi `sidePanel`, `activeTab` va `scripting` ruxsatlaridan foydalanadi. `scripting` CHECK-OUT ikonkasini bosganda faqat faol sahifaga chet tugmasini joylaydi. Doimiy host ruxsati berilmaydi. Skan faqat foydalanuvchi ikonkani bosgandan keyin, aynan o‘sha tab/URL/navigatsiya uchun bir marta.

O‘chirish uchun sessiya bitimlarida “Qayta boshlash”, tahlil tarixida “Tarixni tozalash”, OSINT’da “Rasm arxivini tozalash” amallaridan foydalaning. `.data/` papkasini o‘chirish serverdagi yozuvlarni o‘chiradi.

OSINT’dagi ICANN, Google Lens va TinEye tugmalari tashqi sahifalarni ochadi. Ushbu xizmatlarga qidiruv matni yoki rasmni foydalanuvchi o‘zi yuboradi.
