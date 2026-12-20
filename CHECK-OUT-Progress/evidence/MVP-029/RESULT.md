# MVP-029 — Load, backup/restore va rollback (PASS) · T40 (PASS)

Sana: 2026-12-20 · Muhit: Windows 11, Node 26.14.0, 20 CPU · Runbook: [docs/RUNBOOK.md](../../../docs/RUNBOOK.md)

## Backup / restore
- `apps/api/services/backup.js` + `tools/backup.mjs` (`npm run backup -- backup|verify|restore`): SQLite online backup (server ishlab turganda), AES-256-GCM + scrypt kalit (`CHECKOUT_BACKUP_KEY`), har bir fayl SHA-256, restore oldidan `PRAGMA integrity_check`, joriy fayllar `*.pre-restore-*` bo‘lib chetga olinadi, yangi sxemadagi backup rad etiladi.
- Ichida `checkout.db`, `sim-partner.db`, `mfa.key` (MFA sirlari tiklangandan keyin ham ochilishi uchun). Backup fayllari git’ga tushmaydi (`.gitignore`).

### CLI tiklash mashqi (vaqtinchalik papkada, sintetik foydalanuvchi)
```
backup OK: ..\..\AppData\Local\Temp\drill.cobak · 504562 bayt · checkout.db, sim-partner.db, mfa.key · sxema 014_alert_events
verify OK: 2026-12-20T08:55:41.835Z · 3 fayl · sxema 014_alert_events
backup_auth: kalit noto‘g‘ri yoki fayl buzilgan
wrong-key exit=1
Restore joriy ma’lumotni almashtiradi (eskisi *.pre-restore-* bo‘lib qoladi). Davom etish uchun --yes qo‘shing.
no --yes exit=1
restore OK: checkout.db, sim-partner.db, mfa.key · chetga olindi: sim-partner.db.pre-restore-2026-12-20T08-55-46-593Z, mfa.key.pre-restore-2026-12-20T08-55-46-593Z · backup 2026-12-20T08:55:41.835Z
checkout.db
mfa.key
mfa.key.pre-restore<ts>
sim-partner.db
sim-partner.db.pre-restore<ts>
```

## T40 — restart va tiklash (unit `tests/unit/backup.test.mjs` 3/3)
1. Ishlab turgan server → foydalanuvchi A → online backup → foydalanuvchi B → server to‘xtatiladi → `checkout.db` o‘chiriladi → restore → server qayta ishga tushadi: A kira oladi, B yo‘q (holat aynan backup nuqtasida), `integrity_check = ok`, `/api/health` ok va `schema` = oxirgi migratsiya. Backup baytlarida login va «SQLite format» ko‘rinmaydi.
2. Noto‘g‘ri kalit, bitta o‘zgargan bayt, begona fayl, zaif kalit → rad etiladi, ma’lumot o‘zgarmaydi.
3. Rollback qo‘riqchisi: yangi sxemadagi backup eski kodda rad etiladi; eski sxemadagi (8 migratsiya) backup tiklanadi va ishga tushganda oldinga migratsiya qilinadi.

## Rollback
- `/api/health` endi `release` (commit; Render’da `RENDER_GIT_COMMIT`) va `schema` ni qaytaradi — rollbackdan keyin qaysi kod va sxema ishlayotganini tekshirish uchun.
- Tartib (runbook 3-bo‘lim): deploydan oldin backup → Render Rollback yoki `git revert` → kerak bo‘lsa restore. AI prompt/konfiguratsiya rollback MVP-012/023 da (T41 PASS).

## Yuklama (`npm run load`, `load.json`)
40 virtual foydalanuvchi × 20 s, aralash: health, config, ilova sahifasi, link/telefon/username/sotuvchi tekshiruvlari, reputatsiya.

| So‘rov | RPS | Xato | p50 | p95 | p99 | RSS |
|---|---|---|---|---|---|---|
| 6 949 | 346.5 | 0% | 95.7 ms | 234.7 ms | 359.1 ms | 74 → 182 MiB |

Maqsad: xato ≤ 1%, p95 ≤ 2000 ms (spec: lokal matn/URL p95 ≤ 2 s) — bajarildi. Yuklovchi va server bitta jarayonda: vaqtlar mijoz overhead’ini ham o‘z ichiga oladi (pessimistik). Render bepul tarifida (0.1 CPU) natija pastroq bo‘ladi; u yerda real yuklama testi o‘tkazilmagan.

Tekshiruvlar: keyingi qatorda.
