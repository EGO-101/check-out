# MVP-002 — Karta identifikatori va privacy design (PASS)

Sana: 2026-12-20 · Muhit: Windows 11, Node 26.14.0 · Dizayn: [docs/PRIVACY-CARD.md](../../../docs/PRIVACY-CARD.md)

Qabul mezoni: «Tasdiqlangan tokenizatsiya yoki real lookup yopiq». Tokenizatsiya tasdiqlanmagan, shuning uchun **real lookup yopildi**.

| Tekshiruv | Natija |
|---|---|
| Kalitning qaytariluvchanligi (sabab) | 4 erkin raqamli bo‘lakda Luhn + SHA-256 bo‘yicha karta topildi — 10⁹ maydon uchun ham amaliy |
| production `/api/config` | `privacy.cardLookup = false` |
| production `/api/reputation` (sintetik demo karta kaliti) | `matches: []`, `closed: true`, `key: ''`; domen so‘rovi odatdagidek |
| production `/api/scan` card | 200, reputatsiya hit yo‘q |
| production shikoyat (karta) | 201, bazada `targetKey = ''`, display `8600 •••• •••• 1116`; takror → 409; yaroqsiz display → 422 |
| production karta e’tirozi | 422 `card_lookup_closed` |
| production baza fayli | na karta raqami, na uning xeshi baytlarda topilmadi |
| demo | sintetik fixture kartalari mos keladi (hakaton ssenariylari o‘zgarmadi) |
| Klient (production) | karta tekshiruvi lokal; reputatsiya so‘rovidan karta olib tashlanadi; shikoyatda kalit yuborilmaydi |

Testlar: `tests/unit/card-privacy.test.mjs` 3/3.
