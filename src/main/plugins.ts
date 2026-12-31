import { app, shell } from 'electron'
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import { extname, join, resolve, sep } from 'path'
import type { Plugin } from '@shared/types'
import { BUILT, swap } from '@shared/enhtml'
import { getSettings, setSettings } from './settings'
const home = () => { const d = join(app.getPath('userData'), 'eklentiler'); mkdirSync(d, { recursive: true }); return d }
const PERMS = ['files.list', 'notes.read', 'notes.write', 'chats.read', 'chats.send']
const VAR = /^--(bg|panel|card|up|line|ink|dim|grid|red|green|amber)$/, COLOR = /^(#[0-9a-f]{3,8}|(rgb|hsl|oklch)a?\([\d\s.,%/deg-]+\))$/i
export const read = (dir: string): Plugin => {
  const m = JSON.parse(readFileSync(join(dir, 'plugin.json'), 'utf8'))
  if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(m.id ?? '')) throw new Error('Eklentinin kimliği geçersiz (küçük harf, rakam, tire)')
  const colors = (o: unknown) => Object.fromEntries(Object.entries((o ?? {}) as Record<string, string>).filter(([k, v]) => VAR.test(k) && COLOR.test(String(v))))
  const own = (t: string) => (BUILT.includes(m.id) ? swap(t) : t)
  return { id: m.id, name: own(String(m.name ?? m.id).slice(0, 60)), version: String(m.version ?? '1.0.0').slice(0, 20), description: own(String(m.description ?? '').slice(0, 300)), page: typeof m.page === 'string' && /^[\w-]+\.html$/.test(m.page) ? m.page : undefined, permissions: (Array.isArray(m.permissions) ? m.permissions : []).filter((x: string) => PERMS.includes(x)), skin: m.skin ? { dark: colors(m.skin.dark), light: colors(m.skin.light) } : undefined }
}
export const list = (): Plugin[] => readdirSync(home(), { withFileTypes: true }).filter((e) => e.isDirectory()).flatMap((e) => { try { const p = read(join(home(), e.name)); return p.id === e.name ? [p] : [] } catch { return [] } })
const walk = (d: string, n = { files: 0, size: 0 }) => { for (const e of readdirSync(d, { withFileTypes: true })) { const f = join(d, e.name); if (e.isSymbolicLink()) throw new Error('Eklenti kısayol içeremez'); if (e.isDirectory()) walk(f, n); else { n.files++; n.size += lstatSync(f).size } if (n.files > 500 || n.size > 30e6) throw new Error('Eklenti çok büyük') } }
export const install = (dir: string) => { const p = read(dir); walk(dir); const to = join(home(), p.id); if (existsSync(to)) throw new Error('Bu kimlikte bir eklenti zaten var, önce onu kaldır'); cpSync(dir, to, { recursive: true }); return p }
export const remove = async (pid: string) => { if (!list().some((p) => p.id === pid)) throw new Error('Eklenti bulunamadı'); const s = getSettings(); setSettings({ plugins: (s.plugins ?? []).filter((x) => x !== pid), skin: s.skin === pid ? undefined : s.skin }); await shell.trashItem(join(home(), pid)) }
/** Açık eklentinin sayfa dosyası; klasör dışına çıkamaz. */
export const page = (pid: string, p: string) => {
  if (!(getSettings().plugins ?? []).includes(pid) || !/\.(html|js|css|png|jpe?g|webp|svg|json|woff2)$/i.test(extname(p))) return null
  const base = join(home(), pid), f = resolve(base, p); return f.startsWith(base + sep) && existsSync(f) && !lstatSync(f).isSymbolicLink() ? f : null
}
const READY = () => join(app.getAppPath().replace(/app\.asar$/, 'app.asar.unpacked'), 'resources', 'eklentiler')
export const ready = (): Plugin[] => existsSync(READY()) ? readdirSync(READY()).flatMap((x) => { try { return [read(join(READY(), x))] } catch { return [] } }) : []
export const add = (pid: string) => { if (!ready().some((p) => p.id === pid)) throw new Error('Eklenti bulunamadı'); return install(join(READY(), pid)) }
export const sample = () => {
  let n = 1; while (existsSync(join(home(), `eklentim-${n}`))) n++
  const d = join(home(), `eklentim-${n}`); mkdirSync(d)
  writeFileSync(join(d, 'plugin.json'), JSON.stringify({ id: `eklentim-${n}`, name: `Eklentim ${n}`, version: '1.0.0', description: 'Sohbetlerin durumunu gösteren örnek', page: 'index.html', permissions: ['chats.read'] }, null, 2))
  writeFileSync(join(d, 'index.html'), swap(`<!doctype html><meta charset="utf-8"><style>body{font:14px system-ui;margin:24px;color:var(--ink);background:var(--card)}li{margin:8px 0}</style>
<h2>Sohbetler</h2><ul id="l"></ul>
<script>
// atolye(ad, ...değerler) TLK Studio'ya sorar. İzinler plugin.json içinde yazar.
const ad = { working: 'çalışıyor', needs: 'seni bekliyor', done: 'bitti', error: 'durdu', idle: 'boşta' }
async function yaz() { const s = await atolye('chats.list'); l.replaceChildren(...s.map((c) => Object.assign(document.createElement('li'), { textContent: c.path + ': ' + ad[c.status] }))) }
yaz(); setInterval(yaz, 3000)
</script>`))
  void shell.openPath(d); return `eklentim-${n}`
}
/** Her eklenti sayfasının başına konan küçük köprü; renkler ve atolye() işlevi buradan gelir. */
export const BRIDGE = `<script>(()=>{let n=0;const w={};addEventListener('message',e=>{if(e.source!==parent)return;const d=e.data;if(d.renk)for(const k in d.renk)document.documentElement.style.setProperty(k,d.renk[k]);else if(w[d.n]){d.hata?w[d.n][1](new Error(d.hata)):w[d.n][0](d.v);delete w[d.n]}});window.atolye=(ad,...a)=>new Promise((ok,no)=>{w[++n]=[ok,no];parent.postMessage({atolye:1,n,ad,a},'*')});parent.postMessage({atolye:1,n:0,ad:'hazir',a:[]},'*')})()</script>`
