// @ts-check
/** O‘zbek (lotin) interfeys matnlari. Kirill kirish saqlanadi, interfeys lotinda. */

export const STATUS = Object.freeze({
  risk: { icon: 'stop', tone: 'stop', label: 'Xavf belgisi topildi' },
  need_info: { icon: 'ask', tone: 'caution', label: 'Qo‘shimcha ma’lumot kerak' },
  no_signals: { icon: 'info', tone: 'neutral', label: 'Bu matnda tekshirilgan belgilar topilmadi. Sotuvchi tasdiqlanmagan.' },
  error: { icon: 'error', tone: 'caution', label: 'Tekshiruv yakunlanmadi' },
  invalid_input: { icon: 'warn', tone: 'caution', label: 'Matnni tekshirib bo‘lmadi' },
});

/** Umumiy QuickScan darajasi (veb ilova bilan bir xil nomlar, MVP-040). */
export const LEVEL = Object.freeze({
  high: 'Yuqori xavf',
  caution: 'Ehtiyot bo‘ling',
  low: 'Past xavf',
  unknown: 'Ma’lumot yetarli emas',
});

/** QuickScan signal nomlari (veb ilovadagi `sig.*.t` bilan bir xil). */
export const SIGNAL = Object.freeze({
  msg_urgent_advance: "Shoshiltirib oldindan to‘lov so‘ralmoqda",
  msg_pay_before_control: "Pul egalikdan oldin so‘ralmoqda",
  msg_needs_clarity: "Shartlar to‘liq emas",
  msg_secret_code: "Maxfiy kod so‘ralmoqda",
  msg_too_cheap: "Haddan tashqari arzon taklif",
  msg_card_in_text: "Xabarda karta raqami bor",
  msg_many_cards: "Bir nechta turli karta",
  msg_brand_mismatch: "Brend va havola mos emas",
  msg_bad_link: "Xabardagi havola shubhali",
  msg_foreign_phone: "Xabarda chet el raqami",
  msg_prepay_card: "Kartaga pul o‘tkazish so‘ralmoqda",
  msg_fake_delivery: "Soxta yetkazib berish sxemasi",
  msg_tg_premium: "Tekin Telegram Premium va’dasi",
  msg_vote_scam: "Ovoz yig‘ish bahonasi",
  msg_upfront_fee: "Kredit va’dasiga bog‘langan to‘lov talabi",
  user_impersonation: "Rasmiy xizmatga o‘xshatilgan nom",
  user_support_word: "Xizmatga o‘xshatilgan nom",
  user_new_pattern: "Nom oxirida raqamlar bor",
});

export const WHY = Object.freeze({
  PAY_BEFORE_CONTROL: 'Administrator kanal egasi bo‘lmasligi mumkin. Kelishuvda pul birinchi so‘ralgan.',
  URGENCY: 'Vaqt bilan shoshirish qaror qilishga vaqt qoldirmaydi.',
  ADVANCE_DEMAND: 'Oldindan to‘lov tovar yoki egalikni olishdan oldin pulni xavf ostiga qo‘yadi.',
});

export const NEED = Object.freeze({
  admin_not_owner: 'Avval admin berilishi pulni keyin so‘rashni bildiradi, lekin admin huquqi kanal egaligi emas.',
  reported_speech: 'Bu shart iqtibos sifatida, ogohlantirish ichida keltirilgan. Sotuvchining o‘zi talab qildimi — aniqlang.',
  question_not_demand: 'Bu savol, sotuvchining talabi emas. Sotuvchining aniq shartini so‘rang.',
  lone_advance_word: '“Avans” so‘zi bor, lekin nima va qachon so‘ralayotgani aniq emas.',
  channel_sale_no_terms: 'Kanal savdosi haqida gap bor, lekin to‘lov va egalik tartibi yozilmagan.',
});

export const CARD = Object.freeze({
  title: 'Matndagi karta raqami',
  luhnOk: 'Raqam tuzilishi to‘g‘ri (Luhn nazorat raqami mos).',
  luhnBad: 'Nazorat raqami mos emas: raqam xato yozilgan bo‘lishi mumkin. To‘g‘ri raqamni so‘rang.',
  owner: 'CHECK-OUT karta kimga tegishli ekanini bilmaydi. Pul yuborishdan oldin bank ilovangizda karta egasining ismini ko‘ring va sotuvchi aytgan ism bilan solishtiring.',
  several: 'Bitta xabarda bir nechta karta: qaysi biriga to‘lash kerakligini aniqlang.',
  masked: 'Karta raqami ekranda yashirildi.',
});

export const NEXT = Object.freeze({
  enter_link: 'Kanal havolasini kiriting',
  check_link: 'Havolani tekshirish',
  ask_seller: 'Javobni nusxalash',
  clarify: 'Javobni nusxalash',
  none: 'Boshqa xabarni tekshirish',
  fix_input: 'Matnni tuzatish',
  retry: 'Qayta tekshirish',
});

export const SOURCE = Object.freeze({
  unchecked: 'Tekshirilmadi',
  sample_match: 'Kanal topildi · namuna',
  sample_mismatch: 'Namunaga mos emas',
  unknown: 'Ma’lumot yo‘q',
  timeout: 'Manba javob bermadi',
  error: 'Manbani tekshirib bo‘lmadi',
});

export const EXAMPLES = Object.freeze([
  { id: 'demo', label: 'Kanal savdosi (asosiy)', text: 'Kanal narxi 450 000 so‘m. Oldin pul, keyin admin.' },
  { id: 'urgent', label: 'Shoshilinch avans', text: '5 daqiqada 50% avans yuboring.' },
  { id: 'cyr', label: 'Kirill yozuvi', text: 'Олдин пул, кейин админ.' },
  { id: 'reverse', label: 'Teskari tartib', text: 'Avval admin bo‘lasiz, keyin pul berasiz.' },
  { id: 'delivery', label: 'Yetkazish (avans yo‘q)', text: '5 daqiqada yetkazamiz, avans kerak emas.' },
  { id: 'question', label: 'Xaridor savoli', text: 'Avans shartmi?' },
  { id: 'discount', label: 'Chegirma', text: 'Hozir 30 foiz chegirma.' },
  { id: 'both', label: 'Ikkala belgi + havola', text: 'Hozir avans yuboring, keyin admin qilaman. t.me/checkout_demo_sample' },
  { id: 'shop', label: 'Sayt havolasi', text: '5 daqiqada yetkazamiz, avans kerak emas. https://shop.example/item?order=demo#x' },
]);

export const DEAL_STATE = Object.freeze({
  offered: { label: 'Taklif · rozilik kutilmoqda', tone: 'neutral' },
  hold_pending: { label: 'Sinov bandi so‘raldi', tone: 'neutral' },
  held: { label: 'Mablag‘ band qilindi (sinov)', tone: 'neutral' },
  verifying: { label: 'Egalik kutilmoqda', tone: 'caution' },
  ownership_seen: { label: 'Xaridor creator · nizo oynasi', tone: 'caution' },
  refund_candidate: { label: 'Qaytarishga nomzod', tone: 'caution' },
  release_pending: { label: 'Sinov chiqimi yuborilmoqda', tone: 'neutral' },
  refund_pending: { label: 'Sinov qaytarishi yuborilmoqda', tone: 'neutral' },
  reconciling: { label: 'Javob noma’lum · solishtirilmoqda', tone: 'caution' },
  review: { label: 'To‘xtatildi · operator tekshiruvi', tone: 'stop' },
  disputed: { label: 'Nizo ochildi · pul harakati to‘xtatildi', tone: 'stop' },
  released: { label: 'Sinov chiqimi bajarildi', tone: 'done' },
  refunded: { label: 'Sinov qaytarishi bajarildi', tone: 'done' },
  cancelled: { label: 'Bekor qilindi', tone: 'neutral' },
});

/** Reason codes → plain Uzbek. Unknown codes are shown as-is (never hidden). */
export const REASON = Object.freeze({
  offer_created: 'Sotuvchi taklif yaratdi. Kanal egasi ekanini bot o‘qidi.',
  consent_seller: 'Sotuvchi shartlarga rozi bo‘ldi.',
  consent_buyer: 'Xaridor shartlarga rozi bo‘ldi.',
  both_consented: 'Ikki tomon bir xil shartlarga rozi. Sinov bandi so‘raldi.',
  hold_confirmed: 'Simulyator bandni tasdiqladi (imzo, summa, valyuta, muddat mos).',
  hold_covers_windows: 'Band muddati transfer va nizo oynasidan uzun. Egalik tekshiruvi boshlandi.',
  waiting_transfer: 'Sotuvchi hali ega. Egalikni o‘tkazish kutilmoqda.',
  buyer_admin_not_owner: 'Xaridor faqat administrator. Bu egalik emas — kutish. Chiqim yo‘q.',
  buyer_is_creator: 'Xaridor endi kanal egasi (creator).',
  dispute_window_open: 'Nizo oynasi hali ochiq. Chiqim muddat tugagach qayta o‘qishdan keyin.',
  buyer_creator_confirmed: 'Yangi o‘qish: xaridor creator, bot vakolatli, band faol, nizo yo‘q.',
  partner_confirmed: 'Simulyator yakunni tasdiqladi.',
  no_transfer_by_deadline: 'Transfer muddati o‘tdi, sotuvchi hanuz ega, kuzatuvlar uzluksiz.',
  refund_confirmed: 'Nizo oynasi tugadi, qaytarish shartlari bajarildi.',
  third_party_creator: 'Kanal egasi boshqa odam. Avtomatik amal yo‘q.',
  bot_not_admin: 'Tekshiruv botining vakolati yo‘q. Eski dalil bilan yakunlanmaydi.',
  telegram_timeout: 'Telegram javob bermadi. Avtomatik amal yo‘q.',
  telegram_error: 'Kanalni o‘qishda xato.',
  channel_id_mismatch: 'Kanal ID si o‘zgardi. Operator tekshiruvi.',
  channel_renamed: 'Kanal nomi o‘zgardi, ID o‘sha — bitim davom etadi.',
  ownership_changed: 'Egalik qayta o‘zgardi.',
  hold_not_active: 'Band muddati tugagan yoki faol emas. Yangi operatsiya yo‘q.',
  history_gap: 'Kuzatuv tarixida uzilish bor. Qaytarish avtomatik emas.',
  late_transfer_conflict: 'Qaytarish oldidan egalik xaridorga o‘tgani ko‘rindi — ziddiyat.',
  partner_timeout: 'Simulyator javobi yo‘qoldi. Oldingi kalit bo‘yicha solishtiriladi.',
  reconciled_succeeded: 'Solishtirish: oldingi operatsiya bajarilgan ekan.',
  recovered_partner_succeeded: 'Qayta ishga tushgach: operatsiya hamkorda bajarilgan ekan.',
  reconcile_waiting: 'Javob hali noma’lum. Kutilmoqda.',
  reconcile_operator_attention: 'Bir necha urinishdan so‘ng ham noma’lum — operator.',
  dispute_not_transferred: 'Nizo: egalik o‘tkazilmagan.',
  dispute_wrong_channel: 'Nizo: boshqa kanal.',
  dispute_terms_broken: 'Nizo: shartlar buzildi.',
  dispute_other: 'Nizo: boshqa sabab.',
  dispute_recorded_after_dispatch: 'Nizo yuborishdan keyin qayd etildi. Natija solishtiriladi.',
  dispute_recorded_after_final: 'Yakundan keyin e’tiroz qayd etildi.',
  dispute_open: 'Ochiq nizo bor — kutish.',
  dispute_before_send: 'Yuborishdan oldin nizo saqlandi. Ish to‘xtatildi.',
  operator_recheck: 'Operator sabab bilan qayta tekshiruvga qaytardi.',
  operator_cancel: 'Operator sabab bilan bekor qildi.',
  operator_note: 'Operator qayd qo‘shdi.',
  cancelled_by_party: 'Tomon bekor qildi.',
  superseded: 'Shart o‘zgardi — yangi taklif yaratildi.',
  hold_amount_mismatch: 'Band summasi mos emas. Band qabul qilinmadi.',
  hold_currency_mismatch: 'Band valyutasi mos emas.',
  hold_hold_too_short: 'Band muddati kelishilganidan qisqa.',
  hold_bad_signature: 'Band tasdig‘ining imzosi noto‘g‘ri.',
  hold_deal_mismatch: 'Band boshqa bitimga tegishli.',
  hold_reference_mismatch: 'Band havolasi mos emas.',
  hold_expired_before_send: 'Yuborishdan oldin band muddati tugagani aniqlandi.',
  partner_rejected: 'Simulyator so‘rovni rad etdi.',
  second_direction_blocked: 'Ikkinchi moliyaviy yo‘nalish bloklandi.',
  observation_recorded: 'Kuzatuv saqlandi.',
  observation_timeout: 'Kuzatuv: Telegram javob bermadi.',
  late_conflict_recorded: 'Kechikkan zid hodisa alohida tekshiruvga yozildi. Yakun o‘zgarmadi.',
  event_mismatch: 'Hodisa operatsiyaga mos emas.',
  not_checkable: 'Bu holatda tekshiruv natija o‘zgartirmaydi.',
});

export const ROLE = Object.freeze({ seller: 'Sotuvchi', buyer: 'Xaridor', operator: 'Demo operatori' });
