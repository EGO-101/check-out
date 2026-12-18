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

## Render.com (ommaviy demo)

Repo ildizidagi `render.yaml` blueprint’i Docker bilan bepul web xizmat yaratadi: `CHECKOUT_DATA_MODE=demo`, AI — mock (DEMO), to‘lov — faqat simulyator. HTTPS manzil `RENDER_EXTERNAL_URL` dan avtomatik olinadi (`CHECKOUT_PUBLIC_ORIGIN` berilsa, u ustun). Bepul rejada disk vaqtinchalik: har deploy yoki qayta ishga tushishda demo ma’lumotlar tozalanadi. Bepul xizmat 15 daqiqa so‘rovsiz qolsa uxlaydi, birinchi ochilish ~1 daqiqa olishi mumkin.

Ulash: Render → New → Blueprint → `EGO-101/check-out` → Apply. `main` ga har push avtomatik deploy qiladi.

## Demo va production ma’lumot rejimi (MVP-003)

| `CHECKOUT_DATA_MODE` | Nima bo‘ladi |
|---|---|
| `demo` (standart) | Sun’iy DemoFixtures, `/api/demo/*` va Classic simulyator ishlaydi; demo natijalar doim `DEMO` belgisi bilan. |
| `production` | Demo fixture yuklanmaydi, o‘qilmaydi va qo‘shib bo‘lmaydi; `demo` belgili tarix yozuvi rad etiladi (422); `/api/demo/*` va Classic bitimlar 403 `demo_disabled`; web ilovada demo kirishlari yashiriladi. |

Rejim birinchi ishga tushishda bazaga (`app_meta.data_mode`) muhrlanadi. Demo bazasi production’da ochilmaydi va aksincha — server xato bilan to‘xtaydi. Muhrsiz eski baza production’da faqat unda demo ma’lumot bo‘lmasa qabul qilinadi. Shuning uchun har rejim uchun alohida `.data` papkasi (Docker’da alohida volume) ishlating. Noto‘g‘ri qiymat (masalan `prod`) bilan server ishga tushmaydi.

## On-premise AI (O‘RQ-547)

`CHECKOUT_AI_PROVIDER=onprem` — OpenAI-mos ichki server (vLLM, Ollama `/v1`, SGLang, llama.cpp). Manzil `CHECKOUT_AI_BASE_URL` faqat loopback/private (10.x, 172.16–31.x, 192.168.x, `*.internal`, `*.local`, `*.corp`) yoki `CHECKOUT_AI_ONPREM_HOSTS` da nomlangan HTTPS host bo‘lishi mumkin; `http` faqat ichki manzilga. Bulut provayderining `api.openai.com` ruxsat ro‘yxati o‘zgarmagan.

- Kichik modellar strict `json_schema` qo‘llamasa: `CHECKOUT_AI_ONPREM_FORMAT=json` (standart) yoki `none`; javob tolerant JSON parser bilan olinadi va gateway’dagi bir xil qat’iy schema validator tekshiradi.
- Rozilik: bulut — har so‘rovda preview + rozilik; on-premise — Privacy Center’dagi “AI tahlilini avtomatik ishlatish” (`aiConsent: auto`) bilan popupsiz. “Hech qachon” har ikkisida ustun.
- O‘zgarmas qoidalar: brauzerda niqoblash (karta, kod, telefon, parol) + serverda qoldiq sir tekshiruvi; AI xavfni pasaytira olmaydi va yolg‘iz CAUTION dan yuqori ko‘tara olmaydi; server o‘chiq/band/noto‘g‘ri javob bersa lokal natija darhol ko‘rinadi.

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
