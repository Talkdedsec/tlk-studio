import { useEffect, useMemo, useRef, useState } from 'react'
import type { CanvasNode, DiskRef, FileRow } from '@shared/types'
import { baseOf, dirOf, extOf, id, isPicture } from '@shared/canvas'
import { ChevronRight, FilePlus2, FileText, Folder as FolderIcon, FolderPlus, RotateCw, X } from './icons'
import { api, attempt, edit, fillChat, get, here, loadCanvas, loadChat, make, node, openTab, place, prompt, sure, toast, useS, type MenuItem } from './store'
import { View, dirty, fileGone, fileMoved, useDrafts } from './Files'

// Proje dosyaları: tuvaldeki dosya ve klasör kartları, dosya ağacı ve ortak sağ tık menüsü.
/** Sürüklenen proje dosyasını taşıyan veri türü. */
export const DISK = 'tlk-dosya'
export interface Ref { of: string; path: string; dir?: boolean }
export const refOf = (d: DataTransfer): Ref | null => { try { const x = JSON.parse(d.getData(DISK)); return typeof x?.of === 'string' && typeof x.path === 'string' ? x : null } catch { return null } }
export const last = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() ?? ''
const isLocal = (abs: string) => /^([A-Za-z]:[\\/]|[\\/])/.test(abs)
const absOf = async (of: string, p: string) => (await api.files.where(of, [p]))[0] ?? ''
const rootOf = (of: string) => absOf(of, '').catch(() => '')

/** Dosya eklenince, silinince ya da taşınınca açık bütün ağaçlar yenilenir. */
const trees = new Set<() => void>()
export const stir = () => trees.forEach((f) => f())

// --- tuvale koyma
const canvasNow = () => { const s = get().settings; return [s.active, s.split].find((x) => x?.endsWith('.canvas')) }
export const canPlace = () => !!canvasNow()
const SIZES = { dir: [360, 460], pic: [420, 340], file: [600, 460] } as const
/** Kartın yanında ya da bakılan yerde boş alan. */
const spot = (canvas: string, w: number, h: number, by?: string): [number, number] => {
  const ns = get().canv[canvas]!.doc.nodes.filter((n) => n.type !== 'group'), me = by ? ns.find((n) => n.id === by || n.file === by) : undefined, v = get().settings.views[canvas] ?? { x: 0, y: 0, z: 1 }
  let x = me ? me.x + me.width + 24 : (innerWidth * 0.35 - v.x) / v.z - w / 2; const y = me ? me.y : (innerHeight * 0.45 - v.y) / v.z - h / 2
  for (let i = 0; i < 200; i++) { const o = ns.find((n) => x < n.x + n.width + 20 && x + w + 20 > n.x && y < n.y + n.height + 20 && y + h + 20 > n.y); if (!o) break; x = o.x + o.width + 24 }
  return [Math.round(x), Math.round(y)]
}
interface Put { canvas?: string; x?: number; y?: number; by?: string; line?: number; /** Klasör kartından tek tıkla açılan geçici kart: sıradaki dosya da onda açılır. */ peek?: string }
/** Proje dosyasını ya da klasörünü canlı kart olarak tuvale koyar; zaten oradaysa ona gider. */
export const placeDisk = async (r: Ref, o: Put = {}) => {
  const canvas = o.canvas ?? canvasNow(); if (!canvas) return void toast('Önce bir tuval aç')
  if (!get().canv[canvas]) await loadCanvas(canvas)
  // Kök aynıysa kart tuvalin klasörüne bağlanır; sohbet silinse de çalışmayı sürdürür.
  const [a, b] = await Promise.all([rootOf(r.of), rootOf(canvas)]), of = a && a === b ? canvas : r.of
  const go = (nid: string) => useS.setState({ sel: [nid], goto: { path: nid, near: o.by ?? nid, n: Date.now() } })
  const nodes = get().canv[canvas]!.doc.nodes, old = nodes.find((n) => n.atolye?.disk?.of === of && n.atolye.disk.path === r.path)
  if (old) { node(canvas, old.id, { ...(o.x !== undefined ? { x: Math.round(o.x), y: Math.round(o.y!) } : {}), atolye: { disk: { ...(old.atolye!.disk as DiskRef), line: o.line, ...(o.peek ? {} : { peek: undefined }) } } }, o.x !== undefined); go(old.id); return old.id }
  const text = r.path || last(a), disk = { of, path: r.path, ...(r.dir ? { dir: true } : {}), ...(o.line ? { line: o.line } : {}), ...(o.peek ? { peek: o.peek } : {}) }
  const seat = o.peek ? nodes.find((n) => { const k = n.atolye?.disk; return k?.peek === o.peek && !dirty(k!.of, k!.path) }) : undefined
  if (seat) { node(canvas, seat.id, { text, atolye: { disk } }, false); go(seat.id); return seat.id }
  const [w, h] = SIZES[r.dir ? 'dir' : isPicture(r.path) ? 'pic' : 'file'], [x, y] = o.x === undefined ? spot(canvas, w, h, o.by) : [Math.round(o.x), Math.round(o.y!)], n: CanvasNode = { id: id(), type: 'text', text, x, y, width: w, height: h, atolye: { disk } }
  edit(canvas, (d) => ({ ...d, nodes: [...d.nodes, n] })); go(n.id); return n.id
}

// --- değişen dosyayı gösteren kartlar
const fixCards = async (of: string, f: (p: string) => string | null) => {
  const root = await rootOf(of), same = new Map<string, boolean>(); if (!root) return
  const ours = async (o: string) => { if (!same.has(o)) same.set(o, (await rootOf(o)) === root); return same.get(o)! }
  for (const [c, v] of Object.entries(get().canv)) {
    const hit = new Map<string, string | null>()
    for (const n of v.doc.nodes) { const k = n.atolye?.disk; if (k && (await ours(k.of)) && f(k.path) !== k.path) hit.set(n.id, f(k.path)) }
    if (hit.size) edit(c, (d) => { const dead = new Set([...hit].filter(([, p]) => p === null).map(([i]) => i)); return { ...d, nodes: d.nodes.filter((n) => !dead.has(n.id)).map((n) => (hit.has(n.id) ? { ...n, text: hit.get(n.id)!, atolye: { ...n.atolye, disk: { ...n.atolye!.disk!, path: hit.get(n.id)! } } } : n)), edges: d.edges.filter((e) => !dead.has(e.fromNode) && !dead.has(e.toNode)) } }, false)
  }
}
const under = (p: string, q: string) => q === p || q.startsWith(p + '/')
const moved = async (of: string, from: string, to: string) => { if (from === to) return; const f = (q: string) => (under(from, q) ? to + q.slice(from.length) : q); fileMoved(of, f); await fixCards(of, f); stir() }

export const renameDisk = (r: Ref) => prompt('Yeniden adlandır', last(r.path), 'Kaydet', (v) => void attempt(api.files.rename(r.of, r.path, v)).then((p) => { if (p) void moved(r.of, r.path, p) }))
export const trashDisk = (l: Ref[]) => sure(l.length > 1 ? `${l.length} öğe geri dönüşüm kutusuna taşınsın mı?` : `“${last(l[0].path)}” geri dönüşüm kutusuna taşınsın mı?`, 'Kutuya taşı', () => void (async () => {
  for (const r of l) if ((await attempt(api.files.trash(r.of, r.path).then(() => true)))) { fileGone(r.of, (p) => under(r.path, p)); await fixCards(r.of, (p) => (under(r.path, p) ? null : p)); toast(`${last(r.path)} geri dönüşüm kutusunda`) }
  stir()
})(), 'Proje klasöründen kalkar. Bilgisayarının geri dönüşüm kutusundan geri alabilirsin.')
export const moveInto = (r: Ref, dir: string) => { if (dirOf(r.path) === dir || under(r.path, dir)) return; sure(dir ? r.dir ? `“${last(r.path)}” klasörü “${last(dir)}” klasörüne taşınsın mı?` : `“${last(r.path)}” dosyası “${last(dir)}” klasörüne taşınsın mı?` : `“${last(r.path)}” ana klasöre taşınsın mı?`, 'Taşı', () => void attempt(api.files.move(r.of, r.path, dir)).then((p) => { if (p) void moved(r.of, r.path, p) })) }
const born = (of: string, dir: string, folder: boolean, canvas?: string, by?: string) => prompt(folder ? 'Klasörün adı' : 'Dosyanın adı (örnek: notlar.md)', '', 'Oluştur', (v) => void attempt(api.files.make(of, dir, v, folder)).then((p) => { if (!p) return; stir(); if (folder) toast(`“${last(p)}” klasörü oluşturuldu`); else openDisk({ of, path: p }, canvas, by) }))

export const openSide = (r: Ref, line?: number) => useS.setState({ dock: true, dockKind: 'files', file: { of: r.of, path: r.path, line } })
const openDisk = (r: Ref, canvas?: string, by?: string) => (canvas ? void placeDisk(r, { canvas, by }) : openSide(r))
/** Dosyanın adını sohbetin yazı kutusuna ekler. */
export const mention = async (chat: string, r: Ref) => {
  const [root, own, abs] = await Promise.all([rootOf(r.of), rootOf(chat), absOf(r.of, r.path)]), t = root === own ? `./${r.path}` : abs.replace(/\\/g, '/')
  return /\s/.test(t) || root !== own ? `"${t}" ` : `${t} `
}
export const toChat = async (l: Ref[]) => {
  const h = here(), p = l[0].of.endsWith('.chat') ? l[0].of : h.endsWith('.chat') ? h : await attempt(api.chat.assistant()); if (!p) return
  const t = (await Promise.all(l.map((r) => mention(p, r)))).join(''); loadChat(p); fillChat(p, t)
  if (p !== h && p !== l[0].of) useS.setState({ dock: true, dockKind: 'helper' }); else if (get().settings.active !== p && !get().settings.active?.endsWith('.canvas')) openTab(p)
  toast('Sohbete eklendi')
}
const copy = (t: string, what: string) => void api.copy(t).then(() => toast(`${what} kopyalandı`))
/** Yolu, adı ve içeriği kopyalayan alt menü. */
const copies = (abs: string, rel: string, text?: () => Promise<string | undefined>): MenuItem => ({ label: 'Yolu ya da adı kopyala', sub: [{ label: 'Tam yol', run: () => copy(abs, 'Yol') }, ...(rel ? [{ label: 'Kısa yol', run: () => copy(rel, 'Yol') }] : []), { label: 'Ad', run: () => copy(last(abs), 'Ad') }, ...(text ? [{ label: 'Dosyanın içi', run: () => void attempt(text()).then((t) => { if (t !== undefined) copy(t, 'Dosyanın içi') }) }] : [])] })
/** Menüyü, dosyanın yeri öğrenildikten sonra tıklanan noktada açar. */
export const menuAt = (e: React.MouseEvent, make: Promise<MenuItem[]>) => { e.preventDefault(); e.stopPropagation(); const { clientX: x, clientY: y } = e; void attempt(make).then((items) => { if (items?.length) useS.setState({ menu: { x, y, items } }) }) }
export const fileMenu = async (r: Ref, at: { canvas?: string; by?: string; card?: boolean; /** Delete tuşu çalışan bir satırda. */ row?: boolean } = {}): Promise<MenuItem[]> => {
  const [abs, root] = await Promise.all([absOf(r.of, r.path), rootOf(r.of)]), here_ = isLocal(abs), pic = isPicture(r.path), canvas = canvasNow(), sameRoot = !!canvas && here_ && (await rootOf(canvas)) === root
  return [
    ...(r.dir ? [] : [{ label: 'Yan panelde aç', run: () => openSide(r) }]),
    ...(at.card || !canvas ? [] : [{ label: 'Tuvale koy', run: () => void placeDisk(r, { by: at.by }) }]),
    ...(r.dir ? [] : [{ label: 'Düzenleyicide aç', run: () => void attempt(api.files.editor(r.of, r.path)) }, ...(here_ ? [{ label: 'Varsayılan programla aç', run: () => void attempt(api.files.launch(r.of, r.path)) }] : [])]),
    ...(here_ ? [{ label: r.path ? 'Dosya konumunu göster' : 'Klasörü bilgisayarda aç', run: () => void attempt(api.files.show(r.of, r.path)) }] : []),
    { sep: true, label: '' },
    ...(r.dir && here_ ? [{ label: 'Yeni dosya…', run: () => born(r.of, r.path, false, at.canvas, at.by) }, { label: 'Yeni klasör…', run: () => born(r.of, r.path, true) }] : []),
    ...(r.dir && sameRoot ? [{ label: 'Burada terminal aç', run: () => void termIn(canvas!, r.path, at.by) }] : []),
    { label: 'Sohbete ekle', run: () => void toChat([r]) }, copies(abs, r.path, r.dir || pic ? undefined : async () => (await api.files.read(r.of, r.path)).text ?? ''),
    ...(here_ && r.path ? [{ sep: true, label: '' }, { label: 'Yeniden adlandır…', hint: 'F2', run: () => renameDisk(r) }, ...(r.dir ? [] : [{ label: at.card ? 'Dosyayı çoğalt' : 'Çoğalt', run: () => void attempt(api.files.twin(r.of, r.path)).then((p) => { if (p) { stir(); toast(`${last(p)} oluşturuldu`) } }) }]), { label: at.card ? 'Dosyayı sil' : 'Sil', hint: at.row ? 'Delete' : undefined, danger: true, run: () => trashDisk([r]) }] : [])
  ]
}
const termIn = async (canvas: string, dir: string, by?: string) => { const p = await make(dirOf(canvas), 'term', dir ? last(dir) : 'Terminal', JSON.stringify({ v: 1, ...(dir ? { dir } : {}) })); if (p) { const [x, y] = spot(canvas, 560, 340, by); place(canvas, p, x, y) } }

/** Kasadaki dosyaların her yerde aynı olan satırları: konumu, programı, yolu. */
export const vaultMenu = (p: string): MenuItem[] => [
  { label: 'Dosya konumunu göster', run: () => void attempt(api.vault.reveal(p)) },
  ...(/\.(md|html|png|jpe?g|gif|webp|avif|svg)$/i.test(p) ? [{ label: 'Varsayılan programla aç', run: () => void attempt(api.vault.launch(p)) }] : []),
  { label: 'Yolu ya da adı kopyala', sub: [{ label: 'Tam yol', run: () => void attempt(api.vault.abs(p)).then((t) => t && copy(t, 'Yol')) }, { label: 'Ad', run: () => copy(extOf(p) && /\.\w+$/.test(p) ? baseOf(p) : last(p), 'Ad') }, ...(p.endsWith('.md') ? [{ label: 'Dosyanın içi', run: () => void attempt(api.vault.read(p)).then((t) => { if (t !== undefined) copy(t, 'Dosyanın içi') }) }] : [])] }
]

// --- ağaç
const MARK: Record<string, [string, string]> = { M: ['değişti', 'mod'], MM: ['değişti', 'mod'], AM: ['yeni', 'new'], '??': ['yeni', 'new'], A: ['yeni', 'new'], D: ['silindi', 'gone'] }
export interface Tree { of: string; open: (r: FileRow) => void; pin?: (r: FileRow) => void; on?: string; opened: string[]; toggle: (p: string) => void; turn: number; canvas?: string; by?: string; marks?: Map<string, string> }
/** Dosya satırında tuşlar: F2, Delete, oklar. Ağaçta, arama sonucunda ve değişenlerde aynıdır. */
export const rowKeys = (e: React.KeyboardEvent<HTMLElement>, r: Ref) => {
  if (!/^(F2|Delete|ArrowUp|ArrowDown|ArrowLeft)$/.test(e.key)) return
  e.preventDefault(); e.stopPropagation(); if (e.key === 'F2') return renameDisk(r); if (e.key === 'Delete') return trashDisk([r])
  const a = [...e.currentTarget.closest('.ftree')!.querySelectorAll<HTMLElement>('[data-file]')], i = a.indexOf(e.currentTarget)
  const to = e.key === 'ArrowLeft' ? a.find((x) => x.dataset.file === dirOf(r.path)) : e.key === 'ArrowDown' ? a[i + 1] : i ? a[i - 1] : e.currentTarget.closest('.filesdock,.folder')?.querySelector<HTMLElement>('input'); to?.focus()
}
/** Arama kutusundan aşağı ok listenin ilk satırına iner. */
export const toRows = (e: React.KeyboardEvent<HTMLElement>) => { if (e.key !== 'ArrowDown') return; e.preventDefault(); e.currentTarget.closest('.filesdock,.folder')?.querySelector<HTMLElement>('.ftree [data-file]')?.focus() }
export const Dir = ({ t, row, depth }: { t: Tree; row: FileRow; depth: number }) => {
  const on = row.dir && t.opened.includes(row.path), [l, setL] = useState<FileRow[] | null>(null), [bad, setBad] = useState(false), [over, setOver] = useState(false), me: Ref = { of: t.of, path: row.path, dir: row.dir }, mark = MARK[t.marks?.get(row.path) ?? '']
  useEffect(() => { if (!on) return; let live = true; void api.files.list(t.of, row.path).then((x) => { if (live) { setBad(false); setL((o) => (JSON.stringify(o) === JSON.stringify(x) ? o : x)) } }, () => { if (live) { setBad(true); setL([]) } }); return () => { live = false } }, [on, t.turn, t.of, row.path])
  return <><button className={`row-f ${t.on === row.path ? 'on' : ''} ${over ? 'over' : ''} ${mark?.[1] ?? ''}`} style={{ paddingLeft: 8 + depth * 13 }} title={mark ? `${row.path} (${mark[0]})` : row.path} draggable aria-expanded={row.dir ? on : undefined} data-file={row.path}
    onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData(DISK, JSON.stringify(me)); e.dataTransfer.effectAllowed = 'copyMove' }}
    onDragOver={(e) => { if (row.dir && e.dataTransfer.types.includes(DISK)) { e.preventDefault(); e.stopPropagation(); setOver(true) } }} onDragLeave={() => setOver(false)}
    onDrop={(e) => { setOver(false); const r = refOf(e.dataTransfer); if (r && r.of === t.of) { e.preventDefault(); e.stopPropagation(); moveInto(r, row.dir ? row.path : dirOf(row.path)) } }}
    onContextMenu={(e) => menuAt(e, fileMenu(me, { canvas: t.canvas, by: t.by, row: true }))}
    onKeyDown={(e) => { if (row.dir && ((e.key === 'ArrowRight' && !on) || (e.key === 'ArrowLeft' && on))) { e.preventDefault(); e.stopPropagation(); t.toggle(row.path) } else rowKeys(e, me) }}
    onClick={() => (row.dir ? t.toggle(row.path) : t.open(row))} onDoubleClick={(e) => { e.stopPropagation(); if (!row.dir) t.pin?.(row) }}>{row.dir ? <ChevronRight size={12} className={on ? 'turn' : ''} /> : <i className="gap" />}{row.dir ? <FolderIcon size={13} /> : <FileText size={13} />}<span>{dirty(t.of, row.path) ? '● ' : ''}{row.name}</span></button>
    {on && l?.map((r) => <Dir key={r.path} t={t} row={r} depth={depth + 1} />)}{on && l && !l.length && <div className="none" style={{ paddingLeft: 38 + depth * 13 }}>{bad ? 'Bu klasör açılamadı' : 'Boş'}</div>}</>
}
/** Ağaçların ortak saati: pencere öne gelince, bir sohbet işini bitirince ve bakılırken birkaç saniyede bir. */
export const useTurn = () => {
  const [n, set] = useState(0), busy = useS((s) => Object.values(s.chats).filter((c) => c.status === 'working').length)
  useEffect(() => { const f = () => set((x) => x + 1), quiet = () => { if (!document.hidden) f() }; trees.add(f); addEventListener('focus', f); const t = setInterval(quiet, 6000); return () => { trees.delete(f); removeEventListener('focus', f); clearInterval(t) } }, [])
  return n + busy * 1e6
}
export const useMarks = (of: string, turn: number) => {
  const [m, set] = useState(new Map<string, string>())
  useEffect(() => { let on = true; void api.files.changes(of).then((l) => { if (on) set((o) => { const n = new Map(l.map((x) => [x.path, x.state])); return JSON.stringify([...o]) === JSON.stringify([...n]) ? o : n }) }, () => {}); return () => { on = false } }, [of, turn])
  return m
}
const Tree_ = ({ canvas, n }: { canvas: string; n: CanvasNode }) => {
  const d = n.atolye!.disk!, turn = useTurn(), marks = useMarks(d.of, turn), [l, setL] = useState<FileRow[] | null>(null), [err, setErr] = useState(''), [q, setQ] = useState(''), [hits, setHits] = useState<FileRow[] | null>(null)
  const on = useS((s) => s.canv[canvas]?.doc.nodes.find((x) => x.id === s.sel[0])?.atolye?.disk), opened = d.open ?? []
  useEffect(() => { let live = true; void api.files.list(d.of, d.path).then((x) => { if (live) { setErr(''); setL((o) => (JSON.stringify(o) === JSON.stringify(x) ? o : x)) } }, () => { if (live) setErr('Klasör bulunamadı. Silinmiş, taşınmış ya da adı değişmiş olabilir.') }); return () => { live = false } }, [d.of, d.path, turn])
  useEffect(() => { const w = q.trim(); if (!w) return setHits(null); let live = true; const t = setTimeout(() => void api.files.match(d.of, w).then((x) => { if (live) setHits(x.filter((y) => !d.path || under(d.path, y.path))) }, () => {}), 180); return () => { live = false; clearTimeout(t) } }, [q, d.of, d.path, turn])
  const t: Tree = { of: d.of, canvas, by: n.id, turn, marks, on: on?.of === d.of ? on.path : undefined, opened, toggle: (p) => node(canvas, n.id, { atolye: { disk: { ...d, open: opened.includes(p) ? opened.filter((x) => x !== p) : [...opened, p] } } }, false), open: (r) => void placeDisk({ of: d.of, path: r.path, dir: r.dir }, { canvas, by: n.id, peek: r.dir ? undefined : n.id }), pin: (r) => void placeDisk({ of: d.of, path: r.path }, { canvas, by: n.id }) }
  return <div className="folder" onContextMenu={(e) => { if (!(e.target as HTMLElement).closest('input')) menuAt(e, fileMenu({ of: d.of, path: d.path, dir: true }, { canvas, by: n.id, card: true })) }}>
    <div className="flist"><input className="grow" placeholder="Dosya adı ara" aria-label="Dosya adı ara" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { toRows(e); if (e.key === 'Escape') setQ(''); if (e.key === 'Enter' && hits?.[0]) t.open(hits[0]) }} />{q && <button title="Aramayı kapat" onClick={() => setQ('')}><X size={12} /></button>}<button title="Yeni dosya" onClick={() => born(d.of, d.path, false, canvas, n.id)}><FilePlus2 size={13} /></button><button title="Yeni klasör" onClick={() => born(d.of, d.path, true)}><FolderPlus size={13} /></button><button title="Yenile" onClick={stir}><RotateCw size={12} /></button></div>
    <div className="ftree" onDragOver={(e) => { if (e.dataTransfer.types.includes(DISK)) { e.preventDefault(); e.stopPropagation() } }} onDrop={(e) => { const r = refOf(e.dataTransfer); if (r?.of === d.of) { e.preventDefault(); e.stopPropagation(); moveInto(r, d.path) } }}>{err ? <p className="dim pad">{err}</p> : hits ? hits.length ? hits.map((r) => <Dir key={'?' + r.path} t={{ ...t, opened: r.dir ? opened : [] }} row={{ ...r, name: d.path ? r.path.slice(d.path.length + 1) : r.path }} depth={0} />) : <p className="dim pad">Bu adda dosya bulunamadı.</p> : !l ? <p className="dim pad">Açılıyor…</p> : l.length ? l.map((r) => <Dir key={r.path} t={t} row={r} depth={0} />) : <p className="dim pad">Bu klasör boş.</p>}</div>
  </div>
}
export const DiskCard = ({ canvas, n }: { canvas: string; n: CanvasNode }) => {
  const d = n.atolye!.disk!, file = useMemo(() => ({ of: d.of, path: d.path, line: d.line }), [d.of, d.path, d.line]), was = useRef(false)
  // Yazmaya başlanan geçici kart kalıcı olur.
  return d.dir ? <Tree_ canvas={canvas} n={n} /> : <View key={d.of + d.path} card file={file} close={() => {}} touched={() => { if (d.peek && !was.current) { was.current = true; node(canvas, n.id, { atolye: { disk: { ...d, peek: undefined } } }, false) } }} />
}
/** Dosya ve klasör kartının başlığı: ad, bulunduğu klasör. */
export const DiskHead = ({ n }: { n: CanvasNode }) => {
  useDrafts()
  const d = n.atolye!.disk!, name = last(d.path) || n.text || 'Klasör', up = dirOf(d.path)
  return <><span className="dicon">{d.dir ? <FolderIcon size={14} /> : <FileText size={14} />}</span><b className={d.peek ? 'slant' : ''} title={d.peek ? `${d.path} · geçici kart: sıradaki dosya da burada açılır, çift tıklarsan kalır` : d.path || name}>{dirty(d.of, d.path) ? '● ' : ''}{name}</b><span className="grow" />{up && <small className="where" title={up}><FolderIcon size={12} />{last(up)}</small>}</>
}
