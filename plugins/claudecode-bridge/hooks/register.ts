// claudecode-bridge: spiegelt jede Claude-Code-Sitzung in einen Matrix-Chat (Bridge mautrix-claudecode auf
// dem Pi) und gibt Antworten aus diesem Chat als Prompt in die Sitzung zurück.
//
// Hin: session.append → Zeilen (Prompt, Claudes Text, eine Zeile je Werkzeug) → POST /api/v1/rows.
// Zurück: Long-Poll GET /api/v1/inbox je Sitzung → $.prompt.submit({ asUser: true }), wartet auf Leerlauf.
// Freigaben (Permission-Prompts) gehen nicht über Matrix; der Chat bekommt nur einen Hinweis.
import type { EngineInterface, Register } from 'claude-code'
import { type BridgeRow, projectName, rowFromState, rowsFromAppend, stateKey, titleFrom } from './rows'

type Engine = EngineInterface
type Memo = { title?: string; boot?: string; cursor?: number; active?: boolean; seen: number }
type InboxReply = { boot: string; cursor: number; messages: { text: string }[] }

const MEMO_KEY = 'sessions'
const POLLER_PREFIX = 'poller:'
const MAX_QUEUE = 500
const BATCH = 50
const MAX_TEXT = 100_000

// Zustand dieser geladenen Fassung (ein Neuladen fängt hier neu an; Dauerhaftes steht in $.store).
const cfg = { url: '', headers: {} as Record<string, string>, mirrorTools: true }
const st = {
  memos: undefined as Record<string, Memo> | undefined,
  project: undefined as string | undefined,
  queue: [] as BridgeRow[],
  chain: Promise.resolve() as Promise<void>,
  flushing: false,
  failures: 0,
  retryPending: false,
  lastState: undefined as string | undefined,
}

// --- Merkzettel je Sitzung (Titel, Inbox-Cursor), über Neustarts in $.store ---
async function loadMemos($: Engine): Promise<Record<string, Memo>> {
  if (!st.memos) st.memos = ((await $.store.get(MEMO_KEY)) ?? {}) as Record<string, Memo>
  return st.memos
}

async function memo($: Engine, sid: string): Promise<Memo> {
  return (await loadMemos($))[sid] ?? { seen: 0 }
}

async function saveMemo($: Engine, sid: string, patch: Partial<Memo>): Promise<void> {
  const all = await loadMemos($)
  all[sid] = { ...(all[sid] ?? { seen: 0 }), ...patch, seen: await $.clock.now() }
  const keep = Object.entries(all)
    .sort((a, b) => b[1].seen - a[1].seen)
    .slice(0, 100)
  st.memos = Object.fromEntries(keep)
  await $.store.set(MEMO_KEY, st.memos)
}

async function context($: Engine) {
  st.project ??= projectName(await $.session.root())
  return {
    sessionId: await $.session.id(),
    project: st.project,
    pluginName: $.plugin.name,
    mirrorTools: cfg.mirrorTools,
    now: await $.clock.now(),
  }
}

// --- Hin: Warteschlange, in Reihenfolge, mit Wiederholen ---
async function redact($: Engine, text: string): Promise<string> {
  const cut = text.length > MAX_TEXT ? text.slice(0, MAX_TEXT) : text
  try {
    return await $.session.redact(cut)
  } catch {
    return '[nicht gespiegelt: Text ließ sich nicht prüfen]'
  }
}

function enqueue($: Engine, make: () => Promise<BridgeRow[]>): void {
  st.chain = st.chain.then(() => addRows($, make)).catch(() => {})
}

async function addRows($: Engine, make: () => Promise<BridgeRow[]>): Promise<void> {
  const rows = await make()
  for (const row of rows) {
    if (row.text) row.text = await redact($, row.text)
    st.queue.push(row)
  }
  if (st.queue.length > MAX_QUEUE) st.queue.splice(0, st.queue.length - MAX_QUEUE)
  await flush($)
}

async function postRows($: Engine, rows: BridgeRow[]): Promise<number> {
  try {
    const res = await $.http.fetch(`${cfg.url}/api/v1/rows`, {
      method: 'POST',
      headers: cfg.headers,
      body: JSON.stringify({ rows }),
      timeoutMs: 20_000,
    })
    return res.status
  } catch {
    return 0
  }
}

async function flush($: Engine): Promise<void> {
  if (st.flushing) return
  st.flushing = true
  try {
    while (st.queue.length > 0) {
      const batch = st.queue.slice(0, BATCH)
      const status = await postRows($, batch)
      if ((status >= 200 && status < 300) || status === 400) {
        // 400: die Bridge lehnt die Zeilen ab; nicht endlos wiederholen.
        st.queue.splice(0, batch.length)
        if (status !== 400) st.failures = 0
      } else {
        st.failures++
        scheduleRetry($)
        return
      }
    }
  } finally {
    st.flushing = false
  }
}

function scheduleRetry($: Engine): void {
  if (st.retryPending) return
  st.retryPending = true
  const wait = Math.min(60_000, 1000 * 2 ** Math.min(st.failures, 6))
  $.clock.after(wait, () => {
    st.retryPending = false
    enqueue($, async () => [])
  })
}

async function rowsForAppend($: Engine, e: Parameters<typeof rowsFromAppend>[0]): Promise<BridgeRow[]> {
  const ctx = await context($)
  const rows = rowsFromAppend(e, ctx)
  if (rows.length === 0) return rows
  const m = await memo($, ctx.sessionId)
  let title = m.title
  const prompt = rows.find(r => r.role === 'user')
  if (!title && prompt) title = titleFrom(prompt.text)
  if (title !== m.title || !m.active) await saveMemo($, ctx.sessionId, { title, active: true })
  return title ? rows.map(r => ({ ...r, title })) : rows
}

async function rowsForState(
  $: Engine,
  state: { status: string; waitingFor?: string },
  previous: string | undefined,
): Promise<BridgeRow[]> {
  const ctx = await context($)
  if (!(await memo($, ctx.sessionId)).active) return []
  const row = rowFromState(state, previous, ctx)
  return row ? [row] : []
}

// --- Zurück: Long-Poll je Sitzung; nach einem Neuladen übernimmt die neue Fassung ---
async function ownsSession($: Engine, sid: string, owner: string): Promise<boolean> {
  if ((await $.store.get(POLLER_PREFIX + sid)) === owner) return true
  // Nach /clear hat die Sitzung eine neue ID: dort weitermachen, wenn noch niemand pollt.
  const { isSet } = await $.store.set(POLLER_PREFIX + sid, owner, { ifVersion: 0 })
  return isSet
}

async function pollOnce($: Engine, owner: string): Promise<boolean> {
  const sid = await $.session.id()
  if (!(await ownsSession($, sid, owner))) return false
  const m = await memo($, sid)
  const query = new URLSearchParams({ session: sid, after: String(m.cursor ?? 0), boot: m.boot ?? '', wait: '45' })
  const res = await $.http.fetch(`${cfg.url}/api/v1/inbox?${query.toString()}`, {
    headers: cfg.headers,
    timeoutMs: 60_000,
  })
  if (!res.ok) throw new Error(`inbox ${res.status}`)
  const reply = JSON.parse(res.text) as InboxReply
  if ((await $.store.get(POLLER_PREFIX + sid)) !== owner) return false
  // Cursor zuerst sichern: lieber eine Antwort verlieren als sie doppelt einreichen.
  await saveMemo($, sid, { boot: reply.boot, cursor: reply.cursor })
  for (const msg of reply.messages) {
    const text = msg.text.trim()
    if (text) await $.prompt.submit({ text, asUser: true })
  }
  return true
}

async function pollLoop($: Engine, owner: string): Promise<void> {
  let backoff = 1000
  for (;;) {
    try {
      if (!(await pollOnce($, owner))) return
      backoff = 1000
    } catch {
      try {
        await $.clock.sleep(backoff)
      } catch {
        return
      }
      backoff = Math.min(backoff * 2, 60_000)
    }
  }
}

async function startPolling($: Engine): Promise<void> {
  const sid = await $.session.id()
  const owner = `${sid}:${await $.clock.now()}:${Math.random().toString(36).slice(2)}`
  await $.store.set(POLLER_PREFIX + sid, owner)
  // Alte Poller-Einträge anderer Sitzungen aufräumen (die 30 neuesten bleiben).
  const stale = (await $.store.keys()).filter(k => k.startsWith(POLLER_PREFIX) && k !== POLLER_PREFIX + sid)
  for (const k of stale.slice(0, Math.max(0, stale.length - 30))) await $.store.delete(k)
  void pollLoop($, owner)
}

export const register: Register = (on, options) => {
  const url = String(options.bridgeUrl ?? '').trim().replace(/\/+$/, '')
  const token = String(options.token ?? '').trim()
  if (options.enabled === false || url === '' || token === '') return
  cfg.url = url
  cfg.headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  cfg.mirrorTools = options.mirrorTools !== false

  on('session.append', async ($, e, next) => {
    const stored = await next(e)
    enqueue($, () => rowsForAppend($, e))
    return stored
  })

  // Hinweis bei Freigabe, Tippen aus bei Leerlauf (nur für Sitzungen, die schon einen Chat haben).
  on('session.state', async ($, e, next) => {
    const result = await next(e)
    const previous = st.lastState
    st.lastState = stateKey(e)
    enqueue($, () => rowsForState($, e, previous))
    return result
  })

  on('session.start', async ($, e, next) => {
    const result = await next(e)
    await startPolling($)
    return result
  })
}
