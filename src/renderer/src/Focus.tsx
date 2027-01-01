import { Bot } from './Bot'
import { Head } from './Head'
import { huesOf } from './hue'
import { bars, beside, panes, ratio, settle as arrange, without, type Cut, type Edge } from '@shared/cut'
import { useEffect, useRef, useState } from 'react'
import { Camera, Columns3, Grid2x2, LayoutDashboard, LayoutPanelLeft, MessageSquarePlus, Plus, Rows3, X } from './icons'
import type { FocusDoc, FocusView } from '@shared/types'
import { baseOf, dirOf } from '@shared/canvas'
import { answerPreview } from './util'
import { api, attempt, undoFocus, editFocus, holdChat, loadChat, loadFocus, make, snap, toast, useS } from './store'
import { Body } from './Cards'
import { Broken } from './Guard'
import { nameOf } from './names'

const VIEWS: [FocusView, string, typeof Grid2x2][] = [['tiles', 'Döşeme', Grid2x2], ['free', 'Serbest', LayoutDashboard], ['stage', 'Sahne', LayoutPanelLeft], ['strip', 'Şerit', Columns3], ['wall', 'Duvar', Rows3]]
/** Gönderilmemiş ileti, kutu kapanıp açılınca durur. */
const drafts = new Map<string, string>()
/** Tek ileti, birkaç sohbet: buradakilere ya da yeni açılanlara aynı anda gider. */
const Fan = ({ path, items, dir, add, close }: { path: string; items: string[]; dir: string; add: (l: string[]) => void; close: () => void }) => {
  const provs = useS((s) => s.providers).filter((p) => p.found), [t, setT] = useState(drafts.get(path) ?? ''), [k, setK] = useState<Record<string, number>>({}), sum = Object.values(k).reduce((a, x) => a + x, 0), [busy, setBusy] = useState(false)
  useEffect(() => { drafts.set(path, t) }, [path, t])
  const go = async (here: boolean) => { const text = t.trim(); if (!text || busy) return; setBusy(true); let l = items; if (!here) { l = []; for (const p of provs) for (let i = 0; i < (k[p.id] ?? 0); i++) { const c = await make(dir, 'chat', `${nameOf(p.id)}${k[p.id] > 1 ? ' ' + (i + 1) : ''}`, JSON.stringify({ provider: p.id })); if (c) l.push(c) } if (!l.length) return setBusy(false); add(l) } drafts.delete(path); close(); await Promise.all(l.map((p) => attempt(api.chat.send(p, text)))) }
  return <div className="fan" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}><textarea autoFocus rows={3} aria-label="Hepsine gidecek ileti" placeholder="Hepsine gidecek ileti" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation() }} /><div className="row wrapr">{provs.map((p) => <span key={p.id} className="many"><Bot id={p.id} size={18} />{nameOf(p.id)}<button aria-label={`${nameOf(p.id)} azalt`} disabled={!k[p.id]} onClick={() => setK({ ...k, [p.id]: k[p.id] - 1 })}>−</button><b>{k[p.id] ?? 0}</b><button aria-label={`${nameOf(p.id)} artır`} disabled={sum >= 12} onClick={() => setK({ ...k, [p.id]: (k[p.id] ?? 0) + 1 })}>+</button></span>)}<span className="grow" />{items.length > 0 && <button disabled={!t.trim() || busy} onClick={() => void go(true)}>Buradaki {items.length} sohbete</button>}<button className="pri" disabled={!t.trim() || !sum || busy} onClick={() => void go(false)}>{sum ? `${sum} yeni sohbetle başlat` : 'Yeni sohbet sayısı seç'}</button></div></div>
}
/** Bölünmüş görünümde kısayol yalnız son tıklanan bölmede çalışır. */
let hot: Element | null = null
addEventListener('pointerdown', (e) => { hot = (e.target as Element).closest?.('.pane') ?? hot }, true)
const mineIs = (el: Element | null) => { const p = el?.closest('.pane'), all = [...document.querySelectorAll('.pane')]; return all.length < 2 || p === (hot?.isConnected ? hot : all[0]) }
export const Focus = ({ path }: { path: string }) => {
  const bad = useS((s) => s.bad[path]), f = useS((s) => s.focus[path])
  useEffect(() => { void loadFocus(path).catch(() => {}) }, [path])
  if (!f) return bad ? <Broken path={path} why={bad} retry={() => void loadFocus(path).catch(() => {})} /> : <div className="empty">Açılıyor…</div>
  return <Board path={path} f={f} />
}
const Board = ({ path, f }: { path: string; f: FocusDoc }) => {
  const chats = useS((s) => s.chats), [peek, setPeek] = useState<string | null>(null), from = useRef<string | null>(null), box = useRef<HTMLDivElement>(null), [part, setPart] = useState<{ cols?: number[]; rows?: number[] } | null>(null), [cutNow, setCutNow] = useState<Cut | null>(null), [zone, setZone] = useState<{ i: string; e: Edge } | null>(null)
  useEffect(() => { const l = (f?.items ?? []).filter((i) => i.endsWith('.chat')).map((i) => { loadChat(i); return holdChat(i) }); return () => l.forEach((x) => x()) }, [f?.items])
  const add = (p?: string) => {
    if (!p || /^\w+:/.test(p)) return; if (f.items.includes(p)) return toast(`${baseOf(p)} zaten burada`)
    if (/\.(canvas|focus)$/.test(p) || !/\.\w+$/.test(p)) return toast('Klasör, tuval ve odak buraya eklenmez')
    editFocus(path, { items: [...f.items, p] })
  }
  const [big, setBig] = useState<string | null>(null), [fan, setFan] = useState(false), [aim, setAim] = useState(''), ask = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!box.current?.isConnected || !mineIs(box.current) || document.querySelector('.veil,.menu,.prefbox')) return; const t = e.target as HTMLElement, typing = !!t.closest?.('input,textarea,select,.term,[contenteditable]')
      if (e.key === 'Escape' && big && !typing) return setBig(null)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); return undoFocus(path) }
      const d = e.altKey && e.shiftKey && { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -C, ArrowDown: C }[e.key], me = t.closest?.<HTMLElement>('[data-tile]')?.dataset.tile
      if (d && me) { e.preventDefault(); const a = f!.items.indexOf(me), b = f!.items[a + d]; if (b) { swap(me, b); requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-tile="${CSS.escape(me)}"]`)?.focus()) } }
    }
    addEventListener('keydown', key); return () => removeEventListener('keydown', key)
  })
  const rank = (i: string) => (chats[i]?.status === 'needs' ? 0 : 1), main = f.main && f.items.includes(f.main) ? f.main : f.items[0]
  const swap = (a: string, b: string) => editFocus(path, { items: f.items.map((i) => (i === a ? b : i === b ? a : i)) })
  const drop = (i: string) => { const at = f.items.indexOf(i); editFocus(path, { items: f.items.filter((x) => x !== i) }); toast(`${baseOf(i)} odaktan çıktı`, { label: 'Geri al', run: () => { const now = useS.getState().focus[path]?.items ?? []; if (!now.includes(i)) editFocus(path, { items: now.toSpliced(at, 0, i) }) } }) }
  const n = f.items.length, C = Math.ceil(Math.sqrt(n * 1.4)) || 1, L = Math.ceil(n / C) || 1, fit = (x: number[] | undefined, k: number) => (x?.length === k ? x : Array<number>(k).fill(1)), cols = fit(part?.cols ?? f.cols, C), rows = fit(part?.rows ?? f.rows, L)
  /** İki komşu sütunun ya da satırın payını sürükleyerek değiştirir. */
  const size = (e: React.PointerEvent, how: 'cols' | 'rows', k: number) => {
    e.preventDefault(); e.stopPropagation(); const l = how === 'cols' ? cols : rows, b = box.current!.getBoundingClientRect(), all = l.reduce((a, x) => a + x, 0), full = how === 'cols' ? b.width : b.height, at = how === 'cols' ? e.clientX : e.clientY, both = l[k] + l[k + 1]; let now = l
    const m = (q: PointerEvent) => { const lo = Math.max(both * 0.18, Math.min(both / 2, ((how === 'cols' ? 280 : 160) / full) * all)), v = Math.max(lo, Math.min(both - lo, l[k] + (((how === 'cols' ? q.clientX : q.clientY) - at) / full) * all)); now = l.map((x, i) => (i === k ? v : i === k + 1 ? both - v : x)); setPart({ cols, rows, [how]: now }) }
    const u = () => { removeEventListener('pointermove', m); removeEventListener('pointerup', u); document.body.classList.remove('dragging'); setPart(null); if (now !== l) editFocus(path, { [how]: now }) }
    document.body.classList.add('dragging'); addEventListener('pointermove', m); addEventListener('pointerup', u)
  }
  const cut = f.view === 'free' ? cutNow ?? arrange(f.cut, f.items) : undefined
  const edgeOf = (e: React.DragEvent): Edge => { const b = e.currentTarget.getBoundingClientRect(), x = (e.clientX - b.x) / b.width, y = (e.clientY - b.y) / b.height, d: [Edge, number][] = [['left', x], ['right', 1 - x], ['top', y], ['bottom', 1 - y]]; return d.toSorted((a, c) => a[1] - c[1])[0][0] }
  /** Kartı başka kartın kenarına bırakınca o bölme ikiye ayrılır. */
  const land = (e: React.DragEvent, i: string) => { e.preventDefault(); e.stopPropagation(); const p = e.dataTransfer.getData('atolye') || from.current, at = edgeOf(e); setZone(null); from.current = null; if (!p || p === i || !cut || /\.(canvas|focus)$/.test(p) || !/\.\w+$/.test(p)) return; const rest = f.items.includes(p) ? without(cut, p)! : cut; editFocus(path, { items: f.items.includes(p) ? f.items : [...f.items, p], cut: beside(rest, i, p, at) }) }
  const slide = (e: React.PointerEvent, b: ReturnType<typeof bars>[number]) => {
    e.preventDefault(); const r = box.current!.getBoundingClientRect(); let now = cut!
    const m = (q: PointerEvent) => { now = ratio(cut!, b.at, b.d === 'row' ? ((q.clientX - r.x) / r.width - b.box[0]) / b.box[2] : ((q.clientY - r.y) / r.height - b.box[1]) / b.box[3]); setCutNow(now) }
    const u = () => { removeEventListener('pointermove', m); removeEventListener('pointerup', u); document.body.classList.remove('dragging'); setCutNow(null); if (now !== cut) editFocus(path, { cut: now }) }
    document.body.classList.add('dragging'); addEventListener('pointermove', m); addEventListener('pointerup', u)
  }
  const hues = huesOf(f?.items.filter((i) => i.endsWith('.chat')) ?? []), hue = (i: string) => (i.endsWith('.chat') ? { '--tint': hues[i] } : {}) as React.CSSProperties
  const tile = (i: string, cls = '', at = -1) => { const st = chats[i]?.status ?? '', col = at % C, row = Math.floor(at / C), wide = at === n - 1 && at >= 0 ? C - col : 1; return <section key={i} data-tile={i} tabIndex={-1} className={`tile ${cls} ${st} ${i.endsWith('.chat') ? 'tint' : ''} ${aim === i ? 'aim' : ''}`} style={{ ...hue(i), ...(wide > 1 ? { gridColumn: `span ${wide}` } : {}) }} onDragOver={(e) => { if (!from.current) return; e.preventDefault(); if (f.view !== 'free' && from.current !== i && aim !== i) setAim(i) }} onDragLeave={(e) => { if (aim === i && !e.currentTarget.contains(e.relatedTarget as Node)) setAim('') }} onDrop={(e) => { setAim(''); if (from.current) { e.preventDefault(); e.stopPropagation(); if (from.current !== i) swap(from.current, i); from.current = null } }}>
    <div className="head" onDoubleClick={() => setBig(big === i ? null : i)} title={big === i ? 'Küçültmek için çift tıkla ya da Esc’e bas' : 'Büyütmek için çift tıkla · Alt+Shift+ok ile taşı'} draggable onDragStart={(e) => { from.current = i; e.dataTransfer.setData('atolye', i) }} onDragEnd={() => { from.current = null; setAim('') }}><Head path={i} title={baseOf(i)} /><button className="shut" title="Odaktan çıkar" onClick={() => drop(i)}><X size={13} /></button></div><div className="body"><Body path={i} /></div>{at >= 0 && col + wide < C && <i className="split v" onPointerDown={(e) => size(e, 'cols', col)} onDoubleClick={() => editFocus(path, { cols: undefined })} />}{at >= 0 && row < L - 1 && <i className="split h" onPointerDown={(e) => size(e, 'rows', row)} onDoubleClick={() => editFocus(path, { rows: undefined })} />}</section> }
  const thumb = (i: string, go: () => void) => <button key={i} className={`thumb ${chats[i]?.status ?? ''} ${i.endsWith('.chat') ? 'tint' : ''}`} style={hue(i)} onClick={go}><b><i className={`dot ${chats[i]?.status ?? ''}`} /><em title={baseOf(i)}>{baseOf(i)}</em>{chats[i] && <small className="prov"><Bot id={chats[i].doc.provider} size={13} />{nameOf(chats[i].doc.provider)}</small>}</b><span>{answerPreview(chats[i]) || (i.endsWith('.chat') ? 'Henüz cevap yok' : 'Açmak için tıkla')}</span></button>
  const side = f.items.filter((i) => i !== main).toSorted((a, b) => rank(a) - rank(b))
  return <div className="focus" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!from.current) add(e.dataTransfer.getData('atolye')); from.current = null }}>
    <div className="fbar"><div className="seg">{VIEWS.map(([k, l, I]) => <button key={k} aria-pressed={f.view === k} className={f.view === k ? 'on' : ''} onClick={() => { setBig(null); if (f.view !== k) editFocus(path, { view: k }) }}><I size={13} /> {l}</button>)}</div><span className="grow" /><button ref={ask} aria-expanded={fan} className={fan ? 'on' : ''} title="Tek iletiyi birkaç yapay zekâya birden gönder" onClick={() => setFan(!fan)}><MessageSquarePlus size={14} /> Hepsine sor</button><button title="Resim olarak kaydet" disabled={!n} onClick={() => void snap(box.current!, baseOf(path))}><Camera size={14} /><span className="lb">Resim kaydet</span></button><button onClick={() => void make(dirOf(path), 'chat').then(add)}><Plus size={14} /> Sohbet</button><button onClick={() => void make(dirOf(path), 'md').then(add)}><Plus size={14} /> Not</button></div>
    {fan && <Fan path={path} items={f.items.filter((i) => i.endsWith('.chat'))} dir={dirOf(path)} add={(l) => editFocus(path, { items: [...f.items, ...l] })} close={() => { setFan(false); ask.current?.focus() }} />}
    {big && f.items.includes(big) ? <div className="stage" ref={box}>{tile(big, 'big')}</div> : <>
    {!n && <div className="empty">Kenar çubuğundan sohbet ve not sürükle ya da yukarıdan yenisini aç.</div>}
    {f.view === 'tiles' && <div className="tiles" ref={box} style={{ gridTemplateColumns: cols.map((x) => `minmax(0,${x}fr)`).join(' '), gridTemplateRows: rows.map((x) => `minmax(0,${x}fr)`).join(' ') }}>{f.items.map((i, k) => tile(i, '', k))}</div>}
    {f.view === 'free' && cut && <div className="free" ref={box}>{panes(cut).toSorted((a, b) => a.item.localeCompare(b.item)).map((p) => <div key={p.item} className={`cell ${zone?.i === p.item ? 'to-' + zone.e : ''}`} style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, width: `${p.w * 100}%`, height: `${p.h * 100}%` }} onDragOver={(e) => { if ((e.target as HTMLElement).closest('.composer')) return setZone(null); e.preventDefault(); const z = edgeOf(e); if (zone?.i !== p.item || zone.e !== z) setZone({ i: p.item, e: z }) }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setZone(null) }} onDropCapture={(e) => { if (!(e.target as HTMLElement).closest('.composer') && (from.current || e.dataTransfer.types.includes('atolye'))) land(e, p.item); else setZone(null) }}>{tile(p.item)}</div>)}
      {bars(cut).map((b) => <i key={b.at} className={`cutbar ${b.d}`} style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, ...(b.d === 'row' ? { height: `${b.h * 100}%` } : { width: `${b.w * 100}%` }) }} onPointerDown={(e) => slide(e, b)} onDoubleClick={() => editFocus(path, { cut: ratio(cut, b.at, 0.5) })} />)}</div>}
    {f.view === 'strip' && <div className="strip" ref={box}>{f.items.map((i) => tile(i))}</div>}
    {f.view === 'stage' && main && <div className="stage" ref={box}>{tile(main, 'big')}{side.length > 0 && <aside>{side.map((i) => thumb(i, () => editFocus(path, { main: i })))}</aside>}</div>}
    {f.view === 'wall' && <div className="wallgrid" ref={box}>{f.items.map((i) => thumb(i, () => setPeek(i)))}{peek && f.items.includes(peek) && <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) setPeek(null) }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setPeek(null) } }}>{tile(peek, 'peek')}</div>}</div>}</>}
  </div>
}
