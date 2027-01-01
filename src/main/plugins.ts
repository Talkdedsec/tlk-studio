import { app, shell } from 'electron'
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'fs'
import { dirname, extname, join, resolve, sep } from 'path'
import type { ModCommand, ModPage, Plugin } from '@shared/types'
import { BUILT, swap } from '@shared/enhtml'
import { getSettings, setSettings } from './settings'
import { siteOk } from './modnet'
const home = () => { const d = join(app.getPath('userData'), 'eklentiler'); mkdirSync(d, { recursive: true }); return d }
/** İstenebilen izinler ve kullanıcıya gösterilen karşılıkları. */
export const PERMS: Record<string, string> = { 'files.list': 'Dosya adlarını görür', 'notes.read': 'Notları okur', 'notes.write': 'Notları değiştirir', 'cards.add': 'Tuvale kart ekler', 'chats.read': 'Sohbetleri okur', 'chats.send': 'Sohbetlere ileti gönderir (yapay zekâya iş yaptırabilir)', 'ai.ask': 'Yapay zekâya soru sorar (kullanım hakkından gider)', internet: 'Yalnız bildirdiği sitelere bağlanır', komut: 'Bilgisayarında komut çalıştırmak ister (her komut ayrıca sorulur)' }
const ID = /^[a-z0-9][a-z0-9-]{1,39}$/, SERVED = /\.(html|js|css|png|jpe?g|webp|svg|json|woff2)$/i
/** Mod, programın kendi kısayollarının ve düz yazının yerine geçemez. */
export const keyOk = (k: unknown): k is string => /^(ctrl\+alt|ctrl\+shift|alt\+shift|ctrl\+alt\+shift)\+([a-z0-9]|f\d{1,2})$/.test(String(k ?? ''))
const text = (f: string, max: number) => { try { return lstatSync(f).isFile() && lstatSync(f).size <= max ? readFileSync(f, 'utf8') : '' } catch { return '' } }
/** Biçim dışarıdan dosya çağıramaz. */
export const cssOk = (t: string) => { const bare = t.replace(/\/\*[\s\S]*?\*\//g, ' '); if (/\\|@import|image-set|(?<![\w-])src\(|url\((?!\s*["']?data:(image|font|application\/(x-)?font)[\w+.-]*[\/;,])/i.test(bare)) throw new Error('Modun biçimi dışarıdan dosya çağıramaz'); return t }
const VAR = /^--(bg|panel|card|up|line|ink|dim|grid|red|green|amber)$/, COLOR = /^(#[0-9a-f]{3,8}|(rgb|hsl|oklch)a?\([\d\s.,%/deg-]+\))$/i
const OLD = '.onceki'
const PLACES: ModPage['place'][] = ['tab', 'side', 'home', 'float'], size = (n: unknown, a: number, b: number) => (Number(n) > 0 ? Math.round(Math.min(b, Math.max(a, Number(n)))) : undefined)
/** Rengin parlaklığı; saydam ya da ölçülemeyen renk için boş döner. */
const light = (c: string) => { const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c)?.[1], r = /^rgb\(([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\)$/i.exec(c); if (!h && !r) return null; const l = (h ? (h.length === 3 ? [...h].map((x) => x + x) : h.match(/../g)!).map((x) => parseInt(x, 16)) : r!.slice(1).map(Number)).map((x) => (x / 255 <= 0.04045 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] }
const PLAIN = { dark: { '--ink': '#f3f3f1', '--card': '#212226', '--bg': '#191a1e', '--panel': '#1b1c20', '--up': '#28292e' }, light: { '--ink': '#1b1c1a', '--card': '#ffffff', '--bg': '#f3f3f1', '--panel': '#f8f8f6', '--up': '#e4e4df' } }
/** Yazı zeminde okunmuyorsa yazı ve zemin programınkine döner; izin soruları da bu renklerle çizilir. */
const readable = (c: Record<string, string>, t: 'dark' | 'light') => { const v = (k: string) => light(c[k] ?? PLAIN[t][k as '--ink']), ink = v('--ink'), ok = ['--card', '--bg', '--panel', '--up'].every((k) => { const b = v(k); return ink !== null && b !== null && (Math.max(ink, b) + 0.05) / (Math.min(ink, b) + 0.05) >= 3 }); return ok ? c : Object.fromEntries(Object.entries(c).filter(([k]) => !(k in PLAIN[t]) && k !== '--dim')) }
/** plugin.json içeriğini denetlenmiş biçime çevirir. */
export const shape = (m: any, css = '', script = false): Plugin => {
  if (!m || !ID.test(m.id ?? '')) throw new Error('Modun kimliği geçersiz (küçük harf, rakam, tire)')
  const colors = (o: unknown, t: 'dark' | 'light') => readable(Object.fromEntries(Object.entries((o ?? {}) as Record<string, string>).filter(([k, v]) => VAR.test(k) && COLOR.test(String(v)))), t)
  const own = (t: string) => (BUILT.includes(m.id) ? swap(t) : t), name = own(String(m.name ?? m.id).slice(0, 60))
  if (css) cssOk(css)
  const commands: ModCommand[] = (Array.isArray(m.commands) ? m.commands : []).slice(0, 20).filter((c: any) => c && /^[\w-]{1,40}$/.test(c.id ?? '') && String(c.name ?? '').trim()).map((c: any) => ({ id: c.id, name: own(String(c.name).slice(0, 60)), ...(keyOk(c.key) ? { key: c.key } : {}) }))
  const raw = [...(typeof m.page === 'string' ? [{ file: m.page }] : []), ...(Array.isArray(m.pages) ? m.pages : [])], seen = new Set<string>()
  const pages: ModPage[] = raw.filter((x: any) => x && /^[\w-]{1,40}\.html$/.test(x.file ?? '') && !seen.has(x.file) && !!seen.add(x.file)).slice(0, 12).map((x: any) => ({ id: x.file.slice(0, -5), file: x.file, name: own(String(x.name ?? '').slice(0, 40)) || name, place: PLACES.includes(x.place) ? x.place : 'tab', w: size(x.w, 200, 1600), h: size(x.h, 120, 1200) }))
  return { css: css || undefined, script: script || undefined, commands, button: m.button ? own(String(m.button).slice(0, 24)) : undefined, id: m.id, name, version: String(m.version ?? '1.0.0').slice(0, 20), description: own(String(m.description ?? '').slice(0, 300)), pages, permissions: (Array.isArray(m.permissions) ? m.permissions : []).filter((x: string) => Object.hasOwn(PERMS, x)), sites: (Array.isArray(m.sites) ? m.sites : []).filter(siteOk).slice(0, 20), skin: m.skin ? { dark: colors(m.skin.dark, 'dark'), light: colors(m.skin.light, 'light') } : undefined }
}
export const read = (dir: string): Plugin => {
  const p = shape(JSON.parse(readFileSync(join(dir, 'plugin.json'), 'utf8')), text(join(dir, 'mod.css'), 2e6), existsSync(join(dir, 'mod.js')))
  return { ...p, pages: p.pages.filter((x) => existsSync(join(dir, x.file))), rev: Math.round(lstatSync(join(dir, 'plugin.json')).mtimeMs * 1000).toString(36), old: existsSync(join(home(), OLD, p.id)) || undefined }
}
// Kullanıcının onayladığı izinler modun klasöründen ayrı durur; mod dosyası değişince yeni istekler yeniden sorulur.
const grantOf = (pid: string) => join(home(), `${pid}.izin`)
const wants = (p: Plugin) => [...p.permissions, ...(p.permissions.includes('internet') ? p.sites.map((s) => 'site:' + s) : [])]
export const grant = (p: Plugin) => writeFileSync(grantOf(p.id), JSON.stringify(wants(p)))
const given = (pid: string): string[] => { try { const l = JSON.parse(readFileSync(grantOf(pid), 'utf8')); return Array.isArray(l) ? l : [] } catch { return [] } }
/** İznin kullanıcıya gösterilen adı. */
export const wish = (x: string) => (x.startsWith('site:') ? x.slice(5) : PERMS[x] ?? x)
/** Daha önce onaylanmamış istekler. */
export const fresh = (p: Plugin) => { const g = given(p.id); return wants(p).filter((x) => !g.includes(x)) }
export const list = (): Plugin[] => readdirSync(home(), { withFileTypes: true }).filter((e) => e.isDirectory()).flatMap((e) => { try { const p = read(join(home(), e.name)); if (p.id !== e.name) return []; const w = fresh(p); return [w.length ? { ...p, pending: w } : p] } catch { return [] } })
const walk = (d: string, n = { files: 0, size: 0 }) => { for (const e of readdirSync(d, { withFileTypes: true })) { const f = join(d, e.name); if (e.isSymbolicLink()) throw new Error('Mod kısayol içeremez'); if (e.isDirectory()) walk(f, n); else { n.files++; n.size += lstatSync(f).size } if (n.files > 500 || n.size > 30e6) throw new Error('Mod çok büyük') } }
/** Yeni sürüm yanda eksiksiz hazırlanır, sonra yer değiştirir; yarıda kalırsa çalışan sürüm yerinde kalır, eskisi saklanır. */
const swapIn = (pid: string, fill: (d: string) => void) => {
  const to = join(home(), pid), old = join(home(), OLD, pid), next = join(home(), OLD, `${pid}.yeni`), had = existsSync(to); rmSync(next, { recursive: true, force: true }); mkdirSync(next, { recursive: true })
  try { fill(next); walk(next); if (read(next).id !== pid) throw new Error('Modun kimliği geçersiz (küçük harf, rakam, tire)'); if (had) { rmSync(old, { recursive: true, force: true }); renameSync(to, old) } try { renameSync(next, to) } catch (e) { if (had) renameSync(old, to); throw e } } finally { rmSync(next, { recursive: true, force: true }) }
  const p = read(to); grant(p); return p
}
export const install = (dir: string) => { walk(dir); return swapIn(read(dir).id, (d) => cpSync(dir, d, { recursive: true })) }
/** Onay sorulurken kaynak değişemesin diye modun geçici kopyası alınır. */
export const copy = (dir: string) => { walk(dir); const d = join(app.getPath('temp'), `tlkmod-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`); cpSync(dir, d, { recursive: true }); return d }
export const remove = async (pid: string) => { if (!list().some((p) => p.id === pid)) throw new Error('Mod bulunamadı'); const s = getSettings(); setSettings({ plugins: (s.plugins ?? []).filter((x) => x !== pid), skin: s.skin === pid ? undefined : s.skin }); await shell.trashItem(join(home(), pid)); rmSync(join(home(), OLD, pid), { recursive: true, force: true }); rmSync(dataOf(pid), { force: true }); rmSync(grantOf(pid), { force: true }) }
const dataOf = (pid: string) => { if (!ID.test(pid)) throw new Error('Mod bulunamadı'); return join(home(), `${pid}.veri`) }
export const get = (pid: string) => { try { return JSON.parse(readFileSync(dataOf(pid), 'utf8')) } catch { return null } }
export const set = (pid: string, v: unknown) => { const t = JSON.stringify(v ?? null); if (t.length > 4e6) throw new Error('Mod verisi çok büyük'); const f = dataOf(pid); writeFileSync(f + '.tmp', t); renameSync(f + '.tmp', f) }
type Files = Record<string, string>
/** Tek dosyalık mod paketi; içindekiler taban 64 ile yazılır. */
export const pack = (pid: string) => { if (!list().some((p) => p.id === pid)) throw new Error('Mod bulunamadı'); const base = join(home(), pid), out: Files = {}, go = (d: string, at: string) => { for (const e of readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) go(join(d, e.name), at + e.name + '/'); else if (e.isFile()) out[at + e.name] = readFileSync(join(d, e.name)).toString('base64') }; walk(base); go(base, ''); return JSON.stringify({ tlkmod: 1, files: out }) }
/** Paketi geçici klasöre açar; ad ve tür denetlenir, dışarı yazılamaz. */
export const unpack = (raw: string) => {
  const j = JSON.parse(raw); if (j?.tlkmod !== 1 || !j.files || typeof j.files !== 'object') throw new Error('Bu bir mod dosyası değil')
  const d = join(app.getPath('temp'), `tlkmod-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`); mkdirSync(d)
  const l = Object.entries(j.files as Files); if (l.length > 500) throw new Error('Mod çok büyük'); let n = 0
  for (const [k, v] of l) { if (!/^([\w-][\w.-]*\/){0,4}[\w-][\w.-]*$/.test(k) || !SERVED.test(k)) throw new Error('Mod dosyasında beklenmeyen bir şey var'); const b = Buffer.from(String(v), 'base64'); if ((n += b.length) > 30e6) throw new Error('Mod çok büyük'); mkdirSync(dirname(join(d, k)), { recursive: true }); writeFileSync(join(d, k), b) }
  return d
}
export interface Draft { id: string; name: string; description?: string; permissions?: string[]; skin?: Plugin['skin']; css?: string; js?: string; html?: string; pages?: { id: string; name?: string; place?: string; w?: number; h?: number; html: string }[]; sites?: string[]; commands?: ModCommand[]; button?: string }
/** Modun yazılı dosyaları; yapay zekâ değiştirmeden önce buradan okur. */
export const source = (pid: string) => { if (!list().some((p) => p.id === pid)) throw new Error('Mod bulunamadı'); return Object.fromEntries(readdirSync(join(home(), pid)).filter((f) => /\.(json|css|js|html)$/.test(f)).map((f) => [f, text(join(home(), pid, f), 4e5)])) }
/** Yazılacak dosyalar; olmayan izin, geçersiz tuş ya da dışarı çağrı burada yakalanır. */
export const plan = (x: Draft): Files => {
  if (!ID.test(x.id)) throw new Error('Kimlik küçük harf, rakam ve tireden oluşmalı'); if (BUILT.includes(x.id)) throw new Error('Bu kimlik programla gelen bir moda ait')
  const bad = (x.permissions ?? []).find((q) => !Object.hasOwn(PERMS, q)); if (bad) throw new Error(`Böyle bir izin yok: ${bad}`)
  const key = (x.commands ?? []).find((c) => c.key && !keyOk(c.key)); if (key) throw new Error(`Kısayol ctrl+alt+harf gibi olmalı: ${key.key}`)
  if (x.css) cssOk(x.css); const pages = x.pages ?? [], ids = new Set(x.html ? ['page'] : []); for (const g of pages) { if (!/^[\w-]{1,40}$/.test(g?.id ?? '') || ids.has(g.id) || !String(g.html ?? '').trim()) throw new Error('Her sayfanın ayrı bir kimliği ve içeriği olmalı'); if (g.place && !PLACES.includes(g.place as ModPage['place'])) throw new Error(`Sayfanın yeri tab, side, home ya da float olmalı: ${g.place}`); ids.add(g.id) }
  const net = (x.permissions ?? []).includes('internet'), wrong = (x.sites ?? []).find((s) => !siteOk(s)); if (wrong !== undefined) throw new Error(`Site adı api.ornek.com gibi olmalı: ${wrong}`); if (net !== !!x.sites?.length) throw new Error('internet izni ve siteler birlikte verilmeli')
  if (!x.css && !x.js && !x.html && !pages.length && !x.skin) throw new Error('Modda en az biri olmalı: renk, bicim, betik ya da sayfa')
  let v = 1; try { v = parseInt(read(join(home(), x.id)).version) + 1 || 1 } catch { /* yeni */ }
  return { 'plugin.json': JSON.stringify({ id: x.id, name: x.name, version: `${v}.0.0`, description: x.description, permissions: x.permissions ?? [], sites: x.sites, pages: [...(x.html ? [{ file: 'page.html', place: 'tab' }] : []), ...pages.map((g) => ({ file: `${g.id}.html`, name: g.name, place: g.place ?? 'tab', w: g.w, h: g.h }))], skin: x.skin, commands: x.commands, button: x.button }, null, 2), ...(x.css ? { 'mod.css': x.css } : {}), ...(x.js ? { 'mod.js': x.js } : {}), ...(x.html ? { 'page.html': x.html } : {}), ...Object.fromEntries(pages.map((g) => [`${g.id}.html`, g.html])) }
}
/** Yazılacak modun özeti; onay sorusu bundan çıkar. */
export const draftOf = (f: Files) => shape(JSON.parse(f['plugin.json']), f['mod.css'], !!f['mod.js'])
/** Modu yazar; aynı kimlikte olanın önceki hâli saklanır. */
export const put = (pid: string, files: Files) => {
  const to = join(home(), pid)
  return swapIn(pid, (d) => { if (existsSync(to)) { cpSync(to, d, { recursive: true }); for (const f of readdirSync(d)) if (/\.(html|css|js|json)$/.test(f)) rmSync(join(d, f), { force: true }) } for (const [k, v] of Object.entries(files)) writeFileSync(join(d, k), v) })
}
/** Son değişiklikten önceki hâle döner; ikinci basış yeniden ileri alır. */
export const back = (pid: string) => { const to = join(home(), pid), old = join(home(), OLD, pid); if (!ID.test(pid) || !existsSync(old) || !existsSync(to)) throw new Error('Saklı önceki hâli yok'); const t = join(home(), OLD, `${pid}.gecis`); rmSync(t, { recursive: true, force: true }); renameSync(to, t); renameSync(old, to); renameSync(t, old); return read(to) }
/** Kurmadan önce kullanıcının göreceği özet. */
const WHERE: Record<ModPage['place'], string> = { tab: 'sekmede', side: 'yan panelde', home: 'ana sayfanın yerinde', float: 'yüzen pencerede' }
export const about = (p: Plugin) => { const had = given(p.id), more = existsSync(grantOf(p.id)) ? wants(p).filter((x) => !had.includes(x)) : []; return [p.description, more.length && `Yeni istediği izinler: ${more.map(wish).join(', ')}`, p.permissions.map((x) => '· ' + PERMS[x] + (x === 'internet' ? `: ${p.sites.join(', ')}` : '')).join('\n') || 'Hiçbir izin istemiyor.', p.css && 'Programın görünümünü değiştirir.', p.script && 'Program açıkken arka planda çalışır; izin verdiğin işler dışında bir şeye ulaşamaz.', p.pages.length && `Sayfaları: ${p.pages.map((x) => `${x.name} (${WHERE[x.place]})`).join(', ')}`, p.commands.length && `Komutları: ${p.commands.map((c) => c.name + (c.key ? ` (${c.key})` : '')).join(', ')}`].filter(Boolean).join('\n\n') }
/** Açık eklentinin sayfa dosyası; klasör dışına çıkamaz. */
export const page = (pid: string, p: string) => {
  if (!(getSettings().plugins ?? []).includes(pid) || (p !== '__mod' && !SERVED.test(extname(p)))) return null
  try { if (fresh(read(join(home(), pid))).length) return null } catch { return null }
  if (p === '__mod') { const f = join(home(), pid, 'mod.js'); return existsSync(f) ? f : null }
  const base = join(home(), pid), f = resolve(base, p); return f.startsWith(base + sep) && existsSync(f) && !lstatSync(f).isSymbolicLink() ? f : null
}
const READY = () => join(app.getAppPath().replace(/app\.asar$/, 'app.asar.unpacked'), 'resources', 'mods')
export const ready = (): Plugin[] => existsSync(READY()) ? readdirSync(READY()).flatMap((x) => { try { return [read(join(READY(), x))] } catch { return [] } }) : []
export const add = (pid: string) => { const at = existsSync(READY()) && readdirSync(READY()).map((x) => join(READY(), x)).find((d) => { try { return read(d).id === pid } catch { return false } }); if (!at) throw new Error('Mod bulunamadı'); return install(at) }
export const sample = () => {
  let n = 1; while (existsSync(join(home(), `modum-${n}`))) n++
  const d = join(home(), `modum-${n}`); mkdirSync(d)
  writeFileSync(join(d, 'plugin.json'), JSON.stringify({ id: `modum-${n}`, name: `Modum ${n}`, version: '1.0.0', description: 'Sohbetlerin durumunu gösteren örnek', pages: [{ file: 'index.html', place: 'tab' }], permissions: ['chats.read'] }, null, 2)); grant(read(d))
  writeFileSync(join(d, 'index.html'), swap(`<!doctype html><meta charset="utf-8"><style>body{font:14px system-ui;margin:24px;color:var(--ink);background:var(--card)}li{margin:8px 0}</style>
<h2>Sohbetler</h2><ul id="l"></ul>
<script>
// atolye(ad, ...değerler) TLK Studio'ya sorar. İzinler plugin.json içinde yazar.
const ad = { working: 'çalışıyor', needs: 'seni bekliyor', done: 'bitti', error: 'durdu', idle: 'boşta' }
async function yaz() { const s = await atolye('chats.list'); l.replaceChildren(...s.map((c) => Object.assign(document.createElement('li'), { textContent: c.path + ': ' + ad[c.status] }))) }
yaz(); setInterval(yaz, 3000)
</script>`))
  void shell.openPath(d); return `modum-${n}`
}
/** Kart ve mod sayfalarının başına konan küçük köprü: atolye() işlevi, renkler, olaylar ve programın genel kısayolları. */
export const BRIDGE = `<script>(()=>{let n=0;const w={},o={};addEventListener('message',e=>{if(e.source!==parent)return;const d=e.data;if(d.renk){for(const k in d.renk)document.documentElement.style.setProperty(k,d.renk[k]);if(d.tema)document.documentElement.style.colorScheme=d.tema}else if(d.olay)(o[d.olay]||[]).forEach(f=>{try{f(d.v)}catch(x){setTimeout(()=>{throw x})}});else if(w[d.n]){d.hata?w[d.n][1](new Error(d.hata)):w[d.n][0](d.v);delete w[d.n]}});window.atolye=(ad,...a)=>new Promise((ok,no)=>{w[++n]=[ok,no];parent.postMessage({atolye:1,n,ad,a},'*')});atolye.on=(ad,f)=>{(o[ad]=o[ad]||[]).push(f)};atolye.every=(s,f)=>setInterval(f,Math.max(1,+s||1)*1000);addEventListener('keydown',e=>{if(e.isTrusted&&!e.defaultPrevented&&(e.ctrlKey||e.metaKey||e.key==='F11'))parent.postMessage({atolye:1,n:0,ad:'tus',a:[{key:e.key,code:e.code,ctrlKey:e.ctrlKey,metaKey:e.metaKey,altKey:e.altKey,shiftKey:e.shiftKey}]},'*')});parent.postMessage({atolye:1,n:0,ad:'hazir',a:[]},'*')})()</script>`
