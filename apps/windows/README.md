# CHECK-OUT · Windows mijozi (MVP-041…045)

Ekranning chetida ikki tugmali always-on-top yordamchi. **Tezkor skan** tugmasi faol oynadan bitta kadr oladi. Shu kompyuterda OCR va QuickScan bajariladi va natija mini panelda chiqadi. **Assistentni ochish** tugmasi esa qo‘lda matn kiritish va ekran qismini tanlash uchun.

| Papka | Vazifa |
|---|---|
| `Checkout.Core/` | WGC capture (`WgcCapture`), Win32 (`Native`). Siyosatlar: `FrameCheck`, `EgressPolicy`, `BridgeSchema`, `HotkeySpec`, `OverlayPlacement`, `ScanLifecycle` |
| `Checkout.Desktop/` | WPF ilova: tray, hotkeylar, overlay, WebView2 paneli, hudud tanlash, AI ko‘prigi, `--selftest` |
| `web/` | Panel sahifasi (`desktop.html/js/css`). `dist/web` bilan birga `https://checkout.local` sifatida beriladi |
| `Checkout.Tests/` | xUnit: siyosatlar va haqiqiy WGC capture testlari |
| `Packaging/` | `build.ps1`, `install.ps1`, `uninstall.ps1`, `test-install.ps1` |

## Qurish va sinash
```powershell
npm run build
dotnet test apps\windows\Checkout.Tests
powershell -ExecutionPolicy Bypass -File apps\windows\Packaging\build.ps1 -SkipWeb
powershell -ExecutionPolicy Bypass -File apps\windows\Packaging\test-install.ps1
```
`build.ps1` natijalari: `dist\windows\CHECK-OUT\` (self-contained) va `dist\windows\CHECK-OUT-windows-x64-portable.zip`.

`CHECK-OUT.exe --selftest out.json [--ai-origin http://127.0.0.1:PORT/]` haqiqiy WebView2 bilan ishlaydi. U sintetik suhbat oynasini skanerlaydi va quyidagilarni tekshiradi:
- tarmoqqa chiqish bloki;
- bridge;
- AI roziligi;
- himoyalangan oyna va abort holatlari.

Qo‘shimcha muhit o‘zgaruvchilari:
- `CHECKOUT_EXTRA_TITLES="Sarlavha1|Sarlavha2"` — ochiq uchinchi tomon oynalarini skanerlaydi.
- `CHECKOUT_CONTRACT_IN/OUT` — MVP-040 kontrakt dampini yozadi.
- `CHECKOUT_EVIDENCE_DIR` — panel skrinshotlari saqlanadigan papka.

## Maxfiylik qoidalari
- Skrinshot faqat xotirada turadi. OCR tugashi bilan va har qanday abort holatida o‘chiriladi. Fonda yoki doimiy yozib olish yo‘q.
- Panel sahifasi tarmoqqa chiqa olmaydi: buni CSP va WebView2 so‘rov filtri ta’minlaydi. Yagona tarmoq so‘rovi — ixtiyoriy AI so‘rovi:
  - foydalanuvchi har safar rozilik bergandan keyin yuboriladi;
  - faqat niqoblangan matn ketadi;
  - native qatlam uni qayta tekshiradi.
- Himoyalangan yoki qora oyna xavfsiz deb hisoblanmaydi. Bunday holatda matnni qo‘lda yozish taklif qilinadi.
- Autostart va AI ixtiyoriy (opt-in). `uninstall.ps1` dastur qoldirgan hamma narsani o‘chiradi.
