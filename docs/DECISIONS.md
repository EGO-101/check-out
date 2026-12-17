# Qarorlar va farazlar

## D1. Stack: tavsiya etilgan TS/React/Fastify/Vitest o‘rniga nol-bog‘liqlikli Node

| Tavsiya | Qabul qilingan | Sabab |
|---|---|---|
| TypeScript | Vanilla ES modullar + `// @ts-check` JSDoc, `tsc --noEmit` | Build zanjirisiz ishlaydi; tur tekshiruvi baribir `npm run typecheck` da bor |
| React | DOM yordamchi `h()` (`packages/ui/dom.js`) | Web va Chrome yon paneli bir xil komponentni build’siz ishlatadi; MV3 CSP da masofaviy/inline kod yo‘q |
| Fastify | `node:http` | Ish vaqtida bog‘liqlik yo‘q → ZIP `npm install` siz, internetsiz ishlaydi |
| SQLite kutubxonasi | `node:sqlite` (Node ≥ 22.13) | Tashqi native modul yo‘q; tranzaksiya va unique indekslar bor |
| Vitest | `node:test` + junit | Bog‘liqliksiz; natija `docs/evidence/unit-junit.xml` |
| E2E | `@playwright/test`, kanal `chrome` (o‘rnatilgan Google Chrome) | Haqiqiy Chrome dvigatelida sinov |

Narxi: tur xavfsizligi TS darajasida qat’iy emas (`strict: false`); web kirish fayllaridagi `/packages/...` importlari faqat `dist/` da mavjud, shuning uchun ular `@ts-ignore` bilan belgilangan (modullarning o‘zi `packages/` dan tekshiriladi).

## D2. Hamma narsa lokal va sintetik
- Server faqat `127.0.0.1` da tinglaydi; boshqa host bilan ishga tushmaydi.
- To‘lov hamkori — alohida SQLite fayldagi simulyator (`sim-partner.db`), HMAC imzoli hodisalar. `CHECKOUT_PAYMENT_PROVIDER` ≠ `simulator` bo‘lsa server to‘xtaydi.
- Telegram — sessiyaga bog‘langan sun’iy kanal holati (`sim_telegram` jadvali). Bot, Bot API, token yo‘q.
- Har sessiyaning sun’iy ID lari tasodifiy (sotuvchi 7…, xaridor 5…, kanal −100…). Panel katalogidagi `-1007001` — boshqa narsa: lokal namunaviy katalog yozuvi.

## D3. Tahlil — qoidaga asoslangan, AI emas
Ikki mustaqil belgi: `urgentAdvance` (shoshiltirib avans) va `paymentBeforeControl` (pul egalik/boshqaruvdan oldin). Qoidalar ishchi 36 qator va 24 sintetik kanal holatida sozlangan. Nazorat 24 qatori qoidalar muzlatilgandan keyin bir marta ochildi (`docs/evidence/M13/freeze.json`). Nazoratdagi xatolar ko‘rsatilgan, ularga qarab qoida o‘zgartirilmadi.

## D4. Bitim qarorlari faqat serverda
Mijoz `sellerId`, `buyerId`, rol yoki holatni hokimiyat sifatida yubormaydi. Har o‘tish + versiya + audit + operatsiya + outbox bitta `BEGIN IMMEDIATE` tranzaksiyada. Bir kanalga bitta faol bitim, bir bitimga bitta yakuniy moliyaviy yo‘nalish — DB unique indekslari bilan.

## D5. “Chiqim/qaytarish” = simulyator yozuvi
UI da “Sinov chiqimi bajarildi” — simulyator hamkor fayliga bitta yozuv tushganini bildiradi. Real pul harakati yo‘q va bo‘lishi mumkin emas.

## D6. Konsept rasmidagi “Ishonchli sotuvchi” belgisi ishlatilmadi
Foydalanuvchi bergan konsept rasmida yashil “Ishonchli sotuvchi” qalqoni bor. Spetsifikatsiya (DESIGN.md, 01-CLAUDE-CODE.md) “Xavfsiz”/ishonchli muhrini taqiqlaydi: lokal namuna egalikni tasdiqlamaydi. Shuning uchun natija “Sotuvchining egaligi tekshirilmagan” deb yoziladi; lint bu iboralarni bloklaydi. Kun/Tun rejimi va qorong‘i uslub konseptdan olindi. iPhone ko‘rinishidagi mobil overlay — kelajakdagi pilot, MVP da yo‘q.

## D7. Farazlar
- Namoyish vaqti zonasi: Asia/Tashkent (UTC+5); simulyator soati sessiyaga xos va faqat tugma bilan suriladi.
- Valyuta faqat UZS, butun so‘m; ichkarida tiyin (×100) butun son.
- Transfer muddati +10 daqiqa, nizo oynasi +15, band +30 (+5 zaxira) — demo uchun qisqartirilgan.
- Hamkor tarifi noma’lum → “kotirovka kutilmoqda”, hech qachon 0 emas.
