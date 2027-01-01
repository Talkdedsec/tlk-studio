import { EN } from '@shared/lang'
import { shell } from 'electron'
import { createHash } from 'crypto'
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'path'
import { promises as fs, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, renameSync, realpathSync, rmSync, statSync, watch, type FSWatcher } from 'fs'
import type { SearchHit, TrashItem, VaultEntry } from '@shared/types'
import { emptyCanvas, extOf, id, mergeText, parseCanvas, fold } from '@shared/canvas'
import { getSettings } from './settings'
import { isRemote } from './place'
import { emit } from './bus'
import { low, put } from './disk'
import * as granted from './granted'

const KEEP = 3 * 864e5
export const SHOWN = new Set(['.canvas', '.chat', '.md', '.focus', '.html', '.term', '.sketch', '.pano', '.yaris', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'])
export const HEAVY = new Set(['node_modules', '.git', '.next', 'dist', 'out', 'build', 'target', '.venv', '__pycache__', '.ssh', '.aws', '.gnupg', '.kube', '.docker'])
/** Kasada yalnız bunlar gizlenir; “build” ya da “out” adlı klasör kullanıcının kendi klasörü olabilir. */
const HIDE = new Set(['node_modules', '__pycache__'])
export const SECRET = /(^\.env|\.(pem|key|p12|pfx|jks|keystore|ppk|kdbx)$|^id_(rsa|ed25519|ecdsa)|^credentials|^auth\.json$|^\.npmrc$|^\.netrc$|^secrets?\.)/i

export const root = () => getSettings().vault
export const inner = () => join(root(), '.atolye')

/** Kasa içi yolu gerçek yola çevirir; kasa dışına çıkan her yolu reddeder. */
export const abs = (p: string) => {
  if (typeof p !== 'string' || p.includes('\0') || isAbsolute(p)) throw new Error('Geçersiz yol')
  // Windows bu yazımları başka dosyaya çevirir: “x.chat::$DATA” ve “x.chat.” aslında x.chat dosyasıdır.
  if (process.platform === 'win32' && p.split(/[\\/]/).some((x) => /[:<>"|?*\x00-\x1f]/.test(x) || (/[. ]$/.test(x) && x !== '.' && x !== '..'))) throw new Error('Geçersiz yol')
  const full = resolve(root(), p)
  const within = (b: string, f: string) => f === b || f.startsWith(b.endsWith(sep) ? b : b + sep)
  if (!within(resolve(root()), full)) throw new Error('Kasa dışına çıkılamaz')
  let up = full
  while (!existsSync(up)) { const over = dirname(up); if (over === up) throw new Error('Kasa klasörüne ulaşılamıyor. Kasanın bulunduğu disk takılı mı?'); up = over }
  if (!within(realpathSync(root()), realpathSync(up))) throw new Error('Kasa dışına çıkılamaz')
  return full
}
const rel = (f: string) => relative(root(), f).split(sep).join('/')
/** Aynı dosyanın tek yazılışı: `Is//a`, `./Is/a` ve `is/A` hep diskteki adına döner. Yoksa iki kopya açılır, biri ötekini ezer. */
export const canon = (p: string) => {
  let up = abs(p); const tail: string[] = []
  while (!existsSync(up)) { const over = dirname(up); if (over === up) throw new Error('Kasa klasörüne ulaşılamıyor. Kasanın bulunduğu disk takılı mı?'); tail.unshift(basename(up)); up = over }
  return [relative(realpathSync.native(root()), realpathSync.native(up)).split(sep).join('/'), ...tail].filter(Boolean).join('/')
}
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i
export const clean = (n: string) => bare(n).replace(RESERVED, '_$1$2')
const bare = (n: string) => n.replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 80) || 'Adsız'

// --- klasör bağlantıları (proje klasörü)
const linksFile = () => join(inner(), 'links.json')
export const links = (): Record<string, string> => { try { return JSON.parse(readFileSync(linksFile(), 'utf8')) } catch { return {} } }
/** Yazarken kapanırsa eski hali kalsın diye önce yan dosyaya yazar. */
const safe = put
const saveLinks = (l: Record<string, string>) => safe(linksFile(), JSON.stringify(l, null, 2))
export const setLink = (dir: string, target: string | null) => { dir = canon(dir); const l = links(); if (target) l[dir] = target; else delete l[dir]; saveLinks(l); emit({ type: 'vault' }) }
/** Dosyanın üstündeki en yakın bağlı klasör; yoksa kasa. */
/** Terminal kartının açılacağı yer: çalışma klasörü ya da kartta yazan alt klasörü. */
export const termDir = (p: string, dir?: unknown) => {
  const b = workdir(p); if (typeof dir !== 'string' || !dir || isRemote(b)) return b
  try { const r = realpathSync(b), f = realpathSync(resolve(r, dir)); return f.startsWith(r.endsWith(sep) ? r : r + sep) && statSync(f).isDirectory() ? f : b } catch { return b }
}
export const workdir = (p: string) => {
  const l = links()
  let d = p
  for (;;) {
    if (l[d] && (isRemote(l[d]) || existsSync(l[d]))) return l[d]
    if (!d) return root()
    d = d.includes('/') ? d.slice(0, d.lastIndexOf('/')) : ''
  }
}

let watcher: FSWatcher | null = null, tt: NodeJS.Timeout | undefined
const own = new Map<string, number>(), soon = new Map<string, NodeJS.Timeout>()
const changed = () => { clearTimeout(tt); tt = setTimeout(() => emit({ type: 'vault' }), 120) }
/** Bütün kasayı tek izleyici dinler; dosya başına kaynak harcamaz. */
export const openVault = () => {
  mkdirSync(join(inner(), 'trash'), { recursive: true })
  watcher?.close()
  for (const f of readdirSync(inner())) if (/^(w|ac)-\w+\.tmp$/.test(f)) try { rmSync(join(inner(), f), { recursive: true, force: true }) } catch { /* sonraki açılışta silinir */ }
  watcher = null
  try { watcher = watch(root(), { recursive: true }, (ev, name) => {
    if (!name) return changed()
    const p = String(name).split(sep), f = join(root(), String(name))
    if (p.some((x) => HIDE.has(x) || x.startsWith('.'))) return
    const mine = (own.get(f) ?? 0) > Date.now() - 1500
    if (ev === 'rename' && !mine) changed()
    if (mine || !SHOWN.has(extname(f).toLowerCase())) return
    clearTimeout(soon.get(f)); soon.set(f, setTimeout(() => { soon.delete(f); if (existsSync(f)) emit({ type: 'file', path: rel(f) }) }, 100))
  }); watcher.on('error', (e) => console.error('izleme', e)) } catch (e) { console.error('izleme', e) }
  void purge()
}

export const tree = async (dir = '', l = links()): Promise<VaultEntry[]> => {
  const at = abs(dir), out = await Promise.all((await fs.readdir(at, { withFileTypes: true }).catch((e) => { if (!dir) throw e; return [] })).map(async (e): Promise<VaultEntry | null> => {
    if (e.name.startsWith('.') || /^(System Volume Information|\$RECYCLE\.BIN)$/i.test(e.name) || HIDE.has(e.name) || e.isSymbolicLink()) return null
    const path = dir ? `${dir}/${e.name}` : e.name
    if (e.isDirectory()) return { path, name: e.name, dir: true, link: l[path], mtime: 0, children: await tree(path, l) }
    return SHOWN.has(extname(e.name).toLowerCase()) ? { path, name: e.name, dir: false, mtime: (await fs.stat(join(at, e.name)).catch(() => ({ mtimeMs: 0 }))).mtimeMs } : null
  }))
  return out.filter((e) => e !== null).sort((a, b) => +b.dir - +a.dir || order.compare(a.name, b.name))
}
const order = new Intl.Collator('tr', { numeric: true })

export const read = (p: string) => fs.readFile(abs(p), 'utf8')
/** Yarım yazılmış dosya kalmasın diye önce geçici dosyaya yazar. */
export const writeNow = (p: string, text: string) => {
  const f = abs(p), tmp = join(inner(), `w-${id()}.tmp`)
  if (!existsSync(f)) changed()
  own.set(f, Date.now()); try { writeFileSync(tmp, text) } catch (e) { rmSync(tmp, { force: true }); throw e }
  try { renameSync(tmp, f) } catch { writeFileSync(f, text); rmSync(tmp, { force: true }) } // dosya o an okunuyorsa üstüne taşınamaz
}
export const free = (dir: string, name: string, ext: string) => {
  const b = clean(name)
  for (let i = 1; ; i++) { const p = `${dir ? dir + '/' : ''}${b}${i > 1 ? ' ' + i : ''}${ext}`; if (!existsSync(abs(p))) return p }
}
export const create = (dir: string, name: string, ext: string, text: string) => {
  if (!SHOWN.has(ext)) throw new Error('Bu dosya türü açılamaz')
  // Yazılan yolun klasörü yoksa açılır; gizli klasör açılmaz.
  if (dir && !existsSync(abs(dir)) && !dir.split('/').some((x) => !x || x.startsWith('.'))) mkdirSync(abs(dir), { recursive: true })
  const p = free(dir, name, ext); writeNow(p, text); if (ext === '.chat') granted.note(p, JSON.parse(text)); return p
}
export const mkdir = async (dir: string, name: string) => { const p = free(dir, name, ''); await fs.mkdir(abs(p)); return p }

/** Yazan eski hali görmüşse aradaki ekleme korunur; araya başka değişiklik girdiyse o hal çöpte saklanır. */
export const merge = async (p: string, text: string, base: string) => {
  const now = await read(p).catch(() => base); if (now === base || now === text) return text
  if (/\.(canvas|sketch)$/i.test(p)) { const both = mergeText(extOf(p), base, text, now); if (both !== null) return both }
  else if (base && now.startsWith(base)) return text + now.slice(base.length)
  await keepOld(p); return text
}
const allCanvases = async () => {
  const out: string[] = []
  const walk = (es: VaultEntry[]) => es.forEach((e) => (e.dir ? walk(e.children!) : /\.(canvas|focus|pano|yaris)$/.test(e.path) && out.push(e.path)))
  walk(await tree()); return out
}
/** Taşınan dosyayı gösteren tuval ve odakları yeni yola çevirir. */
const relink = async (from: string, to: string | null) => {
  const hit: string[] = []
  const fix = (f?: string) => (f === from ? to : f?.startsWith(from + '/') ? (to === null ? null : to + f.slice(from.length)) : f)
  for (const c of await allCanvases()) {
    try {
      const raw = await read(c), d = JSON.parse(raw)
      if (Array.isArray(d.nodes)) for (const n of d.nodes) { if (n.file && fix(n.file)) n.file = fix(n.file); const k = n.atolye?.disk; if (k?.of && fix(k.of)) k.of = fix(k.of); const a = n.atolye; if (to !== null && a?.folder) a.folder = fix(a.folder); if (to !== null && Array.isArray(a?.seen)) a.seen = a.seen.map((x: string) => fix(x)) }
      for (const x of [d.tasks, d.runs]) if (Array.isArray(x)) for (const t of x) if (t?.chat && fix(t.chat)) t.chat = fix(t.chat)
      if (d.pick && fix(d.pick)) d.pick = fix(d.pick)
      if (d.main) d.main = fix(d.main) ?? undefined
      if (Array.isArray(d.items)) d.items = d.items.map((i: string) => fix(i)).filter(Boolean)
      const leaf = (x: any): any => (typeof x === 'string' ? fix(x) ?? x : x && typeof x === 'object' ? { ...x, a: leaf(x.a), b: leaf(x.b) } : x); if (d.cut) d.cut = leaf(d.cut)
      const next = JSON.stringify(d, null, 1)
      if (next !== JSON.stringify(JSON.parse(raw), null, 1)) { writeNow(c, next); hit.push(c) }
    } catch { /* bozuk dosya olduğu gibi kalır */ }
  }
  if (to === null) return hit
  const l = links(), n: Record<string, string> = {}
  for (const [k, v] of Object.entries(l)) n[fix(k) ?? k] = v
  saveLinks(n); return hit
}
/** Kartların kaydettiği veri kart dosyasından ayrı durur; kart taşınınca onunla gider. */
const dataFile = (p: string) => { abs(p); return join(inner(), 'kart', createHash('sha1').update(low(p)).digest('hex').slice(0, 20) + '.json') }
export const cardGet = (p: string) => { try { return JSON.parse(readFileSync(dataFile(p), 'utf8')) } catch { return null } }
export const cardSet = (p: string, v: unknown) => { const t = JSON.stringify(v ?? null); if (t.length > 4e6) throw new Error('Kart verisi çok büyük'); const f = dataFile(p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f + '.tmp', t); renameSync(f + '.tmp', f) }
const cardsIn = async (p: string): Promise<string[]> => (p.endsWith('.html') ? [p] : !(await fs.stat(abs(p))).isDirectory() ? [] : (await Promise.all((await tree(p)).map((e) => cardsIn(e.path)))).flat())
/** Üzerine yazılacak dosyanın eski halini çöpte saklar. */
export const keepOld = async (p: string) => { const t = { id: id(), path: p, ts: Date.now() }; await fs.copyFile(abs(p), join(inner(), 'trash', t.id)); safe(trashFile(), JSON.stringify([...trash(), t])) }
const relocate = async (from: string, to: string) => {
  const data = (await cardsIn(from)).map((c) => [c, cardGet(c)] as const).filter(([, v]) => v !== null)
  await fs.rename(abs(from), abs(to))
  for (const [c, v] of data) { const n = to + c.slice(from.length); cardSet(n, v); if (dataFile(n) !== dataFile(c)) await fs.rm(dataFile(c), { force: true }) }
  // Önce taşındığı söylenir: açık ekran yeni yola geçer, sonra tuvaller yenilenir.
  const hit = await relink(from, to)
  emit({ type: 'moved', from, to }); for (const c of hit) emit({ type: 'file', path: c }); emit({ type: 'vault' }); return to
}
export const rename = async (p: string, name: string) => {
  const ext = (await fs.stat(abs(p))).isDirectory() ? '' : extname(p), dir = p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : ''
  if (basename(p, ext) === clean(name)) return p
  const same = `${dir ? dir + '/' : ''}${clean(name)}${ext}`; if (same.toLowerCase() === p.toLowerCase() && (low('A') === 'a' || !existsSync(abs(same)))) return relocate(p, same) // yalnız harf büyüklüğü
  return relocate(p, free(dir, name, ext))
}
export const move = async (p: string, dir: string) => {
  if (dir === p || dir.startsWith(p + '/')) throw new Error('Klasör kendi içine taşınamaz')
  const cur = p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : ''
  if (cur === dir) return p
  const ext = extname(p); return relocate(p, free(dir, basename(p, ext), ext))
}

const trashFile = () => join(inner(), 'trash.json')
export const trash = (): TrashItem[] => { try { return JSON.parse(readFileSync(trashFile(), 'utf8')) } catch { return [] } }
export const remove = async (p: string) => {
  if (!p) throw new Error('Kasa silinemez')
  const t = { id: id(), path: p, ts: Date.now() }, cards = await cardsIn(p), data = Object.fromEntries(cards.map((c) => [c.slice(p.length), cardGet(c)]).filter(([, v]) => v !== null))
  await fs.rename(abs(p), join(inner(), 'trash', t.id))
  // Kartın verisi de çöpe gider; aynı adla açılan yeni kart eskisinin verisini görmez.
  if (Object.keys(data).length) writeFileSync(join(inner(), 'trash', t.id + '.veri'), JSON.stringify(data))
  for (const c of cards) await fs.rm(dataFile(c), { force: true })
  // Klasörün proje bağlantısı da çöpe gider; aynı adla açılan klasör eski projede çalışmaz.
  const l = links(), gone = Object.entries(l).filter(([k]) => k === p || k.startsWith(p + '/')); if (gone.length) { for (const [k] of gone) delete l[k]; saveLinks(l) }
  safe(trashFile(), JSON.stringify([...trash(), { ...t, ...(gone.length ? { links: Object.fromEntries(gone.map(([k, x]) => [k.slice(p.length), x])) } : {}) }])); emit({ type: 'vault' }); return t.id
}
export const restore = async (tid: string) => {
  const t = trash().find((x) => x.id === tid)
  if (!t) throw new Error('Çöpte bulunamadı')
  const ext = extname(t.path), dir = dirname(t.path) === '.' ? '' : dirname(t.path)
  await fs.mkdir(abs(dir), { recursive: true })
  const to = free(dir, basename(t.path, ext), ext)
  await fs.rename(join(inner(), 'trash', t.id), abs(to))
  if (t.links) { const l = links(); for (const [k, x] of Object.entries(t.links)) l[to + k] = x; saveLinks(l) }
  const veri = join(inner(), 'trash', t.id + '.veri')
  if (existsSync(veri)) { for (const [k, v] of Object.entries(JSON.parse(readFileSync(veri, 'utf8')))) cardSet(to + k, v); await fs.rm(veri, { force: true }) }
  safe(trashFile(), JSON.stringify(trash().filter((x) => x.id !== tid))); emit({ type: 'vault' }); return to
}
const purge = async () => {
  const old = trash().filter((t) => t.ts < Date.now() - KEEP)
  for (const t of old) for (const x of ['', '.veri']) await fs.rm(join(inner(), 'trash', t.id + x), { recursive: true, force: true })
  if (old.length) safe(trashFile(), JSON.stringify(trash().filter((t) => !old.includes(t))))
}

export const savePicture = async (dir: string, name: string, data: ArrayBuffer) => {
  const ext = extname(name).toLowerCase()
  if (!/^\.(png|jpe?g|gif|webp|svg)$/.test(ext)) throw new Error('Resim türü desteklenmiyor')
  if (data.byteLength > 64e6) throw new Error('Resim 64 MB sınırını aşıyor')
  const p = free(dir, basename(name, ext), ext); await fs.writeFile(abs(p), Buffer.from(data)); return p
}
/** Telefondan gelen dosya tuvallere karışmaz; kasanın gizli klasöründe durur. */
export const receive = async (name: string, data: Buffer) => { const safe = basename(name).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(-120), d = join(inner(), 'gelen'); await fs.mkdir(d, { recursive: true }); const f = join(d, `${Date.now().toString(36)}-${safe}`); await fs.writeFile(f, data); return f }
export const reveal = (p: string) => shell.showItemInFolder(abs(p))

/** Sohbetlerde, notlarda ve bağlı klasörlerde bütün kelimeleri içeren satırlar. */
/** talks: yalnız sohbetlerde arar. */
export const search = async (q: string, talks = false): Promise<SearchHit[]> => {
  const words = fold(q).split(/\s+/).filter(Boolean), hits: SearchHit[] = []
  if (!words.length) return hits
  const plain = !/["\\]/.test(q) // tırnaksız aramada eşleşmeyen dosya hiç çözülmez
  const has = (s: string) => { const l = fold(s); return words.every((w) => l.includes(w)) }
  const cut = (s: string) => { const i = Math.max(0, fold(s).indexOf(words[0]) - 40); return s.slice(i, i + 160).replace(/\s+/g, ' ') }
  const walk = async (es: VaultEntry[]) => {
    for (const e of es) {
      if (e.dir) { await walk(e.children!); continue }
      if (e.path.endsWith('.chat')) {
        try { const raw = await read(e.path), low = plain ? fold(raw) : ''; if (plain && !words.every((w) => low.includes(w))) continue
          let found = 0; for (const m of JSON.parse(raw).messages.toReversed()) { const s = m.parts.filter((p: { t: string }) => p.t === 'text').map((p: { text: string }) => p.text).join('\n'); if (has(s)) { hits.push({ kind: 'chat', path: e.path, msg: m.id, text: cut(s) }); if (++found > 3) break } } } catch { /* okunamayan sohbet atlanır */ }
      } else if (!talks && e.path.endsWith('.md')) { const s = await read(e.path); if (has(s)) hits.push({ kind: 'note', path: e.path, text: cut(s) }) }
    }
  }
  await walk(await tree())
  if (talks) return hits
  const until = Date.now() + 4000
  const files = async (d: string, depth: number) => {
    if (depth > 8 || hits.length > 60 || Date.now() > until) return
    for (const e of await fs.readdir(d, { withFileTypes: true }).catch(() => [])) {
      if (HEAVY.has(e.name) || SECRET.test(e.name) || e.isSymbolicLink()) continue
      const f = join(d, e.name)
      if (e.isDirectory()) { await files(f, depth + 1); continue }
      const st = await fs.stat(f).catch(() => null)
      if (!st || st.size > 1e6) continue
      const s = await fs.readFile(f, 'utf8').catch(() => '')
      if (s.includes('\0')) continue
      let n = 0
      for (const [i, line] of s.split('\n').entries()) if (has(line) && n++ < 2) hits.push({ kind: 'file', path: f, line: i + 1, text: cut(line) })
    }
  }
  for (const l of new Set(Object.values(links()))) if (!isRemote(l)) await files(l, 0)
  return hits.slice(0, 60)
}

/** Boş kasaya ilk tuvali koyar. */
export const seed = async () => { if (!(await tree()).length) create('', EN ? 'Main canvas' : 'Ana tuval', '.canvas', JSON.stringify(emptyCanvas())) }
export const canvasAt = (p: string) => parseCanvas(readFileSync(abs(p), 'utf8'))
export const canvases = async () => (await allCanvases()).filter((c) => c.endsWith('.canvas'))
