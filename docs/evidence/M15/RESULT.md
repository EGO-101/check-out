# M15 · Pilot va iqtisod — dalil

Build: `b5dda8a484229da8` · yaratildi 2026-12-17T20:16:16.849Z

Kod: tools/costs.mjs · docs/pilot.md

Buyruqlar: npm run lint · npm run typecheck · npm test · npm run test:e2e · npm run evaluate · npm run package · npm run trace

Qo‘shimcha dalil fayllari: ../costs.csv

## T guruhlari

|T|Holat|Avtomatik|Sinovlar / izoh|
|---|---|---|---|
|T34|PASS|1/1|unit: [M08.07][T34] real provider switch refused; personal account never verified|
|T39|NOT RUN|0/0|Rozilik bilan 10 kishilik pilot o‘tkazilmadi. Haqiqiy kuzatuv yo‘q.|
|T40|PASS|1/1|Video yozilmadi, slayd ijrosi o‘lchanmadi. Ssenariy docs/pitch.md va docs/video.md da.<br>e2e: [ACC][T40] sign up → check saved to the account (time + type only) → sign out → sign in|
|T41|PASS|4/4|unit: [M15.01][T41] labour and three volumes reproduce the sheet<br>unit: [M15.02][T41] unknown partner tariff is never 0<br>unit: [M15.03][T41] fee payer and refund amount<br>unit: [M07.03][T41] money is integer minor units; totals per fee payer|
|T42|PARTIAL|0/0|ZIP smoke PASS: bo‘sh joyli yo‘lga ochildi (Windows tar), internetsiz loopback server, uch yakun + qayta boshlash, 14/14 tekshiruv. Toza Chrome profili — e2e (har yurishda yangi profil). Qo‘llanma bo‘yicha odam yurishi va jamoa maydonlari (docs/application.md) to‘ldirilmagan.|

## Audit qatorlari (kutilgan → kuzatilgan)

|ID|Xavf|Kutilgan (qabul)|Kuzatilgan holat|
|---|---|---|---|
|M15.01|Bank nomi tasdiqdek ko‘rinadi|logotipsiz, yozma ruxsat maydoni bo‘sh|PASS|
|M15.02|Band bilan payout chalkashadi|bittasi yetishmasa real savdo yopiq|PASS|
|M15.03|Platforma to‘lov qoidasi|aylanma to‘lov yo‘li yo‘q|PASS|
|M15.04|Nizo mas’uli yo‘q|imzosiz pilot boshlanmaydi|PARTIAL|
|M15.05|Noma’lum tarif nol|to‘liq foyda chiqmaydi|PARTIAL|
|M15.06|Xarajat takrorlanadi|N=100 da 1 050 000 so‘m|PARTIAL|
|M15.07|Kalibrlanmagan bozor da’vosi|manbasiz da’vo slayddan olinadi|PARTIAL|
|M15.08|Jamoa va ariza bo‘sh|uch a’zo va uch artefakt tekshiriladi|PARTIAL|
