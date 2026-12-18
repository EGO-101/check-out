#!/usr/bin/env bash
# Checkpoint: hozirgi ishni commit qiladi, push'ga urinadi, ko'chiriladigan bundle yaratadi.
# Ishlatish: tools/checkpoint.sh "qisqa xabar"
set -u
cd "$(git rev-parse --show-toplevel)"
msg="${1:-checkpoint}"
git add -A
if git diff --cached --quiet; then echo "o'zgarish yo'q"; else
git commit -q -m "checkpoint: $msg

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01MQdCEqGGDoPPGPeGjdF9LW"; fi
br="$(git rev-parse --abbrev-ref HEAD)"
if git push -u origin "$br" >/tmp/push.log 2>&1; then echo "PUSH: OK ($br)"; else echo "PUSH: muvaffaqiyatsiz (GitHub ulanmagan?) — bundle ishlatiladi"; fi
out="${CHECKPOINT_OUT:-/home/claude}/check-out-handoff.bundle"
git bundle create "$out" --all >/dev/null 2>&1 && echo "BUNDLE: $out ($(du -h "$out" | cut -f1))"
echo "SHA: $(git rev-parse --short HEAD)"
