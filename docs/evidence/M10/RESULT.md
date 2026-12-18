# M10 · Nizo va tiklanish — dalil

Build: `b5dda8a484229da8` · yaratildi 2026-12-17T20:16:16.849Z

Kod: apps/api/engine.js (outbox, worker, reconcile, disputes)

Buyruqlar: npm run lint · npm run typecheck · npm test · npm run test:e2e · npm run evaluate · npm run package · npm run trace


## T guruhlari

|T|Holat|Avtomatik|Sinovlar / izoh|
|---|---|---|---|
|T27|PASS|2/2|unit: [M11.05][T27] Idempotency-Key: same request replays, different body conflicts<br>unit: [M10.01][T27] duplicate and re-emitted partner events do not create a second effect|
|T28|PASS|1/1|unit: [M10.02][T28] lost release response → reconciling → same key query → released once|
|T29|PASS|3/3|unit: [M11.06][T29] migration upgrade 001 → 002 keeps data<br>unit: [M10.03][T29] crash after outbox write → new process recovers, one effect<br>unit: [M10.04][T29] two workers on the same outbox → one claim, one partner effect|
|T30|PASS|1/1|unit: [M10.05][T30] late contrary event after final → recorded conflict, no opposite operation|
|T31|PASS|3/3|unit: [M11.08][T31] full path over HTTP: dispute before payout blocks both directions<br>unit: [M10.06][T31] dispute saved before worker send → no release, no refund (both orders)<br>e2e: [M10.06][T31] path 3: dispute before payout → release 0, refund 0|
|T32|PASS|1/1|unit: [M10.07][T32] dispute after dispatch is kept; party cannot resolve; operator needs reason|

## Audit qatorlari (kutilgan → kuzatilgan)

|ID|Xavf|Kutilgan (qabul)|Kuzatilgan holat|
|---|---|---|---|
|M10.01|Bildirishnoma takrorlanadi|ikkinchi yozuv natijani o‘zgartirmaydi|PASS|
|M10.02|Bir kalitda ikki mazmun|o‘zgargan payload 409|PASS|
|M10.03|Commitdan oldin uzilish|audit va outbox hammasi yoki hech biri|PASS|
|M10.04|Ikki worker|bitta ishchi yuboradi|PASS|
|M10.05|Timeout|yangi kalit ishlatilmaydi|PASS|
|M10.06|E’tiroz worker oldidan|avtomatik chiqim nol|PASS|
|M10.07|E’tiroz yuborgandan keyin|kompensatsiya o‘zidan boshlanmaydi|PASS|
|M10.08|Operator asossiz yopadi|sababsiz o‘tish rad|PASS|
