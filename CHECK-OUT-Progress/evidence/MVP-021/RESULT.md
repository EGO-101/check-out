# MVP-021 — Sessiya Intelligence · T27 — boshqa foydalanuvchi sessiyasi

Sana: 2026-12-19 · Muhit: Windows 11, Node 26.14.0, Google Chrome (Playwright)

| Qabul mezoni | Qanday bajarilgan | Dalil |
|---|---|---|
| Identity mismatch | Bir sessiyada turli telefon (`intel_phone_mismatch`) yoki Telegram akkaunt (`intel_user_mismatch`) → medium signal, dalil ro‘yxati bilan; karta/domen (`intel_card/domain_mismatch`) avvaldan bor. Telefon faqat niqoblangan (`+998 90 ••• •• 67`), bir xil raqamning turli yozilishi mos deb olinadi; xabar ichidagi kontaktlar ham solishtiriladi | unit `[MVP-021] identity mismatch`, e2e `[MVP-021]` |
| Ownership (T27) | Boshqa foydalanuvchi GET/notes/decision → 404, mavjud bo‘lmagan sessiya bilan bir xil javob (correlationId dan boshqa); DELETE ikkala holatda no-op; begona sessiyaga tekshiruv qo‘shish 404; eksportda begona ma’lumot yo‘q | unit `[MVP-021][T27]` |
| Sessiya o‘chirilganda (M08) | Sessiyadagi tekshiruvlar ham o‘chadi (server va qurilma), boshqa tarix qoladi; tasdiqlash oynasida soni ko‘rsatiladi | unit `[MVP-021][M08]`, e2e `[MVP-021]` |

Skrinshot: `session-identity-mismatch.png` (ikki telefon va ikki Telegram akkaunt → «Ehtiyot bo‘ling», raqamlar niqoblangan).

M08 PARTIAL: AI sessiya xulosasi (`POST /api/me/sessions/:id/intelligence`) hali yo‘q.

Tekshiruvlar: lint 0 · typecheck OK · unit 189/189 · e2e 58/58 (to‘liq yugurish) · SINOV-60 FP 0 · AI adversarial 43/43.
