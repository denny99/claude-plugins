// Reine Regeln des Mods: welche Zeilen einer Sitzung nach Matrix gehen und wie. Ohne `$`, damit die
// Tests sie direkt prüfen können.

/** Eine Zeile, wie die Bridge sie unter POST /api/v1/rows annimmt. */
export type BridgeRow = {
  session_id: string
  project: string
  title?: string
  role: 'user' | 'assistant' | 'tool' | 'notice' | 'idle'
  text: string
  ts?: number
  id?: string
}

/** Was der Mod von einem session.append-Ereignis braucht (die Felder, die er liest). */
export type AppendLike = {
  message: {
    type: string
    role?: string
    isMeta?: true
    content: readonly { type: string; [field: string]: unknown }[]
  }
  door: string
  origin: { kind: string; name?: string; asUser?: true }
  uuid: string
  agentId?: string
}

/** Herkunft von Prompts, die nicht Dennys eigene Worte sind (Meldungen, andere Sitzungen, Automatik). */
const NOT_THE_PERSON = new Set([
  'task-notification',
  'scheduled-trigger',
  'peer',
  'peer-send-message',
  'projects-relay',
  'channel',
  'coordinator',
  'observer',
  'observer-activity',
  'auto-continuation',
  'engine',
  'hook',
  'model',
  'tool',
])

const clip = (s: string, max: number) => (s.length <= max ? s : s.slice(0, max - 1) + '…')

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

const baseName = (p: string) => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? p

/** Projektname aus dem Sitzungsordner; ein Worktree unter `<repo>/.claude/worktrees/<name>` zählt als `<repo>`. */
export function projectName(root: string): string {
  const m = root.match(/^(.*?)[\\/]\.claude[\\/]worktrees[\\/][^\\/]+/)
  return baseName(m?.[1] ?? root) || 'Claude Code'
}

/** Titel aus dem ersten Prompt: erste Zeile, höchstens 60 Zeichen. */
export function titleFrom(prompt: string): string {
  const line = prompt.split('\n').map(l => l.trim()).find(l => l !== '') ?? ''
  return clip(line, 60)
}

/** Eine Zeile je Werkzeugaufruf, nie die Ausgabe: „🔧 Bash: flutter test“. */
export function toolLine(name: string, input: unknown): string {
  const i = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  let detail = ''
  switch (name) {
    case 'Bash':
      detail = str(i.description) || str(i.command).split('\n')[0] || ''
      break
    case 'Read':
    case 'Edit':
    case 'Write':
    case 'NotebookEdit':
      detail = baseName(str(i.file_path) || str(i.notebook_path))
      break
    case 'Grep':
    case 'Glob':
      detail = str(i.pattern)
      break
    case 'WebFetch':
      try {
        detail = new URL(str(i.url)).host
      } catch {
        detail = ''
      }
      break
    case 'WebSearch':
      detail = str(i.query)
      break
    case 'Agent':
    case 'Task':
      detail = str(i.description)
      break
    case 'Skill':
      detail = str(i.skill)
      break
  }
  let label = name
  const mcp = name.match(/^mcp__(.+?)__(.+)$/)
  if (mcp) label = `${mcp[1]} · ${mcp[2]}`
  return clip(detail ? `🔧 ${label}: ${detail}` : `🔧 ${label}`, 140)
}

export type Ctx = {
  sessionId: string
  project: string
  /** Name dieses Plugins: Prompts, die es selbst (aus Matrix) eingereicht hat, gehen nicht zurück. */
  pluginName: string
  mirrorTools: boolean
  now: number
}

/** Die Zeilen, die ein session.append-Ereignis nach Matrix bringt (oft keine). */
export function rowsFromAppend(e: AppendLike, ctx: Ctx): BridgeRow[] {
  if (e.agentId !== undefined) return []
  const base = { session_id: ctx.sessionId, project: ctx.project, ts: ctx.now }
  const { message } = e

  if (e.door === 'prompt' && message.type === 'user' && !message.isMeta) {
    if (NOT_THE_PERSON.has(e.origin.kind)) return []
    if (e.origin.kind === 'plugin' && e.origin.name === ctx.pluginName) return []
    const text = message.content
      .filter(b => b.type === 'text')
      .map(b => str(b.text))
      .filter(t => t !== '')
      .join('\n\n')
    return text ? [{ ...base, role: 'user', text, id: e.uuid }] : []
  }

  if (e.door === 'response' && message.type === 'assistant') {
    const rows: BridgeRow[] = []
    message.content.forEach((b, n) => {
      const id = `${e.uuid}:${n}`
      if (b.type === 'text') {
        const text = str(b.text)
        if (text) rows.push({ ...base, role: 'assistant', text, id })
      } else if (b.type === 'tool_use' && ctx.mirrorTools) {
        rows.push({ ...base, role: 'tool', text: toolLine(str(b.name), b.input), id })
      }
    })
    return rows
  }

  return []
}

/** Zeile zu einem Wechsel des Sitzungszustands: Freigabe nötig, oder fertig. */
export function rowFromState(
  state: { status: string; waitingFor?: string },
  previous: string | undefined,
  ctx: Pick<Ctx, 'sessionId' | 'project' | 'now'>,
): BridgeRow | undefined {
  const key = state.status === 'waiting' ? `waiting:${state.waitingFor ?? ''}` : state.status
  if (key === previous) return undefined
  const base = { session_id: ctx.sessionId, project: ctx.project, ts: ctx.now }
  if (key === 'waiting:permission prompt') {
    return {
      ...base,
      role: 'notice',
      text: '⏸ Claude wartet auf eine Freigabe. Die geht nur in Claude Code selbst, nicht von hier.',
    }
  }
  if (state.status === 'waiting') {
    return { ...base, role: 'notice', text: `⏸ Claude wartet (${state.waitingFor ?? 'Eingabe'}) in Claude Code.` }
  }
  if (state.status === 'idle') return { ...base, role: 'idle', text: '' }
  return undefined
}

/** Schlüssel des Sitzungszustands für rowFromState. */
export function stateKey(state: { status: string; waitingFor?: string }): string {
  return state.status === 'waiting' ? `waiting:${state.waitingFor ?? ''}` : state.status
}
