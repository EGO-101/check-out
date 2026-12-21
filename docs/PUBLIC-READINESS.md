# CHECK-OUT — fuqarolarga taqdim qilish bo‘yicha qayta audit

**Qaror: real jinoyatchini aniqlovchi va real to‘lovga xizmat qiluvchi ommaviy production platforma sifatida NO-GO.** Mahalliy kod xavf alomatlarini ko‘rsatadigan profilaktik yordamchi sifatida ishlaydi. Maqsadli sinovlarda topilgan aniqlash va maxfiylik xatolari tuzatildi.

## Amaldagi jonli sayt

2026-12-21 kuni faqat o‘qish orqali tekshirildi:

| Endpoint | Kuzatilgan holat |
| --- | --- |
| `https://check-out-jbv6.onrender.com/api/health` | OK, `demo: true`, `dataMode: demo`, release `b113c92851c5` |
| `/api/config` | `sources.demo: true`, `sources.community: true`, `privacy.cardLookup: true` (sintetik rejim) |
| `/api/ai/status` | `mode: demo`, `provider: mock`, `available: true` |

`render.yaml` konfiguratsiyasi bepul demo servisni, vaqtinchalik SQLite va to‘lov simulyatorini ko‘zda tutadi. Render MCP orqali aniq amaldagi plan tekshirilmadi, chunki workspace tanlanmagan; public endpointlar orqali demo va mock holati bevosita tasdiqlandi. Render rasmiy hujjatida bepul web xizmatining lokal fayllari qayta ishga tushish yoki deployda yo‘qolishi ko‘rsatilgan: https://render.com/docs/free. Bepul tarif va lokal SQLite bilan real foydalanuvchi yozuvlari doimiy saqlanishi kafolatlanmaydi.

## Hozirgi tekshiruv nimalarga asoslanadi

- Xabar va skrinshot: qurilmadagi OCR va qoidalar orqali shoshiltirish, maxfiy kod talabi, oldindan pul so‘rash, soxta brend/havola, Telegram va kredit komissiyasi belgilarini baholaydi.
- Havola: format, domen va lokal rasmiy domenlar ro‘yxati, brendga o‘xshash nomlar va mavjud hamjamiyat shikoyatlari. Saytni ochish, to‘liq tarkibini tekshirish yoki real domen egasini aniqlash amalga oshirilmaydi.
- Telefon, @nom va karta: format va mavjud tekshiruv manbalari. Production rejimda karta hash lookup yopiq. Karta va telefon egasining shaxsi tasdiqlanmaydi.
- Hamjamiyat: moderatsiyadan o‘tgan shikoyatlar, rasman tasdiqlangan jinoyat ma’lumotlari emas. `apps/api/services/reputation.js` da bank, IIV yoki boshqa rasmiy registr bilan ishchi aloqa yo‘q.
- Bitim: simulyator. `apps/api/server.js` va `services/pay/pay.js` real pul va production bitimlarini rad etadi.
- Markaziy bank rasmiy ogohlantirishlarida OTP, yolg‘on xabarlar va zararli ilovalar bilan bog‘liq firibgarlik misollari bor (https://cbu.uz/uz/press_center/news/2237479/). Cardblock va Markaziy bank yagona platformasi orqali rasmiy holatlar tahlil qilinadi (https://cbu.uz/uz/press_center/releases/4911201/). CHECK-OUT ushbu tizimlarga ulanmagan.

## Aniqlangan xatolar va tuzatishlar

| Holat | Oldingi natija | Tuzatilgan natija |
| --- | --- | --- |
| Noma’lum HTTPS domen, reputatsiyada yozuv yo‘q | Past xavf | Ma’lumot yetarli emas |
| Telegramning umumiy domenidagi noma’lum akkaunt | Past xavf | Ma’lumot yetarli emas |
| «SMS kodni hech kimga bermang», rus va ingliz ogohlantirishlari | Yuqori xavf | Maxfiy kod so‘rovi yo‘q |
| «Telefoningizga kelgan 6 xonali raqamni menga yuboring» (lotin/kirill), «Назовите шесть цифр из сообщения» | Past xavf | Yuqori xavf |
| QR kodi, CVVni oshkor qilmaslik ko‘rsatmasi va aralash ogohlantirish | Yolg‘on signal bo‘lishi mumkin edi | Mazmun bo‘yicha ajratiladi |
| Karta orqasidagi uch raqam, so‘zlashuv uslubidagi OTP so‘rovi, «Мне нужен код из СМС» | Past xavf | Yuqori xavf |
| Xabarda brendga o‘xshash Telegram akkaunti | Past xavf | Rasmiy xizmatga o‘xshatilgan nom belgisi |
| Yuqori xavfli phishing havolasi xabar ichida | Medium darajagacha tushirilishi mumkin edi | Yuqori xavf belgisi saqlanadi |
| Kredit va’dasiga bog‘langan komissiya talabi | Past xavf | Ehtiyot bo‘lish kerak |
| Xalqaro telefon kodi | Ehtiyot bo‘ling | Axborot belgisi; egasi tasdiqlanmagan |
| Havoladagi path/query/fragment | Web skan APIga to‘liq URL jo‘natgan, tarixda path bo‘lishi mumkin edi | Web tahlil qurilmada; reputatsiya so‘roviga faqat domen, tarixga faqat domen |
| Telegram private invite | Path token natijada ko‘rinishi mumkin edi | Niqoblangan |
| Konfiguratsiya API ishlamagan paytda | Mijoz DEMO rejimni taxmin qilgan | Production maxfiylik qoidalari, DEMO faqat tasdiqlangan konfiguratsiyadan keyin |
| Productionda mock AI sozlansa | Test provider ishlashi mumkin edi | Lokal rejim, mock o‘chiriladi |
| Tashqi adapter sozlamasi | Kalit mavjud bo‘lsa, ulanmagan adapter yoqilgan deb ko‘rinishi mumkin edi | Amalda mavjud bo‘lmagan adapter bloklanadi, haqiqiy AI boshqaruvi alohida |

DEMO muhiti bosh sahifada aniq belgilandi. Yuqori xavf natijasi shaxsning aybini tasdiqlamasligi ekranda tushuntiriladi.

## Maqsadli sinov

27 ta o‘zim tayyorlagan sintetik holat (20 ta xabar, 7 ta alohida identifikator). Qayta tekshiruvda 27/27 kutilgan xavf darajasi. Ushbu holatlarning bir qismi topilgan xatolarni tuzatish uchun ishlatilgan. Shu sabab natija mustaqil real-world aniqlik ko‘rsatkichi emas.

`npm run evaluate` natijasi: SINOV-60 ishlatilgan 36 va avval ochilgan 24 holatda urgent advance qoidasi 60/60, kanal to‘plami 24/24. Baholash dasturi 24 holatni MUSTAQIL EMAS deb belgiladi. Real firibgarlik aniqligi, false positive/false negative darajasi uchun mustaqil, ruxsatli va shaxssizlantirilgan ma’lumotlar to‘plami kerak.

## Ommaviy ishga tushirish uchun qolgan amaliy to‘siqlar

1. Tasdiqlangan rasmiy ma’lumot manbasi va ruxsatli integratsiya. Faqatgina model yoki qoidalar asosida kimnidir jinoyatchi deb aniqlash imkoni yo‘q.
2. Ruxsatli real holatlardagi mustaqil baholash va fuqarolar bilan boshqariladigan pilot.
3. Production maxfiylik, ma’lumotlarni doimiy saqlash, zaxira, ishlatish va moderatsiya reglamenti, alohida xavfsizlik auditi. Hozirgi bepul demo konfiguratsiyasi yetarli emas.
4. Agar haqiqiy AI va real bitim talab qilinsa, ishlaydigan provayder va hamkor bilan kelishuv, amaliy integratsiya va end-to-end sinovlar.
5. Mobil jismoniy qurilmalar va Safari sinovi.

Foydalanuvchi GitHub/Render yangilanishini jamoatchilikka taqdim etishga tayyor bo‘lish sharti bilan ruxsat berdi. Shart bajarilmagan; nashr va deployment bajarilmadi. Mahalliy o‘zgarishlar ko‘rib chiqish uchun saqlangan.

## Yakuniy lokal QA

- `npm run build`, `npm run typecheck`, `npm run lint` muvaffaqiyatli, lint 170 faylda 0 muammo.
- Unit/integration sinovlari: **215/215** o'tdi, 0 ta skip.
- To'liq Playwright regressiyasi: **90/90** o'tdi. Oxirgi tashqi adapter holati tuzatishidan so'ng admin AI brauzer sinovlari 2/2 va yangi adapter unit testi ham muvaffaqiyatli o'tdi.
- Production-mode mahalliy browserda qo'shimcha 6 holat: yashirin OTP, oddiy OTP ogohlantirishi, kredit komissiyasi, noma'lum domen, phishing domen, xalqaro telefon. 6/6 kutilgan natija, 0 sahifa JavaScript xatosi.
- Mahalliy preview yangilangan kod bilan qayta ishga tushirildi: http://127.0.0.1:5188/ — vaqtinchalik alohida SQLite, production rejimi; tashqi AI sozlanmagan va lokal qoidalar ishlaydi.
