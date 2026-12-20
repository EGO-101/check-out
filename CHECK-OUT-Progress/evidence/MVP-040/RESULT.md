# MVP-040 — Common QuickScan contract (PASS, 2026-12-20)

Oldin PARTIAL edi, chunki Windows mijozi yo‘q edi. Endi uchala sirt bitta `packages/risk/quickscan.js` modulini ishlatadi:

| Sirt | Ish muhiti | Dalil |
|---|---|---|
| Web (PWA) | brauzer / Node | `tests/unit/quickscan.test.mjs` [QS-1..4] |
| Kengaytma | Chrome MV3 | `tests/e2e/extension.spec.mjs` [EXT-2], `cross-surface.txt` |
| Windows | WebView2 159 (`CHECK-OUT.exe --selftest`) | `windows-contract.json` + `tests/unit/windows-contract.test.mjs` [QS-W] |

- 84 fixture (SINOV-60 + kanal holatlari) haqiqiy WebView2 ichida `surface: 'windows'` bilan hisoblandi.
- Node’da `surface: 'web'` bilan qayta hisoblandi va `contractView` natijalari **84/84 bir xil** chiqdi.
- Har bir natijada `stored: {image:false, text:false}` bor. Skrinshot ham, matn ham saqlanmaydi.
