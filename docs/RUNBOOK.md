# CHECK-OUT · Runbook (MVP-029, TECHNICAL-SPEC §8.3)

Bu hujjat zaxira nusxa olish, tiklash, rollback, yuklama testi va monitoring bo‘yicha amaliy qadamlar. Real pul rejimi yopiq; quyidagilar demo/sandbox serveri uchun.

## 1. Zaxira nusxa (backup)
- Kalit: `CHECKOUT_BACKUP_KEY` (kamida 16 belgi). Kalit hech qayerga yozilmaydi; parol menejerida saqlang. Kalitsiz backup’ni ochib bo‘lmaydi.
- Ma’lumot papkasi: `CHECKOUT_DATA_DIR` (berilmasa `./.data`).
- Buyruq (server ishlab turganda ham bo‘ladi, SQLite online backup):
  ```
  CHECKOUT_BACKUP_KEY=... npm run backup -- backup backups/checkout-YYYYMMDD.cobak
  CHECKOUT_BACKUP_KEY=... npm run backup -- verify backups/checkout-YYYYMMDD.cobak
  ```
- Ichida: `checkout.db`, `sim-partner.db`, `mfa.key` (MFA sirlarini ochish uchun kerak). Fayl AES-256-GCM bilan shifrlangan (scrypt kalit); har bir fayl SHA-256 bilan tekshiriladi. `backups/` va `*.cobak` git’ga tushmaydi.
- Tavsiya: kuniga bir marta, 14 kunlik aylanma, kamida bitta nusxa serverdan tashqarida.

## 2. Tiklash (restore)
1. Serverni to‘xtating (CLI ishlayotgan serverni sezsa, rad etadi).
2. `CHECKOUT_BACKUP_KEY=... npm run backup -- verify <fayl>`: sana, fayllar, sxema.
3. `CHECKOUT_BACKUP_KEY=... npm run backup -- restore <fayl> --yes`.
   - Kalit noto‘g‘ri yoki fayl o‘zgargan bo‘lsa, hech narsa o‘zgarmaydi.
   - Backup bu koddan yangi sxemada bo‘lsa (`backup_schema_newer`), avval mos versiyani deploy qiling.
   - Har bir DB nusxasi `PRAGMA integrity_check` dan o‘tadi; joriy fayllar `*.pre-restore-<vaqt>` bo‘lib chetga olinadi (qo‘lda o‘chiriladi).
4. Serverni ishga tushiring, `GET /api/health` → `ok: true`, `schema` kutilgan migratsiya.
5. Admin → Audit log va Monitoring’da tekshiring; foydalanuvchilarga backup va hodisa vaqti orasidagi yozuvlar yo‘qolganini xabar qiling.

## 3. Rollback (kodni qaytarish)
- `GET /api/health` → `release` (commit, Render’da `RENDER_GIT_COMMIT`) va `schema` (oxirgi migratsiya).
- Render: Dashboard → check-out → Events → oldingi muvaffaqiyatli deploy → **Rollback**. Yoki `git revert` + Manual Deploy.
- Migratsiyalar faqat oldinga yuradi. Agar yangi reliz migratsiya qo‘shgan bo‘lsa va eski kodga qaytilsa: eski kod yangi jadvallarni e’tiborsiz qoldiradi (qo‘shimcha jadvallar). Ma’lumot formatini o‘zgartiradigan migratsiya bo‘lsa — deploydan oldingi backup’ni tiklang (2-bo‘lim), keyin rollback.
- Har relizdan oldin: `npm run backup -- backup` (deploydan oldingi nusxa), keyin deploy.
- AI prompt/konfiguratsiya rollback: Admin → AI → «Oldingi konfiguratsiyaga qaytarish» (MVP-012/023, audit bilan).
- AI favqulodda to‘xtatish: Admin → AI → «AI yoqilgan» o‘chiriladi; asosiy tekshiruv lokal ishlashda davom etadi.

## 4. Yuklama testi
- `npm run load -- --vus=40 --seconds=20` — vaqtinchalik ma’lumot papkasida haqiqiy server, sintetik so‘rovlar aralashmasi; natija `CHECK-OUT-Progress/evidence/MVP-029/load.json`.
- Qabul: xato ≤ 1%, p95 ≤ 2000 ms, test oxirida `/api/health` ok.

## 5. Monitoring va ogohlantirish
- Admin → Monitoring (MVP-028): faol ogohlantirishlar, 5xx, p95, AI byudjeti.
- Tashqi ogohlantirish: `CHECKOUT_ALERT_WEBHOOK=https://...` (Render → Environment).
- Hodisada: ogohlantirish nomini va vaqtini yozing → Xatoliklar bo‘limidagi `correlationId` bo‘yicha log → kerak bo‘lsa AI’ni o‘chirish / rollback / restore.

## 6. Sessiyalarni bekor qilish
- Foydalanuvchi: parolni tiklash (Kirish → «Parolni tiklash») boshqa barcha qurilmalardagi sessiyalarni yopadi.
- Hammasi (kalit sizib chiqqan bo‘lsa): server to‘xtatiladi, `sessions` jadvali tozalanadi yoki backup’dan oldingi holat tiklanadi; MFA kaliti almashtirilsa xodimlar MFA’ni qayta ulaydi.
