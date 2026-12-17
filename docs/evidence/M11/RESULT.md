# M11 · Sessiya va saqlash — dalil

Build: `83f2179cad8cd601` · yaratildi 2026-12-16T17:38:46.560Z

Kod: apps/api/{server,db}.js

Buyruqlar: npm run lint · npm run typecheck · npm test · npm run test:e2e · npm run evaluate · npm run package · npm run trace


## T guruhlari

|T|Holat|Avtomatik|Sinovlar / izoh|
|---|---|---|---|
|T15|PASS|3/3|unit: [M12.02][T15] logs contain no bodies, cookies, csrf, ids or amounts<br>unit: [M06.06][T15] history off by default; on → only time+type; limits; clear<br>e2e: [M06.06][T15] history is opt-in and stores time + type only|
|T32|PASS|1/1|unit: [M10.07][T32] dispute after dispatch is kept; party cannot resolve; operator needs reason|
|T33|PASS|3/3|unit: [M11.03][T33] CSRF and Origin enforced on every mutation<br>unit: [M11.04][T33] another session cannot open my deal (404, no data)<br>unit: [M08.05][T33] one active deal per channel; other session cannot read the deal|
|T34|PASS|1/1|unit: [M08.07][T34] real provider switch refused; personal account never verified|

## Audit qatorlari (kutilgan → kuzatilgan)

|ID|Xavf|Kutilgan (qabul)|Kuzatilgan holat|
|---|---|---|---|
|M11.01|Boshqa sessiyaga kirish|begona deal 404|PASS|
|M11.02|Rol mijozdan keladi|oddiy tomon resolve qila olmaydi|PASS|
|M11.03|Tasdiqsiz o‘zgartirish|ruxsatsiz amal rad|PASS|
|M11.04|Hisobotga cookie tushadi|sintetik sir markerlari yo‘q|PASS|
|M11.05|Ma’lumot muddatsiz qoladi|eskirgan sessiya ochilmaydi|PASS|
|M11.06|Nosoz migratsiya|oldingi ma’lumot saqlanadi|PASS|
|M11.07|Eski versiya yozadi|parallel tahrirda aniq konflikt|PASS|
|M11.08|Tashqi interfeysga tinglash|tashqi tarmoq shart emas|PASS|
