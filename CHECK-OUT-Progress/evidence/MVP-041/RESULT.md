# MVP-041 — Windows WGC native capture (PASS, 2026-12-20)

Muhit: Windows 11 Pro 26300, .NET 9.0.321, bitta monitor 125% (DPI 120).

## Qanday ishlaydi
- Capture `Windows.Graphics.Capture` orqali ishlaydi: oyna uchun `IGraphicsCaptureItemInterop.CreateForWindow`, monitor uchun `CreateForMonitor`. Hudud uchun monitor tasviri qirqiladi.
- D3D11 qurilmasi ishlatiladi; GPU bo‘lmasa WARP'ga o‘tiladi.
- Bitta kadr olinadi, sessiya va frame pool darhol yopiladi.
- Kadr faqat xotirada PNG sifatida saqlanadi. Lokal natija paydo bo‘lishi bilan, shuningdek har qanday bekor qilish yoki xatoda u o‘chiriladi (`ScanLifecycle`).
- Qora yoki bir xil rangdagi kadr (himoyalangan oyna, DRM) **xavfsiz deb hisoblanmaydi**. Bunday holatda `BlankOrProtected` qaytadi va matnni qo‘lda yozish taklif qilinadi.
- Skan quyidagi holatlarda to‘xtaydi:
  - oyna yopilsa, yig‘ilsa yoki boshqa jarayonga o‘tsa;
  - capture paytida boshqa oynaga o‘tilsa;
  - ekran qulflansa (`SessionSwitch`).
- CHECK-OUT'ning o‘z oynalari hech qachon nishon bo‘lmaydi. Overlay, panel va hudud qatlami `WDA_EXCLUDEFROMCAPTURE` bilan belgilangan.

## Testlar
- `dotnet test apps/windows/Checkout.Tests`: **24/24 PASS**. Ular orasida 4 ta haqiqiy WGC testi bor:
  - test oynasini olish (PNG, o‘lcham va proporsiya);
  - `WDA_MONITOR` bilan himoyalangan oyna → `BlankOrProtected`;
  - yopilgan, o‘z va nol nishonlar → abort;
  - birlamchi monitordan 500×250 hudud.
- `CHECK-OUT.exe --selftest` (WPF ilovasi, haqiqiy WebView2 bilan):
  - `scan_to_result`: high, 90/100, ~4,8 s;
  - `frame_disposed_after_local_result`: `Idle>TargetSelected>Capturing>Ocr>LocalResult`;
  - `protected_window_refused`;
  - `closed_target_aborts`.
- `wgc-test-window.png`: test oynasining haqiqiy WGC kadri. Unda faqat sintetik matn bor.
