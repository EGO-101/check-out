# MVP-045 — Installer/portable, stop/uninstall (PARTIAL, 2026-12-20)

## Paketlash
- `apps/windows/Packaging/build.ps1` ikki narsa yaratadi:
  - self-contained win-x64 papka (.NET o‘rnatish shart emas);
  - `CHECK-OUT-windows-x64-portable.zip` (84,7 MiB) va uning `.sha256` fayli.
- Portable rejimda `portable.flag` fayli bor. Sozlamalar exe yonidagi `data` papkasida saqlanadi, reyestrga hech narsa yozilmaydi.
- `install.ps1` (admin huquqi kerak emas, faqat joriy foydalanuvchi uchun):
  - `%LOCALAPPDATA%\Programs\CHECK-OUT` papkasiga nusxa oladi;
  - Start menyusida yorliq yaratadi;
  - "Apps & features" ro‘yxatiga yozuv qo‘shadi.
  - Autostart faqat `-Autostart` berilganda yoqiladi.
- `uninstall.ps1` quyidagilarni bajaradi:
  - shu papkadan ishga tushgan jarayonni to‘xtatadi;
  - Run yozuvi, "Apps & features" yozuvi, yorliq, sozlamalar (`-KeepSettings` bilan saqlanadi) va fayllarni o‘chiradi.
- Ilovadan chiqish: tray → "Chiqish". Bunda hotkeylar bo‘shatiladi.

## Mashq (`test-install.ps1`, vaqtinchalik papka va test reyestr kaliti): 11/11 PASS
installed_files (WebView2 sahifasi bilan) · shortcut · apps_and_features_entry · autostart_off_by_default ·
autostart_opt_in · installed_build_selftest (o‘rnatilgan build'ning to‘liq self-testi, .NET o‘rnatilmagan muhitda) ·
starts_and_stays_running · uninstall_stops_process · uninstall_removes_files · uninstall_removes_shortcut · uninstall_removes_registry

## Qolgan
- Toza Windows 10 va Windows 11 VM'da o‘rnatish va o‘chirish sinovi o‘tkazilmagan. Sinov xuddi shu skript bilan, vaqtinchalik yo‘llarsiz bajariladi.
- Code signing sertifikati yo‘q, shuning uchun SmartScreen ogohlantirishi chiqishi mumkin.
