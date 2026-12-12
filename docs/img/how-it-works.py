"""How it works: the parts and the loop between them. Writes how-it-works.png and .svg.

Laid out the way the system sits (docs/HOW-IT-WORKS.md, "What's inside"):

- Left, white card: cornerman. One line per part, each on the same row as the Claude
  Code surface it acts on: the Stop and PostToolUse hooks (nudge), the relay mod (relay),
  the relay mod's idle timer (idle) and the SessionEnd hook (left on screen). At the
  bottom, the store, ~/.cornerman, outlined in the handover's teal.
- Right, grey title: Claude Code, unchanged. Four rows, numbered and coloured as in every
  other figure, each with a pill saying when it acts and a line saying what it does.
- Arrows: one per row, in that row's colour, from the part to the surface.
- The return arrow closes the loop: from Claude Code back to the store, labelled with
  what travels on it, the handover and what was on screen. The SessionStart hook loads it
  into the fresh chat after /clear.
- Bottom left: the VS Code extension, which reads the same store.
"""

from pathlib import Path

from concepts import HANDOVER, IDLE, NUDGE, RELAY
from figkit import PALETTE, Canvas

INK, MUTED = PALETTE["ink"], PALETTE["grey_ink"]

TITLE = "cornerman plugs into Claude Code without changing it"

ROWS = [
    # concept, label, part on the left, when it acts, what it does
    (NUDGE, "Nudge", "Stop + PostToolUse hooks", "past the nudge size",
     "asks Claude to save a handover", False),
    (RELAY, "Relay", "relay mod", "when the turn ends",
     "/clear, then continues", True),
    (IDLE, "Idle", "relay mod: idle timer", "before the cache expires",
     "hands over while the cache is warm", False),
    (HANDOVER, "Left on screen", "SessionEnd hook", "after the clear",
     "tables, lists, paths one click away", False),
]
ROW_Y0, ROW_PITCH = 116, 58  # first row's centre line, row spacing
LEFT = (24, 62, 260, 362)  # cornerman card
RIGHT = (420, 62, 736, 362)  # Claude Code card


def main():
    c = Canvas(760, 450)
    c.text(32, 40, TITLE, size=19, weight=600)

    left = c.card(LEFT[0], LEFT[1], LEFT[2] - LEFT[0], LEFT[3] - LEFT[1])
    lin = (left[0] + 10, left[1] + 4, left[2] - 10, left[3] - 4)
    c.text(40, 88, "cornerman", size=14, weight=600, within=lin)

    right = c.card(RIGHT[0], RIGHT[1], RIGHT[2] - RIGHT[0], RIGHT[3] - RIGHT[1])
    rin = (right[0] + 10, right[1] + 4, right[2] - 10, right[3] - 4)
    c.text(436, 88, "Claude Code (unchanged)", size=14, weight=600, color=MUTED, within=rin)

    for i, (concept, label, part, when, does, mono) in enumerate(ROWS):
        y = ROW_Y0 + ROW_PITCH * i
        colour = concept["colour"]
        c.text(40, y + 4, part, size=11.5, mono=True, within=lin)
        c.arrow([(LEFT[2] + 2, y), (RIGHT[0] - 2, y)], colour, lw=2.2)
        c.badge(446, y, concept["n"], colour)
        c.text(462, y + 4.5, label, size=13, weight=600, within=rin)
        pill_x = 462 + c.measure(label, 13, 600) + 10
        pill = c.pill(pill_x, y - 11, when, colour, size=11, pad=9, h=21)
        assert pill[2] <= rin[2], f"pill {when!r} runs out of the Claude Code card"
        c.text(462, y + 25, does, size=11 if mono else 11.5, mono=mono, color=MUTED, within=rin)

    # the store
    store = c.rect(40, 322, 204, 30, fill=PALETTE["bg"], stroke=HANDOVER["colour"], lw=1.6,
                   radius=7, z=3)
    c.text(52, 342, "~/.cornerman", size=11.5, weight=500, mono=True,
           within=(store[0] + 6, store[1], store[2] - 6, store[3]))
    c.text(154, 342, "handovers", size=11.5, color=MUTED,
           within=(store[0] + 6, store[1], store[2] - 6, store[3]))

    # the return arrow: Claude Code back to the store
    c.arrow([(578, RIGHT[3] + 2), (578, 392), (204, 392), (204, store[3] + 1)],
            HANDOVER["colour"], lw=2, dash=(6, 4))
    c.text(391, 412, "the handover, and what was on screen", size=12, anchor="center")

    # the VS Code extension reads the store
    ext = c.card(24, 384, 136, 52)
    ein = (ext[0] + 8, ext[1] + 2, ext[2] - 8, ext[3] - 2)
    c.text(92, 405, "VS Code extension", size=12, weight=600, anchor="center", within=ein)
    c.text(92, 422, "reads the store", size=11, color=MUTED, anchor="center", within=ein)
    c.arrow([(92, ext[1] - 1), (92, store[3] + 1)], MUTED, lw=1.6, size=8)

    c.save(Path(__file__).with_name("how-it-works"))


if __name__ == "__main__":
    main()
