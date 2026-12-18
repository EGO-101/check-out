# CHECK-OUT platformasi — test natijalari (2026-12-18)

| Buyruq | Natija |
|---|---|
| `npm run lint` | 99 fayl, 0 muammo (inline skript/stil yo‘q, masofaviy kod yo‘q, sir yo‘q, manifest ruxsatlari) |
| `npm run typecheck` | OK (`tsc`, checkJs) |
| `npm test` | **101/101** (shulardan yangi: Risk Engine 13, platforma API 8, karta 5) |
| `npm run test:e2e` | **36/36**, Google Chrome: platforma 17 + klassik 19 |

## Platforma E2E qamrovi

| ID | Nima tekshirildi |
|---|---|
| PLAT-E01 | Bosh sahifa: savol, skaner linzasi, 5 ta tezkor tekshiruv, suzuvchi navigatsiya, ogohlantirishlar, konsol xatosiz |
| PLAT-E02 | Aqlli kiritish → Xabar → Yuqori xavf, signallar tushuntirilgan, demo belgisi, karta maskalangan; tarixda to‘liq raqam va matn yo‘q |
| PLAT-E03 | Havola (rasmiy → Past xavf + “kafolat emas”), karta (yozuvsiz → Ma’lumot yetarli emas; demo → Yuqori xavf), telefon (chet el → Ehtiyot) |
| PLAT-E04 | Server javob bermasa: qurilmadagi qoidalar ishlaydi va bu ochiq yoziladi |
| PLAT-E05 | 6 ta vizual rejim (3 mavzu × Kunduzgi/Tungi) va 3 til (uz/ru/en), `lang` atributi |
| PLAT-E06 | 320, 375, 390, 430, 768, 1024, 1440, 1920 px: bosh sahifa, natija, tarix, profil, ogohlantirishlar, sessiyalar, maxfiylik — gorizontal toshish yo‘q |
| PLAT-E07 | Ro‘yxatdan o‘tish → hisobga saqlash → xarid sessiyasi → Intelligence (“Kartalar mos emas”) → qaror → shikoyat → oddiy foydalanuvchiga admin panel yopiq |
| PLAT-E08 | Edge Assist: ikki tugma, Quick Scan oynasi, Escape bilan yopiladi |
| PLAT-E09 | Demo rejim, 3-vaziyat: haqiqiy dvigatel, sessiya xulosasi |
| PLAT-E10 | Maxfiylik markazi: Privacy Mode, tarix o‘chiq bo‘lsa saqlanmaydi, qurilmadagi ma’lumotlarni o‘chirish |

Har bir e2e testda 127.0.0.1 dan tashqariga ketgan har qanday so‘rov test xatosi deb hisoblanadi.

## API va Risk Engine (unit)

RBAC (user / moderator / admin), Origin tekshiruvi, karta raqami serverga kelmasligi (faqat xesh), qisqa natijalarni serverda maskalash, foydalanuvchilararo ma’lumot sizib chiqmasligi, shikoyat → moderatsiya → “tasdiqlanmagan hamjamiyat shikoyati” signali, bildirishnomalar, admin qoidalarning natijaga ta’siri, rasmiy integratsiyani yoqib bo‘lmasligi (409), audit log, eksport, hisobni o‘chirishda kaskad, matn ichidagi “buyruqlar” bajarilmasligi, uch tildagi kalitlar mosligi.

## Skrinshotlar

`theme-*.png` (6 rejim), `home-375.png`, `home-1440.png`, `result-high.png`, `session-intel.png` — shu papkada.

## Tekshirilmagan / cheklovlar

- Ekran o‘qigich (NVDA/VoiceOver) bilan qo‘lda sinov o‘tkazilmagan; ARIA rollari, fokus tartibi va klaviatura bilan boshqaruv avtomatik testlarda bor.
- Haqiqiy iPhone/Android qurilmada sinalmagan (Chrome’ning mobil emulyatsiyasida sinalgan).
- Brauzer kengaytmasi (Edge Assist) haqiqiy Chrome’da qo‘lda sinalmagan: brendli Chrome buyruq qatoridan kengaytma yuklashni bloklaydi.
- Docker image bu kompyuterda qurilmagan (Docker o‘rnatilmagan); `Dockerfile` yozilgan, lekin sinalmagan.
- Kontrast avtomatik o‘lchanmagan; matn/fon ranglari har bir rejimda farq qilishi tekshirilgan va skrinshotlarda ko‘zdan kechirilgan.
