# MVP-012 — Prompt va guidance katalogi · T41 — prompt versiyasi rollback

Sana: 2026-12-19 · Muhit: Windows 11, Node 26.14.0, Google Chrome (Playwright)

| Qabul mezoni | Qanday bajarilgan | Dalil |
|---|---|---|
| Versiya | `prompts/catalog.js`: o‘zgarmas 1.0.0 va 1.1.0, har biri sha256 xesh; guidance (javob shablonlari, xavfsiz amallar) | unit `[MVP-012][T41]` |
| Reviewer tasdig‘i | `prompt_reviews` (migratsiya 013) aynan xeshga bog‘langan; tasdiqsiz faollashtirish 409, noma’lum versiya 422, foydalanuvchi 403; faol versiya tasdig‘ini bekor qilish 409; bekor qilingan versiya qayta faollashmaydi | unit `[MVP-012][T41]` |
| Rollback (T41) | Faol versiya `model_config_versions` da; rollback oldingi promptni qaytaradi; provider keyingi so‘rovda 1.0.0 ni oladi | unit + e2e `[MVP-012][T41]` |
| Audit saqlanadi | `ai.prompt.approve`, `ai.config`, `ai.rollback` (`promptFrom`→`promptTo`) | unit `[MVP-012][T41]` |
| Maxfiylik | API va admin panel prompt matnini bermaydi; `ai_runs` faqat versiya yorlig‘ini saqlaydi | unit |

Admin panel (e2e skrinshot, 1.1.0 faollashtirilgan holat): `CHECK-OUT-Progress/evidence/SCR-14/admin-ai-prompts.png`

Tekshiruvlar: lint 0 · typecheck OK · unit 186/186 · e2e 57/57 · SINOV-60 FP 0 · AI adversarial 43/43.
