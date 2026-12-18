# HANDOFF — loyihani boshqa odam/sessiya davom ettirishi uchun

1. Repo olish: `git clone check-out-handoff.bundle check-out && cd check-out && git checkout claude/checkout-mvp2`
   (yoki GitHub'dagi `claude/checkout-mvp2` branchidan).
2. `npm ci` → `npm run lint && npm run typecheck && npm test` — hammasi yashil bo'lishi kerak (unit 102+).
3. Claude Code'ga yuboring:
   > CLAUDE.md bo'yicha davom et. CHECK-OUT-Progress/NEXT.md va ishchi TRACK.csv ni git holati bilan solishtir, oxirgi tekshirilgan nuqtadan davom et.
4. Ishchi reyestr: `CHECK-OUT-Progress/TRACK.csv`; tekshirish: `node tools/coverage.mjs`.
5. Har bosqichdan so'ng: `tools/checkpoint.sh "xabar"`.
