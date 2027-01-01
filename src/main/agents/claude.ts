import { type Agent, type AgentOpts, type Emit, clip, killTree, lastWords, lineDiff, lines, start } from './base'
import { isRemote } from '../place'
import { getSettings } from '../settings'
import { withClaude } from '../browse'
import { forClaude, ownOn } from '../servers'
import { tmpdir } from 'os'
import type { Decision, Limit, ModelInfo, Step } from '@shared/types'

const MODE = { full: 'bypassPermissions', auto: 'auto', edits: 'acceptEdits', ask: 'default', read: 'plan' } as const
const KIND: Record<string, Step['kind']> = { Read: 'read', NotebookRead: 'read', Edit: 'edit', Write: 'edit', MultiEdit: 'edit', NotebookEdit: 'edit', Bash: 'run', PowerShell: 'run', Grep: 'search', Glob: 'search', WebFetch: 'web', WebSearch: 'web', Task: 'agent', Agent: 'agent' }
const titleOf = (name: string, i: any) => String(i?.file_path ?? i?.command ?? i?.pattern ?? i?.url ?? i?.query ?? i?.description ?? name).split('\n')[0].slice(0, 160)

const sums = (name: string, i: any) => { const l = name === 'Edit' ? [lineDiff(String(i?.old_string ?? ''), String(i?.new_string ?? ''))] : name === 'MultiEdit' ? (i?.edits ?? []).map((e: any) => lineDiff(String(e.old_string ?? ''), String(e.new_string ?? ''))) : name === 'Write' ? [lineDiff('', String(i?.content ?? ''))] : []; return l.length ? { add: l.reduce((a: number, x: any) => a + x.add, 0), del: l.reduce((a: number, x: any) => a + x.del, 0) } : {} }

/** Claude'un bildirdiği kalan hak. Yalnız cevap gelirken öğrenilir. */
const quota = new Map<string, Map<string, Limit>>()
const SPAN: Record<string, [string, number]> = { five_hour: ['Claude · oturum', 300], seven_day: ['Claude · hafta', 10080], seven_day_opus: ['Claude · Opus, haftalık', 10080], seven_day_sonnet: ['Claude · Sonnet, haftalık', 10080] }
const note = (acct: string, i: any, emit: Emit) => {
  if (!i) return
  const [name, mins] = SPAN[i.rateLimitType] ?? ['Claude', undefined], resets = i.resetsAt ? i.resetsAt * 1000 : undefined, no = i.status === 'rejected'
  if (no || Number.isFinite(i.utilization)) quota.set(acct, (quota.get(acct) ?? new Map()).set(name, { name, mins, resets, used: no ? 100 : i.utilization <= 1 ? i.utilization * 100 : i.utilization }))
  if (no) emit({ t: 'limit', resets })
}
export const claudeLimits = (acct = '') => [...(quota.get(acct)?.values() ?? [])].filter((l) => !l.resets || l.resets > Date.now())
/** Programın kendi verdiği güncel model listesi. İleti gönderilmez, hak harcanmaz. */
let seen: { at: number; list: ModelInfo[] } | undefined
export const claudeModels = async (): Promise<ModelInfo[]> => {
  if (seen && Date.now() - seen.at < 3 * 36e5) return seen.list
  const c = start('claude', ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--permission-prompt-tool', 'stdio'], tmpdir(), {})
  try {
    const got = await new Promise<any[]>((ok, no) => {
      const t = setTimeout(() => no(new Error('Claude’un model listesi zamanında alınamadı')), 15000), end = (e: Error) => { clearTimeout(t); no(e) }
      c.on('error', end); c.on('exit', () => end(new Error('Claude kapandı'))); c.stderr.resume()
      lines(c, (m) => { if (m.type === 'control_response' && m.response?.request_id === 'liste') { clearTimeout(t); ok(m.response.response?.models ?? []) } })
      c.stdin.write(JSON.stringify({ type: 'control_request', request_id: 'liste', request: { subtype: 'initialize' } }) + '\n')
    })
    // “Opus” yerine sürümüyle göster: açıklamanın başındaki ad (“Opus 5.6 · …”).
    const list = got.filter((m) => m.value && m.value !== 'default').map((m) => ({ id: String(m.value), name: /^([A-Z][\w]+ [\d.]+(?: \([^)]*\))?)/.exec(String(m.description ?? ''))?.[1] ?? String(m.displayName ?? m.value), ...(m.supportsEffort ? { efforts: m.supportedEffortLevels } : {}) }))
    if (list.length) seen = { at: Date.now(), list }
    return list
  } finally { killTree(c) }
}

export const claude = (o: AgentOpts, emit: Emit): Agent => {
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--replay-user-messages', '--permission-prompt-tool', 'stdio', '--permission-mode', MODE[o.permission]]
  if (o.model) args.push('--model', o.model)
  if (o.effort) args.push('--effort', o.effort)
  if (o.session) args.push('--resume', o.session)
  for (const d of o.dirs ?? []) args.push('--add-dir', d)
  const mcp = isRemote(o.cwd) ? { args: o.far ? ['--mcp-config', o.far.file] : [], env: {} } : forClaude(o)
  // Kullanıcı kendi tarayıcısına izin verdiyse ve Claude eklentisi kuruluysa Claude onu da kullanır. Bu araçların iznini Claude sorar; sormadan çalışan yetkilerde bağlanmaz.
  if (!isRemote(o.cwd) && getSettings().webMine && ['ask', 'edits'].includes(o.permission) && withClaude()) args.push('--chrome')
  // TLK Studio'nun kendi araçlarında izni TLK Studio sorar (control.ts); burada ikinci kez sorulmaz.
  if (isRemote(o.cwd) ? o.far : ownOn(o)) args.push('--allowedTools', 'mcp__tlkstudio')
  const c = start('claude', [...args, ...mcp.args], o.cwd, mcp.env, o.account, o.path)
  const put = (m: object) => { if (c.stdin.writable) c.stdin.write(JSON.stringify(m) + '\n') }
  const asks = new Map<string, any>()
  let err = '', dead = false, streamed = false, halted = false
  /** Tur sürerken eklenen, Claude'un henüz okumadığı sözler. Tur bunlardan önce biterse Claude kendiliğinden yeni tur açar; iş o zaman da sürüyor sayılır. */
  let extra: string[] = [], held = false
  c.stderr.on('data', (d) => (err = (err + d).slice(-1500)))
  c.on('error', (e) => { if (!dead) { dead = true; emit({ t: 'exit', error: e.message }) } })
  c.on('exit', (code) => { if (!dead) { dead = true; emit({ t: 'exit', error: code ? lastWords(o.cwd, err) || `Claude kapandı (${code})` : undefined }) } })
  lines(c, (m) => {
    const sub = m.parent_tool_use_id
    if (m.type === 'rate_limit_event') return note(o.account ?? '', m.rate_limit_info, emit)
    if (m.type === 'system' && m.subtype === 'init') emit({ t: 'session', id: m.session_id })
    else if (m.type === 'stream_event' && !sub) {
      const d = m.event?.delta
      if (d?.type === 'text_delta') { streamed = true; emit({ t: 'delta', text: d.text }) }
      else if (d?.type === 'thinking_delta' && d.thinking) emit({ t: 'think', text: d.thinking })
    } else if (m.type === 'assistant') {
      for (const b of m.message?.content ?? []) {
        if (b.type === 'text' && !sub && !streamed && b.text && !m.error) emit({ t: 'text', text: b.text })
        if (b.type === 'tool_use') emit({ t: 'step', step: { id: b.id, kind: KIND[b.name] ?? 'other', title: titleOf(b.name, b.input), input: clip(b.input), status: 'run', ...sums(b.name, b.input), ...(sub ? { of: sub } : {}) } })
      }
      if (sub) return
      streamed = false
      const u = m.message?.usage
      if (u) emit({ t: 'context', used: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.output_tokens ?? 0) })
    } else if (m.type === 'user' && m.isReplay) {
      const x = m.message?.content, t = typeof x === 'string' ? x : (x ?? []).map((q: any) => q.text ?? '').join(''), n = extra.length; extra = extra.filter((q) => !t.includes(q)); if (extra.length < n) held = false
    } else if (m.type === 'user' && Array.isArray(m.message?.content)) {
      for (const b of m.message.content) if (b.type === 'tool_result') {
        const out = Array.isArray(b.content) ? b.content.map((x: any) => x.text ?? '').join('\n') : b.content
        emit({ t: 'step', step: { id: b.tool_use_id, output: clip(out), status: b.is_error ? 'fail' : 'ok' } })
      }
    } else if (m.type === 'result') {
      const w = Object.values(m.modelUsage ?? {})[0] as any
      if (w?.contextWindow) emit({ t: 'context', used: -1, size: w.contextWindow })
      // Bir kez beklenir; ikinci sonuç turu her durumda bitirir.
      if (extra.length && !halted && !m.is_error && !held) { held = true; return }
      const error = m.is_error ? String(m.result ?? m.errors?.[0] ?? m.subtype) : undefined
      if (!extra.length || (!halted && !m.is_error)) { extra = []; return emit({ t: 'done', error, tokens: m.usage?.output_tokens }) }
      // Durdurulan turun ardında okunmamış söz kaldıysa Claude onunla kendi başına sürmesin; konuşma sonraki iletide kaldığı yerden açılır.
      if (!dead) { dead = true; killTree(c); emit({ t: 'exit', error, left: halted ? undefined : extra }) }
    } else if (m.type === 'control_request' && m.request?.subtype === 'can_use_tool') {
      const r = m.request, id = m.request_id
      asks.set(id, r)
      if (r.tool_name === 'AskUserQuestion') emit({ t: 'ask', ask: { id, kind: 'question', title: 'Sana bir sorusu var', questions: (r.input.questions ?? []).map((q: any) => ({ id: q.question, text: q.question, multi: q.multiSelect, options: (q.options ?? []).map((x: any) => ({ label: x.label, desc: x.description })) })) } })
      else if (r.tool_name === 'ExitPlanMode') emit({ t: 'ask', ask: { id, kind: 'plan', title: 'Plan hazır', detail: String(r.input.plan ?? '') } })
      else emit({ t: 'ask', ask: { id, kind: 'tool', title: `${r.display_name ?? r.tool_name}: ${titleOf(r.tool_name, r.input)}`, detail: clip(r.input.command ?? r.input, 3000) } })
    } else if (m.type === 'control_cancel_request') { asks.delete(m.request_id); emit({ t: 'unask', id: m.request_id }) }
  })
  put({ type: 'control_request', request_id: 'init', request: { subtype: 'initialize' } })
  return {
    async send(text) { extra = []; halted = held = false; put({ type: 'user', message: { role: 'user', content: text } }) },
    async steer(text) { extra.push(text); put({ type: 'user', message: { role: 'user', content: text } }) },
    stop() { halted = true; put({ type: 'control_request', request_id: 'stop' + Date.now(), request: { subtype: 'interrupt' } }) },
    decide(id, d: Decision) {
      const r = asks.get(id); if (!r) return
      asks.delete(id)
      const response = d.ok
        ? { behavior: 'allow', updatedInput: d.answers ? { ...r.input, answers: d.answers } : r.input, ...(d.always && r.permission_suggestions ? { updatedPermissions: r.permission_suggestions } : {}) }
        : { behavior: 'deny', message: d.note?.trim() ? `Kullanıcı onaylamadı ve şunu istedi: ${d.note.trim()}` : 'Kullanıcı izin vermedi.' }
      put({ type: 'control_response', response: { subtype: 'success', request_id: id, response } })
    },
    dispose() { dead = true; killTree(c) }
  }
}
