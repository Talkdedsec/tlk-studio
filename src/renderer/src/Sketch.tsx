import { ctl } from './os'
import { pct } from '@shared/dil'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, Circle, Eraser, ImageDown, Minus, MousePointer2, Pencil, Redo2, Box, Trash2, Type, Undo2 } from './icons'
import { baseOf, dirOf, id, mergeRows } from '@shared/canvas'
import { Broken } from './Guard'
import { api, attempt, prompt, refresh, toast, useS, why } from './store'

type Kind = 'pen' | 'rect' | 'oval' | 'line' | 'arrow' | 'text'
type Point = [number, number]
interface Shape { id: string; k: Kind; p: Point[]; c: string; w: number; t?: string; pressure?: number[]; scale?: number }
const home = { x: 0, y: 0, z: 1 }
const box = ([x, y]: Point, [u, v]: Point) => ({ x: Math.min(x, u), y: Math.min(y, v), width: Math.abs(u - x), height: Math.abs(v - y) })
type Box = ReturnType<typeof box>
const pressure = (e: PointerEvent) => e.pointerType === 'pen' ? 0.25 + 1.5 * e.pressure : 1
const shift = (s: Shape, x: number, y: number): Shape => ({ ...s, p: s.p.map(([u, v]) => [u + x, v + y]) })
const COL = ['ink', '#6fb1e8', '#7ccf8a', '#e9b44c', '#f07a6a', '#8f8ce6'], TOOLS: [Kind | 'move' | 'erase', string, typeof Pencil][] = [['move', 'Taşı', MousePointer2], ['pen', 'Kalem', Pencil], ['rect', 'Kutu', Box], ['oval', 'Daire', Circle], ['line', 'Çizgi', Minus], ['arrow', 'Ok', ArrowUpRight], ['text', 'Yazı', Type], ['erase', 'Silgi', Eraser]]
const W = 1200, H = 800
const Draw = ({ s, ink = 'var(--ink)', on }: { s: Shape; ink?: string; on?: (e: React.PointerEvent) => void }) => {
  const scale = s.scale ?? 1, [a, b = a] = [s.p[0], s.p.at(-1)!], c = s.c === 'ink' ? ink : s.c, q = { stroke: c, strokeWidth: s.w * scale, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  const { x, y, width: w, height: h } = box(a, b), g = Math.atan2(b[1] - a[1], b[0] - a[0]), n = (10 + s.w * 2) * scale
  const line = s.k === 'pen' ? 'M' + s.p.map((p) => p.join(' ')).join('L') + (s.p.length === 1 ? 'l0.1 0' : '') : `M${a}L${b}` + (s.k === 'arrow' ? `M${b[0] - n * Math.cos(g - 0.45)} ${b[1] - n * Math.sin(g - 0.45)}L${b}L${b[0] - n * Math.cos(g + 0.45)} ${b[1] - n * Math.sin(g + 0.45)}` : '')
  if (s.k === 'text') return <text x={a[0]} y={a[1]} fill={c} fontSize={(14 + s.w * 4) * scale} fontFamily="Segoe UI, sans-serif" onPointerDown={on}>{s.t!.split('\n').map((t, i) => <tspan key={i} x={a[0]} dy={i ? '1.3em' : 0}>{t}</tspan>)}</text>
  const body = (z: object) => (s.k === 'rect' ? <rect x={x} y={y} width={w} height={h} rx={6 * scale} {...z} /> : s.k === 'oval' ? <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} {...z} /> : <path d={line} {...z} />)
  return <g onPointerDown={on}>{on && body({ ...q, stroke: 'transparent', strokeWidth: 16 })}{s.k === 'pen' && s.pressure ? s.p.map((p, i) => <path key={i} {...q} strokeWidth={q.strokeWidth * (s.pressure![i] ?? 1)} d={`M${s.p[i - 1] ?? p}L${p}`} />) : body(q)}</g>
}
/** Aynı çizim iki yerde açıksa birinde yapılan ötekinde de görünür. */
const twins = new EventTarget()
const shapesOf = (t: string): Shape[] => { const x = JSON.parse(t || '{}'); if (!Array.isArray(x.shapes ?? [])) throw new Error('Dosyanın içi bozuk'); return (x.shapes ?? []).filter((s: Shape) => s && Array.isArray(s.p) && s.p.length && s.k) }
export const Sketch = ({ path }: { path: string }) => {
  const at = useS((s) => s.edited[path]), [d, setD] = useState<Shape[] | null>(null), [tool, setTool] = useState<Kind | 'move' | 'erase'>('pen'), [c, setC] = useState('ink'), [w, setW] = useState(3), [now, setNow] = useState<Shape | null>(null)
  const past = useRef<Shape[][]>([]), next = useRef<Shape[][]>([]), svg = useRef<SVGSVGElement>(null)
  const [sel, select] = useState<string[]>([]), [frame, setFrame] = useState<Box>(), [area, setArea] = useState<Box>()
  const [view, setView] = useState(home), [space, setSpace] = useState(false), layer = useRef<SVGGElement>(null)
  const drag = useRef<{ id: number; move: (e: PointerEvent) => void; end: () => void } | null>(null)
  const doc = useRef<Shape[]>([]), base = useRef(''), me = useRef({}), queue = useRef<Promise<unknown>>(Promise.resolve()), [bad, setBad] = useState('')
  /** Dışarıda değişen çizim: benim kaydedilmemiş işim ve geri alma adımlarım yerinde kalır. */
  const adopt = (from: string, text: string) => { base.current = text; if (from === text) return; const a = shapesOf(from), b = shapesOf(text), mix = (l: Shape[]) => mergeRows(a, l, b); doc.current = mix(doc.current); past.current = past.current.map(mix); next.current = next.current.map(mix); if (!drag.current) setD(doc.current) }
  const load = () => { queue.current = queue.current.then(() => api.vault.read(path)).then((t) => { adopt(base.current, t); setBad(''); setD((o) => o ?? doc.current) }).catch((e) => setBad(why(e))) }
  const ready = !!d, unit = 1 / view.z
  useEffect(() => {
    load(); const on = (e: Event) => { const x = (e as CustomEvent).detail; if (x.by !== me.current) queue.current = queue.current.then(() => adopt(base.current, x.text)).catch(() => {}) }
    twins.addEventListener(path, on); return () => twins.removeEventListener(path, on)
  }, [path, at])
  useEffect(() => { past.current = []; next.current = []; select([]); setView(home); setNow(null); setArea(undefined); drag.current = null }, [path])
  useEffect(() => {
    const el = svg.current
    if (!el) return
    const wheel = (e: WheelEvent) => {
      if (el.closest('.card:not(.sel)')) return
      e.preventDefault(); e.stopPropagation()
      if (drag.current) return
      const m = el.getScreenCTM()!, p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()), k = e.deltaMode === 1 ? 16 : e.deltaMode ? el.clientHeight : 1
      const z = Math.max(0.1, Math.min(16, view.z * Math.exp(-e.deltaY * k * 0.002))), r = view.z / z
      setView(e.ctrlKey ? { z, x: p.x + (view.x - p.x) * r, y: p.y + (view.y - p.y) * r } :
        { ...view, x: view.x + (e.shiftKey ? e.deltaY || e.deltaX : e.deltaX) * k / m.a, y: view.y + (e.shiftKey ? 0 : e.deltaY) * k / m.d })
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [ready, view])
  const bounds = (i: number) => (layer.current!.children[i] as SVGGraphicsElement).getBBox()
  useLayoutEffect(() => {
    let b: Box | undefined
    d?.forEach((s, i) => {
      if (!sel.includes(s.id)) return
      const { x, y, width, height } = bounds(i), pad = 5 * unit + s.w * (s.scale ?? 1) / 2
      b = box([Math.min(b?.x ?? Infinity, x - pad), Math.min(b?.y ?? Infinity, y - pad)],
        [Math.max(b ? b.x + b.width : -Infinity, x + width + pad), Math.max(b ? b.y + b.height : -Infinity, y + height + pad)])
    })
    setFrame(b)
  }, [d, sel, unit])
  if (bad) return <Broken path={path} why={bad} retry={load} />
  if (!d) return <div className="empty">Açılıyor…</div>
  const put = (f: (now: Shape[]) => Shape[], keep = true) => {
    const was = doc.current, n = (doc.current = f(was)); if (keep) { past.current = [...past.current, was].slice(-60); next.current = [] }
    select((ids) => ids.filter((x) => n.some((s) => s.id === x))); setD(n)
    queue.current = queue.current.then(async () => { const mine = JSON.stringify({ v: 1, shapes: doc.current }), from = base.current || '{"v":1,"shapes":[]}', out = await attempt(api.vault.write(path, mine, from)); if (out === undefined) return; adopt(mine, out); twins.dispatchEvent(new CustomEvent(path, { detail: { by: me.current, text: out } })) }).catch(() => {})
  }
  const step = (from: typeof past, to: typeof past) => { const x = from.current.pop(); if (x) { to.current.push(doc.current); put(() => x, false) } }
  const pos = (e: { clientX: number; clientY: number }): [number, number] => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()); return [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100] }
  const follow = (e: React.PointerEvent, move: (p: Point, ev: PointerEvent) => void, end: () => void) => {
    svg.current!.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, move: (ev) => move(pos(ev), ev), end }
  }
  const finish = (e: React.PointerEvent) => {
    const a = drag.current
    if (a?.id === e.pointerId) { drag.current = null; a.end() }
  }
  const down = (e: React.PointerEvent) => {
    if (e.button || drag.current || tool === 'erase') return
    e.stopPropagation(); const p = pos(e)
    if (tool === 'move') {
      let hits: string[] = []
      const boxes = d.map((_, i) => bounds(i))
      follow(e, (q) => {
        const r = box(p, q); setArea(r)
        hits = d.filter((_, i) => {
          const b = boxes[i]
          return r.x <= b.x + b.width && b.x <= r.x + r.width && r.y <= b.y + b.height && b.y <= r.y + r.height
        }).map((s) => s.id)
      }, () => { setArea(undefined); select(e.shiftKey ? [...sel.filter((x) => !hits.includes(x)), ...hits.filter((x) => !sel.includes(x))] : hits) })
      return
    }
    if (tool === 'text') return prompt('Yazı', '', 'Ekle', (t) => t && put((l) => [...l, { id: id(), k: 'text', p: [p], c, w, t }]), true)
    const s: Shape = { id: id(), k: tool, p: [p], c, w }
    if (tool === 'pen' && e.pointerType === 'pen') s.pressure = [pressure(e.nativeEvent)]
    setNow({ ...s })
    follow(e, (q, ev) => {
      s.p = tool === 'pen' ? [...s.p, q] : [p, q]
      if (s.pressure) s.pressure = [...s.pressure, pressure(ev)]
      setNow({ ...s })
    }, () => { setNow(null); if (s.p.length > 1 || s.k === 'pen') put((l) => [...l, s]) })
  }
  const transform = (e: React.PointerEvent, ids: string[], change: (s: Shape, p: Point) => Shape) => {
    let n = d
    follow(e, (p) => { n = d.map((s) => ids.includes(s.id) ? change(s, p) : s); setD(n) }, () => { if (n === d) return; const moved = new Map(n.filter((s) => ids.includes(s.id)).map((s) => [s.id, s])); put((l) => l.map((s) => moved.get(s.id) ?? s)) })
  }
  const pick = (s: Shape) => (e: React.PointerEvent) => {
    if (e.button || drag.current) return
    e.stopPropagation()
    if (tool === 'erase') return put((l) => l.filter((x) => x.id !== s.id))
    if (e.shiftKey && sel.includes(s.id)) return select(sel.filter((x) => x !== s.id))
    const ids = e.shiftKey ? [...sel, s.id] : sel.includes(s.id) ? sel : [s.id], [a, b] = pos(e)
    select(ids); transform(e, ids, (o, [x, y]) => shift(o, x - a, y - b))
  }
  const resize = (e: React.PointerEvent, x: number, y: number) => {
    e.stopPropagation()
    if (e.button || drag.current) return
    const [a, b] = pos(e), dx = a - x, dy = b - y
    transform(e, sel, (s, [u, v]) => {
      const k = Math.max(0.02, ((u - x) * dx + (v - y) * dy) / (dx * dx + dy * dy || 1))
      return { ...s, scale: (s.scale ?? 1) * k, p: s.p.map(([m, n]) => [x + (m - x) * k, y + (n - y) * k]) }
    })
  }
  const png = async () => {
    const q = svg.current!.cloneNode(true) as SVGSVGElement; q.querySelector('[data-ui]')?.remove(); q.setAttribute('viewBox', `0 0 ${W} ${H}`); q.setAttribute('width', String(W * 2)); q.setAttribute('height', String(H * 2)); q.style.background = '#fff'
    const src = new XMLSerializer().serializeToString(q).replaceAll('var(--ink)', '#1d1d1b'), im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src); await im.decode()
    const k = document.createElement('canvas'); k.width = W * 2; k.height = H * 2; const x = k.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, k.width, k.height); x.drawImage(im, 0, 0)
    const b = await new Promise<Blob | null>((r) => k.toBlob(r)); if (b) { const p = await api.vault.savePicture(dirOf(path), baseOf(path) + '.png', await b.arrayBuffer()); void refresh(); toast(`${baseOf(p)} resmi kaydedildi. Sohbete sürükleyebilirsin.`) }
  }
  const key = (e: React.KeyboardEvent) => {
    const k = e.key.toLowerCase(), ctrl = ctl(e)
    if (e.target instanceof HTMLSelectElement && !ctrl) return
    if (!(ctrl && ['a', 'd', 'y', 'z'].includes(k)) && k !== ' ' && !(sel.length && ['delete', 'backspace', 'escape'].includes(k))) return
    e.preventDefault(); e.stopPropagation()
    if (k === ' ') return setSpace(true)
    if (drag.current) return
    if (k === 'y') return step(next, past)
    if (k === 'z') return e.shiftKey ? step(next, past) : step(past, next)
    if (k === 'a') { setTool('move'); return select(d.map((s) => s.id)) }
    if (k === 'd') {
      const copies = d.filter((s) => sel.includes(s.id)).map((s) => ({ ...shift(s, 16, 16), id: id() }))
      if (copies.length) { put((l) => [...l, ...copies]); select(copies.map((s) => s.id)) }
      return
    }
    if (k !== 'escape') put((l) => l.filter((s) => !sel.includes(s.id)))
    select([])
  }
  const accent = '#3988ed'
  return <div className="sketch" onKeyDown={key} onKeyUp={(e) => { if (e.key === ' ') setSpace(false) }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSpace(false) }} tabIndex={-1}>
    <div className="fbar" onPointerDown={(e) => e.stopPropagation()}>{TOOLS.map(([k, l, I]) => <button key={k} title={l} className={tool === k ? 'on' : ''} onClick={() => { setTool(k); select([]) }}><I size={14} /></button>)}<span className="gap" />{COL.map((x) => <button key={x} title="Renk" className={`dotc ${c === x ? 'on' : ''}`} onClick={() => setC(x)}><i style={{ background: x === 'ink' ? 'var(--ink)' : x }} /></button>)}<select title="Kalınlık" value={w} onChange={(e) => setW(+e.target.value)}><option value={2}>İnce</option><option value={3}>Orta</option><option value={6}>Kalın</option></select><span className="grow" /><button title="Görünümü sıfırla" style={{ width: 'auto', paddingInline: 6 }} onClick={() => setView(home)}>Sıfırla · {pct(Math.round(view.z * 100))}</button><button title="Geri al" onClick={() => step(past, next)}><Undo2 size={14} /></button><button title="Yinele" onClick={() => step(next, past)}><Redo2 size={14} /></button><button title="Resim olarak kaydet" onClick={() => void attempt(png())}><ImageDown size={14} /></button><button title="Hepsini temizle" onClick={() => d.length && put(() => [])}><Trash2 size={14} /></button></div>
    <svg ref={svg} xmlns="http://www.w3.org/2000/svg" viewBox={`${view.x} ${view.y} ${W * unit} ${H * unit}`} className={space ? '' : `t-${tool}`} style={{ cursor: space ? 'grab' : undefined }}
      onPointerDownCapture={(e) => {
        if (e.button || drag.current) return
        e.currentTarget.parentElement!.focus({ preventScroll: true })
        if (!space) return
        e.stopPropagation()
        const m = e.currentTarget.getScreenCTM()!, x = e.clientX, y = e.clientY
        follow(e, (_, ev) => setView({ ...view, x: view.x + (x - ev.clientX) / m.a, y: view.y + (y - ev.clientY) / m.d }), () => {})
      }} onPointerDown={down} onPointerMove={(e) => { if (drag.current?.id === e.pointerId) drag.current.move(e.nativeEvent) }}
      onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
      <g ref={layer} style={{ cursor: 'inherit' }}>{d.map((s) => <Draw key={s.id} s={s} on={tool === 'move' || tool === 'erase' ? pick(s) : undefined} />)}</g>
      <g data-ui="">
        {now && <Draw s={now} />}
        {frame && <>
          <rect {...frame} stroke={accent} strokeWidth={unit} fill="none" pointerEvents="none" />
          {[0, 1, 2, 3].map((i) => {
            const u = i % 2, v = i >> 1, { x, y, width, height } = frame
            return <rect key={i} x={x + u * width - 5 * unit} y={y + v * height - 5 * unit} width={10 * unit} height={10 * unit} fill="white" stroke={accent} strokeWidth={unit}
              style={{ cursor: u === v ? 'nwse-resize' : 'nesw-resize' }} onPointerDown={(e) => resize(e, x + (1 - u) * width, y + (1 - v) * height)} />
          })}
        </>}
        {area && <rect {...area} fill={accent} fillOpacity={0.12} stroke={accent} strokeWidth={unit} pointerEvents="none" />}
      </g>
    </svg>
  </div>
}
