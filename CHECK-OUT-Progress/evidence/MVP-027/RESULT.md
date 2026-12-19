# MVP-027 — Accessibility va lokalizatsiya (PARTIAL) · T37 (PARTIAL)

Sana: 2026-12-19 · Muhit: Windows 11, Node 26.14.0, Google Chrome (Playwright) · Tashqi a11y kutubxonasi ishlatilmagan: tekshiruvlar real build ustida sahifa ichida.

| Mezon | Natija | Dalil |
|---|---|---|
| Contrast (WCAG 2.1 AA, 4.5:1) | 3 palitra × kun/tun: `--text`, `--text-2`, `--text-3` fonga, tugma matni aksentga. **Topilma:** ruby/tun tugma matni 4.42:1 edi → aksent `#DC354F` → `#E0425B` (4.83:1) | `contrast.json`, e2e `[MVP-027] contrast` |
| Screen reader tuzilmasi | 15 asosiy ekran × uz/ru/en: har bir tugma/havola/maydonning nomi bor, `img` da `alt`, bitta `h1`, `main` landmark, takroriy `id` yo‘q, `html[lang]` tilga mos (`uz-Latn`, `ru`, `en`) | `structure.json`, e2e `[MVP-027][T37] screen-reader structure` |
| Klaviatura | Xabar tekshiruvi faqat klaviatura bilan: yozish → Tab → Enter → natija `aria-live` hududiga yetadi; fokus halqasi ko‘rinadi; 200% zoomda gorizontal skroll yo‘q. Skip link va Escape/fokus qaytishi avvaldan `[M12.02]` | e2e `[MVP-027][T37] keyboard only`, `[M12.02]`, `[M12.03]` |
| i18n kalit | uz/ru/en kalitlari bir xil, bo‘sh qiymat yo‘q, `{n}`/`{list}` o‘rinbosarlar mos, koddagi har bir `t('…')` mavjud, har bir risk qoidasi uch tilda nomlangan | unit `tests/unit/i18n.test.mjs` 3/3 |

## Nega PARTIAL
Haqiqiy ekran o‘quvchi (Windows Narrator/NVDA, Android TalkBack, iOS VoiceOver) bilan qo‘lda o‘qish o‘tkazilmagan. Avtomatik tekshiruv tuzilmani tasdiqlaydi, lekin o‘qish tartibi va talaffuzni emas. Qo‘lda protokol: asosiy ekran → «Tekshirish» → xabar → natija → sessiya → profil, har birida e’lon qilingan matnni yozib olish.

Tekshiruvlar: lint 0 · typecheck OK · unit 195/195 · e2e 63/63 · SINOV-60 FP 0.
