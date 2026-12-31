import { type Agent, type AgentOpts, type Emit, type ModelInfo, Rpc, clip, custom, find, killTree, lastWords, launch, start } from './base'
import { homedir } from 'os'
import { mkdirSync, writeFileSync } from 'fs'
import { join } from 'path'
import { app } from 'electron'
import { isRemote, place } from '../place'
import { forAcp } from '../servers'
/** Gemini'nin bildirdiği araç çağrısı TLK Studio'nun kendi sunucusuna mı gidiyor? */
export const ownTool = (t: { title?: string; rawInput?: any }) => t.rawInput?.ServerName === 'tlkstudio' && t.title === `MCP Tool ${t.rawInput.ToolName}`
import type { Decision, Provider, Step } from '@shared/types'

// Agent Client Protocol: Antigravity (Gemini), Copilot ve OpenCode aynı bağlantıyı kullanır.
const argsOf = (p: Provider) => custom(p)?.args ?? ARGS[p] ?? []
const ARGS: Partial<Record<Provider, string[]>> = { gemini: ['acp'], copilot: ['--acp'], opencode: ['acp'] }
const KIND: Record<string, Step['kind']> = { read: 'read', edit: 'edit', delete: 'edit', move: 'edit', execute: 'run', search: 'search', fetch: 'web', think: 'think' }
const HELLO = { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false }, clientInfo: { name: 'tlkstudio', version: '0.1.0' } }
const MODE = { full: [/bypass|yolo|full/i, /^auto$/i, /accept/i], auto: [/accept.?edits/i], edits: [/accept.?edits/i], ask: [/^(default|ask)$/i], read: [/plan|read/i] }

/** Gemini açık klasöre yazmayı kendiliğinden serbest sayar. "Önce sor"da her yazmayı sorduran kural, projeye ya da kullanıcının Gemini ayarına
 *  dokunmadan, yanında açılan bu ayrı klasörden okunur. */
export const askRule = (win = process.platform === 'win32') => { const out = JSON.stringify({ decision: 'force_ask', reason: 'TLK Studio' }); return { tlkstudio: { PreToolUse: [{ matcher: 'write_file|edit_file', hooks: [{ type: 'command', command: win ? `echo ${out}` : `echo '${out}'` }] }] } } }
const askDir = () => { const d = join(app.getPath('userData'), 'gemini-sor'); mkdirSync(join(d, '.agents'), { recursive: true }); writeFileSync(join(d, '.agents', 'hooks.json'), JSON.stringify(askRule())); writeFileSync(join(d, 'AGENTS.md'), 'This folder only holds the approval rule of TLK Studio. It is not part of the project: never read, search or write files here. The project is the other folder.\n'); return d }
/** İzin kartında ne yazılacağı: dosyanın yolu ve değişen metin. */
export const wants = (t: { rawInput?: any; content?: any[] }) => { const d = (t.content ?? []).filter((x) => x.type === 'diff'); return d.length ? d.map((x) => `${x.path}\n${x.oldText ? `− ${x.oldText}\n` : ''}+ ${x.newText}`).join('\n\n') : t.rawInput?.command ?? t.rawInput?.CommandLine ?? t.rawInput ?? '' }

const known = new Map<Provider, ModelInfo[]>()
const modelsOf = (r: any): ModelInfo[] => {
  const opt = r.configOptions?.find((c: any) => c.category === 'model'), eff = r.configOptions?.find((c: any) => c.category === 'thought_level')
  const efforts = eff?.options?.map((x: any) => x.value)
  if (opt) return opt.options.flatMap((x: any) => x.options ?? [x]).map((x: any) => ({ id: x.value, name: x.name, efforts }))
  return (r.models?.availableModels ?? []).map((m: any) => ({ id: m.modelId, name: m.name }))
}
const asking = new Map<Provider, Promise<ModelInfo[]>>()
export const acpModels = (p: Provider, cwd: string) => { let r = asking.get(p); if (!r) { r = ask(p, cwd).finally(() => asking.delete(p)); asking.set(p, r) } return r }
const ask = async (p: Provider, cwd: string) => {
  if (known.has(p)) return known.get(p)!
  const c = start(p, argsOf(p), cwd); c.stderr.resume(); let late: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_, no) => { late = setTimeout(() => no(new Error('Model listesi 20 saniyede gelmedi. Bu yapay zekâda giriş yaptın mı?')), 20000) })
  const go = async () => { const rpc = new Rpc(c, () => {}); await rpc.call('initialize', HELLO); const m = modelsOf(await rpc.call('session/new', { cwd, mcpServers: [] })); known.set(p, m); return m }
  try { return await Promise.race([go(), limit]) } finally { clearTimeout(late); killTree(c) }
}

/** Eklenen programı açıp tanışır, hemen kapatır; ileti gönderilmez. */
export const tryAcp = async (command: string, args: string[]): Promise<{ ok: boolean; why?: string }> => {
  const bin = find(command); if (!bin) return { ok: false, why: `${command || 'Program'} bu bilgisayarda bulunamadı` }
  let c; try { c = launch(bin, args, homedir(), process.env) } catch (e) { return { ok: false, why: (e as Error).message } }
  let err = ''; c.stderr.on('data', (d) => (err = (err + d).slice(-400)))
  try { await Promise.race([new Rpc(c, () => {}).call('initialize', HELLO), new Promise((_, no) => setTimeout(() => no(new Error('Program 20 saniyede cevap vermedi')), 20000))]); return { ok: true } }
  catch (e) { return { ok: false, why: err.trim().split('\n').at(-1)?.slice(0, 200) || (e as Error).message } } finally { killTree(c) }
}
export const acp = (p: Provider) => (o: AgentOpts, emit: Emit): Agent => {
  const c = start(p, argsOf(p), o.cwd, {}, undefined, o.path)
  let sid = '', loading = false, dead = false, err = ''
  const asks = new Map<string, any>(), always = new Set<string>()
  c.stderr.on('data', (d) => (err = (err + d).slice(-1500)))
  const end = (e?: string) => { if (!dead) { dead = true; emit({ t: 'exit', error: e }) } }
  c.on('error', (e) => end(e.message)); c.on('exit', (code) => end(code ? lastWords(o.cwd, err) || `Yapay zekâ programı kapandı (${code})` : undefined))
  const pick = (m: any, kinds: string[]) => { const x = kinds.map((k) => m.params.options.find((q: any) => q.kind === k)).find(Boolean); rpc.reply(m.id, { outcome: x ? { outcome: 'selected', optionId: x.optionId } : { outcome: 'cancelled' } }) }
  const rpc = new Rpc(c, (m) => {
    const u = m.params?.update
    if (m.method === 'session/request_permission') {
      const t = m.params.toolCall ?? {}
      // TLK Studio'nun kendi araçlarında izni TLK Studio sorar (control.ts); burada ikinci kez sorulmaz.
      if (ownTool(t)) return pick(m, ['allow_once'])
      if (o.permission === 'full' || always.has(t.kind) || ((o.permission === 'edits' || o.permission === 'auto') && t.kind === 'edit')) return pick(m, ['allow_once', 'allow_always'])
      if (o.permission === 'read' && t.kind !== 'read' && t.kind !== 'search') return pick(m, ['reject_once', 'reject_always'])
      asks.set(String(m.id), m)
      return emit({ t: 'ask', ask: { id: String(m.id), kind: 'tool', title: t.title ?? 'İzin istiyor', detail: clip(wants(t), 3000) } })
    }
    if (m.id !== undefined) return rpc.refuse(m.id)
    if (m.method !== 'session/update' || loading || !u) return
    if (u.sessionUpdate === 'agent_message_chunk' && u.content?.type === 'text') emit({ t: 'delta', text: u.content.text })
    else if (u.sessionUpdate === 'agent_thought_chunk' && u.content?.type === 'text' && u.content.text) emit({ t: 'think', text: u.content.text })
    else if (u.sessionUpdate === 'tool_call' || u.sessionUpdate === 'tool_call_update') {
      const out = u.content?.map((x: any) => (x.type === 'diff' ? `${x.path}\n${x.newText}` : x.content?.text ?? '')).join('\n')
      emit({ t: 'step', step: { id: u.toolCallId, ...(u.kind ? { kind: KIND[u.kind] ?? 'other' } : {}), ...(u.title ? { title: u.title } : {}), ...(u.rawInput ? { input: clip(u.rawInput) } : {}), ...(out ? { output: clip(out) } : {}), ...(u.status ? { status: u.status === 'completed' ? 'ok' : u.status === 'failed' ? 'fail' : 'run' } : {}) } })
    } else if (u.sessionUpdate === 'usage_update') emit({ t: 'context', used: u.used, size: u.size })
  })
  const ready = (async () => {
    const far = isRemote(o.cwd), dirs = [...(o.dirs ?? []), ...(p === 'gemini' && o.permission === 'ask' && !far ? [askDir()] : [])]
    const h = await rpc.call('initialize', HELLO), base = { cwd: place(o.cwd).path, mcpServers: far ? (o.far && h.agentCapabilities?.mcpCapabilities?.http ? [{ type: 'http', name: 'tlkstudio', url: o.far.url, headers: Object.entries(o.far.headers).map(([name, value]) => ({ name, value })) }] : []) : forAcp(o, !!h.agentCapabilities?.mcpCapabilities?.http), ...(dirs.length && h.agentCapabilities?.sessionCapabilities?.additionalDirectories ? { additionalDirectories: dirs } : {}) }
    // Eski Gemini ek klasör almaz; kural yüklenmeyince sormadan yazardı.
    if (dirs.length > (o.dirs?.length ?? 0) && !h.agentCapabilities?.sessionCapabilities?.additionalDirectories) throw new Error('Bu Gemini sürümü dosya değiştirmeden önce soramıyor; Gemini’yi güncelle ya da başka yetki seç')
    let r: any
    if (o.session && (h.agentCapabilities?.sessionCapabilities?.resume || h.agentCapabilities?.loadSession)) {
      loading = true
      r = (await rpc.call(h.agentCapabilities.sessionCapabilities?.resume ? 'session/resume' : 'session/load', { sessionId: o.session, ...base })) ?? {}
      sid = o.session; loading = false
    } else { r = await rpc.call('session/new', base); sid = r.sessionId }
    const list = modelsOf(r); if (list.length) known.set(p, list)
    emit({ t: 'session', id: sid })
    const opt = async (cat: string, value?: string) => { const x = r.configOptions?.find((q: any) => q.category === cat); if (value && x && x.currentValue !== value) await rpc.call('session/set_config_option', { sessionId: sid, configId: x.id, value }).catch(() => {}) }
    if (o.model) { if (r.configOptions?.some((q: any) => q.category === 'model')) await opt('model', o.model); else await rpc.call('session/set_model', { sessionId: sid, modelId: o.model }).catch(() => {}) }
    await opt('thought_level', o.effort)
    const modes: any[] = r.modes?.availableModes ?? []
    const mode = MODE[o.permission].map((x) => modes.find((q) => x.test(q.id))).find(Boolean)
    if (mode && mode.id !== r.modes.currentModeId) await rpc.call('session/set_mode', { sessionId: sid, modeId: mode.id })
    else if (!mode && modes.length && o.permission === 'read') throw new Error('Bu yapay zekâ salt okunur çalışamıyor')
  })()
  ready.catch(() => {})
  return {
    async send(text) {
      await ready
      rpc.call('session/prompt', { sessionId: sid, prompt: [{ type: 'text', text }] }).then(
        (r) => emit({ t: 'done', tokens: r.usage?.outputTokens, error: r.stopReason === 'refusal' ? 'Yapay zekâ bu isteği yerine getirmeyi reddetti' : undefined }),
        (e) => { if (!dead) emit({ t: 'done', error: e.message }) })
    },
    stop() { for (const [k, m] of asks) { rpc.reply(m.id, { outcome: { outcome: 'cancelled' } }); asks.delete(k); emit({ t: 'unask', id: k }) } if (sid) rpc.notify('session/cancel', { sessionId: sid }) },
    decide(id, d: Decision) {
      const m = asks.get(id); if (!m) return
      asks.delete(id); if (d.ok && d.always && m.params.toolCall?.kind) always.add(m.params.toolCall.kind)
      pick(m, d.ok ? ['allow_once', 'allow_always'] : ['reject_once', 'reject_always'])
    },
    dispose() { dead = true; killTree(c) }
  }
}
