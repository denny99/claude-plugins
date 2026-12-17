import { expect, test } from 'claude-code/testing'
import {
  type AppendLike,
  projectName,
  rowFromState,
  rowsFromAppend,
  stateKey,
  titleFrom,
  toolLine,
} from '../hooks/rows'

const ctx = { sessionId: 'abc-1', project: 'messenger', pluginName: 'claudecode-bridge', mirrorTools: true, now: 1000 }

const prompt = (text: string, origin: AppendLike['origin'] = { kind: 'composer' }): AppendLike => ({
  message: { type: 'user', role: 'user', content: [{ type: 'text', text }] },
  door: 'prompt',
  origin,
  uuid: 'u1',
})

const response = (content: AppendLike['message']['content']): AppendLike => ({
  message: { type: 'assistant', role: 'assistant', content },
  door: 'response',
  origin: { kind: 'model' },
  uuid: 'r1',
})

test('Dennys Prompt geht als user-Zeile', async () => {
  expect(rowsFromAppend(prompt('  Bau die Bridge  '), ctx)).toEqual([
    { session_id: 'abc-1', project: 'messenger', ts: 1000, role: 'user', text: 'Bau die Bridge', id: 'u1' },
  ])
})

test('Prompts aus Matrix (eigenes Plugin) und von Automatik gehen nicht zurück', async () => {
  expect(rowsFromAppend(prompt('aus Matrix', { kind: 'plugin', name: 'claudecode-bridge', asUser: true }), ctx)).toEqual([])
  expect(rowsFromAppend(prompt('Bericht', { kind: 'task-notification' }), ctx)).toEqual([])
  expect(rowsFromAppend(prompt('Hallo', { kind: 'peer-send-message' }), ctx)).toEqual([])
  expect(rowsFromAppend(prompt('anderes Plugin', { kind: 'plugin', name: 'other', asUser: true }), ctx)).toHaveLength(1)
})

test('Meta-Zeilen, Subagenten und andere Türen bleiben weg', async () => {
  const meta = prompt('x')
  expect(rowsFromAppend({ ...meta, message: { ...meta.message, isMeta: true } }, ctx)).toEqual([])
  expect(rowsFromAppend({ ...response([{ type: 'text', text: 'hi' }]), agentId: 'a1' }, ctx)).toEqual([])
  expect(rowsFromAppend({ ...prompt('x'), door: 'tool-result' }, ctx)).toEqual([])
})

test('Antwort: Text als assistant, Werkzeug als eine Zeile, Denken nie', async () => {
  const rows = rowsFromAppend(
    response([
      { type: 'thinking', thinking: 'geheim' },
      { type: 'text', text: 'Fertig.' },
      { type: 'tool_use', name: 'Bash', input: { command: 'fvm flutter test\nmehr', description: 'Run tests' } },
    ]),
    ctx,
  )
  expect(rows.map(r => [r.role, r.text, r.id])).toEqual([
    ['assistant', 'Fertig.', 'r1:1'],
    ['tool', '🔧 Bash: Run tests', 'r1:2'],
  ])
  expect(rowsFromAppend(response([{ type: 'tool_use', name: 'Bash', input: {} }]), { ...ctx, mirrorTools: false })).toEqual([])
})

test('Werkzeugzeilen sind kurz und zeigen nie Ausgaben', async () => {
  expect(toolLine('Bash', { command: 'flutter test\n--x' })).toBe('🔧 Bash: flutter test')
  expect(toolLine('Edit', { file_path: '/a/b/contact_index.dart', old_string: 'x' })).toBe('🔧 Edit: contact_index.dart')
  expect(toolLine('WebFetch', { url: 'https://example.com/a?b' })).toBe('🔧 WebFetch: example.com')
  expect(toolLine('mcp__messenger__send_message', { text: 'x' })).toBe('🔧 messenger · send_message')
  expect(toolLine('TodoWrite', { todos: [] })).toBe('🔧 TodoWrite')
  expect(toolLine('Bash', { command: 'x'.repeat(300) }).length).toBe(140)
})

test('Projekt und Titel', async () => {
  expect(projectName('/Users/d/IdeaProjects/privat/messenger')).toBe('messenger')
  expect(projectName('/Users/d/IdeaProjects/privat/messenger/.claude/worktrees/claudecode-network-c7bdc8')).toBe('messenger')
  expect(projectName('/Users/d/repo/')).toBe('repo')
  expect(titleFrom('\n  Baue eine Bridge  \nmit Details')).toBe('Baue eine Bridge')
  expect(titleFrom('y'.repeat(80))).toHaveLength(60)
})

test('Zustand: Hinweis bei Freigabe, idle nur beim Wechsel', async () => {
  const c = { sessionId: 's', project: 'p', now: 1 }
  const waiting = { status: 'waiting', waitingFor: 'permission prompt' }
  expect(rowFromState(waiting, 'busy', c)?.role).toBe('notice')
  expect(rowFromState(waiting, stateKey(waiting), c)).toBeUndefined()
  expect(rowFromState({ status: 'idle' }, 'busy', c)).toEqual({ session_id: 's', project: 'p', ts: 1, role: 'idle', text: '' })
  expect(rowFromState({ status: 'busy' }, 'idle', c)).toBeUndefined()
})
