import { execFile } from 'child_process'
import { existsSync, promises as fs, realpathSync, statSync } from 'fs'
import { extname, isAbsolute, join, posix, relative, resolve, sep } from 'path'
import { createHash } from 'crypto'
import { app, shell } from 'electron'
import type { FileRow } from '@shared/types'
import { fold, isPicture } from '@shared/canvas'
import { EN } from '@shared/dil'
import { isRemote, place } from './place'
import * as far from './far'
import { HEAVY, SECRET } from './vault'
import { getSettings } from './settings'
import { cwdOf } from './chats'
import { put } from './disk'
import { safeEnv } from './git'
// Bağlı klasördeki dosyalar. Klasör dışına çıkılmaz, anahtar ve şifre taşıyan dosyalar gösterilmez.
const baseOf = async (of: string) => { const d = await cwdOf(of); if (isRemote(d)) throw new Error('Bu iş uzak klasörde yapılamıyor'); return realpathSync(d) }
/** Çalışma klasörü sunucudaysa orası, değilse null. */
const away = async (of: string) => { const d = await cwdOf(of); return isRemote(d) ? place(d) : null }
const inside = (b: string, f: string) => f === b || f.startsWith(b.endsWith(sep) ? b : b + sep)
const at = async (of: string, p: string) => {
  const b = await baseOf(of), f = resolve(b, p)
  // Önce yol denetlenir, sonra diske bakılır: ağ yolu taşıyan bir ileti Windows'u o sunucuya bağlayamaz.
  if (/^[\\/]{2}/.test(p) || !inside(b, f)) throw new Error('Bu dosya çalışma klasörünün dışında')
  const real = existsSync(f) ? realpathSync(f) : f
  if (!inside(b, real)) throw new Error('Bu dosya çalışma klasörünün dışında')
  if ([f, real].some((y) => relative(b, y).split(sep).some((x) => SECRET.test(x) || x === '.git' || x === '.atolye'))) throw new Error('Anahtar ya da şifre taşıyabilecek dosyalar gösterilmez')
  return { b, f }
}
const rel = (b: string, f: string) => relative(b, f).split(sep).join('/')
export const list = async (of: string, dir: string): Promise<FileRow[]> => {
  const r = await away(of); if (r) return far.list(r, dir)
  const { b, f } = await at(of, dir), out = (await fs.readdir(f, { withFileTypes: true })).filter((e) => e.name !== '.atolye' && !HEAVY.has(e.name) && !SECRET.test(e.name) && !e.isSymbolicLink())
  return out.map((e) => ({ name: e.name, path: rel(b, join(f, e.name)), dir: e.isDirectory() })).sort((x, y) => +y.dir - +x.dir || x.name.localeCompare(y.name, 'tr', { numeric: true })).slice(0, 2000)
}
export const real = async (of: string, p: string) => { const { f } = await at(of, p); if (!/\.(html?|css|m?js|json|png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf|mp4|webm|mp3|wav|txt)$/i.test(f)) throw new Error('Bu dosya türü önizlenemiyor'); return f }
/** since: ekrandaki sürüm; dosya değişmediyse içi yeniden okunmaz. */
export const read = async (of: string, p: string, since?: number): Promise<Shown> => {
  const r = await away(of); if (r) { const x = await far.read(r, p, since); return x.body ? shape(x.path, x.body, x.mtime) : { path: x.path, mtime: x.mtime, same: true } }
  const { b, f } = await at(of, p), s = await fs.stat(f); if (since && s.mtimeMs === since) return { path: rel(b, f), mtime: s.mtimeMs, same: true }
  if (!s.isFile()) throw new Error('Bu bir dosya değil')
  if (s.size > 24e6) throw new Error('Dosya burada açılamayacak kadar büyük (sınır 24 MB)')
  return shape(rel(b, f), await fs.readFile(f), s.mtimeMs)
}
/** Okunan dosyayı ekranın beklediği biçime getirir. */
interface Shown { path: string; mtime: number; same?: boolean; image?: string; text?: string; big?: boolean; old?: boolean }
const shape = (path: string, body: Buffer, mtime: number): Shown => {
  if (isPicture(path)) { if (body.length > 20e6) throw new Error('Resim çok büyük'); const e = extname(path).slice(1).toLowerCase(); return { path, mtime, image: `data:image/${e === 'svg' ? 'svg+xml' : e === 'jpg' ? 'jpeg' : e};base64,${body.toString('base64')}` } }
  const { text, old } = textOf(body); if (text.includes('\0')) throw new Error('Bu dosya metin değil')
  return { path, mtime, text, ...(body.length > 1.5e6 ? { big: true } : {}), ...(old ? { old: true } : {}) }
}
/** UTF-8 olmayan dosya Windows'un eski kodlamasıyla gösterilir ama yalnız okunur; kaydetmek harflerini bozardı. */
export const textOf = (b: Uint8Array) => { try { return { text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(b), old: false } } catch { return { text: new TextDecoder(EN ? 'windows-1252' : 'windows-1254').decode(b), old: true } } }
/** Yazı kutusu satır sonlarını tek tipe çevirir; dosyanın kendi satır sonu geri konur. */
export const sameEnds = (text: string, was: string) => { const n = was.split('\n').length - 1, r = was.split('\r\n').length - 1; return r > n / 2 ? text.replace(/\r?\n/g, '\r\n') : text }
const OLD = 'Bu dosya UTF-8 değil; burada kaydedilirse harfleri bozulur. Düzenleyicinde aç.'
export const write = async (of: string, p: string, text: string, mtime: number) => {
  const r = await away(of); if (r) { const x = await far.read(r, p); if (x.mtime !== mtime) throw new Error('Dosya bu arada değişmiş, kaydedilmedi. Yeniden aç.'); const was = textOf(x.body!); if (was.old) throw new Error(OLD); return far.write(r, x.path, Buffer.from(sameEnds(text, was.text)), mtime) }
  const { f } = await at(of, p); if (Math.abs(statSync(f).mtimeMs - mtime) > 1) throw new Error('Dosya bu arada değişmiş, kaydedilmedi. Yeniden aç.')
  const was = textOf(await fs.readFile(f)); if (was.old) throw new Error(OLD)
  put(realpathSync(f), sameEnds(text, was.text)); return statSync(f).mtimeMs
}
/** "src/a.ts:12", "src/a.ts(12,5)" gibi yazıları var olan dosyaya çevirir; yoksa null. */
export const find = async (of: string, raw: string) => {
  const m = /^(.*?)(?::(\d+)(?::\d+)?|\((\d+)(?:,\d+)?\))?$/.exec(raw.trim().replace(/^file:\/\/\/?/, '')); if (!m?.[1]) return null
  const r = await away(of); if (r) { const [x] = await far.real(r, [m[1]]); return x ? { path: x, line: +(m[2] ?? m[3] ?? 0) || undefined } : null }
  try { const { b, f } = await at(of, m[1]); return existsSync(f) && statSync(f).isFile() ? { path: rel(b, f), line: +(m[2] ?? m[3] ?? 0) || undefined } : null } catch { return null }
}
const git = async (cwd: string, args: string[]) => { const safe = await safeEnv(cwd); return new Promise<string>((ok) => execFile('git', ['-c', 'core.quotepath=false', ...args], { cwd, timeout: 15000, maxBuffer: 32e6, windowsHide: true, env: { ...process.env, ...safe } }, (_e, o) => ok(o))) }
export const changes = async (of: string) => { const r = await away(of); return (r ? await far.status(r) : await git(await baseOf(of), ['status', '--porcelain', '--no-renames', '-z', '-uall', '--', '.'])).split('\0').filter(Boolean).map((l) => ({ state: l.slice(0, 2).trim(), full: l.slice(3) })).filter((x) => !x.full.split('/').some((q) => SECRET.test(q))).slice(0, 500).map((x) => ({ state: x.state, path: x.full })) }
export const diff = async (of: string, p: string) => {
  const r = await away(of); if (r) { if (p.startsWith('/') || p.split('/').some((x) => x === '..' || SECRET.test(x))) return ''; const t = await far.diff(r, p); return t.includes('\0') ? 'Metin olmayan yeni dosya' : t }
  const b = await baseOf(of), top = (await git(b, ['rev-parse', '--show-toplevel'])).trim(); if (!top || isAbsolute(p) || p.split('/').some((x) => x === '..' || SECRET.test(x))) return ''
  return (await git(top, ['diff', '--no-ext-diff', '--no-textconv', 'HEAD', '--', p])) || (await fs.readFile(join(top, p), 'utf8').then((t) => (t.includes('\0') ? 'Metin olmayan yeni dosya' : t.split('\n').map((x) => '+' + x).join('\n'))).catch(() => ''))
}
export const editor = async (of: string, p: string, line?: number) => {
  const e = getSettings().editor ?? 'vscode', r = await away(of)
  // VS Code ailesi sunucudaki dosyayı kendi uzak bağlantısıyla açar.
  if (r) { if (e === 'folder' || e === 'zed' || r.port) throw new Error('Uzak dosya yalnız VS Code, Cursor ve Windsurf’te açılabiliyor'); const [x] = await far.real(r, [p]); if (!x) throw new Error('Bu dosya artık yok'); return shell.openExternal(`${e}://vscode-remote/ssh-remote+${encodeURIComponent(r.host!)}${encodeURI(posix.join(await far.where(r), x))}${line ? ':' + line : ''}`) }
  const { f } = await at(of, p); if (e === 'folder') return shell.showItemInFolder(f); await shell.openExternal(`${{ vscode: 'vscode', cursor: 'cursor', windsurf: 'windsurf', zed: 'zed' }[e] ?? 'vscode'}://file/${encodeURI(f.replace(/\\/g, '/'))}${line ? ':' + line : ''}`).catch(() => shell.showItemInFolder(f)) }

/** Cevapta adı geçen resimlerden gerçekten var olanlar; klasör dışı ve çok büyük olanlar atlanır. */
/** Sunucudaki resim ekranda gösterilmek için geçici klasöre alınır. */
const fetched = async (r: ReturnType<typeof place>, p: string) => { const x = await far.read(r, p), d = join(app.getPath('temp'), 'tlk-studio-uzak'); await fs.mkdir(d, { recursive: true }); const f = join(d, createHash('sha1').update(`${r.host}${r.path}/${x.path}${x.mtime}`).digest('hex') + extname(x.path).toLowerCase()); if (!existsSync(f)) await fs.writeFile(f, x.body!); return f }
export const picture = async (of: string, p: string) => { const r = await away(of); if (r) { if (!isPicture(p)) throw new Error('Resim bulunamadı'); return fetched(r, p) } const { f } = await at(of, p); if (!isPicture(f) || !statSync(f).isFile() || statSync(f).size > 20e6) throw new Error('Resim bulunamadı'); return f }
export const pictures = async (of: string, l: string[]) => { const r = await away(of).catch(() => null); if (r) return [...new Set(await far.real(r, l.slice(0, 40).filter(isPicture)).catch(() => []))]; const out: string[] = [], b = await baseOf(of).catch(() => ''); if (b) for (const p of l.slice(0, 40)) try { const r = rel(b, await picture(of, p)); if (!out.includes(r)) out.push(r) } catch { /* yok ya da gösterilmez */ } return out }
/** @ listesi için çalışma klasöründe ada göre dosya ve klasör arar. Kısa sürer; büyük klasörde bulduğu kadarını verir. */
export const match = async (of: string, q: string): Promise<FileRow[]> => {
  const r = await away(of); if (r) return far.match(r, q)
  const b = await baseOf(of), w = fold(q), out: FileRow[] = [], end = Date.now() + 400; let line = ['']
  while (line.length && out.length < 30 && Date.now() < end) {
    const next: string[] = []
    for (const d of line) for (const e of await fs.readdir(join(b, d), { withFileTypes: true }).catch(() => [])) {
      if (e.name.startsWith('.') || HEAVY.has(e.name) || SECRET.test(e.name) || e.isSymbolicLink()) continue
      const p = d ? `${d}/${e.name}` : e.name; if (e.isDirectory()) next.push(p)
      if (fold(w.includes('/') ? p : e.name).includes(w)) out.push({ name: e.name, path: p, dir: e.isDirectory() })
    }
    line = next
  }
  return out.sort((x, y) => x.path.length - y.path.length).slice(0, 8)
}
