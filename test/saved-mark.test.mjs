// save.mjs leaves a mark the relay reads at the turn end, so a save through a script file or in the
// background is seen (plugin/scripts/lib/saved-mark.mjs).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { GIT_TEST_TIMEOUT, removeTemp } from "./helpers/git-temp.mjs";

const save = fileURLToPath(new URL("../plugin/scripts/save.mjs", import.meta.url));

it("a save marks its session; a kickoff or an open-question save does not", () => {
  const base = mkdtempSync(join(tmpdir(), "cr-mark-"));
  try {
    const repo = join(base, "repo");
    const store = join(base, "store");
    mkdirSync(repo);
    const env = { ...process.env, HOME: base, USERPROFILE: base, CORNERMAN_HOME: store, CLAUDE_CODE_SESSION_ID: "Abc-1", CORNERMAN_HEADLESS: "", CORNERMAN_WEB: "" };
    const run = (...flags) => execFileSync("node", [save, "--title", "T", "--cwd", repo, ...flags], { cwd: repo, input: "## Goal\ng\n", env, encoding: "utf8" });
    const mark = join(store, ".cache", "saved", "abc-1");
    run("--unowned");
    run("--open-question");
    expect(existsSync(mark)).toBe(false);
    const before = Date.now();
    const id = /\(id ([0-9a-z]+)\)/.exec(run())[1];
    const got = JSON.parse(readFileSync(mark, "utf8"));
    expect(got).toMatchObject({ id, title: "T" });
    expect(got.at).toBeGreaterThanOrEqual(before);
  } finally {
    removeTemp(base);
  }
}, GIT_TEST_TIMEOUT);
