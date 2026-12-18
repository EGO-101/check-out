# CHECK-OUT — Digital Shopping Protection Platform

**O‘yla. Tekshir. To‘la. · Think. Check. Pay.** — PARADOX CORE · Three Minds. One Core.

To‘lovdan oldin firibgarlik alomatlarini aniqlashga yordam beradigan platforma: havola, karta, telefon, Telegram nomi, xabar, skrinshot va sotuvchi tekshiruvi; xarid sessiyalari va CHECK-OUT Intelligence; shaxsiy panel, tarix, shikoyatlar, Maxfiylik markazi va admin panel. Uchta mavzu (Ruby Red, Golden Wave, Cyber Blue) × Kunduzgi/Tungi, uch til (o‘zbek, rus, ingliz), PWA va brauzer kengaytmasi.

## Tez boshlash

Windows: ota papkadagi **`CHECK-OUT-OCHISH.cmd`** ni ikki marta bosing. Yoki:

```powershell
npm ci
npm run dev
```

`http://127.0.0.1:5178/` — platforma · `/admin.html` — admin panel · `/classic.html` — avvalgi tekshiruvchi va “Sinov bitimi” simulyatori.

| Hujjat | Mazmuni |
|---|---|
| [docs/PLATFORM.md](docs/PLATFORM.md) | Arxitektura, Risk Engine, ma’lumotlar bazasi, API, xavfsizlik, **nima haqiqiy / lokal / simulyatsiya** |
| [docs/DEMO.md](docs/DEMO.md) | Demo rejim, sun’iy kartalar va yozuvlar |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Lokal, Docker, production, admin tayinlash, testlar |
| [docs/evidence/PLATFORM/RESULTS.md](docs/evidence/PLATFORM/RESULTS.md) | Test natijalari |

> Real bank, Markaziy bank yoki IIV bazasiga ulanish **yo‘q**. Karta bo‘yicha yozuv topilmasa natija “Ma’lumot yetarli emas”. Demo ma’lumotlar ekranda doim belgilanadi.

---

# Klassik qism: pul yuborishdan oldin tekshiring (lokal demo)

## CHECK-OUT v1 · mobil web tekshiruv

Matn va skrinshot tahlilining alohida paketi: `release/CHECK-OUT-v1.zip`. Telefon bilan bir Wi-Fi tarmog‘ida ochish uchun ZIP ichidagi `TELEFONDA-OCHISH.cmd` ni ishga tushiring. Statik hosting uchun paketdagi `site/` papkasidan foydalaning.

Manbadan: `npm run build:checker`, `npm run preview:checker -- --lan`. Mobil brauzer sinovi: `npm run test:checker` (Chrome), `npm run test:checker -- --webkit` (Playwright WebKit o‘rnatilganda). ZIP’ni qayta yig‘ish: `pwsh -File tools/package-checker.ps1`.

## E’lonni OSINT orqali tekshirish

Mobil tekshiruvchi, lokal web-demo yoki Chrome panelida **E’lonni OSINT orqali tekshirish** tugmasini bosing. Matnda bitta web-manzil aniqlansa, u to‘lov manzili maydoniga olinadi. Xizmatning rasmiy domenini kiriting. CHECK-OUT ro‘yxatdan o‘tkaziladigan domenlarni mahalliy Public Suffix List bilan ajratib, ikkalasini ko‘rsatadi.

Avvalgi ochiq e’lon rasmini uning manba havolasi bilan **Rasmni arxivga qo‘shish** orqali kiriting. Yangi mahsulot rasmini **Arxivdan qidirish** orqali tekshiring. O‘xshash iz topilsa, oldingi manba havolasini ochib, ikki rasmni solishtiring. Arxivda shu brauzer uchun 100 tagacha rasm izi, manba havolasi va qo‘shilgan vaqt saqlanadi. Arxivni OSINT oynasidan tozalash mumkin.

ICANN, Google Lens va TinEye alohida brauzer sahifasida qo‘lda ishlatiladi. Kali’da ochiq savdo nomini `sherlock SAVDO_NOMI --print-found` bilan qidirish yoki `exiftool -json rasm.jpg` bilan fayl metama’lumotlarini o‘qish mumkin. Topilgan profilni e’longa bog‘lash uchun qo‘shimcha ochiq dalil kerak.

Quyida lokal hakaton demosining hujjatlari keltirilgan.

> **Demo · haqiqiy pul ishlatilmaydi.** Karta, bank, haqiqiy Telegram, real hamkor yo‘q. Barcha bitimlar — sun’iy ID lar va simulyator yozuvlari. Real pilot: **NO-GO** (`docs/pilot.md`).

Kanal savdosi chatidagi xabarni tanlaysiz → CHECK-OUT xavfli iborani (“Oldin pul, keyin admin”) asl matndan ko‘rsatadi, nima yetishmayotganini aytadi va xavfsizroq javob matnini beradi. Alohida “Sinov bitimi” oqimi admin ≠ ega ekanini, nizo oynasini va bitta yakuniy yo‘nalishni simulyatorda namoyish qiladi.

## Birinchi sahifa: asosiy sinovlar

| T | Nima | Holat | Dalil |
|---|---|---|---|
| T01 | “Oldin pul, keyin admin” → pul-oldin belgisi, asl iqtibos, havola so‘rovi | **PASS** (3/3 + 24/24 kanal holati) | unit + e2e Chrome |
| T04 | Inkor, savol, chegirma → to‘lov talabi emas | **PASS** (3/3) | unit + e2e |
| T08 | Haqiqiy Chrome: ikonka → faol tab skan | **BLOCKED** | Brended Chrome 159 `--load-extension` ni o‘chirgan; qo‘lda sinov o‘tkazilmagan. Qo‘riqchi mantiq T09 da sinalgan |
| T10 | Rasm → lokal OCR → asl + tahrir, sonni tasdiqlatish | **PASS** (2/2) | e2e: sintetik rasm aynan o‘qildi (`docs/evidence/M03/ocr-e2e.json`) |
| T20 | Xaridor faqat admin → kutish, chiqim 0 | **PASS** (2/2) | unit + e2e |
| T21 | Xaridor creator + nizo oynasi yopildi → aynan 1 chiqim | **PASS** (3/3) | unit + e2e |
| T26 | Transfer bo‘lmadi, uzluksiz tarix → aynan 1 qaytarish | **PASS** (3/3) | unit + e2e |
| T28 | Chiqim javobi yo‘qoldi → reconciling → ayni kalit | **PASS** (1/1) | unit |
| T31 | Nizo yuborishdan oldin → chiqim 0, qaytarish 0 (ikki tartib) | **PASS** (3/3) | unit + API + e2e |
| T42 | ZIP → bo‘sh joyli yo‘l → internetsiz ishga tushirish | **PARTIAL** | Avtomatik smoke 14/14; odam bilan qo‘llanma yurishi va jamoa maydonlari to‘ldirilmagan |

To‘liq jadval: [docs/TRACE.md](docs/TRACE.md) · holat: [docs/STATUS.md](docs/STATUS.md) · ilovadagi “Sinov dalillari” sahifasi.

## Ishga tushirish (Windows, PowerShell)

Talab: **Node.js 22.13+** (`node:sqlite` uchun). Internet, akkaunt, kalit kerak emas.

ZIP dan (tavsiya): `release/CHECK-OUT-DEMO.zip` ni istalgan papkaga oching (bo‘sh joyli yo‘l ham bo‘ladi) va `ISHGA-TUSHIRISH.cmd` ni ikki marta bosing. Yoki:

```powershell
node apps\api\server.js --open
```

Manba koddan:

```powershell
npm install
```

```powershell
npm run dev
```

Brauzerda: `http://127.0.0.1:5178/` (port band bo‘lsa server keyingisini oladi va konsolga yozadi).

### Chrome kengaytmasi

1. ZIP ichidagi `extension/` papkasini oching. Manba koddan yig‘ilgan bo‘lsa, `dist/extension` ni ishlating.
2. Chrome’da `chrome://extensions` → **Developer mode** → **Load unpacked** orqali shu papkani tanlang.
3. Tekshirmoqchi bo‘lgan odatiy web-sahifani oching va Chrome asboblar qatoridagi CHECK-OUT ikonkasini bosing. Menyu ochiladi: **Sahifani skanerlash**, **Ilovani ochish** va **Chetda tugma ko‘rsatish**.
4. Skan tasvir olishni panelda tasdiqlagandan keyin boshlanadi. Chetdagi tugma ham xuddi shu ikki amalni ochadi.

Matn va rasm tahlili uchun lokal server kerak emas. Boshqa sahifada chet tugmasini ko‘rsatish uchun shu sahifada ikonka menyusidan **Chetda tugma ko‘rsatish** ni tanlang.

### Android APK

APK’ni o‘rnating va CHECK-OUT ichida **Yon tugmani yoqish** tugmasini bosing. Android sozlamasida CHECK-OUT uchun boshqa ilovalar ustida ko‘rsatishga ruxsat bering. Ilovaga qaytgach tugmani yana bosing, so‘ng Telegram’ni oching.

O‘ng chetdagi tugma ikki amalni ochadi. Skan uchun birinchi ikonkani bosing va Android’ning ekran ulashish oynasida tasdiqlang. Agar tizim bitta ilovani tanlash imkonini bersa, Telegram’ni tanlang. Panelda tasvirning kerakli qismini belgilab, **Matnni o‘qish (OCR)** tugmasini bosing. O‘qilgan matnni tekshirib **Tasdiqlash va tahlil qilish** tugmasini bosing. Ikkinchi ikonka matn yoki havola kiritish oynasini ochadi.

Ekran tasviri vaqtincha xotirada saqlanadi. Ilova birinchi foydalaniladigan kadrdan keyin ekran ulashishni to‘xtatadi. Tizim himoyalagan ekranlarda qo‘lda kiritish panelidan foydalaning. Yon tugmani CHECK-OUT ichidagi tugma yoki doimiy bildirishnomadan o‘chirishingiz mumkin.

APK’ni manba koddan yig‘ish uchun JDK, Android 34 platformasi va Android Build Tools 34 bilan `android/build.ps1` skriptini ishlating. APK sinov kaliti bilan imzolanadi.

### Qayta boshlash va tozalash
“Sinov bitimi” sahifasidagi **Qayta boshlash** — sessiya bitimlarini tozalaydi. Hammasini o‘chirish: serverni to‘xtatib `.data` papkasini o‘chiring.

## Demo yo‘llari (Sinov bitimi sahifasi)
1. **Chiqim:** Sotuvchi → Taklif → rozilik; Xaridor → rozilik → “xaridor administrator” (kutish, chiqim 0) → “egalik xaridorga” → soat +10, +5 → **Sinov chiqimi bajarildi** (band 1 · chiqim 1 · qaytarish 0).
2. **Qaytarish:** rozilikdan keyin transfer yo‘q → soatni muddatdan o‘tkazing → **refunded** (qaytarish 1).
3. **Nizo:** egalik o‘tgach “Nizo ochish” → soat suriladi → chiqim 0, qaytarish 0; qarorni faqat demo operatori sabab bilan beradi.

## Nima haqiqiy, nima simulyatsiya

| Qism | Holat |
|---|---|
| Xabar tahlili (lotin/kirill, iqtibos, javob matni) | Haqiqiy, qurilmada, qoidaga asoslangan (AI emas) |
| Havola/@nom tekshiruvi | Haqiqiy parser + **lokal namunaviy katalog**; jonli reputatsiya yo‘q, egalik tekshirilmaydi |
| OCR | Haqiqiy, lokal tesseract.js WASM (uzb + uzb_cyrl) |
| Bitim holat mashinasi, outbox, nizo, tiklanish | Haqiqiy kod, SQLite |
| Telegram kanal egaligi | **Simulyator** (tugmalar sun’iy kuzatuvni o‘zgartiradi) |
| Band / chiqim / qaytarish | **Simulyator** hamkor (alohida fayl, HMAC imzo) — pul yo‘q |
| Chrome ikonka-skan | Kod bor; haqiqiy Chrome’da tasdiqlanmagan (BLOCKED) |
| Telefon / Windows overlay (konsept rasmida) | Yo‘q — kelajak pilot |

## Cheklovlar (ochiq)
- Analizator kichik sintetik nazorat to‘plamida (har yozuvda 12 ta) 0 xato ogohlantirish, lekin 6 ta xavfli xabardan **2 tasini o‘tkazib yubordi** (lotin va kirillda). Keng aholi haqida xulosa qilinmaydi.
- Konsept rasmidagi yashil “Ishonchli sotuvchi” muhri ataylab ishlatilmadi: lokal namuna egalikni isbotlamaydi (`docs/DECISIONS.md` D6).
- Pilot (T39) va video (T40) — NOT RUN. Hamkor tarifi — “kotirovka kutilmoqda”.

## Buyruqlar
`npm run lint` · `npm run typecheck` · `npm test` · `npm run test:e2e` (o‘rnatilgan Google Chrome) · `npm run evaluate` · `npm run costs` · `npm run package` · `npm run trace`

Hujjatlar: [arxitektura](docs/architecture.md) · [qarorlar](docs/DECISIONS.md) · [maxfiylik](docs/privacy.md) · [API](docs/openapi.json) · [pilot](docs/pilot.md) · [xarajat](docs/costs.csv) · [pitch](docs/pitch.md) · [video](docs/video.md) · [QA](docs/qa.md) · [ariza](docs/application.md) · [litsenziyalar](THIRD_PARTY_NOTICES.md)
