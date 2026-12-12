"""cornerman's four concepts: one number and one colour each, the same in every figure.

Numbers follow the order things happen in a session, the same order as the README's
"What it does" bullets. The handover is cornerman's central idea, so it takes the
product accent (the extension's own teal). Grey means Claude Code itself, unchanged.
"""

from figkit import PALETTE, set_accent

set_accent("#0f8b7e")  # extension/src/sidebar-page.ts uses #17867c / #2fb5a8

NUDGE = {"n": 1, "name": "Nudge", "colour": PALETTE["amber"]}  # the pie fills towards it
RELAY = {"n": 2, "name": "Relay", "colour": PALETTE["blue"]}
IDLE = {"n": 3, "name": "Idle", "colour": PALETTE["purple"]}
HANDOVER = {"n": 4, "name": "Handover", "colour": PALETTE["accent"]}
