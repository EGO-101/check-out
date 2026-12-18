# CHECK-OUT

## Joriy holat va rivojlanish rejasi

**Sana** — 2026-yil 18-dekabr  
**Versiya** — 1.0.0, `main` tarmog‘i, `98114c7` commit  
**Jamoa** — PARADOX CORE  
**Shior** — O‘yla. Tekshir. To‘la.

[GitHub repozitoriyasi](https://github.com/EGO-101/check-out) · [Loyiha arxivi](https://github.com/EGO-101/check-out/releases/tag/archive-2026-12-18)

## 1. Loyihaning maqsadi

CHECK-OUT — O‘zbekistonda internet orqali xarid qilayotgan foydalanuvchiga pul yuborishdan oldin firibgarlik alomatlarini aniqlash, dalillarni tushunish va ehtiyotkor qaror qabul qilishda yordam beruvchi raqamli platforma.

Asosiy foydalanuvchi yo‘li:

1. Sotuvchining xabari, havolasi, telefon raqami, Telegram nomi, karta raqami yoki skrinshotini kiritish.
2. Ushbu ma’lumotlardan xavf belgilarini topish, mavjud reputatsiya manbalarini tekshirish.
3. Olingan natijani asl dalillar, manba va amaliy tavsiyalar bilan tushuntirish.
4. Bir xaridga tegishli bir nechta tekshiruvni sessiyada birlashtirish va mustaqil qaror qabul qilish.

## 2. Joriy holat

Loyiha ishlaydigan demo MVP bosqichida. Manba kod ommaviy GitHub’da joylangan, mahalliy server hamda brauzerdagi mustaqil tekshiruvchi mavjud. Internetdagi ishlab turgan platforma manzili, haqiqiy foydalanuvchilar bilan pilot va real pul operatsiyalari tasdiqlanmagan.

| Yo‘nalish | Holat | Hozirgi imkoniyat va chegara |
|---|---|---|
| Web platforma / PWA | Ishlaydi (lokal) | Moslashuvchan interfeys, o‘zbek, rus va ingliz tillari, 3 mavzu va 2 rejim |
| Risk Engine | Ishlaydi | 6 turdagi tekshiruv va Intelligence, tushuntiriladigan qoidalar, 4 xavf darajasi |
| Havola | Ishlaydi | Domen tuzilishi, o‘xshatilgan brend, qisqartirgich, IP, punycode, mahalliy katalog. Jonli global reputatsiya ulanmagan |
| Karta | Qisman | Luhn, to‘lov tizimi, xeshlangan demo/hamjamiyat qidiruvi. Bank kartasi egasi, bloklanishi va haqiqiy firibgarlik tarixi mavjud emas |
| Telefon / Telegram | Qisman | Format va ayrim nom/raqam alomatlari, demo/hamjamiyat reputatsiyasi. Shaxs va akkaunt egaligi tasdiqlanmaydi |
| Xabar / OCR | Ishlaydi (lokal) | O‘zbek lotin va kirill yozuvida matnni qurilmada o‘qish, dalil va tavsiya. Real namunalar bo‘yicha sifat o‘lchovi yetarli emas |
| Sotuvchi tekshiruvi | Qisman | Bir nechta signalni umumlashtiradi. Mustaqil tasdiqlangan sotuvchi bazasi mavjud emas |
| OSINT | Qisman | Rasm izi arxivi, domen solishtirish, qo‘lda tashqi qidiruvni boshlash |
| Xarid sessiyalari / Intelligence | Ishlaydi (lokal) | Bir bitimdagi karta yoki domen almashishi kabi nomuvofiqliklar, tekshiruv tarixi |
| Shaxsiy kabinet / maxfiylik | Ishlaydi (lokal) | Ro‘yxatdan o‘tish, tarix, sozlamalar, eksport va hisobni o‘chirish. Production ma’lumotlar himoyasi auditi kerak |
| Hamjamiyat / admin panel | Ishlaydi (lokal) | Shikoyat, moderatsiya, ogohlantirish, rollar, audit va qoidalar sozlamalari |
| Chrome kengaytmasi | Qisman | MV3 kod, popup va yon panel mavjud. Haqiqiy Chrome’dagi qo‘lda skan sinovi yakunlanmagan |
| Android | Prototip | Arxivda native overlay kodi va 8,45 MB APK mavjud. APK’ning yangi platformaga mosligi, jismoniy qurilmadagi ishlashi qayta tekshirilishi kerak |
| Tashqi reputatsiya / AI | Rejalashtirilgan | Admin panelda sozlama mavjud. Google Web Risk va AI orqali jonli so‘rov yuboradigan ishchi integratsiya tekshiruv oqimiga qo‘shilmagan |
| Telegram bitimi va to‘lov | Simulyatsiya | Egalik, band, qaytarish, chiqim, nizo va takroriy operatsiya holatlari lokal simulyatorlarda |
| Hosting | Tayyorlov | Dockerfile va deploy qo‘llanmasi mavjud. Ommaviy GitHub repozitoriyasida Pages, GitHub deployments va Actions workflow topilmadi |

Manbalar — [README](https://github.com/EGO-101/check-out/blob/98114c7/README.md), [platforma arxitekturasi](https://github.com/EGO-101/check-out/blob/98114c7/docs/PLATFORM.md), [deploy](https://github.com/EGO-101/check-out/blob/98114c7/docs/DEPLOY.md).

## 3. Texnik arxitektura va tekshiruv natijalari

| Qatlam | Texnologiya va joylashuv |
|---|---|
| Frontend | HTML/CSS/JavaScript, PWA, `apps/web/` |
| Backend | Node.js (`node:http`), `apps/api/` |
| Ma’lumotlar bazasi | SQLite, migratsiyalar va lokal fayllar |
| Analitika | `packages/risk/`, `packages/analysis/`, `packages/sources/` |
| OCR | Tesseract.js WASM, `packages/ocr/` |
| Kengaytma va Android | Chromium MV3, Java native prototip |
| Test | Node.js test runner, Playwright, TypeScript `checkJs` |

Repozitoriyaning 18-dekabrdagi holati asosida `npm ci`, build, lint, typecheck va avtomatik unit-testlar lokal nusxada qayta bajarildi.

| Tekshiruv | Natija |
|---|---|
| Bog‘liqliklarni o‘rnatish | `npm ci` muvaffaqiyatli |
| Build | 120 fayl, 32 MiB, muvaffaqiyatli |
| Lint | 99 fayl, 0 muammo |
| Typecheck | Muvaffaqiyatli |
| Unit-test | 101/101 o‘tdi (builddan keyin) |
| Brauzer E2E | 36/36 o‘tdi (Google Chrome, 1,4 daqiqa) |
| Risk baholash | Ishchi namunalar 36/36, kanal holatlari 24/24 |
| Risk baholash, nazorat | 24 sintetik misol. Har yozuvda 6 xavfli xabardan 4 tasi aniqlandi, 2 tasi o‘tkazildi. 6 xavfsiz xabarga xato ogohlantirish berilmadi |

Nazorat to‘plami kichik va mustaqil emas. Xatarli xabarlarning ushbu namunadagi aniqlanishi 66,7%. Umumiy bozor aniqligi va haqiqiy ma’lumotlardagi ishonchlilik bo‘yicha foiz hozircha o‘lchanmagan. `npm run evaluate` faqat GitHub repo klonidan ishga tushirilganda tashqi `HUJJATLAR/.../SINOV-60.json` faylini topmaydi. To‘liq ZIP’dagi fayl olinib, baholash qayta bajarildi.

Manbalar — [avvalgi avtomatik dalillar](https://github.com/EGO-101/check-out/blob/98114c7/docs/evidence/PLATFORM/RESULTS.md), [baholash](https://github.com/EGO-101/check-out/blob/98114c7/docs/evidence/M13/evaluation.json).

## 4. Eng muhim rivojlantirish vazifalari

| Daraja | Muammo yoki ehtiyoj | Bajariladigan ish va qabul mezoni |
|---|---|---|
| P0 | Shikoyat API’sida karta `targetDisplay` maydoni to‘liq raqamni qabul qiladi | Serverdan niqoblangan qiymatni qayta hosil qilish. 13–19 xonali sun’iy kartani bevosita so‘rovda yuborib, baza, javob, eksport va admin panelda to‘liq raqam yo‘qligini tekshirish. Bu holat lokal xotira bazasida sun’iy qiymat bilan qayta hosil qilindi (`apps/api/services/community.js`) |
| P0 | Karta SHA-256 xeshi deterministik va prefiksi ochiq | Tashqi ekspert bilan ma’lumotlarni minimallashtirish va tokenizatsiya arxitekturasi. Demo/real reputatsiya ma’lumotlarini ajratish, xom qiymatlar serverga kelishini taqiqlash va barcha kirish nuqtalarida nazorat |
| P0 | Ishlab turgan ommaviy web xizmat yo‘q | Docker build, toza muhitda start/health smoke testi, HTTPS staging, CI, doimiy saqlash, zaxira va qayta tiklash sinovi |
| P0 | Admin tayinlash login bo‘yicha environment qiymati bilan bajariladi | Ishonchli bir martalik CLI bootstrap, admin uchun MFA rejasini tayyorlash, qayta ishga tushganda oddiy hisobga tasodifan admin roli berilmasin |
| P0 | Sintetik demo reputatsiya bazasi serverda standart yoqilgan | Real foydalanish muhitida demo yozuvlari alohida namespace yoki rejimda; ekranda manba va demo statusi ko‘rinishi, test yozuvlari real reputatsiyaga ta’sir qilmasligi |
| P0 | Baholash va hujjatlar repo tashqarisidagi faylga qaram | Maxfiyligi tekshirilgan sintetik datasetni repo ichida versiyalash. Toza clone’dan `npm ci`, build, test va evaluate to‘liq ishlashi |
| P1 | Xavfli matnning ayrimlari o‘tkazib yuboriladi | Mustaqil, belgilangan test to‘plami; soxta avans, OTP, phishing, ovozli/rasmli taklif, soxta yetkazib berish va o‘zbek kirill/lotin aralash ssenariylari |
| P1 | Shikoyat bazasining real ishonchliligi va suiiste’mol nazorati yo‘q | Dublikatlar, spam, bir manbadan sonli manipulyatsiya, dalil sifati va apellyatsiya jarayonini qo‘shish. Shikoyatlar doim tasdiqlanmagan signal bo‘lib ko‘rinsin |
| P1 | Reputatsiya manbalari juda cheklangan | Bitta ruxsatli jonli phishing/domen manbasini real adapterga ulash. Timeout, cache, kvota, manba sanasi, nosoz xizmatda UNKNOWN natijasi va qayta urinish |
| P1 | Jismoniy telefon va foydalanish qulayligi sinalmagan | Android va iPhone’da PWA, Android screen capture, Chrome extension, kontrast, NVDA/VoiceOver va klaviatura orqali boshqarishni tekshirish |
| P2 | Telegram egaligi va band xizmatlari simulyatsiyada | Alohida integratsiya yo‘nalishi. Ruxsatli API va to‘lov hamkor sandbox’i, shartnoma, huquqiy va xavfsizlik ekspertizasi, nizo reglamenti, ikki marta pul yechilmasligi testi |

## 5. 12 haftalik rivojlanish rejasi

Muddatlar uch kishilik ishlaydigan jamoa tasavvuri asosida taklif qilinmoqda. Hamkor yoki tashqi auditga bog‘liq ishlar keyinroq davom etishi mumkin.

| Bosqich | Muddat | Asosiy ish | Yakuniy natija |
|---|---|---|---|
| V1.1 — poydevor | 1–2-haftalar | P0 muammolar, GitHub CI, release tartibi, Docker smoke, HTTPS staging, datasetni repo ichiga joylash, admin bootstrap, demo/real muhitlarni ajratish | Toza clone’dan ishlaydigan build va test, haqiqiy foydalanuvchi ma’lumotlarisiz internet demosiga havola |
| V1.2 — Risk Engine sifati | 3–4-haftalar | 300–500 mustaqil va muvozanatli namuna to‘plami, uch til/yozuv, yangi qoidalar, OCR xatolari, phishing domenlarini tekshirish | Test hisobotida precision/recall, false-positive/false-negative, UNKNOWN ulushi va har til bo‘yicha alohida natija |
| V1.3 — real reputatsiya | 5–6-haftalar | Bitta ruxsatli domen reputatsiyasi integratsiyasi, manba va vaqt ko‘rsatilishi, shikoyat moderatsiyasi, dublikat va spam himoyasi | Haqiqiy manbadan dalillangan, izohlanadigan xavf signali va moderator queue |
| V1.4 — mobil tarqatish | 7–8-haftalar | PWA install/offline, real qurilma, extension qo‘lda sinovi, lokallashtirish, maxfiylik UX, accessibility | Mobil test protokoli va versiyaga mos tarqatish paketi |
| V1.5 — yopiq beta | 9–10-haftalar | Rozilik asosida 10 kishilik sintetik topshiriqdan boshlash, keyin 30–50 ishtirokchi; support, moderatsiya va monitoring | Foydalanuvchi xatti-harakatlari hisoboti, xatolar ro‘yxati, ma’lumot saqlash va xavfsizlik auditi holati |
| V2.0 — ommaviy tekshiruvchi | 11–12-haftalar | Pilotdagi muhim xatolarni bartaraf etish, yuklama, zaxiradan tiklash, release/rollback, xavfsizlik tekshiruvi | Faqat qabul mezonlari bajarilganda ommaviy tekshiruvchi beta |

### Alohida V2.1+ yo‘nalish — himoyalangan bitimlar

Xavf tekshiruvchi barqarorlashgach, real Telegram egaligi va to‘lovlarni band qilishni nazarda tutuvchi alohida loyiha yo‘nalishi boshlanadi. Kanal egaligining o‘tishi, admin va creator rollari, sotuvchining avvalgi huquqlari, qaytarish va nizo bo‘yicha ruxsatli sandbox sinovi zarur. Hamkor shartnomasi, amaldagi qoidalar bo‘yicha yurist xulosasi, xavfsizlik auditi va real operator tayyorligi olinmaguncha haqiqiy pul ishlatilmaydi. [Joriy pilot cheklovlari](https://github.com/EGO-101/check-out/blob/98114c7/docs/pilot.md)

## 6. Maqsadli ko‘rsatkichlar (kelajak uchun)

Quyidagi raqamlar kelgusi pilot va release uchun o‘lchanadigan takliflardir.

| Ko‘rsatkich | Boshlang‘ich maqsad |
|---|---|
| Mustaqil risk dataset | Dastlab 300–500 ta etiketlangan misol. Har sinf, til va yozuv alohida qamraladi |
| Xavfli holat recall | ≥90% mustaqil nazorat to‘plamida. Yuqori xavfga alohida e’tibor |
| Xato ogohlantirish ulushi | ≤10% mustaqil xavfsiz misollarda |
| UNKNOWN natija | Har tekshiruv turi bo‘yicha ulushi va sabablari kuzatiladi |
| Tezlik | Matn va havola tahlili p95 ≤2 s, OCR p95 ≤10 s, oldindan belgilangan qurilma va tarmoqda |
| Dastlabki UX | 10 ishtirokchidan kamida 8 nafari 20 soniyada xavfga mos amalni yordamsiz tanlaydi |
| Xavfsizlik | Ochiq chiqarishda yopilmagan kritik yoki yuqori darajali audit topilmasi yo‘q, sintetik karta raqami bazada/jurnalda/eksportda to‘liq saqlanmaydi |
| Beta xizmat | 99,5% oylik mavjudlik maqsadi, ishga tushgandan so‘ng monitoring bilan o‘lchanadi |
| Moderatsiya | 24 soat ichida shikoyatlarning dastlabki ko‘rib chiqilishi, pilotdagi mavjud jamoa quvvatiga qarab |

## 7. Jamoa va biznes rivojlanishi

| Rol | Asosiy mas’uliyat |
|---|---|
| Backend / xavfsizlik | API, Risk Engine, baza, CI/CD, maxfiylik, integratsiyalar |
| Frontend / mobil | PWA, OCR, mobil UX, i18n, extension va Android tarqatishi |
| Product / OSINT / QA | Dataset, manbalarni baholash, foydalanuvchi sinovi, moderator jarayonlari, pilot va hamkorlar |

Boshlang‘ich model — keng ommaga bepul asosiy xavf tekshiruvi. Keyingi bosqichda alohida B2B panel, tranzaksiyadan oldingi reputatsiya API va tashkilotlar uchun ogohlantirish xizmatlariga talabni sinab ko‘rish. Xarajatlar va daromad real xizmat tariflari, hosting yuklamasi va pilot konversiyasi o‘lchangach hisoblanadi. Hozircha pullik bitim komissiyasi bo‘yicha qaror qabul qilish uchun hamkor narxi va huquqiy model yetarli emas.

## 8. Birinchi sprint uchun aniq topshiriqlar

1. GitHub’da branch protection, CI va lint/typecheck/test/build workflow qo‘shish.
2. Karta shikoyati maydonini serverda niqoblash, salbiy API testlarini qo‘shish.
3. Demo/real konfiguratsiyani ajratish, ishonchli admin bootstrap belgilash.
4. Datasetni versiyalash va baholashni toza clone’da ishlatish.
5. Docker image va uning bog‘liqliklarini toza muhitda qurish, healthcheck va restart sinovi.
6. HTTPS staging manzilini yaratish va faqat demo ma’lumotlari bilan smoke-test bajarish.
7. Saqlash muddati, eksport/o‘chirish, shikoyatga ishlov berish va maxfiylik hujjatlarini yangi platformaga moslashtirish.
8. Mustaqil test to‘plamini tayyorlash, natijalarni til va tur bo‘yicha alohida chiqarish.

**Rivojlanish qarori** — avval tekshiruvchi, ishonchli dalillar va xavfsiz ommaviy demo. Himoyalangan to‘lovlar va Telegram bitimi keyingi, alohida tekshiruvlardan o‘tadigan bosqich.

