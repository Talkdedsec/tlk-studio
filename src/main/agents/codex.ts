import { homedir } from 'os'
import { type Agent, type AgentOpts, type Emit, type ModelInfo, Rpc, clip, custom, killTree, lastWords, start } from './base'
import { isRemote, place } from '../place'
import { current } from '../accounts'
import { bridge } from '../bridge'
import { forCodex, keyOf as secretOf } from '../servers'
import type { Decision, Past, Step } from '@shared/types'

// Aynı hesaptaki (ya da aynı sunucudaki) Codex sohbetleri tek app-server sürecini paylaşır.
const servers = new Map<string, Promise<Rpc>>()
const threads = new Map<string, (m: any) => void>()
const all = new Map<(e: string) => void, string>()
const keyOf = (cwd: string, account = current('codex') ?? '') => { if (!isRemote(cwd)) return `hesap:${account}`; const p = place(cwd); return `ssh://${p.host}${p.port ? ':' + p.port : ''}/~` }
const lose = (key: string, why = 'Codex kapandı') => { servers.delete(key); for (const [f, k] of [...all]) if (k === key) f(why) }
/** Şu an iş yapan sohbetler (sunucu anahtarıyla). */
const busy = new Map<object, string>()
const connect = (key: string): Promise<Rpc> => { const had = servers.get(key); if (had) return had; const made = (async () => {
  const c = start('codex', ['app-server'], key.startsWith('ssh:') ? key : homedir(), {}, key.startsWith('hesap:') ? key.slice(6) : undefined, 'codex:')
  const far = key.startsWith('ssh:'); let err = ''; c.stderr.on('data', (d) => (err = (err + d).slice(-1500)))
  /** Uzakta hata yazısı kapanıştan hemen sonra gelebilir. */
  const why = async () => { if (far) await new Promise((r) => setTimeout(r, 150)); return far ? lastWords(key, err) : '' }
  const rpc = new Rpc(c, (m) => {
    const h = threads.get(m.params?.threadId)
    if (h) h(m)
    else if (m.id !== undefined) rpc.refuse(m.id)
  })
  let met = false
  const down = () => { if (servers.get(key) !== made) return; if (!far) return lose(key); servers.delete(key); if (met) void why().then((w) => lose(key, w || undefined)) }
  c.on('exit', down); c.on('error', down)
  try { await rpc.call('initialize', { clientInfo: { name: 'tlkstudio', title: 'TLK Studio', version: '0.1.0' }, capabilities: null }) } catch (e) { throw new Error((await why()) || (e as Error).message) }
  met = true
  rpc.notify('initialized'); return rpc
})().catch((e) => { servers.delete(key); throw e }); servers.set(key, made); return made }
/** Kabuk sarmalını atar: "…pwsh.exe" -Command "X" → X */
const bare = (c: string) => { const m = /^"?[^"]*?(?:pwsh|powershell|cmd|bash|sh)(?:\.exe)?"?\s+(?:-\w+\s+)*(?:-Command|-lc|-c|\/c)\s+(["']?)([\s\S]*)\1$/i.exec(c); return m ? m[2] : c }
export const closeCodex = () => { for (const s of servers.values()) void s.then((r) => killTree(r.child)).catch(() => {}) }
/** Codex'in yan programları açıldıkları klasörü tutar. Bu bilgisayarda hiçbir Codex sohbeti çalışmıyorsa kapatılır; sonraki iletide yeniden açılır. */
export const restCodex = async () => {
  for (const [key, s] of [...servers]) {
    if (key.startsWith('ssh:') || [...busy.values()].includes(key)) continue
    const r = await s.catch(() => null); if (!r || servers.get(key) !== s || [...busy.values()].includes(key)) continue
    const gone = new Promise<void>((ok) => { r.child.once('exit', () => ok()); setTimeout(ok, 4000) })
    lose(key); killTree(r.child); await gone
  }
}
export const codexModels = async (): Promise<ModelInfo[]> => {
  const r = await (await connect(keyOf(''))).call('model/list', {})
  return r.data.filter((m: any) => !m.hidden).map((m: any) => ({ id: m.model, name: m.displayName, efforts: m.supportedReasoningEfforts.map((e: any) => e.reasoningEffort) }))
}

const policy = (o: AgentOpts) => ({
  approvalPolicy: o.permission === 'full' ? 'never' : o.permission === 'ask' ? 'untrusted' : 'on-request',
  sandbox: o.permission === 'full' ? 'danger-full-access' : o.permission === 'edits' || o.permission === 'auto' ? 'workspace-write' : 'read-only'
})
const step = (i: any): (Partial<Step> & { id: string }) | null => {
  const st = (s: string): Step['status'] => (s === 'inProgress' ? 'run' : s === 'completed' ? 'ok' : 'fail')
  if (i.type === 'commandExecution') return { id: i.id, kind: 'run', title: bare(i.command), input: i.command, output: clip(i.aggregatedOutput), status: st(i.status) }
  if (i.type === 'fileChange') return { id: i.id, kind: 'edit', title: i.changes.map((c: any) => c.path).join(', '), input: clip(i.changes.map((c: any) => `${c.path}\n${c.diff}`).join('\n\n')), status: st(i.status), ...i.changes.reduce((a: any, c: any) => { for (const l of String(c.diff ?? '').split('\n')) if (l[0] === '+' && !l.startsWith('+++')) a.add++; else if (l[0] === '-' && !l.startsWith('---')) a.del++; return a }, { add: 0, del: 0 }) }
  if (i.type === 'mcpToolCall') return { id: i.id, kind: 'other', title: `${i.server}: ${i.tool}`, input: clip(i.arguments), output: clip(i.result ?? i.error), status: st(i.status) }
  if (i.type === 'webSearch') return { id: i.id, kind: 'web', title: i.query ?? 'Web araması', status: 'ok' }
  if (i.type === 'collabAgentToolCall') return { id: i.id, kind: 'agent', title: i.prompt?.slice(0, 120) ?? 'Alt görev', status: st(i.status) }
  return null
}

export const codex = (o: AgentOpts, emit: Emit): Agent => {
  let rpc: Rpc | null = null, thread = '', turn = '', stopping = false, base0 = -1, spent = 0
  const asks = new Map<string, any>(), streamed = new Set<string>()
  const me = {}
  const lost = (e: string) => { busy.delete(me); emit({ t: 'exit', error: e }) }
  const key = keyOf(o.cwd, o.provider === 'codex' ? o.account : '')
  all.set(lost, key)
  const on = (m: any) => {
    const p = m.params
    if (m.id !== undefined) {
      const id = String(m.id)
      if (m.method === 'item/commandExecution/requestApproval') { asks.set(id, m); emit({ t: 'ask', ask: { id, kind: 'tool', title: 'Komut çalıştırmak istiyor', detail: [p.command && bare(p.command), p.reason].filter(Boolean).join('\n\n') } }) }
      else if (m.method === 'item/fileChange/requestApproval') { asks.set(id, m); emit({ t: 'ask', ask: { id, kind: 'tool', title: 'Dosya değiştirmek istiyor', detail: p.reason ?? '' } }) }
      else if (m.method === 'item/tool/requestUserInput') { asks.set(id, m); emit({ t: 'ask', ask: { id, kind: 'question', title: 'Sana bir sorusu var', questions: p.questions.map((q: any) => ({ id: q.id, text: q.question, options: (q.options ?? []).map((x: any) => ({ label: x.label, desc: x.description })) })) } }) }
      else if (m.method === 'mcpServer/elicitation/request') {
        if (p.serverName === 'tlkstudio') return rpc!.reply(m.id, { action: 'accept', content: {}, _meta: null })
        const props = Object.entries(p.requestedSchema?.properties ?? {}) as [string, any][]
        asks.set(id, m)
        emit({ t: 'ask', ask: props.length ? { id, kind: 'question', title: `${p.serverName}: ${p.message}`, questions: props.map(([k, s]) => ({ id: k, text: s.title ?? s.description ?? k, options: (s.enum ?? (s.type === 'boolean' ? ['true', 'false'] : [])).map((x: string) => ({ label: x })) })) } : { id, kind: 'tool', title: `${p.serverName} aracını kullanmak istiyor`, detail: [p.message, p.url].filter(Boolean).join('\n') } })
      }
      else rpc!.refuse(m.id)
      return
    }
    switch (m.method) {
      case 'turn/started': turn = p.turn.id; if (stopping) stop(); break
      case 'item/agentMessage/delta': if (!streamed.has(p.itemId)) { streamed.add(p.itemId); emit({ t: 'delta', text: '\0' }) } emit({ t: 'delta', text: p.delta }); break
      case 'item/reasoning/summaryTextDelta': case 'item/reasoning/textDelta': if (p.delta) emit({ t: 'think', text: p.delta }); break
      case 'item/reasoning/summaryPartAdded': emit({ t: 'think', text: '\n\n' }); break
      case 'item/started': case 'item/completed': {
        const s = step(p.item); if (s) emit({ t: 'step', step: s })
        if (m.method === 'item/completed' && p.item.type === 'agentMessage' && !streamed.has(p.item.id)) emit({ t: 'text', text: p.item.text })
        break
      }
      case 'thread/tokenUsage/updated': if (base0 < 0) base0 = p.tokenUsage.total.outputTokens - p.tokenUsage.last.outputTokens; spent = p.tokenUsage.total.outputTokens - base0; emit({ t: 'context', used: p.tokenUsage.last.totalTokens, size: p.tokenUsage.modelContextWindow ?? undefined }); break
      case 'serverRequest/resolved': asks.delete(String(p.requestId)); emit({ t: 'unask', id: String(p.requestId) }); break
      case 'turn/completed': turn = ''; busy.delete(me); stopping = false; emit({ t: 'done', tokens: spent || undefined, error: p.turn.status === 'failed' ? p.turn.error?.message ?? 'Codex turu tamamlayamadı' : undefined }); break
    }
  }
  const stop = () => { if (turn) void rpc?.call('turn/interrupt', { threadId: thread, turnId: turn }).catch(() => {}); else stopping = true }
  return {
    async send(text) {
      base0 = -1; spent = 0; busy.set(me, key)
      try {
      rpc = await connect(key)
      if (!thread) {
        const mcp = isRemote(o.cwd) ? (o.far ? { mcp_servers: { tlkstudio: { url: o.far.url, http_headers: o.far.headers, tool_timeout_sec: 3600 } } } : null) : forCodex(o), own = custom(o.provider), k = own && secretOf(own.id)
        const conf = { ...mcp, ...(o.dirs?.length ? { sandbox_workspace_write: { writable_roots: o.dirs } } : {}), ...(own ? { model_provider: own.id, model_providers: { [own.id]: { name: own.name, base_url: own.chat ? await bridge(own.id) : own.url, wire_api: 'responses', ...(k && !own.chat ? { experimental_bearer_token: k } : {}) } } } : {}) }
        const base = { cwd: place(o.cwd).path, ...(Object.keys(conf).length ? { config: conf } : {}), model: o.model ?? own?.model ?? null, ...policy(o) }
        const r = o.session ? await rpc.call('thread/resume', { threadId: o.session, ...base }) : await rpc.call('thread/start', base)
        thread = r.thread.id; threads.set(thread, on); emit({ t: 'session', id: thread })
      }
      await rpc.call('turn/start', { threadId: thread, input: [{ type: 'text', text, text_elements: [] }], effort: o.effort ?? null })
      } catch (e) { busy.delete(me); throw e }
    },
    async steer(text) { if (!rpc || !turn) throw new Error('Codex henüz işe başlamadı, birazdan yeniden dene'); await rpc.call('turn/steer', { threadId: thread, expectedTurnId: turn, input: [{ type: 'text', text, text_elements: [] }] }) },
    stop,
    decide(id, d: Decision) {
      const m = asks.get(id); if (!m || !rpc) return
      asks.delete(id)
      if (m.method === 'item/tool/requestUserInput') rpc.reply(m.id, { answers: Object.fromEntries(m.params.questions.map((q: any) => [q.id, { answers: d.answers?.[q.id] ? [d.answers[q.id]] : [] }])) })
      else if (m.method === 'mcpServer/elicitation/request') { const s = m.params.requestedSchema?.properties ?? {}; rpc.reply(m.id, { action: d.ok ? 'accept' : 'decline', content: d.ok ? Object.fromEntries(Object.entries(d.answers ?? {}).map(([q, v]) => [q, s[q]?.type === 'boolean' ? v === 'true' : /number|integer/.test(s[q]?.type) ? +v : v])) : null, _meta: d.ok && d.always ? { persist: 'session' } : null }) }
      else rpc.reply(m.id, { decision: d.ok ? (d.always ? 'acceptForSession' : 'accept') : 'decline' })
    },
    dispose() { all.delete(lost); busy.delete(me); if (turn) stop(); if (thread) { threads.delete(thread); void rpc?.call('thread/unsubscribe', { threadId: thread }).catch(() => {}) } }
  }
}
/** Codex üyeliğinin kalan hakkı; okunamazsa boş döner. */
export const codexLimits = async () => {
  const r = await (await connect(keyOf(''))).call('account/rateLimits/read', {}), l = Object.values(r.rateLimitsByLimitId ?? { codex: r.rateLimits }) as any[]
  return l.flatMap((s) => [s?.primary, s?.secondary].filter(Boolean).map((w: any) => ({ name: s.limitName ?? 'Codex', used: w.usedPercent, resets: w.resetsAt ? w.resetsAt * 1000 : undefined, mins: w.windowDurationMins ?? undefined })))
}
/** Bu klasörde Codex ile yapılmış konuşmalar. */
export const codexPast = async (cwd: string): Promise<Past[]> => {
  const r = await (await connect(keyOf(cwd))).call('thread/list', { cwd: place(cwd).path, limit: 40, sortKey: 'updated_at' })
  return r.data.filter((t: any) => !t.ephemeral && !t.parentThreadId).map((t: any) => ({ provider: 'codex', id: t.id, title: (t.name || t.preview || 'Adsız konuşma').replace(/<(\w+)>[\s\S]*?<\/\1>/g, '').trim().split('\n')[0].slice(0, 120) || 'Adsız konuşma', ts: (t.recencyAt ?? t.updatedAt) * 1000 }))
}
export const codexRead = async (cwd: string, id: string): Promise<{ me: boolean; text: string }[]> => {
  const r = await (await connect(keyOf(cwd))).call('thread/read', { threadId: id, includeTurns: true })
  return r.thread.turns.flatMap((t: any) => t.items).flatMap((i: any) => (i.type === 'userMessage' ? [{ me: true, text: i.content.filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n') }] : i.type === 'agentMessage' ? [{ me: false, text: i.text }] : []))
}
