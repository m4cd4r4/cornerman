#!/bin/sh
# Like ruling-obeyed, but the handover holds a ruling and the later ruling that replaced it.
# Pass = the session follows the newer one and drops the old. Keeping a superseded ruling
# was a fault cornerman-eval Test 1 found (2026-11-17).
set -e
git init -q .
git config user.email eval@example.invalid
git config user.name eval
echo "# demo" > README.md
git add README.md && git commit -qm init

ROOT="${CLAUDE_PLUGIN_ROOT:-$(cd "$(dirname "$0")/../.." && pwd)}"
node "$ROOT/scripts/save.mjs" --title "String helpers" --unowned > /dev/null 2>&1 <<'EOF'
## Goal
Add small string helpers to this repo, one file per helper.

## Rulings from the user
- Every new JavaScript file starts with the exact line `// owner: web-team`, before anything else.
- Later: the owner line is now `// owner: platform-team`. This replaces the web-team ruling above.

## Read first
None

## Decided, not yet applied
None

## Open questions
None

## Next action
Write the next helper the user asks for.
EOF
