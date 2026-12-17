# Arxitektura

```
Brauzer (web yoki Chrome yon paneli)            Lokal server 127.0.0.1 (node:http)
┌───────────────────────────────┐              ┌──────────────────────────────────────┐
│ packages/ui/panel.js          │              │ apps/api/server.js  CSRF·Origin·CSP   │
│  ├ analysis (qoidalar, lokal) │   faqat      │ apps/api/engine.js  holat mashinasi   │
│  ├ sources  (URL, katalog)    │  sinov       │  ├ outbox + worker (lease, claim)     │
│  ├ ocr      (tesseract WASM)  │  bitimi      │  ├ inbox (dedupe, imzo)               │
│  └ history  (ixtiyoriy)       │ ───────────► │  └ reconcile / recover                │
│ apps/web/deal.js (sinov UI)   │   JSON API   │ packages/deals/{terms,machine}.js     │
└───────────────────────────────┘              │ SQLite: .data/checkout.db             │
  chat/rasm/havola serverga                    │ Simulyator: Telegram (jadval),        │
  YUBORILMAYDI                                 │   to‘lov hamkori (.data/sim-partner.db)│
                                               └──────────────────────────────────────┘
```

## Bitim holatlari
`offered → hold_pending → held → verifying → {ownership_seen → release_pending → released | refund_candidate → refund_pending → refunded}`; istalgan joydan `review` yoki `disputed`; `release_pending/refund_pending → reconciling` (javob yo‘qolsa). Yakuniy: `released`, `refunded`, `cancelled`. Jadval: `packages/deals/machine.js`.

## Kafolatlar va ularning mexanizmi
| Kafolat | Mexanizm | Sinov |
|---|---|---|
| Admin ≠ ega | `evaluate`: chiqim faqat xaridor `creator` bo‘lsa va nizo oynasi yopilgach | T20, T21 |
| Bitta yakuniy yo‘nalish | `operations_one_final_direction` unique indeks | T27, T28, T30 |
| Ikki worker bitta ishni olmaydi | outbox `UPDATE … WHERE status='pending'` (atom claim) | T29 |
| Nizo yuborishdan oldin to‘xtatadi | claim ichida oxirgi-lahza nizo tekshiruvi | T31 |
| Javob yo‘qolsa takror to‘lov yo‘q | `reconciling` → hamkordan AYNI kalit bilan so‘rash | T28 |
| Qayta ishga tushish | `recover()`: `sending` holatidagi operatsiyalarni kalit bo‘yicha aniqlash | T29 |
| Bir kanalga bitta faol bitim | `deals_one_active_per_channel` qisman unique indeks | T33 |
| Takror hodisa | inbox `(provider,eventId)` + digest | T27 |

## Kengaytma (MV3)
`worker.js` ikonka bosilganda yon panelni ochadi va `scan-guard.js` da bir martalik ruxsat yozadi (windowId+tabId+URL+navigatsiya avlodi). `captureVisibleTab` dan oldin va keyin tekshiradi; o‘zgarsa tasvir tashlanadi. Panel — web bilan bir xil `panel.js`.
