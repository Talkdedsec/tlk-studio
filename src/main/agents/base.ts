import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import { existsSync, readFileSync } from 'fs'
import { explain, isRemote, place, spawnRemote } from '../place'
import { envOf } from '../accounts'
import { endTree } from '../procs'
import { delimiter, dirname, join } from 'path'
import { getSettings } from '../settings'
import type { Ask, Builtin, Decision, ModelInfo, Permission, Provider, Step } from '@shared/types'

export type AgentEvent =
  | { t: 'session'; id: string }
  | { t: 'delta'; text: string }
  | { t: 'text'; text: string }
  | { t: 'think'; text: string }
  | { t: 'step'; step: Partial<Step> & { id: string } }
  | { t: 'ask'; ask: Ask }
  | { t: 'unask'; id: string }
  | { t: 'context'; used: number; size?: number }
  | { t: 'limit'; resets?: number }
  | { t: 'done'; error?: string; tokens?: number }
  | { t: 'exit'; error?: string; /** Ajanın okuyamadan kapandığı, araya girilen sözler; sıraya geri konur. */ left?: string[] }
export interface AgentOpts { /** Uzak sohbetin program araçlarına giden yolu. */ far?: { url: string; headers: Record<string, string>; file: string }; cwd: string; dirs?: string[]; model?: string; effort?: string; permission: Permission; session?: string; path: string; helper?: boolean; provider: Provider; account?: string }
export interface Agent { send(text: string): Promise<void>; /** Süren tura söz ekler; desteklemeyen ajanda yoktur. */ steer?(text: string): Promise<void>; stop(): void; decide(id: string, d: Decision): void; dispose(): void }
export type Emit = (e: AgentEvent) => void
export type { ModelInfo }

export const custom = (p: Provider) => getSettings().customs?.find((x) => x.id === p)
const BIN: Record<Builtin, string> = { claude: 'claude', codex: 'codex', gemini: 'agy', copilot: 'copilot', opencode: 'opencode' }
/** Çalıştırılacak programın adı; hazır adres (api) kullanan yapay zekâlar Codex üzerinden çalışır. */
export const binOf = (p: Provider) => { const c = custom(p); return c ? (c.kind === 'api' ? BIN.codex : c.command!) : BIN[p as Builtin] }
export const which = (p: Provider) => find(binOf(p))
export const find = (b?: string): string | undefined => {
  if (!b) return
  if (/[\\/]/.test(b)) return existsSync(b) ? b : undefined
  const exts = process.platform === 'win32' ? ['.exe', '.cmd'] : ['']
  for (const e of exts) for (const d of (process.env.PATH ?? '').split(delimiter)) { const f = join(d.replace(/^"|"$/g, ''), /\.\w+$/.test(b) ? b : b + e); if (d && existsSync(f)) return f }
}
/** Kapanan ajanın son sözü; uzaktaysa anlaşılır cümleyle. */
export const lastWords = (cwd: string, err: string) => (isRemote(cwd) ? explain(place(cwd), err) : err.trim())
/** Çalışan ajan süreçleri; bellek listesi buradan gelir. */
export const alive = new Map<number, string>()
const track = (c: ChildProcessWithoutNullStreams, who: string) => { const n = c.pid; if (n) { alive.set(n, who); c.on('exit', () => alive.delete(n)) } return c }
export const start = (p: Provider, args: string[], cwd: string, extra: Record<string, string> = {}, account?: string, who = ''): ChildProcessWithoutNullStreams => {
  if (isRemote(cwd)) return spawnRemote(place(cwd), [binOf(p), ...args])
  const env = { ...process.env, ...envOf(p, account), ...extra }, bin = which(p)
  if (!bin) throw new Error(`${custom(p)?.name ?? { claude: 'Claude', codex: 'Codex', gemini: 'Gemini', copilot: 'Copilot', opencode: 'OpenCode' }[p as Builtin] ?? 'Bu yapay zekâ'} bu bilgisayarda bulunamadı`)
  if (!existsSync(cwd)) throw new Error(`Çalışma klasörü bulunamadı: ${cwd}`)
  return track(launch(bin, args, cwd, env), who)
}
/** npm'in açtığı .cmd kabuğunun asıl programı: kabuk araya girmeden, her seçenekle açılabilir. */
export const behind = (bin: string): { exe: string; first: string[] } | null => {
  try {
    const m = [...readFileSync(bin, 'utf8').matchAll(/"%(?:~dp0|dp0%)\\?([^"%]+\.(?:js|cjs|mjs|exe))"/gi)].map((x) => join(dirname(bin), x[1])).filter((x) => !/[\\/]node\.exe$/i.test(x) && existsSync(x)).at(-1)
    if (!m) return null; if (/\.exe$/i.test(m)) return { exe: m, first: [] }
    const near = join(dirname(bin), 'node.exe'), node = existsSync(near) ? near : find('node.exe'); return node ? { exe: node, first: [m] } : null
  } catch { return null }
}
/** Kabuğa giden seçenek: boşluk ve Türkçe harf tırnak içinde geçer, kabuğun yorumlayacağı işaretler geçmez. */
export const quoted = (a: string) => { if (/^[\w./:=\\-]+$/.test(a)) return a; if (!a || /["%!&|<>^\r\n\0]/.test(a)) throw new Error('Geçersiz seçenek'); return `"${a.replace(/\\+$/, '$&$&')}"` }
export const launch = (bin: string, args: string[], cwd: string, env: NodeJS.ProcessEnv): ChildProcessWithoutNullStreams => {
  if (!/\.(cmd|bat)$/i.test(bin)) return spawn(bin, args, { cwd, env, windowsHide: true })
  // .cmd dosyası kabukla açılır; kabuğun yorumlayacağı işaret taşıyan değer kabul edilmez
  const real = behind(bin); if (real) return spawn(real.exe, [...real.first, ...args], { cwd, env, windowsHide: true })
  return spawn(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', `""${bin}" ${args.map(quoted).join(' ')}"`], { cwd, env, windowsHide: true, windowsVerbatimArguments: true })
}
export const killTree = (c: ChildProcessWithoutNullStreams) => {
  if (c.exitCode !== null || !c.pid) return
  endTree(c.pid, () => c.kill())
}
export const lines = (c: ChildProcessWithoutNullStreams, on: (m: any) => void) => {
  let b = ''
  c.stdout.setEncoding('utf8')
  c.stdout.on('data', (d: string) => {
    b += d
    for (let i; (i = b.indexOf('\n')) >= 0; ) {
      const l = b.slice(0, i).trim(); b = b.slice(i + 1)
      if (!l.startsWith('{')) continue
      let m; try { m = JSON.parse(l) } catch { continue }
      try { on(m) } catch (e) { console.error('ajan iletisi', e) }
    }
  })
  c.stdin.on('error', () => {})
}
/** İki metin arasında eklenen ve çıkan satır sayısı (baştaki ve sondaki ortak satırlar sayılmaz). */
export const lineDiff = (a: string, b: string) => { const x = a ? a.split('\n') : [], y = b ? b.split('\n') : []; let i = 0, j = 0; while (i < x.length && i < y.length && x[i] === y[i]) i++; while (j < x.length - i && j < y.length - i && x[x.length - 1 - j] === y[y.length - 1 - j]) j++; return { add: y.length - i - j, del: x.length - i - j } }
export const clip = (v: unknown, n = 6000) => { const s = typeof v === 'string' ? v : v == null ? '' : JSON.stringify(v, null, 2); return s.length > n ? s.slice(0, n) + '\n…' : s }

/** İki yönlü JSON-RPC (Codex app-server ve ACP ortak kullanır). */
export class Rpc {
  private n = 0
  private wait = new Map<number, { ok: (v: any) => void; no: (e: Error) => void }>()
  constructor(readonly child: ChildProcessWithoutNullStreams, on: (m: { id?: number | string; method: string; params: any }) => void) {
    lines(child, (m) => {
      if (m.method) return on(m)
      const w = this.wait.get(m.id); if (!w) return
      this.wait.delete(m.id)
      m.error ? w.no(new Error(m.error.message ?? 'Bilinmeyen hata')) : w.ok(m.result)
    })
    const end = () => { for (const w of this.wait.values()) w.no(new Error('Yapay zekâ programı kapandı')); this.wait.clear() }
    child.on('exit', end); child.on('error', end)
  }
  private put(o: object) { if (this.child.stdin.writable) this.child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n') }
  call<T = any>(method: string, params: object): Promise<T> { const id = ++this.n; return new Promise((ok, no) => { this.wait.set(id, { ok, no }); this.put({ id, method, params }) }) }
  notify(method: string, params: object = {}) { this.put({ method, params }) }
  reply(id: number | string, result: object) { this.put({ id, result }) }
  refuse(id: number | string) { this.put({ id, error: { code: -32601, message: 'Desteklenmiyor' } }) }
}
