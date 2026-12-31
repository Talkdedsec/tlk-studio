import { createReadStream, createWriteStream, promises as fs } from 'fs'
import { basename, dirname, extname, join, relative, resolve, sep } from 'path'
import { createInterface } from 'readline'
import { createGunzip, createGzip } from 'zlib'
import { pipeline } from 'stream/promises'
import { extOf } from '@shared/canvas'
import { SECRET, cardGet, cardSet, free, root } from './vault'
// Çalışma alanı dosyası: sıkıştırılmış, satır satır {yol, veri}. Bağlı proje klasörleri, geçici çöp ve anahtarlar girmez.
export const exportAll = async (to: string) => {
  const b = root(), row = (o: object) => JSON.stringify(o) + '\n'
  const walk = async function* (d: string): AsyncGenerator<string> {
    for (const e of await fs.readdir(d, { withFileTypes: true })) {
      const f = join(d, e.name), p = relative(b, f).split(sep).join('/'); if (f === to || e.isSymbolicLink() || SECRET.test(e.name) || (e.name.startsWith('.') && d === b)) continue
      if (e.isDirectory()) { if (!['node_modules', '.git'].includes(e.name)) yield* walk(f); continue }
      if ((await fs.stat(f)).size <= 100e6) yield row({ p, d: (await fs.readFile(f)).toString('base64'), ...(e.name.endsWith('.html') ? { v: cardGet(p) } : {}) })
    }
  }
  // Yarım kalan dosya bırakılmaz: önce yanına yazılır, bitince yerine konur.
  const part = to + '.yarim'
  try { await pipeline(async function* () { yield row({ atolye: 1, ts: Date.now() }); yield* walk(b) }, createGzip(), createWriteStream(part)); await fs.rename(part, to) } catch (e) { await fs.rm(part, { force: true }); throw e }
}
/** Windows'un başka dosyaya çevirdiği yazımlar (“x.chat::$DATA”, “x.chat.”) ve gizli adlar alınmaz. */
export const safeName = (p: string) => p.split(/[\\/]/).every((x) => x && !x.startsWith('.') && !/[:<>"|?*\x00-\x1f]|[. ]$/.test(x))
/** Var olanların üstüne yazmaz: her şey yeni bir klasöre açılır, içteki yollar o klasöre göre düzeltilir. */
export const importAll = async (from: string) => {
  const dir = free('', basename(from, extname(from)), ''), base = resolve(root(), dir); let head = false, n = 0
  for await (const l of createInterface({ input: createReadStream(from).pipe(createGunzip()), crlfDelay: Infinity })) {
    if (!l) continue; const o = JSON.parse(l)
    if (!head) { if (o.atolye !== 1) throw new Error('Bu bir TLK Studio çalışma alanı değil'); head = true; continue }
    const f = resolve(base, String(o.p)); if (!safeName(String(o.p)) || !f.startsWith(base + sep)) continue; const kind = extOf(f)
    let data = Buffer.from(String(o.d), 'base64')
    if (kind === 'canvas' || kind === 'focus') try { const d = JSON.parse(data.toString()); for (const x of d.nodes ?? []) { if (x.file) x.file = `${dir}/${x.file}`; if (x.atolye?.folder) x.atolye.folder = `${dir}/${x.atolye.folder}`; if (x.atolye?.flow) { delete x.atolye.flow.every; delete x.atolye.flow.judge } } if (Array.isArray(d.items)) d.items = d.items.map((i: string) => `${dir}/${i}`); if (d.main) d.main = `${dir}/${d.main}`; data = Buffer.from(JSON.stringify(d, null, 1)) } catch { /* bozuk dosya olduğu gibi gelir */ }
    // Gelen sohbet kendi başına iş yapmasın: oturum, zamanlı ileti, klasör ve geniş yetki taşınmaz.
    if (kind === 'chat') try { const d = JSON.parse(data.toString()); d.sessions = {}; d.carry = !!d.messages?.length; delete d.later; delete d.cwd; delete d.copy; delete d.acct; delete d.role; delete d.dirs; delete d.knows; delete d.queue; for (const m of d.messages ?? []) m.ts = Math.min(m.ts, Date.now()); if (d.permission === 'full' || d.permission === 'auto') d.permission = 'ask'; data = Buffer.from(JSON.stringify(d, null, 1)) } catch { continue }
    await fs.mkdir(dirname(f), { recursive: true }); await fs.writeFile(f, data); n++; if (f.endsWith('.html') && o.v !== undefined && o.v !== null) cardSet(`${dir}/${relative(base, f).split(sep).join('/')}`, o.v)
  }
  if (!n) throw new Error('Dosyada içerik yok'); return dir
}
