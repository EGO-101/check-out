# MVP-042 — Ikki tugma, tray, global hotkey (PARTIAL, 2026-12-20)

## Bajarildi
- **Ikki tugma:** ekran chetida turadi va suriladi.
  - Tugmalar: "Tezkor skan" va "Assistentni ochish".
  - Oyna turi: always-on-top, `WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW`. Tugma bosilganda tekshirilayotgan ilova fokusini yo‘qotmaydi.
  - `WDA_EXCLUDEFROMCAPTURE` qo‘llangan, shuning uchun tugmalar skrinshotga tushmaydi.
- **Joylashuv:** monitor ish maydoniga nisbatan saqlanadi (`OverlayPlacement`).
  - Monitor uzilsa, tugmalar ko‘rinadigan monitorga qaytadi.
  - DPI yoki o‘lcham o‘zgarsa, xuddi shu chetda qoladi.
  - Tashqariga surilsa, ichkariga qaytariladi.
- **Global hotkey:** `RegisterHotKey` bilan; klaviatura hook ishlatilmaydi.
  - Ctrl+Alt+S — faol oyna, Ctrl+Alt+A — panel, Ctrl+Alt+R — ekran qismi.
  - Kamida ikkita modifikator yoki Win talab qilinadi.
  - Birikma band bo‘lsa, tray xabari chiqadi. Chiqishda hotkeylar bo‘shatiladi.
- **Tray menyusi:**
  - skan, ekran qismi, assistent;
  - tugmalarni ko‘rsatish;
  - AI (opt-in), autostart (opt-in);
  - til (uz/ru/en), kun/tun;
  - chiqish.
- **Panel:** tekshirilgan oyna monitorining ish maydoni ichida, o‘ng chetda ochiladi. Ichki o‘lchami 366×563 CSS px (125% da).

## Dalil
- Unit testlar: `Hotkeys` (8 holat) va `Placement` (2 monitor, uzilish, 4K ga o‘tish).
- Self-test: `hotkeys_registered`, `overlay_topmost_noactivate`, `overlay_excluded_from_capture` (affinity 0x11), `overlay_inside_work_area`, `panel_inside_work_area`, `hotkeys_released_on_exit`.

## Qolgan
- Haqiqiy ikkinchi monitor va aralash DPI (100% + 150%) qurilmasida qo‘lda sinov o‘tkazilmagan, chunki bu kompyuterda bitta monitor bor.
