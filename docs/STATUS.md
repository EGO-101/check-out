# STATUS — 2026-12-16

Build `83f2179cad8cd601` (build fayllari o‘zgarsa `npm run build` va `npm run trace` yangilaydi). Barcha sonlar shu sanadagi yurishlardan.

## Tekshiruvlar

| Buyruq | Natija |
|---|---|
| `npm run lint` | 0 muammo (sintaksis, inline style/skript yo‘q, masofaviy kod yo‘q, “Xavfsiz/Ishonchli sotuvchi” muhri yo‘q, manifest ruxsatlari) |
| `npm run typecheck` | OK (`tsc --noEmit`, checkJs) |
| `npm test` | **65/65** o‘tdi (`docs/evidence/unit-junit.xml`) |
| `npm run test:e2e` | **17/17** o‘tdi, Google Chrome 159, ketma-ket 2 yurish (`docs/evidence/e2e-results.json`, `M14/*.png`) |
| `npm run evaluate` | Ishchi 36/36; nazorat 24 — quyida (`docs/evidence/M13/`) |
| `npm run package` | ZIP 80 fayl, 16.1 MiB; bo‘sh joyli yo‘lda smoke **14/14** (`docs/evidence/M14/package.json`) |
| `npm run trace` | T guruhlar: PASS 37 · PARTIAL 2 · BLOCKED 1 · NOT RUN 2 · FAIL 0. Audit qatorlari: PASS 86 · PARTIAL 34 (jami 120) |

## Muzlatilgan baholash (T38)
Nazorat 24 qatori qoidalar muzlatilgandan keyin bir marta ochildi; natijaga qarab qoidalar o‘zgartirilmadi.

| Usul | Yozuv | TP | TN | FP | FN | Natijasiz | Juftlik |
|---|---|---|---|---|---|---|---|
| analizator | lotin | 4 | 6 | 0 | 2 | 0 | 4/6 |
| analizator | kirill | 4 | 6 | 0 | 2 | 0 | 4/6 |
| kalit so‘z (baza) | lotin | 5 | 4 | 2 | 1 | 0 | 3/6 |
| kalit so‘z (baza) | kirill | 1 | 6 | 0 | 5 | 0 | 1/6 |
| kontekst (baza) | lotin | 4 | 6 | 0 | 2 | 0 | 4/6 |
| kontekst (baza) | kirill | 0 | 6 | 0 | 6 | 0 | 0/6 |

Talqin: kirill yozuvida analizator bazalardan yaxshi (4/6 vs 0–1/6), xato ogohlantirish 0; o‘tkazib yuborish har yozuvda 2/6 ≈ 33%. Bir xato ≈ 16,7 foiz punkt — kichik sintetik namuna. Sintetik kanal holatlari: 24/24.

## T guruhlari bo‘yicha qolganlar
| T | Holat | Sabab |
|---|---|---|
| T08 | BLOCKED | Haqiqiy Chrome’da ikonka → skan avtomatlashmadi (brended Chrome unpacked kengaytmani buyruq qatoridan yuklamaydi). Qo‘lda sinov o‘tkazilmagan |
| T36 | PARTIAL | Web va panel bir xil komponent; Chrome yon paneli haqiqiy brauzerda ko‘rilmagan; telefon/Windows — kelajak |
| T39 | NOT RUN | 10 kishilik pilot o‘tkazilmagan |
| T40 | NOT RUN | Video yozilmagan; ssenariy `docs/video.md` |
| T42 | PARTIAL | Avtomatik ZIP smoke o‘tdi; odam bilan qo‘llanma yurishi va jamoa maydonlari yo‘q |

## Ijro qatorlari (modullar)
| Modul | Holat | Dalil |
|---|---|---|
| M01 Kirish va panel | Bajarildi (web); panel kengaytmada qo‘lda ko‘rilmagan | `docs/evidence/M01/RESULT.md` |
| M02 Chrome ruxsati | Kod + qo‘riqchi unit-testlari; haqiqiy skan BLOCKED | M02 |
| M03 Tasvir va OCR | Bajarildi, e2e Chrome’da | M03 |
| M04 O‘zbekcha tahlil | Bajarildi | M04 |
| M05 Havola va profil | Bajarildi (lokal katalog) | M05 |
| M06 Natija va maxfiylik | Bajarildi | M06 |
| M07 Telegram identifikatsiyasi | Simulyator bilan bajarildi | M07 |
| M08 Taklif va shartlar | Bajarildi | M08 |
| M09 Band va yakun | Simulyator bilan bajarildi | M09 |
| M10 Nizo va tiklanish | Bajarildi (ikki worker, restart, reconcile) | M10 |
| M11 Sessiya va saqlash | Bajarildi (CSRF, Origin, cookie, migratsiya) | M11 |
| M12 Dizayn | 360/390/400/1366, 200% zoom, klaviatura, Tun rejimi — e2e; ekran o‘qigich NOT RUN | M12 |
| M13 O‘lchov | Bajarildi | M13 |
| M14 Paket | ZIP + smoke bajarildi | M14 |
| M15 Pilot va iqtisod | Xarajat jadvali bajarildi; pilot NOT RUN, NO-GO | M15, `docs/costs.csv`, `docs/pilot.md` |

## P0 qoldiqlar
- T08: haqiqiy Chrome’da kengaytma skanini qo‘lda sinash va dalil (ekran yozuvi) qo‘shish.
- Analizatorning nazoratdagi 4 ta o‘tkazib yuborishi: yangi qoida faqat yangi, alohida muzlatilgan to‘plamda baholanishi kerak (eski nazorat endi mustaqil emas).
