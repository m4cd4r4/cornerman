#!/usr/bin/env node
// Save a handover for the current repo. The body is read from stdin.
//   node save.mjs --title "Short title" <<'EOF'
//   ...handover markdown...
//   EOF
// With CORNERMAN_WEB=1 (or --commit) it is also pushed to its own ref,
// cornerman/<branch>, for cloud sessions whose home folder does not survive.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { listLoaded, listWaiting, repoInfo, repoKey, saveHandover, storeRoot } from "./lib/store.mjs";
import { carryForward, missingSections, previousHandover } from "./lib/carry.mjs";
import { addRulings, replacedRulings } from "./lib/rulings.mjs";
import { claimedAt } from "./lib/select.mjs";
import { sessionRoot, sessionTranscript } from "./lib/session.mjs";
import { buildTrail, emptyTrail, trailSection, withTrail } from "./lib/trail.mjs";
import { commitHandover, webEnabled } from "./lib/web.mjs";
import { isOwnHandover, ownerId, PATIENT_TIMEOUT_MS, sameOwner } from "./lib/owner.mjs";
import { sameFolder, shellPath, shownPath } from "./lib/display.mjs";
import { headless } from "./lib/auto-flag.mjs";
import { pathProblems } from "./lib/paths.mjs";
import { markSaved } from "./lib/saved-mark.mjs";

function arg(name) {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
}

let body = "";
try {
  body = readFileSync(0, "utf8");
} catch {
  // no stdin
}

// The Recent trail is built from the session's own transcript, not written by the model: the last files
// written, edited and read, the last commands that succeeded and failed. A kickoff for a session that does
// not exist yet (--unowned) has no trail to give, and CORNERMAN_TRAIL=0 turns it off. Any failure here
// leaves the handover exactly as the model wrote it: a save must never depend on the trail.
// An empty body stays empty so the save still fails on it: a trail alone is not a handover.
function addTrail() {
  if (!body.trim() || process.argv.includes("--unowned") || process.env.CORNERMAN_TRAIL === "0") return;
  try {
    const transcript = sessionTranscript();
    if (transcript) {
      const trail = buildTrail(transcript);
      if (!emptyTrail(trail)) body = withTrail(body, trailSection(trail));
    }
  } catch {
    // no transcript, unreadable, or odd rows: save without a trail
  }
}

// The session root, not the cwd. A Bash `cd` moves the cwd for the rest of the
// session while the session resumes at its root, so filing against the cwd puts
// the handover where the next session never looks. --cwd overrides both, for a
// caller that genuinely knows better.
const startedIn = arg("--cwd") || sessionRoot() || process.cwd();

try {
  // The owner's start time is what tells this window from a later process that
  // gets its pid, so a save waits for the lookup rather than use the hook budget.
  // --unowned: a kickoff written for a session that does not exist yet (a script
  // minting a new worktree). Owning it by the caller's window would mark it as
  // held by a live window in the new one.
  const owner = process.argv.includes("--unowned") ? "" : ownerId(process.env, { timeout: PATIENT_TIMEOUT_MS });
  // Under the headless runner every save is an auto one: the store is the
  // runner's own, and the runner sets which segment this is and what is left.
  const auto = headless() ? { chain: process.env.CORNERMAN_CHAIN, budget: process.env.CORNERMAN_BUDGET } : undefined;
  // Carry forward every open item of the handover this one continues that it no
  // longer mentions (lib/carry.mjs, #194). Before the trail, so the trail stays last.
  // Off with CORNERMAN_CARRY=0. A failure here saves the body as written.
  // The previous handover also feeds the rulings section below, so it is found even with the carry off.
  let carried = [];
  let previous = null;
  if (body.trim() && owner) {
    try {
      const top = repoInfo(startedIn).top;
      const own = listWaiting(storeRoot(), top).filter((h) => isOwnHandover(owner, h.meta.owner, claimedAt(h), { machine: h.meta.machine }));
      // Under the runner, segment 2 on continues the handover the runner loaded for it.
      const runner = Boolean(auto) && Number(auto.chain) > 1;
      previous = previousHandover({ own, loaded: listLoaded(storeRoot(), top), owner, sameOwner, runner });
      if (previous && process.env.CORNERMAN_CARRY !== "0") {
        const replaced = replacedRulings({ store: storeRoot(), session: process.env.CLAUDE_CODE_SESSION_ID, previous: previous.body });
        ({ body, carried } = carryForward(body, { title: previous.meta.title, body: previous.body }, { replaced }));
      }
    } catch {
      // save as written
    }
  }
  // The user's own words this chain (lib/rulings.mjs). After the carry, which must not
  // re-carry them as items, and before the trail, so the trail stays last. Off with
  // CORNERMAN_RULINGS=0; a kickoff for a session that does not exist yet has none.
  if (body.trim() && !process.argv.includes("--unowned") && process.env.CORNERMAN_RULINGS !== "0")
    body = addRulings(body, { store: storeRoot(), session: process.env.CLAUDE_CODE_SESSION_ID, previous: previous?.body });
  addTrail();
  const { path, id, short, title, top, main, replaced } = saveHandover({ cwd: startedIn, title: arg("--title"), body, owner, auto, sessionId: process.argv.includes("--unowned") ? "" : process.env.CLAUDE_CODE_SESSION_ID, openQuestion: process.argv.includes("--open-question") });
  // Every folder is printed by shownPath, so one folder reads the same each time it
  // appears: "~/..." or its long form, forward slashes, never an 8.3 short name
  // beside the long one (docs/findings-polish-and-launch.md 1.3).
  //
  // A handover nobody can find is worse than none: the session is told to /clear
  // and starts empty with nothing saying a handover exists. So prove the record
  // comes back through the lookup the SessionStart hook uses (by this checkout's
  // repo key) before promising anything. This is cheap - the store is small - and
  // it is the only thing standing between a bad save and a lost session. It used
  // to look it up by path from the main checkout, which also matches a worktree's
  // handovers, so a save in a worktree promised a load there that never came
  // (docs check, 2026-09-27).
  const found = listWaiting(storeRoot(), repoKey(top)).some((h) => h.id === id);
  // The title and a short id, never the record path: its file name carries the
  // machine name and the path the home folder, and this line reaches the user.
  console.log(`Saved handover "${title}" (id ${short}).`);
  // For the relay and the reminders. Not for a kickoff, which is another session's, nor for the
  // idle check's own save while a question is open: neither may clear this session.
  if (found && !process.argv.includes("--unowned") && !process.argv.includes("--open-question"))
    markSaved(storeRoot(), process.env.CLAUDE_CODE_SESSION_ID, { id: short, title });
  // What happens next comes straight after the save, ahead of every detail line:
  // it is the line that changes what the reader does.
  if (found && auto) console.log("The runner resumes from it in a fresh session once this one ends. Commit anything left, then end your turn.");
  else if (found && process.argv.includes("--open-question"))
    console.log(`After /clear, the handover is offered in ${shownPath(top)}; confirm it if it is an hour old or more.`);
  else if (found) console.log(`After /clear, the next session in ${shownPath(top)} loads it automatically.`);
  // sameFolder, not !==: outside a repo `top` is path.resolve's spelling and `main` git's (#229).
  if (!sameFolder(top, main)) console.log(`It loads only in this worktree, not in ${shownPath(main)}.`);
  for (const r of replaced) console.log(`Archived the older handover it replaces: "${r.title}" (id ${r.short}).`);
  if (carried.length) {
    // Printed so the saving session sees what it dropped and can correct it now.
    console.log(
      `Carried forward ${carried.length} open item${carried.length === 1 ? "" : "s"} from "${previous.meta.title}" that this handover did not mention:\n` +
        carried.map((it) => `  - [${it.tag}] ${it.text}`).join("\n") +
        // "Say so" in other words was not matched, so the item came back on every save (field
        // audit, 2026-11-28: 5 of 518 handovers had a section for it). A copied line always matches.
        `\nIf any is done or dropped, save again with its line copied under "## Done or dropped from earlier handovers", ` +
        `followed by done or dropped and why; otherwise leave it, the next session sees it.`,
    );
  }
  const gaps = missingSections(body);
  if (gaps.length && !process.argv.includes("--open-question"))
    console.log(`Note: this handover has no ${gaps.map((g) => `"${g}"`).join(" or ")} section. If there is anything there, save again with it (write "None" if empty).`);
  // Paths the next session would open from `top` and not find (lib/paths.mjs). Named now, while the
  // saving session still knows where each file is. The current directory's repo is one more place to
  // look: a Bash `cd` there is where the work happened.
  let here = [];
  try {
    here = [repoInfo(process.cwd()).top];
  } catch {
    // not in a repo
  }
  const wrong = pathProblems(body, top, { roots: here });
  if (wrong.length) {
    const shownMax = 10;
    console.log(
      `Note: ${wrong.length} path${wrong.length === 1 ? "" : "s"} in this handover do${wrong.length === 1 ? "es" : ""} not open from ${shownPath(top)}:\n` +
        wrong
          .slice(0, shownMax)
          .map((w) => (w.found ? `  - ${w.path} is at ${shownPath(w.found)}` : `  - ${w.path} (Read first) was not found`))
          .join("\n") +
        (wrong.length > shownMax ? `\n  +${wrong.length - shownMax} more` : "") +
        `\nSave again with the full paths${wrong.some((w) => !w.found) ? ", and drop or fix any not found" : ""}.`,
    );
  }
  // Only when the folders really differ: the same folder in another spelling is no surprise.
  if (!sameFolder(startedIn, process.cwd()))
    console.log(`Filed against the session root ${shownPath(startedIn)}, not the current directory.`);
  if (webEnabled() || process.argv.includes("--commit")) {
    const { top, branch } = repoInfo(startedIn);
    const r = commitHandover(top, path, branch);
    if (r.pushed) console.log(`Pushed to ${r.ref} (your branch is untouched), so a new cloud session can list it.`);
    else console.log(`Could not push the handover to ${r.ref} (${r.error}). A new cloud session will not see it.`);
  }
  if (!found) {
    console.error(
      `cornerman: WARNING - the handover saved but is NOT discoverable from ${shownPath(top)}, ` +
        `so /clear would start an empty session. Do not tell the user to clear. ` +
        `Load it by hand instead: node ${shellPath(fileURLToPath(new URL("load.mjs", import.meta.url)))} ${short} ` +
        `(the record is ${shownPath(path)}).`,
    );
    process.exitCode = 1;
  }
} catch (err) {
  console.error(`cornerman: ${err.message}`);
  process.exit(1);
}
