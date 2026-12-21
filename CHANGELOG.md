# CHANGELOG — CHECK-OUT MVP 2.0

## 2026-12-21 — Web dizayn va xavf tahlili

- Ko‘k, qizil, yashil mavzular, kunduz/tun rejimi, mobil Liquid Glass navigatsiyasi va desktop sidebar.
- Tarixda sana oralig‘i, saralash va statistika. Bitim mehmon sahifasi va guruhlangan Ko‘proq menyusi.
- Noma’lum domen va akkauntlar uchun ehtiyotkor natija, maxfiy kod so‘rovlarini kontekstda aniqlash, kredit komissiyasi va shubhali havola belgilarini yaxshilash.
- Web havola tekshiruvida to‘liq URL qurilmada qoladi. Reputatsiya API va tarixda domen ishlatiladi. Production rejimida mock AI bloklanadi.
- 215 unit test va 90 brauzer testi o‘tdi. Real jinoyat registrlari va to‘lov hamkori ulanmagan. Ommaviy Render muhiti DEMO holatida.
- CI’da aniqlangan kichik ekran matn sig‘ishi va OCR tafovutlari tuzatildi. Sifatli tasvir pikseliga ortiqcha ishlov berilmaydi, kam sonli matn piksellari saqlanadi, OCR tasdiqlashda matnni tahrirlash tekshirildi. 216 unit test va to‘rtta maqsadli brauzer sinovi o‘tdi.

## 2026-12-20 — Sessiya 3 davomi

### EXT-1.1: Chrome kengaytmasi 1.1.0 — ikki qadamli oqim, xulosa birinchi
- Belgini bir bosish yon panelni ochadi (`action.onClicked` → `sidePanel.open`, popup yo‘q). Bosish faqat `activeTab` ruxsatini yozadi: sahifa, skrinshot va bufer o‘qilmaydi. Panel ochilmasa, shu tab uchun bitta «Panelni ochish» tugmali zaxira popup qo‘yiladi.
- Panel: logo + «Pul yuborishdan oldin tekshiring», bitta «Xabar yoki havola» maydoni, tur avtomatik («Xabar»/«Havola»), noaniq bo‘lsa foydalanuvchi tanlaydi; «Tekshirish» + «Sahifani tekshirish» (joriy oynada ko‘rinib turgan qism · domen) + «Skrinshot tanlash». Aksent, misollar, tarix, OSINT, karta namunasi, «Saytni ochish», «Sinov bitimi» va ixtiyoriy chet tugma «Ko‘proq» ichida.
- Natija: «Yuqori xavf» → «Hozircha pul yubormang.» → bitta xavfsiz qadam → eng muhim ibora (manba belgisi: Xabar matni / Havola / Rasm (OCR) / Sahifa tasviri). Xavf indikatori ball va chiziq bilan bitta qiymatdan, «firibgarlik ehtimoli emas». Dalillar va Tafsilotlar yopiladigan bo‘limlarda. Kiritish «Tekshirilgan xabar · Tahrirlash» qatoriga yig‘iladi, «Yangi tekshiruv» tozalaydi va fokusni qaytaradi. «Belgi topilmadi» endi «ishonchli» emas, qisqa matn esa «Ma’lumot yetarli emas».
- Sahifa tekshiruvi: domen va nima olinishini ko‘rsatadigan tasdiq; bekor qilish hech narsa olmaydi; ichki sahifa sababi tushuntiriladi (xato tuzatildi: URL’siz `chrome://` tab «sahifa o‘zgardi» deb ko‘rsatilardi); Web Store sahifalari ham rad etiladi.
- Havolalar: `127.0.0.1` demo manzil olib tashlandi; «Saytni ochish» → jonli sayt, «Sinov bitimi» → `/#/pay` (sandbox), yangi tabda. Build relizda `http(s)://localhost|127.0.0.1` topsa to‘xtaydi; mahalliy manzil faqat `CHECKOUT_EXT_SITE` bilan.
- Ruxsatlar o‘zgarmadi (`activeTab, scripting, sidePanel`). Faqat yon panel uchun `layout: 'sidepanel'` qo‘shildi: veb demo, Android overlay va tekshiruvchi eski ko‘rinishda qoladi.
- Dalil: `tests/e2e/extension.spec.mjs` (12 test), `tests/unit/sources-history.test.mjs` (+2), `tools/ext-shots.mjs`, `CHECK-OUT-Progress/evidence/EXT-1.1`. Unit 210/210, e2e 88/88, lint 0, typecheck OK. Haqiqiy Chrome’da toolbar bosish qo‘lda tekshirilishi kerak (RESULT.md).

### UI-3: birinchi ekranda xulosa — «Xulosa → Dalillar → Tafsilotlar»
- Skaner: «Aqlli kiritish» birinchi; 7 tur «Turni qo‘lda tanlash» ostida (to‘g‘ridan-to‘g‘ri tur havolasi yoki skrinshot biriktirilganda ochiq).
- «Tekshirish» bosilganda karta yumshoq yig‘iladi (260 ms, balandlik o‘tishi) va «Tekshirilgan xabar · Tahrirlash» qatoriga aylanadi; xatoda matn bilan qayta ochiladi; tekshiruv davomida takroriy yuborish va tahrirlash bloklanadi; fokus xulosa kartasiga o‘tadi.
- Natija: holat + «Yangi tekshiruv» (yuqori o‘ngda) → xulosa kartasi («Yuqori xavf» → birinchi tavsiya, masalan «Hozircha pul o‘tkazmang») → dalillar (sariq belgilangan ibora, bir satr izoh, manba belgisi; xavf belgilari va boshqa belgilar alohida; xabar matni belgilangan bo‘laklar bilan) → halqa, ball, qolgan maslahat, javob loyihasi, ikkilamchi «Shikoyat yuborish» → yig‘ilgan «Tekshiruv tafsilotlari» (elementlar, manbalar, vaqt, bosqichlar). Saqlandi/saqlanmadi izohi ko‘rinib turadi.
- Ranglar: ko‘k faqat faol tugma va navigatsiya; sariq ehtiyot va dalil belgisi; qizil jiddiy xavf. Kartalar deyarli to‘liq to‘q (shishali qatlam va yaltirash olib tashlandi); mayda matnlar 13–15 px va yorqinroq.
- O‘tish: forma yig‘ilishi → xulosa → dalildagi ibora sariq fon bilan ajraladi (420 ms); halqa va raqam bitta egri chiziqda birga tugaydi, og‘ir birinchi chizishda ham sakramaydi.
- Dalil: `tests/e2e/ui.spec.mjs` (15 test, jumladan 390 px’da birinchi ekran tekshiruvi), skrinshotlar va video `CHECK-OUT-Progress/evidence/UI/v3`. Unit 208/208, e2e 80/80, lint 0, typecheck OK.

### UI-2: interfeys professional darajaga (navigatsiya, tekshiruv kartasi, natija, animatsiya)
- Navigatsiya: desktopda logo chapda, bo‘limlar (Asosiy · Tekshirish · Bitim · Tarix · Ko‘proq) topbar markazida, til/mavzu/bildirishnoma/profil o‘ngda; mobil pastki panel belgi + matn. Faol band fon + chiziq bilan. Ikkinchi darajali bo‘limlar «Ko‘proq» oynasida (ogohlantirishlar, profil, sessiyalar, SOS, chek, APK/QR, shikoyat, hamkorlar, ilova haqida, demo, til, mavzu). Ekran klaviaturasi ochilganda pastki panel yashiriladi.
- Tekshiruv kartasi: tepada maydon nomi + qisqa yo‘riqnoma, maydon ichida «Tozalash» (klaviatura fokusi bor), past chapda «Skrinshot biriktirish» (OCR oqimiga o‘tadi), past o‘ngda «Tekshirish» (mobil ekranda to‘liq en). Forma natijadan keyin joyida qoladi: loading tugma o‘lchamini saqlaydi, takroriy yuborish bloklanadi, xatodan keyin matn yo‘qolmaydi, «Qayta urinish» bor.
- Natija: desktopda chapda holat + indikator + xulosa + tavsiya + «Yangi tekshiruv», o‘ngda dalillar; mobil tartib xulosa → tavsiya → dalillar. Holatlar: «Tekshirilmoqda», «Tekshiruv bajarilmadi», «Ma’lumot yetarli emas», «Natija tayyor»; daraja belgi + matn bilan.
- Halqa va raqam bitta egri chiziqda (ease-out, 550 ms), birga boshlanib haqiqiy qiymatda to‘xtaydi; o‘lcham o‘zgarganda qayta ishlamaydi. Ekran almashishi 200 ms (opacity + 6 px), tugma bosilishi 120 ms, dalil kartalari 50 ms oraliqda (faqat dastlabki 5 tasi). Fon harakati va zarrachalar olib tashlandi, blur kamaytirildi, har kartadagi yaltiroq chegara olib tashlandi; reduced-motion’da yakuniy holat darhol.
- Yagona tugma tizimi (asosiy/ikkilamchi/ghost/xavfli/belgili; hover, focus, pressed, disabled, loading), spacing 4/8/12/16/24/32 va tipografiya tokenlari, mobil bosish maydoni ≥ 44 px. `main` atrofidagi fokus ramkasi (eski xato) tuzatildi.
- Yangi matnlar uz/ru/en; `result.again` → «Yangi tekshiruv».
- Dalil: `tests/e2e/ui.spec.mjs` (13 test), `tools/ui-shots.mjs`, skrinshotlar `CHECK-OUT-Progress/evidence/UI/before|after` (360/390/768/1440) va `after/flow-1440.webm`. Unit 208/208, e2e 78/78, lint 0, typecheck OK.

### Navigatsiya: Xavfsiz bitim asosiy menyuda
- «Xavfsiz bitim» bosh sahifadagi tugmadan asosiy menyuga ko‘chirildi (Tekshirish’dan keyin; uz «Bitim», ru «Сделка», en «Deal»); `#/pay` va uning ichki sahifalari endi shu bandni faol ko‘rsatadi.
- E2E: `pay.spec` menyu orqali kiradi, `platform.spec` 6 ta menyu bandini tekshiradi. Dalil: unit 207/207 (1 skip — dist yo‘q), e2e 65/65, lint 0, typecheck OK.

### Windows mijozi (MVP-040…045)
- `apps/windows/`: C# .NET 9 WPF + WebView2. `Checkout.Core` (WGC capture, siyosatlar), `Checkout.Desktop` (tray, hotkey, overlay, panel, AI ko‘prigi, `--selftest`), `Checkout.Tests` (xUnit 24), `Packaging` (build/install/uninstall/test-install).
- Ikki tugma (Tezkor skan / Assistent), Ctrl+Alt+S/A/R, tray (til, kun/tun, AI va autostart opt-in), hudud tanlash, ovozli o‘qish (standart o‘chiq).
- Bir martalik WGC kadr xotirada → panelda OCR (packages/ocr) → QuickScan (surface windows) → kadr o‘chiriladi; himoyalangan/qora oyna rad etiladi; oyna yopilsa/almashsa/ekran qulflansa abort.
- Panel tarmoqqa chiqa olmaydi (CSP + WebView2 filtri); AI faqat rozilik, niqoblangan matn va native qayta tekshiruv bilan.
- Dalil: self-test 20/20 (sintetik oyna, Chrome, Notepad: high), Windows=web 84/84, install mashqi 11/11, portable zip 84,7 MiB.
- `packages/ui/icons/checkout.ico` (`tools/brand-icons.mjs`); lint/tsc `bin`/`obj` ni o‘tkazib yuboradi, panel importlari uchun tsconfig `paths`.

### MVP-029 — Load, backup/restore va rollback (PASS), T40 (PASS)
- `apps/api/services/backup.js` + `npm run backup -- backup|verify|restore`: SQLite online backup, AES-256-GCM (scrypt, `CHECKOUT_BACKUP_KEY`), fayl SHA-256, `integrity_check`, eski fayllar `*.pre-restore-*`, yangi sxemadagi backup rad etiladi; `backups/` va `*.cobak` git’ga tushmaydi.
- `/api/health` → `release` (commit) va `schema` (oxirgi migratsiya); `CHECKOUT_DATA_DIR`.
- `npm run load`: 40 VU × 20 s — 6 949 so‘rov, 346 rps, xato 0%, p95 235 ms.
- `docs/RUNBOOK.md`: backup, tiklash, rollback, yuklama, monitoring, sessiyalarni bekor qilish.

### MVP-002 — Karta identifikatori va privacy design (PASS)
- Tuzsiz SHA-256 karta kaliti bitta BIN ichida qaytariluvchan — real lookup tasdiqlangan tokenizatsiyagacha yopildi (`cardKeysAllowed`).
- Production: karta kaliti solishtirilmaydi va saqlanmaydi, shikoyatda faqat first4/last4, karta e’tirozi 422; klient kalitni yubormaydi. Demo sintetik kartalar bilan ishlayveradi.
- `docs/PRIVACY-CARD.md`: sabab, qaror, ochish shartlari (hamkor tokeni yoki KMS’dagi HMAC).

## 2026-12-19 — Sessiya 3 (yangi noutbuk)

### Yangi logotip (foydalanuvchi bergan)
- Ko‘k «C» va belgi: `packages/ui/brand-mark.svg` vektor nusxasi (asl rasm ustiga qo‘yib tekshirildi; ranglar #0033DC va #0A99FF), oq yumaloq fonda, shuning uchun 3 mavzu × kun/tunda ko‘rinadi.
- Favicon, ilova sarlavhasi, yuklanish ekrani, PWA 192/512 + alohida maskable 512, kengaytma 16/32/48/128 va Android APK ikonkasi (128) shu belgidan.
- `tools/brand-icons.mjs` SVG’ni Chrome orqali PNG’ga aylantiradi; build eski protsedural ikonka o‘rniga shu fayllarni oladi. E2E `[BRAND]`.

### MVP-028 — Observability va budjet limit (PASS)
- `apps/api/services/observability.js`: daqiqalik HTTP metrikalari xotirada saqlanadi (faqat marshrut shabloni va raqamlar; 4xx status bo‘yicha guruhlanadi).
- Ogohlantirishlar: 5xx ulushi, p95, trafik spike, auth abuse, 429 oqimi, AI nosozliklari, AI global cap va token budjeti (80% / 100%); ochilish, eskalatsiya va yopilish `alert_events` jadvaliga yoziladi (migratsiya 014).
- Admin «Monitoring» bo‘limi va `GET /api/admin/observability` (faqat admin); ixtiyoriy `CHECKOUT_ALERT_WEBHOOK` (https) va `CHECKOUT_AI_DAILY_TOKENS`.

### MVP-027 — Accessibility va lokalizatsiya (PARTIAL), T37 (PARTIAL)
- `tests/e2e/a11y.spec.mjs`: WCAG AA kontrast (3 palitra × kun/tun), 15 ekran × uz/ru/en tuzilma auditi (nom, alt, h1, main, takroriy id, html[lang]), faqat klaviatura bilan tekshiruv va 200% zoom.
- Tuzatish: ruby/tun mavzusida tugma matni 4.42:1 edi — aksent `#E0425B` (4.83:1).
- `tests/unit/i18n.test.mjs`: uch til kalitlari, o‘rinbosarlar, koddagi har bir `t('…')`, har bir risk qoidasi nomi.
- PARTIAL: real ekran o‘quvchi bilan qo‘lda sinov o‘tkazilmagan.

### MVP-017 — OCR tasdiqlash va preprocess (PASS), M03 (PARTIAL)
- `packages/ocr/preprocess.js`: sifat bahosi (qorong‘i/yaltirash/past kontrast/xira/kichik), kulrang + kontrast, tungi mavzu invert, chorak burilish, kattalashtirish.
- Skrinshot oqimi: oldindan ko‘rish, sifat ogohlantirishlari, burish, «Sifatni yaxshilash», keyin OCR; har bir raqam/foiz/@nom/havola/ishonchsiz so‘z tasdiqlanmaguncha tahlil yopiq.
- Sintetik to‘plam (7 variant, real lokal dvigatel): aylangan rasm 0 → 0.92, tungi mavzu 0.83 → 0.90, past kontrast va kichik rasm 0.83 → 0.92; buzilgan PNG rad etiladi.
- Topilma: lokal model `%` va `@` ni noto‘g‘ri o‘qiydi — tasdiqlash bosqichi himoya qiladi; M03 da ochiq.

### MVP-021 — Sessiya Intelligence (PASS), T27 (PASS), M08 (PARTIAL)
- Shaxs nomuvofiqligi: bir xarid sessiyasida turli telefon (`intel_phone_mismatch`) yoki Telegram akkaunt (`intel_user_mismatch`) — medium signal, niqoblangan dalil bilan; xabar ichidagi kontaktlar ham solishtiriladi; tarix qatori endi niqoblangan telefon va @nomni ham saqlaydi.
- Sessiya o‘chirilganda undagi tekshiruvlar ham o‘chadi (server va qurilma); tasdiqlash oynasida soni ko‘rsatiladi. Avval ular bazada osilib qolardi.
- T27: begona sessiyaga GET/notes/decision/scan qo‘shish — mavjud bo‘lmagan sessiya bilan bir xil 404, eksportda begona ma’lumot yo‘q.
- Test barqarorligi: T15 e2e regex’i vaqt belgisidagi «450» ga tasodifan mos kelardi (`\\b450\\b`).

### MVP-012 — Prompt va guidance katalogi (PASS), T41 (PASS)
- `prompts/catalog.js`: o‘zgarmas versiyalar (1.0.0 asosiy, 1.1.0 — niqoblangan belgilar va «AI tasdiqladi» da’volari bo‘yicha ko‘rsatma), har biri sha256 xesh bilan; tasdiqlangan guidance (javob shablonlari, xavfsiz amallar).
- Reviewer tasdig‘i aynan matn xeshiga bog‘lanadi (`prompt_reviews`, migratsiya 013); matn o‘zgarsa tasdiq o‘z-o‘zidan yaroqsiz. Tasdiqsiz versiyani faollashtirib bo‘lmaydi (409), faol versiya tasdig‘ini bekor qilib bo‘lmaydi.
- Faol versiya `model_config_versions` da: mavjud rollback oldingi promptni qaytaradi; audit `ai.prompt.approve/revoke`, `ai.config`, `ai.rollback` (from→to). Provider faol prompt matnini oladi; `ai_runs` va javobda faol versiya yoziladi.
- Admin panel: «Prompt versiyalari» (xesh, holat, tasdiqlash, faollashtirish). API prompt matnini bermaydi.

### MVP-020 — AI adversarial va privacy suite (PASS), T20 (PASS)
- **Maxfiylik tuzatishi:** OCR/chatdagi yashirin qiymatlar AI’ga niqoblanmasdan ketardi: zero-width/soft-hyphen, to‘liq kenglikdagi va arabcha raqamlar, NBSP, ikki qatorga bo‘lingan karta, `hxxps://…[.]…` va sxemasiz domenlar (`t.me/…`, `paymee-uz.top/pay`). `normalizeForPrivacy` endi redaksiya, server residual tekshiruvi va model matni tozalashdan oldin ishlaydi; segmentlarga bo‘lingan 4×4 karta server’da rad etiladi (narxlar karta deb olinmaydi).
- `tests/adversarial/suite.mjs`: 43 holat — A maxfiylik (12), B injection ma’lumot sifatida (9), C dushman model javobi (18), D fusion vakolati (4). CI darvozasi: `tests/unit/ai-adversarial.test.mjs`.
- Release generatsiya: `npm run ai:adversarial` → `CHECK-OUT-Progress/evidence/MVP-020/adversarial-report.{md,json}` (xato bo‘lsa exit 1).
- Tekshiruvlar: lint 0 · typecheck OK · unit 185/185 · e2e 56 · SINOV-60 FP 0 · audit 0.

## 2026-12-18 — Sessiya 3

### 0-bosqich
- `PLAT-E10` barqarorlashtirildi: interaktivlik `networkidle` dan keyin, natija o‘tkinchi 3,3 s toast o‘rniga switch holati va `localStorage` orqali tekshiriladi (20× parallel yugurishda 20/20).
- TRACK: `T12–T14`, `T16–T19`, `T21–T23`, `T25`, `T28–T31`, `T44` aniq test ID va dalil bilan PASS (`CHECK-OUT-Progress/evidence/SESSION3/unit-T-items.txt`); `T20` (OCR ichidagi injection) va `T41` (prompt versiyasi rollback) qamrovi yo‘qligi uchun TODO qoldi. `P13` PARTIAL ga tushirildi (UI MVP-038 bilan).
- Testlar: `T18` (observationdagi uydirma manba rad etiladi) va `T25` (umumiy kunlik limit, egress 0) tekshiruvlari qo‘shildi.
- Hujjatlar `77ee89a` holatiga moslandi (eski push 403 eslatmasi olib tashlandi).

### 1A — Risk Engine v1.1 (FP = 0 saqlangan)
- Qo‘shni gaplar oynasi: `.`/`!` bilan ajralgan ikki gapdagi bosim + oldindan to‘lov talabi bitta signal (`Вақт тугаяпти. Олдиндан пул юборинг.`).
- Sheva va Telegram shakllari: `hozi`, `xozir`, `kk`, `tashen`, `tashavorin`, `otkazvorin`, `kutyapman` va h.k.
- Ruscha qoliplar: `срочно`, `быстрее`, `переведите`, `скиньте`, `предоплата`, `отдам другому`, `сначала деньги`; inkor (`без предоплаты`, `не надо`), savol (`можно`, `когда`) va “при получении” himoyasi.
- Qisqa bank nomlari (`tbc`, `sqb`, `nbu`, `gov`, `bts`, `alif`, `cbu`) faqat butun token sifatida: `@tbc_support_uz`, `sqb-bonus.xyz` ushlanadi, `alifbo.uz` emas. Rasmiy ro‘yxatga Yandex, BTS, Uzpost (pochta.uz), Asaxiy, Alif, ZoodPay qo‘shildi.
- `levelOf`: 3+ `medium` yoki ball ≥ 65 → HIGH; fusion’da AI qo‘shgan signallar bu chegarani yolg‘iz o‘tolmaydi (AI-only maksimum CAUTION saqlandi).
- Formatlar: `5614` Uzcard, `8600.1234.…`/`8600/1234/…` kartalar (server `maskPan`, AI redaction va `prepareCard` ham), `+` siz o‘zbek telefonlari; yangi signallar `msg_fake_delivery`, `msg_tg_premium`, `msg_vote_scam` (faqat rasmiy bo‘lmagan havola bilan birga), uz/ru/en matnlari.
- SINOV-60: ishchi 36/36, nazorat 24/24 (avval 20/24), FP 0; kanal holatlari 24/24. Testlar: `tests/unit/risk-v11.test.mjs` (8, eski kodda 8/8 yiqiladi).

### 1B — On-premise AI qatlami (O‘RQ-547)
- `apps/api/services/ai-providers/onprem.js`: OpenAI-mos ichki server (vLLM/Ollama/SGLang), ichki host qoidasi, ixtiyoriy kalit, `json_object`/`strict`/`none` formatlari, tolerant JSON fallback parser.
- Rozilik: bulut uchun MVP-008 o‘zgarishsiz; on-premise uchun `consent: 'standing'` faqat `provider.local` bo‘lsa va hisobda `aiConsent: 'auto'` tanlangan bo‘lsa. Privacy Center’da “AI tahlilini avtomatik ishlatish” kaliti (faqat on-premise’da ko‘rinadi), natija ekranida popupsiz tahlil (uz/ru/en).
- Niqoblash: `parol: …` qiymati endi `[PASSWORD]` bilan almashtiriladi (avval qoldiq tekshiruv to‘xtatardi).
- Testlar: `tests/unit/onprem.test.mjs` (6): host qoidalari, parser, so‘rov shakli, rozilik farqi, niqoblashdan keyingi egress, server o‘chiq/band/noto‘g‘ri javobda lokal fallback.

### 2 — CHECK-OUT Pay v1 UI (MVP-038, MVP-035, MVP-037)
- `apps/web/app/views/pay.js`: `#/pay`, `#/pay/new`, `#/pay/join/<token>`, `#/pay/<id>`: taklif → bir martalik havola → ikkinchi hisob → `termsHash` rozilik → sandbox bank handoff → topshirish → parol bilan qabul → nizo/e’tiroz; bosqichlar, “pul band qilinmagan” ogohlantirishi (P13), “men to‘ladim” chek holatni o‘zgartirmasligi (P06). Bosh sahifada “Xavfsiz bitim” asosiy tugmasi (SCR-01). uz/ru/en.
- Admin → “Bitim nizolari”: taklif (qaytarish/chiqarish + sabab kodi), ikkinchi administrator tasdig‘i yoki rad etishi, versiya ziddiyati (409), o‘z taklifini tasdiqlash taqiqi. Tomon operator taklifiga pul chiqmasdan oldin e’tiroz bildira oladi (`POST /api/pay/v1/deals/:id/disputes/:did/appeal`).
- Tuzatildi (P24): provayder boshqa pul natijasini qaytarsa (refund so‘ralgan, “released” keldi) endi `REVIEW reconcile_mismatch`, avval yakun sifatida yozilardi. Tuzatildi (P30): faol bitimda hamkor bandining muddati tugashi reconciliation’da tekshiriladi → `REVIEW hold_expired`.
- Testlar: `tests/e2e/pay.spec.mjs` (2, ikki alohida hisob), `tests/e2e/pay-operator.spec.mjs` (1, ikki administrator), `tests/unit/pay-more.test.mjs` (8: P17, P21, P24, P25, P29, P30, P34, P36; P24/P30 eski kodda yiqiladi). P26–P28 Classic Telegram siyosati testlariga bog‘landi.

### 4 — QuickScan kontrakti va kengaytma (1-qism)
- **MVP-040 umumiy QuickScan kontrakti** (`packages/risk/quickscan.js`, `quickscan/1`): veb ilova, kengaytma va checker bitta funksiyadan foydalanadi. Bir xil matn → bir xil daraja, ball va signallar; sirtlar faqat reputatsiya so‘rovi bilan farqlanadi (`reputation: on/off/unavailable`). Matn va skrinshot saqlanmaydi (`stored: {image:false, text:false}`), tashqariga faqat minimallashtirilgan kalitlar chiqadi.
- Tuzatildi: kengaytma paneli faqat xabar tahlilini ko‘rsatardi, shuning uchun `paymee.uz` fishing havolasi bor xabarga “Belgi topilmadi” derdi, veb esa “Yuqori xavf”. Endi panelda umumiy daraja va topilgan belgilar ro‘yxati bor; daraja yuqori bo‘lsa “Belgi topilmadi” ko‘rsatilmaydi.
- **MVP-026** kengaytma e2e: haqiqiy MV3 build toza Microsoft Edge profilida — popup, panel natijasi, skrinshot OCR, OCR’ni bekor qilish, ikonka ruxsatisiz skan rad etilishi. Ruxsatlar: faqat `activeTab`, `scripting`, `sidePanel`, host ruxsati yo‘q.
- Testlar: `tests/unit/quickscan.test.mjs` (4; 88 fixture × 4 sirt), `tests/e2e/extension.spec.mjs` (4). To‘liq: unit 182/182, e2e 56/56, checker OK.
- **MVP-016** PASS: QR kod brauzerda `BarcodeDetector` bo‘lmasa (Windows Chrome) vendored **jsQR** (Apache-2.0, `vendor/jsqr/`) bilan qurilmada o‘qiladi; havola ochilmaydi, faqat tekshiriladi. Sintetik QR fixture generatori: `tests/fixtures/make-qr.mjs`. Testlar: `[QR-1]` unit, `[APK][MVP-016]` e2e (fishing QR → Yuqori xavf, sahifa o‘zgarmaydi).
- Ko‘chish: `YANGI-NOUTBUKDA-DAVOM.md` (boshqa kompyuterda davom ettirish yo‘riqnomasi), `MASTER-PROMPT-SESSIYA-3.md` (Sessiya 3+ master prompt).

### 3 — Lokal va ijtimoiy himoya (2-qism)
- **Obyekt egasi e’tirozi** (`report_objections`, migratsiya `012_objections_partners`): “Mening do‘konim/kartam/raqamim xato shikoyatga tushgan” formasi (`#/report`), bitta obyekt uchun bitta ochiq e’tiroz (409), moderator navbati (`/api/admin/objections`). Qabul qilinsa tasdiqlangan shikoyatlar MVP-022 dagi `reopen` orqali qayta ochiladi — signal darhol hisobdan chiqadi, audit izi bir xil.
- **Hamkorlar sahifasi** (`#/partners`, Checkout Shield): jonli vidjet (shu saytning `/api/scan`), REST API namunasi, hamkorlik arizasi (rozilik majburiy, karta raqami matnda maskalanadi, ro‘yxat faqat admin uchun).
- **Sodda rejim** (A30): yirik harflar, ballarsiz bitta karta (“To‘xtang — pul yubormang” / “Sotuvchidan so‘rang” / “Xavfli belgi ko‘rinmadi”), Web Speech orqali ovozli o‘qish — faqat qat’iy karta matni, xabardagi qiymatlar o‘qilmaydi. Batafsil tafsilot bir bosishda.
- **MVP-006** PASS: GitHub Actions `main` da 8 ta ketma-ket yashil yurish, Render staging HTTPS `/api/health` 200, begona origin 403 (`CHECK-OUT-Progress/evidence/MVP-006/ci-staging.txt`).
- TRACK: tashqi resurs talab qiladigan MVP-015, MVP-018/019, MVP-025, MVP-030/031, MVP-032 BLOCKED (sabab bilan).
- Testlar: `tests/unit/objections-partners.test.mjs` (2), `tests/e2e/extra.spec.mjs` (3). To‘liq: unit 178/178, e2e 52/52.

### 3 — Lokal himoya modullari (1-qism)
- **Soxta chek tekshiruvchisi** (`#/receipt`, `packages/receipt/receipt.js`): lokal OCR matnidan summa, sana/vaqt, tranzaksiya ID, karta oxirgi 4 raqami, xizmat va holatni ajratadi, kutilgan summa/karta bilan solishtiradi. Hech qachon “haqiqiy/xavfsiz” demaydi — eng yaxshi natija “Shubhali tahrir alomati topilmadi, lekin bank ilovasida tasdiqlang” (P06). EXIF yo‘qligi xato hisoblanmaydi.
- **APK va QR skaneri** (`#/apk`, `packages/apk/apk.js`): toza JS ZIP (central directory + `deflate-raw`) va Android Binary XML string-pool parser; `RECEIVE_SMS`, `READ_SMS`, `BIND_ACCESSIBILITY_SERVICE`, `REQUEST_INSTALL_PACKAGES`, `SYSTEM_ALERT_WINDOW` va boshqa xavfli ruxsatlar bo‘yicha daraja. QR — brauzer `BarcodeDetector` bilan lokal; havola ochilmaydi, faqat `analyseLink` bilan tekshiriladi (Windows Chrome’da qo‘llanmasa, aniq xabar).
- **“Aldanib qoldim” SOS yordamchisi** (`#/sos`): oflayn qadamlar (bloklash, bankka faqat rasmiy raqam, 102 / IIV, dalillar, boshqa pul yubormaslik), taymer, dalillar paketi — karta raqami avtomatik maskalanadi; chop etish/PDF va JSON yuklab olish. Telefon raqamlari o‘ylab topilmagan (faqat 102).
- Bosh sahifada “Qo‘shimcha himoya” bo‘limi; uz/ru/en.
- Testlar: `tests/unit/local-tools.test.mjs` (5; APK fixture haqiqiy AXML/ZIP baytlaridan yasaladi), `tests/e2e/tools.spec.mjs` (3).

## 2026-12-18 — Sessiya 2

### Qo‘shildi
- **MVP-003 demo/production ma’lumot chegarasi** (`apps/api/services/data-mode.js`): `CHECKOUT_DATA_MODE=demo|production` (standart `demo`, noto‘g‘ri qiymatda server to‘xtaydi).
  - Rejim `008_app_meta` migratsiyasidagi `app_meta.data_mode` ga muhrlanadi: demo bazasi production’da ochilmaydi va aksincha; muhrsiz eski baza production’da faqat demo ma’lumotsiz bo‘lsa qabul qilinadi.
  - Production’da DemoFixtures yuklanmaydi, o‘qilmaydi (qo‘lda qo‘yilgan qator ham), qo‘shib/yoqib bo‘lmaydi (409 `demo_disabled`); `demo` belgili tarix yozuvi 422 `demo_in_production`; `/api/demo/*` va Classic bitimlar 403.
  - `/api/health` va `/api/config` `dataMode` qaytaradi; web ilova production’da demo kirishlarini yashiradi, `#/demo` yopiqligini aytadi (uz/ru/en).
  - Testlar: `tests/unit/data-mode.test.mjs` (6), `tests/e2e/data-mode.spec.mjs` (2). Tuzatishsiz 2 test yiqiladi (`CHECK-OUT-Progress/evidence/MVP-003/before-fix.txt`).
- `tools/e2e.mjs` endi production rejimidagi ikkinchi serverni ham ko‘taradi (`PROD_BASE_URL`).
- Dockerfile va `.env.example`: `CHECKOUT_DATA_MODE`; `docs/DEPLOY.md` — rejimlar jadvali.
- **MVP-022 shikoyat moderatsiyasi va anti-abuse** (`apps/api/services/community.js`, `009_moderation`):
  - holatlar: pending → review → approved/rejected → appealed/expired; har o‘tish `moderation_actions` jurnaliga yoziladi (`GET /api/admin/reports/{id}/history`);
  - dublikat: bir muallif bir obyektga faqat bitta ochiq shikoyat (hisob — id, anonim — tuzlangan IP xeshi), 409 `report_duplicate`;
  - “bir muallif — bir ovoz”: hamjamiyat signali `COUNT(DISTINCT reporterKey)`;
  - parallel moderatsiya: `expectedVersion` + shartli UPDATE — ikki moderatordan faqat bittasi yakunlaydi, ikkinchisi 409 `report_conflict`;
  - apellyatsiya: muallif rad etilgan shikoyatga 30 kun ichida bir marta (`POST /api/me/reports/{id}/appeal`); uni birinchi qaror bergan emas, boshqa moderator hal qiladi; tasdiqlangan shikoyat e’tiroz bo‘yicha sabab bilan qayta ochiladi (signal darhol qayta hisoblanadi);
  - muddati: 30 kun ko‘rilmagan va 365 kunlik tasdiqlangan shikoyatlar `expired` bo‘ladi (start + 10 daqiqalik tozalash);
  - moderatorga ishoralar: qayta ishlatilgan dalil, bir kunda ko‘p shikoyat (`burst`), shu obyektga boshqa shikoyatlar soni — ommaga ko‘rinmaydi;
  - UI: “Shikoyatlarim”da apellyatsiya formasi, dublikat xabari (uz/ru/en); admin panelda versiyali qaror, “Qayta ochish”, ishoralar, “Muddati o‘tdi” bo‘limi.
  - Testlar: `tests/unit/moderation.test.mjs` (8, tuzatishsiz 8/8 yiqiladi), `tests/e2e/moderation.spec.mjs` (1).
- **MVP-024 hisobni tiklash va maxfiylik markazi**:
  - bir martalik tiklash kodlari (`010_recovery`): 8 ta kod, parolni qayta tekshirib yaratiladi, faqat bir marta ko‘rsatiladi, serverda faqat SHA-256; yangi to‘plam eskisini bekor qiladi;
  - `POST /api/auth/recover`: login + kod (+ MFA yoqilgan bo‘lsa TOTP) → yangi parol, barcha sessiyalar yopiladi, kod kuyadi; noto‘g‘ri urinishlar login bilan bir xil bloklashga hisoblanadi; parallel ikki urinishdan bittasi o‘tadi; `account.recovered` auditda;
  - Maxfiylik markazida “AI tahlilini taklif qilish” (`aiConsent: ask|never`) va ulangan provider/model/prompt ma’lumoti; `never` serverda ham majburiy (403 `ai_disabled_by_user`, egress 0), natija ekranida AI taklifi ko‘rsatilmaydi;
  - eksportga tiklash kodlari holati (kodlarning o‘zi emas) qo‘shildi; hisob o‘chirilsa kodlar ham o‘chadi;
  - UI: “Parolni unutdingizmi?” → `#/auth/recover`, hisob sahifasida “Tiklash kodlari” kartasi (uz/ru/en); “Nima yig‘ilmaydi” matni AI roziligini to‘g‘ri aks ettiradi.
  - Testlar: `tests/unit/recovery.test.mjs` (6, tuzatishsiz 6/6 yiqiladi), `tests/e2e/recovery.spec.mjs` (1).
- **Admin panel → AI** (SCR-14): holat, provider/model/prompt, kill switch, limitlar, oldingi versiyaga qaytarish va 7 kunlik metrika (`/api/admin/ai/*`). E2E: `tests/e2e/admin-ai.spec.mjs`; `tools/e2e.mjs` endi tasodifiy parolli `e2e_moderator` va `e2e_admin` hisoblarini yaratadi.
- **M15 CHECK-OUT Pay v1 — backend yadrosi (sandbox)** (`apps/api/services/pay/`, `011_pay`):
  - alohida `pay_*` jadvallar (Classic demo jadvallariga tegilmaydi); summa `amountMinor` butun son, faqat UZS;
  - MVP-033: sotuvchi taklifi, bir martalik va muddatli taklif havolasi, ikki alohida hisob (bir hisob ikki tomon bo‘lolmaydi), `termsHash` + versiyaga rozilik, shart o‘zgarsa ikkala rozilik bekor, taklif muddati;
  - MVP-034: `SimPayProvider` — konseptual PaymentProvider porti (intent/getStatus/release/refund/cancelHold/verifyEvent), idempotent kalitlar, HMAC-imzolangan eventlar, `down`/`lost` nosozlik simulyatsiyasi;
  - MVP-035/036: pul holati faqat provider’dan (imzolangan, dedup qilingan webhook yoki status so‘rovi); outbox yozuvi va holat bitta tranzaksiyada; bitimda bitta yakuniy pul amali (DB partial unique index); javob yo‘qolsa `RECONCILING` va shu kalit bilan tiklash, restartda ham; terminal holat orqaga qaytmaydi; hold oynalarni qoplamasa `REVIEW`; xaridor qabulida parol qayta so‘raladi; nizo chiqimni to‘xtatadi; sotuvchi topshira olmasa band bekor;
  - MVP-037 (API): `/api/admin/pay/v1/disputes` — taklif va ikkinchi, boshqa admin tasdig‘i, versiya, audit;
  - production ma’lumot rejimida Pay yopiq (403 `pay_sandbox_only`), real pul rejimi yopiq;
  - Testlar: `tests/unit/pay.test.mjs` — 10 test, P01–P16, P18–P20, P22, P23, P31–P33, P35.

## 2026-12-18 — Sessiya 1

### Tuzatildi
- **Unit testlar Node 22 da umuman ishlamas edi.** `npm test` `tests/unit/` papkasini modul deb ochishga urinardi. Skript `"tests/unit/*.test.mjs"` glob’iga o‘tkazildi.
- **19 ta test SQLite xatosi bilan yiqilardi** (`Provided value cannot be bound to SQLite parameter 8`): `Engine.audit()` `undefined` qiymat uzatardi. Endi `null` ga aylantiriladi (`apps/api/engine.js`).
- **MVP-001 (P0): shikoyat API’si to‘liq karta raqamini saqlardi.** `targetDisplay` mijozdan kelgan qiymatni deyarli o‘zgarishsiz saqlardi. Endi:
  - yagona server siyosati `apps/api/services/privacy.js` (`maskPan`, `safeCardDisplay`, `containsFullPan`);
  - shikoyat (targetDisplay, description, evidence), tarix xulosasi, xarid sessiyasi nomi va foydalanuvchi ismi maskalanadi;
  - javob, eksport va moderator paneli chiqishda ham qayta maskalanadi;
  - `005_mask_pan` migratsiyasi eski yozuvlarni (reports, scans, session_events, audit_logs) qayta maskalaydi;
  - shikoyat tavsifi 140 belgida jim kesilmaydi (500 gacha saqlanadi).

### Qo‘shildi
- `tests/unit/privacy-pan.test.mjs` — 3 ta regressiya testi (avval yiqildi, tuzatishdan keyin o‘tdi).
- `CHECK-OUT-Progress/` — ishchi reyestr (193 ID), NEXT.md, dalillar.
- `PROJECT_PROGRESS.md`, `NEXT_STEPS.md`, `CHANGELOG.md`.

### Qo‘shildi (sessiya 1, davomi)
- **AI Gateway** (MVP-007/008/009/011/013/014/023): `packages/ai-contract`, `packages/risk/fusion.js`, `apps/api/services/ai-analysis.js`, mock va OpenAI-mos provider, `/api/ai/status`, `/api/ai/analyse`, `/api/admin/ai/{config,rollback,metrics}`, `006_ai` migratsiyasi; natija ekranida rozilik + niqoblangan preview + birlashtirilgan daraja (uz/ru/en).
- **MFA** (MVP-004): TOTP (RFC 6238), AES-GCM bilan shifrlangan kalit, replay himoyasi, xodimlar uchun MFA sessiyasi, “boshqa qurilmalardan chiqish”, `007_mfa`; xavfsiz admin bootstrap.
- **CI**: `.github/workflows/ci.yml` (lint, typecheck, build, unit, evaluate, E2E Chrome, Docker health).
- **Qamrov auditi**: `tools/coverage-audit.mjs`, `npm run audit:coverage`, 19 ekran quyi yozuvlari.

### Tuzatildi (sessiya 1, davomi)
- `npm run evaluate` endi repo ichidagi `CHECK-OUT-Claude-Code/fixtures/SINOV-60.json` dan foydalanadi.
- `npm run test:checker` avval checker’ni yig‘adi.
- `npm run package`: butun API, paketlar va promptlar ZIP’ga kiradi; Linux’da `unzip` bilan tekshiriladi (smoke 14/14).
- Dockerfile `prompts/` ni ham ko‘chiradi.
