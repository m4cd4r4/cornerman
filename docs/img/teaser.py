"""Teaser: "Each clear starts the next message cheap again".

Writes teaser.png and teaser.svg (760 wide, chart left, cards right) and teaser-narrow.png
and .svg (460 wide, chart on top, cards below) for phones and narrow columns.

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

GREY, MUTED = PALETTE["grey"], PALETTE["grey_ink"]
AMBER, TEAL = NUDGE["colour"], HANDOVER["colour"]

TITLE = "Each clear starts the next message cheap again"
BEFORE, AFTER = 7, 5  # messages before and after the clear
NEW, NOTE = 14, 10  # heights of the new message and of the handover note
HEADINGS = ["Goal", "Next action", "State", "Decisions already made", "Do not"]
LEFT_ON_SCREEN = [("table", "Rounding cases"), ("list", "Receipt checks"), ("path", "src/cart.js")]

WIDE = {
    "size": (760, 350), "title": [TITLE], "title_size": 19,
    "x0": 50, "step": 34, "bar_w": 22, "base": 300, "rise": 20, "label": 12,
    "pill_y": 82, "ghost_label": (408, 72), "reread_label": (44, 140), "reread_from": (150, 150),
    "note_label_dx": -78, "per_message_dy": 32,
    "cards": [(536, 62, 204, 150), (536, 222, 204, 98)],
}
NARROW = {
    "size": (460, 620), "title": ["Each clear starts the next", "message cheap again"],
    "title_size": 21,
    "x0": 30, "step": 28, "bar_w": 18, "base": 372, "rise": 17, "label": 13,
    "pill_y": 126, "ghost_label": (330, 178), "reread_label": (22, 190), "reread_from": (110, 198),
    "note_label_dx": -60, "per_message_dy": 52,
    "cards": [(16, 440, 214, 164), (240, 440, 204, 164)],
}


def chart(c, L):
    x0, step, bw, base, rise, ls = L["x0"], L["step"], L["bar_w"], L["base"], L["rise"], L["label"]

    def bar_x(i):
        return x0 + i * step

    tops = []
    for i in range(BEFORE):  # bars before the clear
        x, reread = bar_x(i), rise * i
        c.rect(x, base - NEW, bw, NEW, fill=GREY, z=2)
        if reread:
            c.rect(x, base - NEW - reread, bw, reread, fill=AMBER, z=2)
        tops.append((x + bw / 2, base - NEW - reread))

    clear_x = bar_x(BEFORE) - (step - bw) / 2  # the clear
    c.line(clear_x, L["pill_y"] + 24, clear_x, base + 6, TEAL, lw=2.5, dash=(6, 4))
    c.pill(clear_x, L["pill_y"], "handover + clear", TEAL, filled=True, size=ls, anchor="center")

    for k in range(AFTER):  # bars after the clear
        x, reread = bar_x(BEFORE + k), rise * k
        c.rect(x, base - NEW, bw, NEW, fill=GREY, z=2)
        c.rect(x, base - NEW - NOTE, bw, NOTE, fill=TEAL, z=2)
        if reread:
            c.rect(x, base - NEW - NOTE - reread, bw, reread, fill=AMBER, z=2)
    last_x = bar_x(BEFORE + AFTER - 1)
    last_top = base - NEW - NOTE - rise * (AFTER - 1)
    c.line(x0 - 10, base, last_x + bw + 10, base, PALETTE["line"], lw=1.5)

    # the climb with no clear, and the gap
    ghost_top = base - NEW - rise * (BEFORE + AFTER - 1)
    c.line(tops[-1][0], tops[-1][1], last_x + bw / 2, ghost_top, MUTED, lw=1.8, dash=(7, 5))
    c.text(*L["ghost_label"], "with no clear", size=ls, color=MUTED, anchor="right")
    bx = last_x + bw + 6
    c.bracket(bx, ghost_top, last_top)
    mid = (ghost_top + last_top) / 2
    c.text(bx + 14, mid - 3, "not", size=ls + 0.5, weight=600)
    c.text(bx + 14, mid + ls + 1, "re-read", size=ls + 0.5, weight=600)

    # labels beside the things they name
    c.line(*L["reread_from"], bar_x(5) + 6, base - NEW - rise * 4.3, MUTED, lw=1)
    c.text(*L["reread_label"], "re-reading the chat so far", size=ls, color=MUTED)
    first = bar_x(0) + bw / 2
    c.line(first, base + 2, first, base + 18, MUTED, lw=1)
    c.text(x0 - 6, base + 32, "your new message", size=ls, color=MUTED)
    note_x = bar_x(BEFORE) + bw / 2
    c.line(note_x, base - NEW - NOTE / 2, note_x + L["note_label_dx"] + 40, base + 18, MUTED, lw=1)
    c.text(note_x + L["note_label_dx"] + 40, base + 32, "the handover note", size=ls,
           color=MUTED, anchor="center")
    c.text(last_x + bw + 10, base + L["per_message_dy"], "one bar per message", size=ls - 1, color=MUTED,
           anchor="right")


def cards(c, L):
    (hx, hy, hw, hh), (lx, ly, lw, lh) = L["cards"]
    box = c.card(hx, hy, hw, hh, stroke=TEAL, lw=2)  # the handover
    inner = (box[0] + 8, box[1] + 4, box[2] - 8, box[3] - 4)
    c.badge(hx + 18, hy + 20, HANDOVER["n"], TEAL)
    c.text(hx + 34, hy + 24, "The handover", size=13, weight=600, within=inner)
    c.text(hx + 16, hy + 48, "# Cart totals rounding", size=11.5, weight=500, mono=True,
           within=inner)
    for j, h in enumerate(HEADINGS):
        c.text(hx + 16, hy + 68 + 16 * j, f"## {h}", size=11, mono=True, color=MUTED, within=inner)

    box = c.card(lx, ly, lw, lh, stroke=TEAL, lw=1.2)  # left on screen
    inner = (box[0] + 8, box[1] + 4, box[2] - 8, box[3] - 4)
    c.text(lx + 16, ly + 22, "Left on screen", size=13, weight=600, within=inner)
    for j, (kind, item) in enumerate(LEFT_ON_SCREEN):
        y = ly + 44 + 18 * j
        c.text(lx + 16, y, kind, size=11, mono=True, color=MUTED, within=inner)
        c.text(lx + 64, y, item, size=11, mono=True, within=inner)


def draw(L, stem):
    c = Canvas(*L["size"])
    for j, line in enumerate(L["title"]):
        c.text(L["x0"] - 18 if len(L["title"]) > 1 else 32, 40 + j * (L["title_size"] + 7),
               line, size=L["title_size"], weight=600)
    chart(c, L)
    cards(c, L)
    c.save(Path(__file__).with_name(stem))


def main():
    draw(WIDE, "teaser")
    draw(NARROW, "teaser-narrow")


if __name__ == "__main__":
    main()
