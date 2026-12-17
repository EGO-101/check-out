# M08 · Taklif va shartlar — dalil

Build: `83f2179cad8cd601` · yaratildi 2026-12-16T17:38:46.560Z

Kod: packages/deals/terms.js · engine.createDeal/accept/revise

Buyruqlar: npm run lint · npm run typecheck · npm test · npm run test:e2e · npm run evaluate · npm run package · npm run trace


## T guruhlari

|T|Holat|Avtomatik|Sinovlar / izoh|
|---|---|---|---|
|T17|PASS|2/2|unit: [M07.02][T17] offer validation: same role, bad amount, currency, windows<br>unit: [M07.04][T17] seller not creator / personal account / bot not admin → no offer, no hold|
|T18|PASS|2/2|unit: [M07.01][T18] termsHash is canonical and changes with any term<br>unit: [M08.02][T18] one consent is not enough; stale terms/version refused; revise = new offer, consents reset|
|T24|PASS|2/2|unit: [M09.01][T24] hold confirmation checks signature, deal, ref, amount, currency, length<br>unit: [M09.08][T24] bad hold confirmations never reach held|
|T33|PASS|3/3|unit: [M11.03][T33] CSRF and Origin enforced on every mutation<br>unit: [M11.04][T33] another session cannot open my deal (404, no data)<br>unit: [M08.05][T33] one active deal per channel; other session cannot read the deal|
|T41|PASS|4/4|unit: [M15.01][T41] labour and three volumes reproduce the sheet<br>unit: [M15.02][T41] unknown partner tariff is never 0<br>unit: [M15.03][T41] fee payer and refund amount<br>unit: [M07.03][T41] money is integer minor units; totals per fee payer|

## Audit qatorlari (kutilgan → kuzatilgan)

|ID|Xavf|Kutilgan (qabul)|Kuzatilgan holat|
|---|---|---|---|
|M08.01|Narx manipulyatsiyasi|manfiy, nol va overflow rad|PASS|
|M08.02|Valyuta mos emas|boshqa valyutada taklif yo‘q|PASS|
|M08.03|Haq kimga tushishi noma’lum|ikkala rol yig‘indini bir xil ko‘radi|PASS|
|M08.04|Bir tomon ikki marta rozilik beradi|ikkinchi tomon o‘rni to‘lmaydi|PASS|
|M08.05|Hash tarkibi o‘zgaradi|bir xil shartlar bir xil hash|PASS|
|M08.06|Shart keyin tahrirlanadi|avvalgi rozilik ko‘chmaydi|PASS|
|M08.07|Kanal allaqachon band|parallel so‘rovlardan biri 409|PASS|
|M08.08|Nizo oynasi qisqa|teng muddat bilan boshlanmaydi|PASS|
