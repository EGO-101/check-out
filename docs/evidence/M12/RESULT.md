# M12 · Dizayn va foydalanish — dalil

Build: `83f2179cad8cd601` · yaratildi 2026-12-16T17:38:46.560Z

Kod: packages/ui/app.css · apps/web/web.css

Buyruqlar: npm run lint · npm run typecheck · npm test · npm run test:e2e · npm run evaluate · npm run package · npm run trace


## T guruhlari

|T|Holat|Avtomatik|Sinovlar / izoh|
|---|---|---|---|
|T35|PASS|6/6|e2e: [M12.01][T35] layout 360px: no horizontal overflow on check, result and deal<br>e2e: [M12.01][T35] layout 390px: no horizontal overflow on check, result and deal<br>e2e: [M12.01][T35] layout 400px: no horizontal overflow on check, result and deal<br>e2e: [M12.01][T35] layout 1366px: no horizontal overflow on check, result and deal<br>e2e: [M12.02][T35] keyboard: skip link, tab order reaches panel, Escape/focus return<br>e2e: [M12.03][T35] dark theme renders and 200% zoom keeps content reachable|
|T36|PARTIAL|0/0|Oddiy web va panel bir xil komponent (packages/ui/panel.js). Telefon/Windows overlay — kelajak pilot, va’da qilinmaydi. Chrome yon paneli haqiqiy brauzerda qo‘lda ko‘rilmadi.|
|T39|NOT RUN|0/0|Rozilik bilan 10 kishilik pilot o‘tkazilmadi. Haqiqiy kuzatuv yo‘q.|

## Audit qatorlari (kutilgan → kuzatilgan)

|ID|Xavf|Kutilgan (qabul)|Kuzatilgan holat|
|---|---|---|---|
|M12.01|Holat faqat rang bilan|kulrangda farqlanadi|PASS|
|M12.02|Tugma nishoni tor|touch harakatida qo‘shni amal tegilmaydi|PASS|
|M12.03|Kontrast zaif|asosiy matn kamida 4.5:1|PASS|
|M12.04|Fokus yo‘qoladi|Tab sikli bashoratli|PARTIAL|
|M12.05|Status eshitilmaydi|bir hodisa bir marta e’lon qilinadi|PARTIAL|
|M12.06|Uzun ID chiqib ketadi|horizontal scroll yo‘q|PARTIAL|
|M12.07|Animatsiya bezovta qiladi|siljish to‘xtaydi|PARTIAL|
|M12.08|Ovozsiz demo|ovoz o‘chiq bo‘lsa ham admin farqi tushunarli|PARTIAL|
