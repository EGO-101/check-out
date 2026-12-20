# NEXT_STEPS

Asosiy ishchi holat: `CHECK-OUT-Progress/NEXT.md`. Reyestr: `CHECK-OUT-Progress/TRACK.csv`. Audit: `npm run audit:coverage`.

## Qayerda to‘xtaldi
Sessiya 3: 0, 1A, 1B, 2 va 3-bosqichlar GitHub `main` da (Render avtomatik deploy). Ommaviy demo: https://check-out-jbv6.onrender.com. 4-bosqich: MVP-040 QuickScan kontrakti va MVP-026 kengaytma e2e bajarildi (PARTIAL, sabablari TRACK’da).

## Keyingi vazifa (ustuvorlik tartibida)
1. **Windows mijozi — qo‘lda sinovlar** (kod 2026-12-20 da tayyor, `apps/windows/README.md`): ikkinchi monitor/aralash DPI (MVP-042), Telegram Desktop, Word, PDF ko‘ruvchida skan (MVP-043), toza Windows 10/11 VM’da `test-install.ps1` (MVP-045), code signing sertifikati. (MVP-029 va MVP-002 2026-12-20 da PASS) (MVP-028 2026-12-19 da PASS; Render’da `CHECKOUT_ALERT_WEBHOOK` ixtiyoriy) (MVP-027 avtomatik qismi bajarildi — real NVDA/TalkBack sinovi foydalanuvchi bilan) (MVP-020/012/021/017 2026-12-19 da PASS); M08 AI sessiya xulosasi; M03 crop va OCR `%`/`@` xatosi — `YANGI-NOUTBUKDA-DAVOM.md` → “Keyingi vazifalar”.
2. **MVP-026** qo‘lda: Chrome va Edge’da ikonka bosib real sahifa skani (activeTab), natijani dalil sifatida yozish.
3. **Render avto-deploy**: Render GitHub ilovasini ulash yoki Deploy Hook’ni GitHub Secrets’ga qo‘shish (foydalanuvchi amali).
4. **CI’da kengaytma e2e**: `ci.yml` ga `npx playwright install chromium` va `EXT_CHANNEL: chromium` qo‘shish. Hozirgi GitHub tokenida `workflow` huquqi yo‘q (`gh auth refresh -s workflow` — foydalanuvchi amali); shungacha CI’da `extension.spec` sababi bilan skip bo‘ladi.
5. MVP-027 accessibility, MVP-028 observability, MVP-029 backup/restore/rollback; MVP-002 karta identifikatori privacy hujjati.
6. MVP-041…045 Windows ilovasi (native build va imzo — tashqi resurs).

## Qaysi fayldan davom etish
`apps/web/app/views/tools.js` (QR) → `packages/apk/` yonida yangi QR dekoder.

## Tashqi resurs talab qiladigan ishlar (BLOCKED bo‘lishi mumkin)
- MVP-010: real AI kaliti (`CHECKOUT_AI_API_KEY`).
- MVP-015: Google Web Risk kaliti.
- MVP-025/026: real Android/iPhone, toza Chrome/Edge profili.
- MVP-041…045 (M16): Windows 10/11 native build, imzolangan installer.
- MVP-018/019: 1 200 namunali korpus, 2 annotator.
- MVP-030 pilot, MVP-031 mustaqil audit.
- MVP-034/039: ruxsatli to‘lov hamkori sandbox, yozma shartlar — busiz real pul rejimi yopiq.
- MVP-032: 7 daqiqalik demo video va pitch.
