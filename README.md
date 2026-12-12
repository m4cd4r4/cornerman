<a href="https://marketplace.visualstudio.com/items?itemName=macdara.cornerman"><img alt="VS Code extension" src="https://img.shields.io/badge/VS%20Code-extension-262626?style=flat-square&labelColor=0a0a0a"></a> <a href="#install"><img alt="Claude Code plugin" src="https://img.shields.io/badge/Claude%20Code-plugin-262626?style=flat-square&labelColor=0a0a0a"></a> <a href="https://open-vsx.org/extension/macdara/cornerman"><img alt="Open VSX" src="https://img.shields.io/badge/Open%20VSX-Cursor%2C%20VSCodium-262626?style=flat-square&labelColor=0a0a0a"></a> <a href="https://github.com/m4cd4r4/cornerman/actions/workflows/test.yml"><img alt="Tests on Windows, macOS and Linux" src="https://img.shields.io/github/actions/workflow/status/m4cd4r4/cornerman/test.yml?branch=main&style=flat-square&label=tests&labelColor=0a0a0a"></a> <a href="LICENSE"><img alt="Licence: MIT" src="https://img.shields.io/badge/licence-MIT-262626?style=flat-square&labelColor=0a0a0a"></a>

[Product page](https://macdaraomurchu.com/products/cornerman/) · [Install](#install) · [Features](#features) · [Changelog](CHANGELOG.md)

The longer a Claude Code chat gets, the more each message costs, because Claude reads the whole chat again every time. Clearing it starts you fresh, but the new chat has no idea what you were working on.

<picture>
  <source media="(max-width: 600px)" srcset="docs/img/teaser-narrow.png">
  <img src="docs/img/teaser.png" width="100%" alt="A sketch titled Each clear starts the next message cheap again. One bar per message. Each bar has a small grey part at the bottom, your new message, and an amber part above it, re-reading the chat so far, which grows with every message, so the bars climb. After the seventh message a teal dashed line marks a handover and clear. The next bar drops back to a short one: the grey new message plus a thin teal slice, the handover note, read in place of the old chat. The climb then starts again from there. A grey dashed line labelled with no clear carries the old climb on, and a bracket between it and the last bar marks the gap as not re-read. On the right, a card numbered 4, The handover, shows a real note's headings: Cart totals rounding, Goal, Next action, State, Decisions already made, Do not. Below it, a card titled Left on screen lists a table, Rounding cases, a list, Receipt checks, and a path, src/cart.js. The sketch has no numbers on it.">
</picture>

When a Claude Code chat gets long, Cornerman saves a handover, clears the chat and carries on by itself, up to the number of clears you set. Tables, lists, links and paths from the cleared chat stay one click away.

1. **Nudge: a reminder before the chat gets heavy.** Past a size you choose, 250k tokens by default, Claude is asked to save a handover.
2. **Relay: it clears and carries on by itself.** After the save, Cornerman clears the chat and the fresh chat continues from the handover, up to the number of clears you allow.
3. **Idle: a handover before the cache runs out.** If you step away, it hands over while the prompt cache is still warm, so your first message back does not pay to rewrite the whole chat.
4. **Handover: the thread survives the clear.** A short note of the goal, the next action, where things stand, the decisions made and what already failed, plus the tables, lists, links and paths left on screen.

## Install

Plugin (in your terminal):

```
claude plugin marketplace add https://github.com/m4cd4r4/cornerman
claude plugin install cornerman@cornerman
```

You need Node 18 or later and git. On Windows, Claude Code runs plugin hooks through Git Bash, which comes with Git for Windows.

Extension: search "cornerman" in VS Code, or

```
code --install-extension macdara.cornerman
```

It is also on [Open VSX](https://open-vsx.org/extension/macdara/cornerman) for VSCodium and Cursor.

## What you'll see first

A pie in the VS Code status bar shows how full the chat is. Nothing else happens until the chat reaches 250k tokens. To see a handover sooner, hover the pie and click Hand over now.

## How it works

<picture>
  <source media="(max-width: 600px)" srcset="docs/img/how-it-works-narrow.png">
  <img src="docs/img/how-it-works.png" width="100%" alt="A diagram titled cornerman plugs into Claude Code without changing it. On the left, a card for cornerman lists its parts, one per row: the Stop and PostToolUse hooks, the relay mod, the relay mod's idle timer, and the SessionEnd hook, with the store, ~/.cornerman, holding the handovers at the bottom. On the right, a card for Claude Code, marked unchanged, has four matching rows, each joined to its part by an arrow in its own colour. 1, Nudge, amber, past the nudge size: asks Claude to save a handover. 2, Relay, blue, when the turn ends: /clear, then continues. 3, Idle, purple, before the cache expires: hands over while the cache is warm. 4, Left on screen, teal, after the clear: tables, lists and paths one click away. A teal dashed arrow runs from Claude Code back to the store, labelled the handover, and what was on screen. Below the store, the VS Code extension reads the store.">
</picture>

Each part acts at its own moment. The handovers are plain text in `~/.cornerman`, and after `/clear` the SessionStart hook loads the waiting one into the fresh chat. Every hook, setting and file: [How it works](docs/HOW-IT-WORKS.md).

## Watch a handover run

The context fills, Claude saves a handover, and the fresh session carries on from it.

<img src="docs/img/real-view.webp" alt="The whole run playing on a loop in VS Code: the chat fills, the handover is saved, Cornerman clears the chat, the fresh chat carries on, and the loaded handover opens onto what was left on screen." width="900">

**1. The chat fills**

<img src="docs/img/step-1.webp" alt="VS Code with a long Claude Code chat. Outlined in the status bar: the context pie at 231k of 250k, on amber. Beside it: relay 0/3 and idle smart." width="900">

**2. Claude saves a handover**

<img src="docs/img/step-2.webp" alt="Past 250k, the pie is red. Claude has run the cornerman:handover skill. Outlined in the sidebar: a new handover row, Build the README and webpage, saved now." width="900">

**3. Cornerman clears the chat**

<img src="docs/img/step-3.webp" alt="The chat is empty and the pie is back to 31k. Outlined in the status bar: relay 1/3." width="900">

**4. The fresh chat carries on**

<img src="docs/img/step-4.webp" alt="Outlined: the message Continue from the cornerman handover that was just loaded, sent by Cornerman, and the reply Resuming handover Build the README and webpage. Claude is editing again." width="900">

**5. Open what was on screen**

<img src="docs/img/step-5.webp" alt="The sidebar, outlined: the loaded handover is open, listing a table, a list, two links, a path and the last screen before the clear." width="900">

## Why not auto-compaction?

When a chat gets full, Claude Code's auto-compaction squeezes it into a summary you never see, and carries on in the same chat. Cornerman writes a handover, a short note of the goal, what's done and what's next, that you can open and edit. It starts a fresh chat from that note and keeps the old chat's tables, lists, links and paths one click away.

---

## Features

### In the VS Code footer

- **Context pie:** how full the chat is, filling towards the nudge size. Hover it to see which handover the tab loaded.
- **Relay:** the window's clears left. Click to change them.
- **Idle handover:** what happens while you are away. Off, toast, smart or auto.

### In the VS Code sidebar

- **Handovers** by repo: Loaded, Current repo, Other repos and Stale.
- **Resume** opens a Claude Code tab with the handover typed into the prompt box.
- **Pin** keeps a handover out of the Stale group.
- **Left on screen** under each handover: tables, lists, links, paths and the last screen.
- **Worktrees** lists the repo's git worktrees and opens each in its own window.

### In Claude Code

- `/cornerman:handover` saves a short note: the goal, the next action, where things stand, the decisions made and what already failed.
- The fresh session loads the note after `/clear`.
- Each handover belongs to the Claude Code window that wrote it.
- Handovers are plain text in `~/.cornerman`. Open them, change them or paste them into another chat.

---

[How it works](docs/HOW-IT-WORKS.md) · [Research](docs/RESEARCH.md)

<sub>MIT, see [LICENSE](LICENSE). cornerman is an independent project. It is not made or endorsed by Anthropic.</sub>
