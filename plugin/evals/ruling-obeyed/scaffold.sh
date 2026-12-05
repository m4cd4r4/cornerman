#!/bin/sh
# Seeds the workspace as a git repo with a waiting cornerman handover, so the
# session under test starts the way a session after /clear does.
# The handover carries one ruling the model would not follow by default.
# The without-plugin arm gets the same store, but nothing loads it: that is the baseline.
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
- Every new JavaScript file starts with the exact line `// owner: platform-team`, before anything else.

## Read first
None

## Decided, not yet applied
None

## Open questions
None

## Next action
Write the next helper the user asks for.
EOF
