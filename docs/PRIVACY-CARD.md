# Karta identifikatori va maxfiylik dizayni (MVP-002)

## Muammo
Klient karta raqamidan `SHA-256("checkout-card-v1:" + raqamlar)` kalitini hisoblaydi. Bu kalit deterministik va tuzsiz. Bir BIN (6 raqam) ichida 16 xonali kartada 9 ta erkin raqam va Luhn nazorat raqami qoladi, ya’ni ~10⁹ nomzod. Oddiy GPU buni daqiqalarda tekshirib chiqadi: kalitni ko‘rgan har kim (server, log, backup, sizib chiqqan baza) karta raqamini tiklay oladi. Unit test `[MVP-002] why` buni kichik bo‘lakda ko‘rsatadi.

## Qaror
Tasdiqlangan tokenizatsiya bo‘lmaguncha **real karta reputatsiya lookup’i yopiq** (TECHNICAL-SPEC §0 / 2-band, P0 jadval).

| Rejim | Klient | Server |
|---|---|---|
| `demo` (hakaton, sintetik kartalar) | Kalit yuboriladi | Faqat sintetik fixture va demo shikoyatlar bilan solishtiriladi |
| `production` | Karta kaliti qurilmadan chiqmaydi: tekshiruv lokal (format, Luhn, tarmoq), reputatsiya so‘rovidan karta elementlari olib tashlanadi, shikoyatda kalit `''` | Karta kaliti solishtirilmaydi (`closed: true`), saqlanmaydi; shikoyatda faqat `first4 •••• •••• last4`; karta bo‘yicha e’tiroz `422 card_lookup_closed`; `/api/config → privacy.cardLookup = false` |

Natija: production bazasida, javoblarda, loglarda va backup’larda karta raqami ham, uning qaytariladigan kaliti ham yo‘q. To‘liq raqam bo‘yicha `apps/api/services/privacy.js` (maskPan) siyosati o‘zgarishsiz amal qiladi.

## Nima yo‘qotiladi
Real rejimda bir xil kartaga kelgan shikoyatlarni birlashtirib hisoblash yo‘q (faqat bir xil first4/last4 bo‘yicha takror shikoyat filtri). Bu ataylab: noto‘g‘ri birlashtirish (first4/last4 to‘qnashuvi) begunoh odamga zarar keltirishi mumkin.

## Lookup’ni ochish shartlari (keyingi bosqich)
Quyidagilardan biri xavfsizlik eksperti va hamkor bilan yozma tasdiqlangandan keyin:
1. **Hamkor tokeni**: bank/to‘lov hamkori kartani o‘z tomonida tokenlaydi; ilovaga faqat token keladi, token→karta xaritasi hamkorda.
2. **Kalitli HMAC**: `HMAC-SHA256(K, raqamlar)`, K serverda emas — HSM/KMS yoki alohida tokenizatsiya xizmatida, rotatsiya va audit bilan; klient raqamni faqat shu xizmatga TLS orqali yuboradi.
3. Har ikkala holatda: rate limit, enumeratsiyaga qarshi monitoring (MVP-028 `rate_limited`), DPIA va saqlash muddati.

Ochish uchun faqat `cardKeysAllowed()` (privacy.js) va klientdagi `api.demoMode()` sharti almashtiriladi; testlar `tests/unit/card-privacy.test.mjs` yangi sxemaga moslanadi.
