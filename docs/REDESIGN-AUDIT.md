# CHECK-OUT audit va yangilanish

## Dastlabki texnik audit

- Web platforma ES modullar, HTML va CSS bilan ishlaydi; SPA hash-router `apps/web/app/app.js` ichida. PWA service worker faqat statik resurslarni keshlaydi, API so'rovlari serverda qoladi. Classic va offline checker, extension hamda Windows yordamchi dasturi alohida kirish nuqtalaridir.
- Server Node.js HTTP, SQLite (`node:sqlite`) va parametrli SQL so'rovlariga tayangan. `accounts.js`, `db.js`, `services/history.js`, `services/scan.js`, `services/pay/` hisob, tarix, tekshiruv va bitimni yuritadi. API routerda Origin/CSRF, sessiya cookie, ro'l va bitim ishtirokchisi nazorati, so'rov cheklovlari va CSP mavjud.
- Web skaner aqlli aniqlash, alohida tur formalari, lokal OCR va tasdiqlash, risk indikatorlari, dalillar, maslahat va xatolik holatlarini qo'llaydi. Demo va production ma'lumot rejimlari ajratilgan. Bitim sandbox provayderi orqali ishlaydi.
- Amaldagi tema tokenlari qizil, oltin, ko'k; standart ko'k/tun. Mahalliy va hisob sozlamalari mavjud. Oltinni yashilga moslashtirish va eski qiymatni migratsiya qilish kerak. Risk ranglari allaqachon alohida tokenlardir.
- Telefon navigatsiyasi floating, lekin desktopda yuqori qatorga o'rnatilgan. Referens uchun chap sidebar, shaffof suyuq shisha va aniq faol holat kerak. Home skaner markazida matn va skan ikonkasi mavjud; qalqon, halqa, yorug'lik va alohida CTA bilan boyitiladi.
- Home real tarix va ogohlantirishlarni yuklaydi. History API qidirish, kategoriya va risk filtrlari bilan 300 ta yozuvgacha qaytaradi. Sana/saralash va batafsil saqlangan indikatorlar interfeysi yetishmaydi. Umumiy o'chirish tasdiqlanadi, individual va umumiy o'chirish xatoliklarini boshqarish kuchaytiriladi.
- Bitimning mehmon holatida faqat kirish tugmasi bor. Sandbox izohi, jarayon va registratsiya havolasi kerak. More menyusida mavjud xizmatlar bir ro'yxatda; guruhlash va sozlamalar bo'limi kerak.
- Mavjud testlar responsive, tema, autentifikatsiya, QR/OCR, risk, maxfiylik, Bitim, accessibility va API oqimlarini qamrab oladi. Desktop navigatsiyasining eski joylashuviga test bog'langan, yangi talablarga mos yangilanishi kerak.

## Amalga oshirish rejasi

1. Markaziy tema tokenlari, legacy preference migratsiyasi va barcha tillardagi nazorat elementlari.
2. Mobile Liquid Glass panel, desktop glass sidebar va home dashboard kompozitsiyasi.
3. Tarixning haqiqiy ma'lumotlari asosida sana, saralash, statistika va tafsilotlar, Bitim mehmon holati, guruhli More menyusi, skan metadata.
4. Unit, typecheck, lint, browser regression va mobil/desktop vizual tekshiruv. Mavjud lokal o'zgarishlar saqlanadi. Nashr foydalanuvchining tasdig'idan keyin.

## Yakuniy o'zgarishlar

| Qism | Natija | Asosiy fayllar |
| --- | --- | --- |
| Web shell va navigatsiya | 1024px dan boshlab chap glass sidebar, telefonda xavfsiz maydonni hisobga oluvchi floating pill; beshta asosiy bo'lim, keyboard active state va More guruhlari. | `apps/web/index.html`, `apps/web/app/app.js`, `apps/web/app/platform.css` |
| Mavzu va rejim | Ko'k, qizil, yashil palitralar; standart ko'k/tun. Kunduz/tun alohida saqlanadi, avvalgi avtomatik rejim ham mavjud. Oltin sozlama yashilga moslashtiriladi. Qurilmada tanlangan ko'rinish hisobdagi standartdan ustun. | `apps/web/app/store.js`, `apps/web/app/theme-init.js`, `apps/web/app/app.js`, `apps/api/accounts.js`, `apps/web/app/i18n/` |
| Asosiy sahifa | Qalqon, bir necha halqa, yoruqlik nuqtalari, aniq CTA, mobil va ikki ustunli desktop dashboard; real tarix va ogohlantirishlar. | `apps/web/app/views/home.js`, `apps/web/app/platform.css` |
| Skaner va natija | Aqlli kiritish va 7 turdagi maxsus forma saqlandi, tur tanlash paneli o'raluvchi bo'ldi, natijada tur va vaqt ko'rsatiladi. Mavjud risk dvigateli, OCR tasdiqlash, loading/error va dalillar ishlatiladi. | `apps/web/app/views/result.js`, `apps/web/app/platform.css` |
| Tarix | Qidiruv, kategoriya va risk filtrlari, sana oralig'i (Toshkent vaqti), uch saralash variantlari, ko'rsatilgan yozuvlar statistikasi, saqlangan indikatorlar tafsiloti va xato holati. Ommaviy o'chirish tasdiqlanadi. | `apps/web/app/views/history.js`, `apps/web/app/api.js`, `apps/api/server.js`, `apps/api/services/history.js` |
| Bitim | Mehmon uchun jarayon tavsifi, bosqichlar, sandbox ma'lumoti, kirish va registratsiya. Bitimning haqiqiy mavjud server jarayoni testdan o'tdi. | `apps/web/app/views/pay.js` |
| Sozlamalar | Uchta vizual palitra kartasi, kunduz/tun, keyboard orqali tanlov va fokus, Edge Assist va mavjud soddalashtirish sozlamalari. | `apps/web/app/views/profile.js`, `apps/web/app/app.js` |

## Xavfsizlik va unumdorlik tekshiruvi

- Hisoblar `scrypt` va har bir foydalanuvchiga alohida salt, tasodifiy sessiya tokeni va uning hashidan foydalanadi. `HttpOnly`, `SameSite=Strict` cookie, HTTPS public originda `Secure` atributi, Origin/CSRF hamda server-side rol/egalik tekshiruvlari mavjud. Login, recovery/MFA, CSRF, hisoblararo ma'lumot izolyatsiyasi testlardan o'tdi.
- Tarix filterlari parametrli SQL orqali bajariladi. Saralash faqat oldindan belgilangan SQL ifodalari orqali tanlanadi. Xususiy yozuvlarning hisob egasiga bog'lanishi saqlandi; karta raqamlari serverda ham maskalanadi. Sana chegaralari +05:00 bo'yicha hisoblanadi.
- OCR lokal ishlaydi. Faylning haqiqiy turi, 8 MiB, 16 MP limitlari va OCR tasdiqlash oqimi tekshirildi. Maxfiy kodlar yoki to'liq karta ma'lumotlari AI'ga yuborishni cheklovchi kontraktlar mavjud; ularning unit sinovlari o'tdi.
- Server statik resurslarga CSP, nosniff, referrer policy beradi, API'lar no-store bilan ishlaydi. PWA API javoblarini keshlamaydi. Qo'shimcha paket o'rnatilmadi. `npm audit` dev va production bog'liqliklarida 0 ta ma'lum zaiflik ko'rsatdi.
- Mobil va desktop uchun bir xil CSS tokenlari ishlatiladi. Animatsiya kamaytirish tizim sozlamasi va yengil rejimga moslashadi. Katta rangli fonlar mavjud WebP resurslarga tayangan. Mavzu tanlovi dastlabki CSS chizilishidan avval qo'llanadi. Xavf ma'nolari alohida tokenlar orqali barcha palitralarda saqlanadi.
- Hisob ma'lumotlarining haqiqiy Render konfiguratsiyasi, hosting zaxira nusxasi, tashqi providerlar va maxfiy qiymatlari deployment tasdig'idan keyingi tekshiruvga tegishli. Bu lokal audit tashqi mustaqil penetratsion sinov darajasidagi kafolat bermaydi.

## QA natijalari

| Sinov | Natija |
| --- | --- |
| `npm run build` | Muvaffaqiyatli, 159 fayl, 33.1 MiB |
| `npm run lint` | 170 fayl, 0 muammo |
| `npm run typecheck` | Muvaffaqiyatli |
| `npm test` | 210/210 o'tdi, skip 0 |
| `npm run test:e2e -- --workers=2` | 89/89 o'tdi, Google Chrome/Playwright |
| Uch palitra va kunduz/tun, kontrast | 6 kombinatsiya; mavjud WCAG AA token kontrasti testi o'tdi. Rang boshqaruvi, refresh, eski oltin preference migratsiyasi alohida tekshirildi. |
| Responsive | 320, 375, 390, 430, 768, 1024, 1440, 1920px; qo'shimcha production-mode smoke: 27 yo'nalish × 4 kenglik (320, 768, 1024, 1440), overflow va sahifa JS xatolari 0 |
| Funktsionallik | Skaner, history, login/signup, MFA/recovery, PWA, foydalanuvchi izolyatsiyasi, OCR, screenshot, Edge Assist, ogohlantirishlar, shikoyat, moderator, sandbox Bitim va extension oqimlari o'tdi. |
| Lokal production-mode preview | `/api/health` HTTP 200, `ok: true`, `demo: false` |

Dalillar: `docs/evidence/unit-junit.xml`, `docs/evidence/e2e-results.json`, `docs/evidence/e2e-junit.xml`, `docs/evidence/PLATFORM/` va `CHECK-OUT-Progress/evidence/UI/e2e/`.

## Qolgan cheklovlar

- Chrome emulyatsiyasi va desktop browser tasdiqlangan; jismoniy telefon, iOS Safari va haqiqiy mobil safe-area alohida sinovga muhtoj.
- AI haqiqiy tashqi provayderi va jonli bank integratsiyasi bu lokal sinovda tekshirilmagan. To'lov sandbox bilan ishlaydi va mavjud risk natijalari xavfsizlikni kafolatlamaydi.
- Tavsiya sifatida berilgan PDF xavfsizlik hisobotini yangi xizmat shaklida qo'shish bu dizayn iteratsiyasida amalga oshirilmadi. Mavjud dalil, AI izohi, dashboard statistikasi va bildirishnomalar saqlangan.
- Loyihada ish boshlanishidan avval sahifadan tashqari extension va evidence o'zgarishlari Git indexida mavjud edi. Mahalliy test hisoboti va ekran tasvirlari yangilandi; keyingi nashrdan oldin tasdiqlangan diffning tarkibi tekshiriladi.

## Ko'rib chiqish

Mahalliy preview: http://127.0.0.1:5188/ (alohida vaqtinchalik SQLite katalogi, production ma'lumot rejimi). Ko'rinish sozlamalari `#/profile/appearance` orqali ham ochiladi. Browser DevTools qurilma emulyatsiyasi mobil ko'rinishni sinashga yordam beradi. Har qanday keyingi GitHub push va Render deploy faqat foydalanuvchi explicit tasdig'i asosida.
