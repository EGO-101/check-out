# Ishga tushirish va deploy

## Lokal (Windows)

Eng oson: loyiha papkasidagi **`CHECK-OUT-OCHISH.cmd`** ni ikki marta bosing.

Qo‘lda (Node.js 22.13+):

```powershell
npm ci
npm run dev
```

`npm run dev` build qiladi va `http://127.0.0.1:5178/` ni ochadi. Ma’lumotlar `.data/` papkasida.

| Manzil | Nima |
|---|---|
| `/` | CHECK-OUT platformasi (PWA) |
| `/admin.html` | Admin panel (moderator/admin) |
| `/classic.html` | Klassik tekshiruvchi va “Sinov bitimi” simulyatori |

### Administrator tayinlash

1. Ilovada oddiy hisob oching (Profil → Ro‘yxatdan o‘tish).
2. ```powershell
   npm run make-admin -- <login> admin
   ```
   Moderator uchun `moderator`. Yoki `CHECKOUT_ADMIN_LOGIN=<login>` bilan serverni qayta ishga tushiring. Keyingi rollarni admin paneldagi “Rollar” bo‘limida o‘zgartirasiz.

Ma’lum login/parol bilan oldindan yaratilgan admin **yo‘q** — bu ataylab qilingan.

## Docker

```powershell
docker build -t checkout .
docker run -d -p 5178:5178 -v checkout-data:/app/.data -e CHECKOUT_PUBLIC_ORIGIN=https://checkout.example.uz --name checkout checkout
```

Konteyner `0.0.0.0` da tinglaydi (`CHECKOUT_ALLOW_PUBLIC=1` image ichida). `CHECKOUT_PUBLIC_ORIGIN` — brauzer ko‘radigan aniq manzil: Origin tekshiruvi undan olinadi, `https://` bo‘lsa cookie `Secure` bo‘ladi.

## Production tavsiyalari

- Oldiga HTTPS reverse proxy qo‘ying (Caddy/Nginx). Proksi `X-Forwarded-*` ni o‘zgartirmasa ham bo‘ladi: server Origin’ni `CHECKOUT_PUBLIC_ORIGIN` bilan solishtiradi.
- `.data/` ni doimiy volume’da saqlang va zaxira nusxa oling (SQLite WAL).
- Rate-limit IP bo‘yicha ishlaydi. Proksi ortida bitta IP bo‘lib ko‘rinsa, limitlarni proksida ham qo‘ying.
- Sirlar (`WEB_RISK_API_KEY`, `AI_API_KEY`) faqat env orqali. Ular frontend kodiga tushmaydi va admin panel faqat “sozlangan/sozlanmagan” holatini ko‘rsatadi.
- Rasmiy registr (bank / CERT-CBU / IIV) integratsiyasi faqat imzolangan kelishuv, tasdiqlangan API va huquqiy ekspertizadan keyin. Hozirgi kod bunday tizimga ulanmaydi.
- To‘lov provayderi faqat `simulator` (`CHECKOUT_PAYMENT_PROVIDER`). Boshqa qiymat bilan server ishga tushmaydi.

## Testlar

```powershell
npm run lint
npm run typecheck
npm test
npm run test:e2e
```

E2E o‘rnatilgan Google Chrome’da ishlaydi va 127.0.0.1 dan tashqariga chiqadigan har qanday so‘rovni bloklab, test xatosi deb hisoblaydi.
