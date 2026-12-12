"""How it works: the parts and the loop between them.

Writes how-it-works.png and .svg (760 wide) and how-it-works-narrow.png and .svg (460
wide, same layout with the parts' names wrapped) for phones and narrow columns.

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
    # concept, label, part on the left (lines), when it acts, what it does, mono
    (NUDGE, "Nudge", ["Stop + PostToolUse", "hooks"], "past the nudge size",
     "asks Claude to save a handover", False),
    (RELAY, "Relay", ["relay mod"], "when the turn ends", "/clear, then continues", True),
    (IDLE, "Idle", ["relay mod:", "idle timer"], "before the cache expires",
     "hands over while the cache is warm", False),
    (HANDOVER, "Left on screen", ["SessionEnd hook"], "after the clear",
     "tables, lists, paths one click away", False),
]

WIDE = {
    "size": (760, 450), "title": [TITLE], "wrap_parts": False,
    "left": (24, 62, 260, 362), "right": (420, 62, 736, 362), "row_y0": 116, "row_pitch": 58,
    "store": (40, 322, 204, 30), "return_x": (578, 204), "return_y": 392, "return_label": (391, 412),
    "ext": (24, 384, 136, 52),
}
NARROW = {
    "size": (460, 584), "title": ["cornerman plugs into Claude Code", "without changing it"],
    "wrap_parts": True,
    "left": (16, 92, 166, 452), "right": (196, 92, 444, 452), "row_y0": 150, "row_pitch": 72,
    "store": (28, 398, 126, 44), "return_x": (320, 120), "return_y": 474, "return_label": (300, 496),
    "ext": (16, 514, 150, 52),
}


def draw(L, stem):
    c = Canvas(*L["size"])
    for j, line in enumerate(L["title"]):
        c.text(32 if not L["wrap_parts"] else 20, 40 + 26 * j, line, size=19, weight=600)
    lx0, ly0, lx1, ly1 = L["left"]
    rx0, ry0, rx1, ry1 = L["right"]

    left = c.card(lx0, ly0, lx1 - lx0, ly1 - ly0)
    lin = (left[0] + 10, left[1] + 4, left[2] - 10, left[3] - 4)
    c.text(lx0 + 16, ly0 + 26, "cornerman", size=14, weight=600, within=lin)
    right = c.card(rx0, ry0, rx1 - rx0, ry1 - ry0)
    rin = (right[0] + 10, right[1] + 4, right[2] - 10, right[3] - 4)
    c.text(rx0 + 16, ry0 + 26, "Claude Code (unchanged)", size=14, weight=600, color=MUTED,
           within=rin)

    for i, (concept, label, part, when, does, mono) in enumerate(ROWS):
        y = L["row_y0"] + L["row_pitch"] * i
        colour = concept["colour"]
        lines = part if L["wrap_parts"] else [" ".join(part).replace(": ", ": ")]
        for j, line in enumerate(lines):
            c.text(lx0 + 16, y + 4 + 16 * j, line, size=11.5, mono=True, within=lin)
        c.arrow([(lx1 + 2, y), (rx0 - 2, y)], colour, lw=2.2, size=8 if L["wrap_parts"] else 9)
        bx = rx0 + 26
        c.badge(bx, y, concept["n"], colour)
        c.text(bx + 16, y + 4.5, label, size=13, weight=600, within=rin)
        pill_x = bx + 16 + c.measure(label, 13, 600) + 8
        pill = c.pill(pill_x, y - 11, when, colour, size=11, pad=8, h=21)
        assert pill[2] <= rin[2], f"pill {when!r} runs out of the Claude Code card"
        c.text(bx + 16, y + 25, does, size=11 if mono else 11.5, mono=mono, color=MUTED,
               within=rin)

    sx, sy, sw, sh = L["store"]  # the store
    store = c.rect(sx, sy, sw, sh, fill=PALETTE["bg"], stroke=HANDOVER["colour"], lw=1.6,
                   radius=7, z=3)
    sin = (store[0] + 6, store[1], store[2] - 6, store[3])
    if L["wrap_parts"]:
        c.text(sx + 12, sy + 19, "~/.cornerman", size=11.5, weight=500, mono=True, within=sin)
        c.text(sx + 12, sy + 36, "handovers", size=11.5, color=MUTED, within=sin)
    else:
        c.text(sx + 12, sy + 20, "~/.cornerman", size=11.5, weight=500, mono=True, within=sin)
        c.text(sx + 114, sy + 20, "handovers", size=11.5, color=MUTED, within=sin)

    # the return arrow: Claude Code back to the store
    (from_x, to_x), ry = L["return_x"], L["return_y"]
    c.arrow([(from_x, ry1 + 2), (from_x, ry), (to_x, ry), (to_x, store[3] + 1)],
            HANDOVER["colour"], lw=2, dash=(6, 4))
    c.text(*L["return_label"], "the handover, and what was on screen", size=12, anchor="center")

    ex, ey, ew, eh = L["ext"]  # the VS Code extension reads the store
    ext = c.card(ex, ey, ew, eh)
    ein = (ext[0] + 8, ext[1] + 2, ext[2] - 8, ext[3] - 2)
    mid = ex + ew / 2
    c.text(mid, ey + 21, "VS Code extension", size=12, weight=600, anchor="center", within=ein)
    c.text(mid, ey + 38, "reads the store", size=11, color=MUTED, anchor="center", within=ein)
    c.arrow([(mid, ey - 1), (mid, store[3] + 1)], MUTED, lw=1.6, size=8)

    c.save(Path(__file__).with_name(stem))


def main():
    draw(WIDE, "how-it-works")
    draw(NARROW, "how-it-works-narrow")


if __name__ == "__main__":
    main()
