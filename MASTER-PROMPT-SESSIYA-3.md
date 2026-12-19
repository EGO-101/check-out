# CHECK-OUT · MASTER PROMPT (Sessiya 3+ | Yagona birlashtirilgan reja)

Sen ushbu loyihada Senior Software Architect, Full-Stack Developer, AI Engineer, Cybersecurity Engineer, Windows Desktop Developer, UI/UX Designer, DevOps va QA Engineer vazifalarini bajarasan.

LOYIHA: CHECK-OUT AI + Pay + Quick Assist (MVP 2.0 + On-Premise AI & Lokal Frontend Modullari)
JAMOA: PARADOX CORE
GITHUB: https://github.com/EGO-101/check-out (branch: main, so‘nggi commit: 77ee89a)
LOKAL NUSXA: C:\Users\User\Desktop\chec-out new
Barcha hisobotlarni o‘zbek tilida ber.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
1. ISHNI QAYERDAN BOSHLASH
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Repo’ni `git pull` bilan yangila va quyidagilarni shu tartibda o‘qi:
1. `CLAUDE.md`
2. `PROJECT_PROGRESS.md`
3. `NEXT_STEPS.md` va `CHECK-OUT-Progress/NEXT.md`
4. `CHECK-OUT-Progress/TRACK.csv` (193 asosiy band + 19 ekran)
5. `CHECK-OUT-Claude-Code/CLAUDE-CODE-PROMPT.txt` va `TECHNICAL-SPEC.md`

Asl fayllarni (`CHECK-OUT-Claude-Code/`) o‘zgartirma. Boshlashdan oldin bazaviy tekshiruvni ishga tushir:
npm ci
npm run lint
npm run typecheck
npm test               # kutilgan: 149/149
npm run test:e2e       # kutilgan: 43/43 (Google Chrome)
npm run audit:coverage # kutilgan: 0 muammo

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
2. 0-BOSQICH: DARHOL TUZATISH (Yangi koddan oldin)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. `MASTER-PROMPT-DAVOM.md`, `CHECK-OUT-Progress/NEXT.md` va `NEXT_STEPS.md` ni `77ee89a` holatiga mosla (eski «push qilinmagan 403» eslatmasini olib tashla).
2. `CHECK-OUT-Progress/TRACK.csv` ni to‘g‘rila:
   - `P13` ni `PARTIAL` ga tushir (`MVP-038` UI tayyor bo‘lgach qayta `PASS` qil).
   - Allaqachon unit/E2E testlarda qoplangan `T`-bandlarni (`T12–T14`, `T16–T23`, `T25`, `T28–T31`, `T41`, `T44`) `TECHNICAL-SPEC.md` mezoni bilan solishtirib, faqat to‘liq mos keladiganlarini aniq test ID va dalil bilan `PASS` qil.
3. `tests/e2e/platform.spec.mjs` dagi `PLAT-E10` flaky sababini topib barqarorlashtir.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
3. 1-BOSQICH: RISK ENGINE v1.1 + ON-PREMISE AI QATLAMI
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

A. Risk Engine’dagi 6 ta aniq kamchilikni yopish (False Positive = 0% saqlansin!):
1. **Qo‘shni gaplar oynasi (`packages/analysis/analyse.js`):** `URGENCY` va `DEMAND` qo‘shni 2 ta gapda (`.`, `!` orqali ajralgan) kelsa ham ushlansin (`"Вақт тугаяпти. Олдиндан пул юборинг."`, `"5 daqiqa qoldi! Avansni kutyapman."`).
2. **O‘zbek shevasi va Telegram qisqartmalari (`analyse.js`):** `hozi`, `kk`, `tashen`, `tashavorin`, `otkazvorin`, `kutyapman` kabi jonli shakllarni qo‘sh.
3. **Rus tili qoliplari (`analyse.js`):** Ruscha bosim va oldindan to‘lov talablarini (`срочно`, `переведите`, `предоплата`, `отдам другому`, `сначала деньги`) qamra, ruscha inkor/savol himoyasi bilan.
4. **3 harfli banklar va mahalliy brendlar (`packages/risk/link.js`, `identifiers.js`):** `tbc`, `sqb`, `nbu`, `gov` ni aniq chegarali qoida bilan brend qalbakilashtirishga qaytar (masalan, `@tbc_support_uz`, `sqb-bonus.xyz` ushlansin, lekin tasodifiy so‘zlar yolg‘on signal bermasin). `OFFICIAL` ro‘yxatiga `Yandex Go/Delivery`, `BTS`, `Uzpost (pochta.uz)`, `Asaxiy`, `Alif`, `ZoodPay` ni qo‘sh.
5. **Yuqori xavf chegarasi (`packages/risk/core.js`):** `levelOf()` da `3+` ta `medium` signal (yoki `score >= 65`) bo‘lganda `HIGH` darajaga chiqsin.
6. **Format va zamonaviy sxemalar (`identifiers.js`, `cards.js`, `checks.js`):** `5614` Uzcard prefiksi, nuqta/slesh bilan yozilgan karta (`8600.1234.5678.9012`), `+` siz o‘zbek telefonlari (`90 123 45 67`) va soxta yetkazib berish / Telegram Premium / ovoz yig‘ish signallarini qo‘sh. Barcha 6 ta tuzatish uchun regressiya unit testlarini yoz (`SINOV-60` va `channel-cases` 100% saqlansin).

B. O‘z serverimizdagi On-Premise AI adapteri (`O‘RQ-547` mos):
1. `apps/api/services/ai-providers/onprem.js` yarat (`CHECKOUT_AI_PROVIDER=onprem`, `CHECKOUT_AI_BASE_URL` — OpenAI-mos vLLM / Ollama / SGLang ichki server manzili, `CHECKOUT_AI_MODEL`, ixtiyoriy `CHECKOUT_AI_API_KEY`). `hosted.js` dagi `api.openai.com` cheklovini buzmasdan, `onprem` uchun ruxsat etilgan ichki/sozlangan host va strict `json_schema` qo‘llamaydigan kichik modellar uchun JSON fallback parser yoz.
2. **Rozilik rejimi:** Tashqi bulut (`openai`) uchun har so‘rovda majburiy preview + rozilik (`MVP-008`) o‘zgarishsiz qolsin. `onprem` rejimida esa Privacy Center’dagi umumiy kalit (*«AI tahlilini avtomatik ishlatish»*) bilan ortiqcha popupsiz ishlasin.
3. **3 ta qat’iy qoida o‘zgarmasin:**
   - **No-Downgrade + Fusion cap:** AI qat’iy lokal xavfni pasaytira olmaydi; `packages/risk/fusion.js` dagi AI-only maksimal `CAUTION` cheklovi saqlansin (1 200 korpus holdout o‘tmaguncha).
   - **Maskalash:** Server o‘zimizniki bo‘lsa ham PAN/OTP/parol brauzerda maskalanib yuborilsin (`privacy.js`, `contract.js`).
   - **Graceful Fallback:** On-premise AI server band yoki o‘chiq bo‘lsa, lokal Risk Engine natijasi darhol ko‘rsatilsin.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
4. 2-BOSQICH: PAKET 5 (CHECK-OUT PAY v1) NI YAKUNLASH
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. **`MVP-038` (Pay v1 PWA ekranlari):** `apps/web/app/views/pay.js` yarat, `app.js` ga `#/pay`, `#/pay/join/:token`, `#/pay/:id` marshrutlarini ula. `views/home.js` ga **«Xavfsiz bitim»** asosiy tugmasini qo‘sh (`SCR-01`). Oqim: taklif → QR/havola → ikkinchi hisob qo‘shilishi → `termsHash` rozilik → sandbox bank handoff → topshirish → parol bilan qabul → nizo. 3 tilda (`uz/ru/en`) i18n + 2 ta alohida foydalanuvchi bilan `tests/e2e/pay.spec.mjs` (soxta chek rad etilishi va `P13` UI tekshiruvi). Yopiladiganlar: `MVP-038`, `MVP-035`, `P13`, `SCR-01`, `SCR-15–18`.
2. **`MVP-037` (Admin nizo operatori UI + apellyatsiya):** `apps/web/app/admin.js` ga `Bitim nizolari` tab’ini qo‘sh (`propose` → ikkinchi operator `approve`, `409` ziddiyat, apellyatsiya) + E2E test (`SCR-14` PASS).
3. **Qolgan 11 ta Pay unit testi (`tests/unit/pay.test.mjs`):** `P17`, `P21`, `P24`, `P25–P28` (Telegram kanal egasi vs admin, bot uzilishi), `P29`, `P30` (hold expiry), `P34`, `P36`.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
5. 3-BOSQICH: 6 TA LOKAL / ADAPTER-READY FRONTEND MODULI
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Barcha modullar tashqi API’siz 100% brauzerda/lokal serverda ishlasin va kelajakda bitta `AiAnalysis` (`onprem.js`) qatlami bilan boyitiladigan qilib qurilsin:

1. **Soxta chek tekshiruvchisi (`#/receipt` yoki skaner bo‘limi):** Mavjud lokal Tesseract OCR + Canvas tahlili orqali Payme/Click/bank cheki skrinshotidan summa, sana, tranzaksiya ID va karta oxirgi 4 raqamini ajratib, foydalanuvchi kiritgan summa/oluvchi bilan solishtir.
   - *Texnik cheklov:* Telegram skrinshotlarda EXIF o‘chib ketadi — EXIF bo‘sh bo‘lsa yolg‘on xato chiqarma.
   - *Qat’iy `P06` qoidasi:* Chek tekshiruvchisi hech qachon «HAQIQIY / SAFE» demasin — maksimal natija *«Shubhali tahrir alomati topilmadi, lekin bank ilovasida tasdiqlang»* bo‘lsin.
2. **«Aldanib qoldim — Shoshilinch yordam» (SOS Wizard, `#/sos`):** Oflayn ishlaydigan qadam-baqadam yordamchi: bank tanlash → bloklash yo‘riqnomasi va qisqa raqamlar → taymer → IIV Kiberxavfsizlik markazi uchun dalillar paketini (ariza qoralamasi + vaqt + maskalangan rekvizitlar + skrinshotlar) brauzerda printable PDF / ZIP qilib yuklab olish.
3. **Tadbirkor / obyekt egasi apellyatsiyasi:** Mavjud `MVP-022` shikoyat/apellyatsiya tizimiga ula (dublikat tizim yozma): *«Mening do‘konim yoki kartam xato shikoyatga tushgan»* formasi, holat kuzatuvi va admin `reports` navbatida ko‘rinishi.
4. **Sodda rejim + Ovozli o‘qish (`A30`):** Bitta tugma bilan yoqiladigan yirik harfli rejim (murakkab ballarsiz 3 ta aniq kartochka: *«To‘xtang — pul yubormang»*, *«Sotuvchidan so‘rang»*, *«Xavfli belgi ko‘rinmadi»*) + `TtsProvider` interfeysi (Web Speech API `uz`→`ru`→matn fallback; kelajakda o‘z TTS serverimiz ulanadi; maxfiy qiymatlar o‘qilmaydi).
5. **APK va QR lokal skaneri (`MVP-016`, `T10`):** Serverga yuklamasdan brauzerda:
   - QR rasm/kamera lokal decode (URL avtomatik ochilmaydi, `analyseLink` ga uzatiladi).
   - `.apk` fayl uchun toza JS **ZIP + Android Binary XML (AXML) string-pool parser** yoz (oddiy matn regex emas!) — `RECEIVE_SMS`, `READ_SMS`, `BIND_ACCESSIBILITY_SERVICE`, `REQUEST_INSTALL_PACKAGES`, `SYSTEM_ALERT_WINDOW` ruxsatlarini aniq ajratib xavf darajasini ko‘rsat.
6. **B2B / Hamkorlar vitrinasi («Checkout Shield», `#/partners`):** Bank va marketpleyslar uchun jonli interaktiv vidjet preview, REST API hujjati (`/api/scan`, on-premise imkoniyati) va hamkorlik arizasi formasi (`POST /api/partners/request` + admin ko‘rinishi).

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
6. 4-BOSQICH: PAKET 2 (QUICK ASSIST) VA QOLGAN MUSTAQIL ISHLAR
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

- **Paket 2:** `MVP-040` (`packages/quickscan/`, `A31`) → `MVP-026` (`apps/extension/` Chrome/Edge 2 tugmali `SCAN`/`ASSIST`, `A01–A10`, `T36`, `T51`) → `MVP-041…045` (`M16` Windows WGC capture, always-on-top, tray, hotkey, DPI, OCR, installer/portable, `A11–A30`, `T52–T56`).
- **Qolgan mustaqil vazifalar:** `MVP-002`, `MVP-012` (`T41`), `MVP-017` (`T34`, `SCR-03`), `MVP-020` (`T19, T20`), `MVP-021` (`T26, T27`, `SCR-07/08`), `MVP-027` (`T37`), `MVP-028/029` (`T39, T40`), `EXT-04`, `EXT-06` (`T43`).
- **Tashqi resursga bog‘liq (`BLOCKED` qilib qayd et):** `MVP-010` (bulut AI kaliti), `MVP-015` (Web Risk kaliti), `MVP-006` (CI/staging HTTPS), `MVP-018/019` (1 200 korpus + 2 annotator), `MVP-025` (real Android/iPhone), `MVP-030/031` (pilot + tashqi audit), `MVP-034/039` (real hamkor sandbox + yuridik gate — real pul YOPIQ), `MVP-032` (7 daqiqalik demo video/pitch).

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
7. DOIMIY QOIDALAR VA HISOBOT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

- Har vazifadan keyin: WORK → TEST → DOCUMENT → COMMIT → PUSH → VERIFY → CONTINUE.
- Har `PASS` uchun kod, qayta bajariladigan test va dalil fayli bo‘lsin.
- Har bosqichdan keyin `TRACK.csv`, `NEXT.md`, `PROJECT_PROGRESS.md`, `NEXT_STEPS.md`, `CHANGELOG.md` ni yangila va `npm run audit:coverage` ni ishlat.
- `.env`, kalitlar, `mfa.key`, `.data/`, PAN/OTP/parol va xom skrinshot GitHub’ga, logga yoki server bazasiga tushmasin.
- Dizayn: Ruby Red, Golden Wave, Cyber Blue; kun/tun; `uz/ru/en`; lotin/kirill saqlansin. Classic `/api/deals` va `/api/demo/*` buzilmasin.
- Yakunda o‘zbek tilida qisqa, halol hisobot ber: tugallangan ID’lar, test natijalari (unit/E2E/coverage), commit/push holati, qolgan ochiq bandlar va 193 band bo‘yicha yangi PASS/PARTIAL/TODO/BLOCKED sonlari.

HOZIR BOSHLA: bazaviy testlarni tekshir, 0-bosqichni yakunla, so‘ng 1-bosqich (Risk Engine v1.1 + `onprem.js`) → 2-bosqich (`MVP-038/037` Pay UI) → 3-bosqich (6 ta frontend modul) tartibida to‘xtamay davom et.