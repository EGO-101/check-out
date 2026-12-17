# Pitch ssenariysi (5 daqiqa) — demo bilan

Har kadrda “Demo · haqiqiy pul ishlatilmaydi” belgisi ko‘rinib turadi. Muammo ko‘lami uchun tekshirilgan manba yo‘q — raqam keltirilmaydi.

| Vaqt | Slayd / gap | Ekranda nima ko‘rsatiladi | Dalil |
|---|---|---|---|
| 0:00–0:35 | “Admin bo‘lsangiz kanal sizniki bo‘ladimi?” | Bosh sahifadagi sun’iy yozishma | — |
| 0:35–1:15 | “Pul yuborishdan oldingi qaror” | Analoglardan farq: xabar ichidagi ibora + kanal roli birga | RESEARCH.md (audit) |
| 1:15–2:35 | “Bitta xabar, ikkita tekshiruv” | “Namuna chatini olish” → “Pulni hozircha yubormang”, iqtibos “Oldin pul, keyin admin” → havola → “Sotuvchining egaligi tekshirilmagan” → Sinov bitimi 1-yo‘l: admin ≠ ega → kutish, chiqim 0 → creator + nizo oynasi → 1 sinov chiqimi | T01, T20, T21 |
| 2:35–3:25 | “Qaysi ma’lumot qurilmada qoladi?” | Chat/rasm/havola brauzerda; sinov bitimi lokal serverda; hamkor — simulyator | T12, T20, T28; docs/privacy.md |
| 3:25–4:20 | “Pilot uchun nima kerak?” | docs/pilot.md: hamkor, yurist, real bot, audit; real pilot NO-GO | docs/costs.csv |
| 4:20–5:00 | “Natija va so‘rov” | “Sinov dalillari” sahifasi: unit/e2e sonlari, BLOCKED/NOT RUN ochiq | docs/TRACE.md, M13/evaluation.json |

Aniqlik haqida faqat shuni ayting: “Kichik sintetik nazorat to‘plamida (har yozuvda 12 ta) qoidalar 0 ta xato ogohlantirish berdi, lekin 6 ta xavfli xabardan 2 tasini o‘tkazib yubordi. Bu keng aholi uchun ko‘rsatkich emas.”

## Savol-javob
- **Bot o‘chsa?** — Tekshiruv to‘xtaydi, bitim `review` ga o‘tadi; eski dalil bilan yakunlanmaydi (T23).
- **Pul qayerda?** — Hech qayerda: faqat simulyator faylidagi sinov yozuvi.
- **Xato qilsa?** — Iqtibos asl matndan ko‘rsatiladi; foydalanuvchi tahrirlab qayta tekshiradi. Qoidalar AI emas.
- **Aniqlik qancha?** — Faqat yuqoridagi kichik o‘lchangan to‘plam.
- **Kim ruxsat bergan / hamkor kim?** — Hamkor yo‘q va tasdiqlanmagan; real pilot NO-GO.
