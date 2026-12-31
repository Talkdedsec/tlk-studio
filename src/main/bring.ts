import { createHash } from 'crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'fs'
import { homedir } from 'os'
import { basename, isAbsolute, join } from 'path'
import { APIS } from '@shared/apis'
import type { Bring } from '@shared/types'
import { find, which } from './agents/base'
import { getSettings, setSettings } from './settings'
import { save } from './servers'
import { links } from './vault'
import * as skills from './skills'
import { toml } from './toml'
// Bilgisayardaki diğer programların ayarlarından getirme. Dosyalar yalnız okunur. Arayüze adlar gider; anahtarların kendisi ancak kullanıcı seçince, şifreli kayda kopyalanır.
interface Def { name: string; from: string; command?: string; args: string[]; url?: string; values: Record<string, string>; need: string[]; off: boolean; old: boolean }
interface Api { name: string; from: string; url: string; key?: string; model?: string; local?: boolean }
const home = (...p: string[]) => join(homedir(), ...p)
const conf = () => (process.platform === 'win32' ? process.env.APPDATA ?? home('AppData', 'Roaming') : process.platform === 'darwin' ? home('Library', 'Application Support') : process.env.XDG_CONFIG_HOME ?? home('.config'))
const text = (f: string) => { try { return statSync(f).size < 60e6 ? readFileSync(f, 'utf8').replace(/^\uFEFF/, '') : '' } catch { return '' } }
/** Açıklama satırı ve sondaki virgül bulunan ayar dosyaları da okunur; yazıların içine dokunulmaz. */
export const loose = (t: string): any => {
  try { return JSON.parse(t) } catch { /* düz JSON değil */ }
  const bare = t.replace(/"(?:\\.|[^"\\])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m) => (m[0] === '"' ? m : ' ')).replace(/"(?:\\.|[^"\\])*"|,(?=\s*[}\]])/g, (m) => (m[0] === '"' ? m : ''))
  try { return JSON.parse(bare) } catch { return null }
}
const obj = (x: any): Record<string, any> => (x && typeof x === 'object' && !Array.isArray(x) ? x : {})
/** ${AD}, ${env:AD} ve {env:AD} ortamdan doldurulur. Bulunamayan, elle sorulan ya da dosyadan okunan değer eksik sayılır ve olduğu gibi kalır. */
const fill = (v: unknown, need: () => void, use = (x: string) => x) => String(v ?? '').replace(/\$\{input:[^}]*\}|\{file:[^}]*\}|\$\{(?:env:)?(\w+)(?::-([^}]*))?\}|\{env:(\w+)\}/g, (m, a, d, b) => { const x = (a ?? b) && process.env[a ?? b]; if (x) return use(x); if (d !== undefined) return d; need(); return m })
/** Komutun ya da adresin içine yazılmış anahtarlar yerinden alınır; yerine {{GIZLI_n}} kalır, değeri şifreli kayda gider. */
export const tuck = (a: string, prev: string, put: (v: string) => string) => {
  if (/^\{\{GIZLI_\d+\}\}$/.test(a)) return a
  if (/^-/.test(prev) && !prev.includes('=') && /(key|token|secret|passw|auth|credential|bearer)/i.test(prev)) return put(a)
  return a.replace(/((?:key|token|secret|passw(?:or)?d|auth|credential)[\w-]*=)(?!\{\{)([^&\s]+)/gi, (_, k, v) => k + put(v)).replace(/(\/\/)([^/@\s{]+)(?=@)/, (_, k, v) => k + put(v)).replace(/(bearer\s+)(?!\{\{)(\S+)/i, (_, k, v) => k + put(v)).replace(/\b(?:sk|ghp|gho|github_pat|xox[a-z]|glpat|hf|ntn|AIza)[-_]?[\w-]{12,}/g, (v) => put(v))
}
/** Programların biçimleri farklı: hepsi tek biçime çevrilir. */
export const defOf = (name: string, from: string, raw: any): Def | null => {
  const x = obj(raw), need = new Set<string>(), url = x.url ?? x.httpUrl ?? x.serverUrl, list: unknown[] = Array.isArray(x.command) ? x.command : [x.command, ...(Array.isArray(x.args) ? x.args : [])]
  const values: Record<string, string> = {}, take = (o: any) => { for (const [k, v] of Object.entries(obj(o))) { const t = fill(v, () => need.add(k)); if (!need.has(k)) values[k] = t } }
  take(url ? { ...obj(x.http_headers), ...obj(x.headers) } : { ...obj(x.env), ...obj(x.environment) })
  let sn = 0; const put = (v: string) => { const k = `GIZLI_${++sn}`; values[k] = v; return `{{${k}}}` }
  if (url) { const env = (k: string, n: unknown, pre = '') => { const v = process.env[String(n)]; if (v) values[k] = pre + v; else need.add(k) }; if (x.bearer_token_env_var) env('Authorization', x.bearer_token_env_var, 'Bearer '); for (const [k, n] of Object.entries(obj(x.env_http_headers))) env(k, n) }
  const bad = () => need.add(url ? 'adres' : 'komut'), [command, ...args] = list.filter((a) => a !== undefined && a !== null).map((a, i, l) => (i ? tuck(fill(a, bad, put), String(l[i - 1]), put) : fill(a, bad)))
  if (url ? !/^https?:\/\//.test(String(url)) : !command) return null
  return { name, from, ...(url ? { url: tuck(fill(url, bad, put), '', put), args: [] } : { command, args }), values, need: [...need], off: x.disabled === true || x.enabled === false, old: x.type === 'sse' || x.transport === 'sse' }
}
const defs = (from: string, m: any) => Object.entries(obj(m)).flatMap(([n, d]) => defOf(n, from, d) ?? [])
const codexAt = () => join(process.env.CODEX_HOME || home('.codex'), 'config.toml'), openAt = () => ['opencode.json', 'opencode.jsonc'].map((f) => home('.config', 'opencode', f))
const servers = (): Def[] => {
  const j = (f: string) => obj(loose(text(f))), cc = j(home('.claude.json')), l = [
    ...defs('Claude Code', cc.mcpServers), ...Object.entries(obj(cc.projects)).flatMap(([d, p]) => defs(`Claude Code, ${basename(d)}`, obj(p).mcpServers)),
    ...defs('Claude Desktop', j(join(conf(), 'Claude', 'claude_desktop_config.json')).mcpServers), ...defs('Codex', toml(text(codexAt())).mcp_servers), ...defs('Gemini', JSON.parse(JSON.stringify(obj(j(home('.gemini', 'settings.json')).mcpServers)).replace(/\$([A-Za-z_]\w*)/g, '${$1}'))),
    ...defs('Cursor', j(home('.cursor', 'mcp.json')).mcpServers), ...defs('VS Code', j(join(conf(), 'Code', 'User', 'mcp.json')).servers), ...defs('Windsurf', j(home('.codeium', 'windsurf', 'mcp_config.json')).mcpServers),
    ...defs('Copilot', j(home('.copilot', 'mcp-config.json')).mcpServers), ...defs('LM Studio', j(home('.lmstudio', 'mcp.json')).mcpServers), ...openAt().flatMap((f) => defs('OpenCode', j(f).mcp))
  ], key = (d: Def) => JSON.stringify([d.name, d.url ?? d.command, d.args]), had = (d: Def, q: Def) => key(d) === key(q) && (!Object.keys(d.values).length || JSON.stringify(d.values) === JSON.stringify(q.values))
  // Aynı bağlantı birkaç programda varsa bir kez görünür; anahtarı farklıysa ayrı kalır.
  return l.filter((d, i) => !l.slice(0, i).some((q) => had(d, q)))
}
const word = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, 40) : undefined)
const at = (u: string) => u.trim().replace(/\/+$/, '').replace('127.0.0.1', 'localhost')
const awake = async (url: string) => { try { return (await fetch(url + '/models', { signal: AbortSignal.timeout(900) })).ok } catch { return false } }
const apis = async (): Promise<Api[]> => {
  const l: Api[] = [], cx = obj(toml(text(codexAt())).model_providers)
  await Promise.all(APIS.filter((a) => a.local).map(async (a) => { if (await awake(a.url)) l.push({ name: a.name, from: 'yerel', url: a.url, local: true }) }))
  for (const a of APIS) for (const e of a.env ?? []) if (process.env[e]) { l.push({ name: a.name, from: e, url: a.url, key: process.env[e] }); break }
  for (const [n, p] of Object.entries(cx)) if (/^https?:/.test(p?.base_url ?? '')) l.push({ name: word(p.name) ?? n, from: 'Codex', url: p.base_url, key: p.experimental_bearer_token || (p.env_key && process.env[p.env_key]) || undefined })
  for (const f of openAt()) for (const [n, p] of Object.entries(obj(obj(loose(text(f))).provider))) {
    const o = obj(p?.options), known = APIS.find((a) => a.name.toLowerCase() === n.toLowerCase()), url = o.baseURL ?? known?.url; if (!/^https?:/.test(url ?? '')) continue
    let miss = false; const key = fill(o.apiKey, () => (miss = true)); l.push({ name: word(p.name) ?? known?.name ?? n, from: 'OpenCode', url, key: (!miss && key) || undefined, model: Object.keys(obj(p.models))[0] })
  }
  const seen = new Set<string>(); return l.filter((x) => !seen.has(at(x.url)) && seen.add(at(x.url)))
}
/** Yerinden alınmış anahtar arayüzde nokta olarak görünür. */
const veil = (a: string[]) => a.join(' ').replace(/\{\{GIZLI_\d+\}\}/g, '•••')
const bare = (u: string) => { let n = 0; return veil([tuck(u, '', () => `{{GIZLI_${++n}}}`)]) }
const slim = (n: string) => n.trim().replace(/[ıİ]/g, 'i').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w-]/g, '-').slice(0, 40)
/** Kimlik içeriğe bağlıdır: onaydan sonra dosya değişirse seçim artık bir şey getirmez. */
const idOf = (x: object) => createHash('sha1').update(JSON.stringify(x)).digest('hex').slice(0, 10)
let last = { servers: new Map<string, Def>(), apis: new Map<string, Api>() }
const ready = (d: Def) => !d.command || (isAbsolute(d.command) ? existsSync(d.command) : !!find(d.command))
export const scan = async (): Promise<Bring> => {
  const [a, s] = [await apis(), servers()], g = getSettings(); last = { servers: new Map(s.map((d) => [idOf(d), d])), apis: new Map(a.map((d) => [idOf(d), d])) }
  const names = new Set((g.servers ?? []).map((x) => x.name)), urls = new Set((g.customs ?? []).filter((c) => c.url).map((c) => at(c.url!))), on = g.skills ?? []
  return {
    skills: skills.sources().filter((x) => x.count).map((x) => ({ ...x, have: on.includes(x.id) })),
    servers: s.map((d) => ({ id: idOf(d), ...(ready(d) ? {} : { lack: basename(d.command!) }), name: d.name, from: d.from, line: veil([d.url ?? d.command!, ...d.args]), keys: Object.keys(d.values).filter((k) => !/^GIZLI_\d+$/.test(k)), need: d.need, off: d.off, old: d.old, have: names.has(slim(d.name)) })),
    apis: a.map((d) => ({ id: idOf(d), name: d.name, from: d.from, url: bare(d.url), key: !!d.key, local: !!d.local, have: urls.has(at(d.url)) }))
  }
}
let addApi: (a: Api) => Promise<unknown> = async () => { throw new Error('Hazır değil') }, after = () => {}
export const setUp = (api: typeof addApi, done: () => void) => { addApi = api; after = done }
export interface Pick { servers: string[]; apis: string[]; skills?: string[] }
interface Plan { servers: Def[]; apis: Api[]; skills: { id: string; name: string; count: number }[]; lost: string[] }
/** Seçim o andaki içeriğe bağlanır; onay beklenirken yapılan yeni tarama ya da değişen dosya eklenecekleri değiştirmez. */
const planOf = (p: Pick): Plan => {
  const src = skills.sources().filter((x) => x.count), got = <T>(l: string[], f: (i: string) => T | undefined) => [...new Set(l)].map((i) => [i, f(i)] as const), a = got(p.servers, (i) => last.servers.get(i)), b = got(p.apis, (i) => last.apis.get(i)), c = got(p.skills ?? [], (i) => src.find((x) => x.id === i)), some = <T>(l: (readonly [string, T | undefined])[]) => l.flatMap(([, x]) => (x === undefined ? [] : [x]))
  return { servers: some(a), apis: some(b), skills: some(c), lost: [...a, ...b, ...c].filter(([, x]) => x === undefined).map(([i]) => i) }
}
/** Seçilenleri ekler. Biri olmazsa kalanlar yine gelir; olmayanın nedeni döner. */
export const take = async (p: Pick | Plan) => {
  const x = 'lost' in p ? p : planOf(p), bad = x.lost.map((name) => ({ name, why: 'Bulunamadı; yeniden bak' })); let n = 0
  const go = async (name: string, f: () => unknown) => { try { await f(); n++ } catch (e) { bad.push({ name, why: (e as Error).message }) } }
  for (const d of x.servers) await go(d.name, () => add(d))
  for (const d of x.apis) await go(d.name, () => addApi(d))
  for (const d of x.skills) await go(d.name, () => setSettings({ skills: [...new Set([...(getSettings().skills ?? []), d.id])] }))
  after(); return { n, bad }
}
const add = (d: Def) => save({ name: d.name, command: d.command, args: d.args, url: d.url, on: !d.need.length && !d.off, scope: 'all', need: d.need }, d.values)
/** Bir aracın sayfasından kopyalanan ayar yazısı: { "mcpServers": { … } }, { "ad": { … } } ya da Codex biçimi. */
export const paste = (t: string) => {
  const clean = t.trim().replace(/^```\w*\s*|\s*```$/g, ''), j = loose(clean) ?? loose(`{${clean}}`) ?? toml(clean), o = obj(j), m = o.mcpServers ?? o.mcp_servers ?? obj(o.mcp).servers ?? o.servers ?? o.mcp ?? o
  const l = defs('', m); if (!l.length) throw new Error('Bu yazıda bağlantı bulunamadı. Aracın sayfasındaki ayarı süslü parantezleriyle kopyala.')
  const bad: { name: string; why: string }[] = []; let n = 0; for (const d of l) try { add(d); n++ } catch (e) { bad.push({ name: d.name, why: (e as Error).message }) }
  return { n, bad, need: l.flatMap((d) => d.need.map((k) => `${d.name}: ${k}`)) }
}

/** Seçimin kullanıcıya gösterilecek dökümü ve onaylanırsa eklenecek olan. */
export const about = async (pick: Pick) => {
  await scan(); const plan = planOf(pick), l = [...plan.skills.map((x) => `Beceri: ${x.name} (${x.count})`), ...plan.servers.map((x) => `Bağlantı: ${x.name} · ${veil([x.url ?? x.command!, ...x.args])}`), ...plan.apis.map((x) => `API: ${x.name} · ${bare(x.url)}${x.key ? ' · anahtarıyla' : ''}`)]
  if (!l.length) throw new Error('Getirilecek bir şey seçilmedi. Önce tasima_bak ile kimlikleri al.')
  return { plan, text: `Bunlar TLK Studio’ya eklenecek. Bağlantılar bilgisayarında program çalıştırabilir:\n${l.join('\n')}` }
}
const GUIDE = `Kullanıcı TLK Studio'ya geçiyor. Şöyle ilerle:
1. En çok üç cümleyle durumu söyle.
2. Üç kısa liste yaz: hazır olanlar; getirilebilecekler; eksikler ve her eksiğin çözümü.
3. Önerdiklerini tasima_getir ile iste. Kullanıcı onay penceresinde listeyi görüp karar verir.
4. İşine yararsa projelerini de öner: klasor_ac ile klasör aç, proje_bagla ile bağla. Hangi projeleri istediğini önce sor.
Bilgiler: Her yapay zekâ kendi becerilerini, bağlantılarını ve talimat dosyasını kendi sohbetlerinde zaten kullanır; getirmek onları öteki yapay zekâlara da açar. Eski Claude Code ve Codex konuşmaları, klasöre bağlı sohbette Eski konuşmalar listesinden sürdürülür.
Anahtar isteme, sohbete yazdırma; eksik anahtarı kullanıcı Ayarlar > Bağlantılar içinde yazar. Ayar dosyalarını kendin açma, içlerinde anahtar olabilir.`
/** Yapay zekânın geçiş analizi için bakacağı döküm. Anahtarların kendisi hiç bulunmaz. */
export const report = async () => {
  const r = await scan(), g = getSettings(), size = (...p: string[]) => { const t = text(home(...p)).trim(); return t ? { dosya: p.join('/'), satir: t.split('\n').length } : null }, count = (...p: string[]) => { try { return readdirSync(home(...p)).filter((x) => x.endsWith('.md')).length } catch { return 0 } }
  const cc = obj(loose(text(home('.claude.json')))), cs = obj(loose(text(home('.claude', 'settings.json')))), linked = new Set(Object.values(links()).map((x) => at(String(x).replace(/\\/g, '/')).toLowerCase()))
  const dirs = Object.keys(obj(cc.projects)).filter((d) => isAbsolute(d) && existsSync(d)).map((d) => ({ yol: d, bagli: linked.has(at(d.replace(/\\/g, '/')).toLowerCase()) }))
  return {
    nasil: GUIDE,
    yapay_zekalar: (['claude', 'codex', 'gemini', 'copilot', 'opencode'] as const).map((p) => ({ ad: p, kurulu: !!which(p), varsayilan: g.provider === p })),
    beceriler: r.skills.map((x) => ({ kimlik: x.id, ad: x.name, sayi: x.count, burada: x.have })),
    baglantilar: r.servers.map((x) => ({ kimlik: x.id, ad: x.name, nereden: x.from, komut: x.line, burada: x.have, ...(x.need.length ? { eksik_deger: x.need } : {}), ...(x.lack ? { kurulu_olmayan_program: x.lack } : {}), ...(x.old ? { uyari: 'eski SSE türü, çalışmayabilir' } : {}), ...(x.off ? { uyari_kapali: 'orada kapalı' } : {}) })),
    apiler: r.apis.map((x) => ({ kimlik: x.id, ad: x.name, nereden: x.from, adres: x.url, anahtar_var: x.key, yerel: x.local, burada: x.have })),
    talimat_dosyalari: [size('.claude', 'CLAUDE.md'), size('.codex', 'AGENTS.md'), size('.gemini', 'GEMINI.md')].filter(Boolean),
    claude_code: { ajan_sayisi: count('.claude', 'agents'), kancalar: Object.keys(obj(cs.hooks)) },
    projeler: dirs.slice(-40).reverse()
  }
}
