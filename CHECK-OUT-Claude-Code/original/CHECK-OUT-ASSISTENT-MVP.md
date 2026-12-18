# CHECK-OUT Quick Assist

## Chrome/Edge brauzer kengaytmasi va Windows universal tezkor assistenti

**Maqom** — CHECK-OUT MVP 2.0 ning asosiy funksiyasi.  
**Dizayn tamoyili** — ekranning chetida ikki tugma, bir bosishda skan, shu yerda natija.  
[Master-reja](CHECK-OUT-AI-MVP-MASTER.md) · [Xavfsiz bitim](CHECK-OUT-PAY-MVP.md)

## 1. Mahsulot g‘oyasi

Foydalanuvchi Telegram Desktop’da sotuvchi bilan yozishayotganda, Chrome yoki Edge’da to‘lov sahifasini ko‘rganda, elektron pochta yoki PDF fayldagi shubhali ma’lumotni o‘qiganda CHECK-OUT’ni alohida web sahifada ochib o‘tirishi shart bo‘lmaydi. Ekranning o‘ng yoki chap chetida turgan kichik ikki tugmali assistentdan foydalanadi.

Brauzer varianti faol web tabdagi ma’lumotni skanerlaydi. Windows varianti odatiy desktop ilovalari oynalari ustida yuradigan native assistent bo‘ladi va foydalanuvchi tanlagan faol oyna yoki ekran qismini skanerlaydi. Ikkalasi ham bitta Risk Engine, lokal OCR, AI tahlil kontrakti va CHECK-OUT Pay oqimlariga tayangan holda ishlaydi.

## 2. Hozirgi kod va yangi ishlar

| Qism | Hozir mavjud | Yetkaziladigan natija |
|---|---|---|
| `apps/extension/edge.js` | Shisha effektli chet menyusi, ikkita tugma, Shadow DOM va clik UX | Ruxsatli tabda Quick Scan bir bosishda real capture va mini natija oqimiga ulanadi |
| `apps/extension/manifest.json` | Manifest V3, `sidePanel`, `activeTab`, `scripting` | Chrome hamda Edge uchun release manifest, kerakli commands va tasdiqlangan permission set |
| `apps/extension/scan-guard.js` | Bir martalik tab/window/URL/navigation token va captureVisibleTab | Tezkor skan, bir martalik grant saqlanishi, overlay yashirish, DOM OCR va privacy integration |
| `packages/ocr/`, `packages/risk/` | Mahalliy OCR va tahlil | Umumiy QuickScan pipeline, ayni fixture barcha clientlarda bir xil lokal signalga ega |
| `android/src/uz/checkout/overlay/` | Android native prototip | Mobil tarqatishda keyingi imkoniyat; Windows native qismi alohida ishlab chiqiladi |
| Windows native client | Joriy GitHub commit’da Windows desktop overlay kodi topilmadi | `apps/windows/` ichida native Windows shell, screen capture, tray, hotkey, OCR va AI result panel |

Haqiqiy Chrome kengaytma orqali skan hali to‘liq tekshirilmagan. Windows qismi yangidan qo‘shiladi. Ushbu hujjat reja va texnik kontrakt bo‘lib, yangi kod yaratishdan oldingi topshiriqdir.

## 3. Dizayn va ikki tugmaning funksiyalari

### 3.1. Yopiq holat

Ekranning chetida kichik, yarim shaffof CHECK-OUT brand belgisi. Default o‘ng chet, vertikal markaz. Uni ushlab surish, chap/o‘ng tomonga ko‘chirish, pozitsiyani saqlash mumkin. Tugma ustiga kursor kelganda yoki bosilganda ikkita amal ochiladi.

```text
                                         ┌─────────┐
                                         │  SCAN   │  Tezkor tekshiruv
     TELEGRAM / CHROME / WORD / PDF       ├─────────┤
          faol dastur oynasi             │ ASSIST  │  CHECK-OUT paneli
                                         └─────────┘
```

### 3.2. Tugma 1 — SCAN (Tezkor tekshiruv)

- Ikonka skaner burchaklari yoki linza. Tooltip «Ekranni tekshirish».
- Bosilganda joriy tekshiriladigan target tasdiqlanadi. Ruxsat mavjud bo‘lsa skrinshot olish avtomatik boshlanadi.
- Overlay capture’dan vaqtincha chiqariladi yoki yashiriladi. Target almashmaganini tekshirish capture’dan oldin va keyin bajariladi.
- Birinchi kadr tasvir sifatida olinib, lokal OCR va entity extraction avtomatik ishga tushadi.
- Mahalliy Risk Engine birinchi mini natijani ko‘rsatadi. AI xizmatiga yuborish uchun faqat niqoblangan preview va foydalanuvchi roziligi ishlatiladi.
- Foydalanuvchi qisqa dalillarni ko‘radi, kesimni tahrirlaydi yoki batafsil panelga o‘tadi. Kerak bo‘lsa qayta skan uchun yana tugmani bosadi.

### 3.3. Tugma 2 — ASSIST (CHECK-OUT’ni ochish)

- Ikonka CHECK-OUT qalqoni/brand belgisi. Tooltip «Assistentni ochish».
- Katta side/overlay panelini ochadi. Bunda qo‘lda matn yoki havola, ekrandan soha tanlash, skrinshot tahlili, tarix, AI izoh, xavfsiz javob qoralamasi va CHECK-OUT Pay bitimi mavjud.
- Keyingi «Xavfsiz bitim yaratish» amali orqali foydalanuvchi joriy xavf tekshiruvini yangi bitimga dalil sifatida, ruxsat etilgan minimallashtirilgan shaklda qo‘shishi mumkin.

Qolgan konfiguratsiya — pozitsiya, shaffoflik, til, mavzu, hotkey, autostart, ovoz, vaqtincha yashirish yoki chiqish — ASSIST paneli va system tray menyusida. Asosiy oynada faqat ikki amal qoladi.

### 3.4. Mini natija paneli

```text
┌───────────────────────────────────┐
│ CHECK-OUT   YUQORI XAVF            │
│                                   │
│ • Oldindan pul talab qilinmoqda    │
│ • Tasdiqlash kodi so‘ralgan        │
│                                   │
│ Tavsiya: kodni bermang, shartni     │
│ rasmiy kanal orqali tekshiring.     │
│                                   │
│ AI: kontekst tahlili yakunlandi    │
│ [Batafsil]      [Xavfsiz bitim]    │
└───────────────────────────────────┘
```

LOW, CAUTION/HIGH va UNKNOWN uchun bir xil tartib, farqli ikonka va matnli holat. Har statusda «qaysi dalil», «qaysi manba» va «qaysi tekshiruv bajarilmadi» batafsil panelda mavjud. Mini panel ekran chetida qoladi, tekshirilayotgan dasturga klaviatura fokusini qaytarish yo‘li mavjud. Ekran o‘qigichga status `aria-live`/native accessibility event orqali yetkaziladi.

## 4. Umumiy Quick Scan oqimi

```mermaid
flowchart TD
  H[Scan tugmasi yoki hotkey] --> A{Ruxsat va target mavjudmi?}
  A -->|Ha| B[Overlay yashirish va targetni bloklash]
  A -->|Yo‘q| K[Ruxsat yoki qo‘lda kiritish]
  B --> C[Bir martalik screenshot]
  C --> D{Target o‘zgarmadimi?}
  D -->|Ha| E[Lokal OCR va QR]
  D -->|Yo‘q| K
  E --> F[Entity detection va redaction]
  F --> G[Lokal Risk Engine + mini natija]
  F --> I{AI roziligi va xavfsiz payload}
  I -->|Ha| J[AI Gateway: kontekstual observation]
  J --> L[Validator va fusion]
  G --> L
  I -->|AI o‘chiq| L
  L --> M[Dalil, tavsiya, mini/batafsil natija]
  M --> N[Xavfsiz bitim yaratish / saqlash / yopish]
```

Har bosqich cancel qilinadi, timeout/invalid OCR uchun tushunarli status qaytariladi. Bitta capture boshidan yakunigacha `captureId` bilan bog‘lanadi. Eski OCR yoki AI javobi yangi skan ekranini almashtirmaydi. Capture muvaffaqiyatli bo‘lsa ham matn topilmasligi mumkin, bunda «Matn aniqlanmadi» va region/manual input bo‘ladi. Bo‘sh tasvir xavfsiz deb baholanmaydi.

### 4.1. OCR va extraction

1. Tasvirni lokal xotirada o‘lcham/DPI bo‘yicha normalize qilish. Vaqtinchalik full-frame va crop bitmaplari.
2. Lokal Tesseract/WASM (`uzb`, `uzb_cyrl`, zaruratda rus/ingliz modellari) bilan OCR. Mavjud loyiha paketidan maksimal foydalanish, yangi tillarning hajmi/litsenziyasi va sifatini tekshirish.
3. Matn segmentlari, bounding box va confidence (OCR ishonch darajasi) qaytadi. Risk balli va OCR confidence ajratiladi.
4. URL, telefon, @username, karta nomzodi, summa, valyuta, OTP/PIN/CVV/parolga o‘xshash shaxsiy qiymatni ajratish. QR lokal decoder bo‘lsa, URL’ni ochishdan oldin tekshiruvga uzatish.
5. Topilgan muhim va past confidence raqam/havola uchun kichik tahrir tasdig‘i. Matnli risk signali dastlabki holatda ko‘rinishi mumkin, tekshirilmagan identifikator tashqi reputatsiya lookup’iga yuborilmaydi.
6. Raw rasm va tasdiqlanganidan ortiq xom matn xotiradan yo‘q qilinadi. User saqlashni tanlaganda faqat maskalangan natija metadata saqlanadi.

### 4.2. AI bilan birlashtirish

Preprocessor `[CARD]`, `[PHONE_1]`, `[OTP]`, `[PRIVATE_LINK]` kabi o‘zgarmas tokenlar bilan niqoblashni amalga oshiradi. AI provider faqat shu segmentlarni oladi. Original screenshot cloud modelga jo‘natilmaydi. Rag‘bat, shoshiltirish, bank nomi bilan imitatsiya, shart nomuvofiqligi, soxta to‘lov yoki OTP talabi kabi kontekstual observation validatsiya qilinadi.

AI izohi lokal natijani boyitadi. Qat’iy yuqori xavf signalini pasaytirish mumkin emas. AI offline yoki timeout bo‘lsa lokal natija va standart xavfsiz amal ishlaydi. Internet bor, AI roziligi berilgan va data handling gate bajarilgan bo‘lsa AI izohi qo‘shiladi.

## 5. Brauzer kengaytmasi (Chrome va Edge)

### 5.1. Texnik tuzilma

```text
apps/extension/
  manifest.json      MV3, minimal permissions va keyboard commands
  popup.js           toolbar action, grant va ikki harakat
  edge.js            sahifa chetidagi ikki tugmali Shadow DOM assistent
  worker.js          message routing, trusted grant, one-shot capture
  scan-guard.js      target binding va stale capture nazorati
  sidepanel.js       OCR/QuickScan natijasi va to‘liq assistent paneli
  quickscan.js       umumiy lokal pipeline adapteri (yangi)
```

- Mavjud `activeTab` permission saqlanadi, doimiy `<all_urls>` ruxsati talab qilinmaydi. Toolbar action yoki ruxsatli Chrome commands orqali yangi grant olinadi.
- Edge launcher aktyor sifatida faqat joriy ruxsatli sahifada ishlaydi. Grant tugagan yoki service worker state yo‘qolgan bo‘lsa yangi toolbar/hotkey chaqiruvi kerak. UI ruxsat eskirganini aniq ko‘rsatadi.
- `captureVisibleTab(windowId)` faol tab ko‘rinadigan qismini oladi. Browser routine ruxsat berilmagan ichki, shaxsiy yoki mahsulot siyosatiga mos kelmaydigan URL’larni avval rad etadi. Chrome API ayrim restricted URL’larni olishga imkon bersa ham CHECK-OUT default siyosati oddiy ruxsatli http/https sahifalar bilan chegaralangan. [Chrome `activeTab`](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab), [Chrome Capture API](https://developer.chrome.com/docs/extensions/reference/api/tabs#method-captureVisibleTab)
- Capture darhol asinxron bo‘ladi, overlay vaqtincha yashiriladi, bir marta screenshot, `used` grant yopiladi. Tab/URL/generation capture oldin va keyin solishtiriladi.
- Screenshot extension maxfiy sahifasi/offscreen context/sidepanelga ruxsatlangan kanal orqali uzatiladi. Content scriptga raw rasm yoki privileged API berilmaydi. `chrome.runtime` sender va document identity tekshiriladi.
- Mini natija sahifaning Shadow DOM ichida yoki xavfsiz extension panelda beriladi. Sahifa o‘zi yuborgan message ishonchli capture buyrug‘i hisoblanmaydi.

### 5.2. Brauzer foydalanuvchi oqimi

1. Kengaytma o‘rnatildi, foydalanuvchi tekshiriladigan tabda toolbar icon’ni bosadi. «Chetda ko‘rsatish» ruxsatli action orqali launcher paydo qiladi.
2. Tezkor skan bosilishi bilan bir martalik capture va OCR.
3. Agar lokal result tayyor bo‘lsa, mini kartada status. «Assistent» orqali batafsil dalil, AI rozilik, osongina xavfsiz bitim yaratish.
4. Keyingi sahifa yoki tab o‘zgarsa toolbar/hotkey orqali ruxsat yangilanadi. Chrome/Edge o‘rtasida Side Panel API mosligi sinovdan o‘tadi; mavjud bo‘lmagan holatda extension window/popup qo‘llanadi.

### 5.3. Release

Developer mode paket, toza Chrome va Edge profilida real qo‘lda capture, store uchun maxfiylik/permission tushuntirishi, dist checksum va offline rus/ingliz/OCR paket sinovi. Browser do‘koniga yuklash javobi va ruxsat ekspertizasi alohida kuzatiladi.

## 6. Windows universal assistent

### 6.1. Tavsiya etilgan texnik variant

MVP uchun **C# .NET Windows desktop shell (WPF yoki WinUI 3)** va Windows Graphics Capture interop tanlanadi. Native shell system tray, topmost overlay, monitor/DPI, foreground target va hotkey’ni boshqaradi. Joriy JavaScript Risk Engine va OCR modulini mahalliy, isolatsiyalangan WebView2 renderer yoki maxsus local worker bundle orqali qayta ishlatish rejalashtiriladi. Desktop app WebView2 texnik spike natijasida yakuniy tanlov qiladi.

```text
apps/windows/
  Checkout.Desktop/        native app shell
  CaptureService/          WGC window/monitor target, one-shot frame
  Overlay/                 topmost 2-button, result card, focus management
  TrayAndHotkeys/          user controls, hide, stop, exit, settings
  LocalAnalysisBridge/     message schema + local JS/OCR worker
  ClientAuth/              web/desktop secure sign-in handoff (ixtiyoriy)
  Packaging/               signed/prototype installer, portable, uninstall
  Tests/                   capture target, lifecycle, permissions, DPI, egress
```

WebView2 tanlansa faqat lokal bundle/origin ruxsat etiladi, arbitrary file yoki internet navigation o‘chiriladi. Native bridge `captureId`, frame bytes va maskalangan scan result uchun qat’iy schema bilan cheklanadi. Web kontentga shell command, registry, file browsing, process token yoki to‘lov vakolati berilmaydi. Xom frame IPC orqali faqat mahalliy trusted process’larda almashadi va ishlov tugagach dispose qilinadi. Desktop hisob bilan web xizmatga ulanish tizim brauzeri orqali short-lived code handoff tarzida qilinadi, password/OTP capture-assistent ichida olinmaydi.

### 6.2. Always-on-top va system tray

- Monitor chetida non-activating, always-on-top floating window. Qisqa panel focusni keraksiz egallamaydi, klaviaturadan boshqarish mavjud.
- Position monitor id/DPI bo‘yicha saqlanadi. Monitor uzilsa visible monitor chetiga ko‘chadi. Oyna ichida maxfiy natija ko‘rsatish o‘chirilishi mumkin.
- Tray menyusi — Assistni ochish, tezkor skan, overlay yashirish, vaqtincha to‘xtatish, autostart opt-in, hotkey sozlash va Chiqish.
- Global hotkey default misoli `Ctrl+Alt+S` (scan), `Ctrl+Alt+A` (assistni ochish). Konflikt aniqlansa foydalanuvchi yangi kombinatsiya tanlaydi. Global hotkey uchun umumiy keyboard logging qilinmaydi, faqat `RegisterHotKey` kabi OS chaqiruvi ishlatiladi va chiqishda unregister qilinadi.
- Fullscreen topmost o‘yinlar, maxsus grafik/compositor, boshqa topmost yoki protected oynalarda overlay ko‘rinmasligi mumkin. Global hotkey yoki tray orqali ochish fallback. Protected desktop atrofidan ruxsatsiz o‘tishga urinish qilinmaydi.

### 6.3. Windows capture rejimlari

| Mode | Xatti-harakat |
|---|---|
| Faol oyna (default) | SCAN trigger’dan avvalgi faol foydalanuvchi ilovasini aniqlaydi. HWND/token va window identity snapshot, WGC single-window capture, birinchi yaroqli frame’dan so‘ng capture sessiyasi yopiladi |
| Region | ASSIST’dan foydalanuvchi monitor/sohani tanlaydi, select overlay kamida bir kadr uchun capture listdan chiqishi tekshiriladi |
| Monitor | Maxsus foydalanuvchi tanlovi/OS picker bilan tanlangan monitor. Qo‘shimcha preview, privacy va maxfiylik tekshiruvi |
| Manual | Clipboard’dagi foydalanuvchi tanlagan matn yoki rasm, fayl picker. Capture API ishlamasa fallback |

Microsoft Windows Graphics Capture API Windows ilova oynasi va monitoridan frame olish, system `GraphicsCapturePicker` orqali tanlash va capture notification ko‘rsatishni qo‘llab-quvvatlaydi. Desktop interop `CreateForWindow` bitta HWND’ni target qilishi mumkin. Ishlashdan oldin `GraphicsCaptureSession.IsSupported()` chaqiruvi, OS/device va capture natijasi tekshiriladi. [Windows Graphics Capture](https://learn.microsoft.com/en-us/windows/apps/develop/media-authoring-processing/screen-capture), [CreateForWindow](https://learn.microsoft.com/windows/win32/api/windows.graphics.capture.interop/nf-windows-graphics-capture-interop-igraphicscaptureiteminterop-createforwindow).

Overlayning o‘zini skrinshotga qo‘shmaslik uchun capture oldidan vaqtincha yashirish va yangi frame kutish. O‘zining top-level overlay oynasiga mos bo‘lgan tizimlarda `WDA_EXCLUDEFROMCAPTURE` imkoniyati ham tekshiriladi. Ushbu API’ning xatti-harakati Windows versiyasi va compositor’ga bog‘liq bo‘lgani uchun u yagona security himoyasi vazifasini bajarmaydi. [SetWindowDisplayAffinity hujjati](https://learn.microsoft.com/windows/win32/api/winuser/nf-winuser-setwindowdisplayaffinity)

### 6.4. Capture lifecycle

```text
IDLE → TARGET_SELECTED → CAPTURING → OCR → LOCAL_RESULT
                              └────→ ERROR/CANCELLED
LOCAL_RESULT → AI_PREVIEW → AI_PENDING → COMBINED_RESULT
                                    └→ LOCAL_RESULT (fallback)
COMBINED_RESULT → DISPOSE_FRAME → IDLE
```

Target oyna SCAN bosilishidan oldin olinadi. Non-activating launcher yoki global hotkey yordamida fokus o‘zgarishi nazorat qilinadi. HWND/PID, process identity va oyna bounds skan vaqtida tekshiriladi. Windows qulfga o‘tishi, session disconnect, window close, target o‘zgarishi yoki capture error yuz bersa sessiya abort qilinadi. Har capture uchun tasvir xotirasi, frame pool, GPU resource va worker cancellation release qilinadi.

Windows komponenti administrator privilegiyasini standartda so‘ramaydi. UAC dialoglari, login ekrani, credential manager va operatsion tizim himoyalagan oynalar uchun mahsulot siyosati capture’ingizni to‘xtatadi. Qora yoki bo‘sh tasvir, DRM/protected content, screen sharing restriction yoki hardware incompatibility xavfsiz baholash sifatida talqin qilinmaydi.

## 7. Umumiy skan strukturasining kontrakti

```ts
interface QuickScanRequest {
  captureId: string;
  client: 'pwa' | 'extension' | 'windows';
  sourceKind: 'active_tab' | 'active_window' | 'region' | 'manual';
  locale: 'uz' | 'ru' | 'en';
  startedAt: number;
  localImage: Uint8Array; // only in memory on device
}

interface QuickScanResult {
  captureId: string;
  status: 'ok' | 'partial' | 'invalid' | 'cancelled' | 'unavailable';
  level: 'high' | 'caution' | 'low' | 'unknown';
  evidence: MaskedEvidence[];
  entities: MaskedEntity[];
  sourceStatus: SourceStatus[];
  aiStatus: 'disabled' | 'pending' | 'completed' | 'fallback';
  recommendations: string[];
}
```

Umumiy kontrakt konseptual. Mavjud Risk Engine `ScanResult`, history va AI schema’laridan foydalanib mos tiplar yaratiladi. Native yoki extension client serverga raw `localImage` yubormasligi integration egress test bilan isbotlanadi.

## 8. Maxfiylik, xotira va avtomatik capture chegarasi

| Talab | Amalga oshirish |
|---|---|
| Foydalanuvchi nazorati | Har skan aniq bosish/hotkey/region tanlashdan boshlanadi. 24/7 background monitor yo‘q |
| Bir martalik screenshot | Birinchi frame olinganidan so‘ng capture session yopiladi, UI capture holati ko‘rsatiladi |
| Target minimallashtirish | Default faqat faol oyna/tab. Butun monitor foydalanuvchi alohida tanlaganda |
| Disk/clipboard | Screenshot doimiy disk fayliga yoki clipboard’ga yozilmaydi. Ixtiyoriy saqlash alohida foydalanuvchi amali |
| Local-only raw ma’lumot | Screenshot, OCR raw chat, bank input va private conversation device ichida qoladi |
| Auto-redaction | PAN/OTP/PIN/CVV/password/private URL andozalari + server filter. Noaniq maxfiy segmentda providerga jo‘natish to‘xtatiladi |
| Cloud AI roziligi | Har claim uchun imkoni bo‘lsa bir martalik preview/rozilik. Sozlama orqali oldindan berilgan scoped mode faqat tasdiqlangan privacy envelope ichida |
| History off | Default minimallashtirilgan saqlash, raw screenshot hech qachon track historyga kirmaydi |
| Stop va exit | System tray «To‘xtatish» va «Chiqish» current scan, hotkey va worker’ni tozalaydi |
| Autostart | Windows bilan birga start qilish tanlovi foydalanuvchi uchun opt-in |
| Presentation / screen share | Foydalanuvchi overlayni qisqa muddatga yashirishi yoki sensitive app exclude ro‘yxati yaratishi mumkin |

## 9. Ovoz bilan qisqa natija (P1)

«Natijani aytish» Windows’da mahalliy TTS orqali ham amalga oshirilishi mumkin. Default o‘chiq. User mini natijada «Ovozli o‘qish»ni tanlaganda, joriy til uchun mavjud tizim ovozi bilan faqat qisqa summary o‘qiladi: «Yuqori xavf. Xabarda tasdiqlash kodi so‘ralgan» kabi. O‘zbek ovozi mavjud bo‘lmasa matnli natija saqlanadi va mos TTS provider tanlovidan oldin maxfiylik va til sifati baholanadi. Maxfiy kod, karta raqami, shaxsiy matn va telefon ovoz chiqarib o‘qilmaydi.

## 10. Namoyish misollari

### Telegram Desktop demo

1. Telegram’dagi sintetik sotuvchi «Oldin to‘liq pul tashlang, keyin mahsulot yuboraman» deb yozadi.
2. Yon SCAN tugmasi bosiladi. Faol Telegram oynasidan bir screenshot olinadi.
3. OCR matnni ajratadi, Risk Engine oldindan to‘lov belgilarini topadi. AI roziligi bilan shoshiltirish va shart noaniqligini tushuntiradi.
4. Mini natijada «Ehtiyot bo‘ling» yoki dalilga mos xavf darajasi va aniq keyingi qadam.
5. «Xavfsiz bitim» orqali CHECK-OUT Pay taklifi yaratiladi. Demo hamkor orqali mablag‘ bandi va topshirish oqimi ko‘rsatiladi.

### Chrome to‘lov sahifasi demo

1. Sintetik phishing sahifa ochiq. Kengaytma ikki tugmasi ishga tushdi.
2. SCAN screenshot va ruxsatli tab URL’ni oladi. Local engine domen tuzilishi va OCR’dagi brand/contextni tekshiradi.
3. Ruxsatli reputation source ishlasa tegishli manba metadatasi ko‘rsatiladi. AI izohi dalil bilan qaytadi.
4. Natija shu sahifada mini kartadan tushuniladi. Foydalanuvchi ASSIST’ni ochib batafsil dalilni ko‘radi.

### Windows Word yoki PDF demo

Mahsulot to‘lovi yoki bank nomi bilan imzolanadigan PDF ochilgan. Windows SCAN/keyboard hotkey faollashtiriladi. Lokal OCR summa, telefon va shubhali talabni ajratadi. Mini natija hujjat oynasining chetida ko‘rsatiladi. PDF fayli cloud xizmatga yuborilmaydi.

## 11. QA — aniq sinov jadvali

| ID | Sinov | Qabul mezoni |
|---|---|---|
| A01 | Chrome/Edge install, toza profil | Toolbar va ASSIST panel ishlaydi |
| A02 | Faol tabda chet menyusi | Faqat ruxsat berilgan tabda ikki tugma |
| A03 | Brauzer SCAN, screenshot va OCR | Bir kadr, OCR + mini result |
| A04 | Tab skan oldin almashtirildi | Grant bekor, yangi target capture qilinmaydi |
| A05 | Capture davomida tab reload | Olingan image tashlanadi |
| A06 | Brauzer worker restart | Eski grant bilan capture rad |
| A07 | Permission rad/expired | Toolbar yoki qo‘lda input fallback |
| A08 | Protected/chrome internal URL | Mahsulot siyosatiga ko‘ra skan blok yoki qo‘lda kiritish |
| A09 | Sahifa scripti soxta click/message yubordi | Capture boshlanmaydi |
| A10 | Overlay tasvirga tushadimi | Screenshot natijasida UI cover yo‘q yoki crop/previewda tuzatiladi |
| A11 | Windows clean install, normal user | Admin privilegiyasiz asosiy funksiya, installer va stop |
| A12 | Windows overlay + tray | Ikki tugma, drag/position/hide/exit |
| A13 | Telegram Desktop active-window | Bir martalik capture va OCR |
| A14 | Word/PDF viewer | OCR va mini result, xom hujjat egress yo‘q |
| A15 | Windows Chrome/Edge oynasi | Native active-window capture |
| A16 | Hotkey konflikt | Aniq ogohlantirish va qayta sozlash |
| A17 | Overlay SCAN focus o‘zgarishi | Oldingi target bog‘lanadi, boshqa oyna olinmaydi |
| A18 | Monitor DPI 100/150/200%, mixed | Overlay, crop va bounding box mos |
| A19 | Ikki monitor, monitor uzilishi | Visible ekranga qaytadi, target to‘g‘ri |
| A20 | Fullscreen yoki boshqa topmost | Global hotkey yoki tray fallback |
| A21 | UAC, lock screen, protected content | Capture blok/abort, raw data yo‘q |
| A22 | Window minimize/close/resize | Capture lifecycle reset yoki qayta tanlash |
| A23 | Device lost / frame timeout | Dispose va tushunarli fallback |
| A24 | Ko‘rinadigan PAN/OTP/password | AI payload va loglarda raw qiymat yo‘q |
| A25 | OCR’da katta, xira va obfuscated chat | Confidence va confirm, noto‘g‘ri safe yakun yo‘q |
| A26 | AI timeout/rozilik rad | Lokal result, raw image egress 0 |
| A27 | Birinchi skanning AI javobi ikkinchisidan kech keldi | Yangi panel eskisi bilan almashtirilmaydi |
| A28 | Tray Stop/Exit va uninstall | Capture process, hotkey, autostart va worker tozalanadi |
| A29 | Windows 10/11 turli apparat | IsSupported check; qo‘llanmagan qurilma fallback |
| A30 | Ovoz o‘qish default/ochiq | Default jim; summary mahalliy TTS, maxfiy qiymat o‘qilmaydi |
| A31 | Web, extension va Windows bir fixture | Bir xil normalized input uchun lokal level/signal mos |
| A32 | Quick Assist’dan xavfsiz bitim ochish | Foydalanuvchi tasdiqlagan maskalangan kontekst, hech qanday avtomatik payment |

## 12. Ish rejasi

| Hafta | Bajariladigan ish | Natija |
|---|---|---|
| 1–2 | Mavjud MV3 audit, real Chrome/Edge smoke; native WGC va topmost texnik spike | Ikkala platformada bitta frame olish, OS ruxsati va target binding tasdiqlangan prototip |
| 3–4 | Umumiy QuickScan API, overlay ikki tugma, windows tray/hotkey, lokal OCR bridge | Skan → matn → mahalliy natija to‘liq yakunlanadi |
| 5–6 | OCR preprocessing, redaction, AI consent/gateway, mini result va cancel | Contextual AI lokal natijaga xavfsiz qo‘shiladi |
| 7–8 | Multimonitor/DPI, settings, history, CHECK-OUT Pay handoff, build/installer | Portable/installer prototype, extension release candidate |
| 9–10 | Real Windows 10/11, Telegram Desktop, Chrome/Edge, Office/PDF, protected/failure, accessibility | A01–A32 qabul protokoli |
| 11–12 | Xatolarni tuzatish, privacy/security review, release imzolash, tarqatish, demo | MVP assistent brauzer paketi va Windows o‘rnatish/portable paketi |

Native Windows capture/COM va C# desktop bo‘yicha alohida mutaxassis talab qilinishi mumkin. Uch kishilik jamoada Windows ishining hajmi va to‘lov hamkori integratsiyasi sabab 12 haftalik jadval texnik spike va resursga qarab qayta baholanadi. P0 funksiyalar qabul sinovlaridan o‘tishi reliz sharti bo‘lib qoladi.

### MVP uchun o‘lchanadigan maqsadlar

- Ruxsatli web/Windows oynasida target o‘zgarmaganda bir bosishda skan va lokal natija.
- Tiniq 1080p chat screenshot uchun OCR va lokal risk natijasining p95 ≤5–10 soniya, AI tahlili uchun p95 ≤8 soniya maqsadi. Real qurilmada alohida o‘lchash.
- Yon assistent ochilishi p95 ≤300 ms maqsadi, backdrop/animatsiya past GPU rejimida sog‘lom ishlashi.
- 10 ishtirokchi testida kamida 8 kishi ikki katta tugmaning vazifasini izohsiz tushunadi va bitta sintetik shubhali ma’lumotni skanerlay oladi.
- Raw screenshot tashqi tarmoqqa chiqish testlarida 0 aniqlangan hodisa. Maxfiy sentinel qiymatlar va stale capture sinovlari release gate.

**Yakuniy natija** — CHECK-OUT foydalanilayotgan dastur oynasidan chiqmasdan xavfni tekshirish, AI izohini olish va kerak bo‘lsa xavfsiz bitim yaratish imkonini beradigan ikki tugmali yordamchi sifatida ishlaydi. Browser va Windows platformalaridagi capture imkoniyatlari alohida tasdiqlangan, foydalanuvchi har bir skanni nazorat qiladi.

