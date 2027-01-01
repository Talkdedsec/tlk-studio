import { ctl } from './os'
import { pct } from '@shared/lang'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, Circle, Eraser, ImageDown, Minus, MousePointer2, Pencil, Redo2, Box, Trash2, Type, Undo2 } from './icons'
import { baseOf, dirOf, id, mergeRows } from '@shared/canvas'
import { Broken } from './Guard'
import { api, attempt, movers, prompt, refresh, toast, useS, why } from './store'

type Kind = 'pen' | 'rect' | 'oval' | 'line' | 'arrow' | 'text'
type Point = [number, number]
interface Shape { id: string; k: Kind; p: Point[]; c: string; w: number; t?: string; pressure?: number[]; scale?: number }
const home = { x: 0, y: 0, z: 1 }
const box = ([x, y]: Point, [u, v]: Point) => ({ x: Math.min(x, u), y: Math.min(y, v), width: Math.abs(u - x), height: Math.abs(v - y) })
type Box = ReturnType<typeof box>
const pressure = (e: PointerEvent) => e.pointerType === 'pen' ? 0.25 + 1.5 * e.pressure : 1
const shift = (s: Shape, x: number, y: number): Shape => ({ ...s, p: s.p.map(([u, v]) => [u + x, v + y]) })
const COL = [['ink', 'Mürekkep'], ['#6fb1e8', 'Mavi'], ['#7ccf8a', 'Yeşil'], ['#e9b44c', 'Turuncu'], ['#f07a6a', 'Kırmızı'], ['#8f8ce6', 'Mor']], TOOLS: [Kind | 'move' | 'erase', string, typeof Pencil][] = [['move', 'Taşı', MousePointer2], ['pen', 'Kalem', Pencil], ['rect', 'Kutu', Box], ['oval', 'Daire', Circle], ['line', 'Çizgi', Minus], ['arrow', 'Ok', ArrowUpRight], ['text', 'Yazı', Type], ['erase', 'Silgi', Eraser]]
const W = 1200, H = 800
/** Sekme değişip geri gelince araç, kalem ve görünüm yerinde kalır. */
const views = new Map<string, typeof home>(), hand: { tool: Kind | 'move' | 'erase'; c: string; w: number } = { tool: 'pen', c: 'ink', w: 3 }
const Draw = ({ s, ink = 'var(--ink)', on }: { s: Shape; ink?: string; on?: (e: React.PointerEvent) => void}) => {
  const scale = s.scale ?? 1, [a, b = a] = [s.p[0], s.p.at(-1)!], c = s.c === 'ink' ? ink : s.c, q = { stroke: c, strokeWidth: s.w * scale, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  const { x, y, width: w, height: h } = box(a, b), g = Math.atan2(b[1] - a[1], b[0] - a[0]), n = (10 + s.w * 2) * scale
  const line = s.k === 'pen' ? 'M' + s.p.map((p) => p.join(' ')).join('L') + (s.p.length === 1 ? 'l0.1 0' : '') : `M${a}L${b}` + (s.k === 'arrow' ? `M${b[0] - n * Math.cos(g - 0.45)} ${b[1] - n * Math.sin(g - 0.45)}L${b}L${b[0] - n * Math.cos(g + 0.45)} ${b[1] - n * Math.sin(g + 0.45)}` : '')
  if (s.k === 'text') return <text data-id={s.id} x={a[0]} y={a[1]} fill={c} fontSize={(14 + s.w * 4) * scale} fontFamily="Segoe UI, sans-serif" onPointerDown={on}>{s.t!.split('\n').map((t, i) => <tspan key={i} x={a[0]} dy={i ? '1.3em' : 0}>{t}</tspan>)}</text>
  const body = (z: object) => (s.k === 'rect' ? <rect x={x} y={y} width={w} height={h} rx={6 * scale} {...z} /> : s.k === 'oval' ? <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} {...z} /> : <path d={line} {...z} />)
  return <g data-id={s.id} onPointerDown={on}>{on && body({ ...q, stroke: 'transparent', strokeWidth: 16 })}{s.k === 'pen' && s.pressure ? s.p.map((p, i) => <path key={i} {...q} strokeWidth={q.strokeWidth * (s.pressure![i] ?? 1)} d={`M${s.p[i - 1] ?? p}L${p}`} />) : body(q)}</g>
}
/** Geri alma adımları sekme kapansa da oturum boyunca durur; text: adımların geçerli olduğu dosya içeriği. */
const trails = new Map<string, { text: string; past: Shape[][]; next: Shape[][] }>(), writes = new Map<string, Promise<unknown>>()
movers.add((fix) => { for (const m of [views, trails, writes] as Map<string, unknown>[]) for (const [k, v] of [...m]) if (fix(k) !== k) { m.delete(k); m.set(fix(k), v) } })
/** Aynı çizim iki yerde açıksa birinde yapılan ötekinde de görünür. */
const twins = new EventTarget()
const shapesOf = (t: string): Shape[] => { const x = JSON.parse(t || '{}'); if (!Array.isArray(x.shapes ?? [])) throw new Error('Dosyanın içi bozuk'); return (x.shapes ?? []).filter((s: Shape) => s && Array.isArray(s.p) && s.p.length && s.k) }
export const Sketch = ({ path }: { path: string }) => {
  const at = useS((s) => s.edited[path]), [d, setD] = useState<Shape[] | null>(null), [tool, setTool] = useState(hand.tool), [c, setC] = useState(hand.c), [w, setW] = useState(hand.w), [now, setNow] = useState<Shape | null>(null)
  const past = useRef<Shape[][]>([]), next = useRef<Shape[][]>([]), svg = useRef<SVGSVGElement>(null)
  const [sel, select] = useState<string[]>([]), [frame, setFrame] = useState<Box>(), [area, setArea] = useState<Box>()
  const [view, setView] = useState(() => views.get(path) ?? home), [space, setSpace] = useState(false), layer = useRef<SVGGElement>(null), wiped = useRef<Point | null>(null)
  const drag = useRef<{ id: number; move: (e: PointerEvent) => void; end: () => void } | null>(null)
  const doc = useRef<Shape[]>([]), base = useRef(''), seen = useRef(''), me = useRef({}), queue = useRef<Promise<unknown>>(Promise.resolve()), [bad, setBad] = useState('')
  /** Dışarıda değişen çizim: benim kaydedilmemiş işim ve geri alma adımlarım yerinde kalır. */
  const adopt = (from: string, text: string) => { if (from === text) { base.current = text; return } const a = shapesOf(from), b = shapesOf(text); base.current = text; const mix = (l: Shape[]) => mergeRows(a, l, b); doc.current = mix(doc.current); past.current = past.current.map(mix); next.current = next.current.map(mix); if (!drag.current) setD(doc.current) }
  const stash = () => { trails.delete(path); trails.set(path, { text: base.current, past: [...past.current], next: [...next.current] }); if (trails.size > 30) trails.delete(trails.keys().next().value!) }
  // Kapanan ekranın yazması bitmeden okunmaz. Dosya bu arada dışarıda değiştiyse eski adımlar bırakılır.
  const load = () => { queue.current = Promise.all([queue.current, writes.get(path)]).then(() => api.vault.read(path)).then((t) => {
    const h = trails.get(path), first = seen.current !== path; adopt(base.current, t); seen.current = path
    if (first && h?.text === t) { if (!past.current.length) next.current = [...h.next]; past.current = [...h.past, ...past.current].slice(-60) }
    if (past.current.length || next.current.length || h?.text !== t) stash()
    setBad(''); setD((o) => (o && !first ? o : [...doc.current]))
  }).catch((e) => setBad(why(e))) }
  const ready = !!d && !bad, unit = 1 / view.z
  useEffect(() => {
    load(); const on = (e: Event) => { const x = (e as CustomEvent).detail; if (x.by !== me.current) queue.current = queue.current.then(() => adopt(base.current, x.text)).catch(() => {}) }
    twins.addEventListener(path, on); return () => twins.removeEventListener(path, on)
  }, [path, at])
  useEffect(() => { views.set(path, view) }, [view]); useEffect(() => { Object.assign(hand, { tool, c, w }) }, [tool, c, w])
  useEffect(() => { past.current = []; next.current = []; select([]); setView(views.get(path) ?? home); setNow(null); setArea(undefined); drag.current = null }, [path])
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
    queue.current = queue.current.then(async () => { const mine = JSON.stringify({ v: 1, shapes: doc.current }), from = base.current || '{"v":1,"shapes":[]}', out = await attempt(api.vault.write(path, mine, from)); if (out === undefined) return; adopt(mine, out); stash(); twins.dispatchEvent(new CustomEvent(path, { detail: { by: me.current, text: out } })) }).catch(() => {}); writes.set(path, queue.current)
  }
  const step = (from: typeof past, to: typeof past) => { const x = from.current.pop(); if (x) { to.current.push(doc.current); put(() => x, false) } }
  const focus = () => svg.current?.parentElement?.focus({ preventScroll: true })
  const paint = (x: Partial<Shape>) => { if (sel.length) put((l) => l.map((s) => (sel.includes(s.id) ? { ...s, ...x } : s))) }
  const clear = () => { const old = doc.current; if (!old.length) return; put(() => []); focus(); toast('Çizim temizlendi', { label: 'Geri al', run: () => put((l) => [...old, ...l.filter((s) => !old.some((o) => o.id === s.id))]) }) }
  const only = sel.length === 1 ? d.find((s) => s.id === sel[0] && s.k === 'text') : undefined
  const rewrite = (s: Shape) => prompt('Yazı', s.t!, 'Kaydet', (t) => { focus(); if (t && t !== s.t) put((l) => l.map((x) => (x.id === s.id ? { ...x, t } : x))) }, true)
  const pos = (e: { clientX: number; clientY: number }): [number, number] => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()); return [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100] }
  const follow = (e: React.PointerEvent, move: (p: Point, ev: PointerEvent) => void, end: () => void) => {
    svg.current!.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, move: (ev) => move(pos(ev), ev), end }
  }
  const finish = (e: React.PointerEvent) => {
    const a = drag.current
    if (a?.id === e.pointerId) { drag.current = null; a.end() }
  }
  // Hızlı silerken iki fare olayının arasındaki şekiller de silinir.
  const wipe = (e: React.PointerEvent) => {
    const to: Point = [e.clientX, e.clientY]; if (e.buttons !== 1 || drag.current) { wiped.current = to; return }
    const from = wiped.current ?? to, n = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 6)), gone = new Set<string>(); wiped.current = to
    for (let i = 0; i <= n; i++) { const x = document.elementFromPoint(from[0] + (to[0] - from[0]) * i / n, from[1] + (to[1] - from[1]) * i / n)?.closest('[data-id]'); if (x && layer.current?.contains(x)) gone.add(x.getAttribute('data-id')!) }
    if (gone.size) put((l) => l.filter((s) => !gone.has(s.id)))
  }
  const down = (e: React.PointerEvent) => {
    wiped.current = [e.clientX, e.clientY]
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
    if (tool === 'text') return prompt('Yazı', '', 'Ekle', (t) => { focus(); if (t) put((l) => [...l, { id: id(), k: 'text', p: [p], c, w, t }]) }, true)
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
    // Görünen alanın dışına taşan çizim resimde kesilmez.
    const g = layer.current!.getBBox(), out = g.x < 0 || g.y < 0 || g.x + g.width > W || g.y + g.height > H, r = out ? { x: g.x - 24, y: g.y - 24, w: g.width + 48, h: g.height + 48 } : { x: 0, y: 0, w: W, h: H }, z = Math.min(2, 8000 / Math.max(r.w, r.h))
    const q = svg.current!.cloneNode(true) as SVGSVGElement; q.querySelector('[data-ui]')?.remove(); q.setAttribute('viewBox', `${r.x} ${r.y} ${r.w} ${r.h}`); q.setAttribute('width', String(r.w * z)); q.setAttribute('height', String(r.h * z)); q.style.background = '#fff'
    const src = new XMLSerializer().serializeToString(q).replaceAll('var(--ink)', '#1d1d1b'), im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src); await im.decode()
    const k = document.createElement('canvas'); k.width = Math.round(r.w * z); k.height = Math.round(r.h * z); const x = k.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, k.width, k.height); x.drawImage(im, 0, 0, k.width, k.height)
    const b = await new Promise<Blob | null>((r) => k.toBlob(r)); if (b) { const p = await api.vault.savePicture(dirOf(path), baseOf(path) + '.png', await b.arrayBuffer()); void refresh(); toast(`${baseOf(p)} resmi kaydedildi. Sohbete sürükleyebilirsin.`) }
  }
  const key = (e: React.KeyboardEvent) => {
    const k = e.key.toLowerCase(), ctrl = ctl(e), at = e.target === e.currentTarget
    if (e.target instanceof HTMLSelectElement && !ctrl) return
    if (at && only && (k === 'enter' || k === 'f2')) { e.preventDefault(); e.stopPropagation(); return rewrite(only) }
    // Oklar seçileni kaydırır; basılı tutulunca hepsi tek geri alma adımıdır.
    const way = at && !ctrl && !e.altKey && sel.length && !drag.current && { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k]
    if (way) { const n = e.shiftKey ? 10 : 1; e.preventDefault(); e.stopPropagation(); return put((l) => l.map((s) => (sel.includes(s.id) ? shift(s, way[0] * n, way[1] * n) : s)), !e.repeat) }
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
    <div className="fbar" onPointerDown={(e) => e.stopPropagation()}>{TOOLS.map(([k, l, I]) => <button key={k} title={l} aria-pressed={tool === k} className={tool === k ? 'on' : ''} onClick={() => { setTool(k); select([]) }}><I size={14} /></button>)}<span className="gap" />{COL.map(([x, l]) => <button key={x} title={l} aria-pressed={c === x} className={`dotc ${c === x ? 'on' : ''}`} onClick={() => { setC(x); paint({ c: x }) }}><i style={{ background: x === 'ink' ? 'var(--ink)' : x }} /></button>)}<select title="Kalınlık" value={w} onChange={(e) => { setW(+e.target.value); paint({ w: +e.target.value }) }}><option value={2}>İnce</option><option value={3}>Orta</option><option value={6}>Kalın</option></select><span className="grow" /><button title="Görünümü sıfırla" style={{ width: 'auto', paddingInline: 6 }} onClick={() => setView(home)}>Sıfırla · {pct(Math.round(view.z * 100))}</button><button title="Geri al (Ctrl+Z)" disabled={!past.current.length} onClick={() => { step(past, next); focus() }}><Undo2 size={14} /></button><button title="Yinele (Ctrl+Y)" disabled={!next.current.length} onClick={() => { step(next, past); focus() }}><Redo2 size={14} /></button><button title="Resim olarak kaydet" disabled={!d.length} onClick={() => void attempt(png())}><ImageDown size={14} /></button><button title="Hepsini temizle" disabled={!d.length} onClick={clear}><Trash2 size={14} /></button></div>
    <svg ref={svg} xmlns="http://www.w3.org/2000/svg" viewBox={`${view.x} ${view.y} ${W * unit} ${H * unit}`} className={space ? '' : `t-${tool}`} style={{ cursor: space ? 'grab' : undefined }}
      onPointerDownCapture={(e) => {
        if (e.button || drag.current) return
        e.currentTarget.parentElement!.focus({ preventScroll: true })
        if (!space) return
        e.stopPropagation()
        const m = e.currentTarget.getScreenCTM()!, x = e.clientX, y = e.clientY
        follow(e, (_, ev) => setView({ ...view, x: view.x + (x - ev.clientX) / m.a, y: view.y + (y - ev.clientY) / m.d }), () => {})
      }} onPointerDown={down} onPointerMove={(e) => { if (drag.current?.id === e.pointerId) drag.current.move(e.nativeEvent); else if (tool === 'erase') wipe(e) }}
      onDoubleClick={(e) => { if (tool === 'move' && only) { e.stopPropagation(); rewrite(only) } }} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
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
