// What this session last saved: <store>/.cache/saved/<slug of the session id>, holding
// { at, id, title }. save.mjs writes it, so a save is seen however it was started. The relay and the
// reminders used to know a save only by its command, and missed one made through a script file
// (41fdcef7) or in the background (e693b552). Machine-local: the sync ignores .cache/.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { slugify } from "./store.mjs";

const markDir = (root) => join(root, ".cache", "saved");

/** Best effort: a missed mark costs a clear or a reminder, never the save. */
export function markSaved(root, sessionId, { id, title }, at = Date.now()) {
  const slug = slugify(sessionId ?? "");
  if (!slug) return;
  try {
    mkdirSync(markDir(root), { recursive: true });
    writeFileSync(join(markDir(root), slug), JSON.stringify({ at, id, title }), "utf8");
  } catch {
    // not writable
  }
}

/** When this session last saved a handover, in ms since 1970; 0 when it has not. */
export function savedAt(root, sessionId) {
  try {
    return Number(JSON.parse(readFileSync(join(markDir(root), slugify(sessionId ?? "")), "utf8")).at) || 0;
  } catch {
    return 0;
  }
}
