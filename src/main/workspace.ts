import { createReadStream, createWriteStream, existsSync, promises as fs, rmSync, type WriteStream } from 'fs'
import { basename, dirname, extname, join, relative, resolve, sep } from 'path'
import { createGunzip, createGzip } from 'zlib'
import { pipeline } from 'stream/promises'
import type { WorkState } from '@shared/types'
import { extOf, id } from '@shared/canvas'
import { emit } from './bus'
import { SECRET, abs, cardGet, cardSet, free, inner, root } from './vault'
/** Süren aktarım ana süreçte tutulur: ayarlar kapanıp açılınca kaldığı yerden görünür. temp: bitmeden silinecek yarım iş. */
let now: (WorkState & { ctl: AbortController; temp: string }) | null = null, told = 0
export const state = (): WorkState | null => { if (!now) return null; const { ctl, temp: _, ...s } = now; return { ...s, stop: ctl.signal.aborted } }
const tell = (all = false) => { if (!all && Date.now() - told < 200) return; told = Date.now(); emit({ type: 'workspace', state: state() }) }
export const cancel = () => { if (now) { now.ctl.abort(); tell(true) } }
/** Program kapanırken yarım kalan dosya ya da klasör bırakılmaz. */
export const drop = () => { if (!now) return; now.ctl.abort(); if (now.temp) try { rmSync(now.temp, { recursive: true, force: true }) } catch { /* klasörse sonraki açılışta silinir */ } }
/** Aynı anda tek aktarım sürer; vazgeçilince ne olduğu düz yazıyla söylenir. */
const job = async <T,>(out: boolean, f: (w: NonNullable<typeof now>) => Promise<T>) => {
  if (now) throw new Error('Önce süren aktarımın bitmesini bekle')
  const w = now = { out, n: 0, of: 0, got: 0, size: 0, ctl: new AbortController(), temp: '' }; tell(true)
  try { return await f(w) } catch (e) { if (w.ctl.signal.aborted) throw new Error(out ? 'Dışa aktarma durduruldu' : 'İçe aktarma durduruldu'); throw String((e as NodeJS.ErrnoException).code).startsWith('Z_') ? new Error('Dosyanın içi bozuk') : e } finally { now = null; tell(true) }
}
// Çalışma alanı dosyası: sıkıştırılmış, satır satır {yol, veri}. Bağlı proje klasörleri, geçici çöp ve anahtarlar girmez.
export const exportAll = (to: string) => job(true, async (w) => {
  const b = root(), part = to + '.yarim', row = (o: object) => JSON.stringify(o) + '\n'
  const walk = async function* (d: string): AsyncGenerator<{ f: string; p: string; size: number }> {
    for (const e of await fs.readdir(d, { withFileTypes: true })) {
      w.ctl.signal.throwIfAborted(); const f = join(d, e.name), p = relative(b, f).split(sep).join('/'); if (f === to || f === part || e.isSymbolicLink() || SECRET.test(e.name) || (e.name.startsWith('.') && d === b)) continue
      if (e.isDirectory()) { if (!['node_modules', '.git'].includes(e.name)) yield* walk(f); continue }
      const { size } = await fs.stat(f); if (size <= 100e6) yield { f, p, size }
    }
  }
  const rows = async function* () { yield row({ atolye: 1, ts: Date.now() }); for await (const { f, p, size } of walk(b)) { yield row({ p, d: (await fs.readFile(f)).toString('base64'), ...(p.endsWith('.html') ? { v: cardGet(p) } : {}) }); w.n++; w.got += size; tell() } }
  for await (const x of walk(b)) { w.n++; w.size += x.size; tell() }
  w.of = w.n; w.n = 0; tell(true)
  // Yarım kalan dosya bırakılmaz: önce yanına yazılır, bitince yerine konur.
  let s: WriteStream | undefined; w.temp = part
  try { s = createWriteStream(part); await pipeline(rows, createGzip(), s, { signal: w.ctl.signal }); w.ctl.signal.throwIfAborted(); await fs.rename(part, to) } catch (e) { await new Promise<void>((ok) => (!s || s.closed ? ok() : s.once('close', ok))); await fs.rm(part, { force: true, maxRetries: 5 }); throw e }
})
/** Satırları tek tek verir; sonraki satır, öncekinin yazılması bitince okunur. */
const lines = async function* (s: AsyncIterable<Buffer>) {
  let part: Buffer[] = []
  for await (let c of s) { for (let i; (i = c.indexOf(10)) >= 0; c = c.subarray(i + 1)) { yield Buffer.concat([...part, c.subarray(0, i)]).toString(); part = [] } if (c.length) part.push(c) }
  if (part.length) yield Buffer.concat(part).toString()
}
/** Windows'un başka dosyaya çevirdiği yazımlar (“x.chat::$DATA”, “x.chat.”) ve gizli adlar alınmaz. */
export const safeName = (p: string) => p.split(/[\\/]/).every((x) => x && !x.startsWith('.') && !/[:<>"|?*\x00-\x1f]|[. ]$/.test(x))
/** Var olanların üstüne yazmaz: her şey yeni bir klasöre açılır, içteki yollar o klasöre göre düzeltilir. */
export const importAll = (from: string) => job(false, async (w) => {
  // Önce gizli klasörde açılır, bitince yerine taşınır: yarım kalan hiç görünmez.
  const dir = free('', basename(from, extname(from)), ''), base = resolve(inner(), `ac-${id()}.tmp`), cards: [string, unknown][] = [], rd = createReadStream(from), gz = createGunzip(); let head = false
  // Boş dinleyici: döngü başlamadan gelen hata programı düşürmesin; döngü aynı hatayı yine verir.
  rd.on('error', (e) => gz.destroy(e)); gz.on('error', () => {}); w.temp = base
  try { w.size = (await fs.stat(from)).size; for await (const l of lines(rd.pipe(gz))) {
    w.ctl.signal.throwIfAborted(); if (!l.trim()) continue; const o = JSON.parse(l)
    if (!head) { if (o.atolye !== 1) throw new Error('Bu bir TLK Studio çalışma alanı değil'); head = true; continue }
    const f = resolve(base, String(o.p)); if (!safeName(String(o.p)) || !f.startsWith(base + sep)) continue; const kind = extOf(f)
    let data = Buffer.from(String(o.d), 'base64')
    if (kind === 'canvas' || kind === 'focus') try { const d = JSON.parse(data.toString()); for (const x of d.nodes ?? []) { if (x.file) x.file = `${dir}/${x.file}`; if (x.atolye?.folder) x.atolye.folder = `${dir}/${x.atolye.folder}`; if (x.atolye?.disk?.of) x.atolye.disk.of = `${dir}/${x.atolye.disk.of}`; if (x.atolye?.flow) { delete x.atolye.flow.every; delete x.atolye.flow.judge } } if (Array.isArray(d.items)) d.items = d.items.map((i: string) => `${dir}/${i}`); if (d.main) d.main = `${dir}/${d.main}`; data = Buffer.from(JSON.stringify(d, null, 1)) } catch { /* bozuk dosya olduğu gibi gelir */ }
    // Gelen sohbet kendi başına iş yapmasın: oturum, zamanlı ileti, klasör ve geniş yetki taşınmaz.
    if (kind === 'chat') try { const d = JSON.parse(data.toString()); d.sessions = {}; d.carry = !!d.messages?.length; delete d.later; delete d.cwd; delete d.copy; delete d.acct; delete d.role; delete d.dirs; delete d.knows; delete d.queue; for (const m of d.messages ?? []) m.ts = Math.min(m.ts, Date.now()); if (d.permission === 'full' || d.permission === 'auto') d.permission = 'ask'; data = Buffer.from(JSON.stringify(d, null, 1)) } catch { continue }
    await fs.mkdir(dirname(f), { recursive: true }); await fs.writeFile(f, data); w.n++; w.got = rd.bytesRead; tell(); if (f.endsWith('.html') && o.v !== undefined && o.v !== null) { const c = `${dir}/${relative(base, f).split(sep).join('/')}`; cards.push([c, o.v]) }
  }
  if (!w.n) throw new Error('Dosyada içerik yok')
  // Yeni yazılan dosyayı virüs tarayıcısı kısa süre açık tutabilir; taşıma birkaç kez denenir.
  for (let i = 0; ; i++) try { w.ctl.signal.throwIfAborted(); if (existsSync(abs(dir))) throw new Error('Aynı adda bir klasör açıldı. Yeniden dene.'); await fs.rename(base, abs(dir)); break } catch (e) { if (i > 30 || !/^(EPERM|EBUSY|EACCES)$/.test((e as NodeJS.ErrnoException).code ?? '')) throw e; await new Promise((ok) => setTimeout(ok, 100)) }
  for (const [c, v] of cards) try { cardSet(c, v) } catch { /* kart verisiz açılır */ }
  } catch (e) { await fs.rm(base, { recursive: true, force: true, maxRetries: 5 }); throw e } finally { rd.destroy(); gz.destroy() }
  emit({ type: 'vault' }); return dir
})
