# Demo rejim va demo ma’lumotlar

Hamma demo yozuvlar **sun’iy**. Ular hech kimga tegishli emas va ekranda doim “DEMO” / “Demo baza (sun’iy)” deb belgilanadi.

## Uchta vaziyat (`#/demo`)

Har birida haqiqiy Risk Engine ishlaydi; natija oldindan yozilmagan. Har bir vaziyat alohida “DEMO · …” xarid sessiyasini yaratadi va oxirida CHECK-OUT Intelligence xulosasini ochadi.

| # | Vaziyat | Qadamlar | Kutiladigan natija |
|---|---|---|---|
| 1 | Xavf alomati topilmagan xarid | `uzum.uz` havolasi, “ko‘rib keyin to‘laysiz” xabari | Past xavf |
| 2 | Shubhali sotuvchi xabari | 70% chegirma + kartaga to‘lov; demo bazada yo‘q karta; sintetik skrinshot (haqiqiy OCR) | Ehtiyot bo‘ling / Ma’lumot yetarli emas |
| 3 | Yuqori xavfli xarid | Payme nomidan bonus + SMS kod; `paymee.uz`; demo karta; `@payme_support_uz` | Yuqori xavf |

## Demo kartalar (Luhn’dan o‘tadi, egasi yo‘q)

| Raqam | Demo bazada |
|---|---|
| 8600 9999 0000 1116 | bor — “shikoyat qilingan karta” |
| 9860 9999 0000 2224 | bor — “shikoyat qilingan karta” |
| 8600 9999 0000 3336 | yo‘q → natija “Ma’lumot yetarli emas” |

## Boshqa demo yozuvlar

Domenlar: `paymee.uz`, `click-bonus.xyz`, `olx-dostavka.top` · Telefonlar: `+998 99 000 00 01`, `+7 900 000 00 01` · Telegram: `@payme_support_uz`, `@olx_dostavka_bot`.

Admin panel → “Demo ma’lumotlar” bo‘limida qo‘shish/o‘chirish mumkin. Integratsiyalar bo‘limida demo manbani butunlay o‘chirish mumkin.

## Taqdimot uchun tez yo‘l

1. `CHECK-OUT-OCHISH.cmd` → brauzer ochiladi.
2. Bosh sahifa → **Demo rejim** → 3-vaziyat → “Boshlash”.
3. Oxirida **CHECK-OUT Intelligence** → sessiya xulosasi va timeline.
4. Mavzu tugmasi (palitra belgisi): Ruby / Golden / Cyber, Kunduzgi / Tungi.
