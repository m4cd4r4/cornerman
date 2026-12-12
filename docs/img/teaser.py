"""Teaser: "Each clear starts the next message cheap again". Writes teaser.png and teaser.svg.

The README's opening figure, and the hero on the product page. It shows the one idea a
newcomer needs: Claude reads the whole chat again on every message, so each message reads
more than the last, and a clear with a handover starts that climb again from a short note.

Left, the chart. One bar per message:
- grey, the bottom: your new message (the work itself, unchanged by cornerman);
- amber, above it: re-reading the chat so far. It grows by one step per message. Amber is
  the nudge's colour, because the context pie that fills towards the nudge measures this;
- teal, after the clear: the handover note, a thin slice, read in place of the old chat.
The teal dashed line marks the handover and clear. The grey dashed line carries the climb
on as if there had been no clear, and the bracket marks the gap: what was not re-read.

Right, what carries over: the handover note's real headings (from the save skill, as in
docs/HOW-IT-WORKS.md) and a left-on-screen list, the tables, lists and paths kept from the
cleared chat.

A sketch, so no numbers anywhere. The bracket says "not re-read", not "saved": on a whole
build the relay costs about the same as auto-compaction (docs/RESEARCH.md), because the
long chat's re-reads are cheap cache reads.
"""

from pathlib import Path

from concepts import HANDOVER, NUDGE
from figkit import PALETTE, Canvas

GREY, INK, MUTED = PALETTE["grey"], PALETTE["ink"], PALETTE["grey_ink"]
AMBER, TEAL = NUDGE["colour"], HANDOVER["colour"]

TITLE = "Each clear starts the next message cheap again"
BEFORE, AFTER = 7, 5  # messages before and after the clear
X0, STEP, BAR_W = 50, 34, 22  # first bar's left edge, bar pitch, bar width
BASE, NEW, NOTE, RISE = 300, 14, 10, 20  # baseline y; heights of new message, note, one step


def bar_x(i: int) -> float:
    return X0 + i * STEP


def main():
    c = Canvas(760, 350)
    c.text(32, 40, TITLE, size=19, weight=600)

    # bars before the clear
    tops = []
    for i in range(BEFORE):
        x, reread = bar_x(i), RISE * i
        c.rect(x, BASE - NEW, BAR_W, NEW, fill=GREY, z=2)
        if reread:
            c.rect(x, BASE - NEW - reread, BAR_W, reread, fill=AMBER, z=2)
        tops.append((x + BAR_W / 2, BASE - NEW - reread))

    # the clear
    clear_x = bar_x(BEFORE) - (STEP - BAR_W) / 2
    c.line(clear_x, 106, clear_x, BASE + 6, TEAL, lw=2.5, dash=(6, 4))
    c.pill(clear_x, 82, "handover + clear", TEAL, filled=True, size=12, anchor="center")

    # bars after the clear
    for k in range(AFTER):
        x, reread = bar_x(BEFORE + k), RISE * k
        c.rect(x, BASE - NEW, BAR_W, NEW, fill=GREY, z=2)
        c.rect(x, BASE - NEW - NOTE, BAR_W, NOTE, fill=TEAL, z=2)
        if reread:
            c.rect(x, BASE - NEW - NOTE - reread, BAR_W, reread, fill=AMBER, z=2)
    last_x = bar_x(BEFORE + AFTER - 1)
    last_top = BASE - NEW - NOTE - RISE * (AFTER - 1)
    c.line(40, BASE, last_x + BAR_W + 10, BASE, PALETTE["line"], lw=1.5)

    # the climb with no clear, and the gap
    ghost_top = BASE - NEW - RISE * (BEFORE + AFTER - 1)
    c.line(tops[-1][0], tops[-1][1], last_x + BAR_W / 2, ghost_top, MUTED, lw=1.8, dash=(7, 5))
    c.text(408, 72, "with no clear", size=12, color=MUTED, anchor="right")
    bx = last_x + BAR_W + 6
    c.bracket(bx, ghost_top, last_top)
    mid = (ghost_top + last_top) / 2
    c.text(bx + 14, mid - 3, "not", size=12.5, weight=600)
    c.text(bx + 14, mid + 13, "re-read", size=12.5, weight=600)

    # labels beside the things they name
    c.line(150, 150, bar_x(5) + 6, 200, MUTED, lw=1)
    c.text(44, 140, "re-reading the chat so far", size=12, color=MUTED)
    c.line(bar_x(0) + BAR_W / 2, BASE + 2, bar_x(0) + BAR_W / 2, 318, MUTED, lw=1)
    c.text(44, 332, "your new message", size=12, color=MUTED)
    note_x = bar_x(BEFORE) + BAR_W / 2
    c.line(note_x, BASE - NEW - NOTE / 2, note_x + 22, 318, MUTED, lw=1)
    c.text(note_x + 10, 332, "the handover note", size=12, color=MUTED)
    c.text(last_x + BAR_W + 10, 318, "one bar per message", size=11, color=MUTED, anchor="right")

    # card: the handover
    box = c.card(536, 62, 204, 150, stroke=TEAL, lw=2)
    inner = (box[0] + 8, box[1] + 4, box[2] - 8, box[3] - 4)
    c.badge(554, 82, HANDOVER["n"], TEAL)
    c.text(570, 86, "The handover", size=13, weight=600, within=inner)
    c.text(552, 110, "# Cart totals rounding", size=11.5, weight=500, mono=True, within=inner)
    for j, h in enumerate(["Goal", "Next action", "State", "Decisions already made", "Do not"]):
        c.text(552, 130 + 16 * j, f"## {h}", size=11, mono=True, color=MUTED, within=inner)

    # card: left on screen
    box = c.card(536, 222, 204, 98, stroke=TEAL, lw=1.2)
    inner = (box[0] + 8, box[1] + 4, box[2] - 8, box[3] - 4)
    c.text(552, 244, "Left on screen", size=13, weight=600, within=inner)
    for j, (kind, item) in enumerate([("table", "Rounding cases"), ("list", "Receipt checks"),
                                      ("path", "src/cart.js")]):
        y = 266 + 18 * j
        c.text(552, y, kind, size=11, mono=True, color=MUTED, within=inner)
        c.text(600, y, item, size=11, mono=True, within=inner)

    c.save(Path(__file__).with_name("teaser"))


if __name__ == "__main__":
    main()
