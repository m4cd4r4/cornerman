// The nudge's mark says an ask was made, not that it arrived. 2026-12-22, session 68fff50f: the mark
// was written at 254k, the hook was cancelled before its output reached Claude, and one long turn ran
// on to a compaction at 345k with nothing asking again. f536c699 compacted twice on one spent mark.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runMidTurn, runStop } from "../plugin/scripts/lib/nudge.mjs";
import { markSaved } from "../plugin/scripts/lib/saved-mark.mjs";

const call = (ctx) =>
  JSON.stringify({ type: "assistant", message: { model: "claude-x", usage: { input_tokens: 10, cache_creation_input_tokens: 90, cache_read_input_tokens: ctx - 100, output_tokens: 5 } } });
const askLine = () =>
  JSON.stringify({ type: "attachment", attachment: { type: "hook_additional_context", content: ["cornerman auto mode (turn still running, context about 185k tokens, threshold 180k): Save by default"] } });

let dir, root, transcript;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "cr-lost-"));
  root = join(dir, "store");
  transcript = join(dir, "t.jsonl");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const write = (...rows) => writeFileSync(transcript, rows.join("\n") + "\n", "utf8");
const env = (extra = {}) => ({ CORNERMAN_AUTO: "1", CORNERMAN_HOME: root, CORNERMAN_NUDGE_AT: "180000", ...extra });
const input = (over = {}) => ({ session_id: "s1", transcript_path: transcript, ...over });
const markPath = () => join(root, ".nudged", "s1");
const mark = () => JSON.parse(readFileSync(markPath(), "utf8"));
// Move the last ask back in time, past the wait that lets a slow one reach the transcript.
const age = (ms = 120_000) => writeFileSync(markPath(), JSON.stringify({ ...mark(), at: new Date(Date.now() - ms).toISOString() }), "utf8");

describe("an ask that never arrived", () => {
  it("is made again mid-turn, once it has had time to arrive", () => {
    write(call(185_000));
    expect(runMidTurn(input(), { env: env() })).not.toBeNull();
    expect(runMidTurn(input(), { env: env() })).toBeNull(); // may still be on its way
    age();
    const again = runMidTurn(input(), { env: env() });
    expect(again.hookSpecificOutput.hookEventName).toBe("PostToolUse");
    expect(again.hookSpecificOutput.additionalContext).toMatch(/^cornerman auto mode \(turn still running, /);
  });

  it("counts as arrived only as the hook's own row, not as words in a file Claude read", () => {
    write(call(185_000));
    runMidTurn(input(), { env: env() });
    write(call(185_000), JSON.stringify({ type: "user", message: { content: 'const ASK_MARK = "cornerman auto mode";' } }), call(190_000));
    age();
    expect(runMidTurn(input(), { env: env() })).not.toBeNull();
    write(call(190_000), askLine(), call(195_000));
    writeFileSync(markPath(), JSON.stringify({ ...mark(), from: 0 }), "utf8");
    age();
    expect(runMidTurn(input(), { env: env() })).toBeNull();
    expect(mark().seen).toBe(true); // found once, so no later tool call reads for it again
  });

  it("is made again twice at most, and the turn-end reminders keep their own count", () => {
    write(call(185_000));
    runMidTurn(input(), { env: env() });
    for (const want of [true, true, false]) {
      age();
      expect(runMidTurn(input(), { env: env() }) !== null).toBe(want);
    }
    expect(runStop(input(), { env: env() }).systemMessage).toMatch(/ask 2 of 3/);
  });

  it("is never spent on a subagent's tool call", () => {
    write(call(185_000));
    expect(runMidTurn(input({ agent_id: "a1" }), { env: env() })).toBeNull();
    expect(runMidTurn(input(), { env: env() })).not.toBeNull();
  });
});

// Saved by a script of the user's own, so no save.mjs command is in the transcript (41fdcef7).
it("a handover saved after the ask ends the reminders, however it was saved", () => {
  markSaved(root, "s1", { id: "old", title: "t" }, Date.now() - 600_000);
  write(call(185_000), askLine());
  runStop(input(), { env: env() });
  expect(runStop(input(), { env: env() }).systemMessage).toMatch(/ask 2 of 3/); // saved before the ask
  markSaved(root, "s1", { id: "new", title: "t" }, Date.now() + 1);
  expect(runStop(input(), { env: env() })).toBeNull();
});

it.each([["mid-turn", runMidTurn], ["at a turn end", runStop]])("after a compaction the session is asked afresh when it fills again, %s", (_, ask) => {
  write(call(185_000), askLine());
  ask(input(), { env: env() });
  // A dip of 10k is not a compaction: the mark stands.
  write(call(185_000), askLine(), call(175_000));
  ask(input(), { env: env() });
  expect(mark().asks).toBe(1);
  write(call(185_000), askLine(), call(60_000));
  expect(ask(input(), { env: env() })).toBeNull();
  write(call(185_000), askLine(), call(60_000), call(186_000));
  const out = ask(input(), { env: env() });
  expect(out).not.toBeNull();
  expect(out.systemMessage).not.toMatch(/ask \d of 3/);
});
