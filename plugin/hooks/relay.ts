import type { Register } from 'claude-code'

// The relay: after Claude saves a handover, run /clear and submit the prompt
// that continues from it, so nobody has to type anything. Opt-in through the
// `relay` option, which is also the budget: how many clears this process may
// run before it stops and leaves the next one to the user. /relay overrides
// the option for this window (this process) only, and the status line shows
// what is left while it is on.
//
// The module lives in the process and /clear keeps the process, so `pending`
// and `used` survive the clear. A reload (a config change, an update) starts
// them over. No session.start fires after a clear: session.end with reason
// 'clear' is the signal that the new conversation is there, and by then the
// SessionStart hook has loaded the handover.
//
// The VS Code extension's status bar reads this window's relay from a state file
// the module writes, <store>/relay/<key>.json, and changes this window's budget
// by writing <key>.set.json beside it, which the module reads before each clear.
// Its "Hand over" button writes <key>.handover.json; the module polls for it once
// a second, idle or not, and runs the handover skill, which the relay then clears
// and continues from as after any other save. With the relay off it only saves.

// What save.mjs prints on a good save (plugin/scripts/save.mjs).
export const SAVED = 'Saved handover "'
// A save is node RUNNING save.mjs and printing its own result line. Matching the
// path alone and the bare prefix (before #199) took `cat plugin/scripts/save.mjs`
// for a save: the source holds `Saved handover "${title}"`, and the relay cleared a
// mid-task session that had saved nothing (2026-11-10).
export const SAVE_SCRIPT = /\bnode(?:\.exe)?["']?\s+["']?[^\s"']*scripts\/save\.mjs/
export const SAVED_LINE = /^Saved handover ".*" \(id [0-9a-z]+\)\.\s*$/m

export const RESUME_TEXT = 'Continue from the cornerman handover that was just loaded.'

// What the status bar's "Hand over" button runs, and the prompt sent instead if
// the command is refused (a host that does not list plugin skills as commands).
export const HANDOVER_COMMAND = 'cornerman:handover'
export const HANDOVER_TEXT = 'Write a cornerman handover now, with the /cornerman:handover skill.'
const POLL_MS = 1000

// Idle handover. The prompt cache lasts cache_ttl_minutes after the last reply;
// a handover written before it lapses is read from the cache, one written after
// pays a full rewrite of the context. The mod acts IDLE_MARGIN_MS before the lapse
// (or half the TTL when the TTL is short), and only once the context is large.
// Measured once (n=1, Sonnet 5.5, 390k tokens): README, "Idle handover".
export const IDLE_MARGIN_MS = 5 * 60_000
export const IDLE_TICK_MS = 30_000
export const DEFAULT_TTL_MIN = 60
export const DEFAULT_IDLE_MIN_TOKENS = 100_000
export type IdleMode = 'off' | 'toast' | 'smart' | 'auto'
// auto and smart submit a prompt while the user is away; with a short TTL the window
// is too narrow to trust that, so they behave as toast (see idleEffective).
export const AUTO_MIN_TTL_MIN = 10

// What the idle handover asks for. Unlike the 180k nudge nobody is at the keyboard,
// so the fresh session must wait for the user rather than carry on.
export const IDLE_HANDOVER_TEXT =
  HANDOVER_TEXT + ' The user is away. If a question is open, the Next action is to wait for their answer; do not guess.'

// smart: the same ask, but the model may decline when nothing is left to do. The
// check rides on the warm turn the ask already pays for. A wrong "finished" costs
// the cold rewrite the user would have paid anyway, never lost work: no save, no clear.
export const IDLE_SMART_TEXT =
  'The user is away and the prompt cache is about to expire. If the work is finished and no step remains, ' +
  'do not save a handover: reply "Nothing to hand over." and stop. Otherwise write a cornerman handover now, ' +
  'with the /cornerman:handover skill. If a question is open, the Next action is to wait for their answer; do not guess.'

// "toast", "smart" or "auto"; anything else, or unset, is off.
export function idleMode(raw: unknown): IdleMode {
  const s = String(raw ?? '').trim().toLowerCase() || 'smart'
  return s === 'toast' || s === 'smart' || s === 'auto' ? s : 'off'
}

// The mode picked in the VS Code status bar, from <key>.idle.json: one of the four,
// else undefined and the plugin option stands.
export function idleOverride(raw: unknown): IdleMode | undefined {
  try {
    const m = JSON.parse(String(raw))?.mode
    return m === 'off' || m === 'toast' || m === 'smart' || m === 'auto' ? m : undefined
  } catch {
    return undefined
  }
}

// A positive number from an option, else the default.
export function positive(raw: unknown, fallback: number): number {
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

// How long after the last reply the mod acts, in ms: the TTL less the margin.
export function idleFireAfterMs(ttlMin: number): number {
  const ttl = ttlMin * 60_000
  return ttl - Math.min(IDLE_MARGIN_MS, ttl / 2)
}

// True while the cache is about to expire but has not: from the fire time up to
// the TTL. Past the TTL a handover would pay the full rewrite itself.
export function idleDue(idleMs: number, ttlMin: number): boolean {
  return idleMs >= idleFireAfterMs(ttlMin) && idleMs < ttlMin * 60_000
}

// A gap far past one tick since the last look means the machine was asleep.
export function idleWoke(lastTickAt: number | undefined, now: number): boolean {
  return lastTickAt !== undefined && now - lastTickAt > 2 * IDLE_TICK_MS
}

// auto and smart need a TTL of at least AUTO_MIN_TTL_MIN; below that it is toast.
export function idleEffective(mode: IdleMode, ttlMin: number): IdleMode {
  return (mode === 'auto' || mode === 'smart') && ttlMin < AUTO_MIN_TTL_MIN ? 'toast' : mode
}

// Told after an idle handover cleared the session while the user was away. Nothing
// else says so: the load notice often does not render after /clear, and the fresh
// session waits for a message, so without this the chat shows a bare /clear.
// The handover the cleared session saved, as scripts/idle-cleared.mjs reads it.
export type IdleSaved = { status: string; loaded: boolean; title: string; repo: string; next: string }

// The host prefixes this with the plugin's name, and a terminal status line cuts it at
// the window's width, so what the user must see comes first (rig, 2026-10-31).
export function idleClearedText(saved: IdleSaved | undefined): string {
  if (!saved) return 'Cleared while idle. Could not confirm a handover loaded. If one is still waiting, type /clear to load it.'
  const named = `"${saved.title}"${saved.repo ? ` (${saved.repo})` : ''}`
  if (saved.status === 'waiting') return `Cleared while idle, but ${named} did not load. Type /clear to try again.`
  // Archived some other way (by hand, from the sidebar): another /clear would not load it.
  if (!saved.loaded) return `Cleared while idle, but ${named} did not load.`
  return `Loaded ${named} after an idle clear. Type go to continue.${saved.next ? ` Next: ${saved.next}` : ''}`
}

export const idleToast = (leftMin: number): string =>
  `The prompt cache expires in about ${Math.max(1, Math.round(leftMin))} min. ` +
  'Measured once: a handover now was about 5x cheaper than resuming cold. Run /cornerman:handover, then /clear.'

// Cold-chat guard. The idle handover acts before the cache lapses, but only while the
// machine is awake: a laptop asleep through lunch, or a window closed, lets it lapse
// unseen (idleWoke skips that look), and the next prompt silently pays a full reread.
// With cold_guard on "card", a prompt typed after the lapse in a large context opens a
// card first: send it anyway, hand over first (one cold read for the handover, then a
// small fresh session), or hold it. Asked once per lapse, so a held prompt sent again
// goes through: a card that could not be answered never locks the user out.
export type ColdGuard = 'off' | 'card'
export function coldGuardMode(raw: unknown): ColdGuard {
  return String(raw ?? '').trim().toLowerCase() === 'card' ? 'card' : 'off'
}

// True when the cache has lapsed by the time of `now`: a reply was seen and at
// least the TTL has passed since. No reply yet (a session's first prompt) is warm:
// there is nothing cached to lose.
export function cacheLapsed(lastReplyAt: number | undefined, now: number, ttlMin: number): boolean {
  return lastReplyAt !== undefined && now - lastReplyAt >= ttlMin * 60_000
}

// The guard's whole decision: lapsed, and a context large enough to matter.
export function coldAtSubmit(
  lastReplyAt: number | undefined,
  now: number,
  ttlMin: number,
  tokens: number | undefined,
  minTokens: number,
): boolean {
  return cacheLapsed(lastReplyAt, now, ttlMin) && tokens !== undefined && tokens >= minTokens
}

// The person's own prompts: typed at the terminal, sent through Remote Control, or
// the VS Code panel's (an SDK host; -p and the SDK proper are not interactive, and the
// guard skips those first).
export const COLD_ORIGINS: ReadonlySet<string> = new Set(['composer', 'bridge', 'sdk'])

export const COLD_SEND = 'Send anyway'
export const COLD_HANDOVER = 'Hand over first'
export const COLD_HOLD = 'Hold it'

// "40 min", "3 h": how long ago the cache lapsed, for the card.
export function coldAgo(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000))
  return min < 120 ? `${min} min` : `${Math.round(min / 60)} h`
}

export function coldQuestion(idleMs: number, ttlMin: number, tokens: number): string {
  const k = Math.round(tokens / 1000)
  return `The prompt cache expired ${coldAgo(idleMs - ttlMin * 60_000)} ago, so this message rereads all ${k}k tokens at the full price. Send it now?`
}

export const COLD_HELD = 'Not sent. Your message is back in the prompt box: press Enter to send it, with no card this time.'
export const COLD_HANDING = 'Writing a handover first. Your message is back in the prompt box for the fresh session.'
export const COLD_UNFILLED = 'Not sent, and the prompt box could not take it back. Your message was:'

// What the handover ask says when the user is at the keyboard with a message waiting.
export const COLD_HANDOVER_TEXT =
  HANDOVER_TEXT + ' The user is back and has a new message waiting, which goes to the fresh session after the clear. Do not start new work.'

// Told once the handover the guard asked for has loaded after the clear.
export function coldClearedText(saved: IdleSaved | undefined): string {
  if (!saved || saved.status === 'waiting' || !saved.loaded) return idleClearedText(saved)
  return `Loaded "${saved.title}" after the handover. Your message is in the prompt box: press Enter to send it.`
}

// Unset is the default of 3, "unlimited" has no cap, a number is that many clears, anything else is 0.
export function budget(raw: unknown): number {
  const s = String(raw ?? '').trim().toLowerCase() || '3'
  if (s === 'unlimited') return Infinity
  const n = Number(s)
  return Number.isInteger(n) && n > 0 ? n : 0
}

// The state file's shape. The extension reads it (plugin/packages/store/relay-state.mjs).
export type RelayFile = {
  v: 1
  key: string
  cwd: string
  // This window's session ids, oldest first: one per clear, the chain.
  sessions: string[]
  limit: number | 'unlimited'
  configured: number | 'unlimited'
  used: number
  stalled: number
  // The `at` of the last override taken from <key>.set.json, or of the last
  // /relay typed in the window; 0 for none.
  applied: number
  updatedAt: number
}

const asJson = (n: number): number | 'unlimited' => (n === Infinity ? 'unlimited' : n)

type Engine = Parameters<Parameters<Parameters<Register>[0]>[2]>[0]

// HEAD of the session's repo, or undefined with no git (or no $.process, which
// is CLI only). Unknown counts as progress: the stall guard stands aside and the
// budget still holds.
// Read at `root`, the folder the window started in, when known: a Bash cd moves the
// session's cwd, and HEAD of whatever folder it moved into says nothing (#195).
async function headOf($: Engine, root: string | undefined): Promise<string | undefined> {
  try {
    const argv = root ? ['git', '-C', root, 'rev-parse', 'HEAD'] : ['git', 'rev-parse', 'HEAD']
    const r = await $.process.run(argv, { timeoutMs: 5000 })
    return r.exitCode === 0 ? r.stdout.trim() || undefined : undefined
  } catch {
    return undefined
  }
}

// What /relay takes: off, on, unlimited or a number. "on" is the option's own
// budget when that is on, else 3. Anything else is undefined: not understood.
export function parseRelay(args: string, fallback: number): number | undefined {
  const s = args.trim().toLowerCase()
  if (s === 'on') return fallback > 0 ? fallback : 3
  if (s === 'off') return 0
  const n = budget(s)
  return n === 0 ? undefined : n
}

export function relayStatus(limit: number, used: number): string {
  if (limit === 0) return 'relay: off'
  if (limit === Infinity) return `relay: on, unlimited (${used} used)`
  return `relay: ${Math.max(0, limit - used)} of ${limit} left`
}

// <store>/relay, the store chosen by the rule in resolveStore (packages/store/rename.mjs):
// a folder named by the variable, then ~/.cornerman if it exists, then ~/.clear-resume if
// that exists, and ~/.cornerman otherwise. Undefined when there is no home to put it under.
export async function relayDir($: Engine): Promise<string | undefined> {
  const own = (await $.env.get('CORNERMAN_HOME')) || (await $.env.get('CLEAR_RESUME_HOME'))
  if (own) return `${own.replace(/[/\\]+$/, '')}/relay`
  const home = (await $.env.get('USERPROFILE')) || (await $.env.get('HOME'))
  if (!home) return undefined
  const base = home.replace(/[/\\]+$/, '')
  const stayed = !(await folderThere($, `${base}/.cornerman`)) && (await folderThere($, `${base}/.clear-resume`))
  return `${base}/${stayed ? '.clear-resume' : '.cornerman'}/relay`
}

async function folderThere($: Engine, path: string): Promise<boolean> {
  try {
    return await $.fs.exists(path)
  } catch {
    return false
  }
}

async function headlessRun($: Engine): Promise<boolean> {
  return /^(1|true|on|yes)$/i.test((await $.env.get('CORNERMAN_HEADLESS')) ?? (await $.env.get('CLEAR_RESUME_HEADLESS')) ?? '')
}

// One process's relay. The module lives in the process, so this outlives /clear.
type Relay = {
  configured: number
  // The status_line option: off, the relay writes no status line
  showStatus: boolean
  limit: number
  // This process's name in the relay folder. A reload starts the count over, so a
  // new file is right; the extension reads the newest one for its folder.
  key: string
  sessions: string[]
  applied: number
  used: number
  pending: boolean
  // The stall guard, as in the headless runner (scripts/lib/run.mjs): HEAD at the
  // last relay, and how many continued sessions in a row ended without a commit.
  lastHead: string | undefined
  stalled: number
  // What the last save printed, its ids taken out, and the same at the last relay.
  // Work that never commits (a Squarespace edit, research) moves on when each
  // handover says something new; a repeat of the same one is a stall (#195).
  saveSig: string | undefined
  lastSig: string | undefined
  // When this module loaded, and the last save mark taken (takeSaved).
  since: number
  savedSeen: string | undefined
  // The cwd session.start reported: the folder the window started in. /clear keeps it.
  root: string | undefined
  headless: boolean
  // The `at` of the last hand-over request taken from <key>.handover.json, and
  // whether the poll for it is running. The poll's timer outlives /clear.
  asked: number
  polling: boolean
  // The session last warned that the nudge went unanswered, so it warns once.
  warned: string | undefined
  // Idle handover: the settings, the clock reading and context size at the end of
  // the last main-thread reply, tool calls and turns now running, and the timer.
  idle: IdleMode
  // The plugin option's mode, which stands when no mode is picked in the status bar.
  idleBase: IdleMode
  ttlMin: number
  minTokens: number
  lastReplyAt: number | undefined
  // Tool calls in flight, and the ids of turns running (a Set: a subagent's turn
  // can start and end inside the main one).
  tools: number
  turns: Set<string>
  ticking: boolean
  // The clock reading at the last tick, to tell a machine that just woke.
  lastTickAt: number | undefined
  // False when session.start said this is not an interactive session (the VS Code extension counts as one).
  interactive: boolean
  // A save went through save.mjs this session, so a scripted one must not replace it.
  saved: boolean
  // This idle spell is dealt with: the idle check fired, or the last turn saved. Until
  // the user types again; a turn a loop or a finished task starts is not them back.
  idleUsed: boolean
  // The idle handover was asked for by prompt: its save clears and does not resume.
  idleAsked: boolean
  // The idle status entry is showing, until the next turn starts.
  idleShown: boolean
  // A question the user has not answered yet (AskUserQuestion, main thread): when it
  // was asked and what it says. The turn stays open while it waits, so idleCheck
  // would never look; this is what lets it save a handover without a model turn, once
  // per question (`tried`).
  question: { at: number; text: string; tried?: boolean } | undefined
  // The note for the user once they answer a question whose wait saved a handover.
  openSaved: string | undefined
  // The cold-chat guard: its mode, the lastReplyAt it last asked about (once per
  // lapse), and the message held while the handover it asked for runs.
  coldGuard: ColdGuard
  coldAsked: number | undefined
  coldDraft: string | undefined
}

// Told after a nudged turn ends with no save through save.mjs. Seen 2026-10-07: a
// user's own skill also named "handover" saved by its own script, the relay never
// armed, and nothing said so.
export const UNARMED_TEXT =
  'cornerman relay: no handover was saved with /cornerman:handover after the context nudge, so the relay will not clear. ' +
  'If the work goes on, run /cornerman:handover (another handover skill does not count), or type /clear.'

// A session id as the store's per-session marks spell it: slugify in scripts/lib/store.mjs.
const slugOf = (id: string) => id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50)

// The nudge (scripts/lib/nudge.mjs) marks a session it has asked to hand over at
// <store>/.nudged/<slug of the session id>, the slug as in scripts/lib/store.mjs.
async function nudged($: Engine, id: string): Promise<boolean> {
  const dir = await relayDir($)
  const slug = slugOf(id)
  if (!dir || !slug) return false
  try {
    await $.fs.read(`${dir.replace(/[/\\]relay$/, '')}/.nudged/${slug}`)
    return true
  } catch {
    return false
  }
}

// The mark save.mjs leaves for the session it saved (scripts/lib/saved-mark.mjs), or
// undefined when there is none. It shows a save the Bash hook below cannot: one made
// through a script file, or one that finished in the background.
type SavedMark = { at: number; id: string; title: string }
async function savedMark($: Engine): Promise<SavedMark | undefined> {
  try {
    const dir = await relayDir($)
    const slug = slugOf((await $.session.id()) ?? '')
    if (!dir || !slug) return undefined
    const m = JSON.parse(String(await $.fs.read(`${dir.replace(/[/\\]relay$/, '')}/.cache/saved/${slug}`)))
    return typeof m?.at === 'number' && typeof m.id === 'string' ? m : undefined
  } catch {
    return undefined
  }
}

// At a turn's end: a mark made since this module loaded and not taken before is a save.
async function takeSaved($: Engine, r: Relay): Promise<void> {
  const m = await savedMark($)
  if (!m || m.at < r.since || m.id === r.savedSeen) return
  r.savedSeen = m.id
  if (r.pending) return // the Bash hook saw this one
  r.pending = true
  r.saved = true
  r.saveSig = `Saved handover "${m.title}"`
}

// A finished turn with the relay on and nothing saved: if the nudge has asked this
// session for a handover, say once that the relay will not clear.
async function warnUnarmed($: Engine, r: Relay, reason: string): Promise<void> {
  if (r.limit === 0 || reason !== 'answer' || (await headlessRun($))) return
  const id = await $.session.id()
  if (!id || r.warned === id || !(await nudged($, id))) return
  r.warned = id
  $.ui.toast(UNARMED_TEXT, { timeoutMs: 20000 })
}

// The standing status entry: what is left while the relay is on, nothing while off.
const shown = (r: Relay) => (!r.showStatus || r.limit === 0 || r.headless ? undefined : relayStatus(r.limit, r.used))

// Write this window's state for the status bar. A failure never reaches the relay.
async function publish($: Engine, r: Relay): Promise<void> {
  try {
    if (await headlessRun($)) return
    const dir = await relayDir($)
    if (!dir) return
    const id = await $.session.id()
    if (id && r.sessions.at(-1) !== id) r.sessions.push(id)
    if (r.sessions.length > 100) r.sessions.splice(0, r.sessions.length - 100)
    const file: RelayFile = {
      v: 1,
      key: r.key,
      cwd: await $.session.cwd(),
      sessions: r.sessions,
      limit: asJson(r.limit),
      configured: asJson(r.configured),
      used: r.used,
      stalled: r.stalled,
      applied: r.applied,
      updatedAt: Date.now(),
    }
    await $.fs.write(`${dir}/${r.key}.json`, JSON.stringify(file))
  } catch {
    // The status bar is a view; the relay works without it.
  }
}

// A new budget for this window: the count and the stall guard start over.
function setLimit(r: Relay, limit: number, at: number): void {
  r.applied = at
  r.limit = limit
  r.used = 0
  r.stalled = 0
  r.lastHead = undefined
  r.lastSig = undefined
  if (limit === 0) r.pending = false
}

// A budget set from the status bar, newer than the last one taken, replaces this
// window's budget.
async function takeOverride($: Engine, r: Relay): Promise<void> {
  try {
    const dir = await relayDir($)
    if (!dir) return
    const set = JSON.parse(String(await $.fs.read(`${dir}/${r.key}.set.json`)))
    if (typeof set?.at !== 'number' || set.at <= r.applied) return
    setLimit(r, budget(set.limit), set.at)
    $.ui.status(shown(r))
  } catch {
    // No override file, or a bad one: keep the budget there is.
  }
}

// A hand-over request from the status bar, newer than the last one taken: run the
// handover skill. Queued until the session is idle, so a click mid-turn waits.
async function takeHandover($: Engine, r: Relay): Promise<void> {
  let at: unknown
  try {
    const dir = await relayDir($)
    if (!dir) return
    at = JSON.parse(String(await $.fs.read(`${dir}/${r.key}.handover.json`)))?.at
  } catch {
    // No request file, or a bad one: nothing asked.
    return
  }
  if (typeof at !== 'number' || at <= r.asked) return
  r.asked = at
  $.ui.toast('Writing a handover', { timeoutMs: 5000 })
  try {
    await $.command.run({ command: HANDOVER_COMMAND, args: '' })
  } catch {
    await $.prompt.submit({ text: HANDOVER_TEXT, asUser: true }).catch(err => {
      $.ui.toast(`Hand-over refused: ${String(err)}`, { timeoutMs: 15000 })
    })
  }
}

// Start the poll once per process, from whichever of session.start and the first
// turn's end comes first. Not under the headless runner, which has no button.
async function poll($: Engine, r: Relay): Promise<void> {
  if (r.polling) return
  r.polling = true
  if (await headlessRun($)) return
  let busy = false
  $.clock.every(POLL_MS, () => {
    if (busy) return
    busy = true
    void takeHandover($, r).finally(() => {
      busy = false
    })
  })
}

// The context size after the last reply. $.session.usage() has it; if the host
// has no figure (older builds), read the transcript the way the Stop-hook nudge
// does, through the same function (scripts/lib/nudge.mjs, run as
// scripts/context-tokens.mjs because a mod may not import node:fs). Undefined when
// neither knows: the idle handover then stays quiet.
async function contextTokens($: Engine): Promise<number | undefined> {
  try {
    const t = (await $.session.usage())?.context?.tokens
    if (typeof t === 'number' && Number.isFinite(t)) return t
  } catch {
    // No usage on this build: fall through to the transcript.
  }
  try {
    const id = await $.session.id()
    const cwd = await $.session.cwd()
    const home = (await $.env.get('USERPROFILE')) || (await $.env.get('HOME'))
    const cfg = (await $.env.get('CLAUDE_CONFIG_DIR')) || (home ? `${home.replace(/[/\\]+$/, '')}/.claude` : '')
    if (!id || !cwd || !cfg) return undefined
    const file = `${cfg.replace(/[/\\]+$/, '')}/projects/${cwd.replace(/[^a-zA-Z0-9]/g, '-')}/${id}.jsonl`
    const r = await $.process.run(['node', `${$.plugin.root}/scripts/context-tokens.mjs`, file], { timeoutMs: 15000 })
    const t = r.exitCode === 0 ? Number(r.stdout.trim()) : NaN
    return Number.isFinite(t) && t > 0 ? t : undefined
  } catch {
    return undefined
  }
}

// What became of the handover session `id` saved. Undefined when it cannot be read.
async function idleSaved($: Engine, id: string | undefined): Promise<IdleSaved | undefined> {
  if (!id) return undefined
  try {
    const r = await $.process.run(['node', `${$.plugin.root}/scripts/idle-cleared.mjs`, id], { timeoutMs: 15000 })
    return r.exitCode === 0 ? (JSON.parse(r.stdout) as IdleSaved) : undefined
  } catch {
    return undefined
  }
}

// $.command.run resolves when the command is queued, before SessionStart has run
// (rig, 2026-10-31: asking at once read "waiting" and cleared a second time). So wait
// out the hooks' limits in hooks.json before calling a handover not loaded: SessionEnd
// 10s and SessionStart 20s, in case the host runs them one after the other.
export const IDLE_LOAD_POLL_MS = 2000
export const IDLE_LOAD_WAIT_MS = 35_000

// Also reports the first session id seen that is not `id`: the conversation the clear made.
async function idleSettled($: Engine, id: string | undefined): Promise<{ saved: IdleSaved | undefined; fresh: string | undefined }> {
  const deadline = (await $.clock.now()) + IDLE_LOAD_WAIT_MS
  let fresh: string | undefined
  for (;;) {
    const current = await $.session.id()
    if (current !== id) fresh ??= current
    const saved = await idleSaved($, id)
    if (saved?.status !== 'waiting' || (await $.clock.now()) >= deadline) return { saved, fresh }
    await new Promise<void>(resolve => $.clock.after(IDLE_LOAD_POLL_MS, resolve))
  }
}

// One more /clear is safe only in the empty conversation the first clear made. Anything
// else means the user came back during the wait, and it would wipe what they did. So does
// a session.end that never came: lastReplyAt still holds the handover turn's reply.
async function idleUntouched($: Engine, r: Relay, fresh: string | undefined): Promise<boolean> {
  if (r.turns.size > 0 || r.tools > 0 || r.lastReplyAt !== undefined) return false
  return fresh !== undefined && (await $.session.id()) === fresh
}

// Record when the idle check last fired, at <store>/.idle/<slug>. Not the .nudged mark:
// the Stop nudge and this each fire on their own. Nothing depends on it, so a failed
// write is ignored: r.idleUsed is what stops a repeat.
async function markIdle($: Engine, id: string): Promise<void> {
  const dir = await relayDir($)
  const slug = slugOf(id)
  if (!dir || !slug) return
  await $.fs.write(`${dir.replace(/[/\\]relay$/, '')}/.idle/${slug}`, new Date().toISOString()).catch(() => {})
}

// Mark that the relay is about to ask this session for a handover, at
// <store>/.asked/<slug> holding { at }. The PreToolUse hook (scripts/pre-tool.mjs)
// allows the handover skill call once with it: nobody is at the keyboard to answer
// "Use skill /cornerman:handover?" in a profile that has not allowed it (rig run,
// 2026-10-30). Wall-clock time, as the hook reads it. A failed write only means the
// prompt may ask. An ask that ended unused writes at 0, which the hook refuses: the
// mods' fs has no delete.
async function markAsked($: Engine, id: string, at = Date.now()): Promise<void> {
  const dir = await relayDir($)
  const slug = slugOf(id)
  if (!dir || !slug) return
  await $.fs.write(`${dir.replace(/[/\\]relay$/, '')}/.asked/${slug}`, JSON.stringify({ at })).catch(() => {})
}

// Forget the idle state: a new conversation, or one just compacted, starts over.
function resetIdle(r: Relay): void {
  r.lastReplyAt = undefined
  r.lastTickAt = undefined
  r.turns.clear()
  r.saved = false
  r.idleUsed = false
  r.idleAsked = false
  r.question = undefined
  r.openSaved = undefined
  r.coldAsked = undefined
}

// Put a held message back in the prompt box, unless the box already holds something
// (the user typed again, or the box kept it). Shows `note` when the box has it; a
// surface with no box gets the message itself in the toast, so it is never lost. No
// note: a drop's own reason already said it.
async function restoreDraft($: Engine, text: string, note?: string): Promise<void> {
  let filled = false
  try {
    const box = await $.prompt.read()
    filled = box.text.trim() !== '' || (await $.prompt.fill({ text })).isFilled
  } catch {
    filled = false
  }
  if (!filled) $.ui.toast(`${COLD_UNFILLED} ${text.slice(0, 1500)}`, { timeoutMs: 30000 })
  else if (note) $.ui.toast(note, { timeoutMs: 20000 })
}

// "25 Oct, 6:04 am" style, in the machine's own time zone.
function stamp(ms: number): string {
  return new Date(ms).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

// The session is waiting on a question and the cache is about to expire. Save a
// handover by script: no prompt (it would queue behind the open dialog and run the
// moment the user answers) and no /clear (they are still mid-conversation). The
// user is told once, when they answer.
async function openQuestionSave($: Engine, r: Relay, now: number, woke: boolean): Promise<void> {
  const q = r.question
  if (!q || q.tried || r.saved || r.pending || r.idleAsked) return
  if ((r.idle !== 'smart' && r.idle !== 'auto') || woke) return
  if (!idleDue(now - q.at, r.ttlMin) || (await headlessRun($))) return
  const tokens = await contextTokens($)
  if (tokens === undefined || tokens < r.minTokens) return
  const id = await $.session.id()
  const cwd = await $.session.cwd()
  if (!id || !cwd) return
  q.tried = true
  await markIdle($, id)
  const run = await $.process
    .run(
      [
        'node',
        `${$.plugin.root}/scripts/save-open-question.mjs`,
        '--session', id,
        '--cwd', cwd,
        '--asked-at', stamp(q.at),
        '--question', q.text,
      ],
      { timeoutMs: 60000 },
    )
    .catch(() => undefined)
  const saved = /\(id ([^)]+)\)/.exec(run?.stdout ?? '')
  if (run?.exitCode !== 0 || !saved) return
  r.openSaved = `Cache was about to expire: handover ${saved[1]} saved at ${stamp(now)}. Nothing was cleared; /clear will offer it for confirmation once it is an hour old.`
  $.ui.status(r.openSaved)
  $.ui.toast(r.openSaved, { timeoutMs: 15000 })
}

// The mode this window runs on: the one picked in the status bar (<key>.idle.json)
// while that file holds a valid mode, else the plugin option. Read on every look, so
// a pick takes effect in a running session; dropping the file puts the option back.
async function takeIdleMode($: Engine, r: Relay): Promise<void> {
  let picked: IdleMode | undefined
  try {
    const dir = await relayDir($)
    if (dir) picked = idleOverride(await $.fs.read(`${dir}/${r.key}.idle.json`))
  } catch {
    // No file: the plugin option stands.
  }
  r.idle = idleEffective(picked ?? r.idleBase, r.ttlMin)
}

// One look at the idle state. Acts at most once until the user types again.
async function idleCheck($: Engine, r: Relay): Promise<void> {
  const now = await $.clock.now()
  await takeIdleMode($, r)
  // A gap far past one tick means the machine was asleep: the cache clock moved
  // while this one did not, so nothing is submitted on that look.
  const woke = idleWoke(r.lastTickAt, now)
  r.lastTickAt = now
  if (r.idle === 'off' || !r.interactive) return
  // A question in the session's first turn has no earlier reply, so this comes first.
  if (r.question) return openQuestionSave($, r, now, woke)
  if (r.lastReplyAt === undefined) return
  if (r.turns.size > 0 || r.idleUsed || r.pending || r.idleAsked) return
  const idle = now - r.lastReplyAt
  if (!idleDue(idle, r.ttlMin) || (await headlessRun($))) return
  // Read the context size only now that everything else says to act.
  const tokens = await contextTokens($)
  if (tokens === undefined || tokens < r.minTokens) return
  const id = await $.session.id()
  if (!id) return
  r.idleUsed = true
  await markIdle($, id)
  const left = Math.max(1, Math.round((r.ttlMin * 60_000 - idle) / 60_000))
  // Auto needs a quiet session: a tool call in flight may be waiting on a
  // permission prompt, and a submitted prompt would queue behind it. Message then.
  const smart = r.idle === 'smart'
  if ((r.idle === 'auto' || smart) && r.tools === 0 && !woke) {
    r.idleAsked = true
    $.ui.toast(
      `Idle, the cache expires in about ${left} min. ${smart ? 'Checking whether a handover is needed.' : 'Writing a handover now.'}`,
      { timeoutMs: 10000 },
    )
    await markAsked($, id)
    await $.prompt.submit({ text: smart ? IDLE_SMART_TEXT : IDLE_HANDOVER_TEXT, asUser: true }).catch(async err => {
      r.idleAsked = false
      await markAsked($, id, 0)
      $.ui.toast(`Idle handover refused: ${String(err)}`, { timeoutMs: 15000 })
    })
    return
  }
  // The message stays in the status line until the next turn starts. It is the
  // user's to act on, so the toast is only a nudge to look.
  r.idleShown = true
  $.ui.status(idleToast(left))
  $.ui.toast(idleToast(left), { timeoutMs: 8000 })
}

// The idle check's timer, once per process. Not under the headless runner.
async function idleTick($: Engine, r: Relay): Promise<void> {
  // Runs with idle off too: a mode picked in the status bar can turn it on later.
  if (r.ticking) return
  r.ticking = true
  if (await headlessRun($)) return
  let busy = false
  $.clock.every(IDLE_TICK_MS, () => {
    if (busy) return
    busy = true
    void idleCheck($, r)
      .catch(() => {})
      .finally(() => {
        busy = false
      })
  })
}

// What the end of a main-thread turn does with a pending save.
async function decide($: Engine, r: Relay, reason: string): Promise<void> {
  if (!r.pending) {
    // The turn the idle prompt started ended with nothing saved: drop the ask.
    // In smart mode that is the model's answer, so say the session was left alone.
    const draft = r.coldDraft
    r.coldDraft = undefined
    const declined = r.idleAsked && r.idle === 'smart' && reason === 'answer' && draft === undefined
    if (r.idleAsked) {
      const asker = await $.session.id()
      if (asker) await markAsked($, asker, 0)
    }
    r.idleAsked = false
    if (declined) $.ui.toast('Idle check: no handover saved, the session is left as it is.', { timeoutMs: 10000 })
    // The guard's handover turn ended with nothing saved: the message is the user's to send.
    if (draft !== undefined) await restoreDraft($, draft, 'No handover was saved. Your message is in the prompt box.')
    return warnUnarmed($, r, reason)
  }
  // An idle handover saves and clears, whatever the relay's budget, and does not
  // continue: the user is away, so the fresh session waits for them. The saved
  // handover still loads at the start of the new session.
  if (r.idleAsked) {
    const draft = r.coldDraft
    r.coldDraft = undefined
    r.idleAsked = false
    r.pending = false
    if (reason !== 'answer' || (await headlessRun($))) {
      if (draft !== undefined) await restoreDraft($, draft, 'Nothing was cleared. Your message is in the prompt box.')
      return
    }
    if (r.showStatus) $.ui.status('Clearing...')
    const id = await $.session.id()
    $.clock.after(300, () => {
      $.command
        .run({ command: 'clear' })
        .then(async () => {
          // A handover still waiting by then means the hook was killed or failed. It is
          // this window's, so one more /clear can load it. Asked of the record, because
          // the host reports the clear as done either way.
          let { saved, fresh } = await idleSettled($, id)
          if (saved?.status === 'waiting' && (await idleUntouched($, r, fresh))) {
            await $.command.run({ command: 'clear' })
            ;({ saved } = await idleSettled($, id))
          }
          const text = draft === undefined ? idleClearedText(saved) : coldClearedText(saved)
          $.ui.status(text)
          if (draft === undefined) $.ui.toast(text, { timeoutMs: 20000 })
          else await restoreDraft($, draft, text)
        })
        .catch(async err => {
          $.ui.status(shown(r))
          $.ui.toast(`cornerman idle handover: /clear refused: ${String(err)}`, { timeoutMs: 15000 })
          if (draft !== undefined) await restoreDraft($, draft, 'Your message is in the prompt box.')
        })
    })
    return
  }
  // Turned off for this window: drop the save quietly.
  if (r.limit === 0) {
    r.pending = false
    return
  }
  // The headless runner (run.mjs) ends the process instead; it has its own budget.
  if (await headlessRun($)) {
    r.pending = false
    return
  }
  // An interrupted or failed turn is the user's to finish: do not clear under them.
  if (reason !== 'answer') {
    r.pending = false
    return
  }
  if (r.used >= r.limit) {
    r.pending = false
    $.ui.toast(`cornerman relay: budget of ${r.limit} used. Type /clear to continue from the handover.`, {
      timeoutMs: 15000,
    })
    return
  }
  const head = await headOf($, r.root)
  const sameHead = head !== undefined && head === r.lastHead
  const sameSave = r.saveSig !== undefined && r.saveSig === r.lastSig
  r.stalled = sameHead && sameSave ? r.stalled + 1 : 0
  r.lastHead = head
  r.lastSig = r.saveSig
  if (r.stalled >= 2) {
    r.pending = false
    $.ui.toast(
      'cornerman relay: stopped. Two continued sessions in a row made no new commit and saved the same handover. Type /clear to continue from the handover.',
      { timeoutMs: 15000 },
    )
    return
  }
  r.used++
  if (r.showStatus) $.ui.status('Clearing...')
  // Not awaited: command.run rejects inside a hook the turn is waiting on,
  // and the clear is queued until the session is idle anyway.
  $.clock.after(300, () => {
    $.command.run({ command: 'clear' }).catch(err => {
      r.pending = false
      $.ui.status(shown(r))
      $.ui.toast(`cornerman relay: /clear refused: ${String(err)}`, { timeoutMs: 15000 })
    })
  })
}

export const register: Register = (on, options) => {
  // Off still registers: /relay and the status bar can turn it on for this window.
  const configured = budget(options.relay)
  const r: Relay = {
    configured,
    showStatus: options.status_line !== false,
    limit: configured,
    key: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    sessions: [],
    applied: 0,
    used: 0,
    pending: false,
    lastHead: undefined,
    stalled: 0,
    saveSig: undefined,
    lastSig: undefined,
    since: Date.now(),
    savedSeen: undefined,
    root: undefined,
    headless: false,
    asked: 0,
    polling: false,
    warned: undefined,
    idle: idleEffective(idleMode(options.idle_handover), positive(options.cache_ttl_minutes, DEFAULT_TTL_MIN)),
    idleBase: idleMode(options.idle_handover),
    ttlMin: positive(options.cache_ttl_minutes, DEFAULT_TTL_MIN),
    minTokens: positive(options.idle_min_tokens, DEFAULT_IDLE_MIN_TOKENS),
    lastReplyAt: undefined,
    tools: 0,
    turns: new Set(),
    ticking: false,
    lastTickAt: undefined,
    interactive: true,
    saved: false,
    idleUsed: false,
    idleAsked: false,
    idleShown: false,
    question: undefined,
    openSaved: undefined,
    coldGuard: coldGuardMode(options.cold_guard),
    coldAsked: undefined,
    coldDraft: undefined,
  }

  on('session.start', async ($, e, next) => {
    const result = await next(e)
    r.headless = await headlessRun($)
    const cwd = (e as { cwd?: string }).cwd
    if (cwd) r.root ??= cwd
    resetIdle(r)
    // A session that is not interactive (-p, the SDK) has nobody to message. The VS Code
    // extension also reports isInteractive:false (surface null), but a person is there;
    // its entrypoint variable tells it apart from -p and the SDK.
    r.interactive =
      (e as { isInteractive?: boolean }).isInteractive !== false || (await $.env.get('CLAUDE_CODE_ENTRYPOINT')) === 'claude-vscode'
    await $.command.register({
      name: 'relay',
      description: 'Clear and continue by itself in this window: off, on, unlimited or a number',
      argumentHint: '[off|on|unlimited|<n>]',
      immediate: true,
    })
    $.ui.status(shown(r))
    await publish($, r)
    await poll($, r)
    await idleTick($, r)
    return result
  })

  // Bare /relay reports; with an argument it sets this window's budget and starts
  // the count and the stall guard over. Typed later than any status-bar choice not
  // yet taken, so it wins over that one.
  on('command.run', { command: 'relay' }, async ($, e) => {
    if (e.args.trim() === '') return { text: relayStatus(r.limit, r.used) }
    const set = parseRelay(e.args, configured)
    if (set === undefined) return { text: `relay: "${e.args.trim()}" not understood. Use off, on, unlimited or a number.` }
    setLimit(r, set, Date.now())
    $.ui.status(shown(r))
    await publish($, r)
    return { text: relayStatus(r.limit, r.used) }
  })

  // Count tool calls in flight, any thread (one may be waiting on a permission
  // prompt), and turns running. Registered with the idle handover off too: a mode
  // picked in the status bar can turn it on in a session that began without it.
  on('tool.call', async ($, e, next) => {
    r.tools++
    // Any other main-thread tool call still open is treated like an open question: the
    // host gives no event for a permission prompt, so a call held past the cache TTL is
    // either one or a slow run, and a scripted save is harmless in both. An open
    // question keeps its own entry.
    let held: Relay['question']
    if (e.agentId === undefined && e.tool !== 'AskUserQuestion' && !r.question) {
      held = {
        at: await $.clock.now(),
        text: `Tool call ${e.tool} was waiting, probably on a permission prompt (or a long-running call). Check what it was about to do before continuing.`,
      }
      r.question = held
      await idleTick($, r)
    }
    try {
      return await next(e)
    } finally {
      r.tools = Math.max(0, r.tools - 1)
      if (held && r.question === held) {
        r.question = undefined
        r.openSaved = undefined
      }
    }
  })

  // A question waiting for the user: remember it while it is open. Extending the
  // answer's text with a note does not work: VS Code builds that result itself
  // (rig, 2026-10-25), so the note is the toast and status line only.
  on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)
    const asked = (e as unknown as { questions?: { question?: string; options?: { label?: string }[] }[] }).questions ?? []
    r.question = {
      at: await $.clock.now(),
      text: asked
        .map(x => `${x.question ?? ''} [${(x.options ?? []).map(o => o.label ?? '').join(' | ')}]`)
        .join(' / ')
        .slice(0, 1500),
    }
    // The timer starts at the end of a turn; this turn has not ended and may be the first.
    await idleTick($, r)
    try {
      return await next(e)
    } finally {
      r.question = undefined
      r.openSaved = undefined
    }
  })

  on('turn.start', async ($, e, next) => {
    r.turns.add(e.turnId)
    // The idle message stays until the user is back and a turn starts.
    r.idleShown = false
    $.ui.status(shown(r))
    return next(e)
  })

  // The cold-chat guard: a prompt the user typed after the cache lapsed, in a large
  // context. Never a slash command (/clear and /cornerman:handover are the ways out),
  // a hidden prompt, one typed over a running turn, or one a plugin, peer or task sent.
  on('prompt.submit', async ($, e, next) => {
    if (!e.isMeta && COLD_ORIGINS.has(e.origin.kind)) r.idleUsed = false
    if (r.coldGuard === 'off' || !r.interactive || r.headless) return next(e)
    if (e.command || e.isMeta || e.turnId !== undefined || !COLD_ORIGINS.has(e.origin.kind)) return next(e)
    if (r.turns.size > 0 || r.idleAsked || r.pending) return next(e)
    const last = r.lastReplyAt
    const now = await $.clock.now()
    // Once per lapse: a held message sent again goes through.
    if (last === undefined || r.coldAsked === last || !cacheLapsed(last, now, r.ttlMin)) return next(e)
    const tokens = await contextTokens($)
    if (tokens === undefined || !coldAtSubmit(last, now, r.ttlMin, tokens, r.minTokens)) return next(e)
    r.coldAsked = last
    let pick = COLD_HOLD
    try {
      pick = await $.ui.ask(coldQuestion(now - last, r.ttlMin, tokens), {
        options: [COLD_SEND, COLD_HANDOVER, COLD_HOLD],
        header: 'Cold cache',
      })
    } catch {
      // Dismissed, or no one could be asked: hold it; Enter again sends.
    }
    if (pick === COLD_SEND) return next(e)
    $.clock.after(300, () => void restoreDraft($, e.text))
    if (pick !== COLD_HANDOVER) return { drop: COLD_HELD }
    // Hand over first: the same ask-save-clear the idle handover runs, with no resume,
    // and the message waits in the box for the fresh session.
    const id = await $.session.id()
    r.idleAsked = true
    r.coldDraft = e.text
    if (id) await markAsked($, id)
    $.clock.after(300, () => {
      void $.prompt.submit({ text: COLD_HANDOVER_TEXT, asUser: true }).catch(async err => {
        r.idleAsked = false
        r.coldDraft = undefined
        if (id) await markAsked($, id, 0)
        $.ui.toast(`Handover refused: ${String(err)}. Your message is in the prompt box.`, { timeoutMs: 15000 })
      })
    })
    return { drop: COLD_HANDING }
  })

  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    // A subagent has the session's id, so its save leaves the session's mark: one that
    // appears during its call is its own, and is taken here so no turn end acts on it.
    if (e.agentId !== undefined) {
      const before = (await savedMark($))?.id
      const ran = await next(e)
      const after = (await savedMark($))?.id
      if (after !== before) r.savedSeen = after
      return ran
    }
    const ran = await next(e)
    if (
      SAVE_SCRIPT.test(e.command.replace(/\\/g, '/')) &&
      ran.deny === undefined &&
      ran.isError !== true &&
      SAVED_LINE.test(ran.text ?? '')
    ) {
      r.pending = true
      r.saved = true
      r.saveSig = (ran.text ?? '').replace(/\(id [0-9a-z]+\)/g, '').trim()
    }
    return ran
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    // Any thread's turn ends here, so its id leaves the running set.
    r.turns.delete(e.turnId)
    if (e.agentId !== undefined) return result
    // Only a turn that answered counts as the user's last reply: an aborted or
    // failed one did not refresh the cache the way a finished request does.
    if (e.reason === 'answer') r.lastReplyAt = await $.clock.now()
    await takeOverride($, r)
    await takeSaved($, r)
    if (r.pending) r.idleUsed = true
    await decide($, r, e.reason)
    await publish($, r)
    await poll($, r)
    await idleTick($, r)
    return result
  })

  // A compacted conversation is a new, small one: the idle state starts over.
  on('session.compact', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId === undefined) resetIdle(r)
    return result
  })

  on('session.end', async ($, e, next) => {
    const result = await next(e)
    resetIdle(r)
    if (e.reason !== 'clear' || !r.pending) return result
    r.pending = false
    if (r.showStatus) $.ui.status('Continuing...')
    $.clock.after(1000, () => {
      $.prompt
        .submit({ text: RESUME_TEXT, asUser: true })
        .then(() => {
          $.ui.status(shown(r))
          // The VS Code panel draws no status line; a toast is the count it can show.
          $.ui.toast(`cornerman ${relayStatus(r.limit, r.used)}`, { timeoutMs: 8000 })
          return publish($, r)
        })
        .catch(err => {
          $.ui.status(shown(r))
          $.ui.toast(`cornerman relay: submit refused: ${String(err)}`, { timeoutMs: 15000 })
        })
    })
    return result
  })
}
