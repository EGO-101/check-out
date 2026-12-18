# CHECK-OUT Pay

## Xavfsiz bitim — P2P uslubidagi ikki tomonli shartli to‘lov agenti

**Maqomi:** CHECK-OUT AI MVP 2.0 ning asosiy mahsulot moduli (P0).  
**Asosiy hujjat:** [CHECK-OUT AI + Pay master-rejasi](CHECK-OUT-AI-MVP-MASTER.md)  
**Boshlang‘ich kod:** [GitHub CHECK-OUT, `98114c7`](https://github.com/EGO-101/check-out/tree/98114c7).

## 1. Muammo va yechim

Xaridor tovarni olmasdan pul yuborishdan qo‘rqadi. Sotuvchi esa pul band qilinganiga ishonmasdan tovarni yoki xizmatni topshirishni xohlamaydi. CHECK-OUT Pay ikkala tomon uchun bitta raqamli bitim, o‘zgarmas shartlar, to‘lov holati va topshirish tasdig‘ini taqdim etadi.

**Mahsulot g‘oyasi:** odatiy P2P kabi sodda interfeys, lekin mablag‘ xarid sharti bajarilgach tasdiqlangan sotuvchiga yo‘naltiriladigan shartli to‘lov oqimi. Moliyaviy operatsiya litsenziyalangan va mazkur modelga yozma ruxsat bergan bank/to‘lov hamkori orqali bajariladi. CHECK-OUT bitim, risk, rozilik, status, dalil va nizo jarayonini boshqaradi.

MVP tekshiruvchi va to‘lov agentini bog‘laydi. Xavf tekshiruvi natijasidan «Xavfsiz bitim yaratish» tugmasi orqali narx va tomonlar bilan yangi bitim ochiladi. Manba tekshiruvlari shu bitimga biriktiriladi.

## 2. Foydalanuvchi uchun juda sodda oqim

### Misol: 300 000 so‘mlik quloqchin xaridi

1. **Bitim yaratish.** Sotuvchi mahsulot nomi, 300 000 so‘m narx, topshirish joyi/usuli va qabul muddatini kiritadi.
2. **Taklif qilish.** CHECK-OUT verifikatsiyalangan xaridor/sotuvchi uchun bitim havolasi yoki QR yaratadi. Ikkinchi tomon shartlarni ko‘radi, qabul qiladi.
3. **Tekshirish va mablag‘ni band qilish.** CHECK-OUT AI shart/yozishmadagi xavf alomatlarini ko‘rsatadi. Xaridor vakolatli hamkorning ruxsatli mobil to‘lov oqimiga o‘tadi va mablag‘ bandini tasdiqlaydi. Sotuvchi CHECK-OUT’dagi hamkor tasdiqlagan «300 000 so‘m band qilindi» holatini ko‘radi.
4. **Topshirish.** Sotuvchi quloqchinni beradi, xaridor uni tekshiradi. Xaridor ilovada «Mahsulotni qabul qildim»ni tasdiqlaydi va bitim shartlari asosida mablag‘ni chiqarish uchun rozilik beradi.
5. **Yakun.** Hamkor mablag‘ni tasdiqlangan sotuvchiga yo‘naltiradi. CHECK-OUT hamkorning yakuniy statusidan keyin ikki tomonga bitim cheki va vaqtini ko‘rsatadi.

| Vaziyat | Natija |
|---|---|
| Mahsulot yoki xizmat kelishuvga mos topshirildi va qabul qilindi | Mablag‘ shartga muvofiq sotuvchiga chiqariladi |
| Sotuvchi topshirmadi va qaytarish shartlari bajarildi | Hamkor bandni bekor qiladi yoki tegishli qaytarishni amalga oshiradi |
| Xaridor mahsulot shartga mos kelmasligini bildirdi | Nizo ochilib, hali jo‘natilmagan chiqim to‘xtatiladi. Dalillarni operator baholaydi |
| Hamkor statusi noaniq yoki band muddati tugamoqda | Tizim `REVIEW`/`RECONCILING` holatiga o‘tadi. Yakuniy pul holati aniqlanmaguncha soxta muvaffaqiyat ko‘rsatilmaydi |

MVP demo ssenariysida komissiya 0 so‘m qilinishi mumkin. Real komissiya, qaytarish, bank tariflari va pul chiqarish muddatlari bitim qabul qilinishidan oldin ikki tomonga aniq ko‘rsatiladi.

## 3. Birinchi ekrandagi funksiyalar

CHECK-OUT bosh sahifasida ikkita katta asosiy harakat:

- **Xavfni tekshirish** — chat, link, karta va boshqa risk tekshiruvlari.
- **Xavfsiz bitim** — yangi bitim yaratish yoki havola/QR orqali bitimga qo‘shilish.

Bitim ichida beshta asosiy ko‘rinish:

1. **Taklif** — mahsulot, narx, tomonlarning tasdiqlangan roli, topshirish usuli, komissiya va barcha muddatlar.
2. **To‘lov holati** — to‘lov hamkori, band qilingan summa, band vaqti, tugash muddati, chek reference. Karta ma’lumoti niqoblangan yoki provider tomonidan berilgan descriptor sifatida.
3. **Topshirish/Qabul qilish** — sotuvchi topshirishni boshlaydi, xaridor shartga mosligini tekshiradi va o‘z hisobidan qabul qiladi.
4. **Muammo/Nizo** — kategoriya va dalil, operator xabari, status va belgilangan muddat.
5. **Yakun** — chiqarildi, band bekor qilindi, qaytarildi yoki ko‘rib chiqilmoqda. Hamkor tasdiqlagan yakuniy summa, vaqt va raqam.

Ekran tepasida har ikki tomon bir xil timeline ko‘radi. Rangdan tashqari status yozuvi mavjud. **Band qilindi** va **Sotuvchiga chiqarildi** bir xil status sifatida ko‘rsatilmaydi. Sotuvchi soxta to‘lov skrinshotiga ishonishi shart bo‘lmaydi. Hamkor tasdig‘i platformaga kelgan bitim statusi orqali ko‘rinadi.

## 4. MVPda qamrov va topshirish siyosati

| Bitim turi | MVP qamrovi | Dalil va chiqarish sharti |
|---|---|---|
| Yuzma-yuz jismoniy mahsulot | Birinchi real pilot uchun nomzod, hamkor tasdig‘iga bog‘liq | Tasdiqlangan ikki tomon, xaridor mahsulotni tekshirgach rasmiy qabul tasdig‘i; nizo oynasi amaldagi shartga mos |
| Tovarni yetkazib berish | MVP demo/sandbox, katta pilotdan oldin kuryer integratsiyasi | Ishonchli tracking va qabul/status, xaridor e’tirozi imkoniyati; bitta tracking raqami mahsulot sifati uchun yetarli dalil bo‘lmaydi |
| Oddiy raqamli xizmat | Demo/sandbox, aniq va kuzatiladigan natija sharti | Oldindan kelishilgan deliverable, xaridor tasdig‘i, qayta ishlash/nizo sharti |
| Telegram kanalining egaligini o‘tkazish | Mavjud Classic simulyator asosidagi demo; ruxsatli API va shartnoma bilan tasdiqlanadigan alohida pilot | Aniq `channelId`, sotuvchining avval creator ekanligi, xaridor creator bo‘lishi, yangi kuzatuv, nizo oynasi, hamkor band statusi |
| Shaxsiy Telegram yoki boshqa shaxsiy akkaunt | MVP real to‘lov qamroviga kiritilmaydi | Eski telefon/email va tiklash huquqidan foydalanib hisob qaytarib olinishi mumkin. Barqaror egalikni tasdiqlovchi mexanizm va xizmat shartlari isboti talab qilinadi |

MVPda bitta bitim, bitta UZS summa va bitta tasdiqlangan oluvchi. Bo‘lib to‘lash, qisman chiqarish/refund, barter, kripto, hamyon balansi va valyuta konvertatsiyasi keyingi versiyada alohida kontrakt bilan loyihalanadi. Qo‘llab-quvvatlanadigan kategoriya va maksimal summa partner risk siyosati bilan belgilanadi. Noma’lum tovar yoki tasdiqlab bo‘lmaydigan xizmat uchun xavfsiz bitim imkoniyati ochilishidan oldin review kerak.

## 5. Mablag‘ni himoyalash mexanizmi

Bank yoki to‘lov hamkori ikki tomonli shartli savdo uchun maxsus modelni tasdiqlaydi.

| Model | Mexanizm | Qabul sharti |
|---|---|---|
| A — vakolatli escrow/shartli hisob | Xaridor mablag‘i hamkor nazoratidagi shartli hisobda, shart bajarilgach tasdiqlangan benefitsiarga o‘tadi | C2C savdo, mablag‘ saqlanishi, chiqarish, qaytarish, benefitsiar va nizo tartibi yozma tasdiqlangan |
| B — authorization hold + capture | Mablag‘ xaridor kartasida band qilinadi, tasdiqlangan shartdan keyin capture/settlement va hamkor tasdiqlagan seller settlement yuz beradi | Hamkor C2C yoki marketplace seller payout’ni, capture va band bekor qilishni shu modelda ruxsat berishi va yopiq/yakuniy statuslarni taqdim etishi |

Oddiy merchant hold texnik imkoniyati shaxslar o‘rtasida shartli hisob-kitob qilish va sotuvchiga payout berish huquqini o‘z-o‘zidan tasdiqlamaydi. Hamkor bunday imkoniyatni bermasa, CHECK-OUT Pay real pul rejimi o‘chiq qoladi va demo/sandbox xizmat qiladi. Platforma o‘zining shaxsiy kartasi yoki hisobiga foydalanuvchilardan mablag‘ qabul qilmaydi. Demo balansi haqiqiy mablag‘ sifatida ifodalanmaydi.

### 5.1. Hozirgi huquqiy va provider tekshiruvi

- Markaziy bankning 3759-son Nizomi 7–8-bandlarida P2P o‘tkazmalar ta’rifi va masofadan tasdiqlash talablari belgilangan. 2026-yil 16-noyabrdan amaldagi tahrirda veb-saytlar orqali P2P o‘tkazmaga yo‘l qo‘yilmaydi. Shu sabab ushbu modelda web/PWA taklif yaratish, risk va status uchun, real moliyaviy harakat esa hamkorning huquqiy tasdiqlangan mobil oqimiga handoff orqali bajariladi. [Nizomning amaldagi tahriri](https://lex.uz/uz/docs/8007760?ONDATE=16.11.2026+00)
- To‘lov xizmatlari va to‘lov tashkilotlari tartibi O‘RQ-578 qonuni va tegishli hujjatlar bilan belgilangan. Loyiha modeli, komissiya, role va ishtirokchilar majburiyati yurist va hamkor tomonidan tekshiriladi. [O‘RQ-578 — To‘lovlar va to‘lov tizimlari to‘g‘risida](https://lex.uz/docs/-4575786)
- Hamkor tanlashda Markaziy bankning joriy to‘lov tashkilotlari reyestri va uning litsenziya qamrovi tekshiriladi. [Markaziy bank reyestri](https://cbu.uz/uz/payment-systems/registers/payment-organizations/)
- Payme Business rasmiy texnik hujjatida hold, tasdiqlash va bekor qilish API imkoniyatlari ko‘rsatilgan. Hujjatda hold testiga va UZCARD/HUMO muddatlariga maxsus shartlar bor. Mazkur xizmatning CHECK-OUT C2C bitimi va seller settlement’i uchun yaroqliligi aniqlanmagan. U faqat hamkor nomzodi. [Payme Business hold hujjati](https://developer.help.paycom.uz/metody-subscribe-api/kholdirovanie/)

### 5.2. Hamkorga beriladigan aniq savollar

1. Jismoniy shaxs xaridor va jismoniy shaxs sotuvchi uchun shartli to‘lov mahsulotingiz bormi? Qaysi tovar toifalari va maksimal summa?
2. Mablag‘ bandi va capture/settlement/escrow mexanizmi qaysi yuridik subyekt tomonidan boshqariladi? Pul seller hisobiga qanday tushadi?
3. Pul kiritish, seller KYC va hisob egasi verifikatsiyasi, chiqim, qaytarish, nizo va chargeback huquqi kimga tegishli?
4. Hamkorning mobil ilova/deep link/SDK oqimida foydalanuvchini autentifikatsiya qilish talabi qanday? CHECK-OUT integratsiyasi uchun ruxsatli kanal qaysi?
5. Hold eng uzun va eng qisqa muddati qancha, ushbu muddatni uzaytirish mumkinmi, expire bo‘lsa avtomatik va qo‘lda holatlar qanday?
6. Status lookup, callback/webhook imzosi, event deduplication, replay, `merchantReference`, idempotency, transaction history va settlement reconciliation qanday ishlaydi?
7. Hold bekor qilish bilan capture’dan keyingi refund farqi, qaytarish muddati, komissiya va xato holatlar qanday?
8. Nizo paytida real bandni uzaytirish yoki xavfsiz saqlash imkoniyati bor-mi? Operator vakolati va SLA qanday?
9. Test/sandbox va nol mablag‘li integratsiya imkoniyati bormi? Sertifikatsiya, xavfsizlik auditi va pilot limitlari qanday?
10. Hamkor shartnomasi, tarif, maxfiylik, KYC/AML va shikoyatga javob berish majburiyatlari qanday bo‘ladi?

## 6. Rollar va ishonch qoidalari

| Rol | Vazifa va vakolati |
|---|---|
| Xaridor | Taklif qabul qilish, providerda to‘lovni tasdiqlash, tovarni tekshirish, qabul qilish, nizo ochish |
| Sotuvchi | Taklif/shartlarni tasdiqlash, haqiqiy band statusini ko‘rish, topshirishni qayd qilish, dalil berish, e’tiroz |
| CHECK-OUT AI | Risk izohi, shart ziddiyati, ehtiyotkor savol va dalil bo‘shliqlari, moderator uchun xulosa tavsiyasi |
| CHECK-OUT server | Rollar, immutable shartlar, state machine, payment intent, provider status, audit, timeline, idempotency |
| Vakolatli to‘lov hamkori | KYC/to‘lov autentifikatsiyasi, band, capture/chiqim, cancel/refund, yakuniy moliyaviy status |
| Nizo operatori | Dalillarni ko‘rib chiqish, ruxsatli sabab kodlari, qaror va audit. Oldindan belgilangan holatlarda ikkinchi tasdiqlovchi |

AI modeli hech qachon bank OTP, Telegram OTP, parol, PIN yoki xom karta raqamini talab qilmaydi. AI payment gateway kalitlariga, moliyaviy mutatsiya endpointlariga va operator rollariga ega bo‘lmaydi. Pul harakati qat’iy server qoidasi, tomonlarning tasdiqlashi va hamkor vakolati orqali bajariladi.

## 7. Holat mashinasi va pul oqimi

```mermaid
flowchart TD
    A[Taklif yaratildi] --> B[Ikki tomon shartlarni tasdiqladi]
    B --> C[Hamkor to‘lov tasdig‘i kutilmoqda]
    C -->|Xato yoki bekor| Z[Band qilinmagan / Bekor qilindi]
    C -->|Hamkor tasdiqladi| D[Mablag‘ band qilindi]
    D --> E[Topshirish kutilmoqda]
    E --> F[Topshirilgan, qabul va nizo oynasi]
    F -->|Shart bajarildi| G[Chiqim so‘raldi]
    G -->|Hamkor yakunni tasdiqladi| H[Mablag‘ chiqarildi]
    E -->|Topshirilmadi, qoida bajarildi| I[Qaytarish so‘raldi]
    I -->|Hamkor tasdiqladi| J[Band bekor / qaytarildi]
    E -->|Nizo| K[Nizo ko‘rib chiqilmoqda]
    F -->|Nizo| K
    K -->|Vakolatli qaror| G
    K -->|Vakolatli qaror| I
    G -->|Timeout yoki noma’lum| R[Reconciliation]
    I -->|Timeout yoki noma’lum| R
    R -->|Tasdiqlangan status| H
    R -->|Tasdiqlangan status| J
    R -->|Aniqlanmagan| K
```

### 7.1. Server statuslari VM

| Status | Biznes ma’nosi |
|---|---|
| `DRAFT`, `OFFERED` | Yangi shartlar, hali ikki tomon roziligi yo‘q |
| `AGREED` | Bir xil `termsHash`ga ikki alohida identity roziligi |
| `HOLD_PENDING` | Provider request yoki mobile handoff yuborilgan |
| `HELD` | Provider tasdiqlagan summa, currency, deal reference va expiry |
| `DELIVERY_PENDING` | Sotuvchi topshirish oynasida |
| `INSPECTION` | Topshirish dalili mavjud, xaridor tasdiqlashi/nizo kutilmoqda |
| `DISPUTED`, `REVIEW` | Shart, dalil, status yoki taraflar bo‘yicha aniqlik kerak |
| `RELEASE_PENDING` | Chiqim so‘rovi ruxsat etilgan va navbatga kiritilgan |
| `REFUND_PENDING` | Band bekor qilish yoki qaytarish ruxsat etilgan |
| `RECONCILING` | Provider operation natijasi noaniq, ayni key/reference orqali status tekshirilmoqda |
| `RELEASED` | Hamkor sotuvchiga yakuniy chiqarishni tasdiqladi |
| `REFUNDED` / `HOLD_CANCELLED` | Hamkor qaytarilgan yoki band bekor qilinganini tasdiqladi |
| `CANCELLED` | Band qilinmagan taklif yakunlandi yoki moliyaviy holat tasdiqlangan holda bekor qilindi |

Joriy `packages/deals/machine.js` Classic state machine’ini umumiy lifecycle va kategoriya bo‘yicha `DeliveryPolicy`ga ajratish kerak. Telegram ownership qoidasi alohida policy sifatida saqlanadi. Topshirish statusi dalilsiz frontend tugma bosish orqali mustaqil ravishda moliyaviy yakunni o‘zgartirmaydi.

### 7.2. TermsHash va uchta vaqt oynasi

Har bitimda summa `amountMinor` sifatida butun son, `currency=UZS`, buyerId, sellerId, kategoriya, mahsulot tavsifi, tekshirish mezoni, komissiya va feePayer, delivery deadline, inspection/dispute deadline, holdUntil, `termsVersion` va `termsHash` mavjud.

1. **Taklif muddati** — rozilik tugamaguncha band so‘rovi yaratilmaydi. Muddati tugasa yangi taklif kerak.
2. **Topshirish muddati** — sotuvchi shart bo‘yicha mahsulotni berishi kerak bo‘lgan davr.
3. **Tekshiruv va nizo muddati** — topshirilgan mahsulotni ko‘rib chiqish va muammo bildirish davri.

Hamkorning hold expiry vaqti ushbu barcha oyna va reconciliation buffer’ini qoplashi kerak. Yetarli bo‘lmasa bitim shartlarini yangilab ikki tomon qayta rozilik beradi yoki bitim oldindan rad etiladi. Hold tugashi haqidagi provider statusi doim tekshiriladi. Ichki taymer avtomatik «qaytarildi» deb belgilash vakolatiga ega bo‘lmaydi.

## 8. Nizoni boshqarish

Nizo ostida mahsulot kelmagan, sifati mos emas, shartdagi summa/rekvizit o‘zgargan, kanal egasi bo‘yicha ziddiyat, pul statusi chalkash yoki ikki tomon boshqa dalil taqdim etgan bo‘lishi mumkin.

1. Xaridor yoki sotuvchi nizo tugmasini bosadi va kategoriya tanlaydi. Vakolat va muddati serverda tekshiriladi.
2. Hali tashqi providerga jo‘natilmagan chiqim skan qilinadi va pauzaga olinadi. Chiqim yuborilgan bo‘lsa server reconciliation va operator review orqali holatni aniqlaydi.
3. Ikki tomon shaxsiy ma’lumotlardan tozalangan dalillarni beradi. AI mos kelmaslik va yetishmayotgan dalilni ajratishga yordam beradi.
4. Operator shartlar versiyasi, provider statusi, ikki tomon tasdig‘i, topshirish va vaqt dalillarini ko‘radi. Dalillar yetarli bo‘lmaganda qo‘shimcha so‘rov yuboradi.
5. Vakolatli operator reason code, izoh va zarur bo‘lsa ikkinchi tasdiq bilan hamkorning ruxsat etilgan amallaridan birini tanlaydi. Qaror pul harakati bilan birga auditlanadi.
6. Hamkor final statusidan keyin tomonlarga sabab, yakuniy summa va e’tiroz kanali ko‘rsatiladi.

Xaridor mahsulotni olgach asossiz nizo ochishi mumkin, sotuvchi ham topshirilmagan tovar uchun pul talab qilishi mumkin. Ikki tomon uchun bir xil kelishuv, o‘zgarmas dalillar, muvozanatli deadline, operator va appeal siyosati ishlaydi. Tomonning sukuti yoki yolg‘iz «topshirdim» belgisi avtomatik chiqarishga yetmaydi. Qo‘llab-quvvatlanadigan toifa, rasmiy topshirish isboti va oldindan kelishilgan tekshiruv qoidalari operator/seller himoyasini ta’minlaydi.

## 9. AI agentning bitimdagi roli

### Bitim boshlanishida

- Narx, avans, komissiya, mahsulot nomi va topshirish muddatlarini ajratib, yozishma bilan ziddiyatni topish.
- Ikki tomonning shartlarini sodda izohlash, xavf sababini dalil bilan ko‘rsatish.
- «Qaysi tovar? Qanday tekshirasiz? Qaysi manzil? Qachongacha?» kabi yetishmayotgan shartlarni so‘rash.
- Soxta to‘lov skrinshoti yoki boshqa to‘lovga chalg‘ituvchi chat belgilarini risk sifatida ko‘rsatish. Pul holati provider statusi asosida.

### Bitim davomida

- To‘lov rekviziti, summa, mahsulot sharti yoki topshirish joyi o‘zgarganini aniqlash.
- Xaridor va sotuvchiga keyingi xavfsiz amalning aniq tushuntirishi.
- Muddat kuzatuvi va foydalanuvchi ruxsat bergan notification. AI tizim vaqtini yoki hold expiry’ni o‘zgartira olmaydi.

### Nizo vaqtida

- Dalillardan non-binding xulosa, yetishmayotgan ma’lumot, ziddiyat va relevant shart ID’larini tavsiya qilish.
- Har observation valid evidence ID bilan bog‘lanadi. Modelga karta, OTP, verifikatsiya hujjati yoki raw bank rekvizitlarini yubormaslik.
- Operator dalil va real provider holatini alohida ko‘radi. Final moliyaviy qaror qat’iy qoidalar va inson operatorining vakolati orqali bajariladi.

## 10. Amalga oshirish texnik xaritasi

### 10.1. Mavjud kod rejasi

| Mavjud fayl/modul | O‘zgarish |
|---|---|
| `packages/deals/terms.js` | Versiyalangan immutable shartlar, ikki haqiqiy identity, delivery policy, fee va bounds |
| `packages/deals/machine.js` | Umumiy lifecycle va category-specific closure policy, expiry/review, terminal state invariant |
| `apps/api/engine.js` | Role asosida taklif, qabul, hold state, delivery proof, dispute/reconciliation/outbox |
| `apps/api/adapters.js` | Mavjud `PaymentAdapter`ni test double sifatida saqlash. Yangi `PaymentProvider` interfeysi va tasdiqlangan sandbox adapter |
| `apps/api/db.js` | Mavjud deals, consents, holds, observations, inbox, outbox, audit sxemasini migratsiya bilan kengaytirish |
| `apps/api/server.js` | Real hisobga bog‘langan deal endpoints, RBAC, CSRF, signed provider event, limits, bank status lookup |
| `apps/web/deal.js` | Classic demo saqlanadi; yangi PWA bitim UI umumiy backend contractga ulanadi |
| `apps/web/app/views/deals.js` | Taklif, QR, two-party visual status, delivery/acceptance, timeout va nizo |
| `apps/web/app/admin.js` | Nizo operatori queue, evidence checklist, reconciliation, release/refund gates |
| `tests/unit/deals.test.mjs`, `tests/unit/api.test.mjs`, `tests/e2e/web.spec.mjs` | Mavjud regressiya va yangi C2C ssenariylar |

### 10.2. Provider porti (konseptual kontrakt)

```ts
interface PaymentProvider {
  createPaymentIntent(terms: DealPaymentTerms, idempotencyKey: string): Promise<PaymentHandoff>;
  getStatus(providerRef: string): Promise<ProviderStatus>;
  release(providerRef: string, settlement: VerifiedRecipient, idempotencyKey: string): Promise<OperationStatus>;
  cancelHold(providerRef: string, idempotencyKey: string): Promise<OperationStatus>;
  refund(providerRef: string, idempotencyKey: string): Promise<OperationStatus>;
  verifyEvent(headers: Record<string, string>, rawBody: Uint8Array): VerifiedEvent | null;
}
```

Aniq metod, autentifikatsiya, operatsiya semantikasi va callback imzosi tanlangan provider shartnomasidan olinadi. Ba’zi provayderda seller settlement mustaqil bosqich bo‘lishi mumkin. Bunday holda yakuniy `RELEASED` statusi capture va seller settlement ikkalasi talabga muvofiq tasdiqlanganidan keyin beriladi.

### 10.3. Pul operatsiyalarining invariantlari

- `amountMinor` va currency integer/minor unit bilan saqlanadi. Narx, komissiya va oluvchi ID band qilingandan keyin o‘zgarmaydi.
- Payment intent, release, cancel/refund uchun barqaror idempotency key, provider transaction ID va biznes operation key mavjud.
- Bir bitim uchun qarama-qarshi ikkita pul yakuniga yo‘l qo‘yilmaydi. DB transaction, state version va outbox lease birga ishlaydi.
- Tashqi providerga so‘rov yuborishdan oldin outbox persistent saqlanadi. Response yo‘qolganida ayni idempotency key va provider status orqali reconciliation qilinadi.
- Webhook raw imzo, vaqt/replay siyosati, provider identity, dealId, reference, amount, currency va event dedup tekshiriladi. Takror event id yoki bir xil biznes amal yangi event id bilan kelganda qo‘sh chiqim bo‘lmaydi.
- Admin/AI tasdiqlangan seller recipient yoki refund yo‘nalishini o‘zgartira olmaydi. Qaytarish provayder shartlari bo‘yicha asl to‘lov manbasiga.
- Band, chiqarish, bank komissiyasi, qaytarish, settlement va reconciliation yozuvlari alohida statuslarda. Har kuni provider hisoboti bilan moslashtiriladi, nomuvofiqlik operator queue’ga tushadi.
- `RELEASED`, `REFUNDED` va `HOLD_CANCELLED` faqat provider yakuniy tasdig‘i bilan. Tashqi callback noaniq bo‘lsa foydalanuvchiga ko‘rib chiqish holati chiqadi. Muhim qism server qayta ishga tushgach tiklanadi.

### 10.4. API endpointlar (taklif)

| Endpoint | Amal |
|---|---|
| `POST /api/deals` | Tasdiqlangan role bilan taklif yaratish |
| `POST /api/deals/:id/invite` | Bir martalik, expiry’li QR/havola taklifi |
| `POST /api/deals/:id/accept` | Terms hash/versiya bilan rozilik |
| `POST /api/deals/:id/payment-intent` | Hamkorning ruxsatli mobil to‘lov oqimi uchun handoff |
| `GET /api/deals/:id/status` | Ishtirokchiga provider bilan moslashtirilgan status, deadline |
| `POST /api/deals/:id/delivery` | Seller dalili va topshirish, category policy |
| `POST /api/deals/:id/confirm-receipt` | Buyer qabul tasdig‘i, re-authentication |
| `POST /api/deals/:id/disputes` | Nizo ochish va dalil |
| `POST /api/deals/:id/disputes/:disputeId/evidence` | Ishtirokchi evidence, maxfiylik filtri |
| `GET /api/me/deals` | Ishtirokchi bitim tarixini ko‘rish |
| `POST /api/payment-provider/webhooks` | Provayder tasdiqlagan event, webhook auth |
| `GET /api/admin/disputes` | Operator nizo queue va dalil metadata |
| `POST /api/admin/disputes/:id/resolve` | Reason code, state version, ruxsat va kerakli dual approval |

## 11. Xavfsizlik va abuse nazorati

| Tahdid | Qarshi nazorat |
|---|---|
| Soxta chek tasviri yoki soxta SMS | Statusni hamkor serveridan tekshirish. OCR/AI xabarini moliyaviy isbot sifatida ishlatmaslik |
| Bitim havolasini boshqa shaxs ishlatishi | Bir martalik token, expiry, identity/role binding, qayta tasdiqlash, QR’da maxfiy ma’lumot yo‘q |
| Sotuvchi roli o‘zgartirilishi yoki oluvchi almashtirilishi | Verified recipient, termsHash va versiya, server ownership, step-up auth |
| Yolg‘on xaridor qabul tasdig‘i | Buyer hisobidan qayta autentifikatsiyalash, aniq bitim ID/summa, delivery policy |
| Seller yolg‘on dalili | Kategoriya bo‘yicha mustaqil tekshiruv va nizoni ochish imkoniyati |
| Buyer mahsulotni olib tasdiqlamasligi | Oldindan kelishilgan delivery/inspection window, dalil, operator va seller appeal |
| Parallel release/refund/dispute | Atomik state version, mutex/DB transaction va bitta outbox operation |
| Bank response yo‘qolishi | Idempotency va status lookup/reconciliation |
| Hold muddatida uzilish | Hold expiry, buffer va provider statusga asoslangan review |
| Karta/OTP o‘g‘irlanishi | Hamkor tasdiqlangan mobil autentifikatsiyasi, CHECK-OUT xom credential to‘plamaydi |
| Ichki operator suiiste’moli | RBAC, risk limit, dual approval, o‘zgarmas audit va alohida reconciliation roli |
| Sun’iy/real bitim aralashishi | Muhit bo‘yicha alohida provider credential, DB namespace va UI status |
| Prompt injection orqali AI pul chiqarishni talab qildi | AI’ga kulfli moliyaviy endpoint yoki secret berilmaydi. Sof observation kontrakti |

## 12. Qabul sinovlari

| ID | Ssenariy | Kutilgan natija |
|---|---|---|
| P01 | Xaridor va sotuvchi boshqa identitiy | Ikki rol alohida |
| P02 | Bir shaxs ikki tomon rolini egallashga urindi | Rad/review |
| P03 | Taklif havolasi ikki marta ishlatildi | Faqat ruxsat etilgan bitta qo‘shilish |
| P04 | Rozilikdan oldin karta/to‘lov boshlash | Rad |
| P05 | Shart yoki summa o‘zgardi | Eski consent yaroqsiz |
| P06 | Fake receipt screenshot | `HELD`ga o‘tmaydi |
| P07 | Bank app success qaytardi, server status yo‘q | `HOLD_PENDING`, tekshirish |
| P08 | To‘g‘ri provider held event | `HELD` bir marta |
| P09 | Noto‘g‘ri valuta/summa/reference | Review, pul harakati yo‘q |
| P10 | Soxta webhook imzosi | Rad va xavfsizlik log |
| P11 | Ayni webhook takror kelishi | Dedup, status bitta |
| P12 | Hold expiry shartlarni qoplamadi | Band tasdiqlanmaydi yoki review |
| P13 | Sotuvchi pul band qilinmasdan topshirishni talab qildi | UI band yo‘qligini ko‘rsatadi |
| P14 | Mahsulot topshirildi va xaridor qabul qildi | Release qoidasiga mos amaldagi hold |
| P15 | Xaridor nizo ochdi | Chiqim yuborishdan oldin pauza |
| P16 | Sotuvchi mahsulot bermadi | Policy va provider tekshiruvidan so‘ng cancel/refund |
| P17 | Buyer tasdiqlamadi, seller evidence yubordi | Review va operator dalili |
| P18 | Buyuridigan bevosita refund endpoint chaqiruvi | Ruxsatsiz tomon rad qilinadi |
| P19 | Chiqim so‘rovi va nizo parallel | Atomik tartib, noaniq holatda reconciliation |
| P20 | Release javobi yo‘qoldi | Bitta operation key, status recheck |
| P21 | Refund javobi yo‘qoldi | Bitta operation key, status recheck |
| P22 | Server outbox yozilgach to‘xtadi | Restartda operation qayta tiklanadi |
| P23 | Provider yakunidan keyin eski event keldi | Terminal status regress qilmaydi |
| P24 | Reconciliation’da moliyaviy nomuvofiqlik | Operator queue, soxta success yo‘q |
| P25 | To‘lov davrida seller almashtirish | Eski bitimda rad |
| P26 | Seller creator emas, faqat admin (Telegram demo) | Kanal ownership tasdiqlanmaydi |
| P27 | Channel ID yoki creator almashtirildi | Review, avtomatik chiqim yo‘q |
| P28 | Bot/API ishlamay qoldi | Review, oldingi kuzatuv yetarli hisoblanmaydi |
| P29 | Nizoda AI «pul chiqar» degan output qaytardi | Moliyaviy amalsiz rad/observation |
| P30 | Oz muddatdan keyin bank hold expiry | Timer provider statusini tekshiradi va review |
| P31 | Release’dan keyin xaridor nizo ochdi | Yakuniy status saqlanadi, keyingi chargeback/appeal partner siyosati orqali |
| P32 | Oddiy user moderator endpointga urindi | 403, audit |
| P33 | Ikki moderator ziddiyatli final qaror berdi | State/version conflict, bitta ruxsatli qaror |
| P34 | Refund asl manbadan boshqa hisobga so‘raldi | Rad |
| P35 | Demo foydalanuvchi real bitim yo‘lini chaqirdi | Rejim izolyatsiyasi va provider blok |
| P36 | Moliyaviy kanal web PWA P2P flow’ga yo‘naltirildi | Ruxsatli provider mobile handoff yoki demo, real web transfer ochilmaydi |

## 13. Ish rejasi va mahsulot ko‘rsatkichlari

| Hafta | Bitim bo‘yicha natija |
|---|---|
| 1–2 | Shartnoma/huquq tekshirish savollari, provider shortlist, termsHash role sxemasi va mavj­ud state machine audit |
| 3–4 | Ikki haqiqiy hisobli taklif, QR, consent, hamkor simulyator intent/hold va UI timeline |
| 5–6 | Topshirish, qabul, release/refund/dispute, outbox/inbox/reconciliation, ruxsatli sandbox imkoniyati mavjud bo‘lsa integratsiya |
| 7–8 | Moderator paneli, AI risk/tushuntirish va evidence tavsiya, audit, timeout, dastlabki toifa siyosatlari |
| 9–10 | Buyer/seller duo UX testi, 36 ssenariy regression, freeze/expiry/abuse, provider va huquqiy audit holati |
| 11–12 | MVP beta/hakaton demo, sinov hisoboti, partner gate’lari tasdiqlangan bo‘lsa cheklangan real pilot; demo va real rejimlar ochiq belgilangan |

Taklif etilayotgan success metric’lar:

- Dastlabki UX testda 10 juft foydalanuvchidan ≥8 juft mustaqil ravishda bir xil shartni qabul qilib to‘liq sintetik bitim oqimini tugatadi.
- Taklif yaratish va ikkinchi tomon taklifni qabul qilish uchun median 60 soniyadan kam. Hamkor KYC/to‘lov va mahsulot topshirish vaqti alohida o‘lchanadi.
- QA korpusida release/refund ikki marta bajarilishi 0; noto‘g‘ri summa va boshqa oluvchi 0; moliyaviy holat noaniq bo‘lsa UI aniq REVIEW/RECONCILING qaytaradi.
- Ommaviy beta uchun bir bitim bosqichlari, yakuniy hold status, nizo ulushi, operator javob vaqti va muvaffaqiyatli reconciliation monitoring qilinadi.

### Biznes modeli

CHECK-OUT AI asosiy skaner bepul bo‘lishi mumkin. CHECK-OUT Pay uchun shartlar oldindan ko‘rsatilgan bitta xizmat komissiyasi taklif qilinadi. Komissiyani xaridor, sotuvchi yoki kelishilgan tartibda to‘lashi mumkin. Demo uchun 0 so‘m. Real tarif provider xarajatlari, nizo/support operatsiyalari va huquqiy model tasdiqlangach belgilanadi. Mijoz mablag‘i va platforma daromadi reporting’da alohida hisoblanishi shart.

## 14. Real mablag‘ bilan ishlashning alohida gate'i

MVPdan kutiladigan natija — to‘liq ishlaydigan ikki tomonli xavfsiz bitim demo/sandbox oqimi. Real mablag‘ rejimini yoqish uchun quyidagi dalillar kerak:

1. Litsenziyalangan hamkor shartnomasi va aynan tanlangan C2C/shartli to‘lov modeliga yozma ruxsat.
2. Amaldagi O‘zbekiston talablariga mos mobil payment handoff, KYC/AML, toifa, limit, tarif, maxfiylik va support jarayoni bo‘yicha hamkor/yurist tasdig‘i.
3. Band/chiqim/reversal/refund/expiry/reconciliation’da hamkor bilan tasdiqlangan real test protokoli yoki hamkor ruxsat bergan sertifikatsiya jarayoni.
4. Xavfsizlik auditi, mulkiy huquq topshirilishi va nizo siyosati, chargeback/appeal reglamenti, operator va audit jurnali.
5. Cheklangan pilot miqdori va foydalanuvchi toifasi kelishilgan, monitoring, stop/rollback va reconciliation mas’uli mavjud.

Ushbu darvoza bajarilguncha mahsulot CHECK-OUT Pay’ni asosiy funksional modul sifatida to‘liq namoyish qiladi va real pul rejimi o‘chiq turadi.

## 15. Namoyish ssenariysi

Ikki telefon yoki brauzer profilida xaridor va sotuvchi sifatida kirish. Xaridor xavfli yozishmani AI orqali tekshiradi. Tizim dalillar asosida shartni aniqlashtirish va xavfsiz bitim taklif qiladi. Sotuvchi havola/QR orqali taklifni oladi. Ikkala tomon bir xil shartni tasdiqlaydi, demo hamkor bandni qaytaradi. Sotuvchi mahsulotni topshiradi, xaridor qabul qiladi. Yakunda birinchi ssenariy sotuvchiga chiqim, ikkinchisi muddat va shartga muvofiq band bekor qilish/qaytarish, uchinchisi nizo va operator ko‘rib chiqishi bilan tugaydi. Har demo statusida sintetik mablag‘ aniq ko‘rsatiladi.

**CHECK-OUT Pay qiymati** — xavfni oldindan tekshirishdan keyingi qadamni ham bir joyda boshqarish. Xaridor va sotuvchi shartni biladi, to‘lov bandini mustaqil status orqali ko‘radi, topshirishni tasdiqlaydi va nizoda himoyalangan tartibdan foydalanadi.

