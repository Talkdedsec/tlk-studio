import { app, safeStorage } from 'electron'
import { existsSync, mkdirSync, readFileSync } from 'fs'
import { createHash } from 'crypto'
import { homedir } from 'os'
import { join } from 'path'
import type { Server } from '@shared/types'
import { id } from '@shared/canvas'
import { getSettings, setSettings } from './settings'
import { put } from './disk'
// Dış araç bağlantıları (MCP). Gizli değerler ayrı dosyada, işletim sisteminin şifrelemesiyle durur; arayüze yalnız adları gider.
const file = () => join(app.getPath('userData'), 'baglanti-gizli.bin')
const secrets = (): Record<string, Record<string, string>> => { try { return JSON.parse(safeStorage.decryptString(readFileSync(file()))) } catch { return {} } }
/** Değiştirmeden önce okur: dosya var ama çözülemiyorsa üstüne yazıp eski anahtarları silmez. */
const mine = (): ReturnType<typeof secrets> => { if (!existsSync(file())) return {}; try { return JSON.parse(safeStorage.decryptString(readFileSync(file()))) } catch { throw new Error('Kayıtlı anahtarlar okunamadı, var olanlara dokunulmadı. Windows oturumunu yeniden açıp dene.') } }
const keep = (s: object) => { if (!safeStorage.isEncryptionAvailable() || (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')) throw new Error('Bu bilgisayarda güvenli saklama yapılamıyor, gizli bilgi kaydedilmedi'); put(file(), safeStorage.encryptString(JSON.stringify(s))) }
export const save = (s: Omit<Server, 'id' | 'keys'> & { id?: string }, values: Record<string, string>) => {
  const name = s.name.trim().replace(/[ıİ]/g, 'i').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w-]/g, '-').slice(0, 40), all = getSettings().servers ?? []
  if (!name) throw new Error('Bağlantıya bir ad ver')
  if (name === 'atolye' || name === 'tlkstudio') throw new Error('Bu ad TLK Studio’nun kendi araçlarına ait')
  if (all.some((x) => x.name === name && x.id !== s.id)) throw new Error('Bu adda bir bağlantı var')
  if (s.url ? !/^https?:\/\//.test(s.url) : !s.command?.trim()) throw new Error('Komut ya da HTTP adresi gerekli')
  for (const k of Object.keys(values)) if (k !== '__ayni' && !/^[A-Za-z_][\w-]*$/.test(k)) throw new Error(`Geçersiz ad: ${k}`)
  const sid = s.id ?? id(), old = mine()
  if ('__ayni' in values) values = old[sid] ?? {}
  else if (Object.keys(values).length || old[sid]) keep({ ...old, [sid]: values })
  const n: Server = { id: sid, name, command: s.url ? undefined : s.command!.trim(), args: s.args ?? [], url: s.url, on: s.on, keys: Object.keys(values), scope: s.scope }
  setSettings({ servers: [...all.filter((x) => x.id !== sid), n] })
}
export const remove = (sid: string) => { const old = mine(); if (old[sid]) { delete old[sid]; keep(old) } setSettings({ servers: (getSettings().servers ?? []).filter((x) => x.id !== sid) }) }
export interface Who { path: string; helper?: boolean }
/** Sohbetin görebileceği bağlantılar. Yardımcı hepsini görür, diğerleri yalnız kapsamına girenleri. */
export const allowed = (x: Pick<Server, 'scope'>, w: Who) => !!w.helper || !x.scope || x.scope === 'all' || (Array.isArray(x.scope) && x.scope.some((d) => w.path.startsWith(d + '/')))
const live = (w: Who) => {
  const s = secrets(), l = (getSettings().servers ?? []).filter((x) => x.on && allowed(x, w)).map((x) => ({ ...x, values: s[x.id] ?? {} }))
  return ownOn(w) ? [...l, own(w.path)] : l
}
/** TLK Studio'nun kendi araçları: her sohbet kendi anahtarıyla bağlanır. Yardımcı hepsini, diğerleri ayarlarda açık olanları görür (control.ts). */
export const ownOn = (w: { helper?: boolean }) => !!w.helper || webOn() || getSettings().studio !== false
export const webOn = () => getSettings().webIn !== false || !!getSettings().webMine
let own: (path: string) => Omit<Server, 'keys'> & { values: Record<string, string> } = () => { throw new Error('Araçlar hazır değil') }
export const setOwn = (f: typeof own) => { own = f }
/** Uzaktaki sohbetin araçlara bağlanırken göstereceği anahtar. Öteki bağlantılar bu bilgisayarda çalışır ya da kullanıcının anahtarını taşır; sunucuya yalnız bu gider. */
export const ownKey = (path: string) => own(path).values
/** Özel yapay zekâların anahtarları da aynı şifreli dosyada durur. */
export const keyOf = (cid: string) => secrets()['yz:' + cid]?.key
export const setKey = (cid: string, key: string | null) => { const o = mine(); if (key) o['yz:' + cid] = { key }; else if (o['yz:' + cid]) delete o['yz:' + cid]; else return; keep(o) }

/** Claude: değerler dosyaya yazılmaz, süreç ortamından okunur. */
export const forClaude = (w: Who) => {
  const on = live(w); if (!on.length) return { args: [] as string[], env: {} }
  const env: Record<string, string> = {}, ref = (i: number, k: string, v: string) => { const n = `ATOLYE_${i}_${k.replace(/\W/g, '_')}`; env[n] = v; return '${' + n + '}' }
  const mcpServers = Object.fromEntries(on.map((s, i) => { const v = Object.fromEntries(Object.entries(s.values).map(([k, x]) => [k, ref(i, k, x)])); return [s.name, s.url ? { type: 'http', url: s.url, headers: v } : { command: s.command, args: s.args, env: v }] }))
  const d = join(app.getPath('userData'), 'baglanti'), f = join(d, `${createHash('sha1').update(w.path).digest('hex').slice(0, 12)}.json`)
  if (!existsSync(d)) mkdirSync(d, { recursive: true })
  put(f, JSON.stringify({ mcpServers })); return { args: ['--mcp-config', f], env }
}
export const forCodex = (w: Who) => { const on = live(w); return on.length ? { mcp_servers: Object.fromEntries(on.map((s) => [s.name, s.url ? { url: s.url, http_headers: s.values, ...(s.id === 'tlkstudio' ? { tool_timeout_sec: 3600 } : {}) } : { command: s.command, args: s.args, env: s.values }])) } : null }
export const forAcp = (w: Who, http: boolean) => live(w).filter((s) => !s.url || http).map((s) => { const v = Object.entries(s.values).map(([name, value]) => ({ name, value })); return s.url ? { type: 'http', name: s.name, url: s.url, headers: v } : { name: s.name, command: s.command, args: s.args, env: v } })

/** Claude Code'da kayıtlı bağlantılar. Arayüze yalnız adları gider; değerler ancak kullanıcı eklerse kopyalanır. */
const others = () => {
  const out: { name: string; from: string; def: any }[] = []
  try {
    const c = JSON.parse(readFileSync(join(homedir(), '.claude.json'), 'utf8')), add = (from: string, m?: object) => { for (const [name, def] of Object.entries(m ?? {})) out.push({ name, from, def }) }
    add('Claude Code', c.mcpServers); for (const [p, v] of Object.entries(c.projects ?? {})) add(p, (v as any).mcpServers)
  } catch { /* Claude Code kurulu değil */ }
  return out
}
export const found = () => { const have = new Set((getSettings().servers ?? []).map((x) => x.name)); return others().filter((x) => !have.has(x.name)).map(({ name, from }) => ({ name, from })) }
export const adopt = (name: string, from: string) => { const x = others().find((q) => q.name === name && q.from === from); if (!x) throw new Error('Bağlantı bulunamadı'); save({ name, command: x.def.command, args: x.def.args ?? [], url: x.def.url, on: true, scope: 'all' }, x.def.env ?? x.def.headers ?? {}) }
