import { keyText } from './os'
import { LOC } from '@shared/dil'
import { holdWall } from './Wall'
import { loadFocus, editFocus, askColor } from './store'
import { Head } from './Head'
import { huesOf } from './hue'
import { Gallery, build } from './Layouts'
import { createPortal, flushSync } from 'react-dom'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CARDS } from '@shared/kit'
import { trim } from './pass'
import { Camera, ChartNoAxesColumn, ChevronDown, Fit, Frame, Map as MapIcon, PenTool, StickyNote, Terminal, Maximize2, MessageSquarePlus, Minus, Copy, Palette, Pause, Play, Plus, Redo2, Settings2, Square, Trash2, Undo2, LayoutGrid, X } from './icons'
import type { CanvasDoc, CanvasEdge, CanvasNode, EdgeRule, FlowConf, FlowState, Side } from '@shared/types'
import { baseOf, dirOf, extOf, fold, id, isPicture } from '@shared/canvas'
import { flowEdges, inside } from '@shared/flow'
import { api, attempt, sure, edit, fail, flat, focusOn, loadCanvas, make, mark, menu, looking, node, openTab, patchSettings, picturesIn, place, prompt, snap, SIZE, alone, removeFile, renameFile, sameKey, saveView, undo, toast, useS, type MenuItem } from './store'
import { Body, Web, askUrl, fixUrl, killTerm, termOn } from './Cards'
import { chatMenu } from './Chat'
import { ACTS, hint } from './keys'
import { Broken, Guard } from './Guard'

export const COLORS = ['#5fb8a5', '#7ccf8a', '#6fb1e8', '#5cc4d6', '#8f8ce6', '#d987a8', '#d9a653', '#dd7f64', '#a5c957', '#8996a8']
const minZ = 0.12, maxZ = 2.5, EDGE = 80
let clip: CanvasNode[] = [], clipText = ''
type V = { x: number; y: number; z: number }
const pt = (n: CanvasNode, s: Side): [number, number] => (s === 'left' ? [n.x, n.y + n.height / 2] : s === 'right' ? [n.x + n.width, n.y + n.height / 2] : s === 'top' ? [n.x + n.width / 2, n.y] : [n.x + n.width / 2, n.y + n.height])
const DIR: Record<Side, [number, number]> = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] }
const curve = (a: [number, number], s: Side, b: [number, number], t: Side) => { const k = Math.max(40, Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.4); return `M${a} C${[a[0] + DIR[s][0] * k, a[1] + DIR[s][1] * k]} ${[b[0] + DIR[t][0] * k, b[1] + DIR[t][1] * k]} ${b}` }
const near = (n: CanvasNode, x: number, y: number): Side => (['left', 'right', 'top', 'bottom'] as Side[]).toSorted((a, b) => { const p = pt(n, a), q = pt(n, b); return Math.hypot(p[0] - x, p[1] - y) - Math.hypot(q[0] - x, q[1] - y) })[0]
/** Eğrinin tam ortası; etiket çizginin üstünde durur. */
const midOf = (d: string) => { const n = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number); return n.length === 8 ? [(n[0] + 3 * n[2] + 3 * n[4] + n[6]) / 8, (n[1] + 3 * n[3] + 3 * n[5] + n[7]) / 8] : [(n[0] + n.at(-2)!) / 2, (n[1] + n.at(-1)!) / 2] }
const along = (d: string, u: number): [number, number] => { const n = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number), w = 1 - u, f = (i: number) => w * w * w * n[i] + 3 * w * w * u * n[i + 2] + 3 * w * u * u * n[i + 4] + u * u * u * n[i + 6]; return [f(0), f(1)] }
const ruleText = (r?: EdgeRule) => [{ all: 'hepsini bekle', free: 'boş olana', first: 'ilk gelen', some: `${r?.count ?? 2} tane gelince`, gather: `${r?.secs ?? 60} sn boyunca topla`, every: '' }[r?.mode ?? 'every'], r?.delay ? `${r.delay} sn sonra` : '', r?.has ? `“${r.has}” geçiyorsa` : '', r?.judge ? 'hakem evet derse' : '', r?.when ? `“${r.when}” derse` : '', r?.fail ? 'hata verirse' : '', r?.ask ? 'önce bana sor' : ''].filter(Boolean).join(' · ')

/** Yazarken yalnız kendi içinde değişir; bitince bir kez kaydedilir. Böylece her harf ayrı geri alma adımı olmaz. */
const Slow = ({ v, on, area, ...p }: { v: string | number; on: (v: string) => void; area?: boolean } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) => {
  const [t, setT] = useState(String(v)), st = useRef({ t: String(v), v: String(v), on }); st.current.on = on
  useEffect(() => { st.current.v = st.current.t = String(v); setT(String(v)) }, [v])
  const end = () => { const s = st.current; if (s.t !== s.v) { s.v = s.t; s.on(s.t) } }
  useEffect(() => end, [])
  const q = { ...p, value: t, onChange: (e: { target: { value: string } }) => { st.current.t = e.target.value; setT(e.target.value) }, onBlur: end, onKeyDown: (e: React.KeyboardEvent) => { e.stopPropagation(); if (e.key === 'Enter' && !area) end() } }
  return area ? <textarea rows={3} {...(q as object)} /> : <input {...q} />
}
const RuleBox = ({ canvas, e, close }: { canvas: string; e: CanvasEdge; close: () => void }) => {
  const r = e.atolye ?? {}, set = (p: EdgeRule) => edit(canvas, (d) => ({ ...d, edges: d.edges.map((x) => (x.id === e.id ? { ...x, atolye: { ...x.atolye, ...p } } : x)) }))
  return <div className="rulebox" onPointerDown={(x) => x.stopPropagation()}>
    <h6>Nasıl taşısın?</h6><div className="seg wrap">{([['every', 'Her cevabı'], ['free', 'Boş olana'], ['all', 'Hepsini bekle'], ['first', 'İlk gelen'], ['some', 'Birkaçı gelince'], ['gather', 'Süre boyunca topla']] as const).map(([k, l]) => <button key={k} className={(r.mode ?? 'every') === k ? 'on' : ''} onClick={() => set({ mode: k })}>{l}</button>)}</div>
    {r.mode === 'some' && <label>Kaç cevap gelince iletilsin <Slow type="number" min={1} max={20} v={r.count ?? 2} on={(x) => set({ count: Math.max(1, +x || 1) })} /></label>}{r.mode === 'gather' && <label>Cevaplar kaç saniye toplansın <Slow type="number" min={5} max={3600} v={r.secs ?? 60} on={(x) => set({ secs: Math.max(1, +x || 60) })} /></label>}
    <h6>Hangi cevapta?</h6><div className="seg wrap">{([['', 'Her zaman'], ['TAMAM', 'TAMAM'], ['DÜZELT', 'DÜZELT']] as const).map(([k, l]) => <button key={l} className={!r.fail && (r.when ?? '') === k ? 'on' : ''} onClick={() => set({ when: k || undefined, fail: undefined })}>{l}</button>)}<button className={r.fail ? 'on' : ''} title="Sohbet çöker, hakkı biter ya da komut hata verirse" onClick={() => set({ fail: true, when: undefined })}>Hata verirse</button><Slow placeholder="başka kelime" aria-label="Başka karar kelimesi" v={r.when && !['TAMAM', 'DÜZELT'].includes(r.when) ? r.when : ''} on={(x) => set({ when: x.trim() || undefined, ...(x.trim() ? { fail: undefined } : {}) })} /></div>
    <label>İçinde şu geçiyorsa <Slow v={r.has ?? ''} placeholder="isteğe bağlı" on={(x) => set({ has: x.trim() || undefined })} /></label>
    <label>Hakeme sor <Slow v={r.judge ?? ''} placeholder="Örnek: Kaynak gösterilmiş mi?" on={(x) => set({ judge: x.trim() || undefined })} /></label>
    <label>Göndermeden önce bekle <Slow type="number" min={0} max={3600} v={r.delay ?? 0} on={(x) => set({ delay: Math.max(0, +x) || undefined })} /> sn</label>
    <label><input type="checkbox" checked={!!r.ask} onChange={(x) => set({ ask: x.target.checked })} /> Göndermeden önce bana sor</label>
    <label>Geri dönen okta en çok <select value={r.tries ?? 3} onChange={(x) => set({ tries: +x.target.value })}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}<option value={0}>sınırsız</option></select> deneme</label>
    <div className="row"><button className="danger" onClick={() => { edit(canvas, (d) => ({ ...d, edges: d.edges.filter((x) => x.id !== e.id) })); close() }}>Oku sil</button><span className="grow" /><button onClick={close}>Tamam</button></div>
  </div>
}

const local = (t: number) => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 16)
const FlowSet = ({ canvas, g }: { canvas: string; g: CanvasNode }) => {
  const f = g.atolye?.flow ?? {}, set = (p: Partial<FlowConf>) => { const n = { ...f, ...p }; node(canvas, g.id, { atolye: { flow: n } }); if ('every' in p || 'at' in p || 'input' in p) void attempt(api.flow.clock(canvas, g.id, n.every, n.input)) }
  return <div className="flowbox"><label><input type="checkbox" checked={!!f.fresh} onChange={(e) => set({ fresh: e.target.checked || undefined })} /> Her çalışmada sohbetler temiz başlasın</label>
    <label><input type="checkbox" checked={!!f.mine} onChange={(e) => set({ mine: e.target.checked || undefined })} /> Elle yazdığım iletinin cevabı da oklardan geçsin</label>
    <h6>Kendiliğinden başlasın</h6><div className="seg wrap">{([['', 'Hayır'], ['hour', 'Her saat'], ['day', 'Her gün'], ['week', 'Her hafta']] as const).map(([k, l]) => <button key={l} className={(f.every ?? '') === k ? 'on' : ''} onClick={() => set(k ? { every: k, at: f.at && f.at > Date.now() ? f.at : Date.now() + 36e5 } : { every: undefined, at: undefined })}>{l}</button>)}</div>
    {f.every && <><label>İlk başlangıç <input type="datetime-local" value={local(f.at ?? Date.now())} onChange={(e) => { const t = new Date(e.target.value).getTime(); if (t) set({ at: t }) }} /></label><Slow area placeholder="Neyle başlasın? Boşsa ilk sohbetler kendi görevlerine başlar." v={f.input ?? ''} on={(input) => set({ input })} /><small>TLK Studio açıkken ya da tepsideyken çalışır.</small></>}
    <h6>Sınır</h6><div className="row"><label>En çok <Slow type="number" min={1} max={999} placeholder="∞" v={f.max ?? ''} on={(x) => set({ max: +x > 0 ? Math.min(999, Math.round(+x)) : undefined })} /> ileti</label><label>en çok <Slow type="number" min={1} max={1440} placeholder="∞" v={f.mins ?? ''} on={(x) => set({ mins: +x > 0 ? Math.min(1440, Math.round(+x)) : undefined })} /> dakika</label></div><label>en çok <Slow type="number" min={1000} step={1000} placeholder="∞" v={f.tokens ?? ''} on={(x) => set({ tokens: +x > 0 ? Math.max(1000, Math.round(+x)) : undefined })} /> token</label><small>Sınır aşılınca akış duraklar ve sürsün mü diye sana sorar.</small></div>
}
const FlowBar = ({ canvas, g, f }: { canvas: string; g: CanvasNode; f?: FlowState }) => {
  const [box, setBox] = useState<'start' | 'need' | 'log' | 'conf' | null>(null), [t, setT] = useState(''), [lines, setLines] = useState(false), n = f?.pending.length ?? 0
  const run = (how?: 'add' | 'again') => { setBox(null); void attempt(api.flow.start(canvas, g.id, t, lines, how)) }
  const going = !!f?.running && !f.paused, chief = async () => { const old = g.atolye?.flow?.chief; if (old && useS.getState().paths.has(old)) return openTab(old, true); const p = await make(dirOf(canvas), 'chat', `Şef · ${g.label ?? 'Akış'}`, JSON.stringify({ instructions: `Sen “${canvas}” tuvalindeki “${g.label}” akışının yöneticisisin. Akışı TLK Studio araçlarıyla yönet: akis_durum ile durumuna bak, akis_baslat ile başlat, akis_duraklat ile duraklat ya da sürdür, akis_durdur ile durdur, akis_ayarla ile amacını ve sınırlarını değiştir. İşi kendin yapma, akıştaki sohbetlere yaptır; takılan işi ve nedenini kullanıcıya kısa cümlelerle bildir.` })); if (p) { node(canvas, g.id, { atolye: { flow: { ...g.atolye!.flow, chief: p } } }); openTab(p, true) } }
  const settle = (p: string, a: 'keep' | 'drop' | 'back' | 'skip', x?: string) => void attempt(api.flow.settle(canvas, g.id, p, a, x))
  const words = useS((s) => s.canv[canvas])?.doc.edges ?? []
  const brief = g.atolye?.flow?.brief?.trim()
  return <div className="flowbar" onPointerDown={(e) => e.stopPropagation()}>
    <button className="brief" title={brief || 'Bu akıştaki her sohbetin bileceği amacı yaz'} onClick={() => prompt('Bu akıştaki her sohbet bunu bilsin', brief ?? '', 'Kaydet', (b) => node(canvas, g.id, { atolye: { flow: { ...g.atolye!.flow, brief: b } } }), true)}><small>Amaç</small>{brief || 'yazılmadı'}</button>
    {f?.running && !f.paused ? <button title="Durdur" onClick={() => void attempt(api.flow.stop(canvas, g.id))}><Square size={11} fill="currentColor" /></button> : <button className="go" onClick={() => setBox(box === 'start' ? null : 'start')}><Play size={11} fill="currentColor" /> Başlat</button>}
    {(f?.running || f?.paused) && <button title={f.paused ? 'Sürdür' : 'Duraklat'} onClick={() => void attempt(api.flow.pause(canvas, g.id, !f.paused))}>{f.paused ? <Play size={11} /> : <Pause size={11} />}</button>}
    {n > 0 && <button className="need" onClick={() => setBox(box === 'need' ? null : 'need')}>{`${n} iş seni bekliyor`}</button>}
    <button onClick={() => setBox(box === 'log' ? null : 'log')} title={f?.spent ? `${f.spent.toLocaleString(LOC)} token harcandı` : undefined}>{f?.paused ? 'Duraklatıldı' : f?.running ? `${f.live.length} sohbet çalışıyor` : 'Akış'}</button>
    {going && <button title="Çalışırken yeni iş ver" onClick={() => setBox(box === 'start' ? null : 'start')}><Plus size={12} /></button>}<button title="Akışı yöneten sohbeti aç" onClick={() => void chief()}>Şef</button>
    <button title="Akış ayarları" className={g.atolye?.flow?.every ? 'lit' : ''} onClick={() => setBox(box === 'conf' ? null : 'conf')}><Settings2 size={12} /></button>
    {box === 'conf' && <FlowSet canvas={canvas} g={g} />}
    {box === 'start' && <div className="flowbox"><textarea autoFocus rows={4} placeholder="Akış neyle başlasın? Boş bırakırsan ilk sohbetler kendi görevlerine başlar." value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey && !lines) { e.preventDefault(); run(going ? 'add' : undefined) } if (e.key === 'Escape') setBox(null) }} /><div className="row"><label><input type="checkbox" checked={lines} onChange={(e) => setLines(e.target.checked)} /> Her satır ayrı iş</label><span className="grow" />{going ? <><button title="Süren işleri durdurur" onClick={() => run('again')}>Baştan başlat</button><button className="pri" onClick={() => run('add')}>İşi ekle</button></> : <button className="pri" onClick={() => run()}>Başlat</button>}</div></div>}
    {box === 'need' && f && <div className="flowbox">{f.pending.map((p) => <div key={p.id} className="pend"><b>{p.why}</b>{p.text && <pre>{p.text}</pre>}<div className="row">
      {p.kind === 'route' ? [...new Set(words.filter((e) => e.fromNode === p.from && e.atolye?.when).map((e) => e.atolye!.when!))].map((w) => <button key={w} className="pri" onClick={() => settle(p.id, 'keep', w)}>{w} olarak geçir</button>) : p.kind === 'run' ? <><button className="pri" onClick={() => settle(p.id, 'keep')}>Çalıştır</button><button title="Bu komut bu klasörde bir daha sorulmaz" onClick={() => settle(p.id, 'keep', 'hep')}>Hep izin ver</button></> : (p.edge || p.to) && p.kind !== 'empty' ? <button className="pri" onClick={() => settle(p.id, 'keep')}>{p.kind === 'tries' ? 'Sürdür' : 'Geçir'}</button> : null}
      {p.kind !== 'burst' && p.kind !== 'run' && <button onClick={() => (p.kind === 'empty' ? settle(p.id, 'back') : prompt('Ne değişsin?', '', 'Geri gönder', (v) => settle(p.id, 'back', v), true))}>{p.kind === 'empty' ? 'Yeniden dene' : 'Geri gönder…'}</button>}{p.kind === 'empty' && words.some((e) => e.fromNode === p.from && ['all', 'some'].includes(e.atolye?.mode ?? '')) && <button title="Bu cevabı bekleme, gelen cevaplarla sürdür" onClick={() => settle(p.id, 'skip')}>Gelenlerle sürdür</button>}<button onClick={() => settle(p.id, 'drop')}>İşi bırak</button></div></div>)}{!n && <span className="dim">Bekleyen iş yok</span>}</div>}
    {box === 'log' && <div className="flowbox log">{f?.log.map((l, i) => <div key={i}><small>{new Date(l.ts).toLocaleTimeString(LOC)}</small> {l.text}</div>)}{!f?.log.length && <span className="dim">Sohbetleri çerçeveye koy, kenarlarındaki noktadan sürükleyip birbirine bağla, sonra başlat.</span>}</div>}
  </div>
}

// Yeni görünen kartların içi boş anlarda sırayla kurulur; gezinirken ekran takılmaz.
const jobs: (() => void)[] = []
let busy = false
const KEEP = 48 // kurulu kalan en çok kart
let gliding = false
/** Gezinirken kart ancak karede yer varsa kurulur; yoksa en çok yarım saniye bekler. */
const work = (d: IdleDeadline) => { if (gliding && !d.didTimeout && d.timeRemaining() < 5) { requestIdleCallback(work, { timeout: 500 }); return } const f = jobs.pop(); if (f) flushSync(f); if (jobs.length) requestIdleCallback(work, { timeout: 500 }); else busy = false }
const later = (f: () => void) => { jobs.push(f); if (!busy) { busy = true; requestIdleCallback(work, { timeout: 250 }) } return () => { const i = jobs.indexOf(f); if (i >= 0) jobs.splice(i, 1) } }
const Shell = memo(({ n, canvas, hue, sel, far, flow, down, link, grab }: { n: CanvasNode; canvas: string; hue?: string; sel: boolean; far: boolean; flow: boolean; down: (e: React.PointerEvent, n: CanvasNode, how: string) => void; link: (e: React.PointerEvent, n: CanvasNode, s: Side) => void; grab: (e: React.MouseEvent, n: CanvasNode) => void }) => {
  const [ready, setReady] = useState(false); useEffect(() => (ready || far ? undefined : later(() => setReady(true))), [ready, far])
  const st = useS((s) => (n.file ? s.stat[n.file] : undefined)), again = useS((s) => s.edited['web:' + n.id]), tint = n.color ?? hue, title = n.file ? baseOf(n.file) : n.url ?? n.text ?? '', bare = n.type === 'link' || isPicture(n.file ?? ''), z = n.atolye?.zoom ?? 1
  return <div className={`card ${sel ? 'sel' : ''} ${st ?? ''} ${bare ? 'bare' : ''} ${n.atolye?.opacity ? 'glassy' : ''} ${tint ? 'tint' : ''} ${n.file && extOf(n.file) === 'chat' ? 'talk' : 'plain'}`} data-node={n.id} style={{ left: n.x, top: n.y, width: n.width, height: n.height, '--tint': tint, '--see': n.atolye?.opacity } as React.CSSProperties} onPointerDown={(e) => down(e, n, 'select')} onContextMenu={(e) => { if (!(e.target as HTMLElement).closest('.body') || bare) grab(e, n) }}>
    <div className="head" onPointerDown={(e) => down(e, n, 'move')} onDoubleClick={() => n.file && void focusOn(dirOf(canvas), [n.file])}><Head path={n.file} title={title} /><button className="shut" title="Tuvalden kaldır" onPointerDown={(e) => e.stopPropagation()} onClick={() => dropNodes(canvas, [n.id])}><X size={13} /></button></div>
    {far && <div className="farname">{title}<small className={st}>{st === 'working' ? 'Çalışıyor' : st === 'needs' ? 'Seni bekliyor' : st === 'done' ? 'Bitti' : ''}</small></div>}{ready ? <div className={`body ${far ? 'off' : ''}`} style={{ zoom: z }} onPointerDown={(e) => { if (bare && !sel) down(e, n, 'move') }}><Guard card key={n.file ? sameKey(n.file) : n.url}>{n.type === 'link' ? <Web key={again} url={fixUrl(n.url ?? '')} live={sel} /> : n.type === 'text' ? <div className="md read">{n.text}</div> : <Body path={n.file!} />}</Guard></div> : !far && <div className="body" />}
    {(['right', 'bottom', 'left', 'top'] as const).map((s) => <i key={s} className={`rs ${s}`} onPointerDown={(e) => down(e, n, s)} />)}<i className="rs corner" onPointerDown={(e) => down(e, n, 'corner')} />
    {flow && (['left', 'right', 'top', 'bottom'] as Side[]).map((s) => <i key={s} className={`port ${s}`} onPointerDown={(e) => link(e, n, s)} />)}
  </div>
})

/** keep: kart başka tuvale geçiyor, terminali çalışmayı sürdürür. */
export const dropNodes = (canvas: string, ids: string[], keep = false) => {
  const c = useS.getState().canv[canvas]?.doc; if (!c) return
  const dead = new Set(ids), run = keep ? [] : c.nodes.flatMap((n) => (dead.has(n.id) && n.file && termOn(n.file) ? [n.file] : []))
  if (run.length) return sure(run.length > 1 ? `${run.length} açık terminal kapansın mı?` : `“${baseOf(run[0])}” terminali kapansın mı?`, 'Kapat ve kaldır', () => { run.forEach(killTerm); dropNodes(canvas, ids, true) }, 'İçinde çalışan komut varsa durur.')
  edit(canvas, (d) => ({ ...d, nodes: d.nodes.filter((n) => !dead.has(n.id)), edges: d.edges.filter((e) => !dead.has(e.fromNode) && !dead.has(e.toNode)) })); useS.setState({ sel: [] })
}

const MiniMap = memo(({ doc, hues, bind, look, zoom }: { doc: CanvasDoc; hues: Record<string, string>; bind: React.RefObject<((v: V, w: number, h: number) => void) | null>; look: (x: number, y: number) => void; zoom: () => void }) => {
  const stat = useS((s) => s.stat), svg = useRef<SVGSVGElement>(null), win = useRef<SVGRectElement>(null), pct = useRef<HTMLButtonElement>(null)
  const b = useMemo(() => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const n of doc.nodes) { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.width); y1 = Math.max(y1, n.y + n.height) } return { x0, y0, x1, y1 } }, [doc.nodes])
  bind.current = (v, w, h) => { if (!svg.current) return; const L = -v.x / v.z, T = -v.y / v.z, W = w / v.z, H = h / v.z, x = Math.min(L, b.x0), y = Math.min(T, b.y0); const box = `${x} ${y} ${Math.max(L + W, b.x1) - x} ${Math.max(T + H, b.y1) - y}`; if (svg.current.getAttribute('viewBox') !== box) svg.current.setAttribute('viewBox', box); for (const [k, q] of [['x', L], ['y', T], ['width', W], ['height', H]] as const) win.current!.setAttribute(k, String(q)); const p = `%${Math.round(v.z * 100)}`; if (pct.current!.textContent !== p) pct.current!.textContent = p }
  const jump = (e: React.PointerEvent<SVGSVGElement>) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse()); look(p.x, p.y) }
  return <div className="minimap"><svg ref={svg} onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); jump(e) }} onPointerMove={(e) => { if (e.buttons & 1) jump(e) }}>{doc.nodes.map((n) => <rect key={n.id} x={n.x} y={n.y} width={n.width} height={n.height} rx={20} className={n.type === 'group' ? 'g' : (n.file && stat[n.file]) || ''} style={n.color || hues[n.file ?? ''] ? { fill: n.color ?? hues[n.file!] } : undefined} />)}<rect ref={win} className="v" vectorEffect="non-scaling-stroke" /></svg><button ref={pct} title="%100’e dön" onClick={zoom} /><button className="fold-map" title="Haritayı gizle" onClick={() => void patchSettings({ map: false })}><ChevronDown size={12} /></button></div>
})

export const Canvas = ({ path, active }: { path: string; active: boolean }) => {
  const c = useS((s) => s.canv[path]), sel = useS((s) => s.sel), flows = useS((s) => s.flows), settings = useS((s) => s.settings), goto = useS((s) => s.goto)
  const box = useRef<HTMLDivElement>(null), world = useRef<HTMLDivElement>(null), v = useRef<V>(settings.views[path] ?? { x: 60, y: 60, z: 0.9 })
  const [view, setView] = useState(v.current), [size, setSize] = useState({ w: 1200, h: 800 }), [mar, setMar] = useState<number[] | null>(null), [wire, setWire] = useState<{ d: string } | null>(null), [rule, setRule] = useState<{ id: string; x: number; y: number } | null>(null), [pal, setPal] = useState(false), [find, setFind] = useState<{ q: string; i: number } | null>(null), space = useRef(false)
  const mini = useRef<((v: V, w: number, h: number) => void) | null>(null), ground = useRef<HTMLDivElement>(null), played = useRef<string[]>([]), drawn = useRef({ x0: 0, y0: 0, x1: 0, y1: 0, pad: 0, z: 0 }), kept = useRef(new Set<string>()), dims = useRef(size); dims.current = size
  const bad = useS((s) => s.bad[path]), doc = c?.doc, live = useRef<CanvasDoc | undefined>(doc); live.current = doc
  const named = doc?.nodes.flatMap((n) => (n.file?.endsWith('.chat') ? [n.file] : [])).join('\n') ?? '', hues = useMemo(() => huesOf(named ? named.split('\n') : []), [named])
  useEffect(() => { void loadCanvas(path).catch(() => {}); void api.flow.get(path).then((fs) => useS.setState((s) => ({ flows: { ...s.flows, ...Object.fromEntries(fs.map((f) => [f.key, f])) } }))) }, [path])
  useLayoutEffect(() => { const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height })); ro.observe(box.current!); return () => ro.disconnect() }, [])

  const moving = useRef(false), raf = useRef(0), rest = useRef<ReturnType<typeof setTimeout>>(undefined)
  const frame_ = useRef(0), sharp = useRef(0), mapAt = useRef(0), cell = useRef(0)
  /** Ekrana yazılan tek yer: kare başına bir kez çalışır, yerleşim ya da yeniden boyama istemez. */
  const draw = useCallback(() => {
    frame_.current = 0; const n = v.current, { w, h } = dims.current, el = world.current, g = ground.current
    if (el) el.style.transform = `translate(${n.x}px,${n.y}px) scale(${n.z})`
    if (g) { const s = 24 * n.z * (n.z < 0.45 ? 4 : 1), at = (q: number) => (((q + EDGE) % s) + s) % s; if (s !== cell.current) { cell.current = s; g.style.backgroundSize = `${s}px ${s}px` } g.style.transform = `translate(${at(n.x)}px,${at(n.y)}px)` }
    const t = performance.now(); if (t - mapAt.current > 60) { mapAt.current = t; mini.current?.(n, w, h) }
  }, [])
  /** Gezinirken yalnız dünya katmanı kayar; kartlar ancak çizili alanın kenarına gelince yeniden seçilir. */
  const look = useCallback((n: V) => {
    v.current = n; const { w, h } = dims.current
    if (!moving.current) { moving.current = gliding = true; holdWall(true) }
    if (!frame_.current) frame_.current = requestAnimationFrame(draw)
    const d = drawn.current, L = -n.x / n.z, T = -n.y / n.z, m = d.pad * 0.7, out = L < d.x0 + d.pad - m || T < d.y0 + d.pad - m || L + w / n.z > d.x1 - d.pad + m || T + h / n.z > d.y1 - d.pad + m
    if (out && !raf.current) raf.current = requestAnimationFrame(() => { raf.current = 0; setView(v.current) })
    clearTimeout(rest.current); rest.current = setTimeout(() => {
      holdWall(false); moving.current = gliding = false; const q = v.current; v.current = { z: q.z, x: Math.round(q.x), y: Math.round(q.y) }; mapAt.current = 0; draw()
      // Yakınlık değiştiyse katman bir kez yeniden çizilir; yazılar keskin kalır.
      const el = world.current; if (el && sharp.current !== q.z) { sharp.current = q.z; el.style.willChange = 'auto'; requestAnimationFrame(() => requestAnimationFrame(() => { el.style.willChange = '' })) }
      setView(v.current); saveView(path, v.current)
    }, 140)
  }, [path, draw])
  useEffect(() => () => { clearTimeout(rest.current); holdWall(false); cancelAnimationFrame(raf.current); cancelAnimationFrame(frame_.current); frame_.current = 0; gliding = false; saveView(path, v.current) }, [path])
  useLayoutEffect(() => { look(v.current); draw() }, [look, draw, size, !!doc])
  const at = (e: { clientX: number; clientY: number }): [number, number] => { const r = box.current!.getBoundingClientRect(); return [(e.clientX - r.left - v.current.x) / v.current.z, (e.clientY - r.top - v.current.y) / v.current.z] }
  const zoom = (f: number, cx?: number, cy?: number) => { const o = v.current, z = Math.min(maxZ, Math.max(minZ, o.z * f)), x = cx ?? size.w / 2, y = cy ?? size.h / 2; look({ z, x: x - ((x - o.x) * z) / o.z, y: y - ((y - o.y) * z) / o.z }) }
  /** Üstte duran yan panelin kapatmadığı genişlik. */
  const room = () => { const r = box.current?.getBoundingClientRect(), d = document.querySelector('.stagearea>.dock')?.getBoundingClientRect(), w = r && d && d.left < r.right && d.right > r.left ? d.left - r.left : size.w; return w < 260 ? size.w : w }
  const fit = (ns: CanvasNode[]) => { if (!ns.length) return; const wide = room(), x0 = Math.min(...ns.map((n) => n.x)), y0 = Math.min(...ns.map((n) => n.y)), x1 = Math.max(...ns.map((n) => n.x + n.width)), y1 = Math.max(...ns.map((n) => n.y + n.height)), z = Math.max(minZ, Math.min(looking ? 2 : 1.1, (wide - 120) / (x1 - x0), (size.h - 120) / (y1 - y0))); look({ z, x: wide / 2 - ((x0 + x1) / 2) * z, y: size.h / 2 - ((y0 + y1) / 2) * z }) }
  // Ajan için resim: bütün kartlar ya da istenen kart çerçeveye sığar.
  useEffect(() => { if (looking === undefined || !doc) return; const one = looking ? doc.nodes.find((n) => [n.id, n.file, n.url, n.label].includes(looking)) : undefined; fit(one ? [one] : doc.nodes) }, [!!doc, size])
  const went = useRef(0)
  // Sohbetin yanına konan kart ekranın dışında kaldıysa ikisi birden çerçeveye alınır; kullanıcı başka yere bakıyorsa görünüm oynamaz.
  useEffect(() => {
    if (!goto || !active || went.current === goto.n) return; const l = live.current?.nodes ?? [], n = l.find((x) => x.file === goto.path); if (!n) return; went.current = goto.n
    if (!goto.near) return fit([n]); const by = l.find((x) => x.file === goto.near), o = v.current, on = (x: CanvasNode, all: boolean) => { const a = x.x * o.z + o.x, b = x.y * o.z + o.y, c = a + x.width * o.z, d = b + x.height * o.z; return all ? a >= 0 && b >= 0 && c <= room() && d <= size.h : c > 0 && d > 0 && a < size.w && b < size.h }
    if (by && on(by, false) && !on(n, true)) fit([by, n])
  }, [goto, active, doc?.nodes.length])

  useEffect(() => {
    const el = box.current!
    const wheel = (e: WheelEvent) => {
      const t = e.target as HTMLElement
      if (e.ctrlKey) { const r = el.getBoundingClientRect(); e.preventDefault(); return zoom(Math.exp(-e.deltaY * 0.0022), e.clientX - r.left, e.clientY - r.top) }
      if (t.closest('.flowbox,.rulebox,.pop')) return
      const one = useS.getState().sel, card = t.closest<HTMLElement>('.card')
      if (!moving.current && card && one.length === 1 && card.dataset.node === one[0] && !e.shiftKey) return
      e.preventDefault(); const o = v.current; look({ ...o, x: o.x - (e.shiftKey ? e.deltaY : e.deltaX), y: o.y - (e.shiftKey ? 0 : e.deltaY) })
    }
    el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel)
  }, [size, look])

  /** Basılı tutup sürükleme: hareket ve bırakma tek yerde toplanır, Esc iptal eder. */
  const drag = (e: React.PointerEvent, move: (dx: number, dy: number, e: PointerEvent) => void, end: (e: PointerEvent | null, moved: boolean) => void) => {
    const x = e.clientX, y = e.clientY; let on = false
    document.body.classList.add('dragging')
    const m = (q: PointerEvent) => { if (!on && Math.hypot(q.clientX - x, q.clientY - y) < 4) return; on = true; move((q.clientX - x) / v.current.z, (q.clientY - y) / v.current.z, q) }
    const off = () => { document.body.classList.remove('dragging'); removeEventListener('pointermove', m); removeEventListener('pointerup', u); removeEventListener('keydown', k, true) }
    const u = (q: PointerEvent) => { off(); end(q, on) }, k = (q: KeyboardEvent) => { if (q.key === 'Escape') { q.stopPropagation(); off(); end(null, on) } }
    addEventListener('pointermove', m); addEventListener('pointerup', u); addEventListener('keydown', k, true)
  }
  const pan = (e: React.PointerEvent) => { const o = v.current, z = o.z; drag(e, (dx, dy) => look({ ...o, x: o.x + dx * z, y: o.y + dy * z }), () => {}) }

  // Canlı klasör çerçevesi: klasöre yeni gelen dosya boş yere yerleşir. Yalnız öndeki tuvalde çalışır, iki pencere aynı kartı iki kez eklemez.
  const tree = useS((s) => s.tree)
  useEffect(() => {
    if (!active || alone || !doc) return
    for (const g of doc.nodes) if (g.atolye?.live && g.atolye.folder !== undefined) {
      const dir = flat(tree).find((e) => e.dir && e.path === g.atolye!.folder), seen = g.atolye.seen ?? []; if (!dir) continue
      const fresh = dir.children!.filter((e) => !e.dir && e.path !== path && !seen.includes(e.path)).slice(0, 40); if (!fresh.length) continue
      edit(path, (d) => { const me = d.nodes.find((n) => n.id === g.id); if (!me) return d; const add: CanvasNode[] = []; let box = { ...me }
        for (const e of fresh) { if (d.nodes.some((n) => n.file === e.path)) continue; const [w, h] = SIZE[extOf(e.path)] ?? [320, 240], all = [...d.nodes, ...add].filter((n) => n.type !== 'group'); let x = box.x + 30, y = box.y + 30
          for (let k = 0; k < 400; k++) { const o = all.find((n) => x < n.x + n.width + 20 && x + w + 20 > n.x && y < n.y + n.height + 20 && y + h + 20 > n.y); if (!o) break; x = o.x + o.width + 24; if (x + w > box.x + Math.max(box.width, 1400)) { x = box.x + 30; y += 60 } }
          add.push({ id: id(), type: 'file', file: e.path, x, y, width: w, height: h }); box = { ...box, width: Math.max(box.width, x + w + 30 - box.x), height: Math.max(box.height, y + h + 30 - box.y) } }
        return { ...d, nodes: [...d.nodes.map((n) => (n.id === g.id ? { ...box, atolye: { ...box.atolye, seen: [...seen, ...fresh.map((e) => e.path)] } } : n)), ...add] } }, false)
    }
  }, [tree, active, doc, path])
  /** Okun ucunu başka karta taşır. */
  const regrab = (ev: React.PointerEvent, e: CanvasEdge, end: 'from' | 'to') => {
    ev.stopPropagation(); ev.preventDefault(); const d = live.current!, A = d.nodes.find((n) => n.id === e.fromNode)!, B = d.nodes.find((n) => n.id === e.toNode)!, s = e.fromSide ?? 'right', t = e.toSide ?? 'left'
    drag(ev, (_x, _y, q) => { const p = at(q); setWire({ d: end === 'to' ? curve(pt(A, s), s, p, t) : curve(p, s, pt(B, t), t) }) }, (q, moved) => {
      setWire(null); if (!q || !moved) return; const [x, y] = at(q), n = hit(x, y), other = end === 'to' ? e.fromNode : e.toNode; if (!n || n.id === other) return
      edit(path, (z) => (z.edges.some((o) => o.id !== e.id && (end === 'to' ? o.fromNode === other && o.toNode === n.id : o.fromNode === n.id && o.toNode === other)) ? z : { ...z, edges: z.edges.map((o) => (o.id !== e.id ? o : end === 'to' ? { ...o, toNode: n.id, toSide: near(n, x, y) } : { ...o, fromNode: n.id, fromSide: near(n, x, y) })) }))
    })
  }
  const guide = useRef<HTMLDivElement>(null)
  const down = useCallback((e: React.PointerEvent, n: CanvasNode, how: string) => {
    if (e.button === 1 || space.current) return
    if (e.button !== 0) return
    e.stopPropagation(); setRule(null)
    const cur = useS.getState().sel, has = cur.includes(n.id)
    const ids = e.shiftKey ? (has ? cur.filter((x) => x !== n.id) : [...cur, n.id]) : has ? cur : [n.id]
    if (ids !== cur) useS.setState({ sel: ids })
    if (how === 'select') return
    const d = live.current!, before = d, moving = new Set(ids.includes(n.id) ? ids : [n.id])
    for (const g of d.nodes) if (g.type === 'group' && moving.has(g.id)) for (const x of d.nodes) if (inside(g, x)) moving.add(x.id)
    let marked = false; const was = new Map(before.nodes.map((o) => [o.id, o]))
    drag(e, (dx, dy, q) => {
      if (!marked) { marked = true; mark(path) }
      if (how === 'move') {
        let sx = dx, sy = dy, gx = NaN, gy = NaN
        if (!q.altKey) {
          const G = 7 / v.current.z; let bx = G, by = G
          for (const o of before.nodes) if (!moving.has(o.id)) {
            for (const [a, b] of [[n.x, o.x], [n.x + n.width, o.x + o.width], [n.x + n.width / 2, o.x + o.width / 2], [n.x, o.x + o.width + 24], [n.x + n.width, o.x - 24]]) { const k = b - a; if (Math.abs(k - dx) < bx) { bx = Math.abs(k - dx); sx = k; gx = b } }
            for (const [a, b] of [[n.y, o.y], [n.y + n.height, o.y + o.height], [n.y + n.height / 2, o.y + o.height / 2], [n.y, o.y + o.height + 24], [n.y + n.height, o.y - 24]]) { const k = b - a; if (Math.abs(k - dy) < by) { by = Math.abs(k - dy); sy = k; gy = b } }
          }
        }
        guide.current?.style.setProperty('--gx', `${gx}px`); guide.current?.style.setProperty('--gy', `${gy}px`); guide.current?.classList.toggle('vx', !isNaN(gx)); guide.current?.classList.toggle('vy', !isNaN(gy))
        edit(path, (x) => ({ ...x, nodes: x.nodes.map((o) => { const b = moving.has(o.id) && was.get(o.id); return b ? { ...o, x: Math.round(b.x + sx), y: Math.round(b.y + sy) } : o }) }), false)
      } else {
        const pic = isPicture(n.file ?? ''), minW = 160, minH = n.type === 'group' ? 120 : 90
        let { x, y, width: w, height: h } = n
        if (how === 'right' || how === 'corner') w = Math.max(minW, n.width + dx)
        if (how === 'bottom' || how === 'corner') h = Math.max(minH, n.height + dy)
        if (how === 'left') { w = Math.max(minW, n.width - dx); x = n.x + n.width - w }
        if (how === 'top') { h = Math.max(minH, n.height - dy); y = n.y + n.height - h }
        if (pic) { if (how === 'top' || how === 'bottom') w = (h * n.width) / n.height; else h = (w * n.height) / n.width }
        node(path, n.id, { x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h) }, false)
      }
    }, (q, moved) => {
      guide.current?.classList.remove('vx', 'vy')
      if (!q) { if (marked) undo(path); return }
      if (!moved && !e.shiftKey && has) useS.setState({ sel: [n.id] })
      const tab = (document.elementFromPoint(q.clientX, q.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-drop]')?.dataset.drop
      if (moved && how === 'move' && tab && tab !== path) {
        const files = before.nodes.filter((x) => moving.has(x.id) && x.file)
        undo(path)
        if (tab.endsWith('.canvas')) void loadCanvas(tab).then(() => { files.forEach((f, i) => place(tab, f.file!, 40 + i * 40, 40 + i * 40, [f.width, f.height])); dropNodes(path, files.map((f) => f.id), true); openTab(tab) }).catch(fail)
        else if (tab.endsWith('.focus')) void loadFocus(tab).then(() => { const items = useS.getState().focus[tab].items, l = files.map((f) => f.file!).filter((x) => !/\.(canvas|focus)$/.test(x) && !items.includes(x)); if (l.length) { editFocus(tab, { items: [...items, ...l] }); toast(`${l.length > 1 ? `${l.length} kart` : baseOf(l[0])} odağa eklendi`) } openTab(tab) }).catch(fail)
      }
    })
  }, [path])

  const hit = (x: number, y: number) => live.current!.nodes.findLast((n) => n.type !== 'group' && x >= n.x && x <= n.x + n.width && y >= n.y && y <= n.y + n.height)
  const link = useCallback((e: React.PointerEvent, n: CanvasNode, s: Side) => {
    e.stopPropagation(); const a = pt(n, s)
    drag(e, (_x, _y, q) => { const [x, y] = at(q), t = hit(x, y), side = t ? near(t, x, y) : (Object.keys(DIR) as Side[]).find((k) => DIR[k][0] === -DIR[s][0] && DIR[k][1] === -DIR[s][1])!; setWire({ d: curve(a, s, t && t.id !== n.id ? pt(t, side) : [x, y], side) }) }, (q, moved) => {
      setWire(null); if (!q || !moved) return
      const [x, y] = at(q), t = hit(x, y)
      const join = (to: CanvasNode) => edit(path, (d) => (d.edges.some((o) => o.fromNode === n.id && o.toNode === to.id) ? d : { ...d, edges: [...d.edges, { id: id(), fromNode: n.id, toNode: to.id, fromSide: s, toSide: near(to, x, y) }] }))
      if (t) { if (t.id !== n.id) join(t); return }
      void make(dirOf(path), 'chat').then((p) => { if (p) { const nid = place(path, p, x, y - 40); join(useS.getState().canv[path].doc.nodes.find((o) => o.id === nid)!) } })
    })
  }, [path])

  const nodesAt = (x: number, y: number) => doc?.nodes.filter((n) => n.type === 'group' && x >= n.x && x <= n.x + n.width && y >= n.y && y <= n.y + n.height).at(-1)
  const dirAt = (x: number, y: number) => nodesAt(x, y)?.atolye?.folder ?? dirOf(path)
  const add = async (kind: 'chat' | 'md' | 'term' | 'sketch', x: number, y: number) => { const p = await make(dirAt(x, y), kind); if (!p) return
    // Kart bütünüyle görünsün: sığıyorsa ekranın içine çekilir, sığmıyorsa üst sol köşesi görünür.
    const [w, h] = SIZE[extOf(p)] ?? [320, 240], { x: vx, y: vy, z } = v.current, pull = (a: number, len: number, from: number, room: number) => { const lo = (24 - from) / z, hi = (room - 24 - from) / z - len; return Math.max(lo, Math.min(a, hi)) }
    const nid = place(path, p, pull(x, w, vx, size.w - 60), pull(y, h, vy, size.h - 60)); if (kind !== 'chat') return
    let n = 0; const seek = () => { const t = box.current?.querySelector<HTMLTextAreaElement>(`[data-node="${nid}"] .composer textarea`); if (t) { const a = document.activeElement; if (!a || a === document.body || box.current?.contains(a)) t.focus({ preventScroll: true }) } else if (++n < 40) setTimeout(seek, 50) }; seek() }
  const frame = (ids: string[], x = 0, y = 0, flow = false) => {
    const ns = doc!.nodes.filter((n) => ids.includes(n.id)), g: CanvasNode = { id: id(), type: 'group', label: flow ? 'Yeni akış' : 'Çerçeve', x, y, width: flow ? 1000 : 700, height: flow ? 680 : 480, ...(flow ? { atolye: { flow: {} } } : {}) }
    if (ns.length) { g.x = Math.min(...ns.map((n) => n.x)) - 30; g.y = Math.min(...ns.map((n) => n.y)) - 30; g.width = Math.max(...ns.map((n) => n.x + n.width)) + 30 - g.x; g.height = Math.max(...ns.map((n) => n.y + n.height)) + 30 - g.y }
    edit(path, (d) => ({ ...d, nodes: [g, ...d.nodes] })); useS.setState({ sel: [g.id] })
    prompt(flow ? 'Akışın adı' : 'Çerçevenin adı', g.label!, 'Tamam', (l) => node(path, g.id, { label: l }, false))
  }
  /** Klasör tuvale bırakılınca içindekilerle bir çerçeve olur; klasöre sonradan gelen dosyalar da eklenir. */
  const folderFrame = (dir: string, x: number, y: number) => { if (doc!.nodes.some((n) => n.atolye?.live && n.atolye.folder === dir)) return void toast('Bu klasör zaten tuvalde'); edit(path, (d) => ({ ...d, nodes: [{ id: id(), type: 'group', label: baseOf(dir + '/x') && dir.split('/').at(-1), x: Math.round(x), y: Math.round(y), width: 900, height: 420, atolye: { folder: dir, live: true, seen: [] } }, ...d.nodes] })) }
  /** Tek kartın yüksekliğini içindeki yazıya göre ayarlar. */
  const snug = (n: CanvasNode) => { const el = world.current?.querySelector<HTMLElement>(`[data-node="${n.id}"]`), b = el?.querySelector<HTMLElement>('.body'); if (!el || !b) return; const im = b.querySelector('img.pic') as HTMLImageElement | null; if (im?.naturalWidth) return node(path, n.id, { height: Math.round((n.width * im.naturalHeight) / im.naturalWidth) }); const t = b.querySelector<HTMLElement>('.md.read,.msgs'); if (!t) return void toast('Bu kart sığdırılamıyor'); const was = t.style.height; const kids = [...t.children] as HTMLElement[], r = kids.length ? (kids.at(-1)!.getBoundingClientRect().bottom - kids[0].getBoundingClientRect().top) / v.current.z : t.scrollHeight; t.style.height = was; const rest = el.offsetHeight - t.getBoundingClientRect().height / v.current.z; node(path, n.id, { height: Math.round(Math.max(90, Math.min(1600, r + rest + 44))) }) }
  const context = async (ns: CanvasNode[]) => { const out: string[] = []; for (const n of ns) { const f = n.file, head = `## ${f ? baseOf(f) : n.url ?? n.label ?? 'Kart'}`; if (n.type === 'link') out.push(`${head}\n${n.url}`); else if (n.type === 'text') out.push(`${head}\n${n.text}`); else if (f?.endsWith('.chat')) { const c = await api.chat.open(f); out.push(`${head}\n${c.doc.messages.filter((m) => m.role !== 'note').slice(-6).map((m) => `${m.role === 'user' ? 'Kullanıcı' : 'Cevap'}: ${m.parts.flatMap((p) => (p.t === 'text' ? [p.text] : [])).join('\n')}`).join('\n\n')}`) } else if (f?.endsWith('.md')) out.push(`${head}\n${await api.vault.read(f)}`); else if (f) out.push(`${head}\nDosya: ${f}`) } await api.copy(out.join('\n\n').slice(0, 200000)); toast('Bağlam kopyalandı; bir sohbete yapıştırabilirsin') }
  const act2 = useRef({ snug, context }); act2.current = { snug, context }
  const drops = async (all: File[], x: number, y: number) => { const files: File[] = []; for (const f of all) { const u = /\.url$/i.test(f.name) && /^URL=(https?:\/\/\S+)/im.exec(await f.text())?.[1]; if (u) edit(path, (d) => ({ ...d, nodes: [...d.nodes, { id: id(), type: 'link', url: u, x: Math.round(x), y: Math.round(y), width: 640, height: 480 }] })); else files.push(f) } const ps = await picturesIn(dirAt(x, y), files); for (const [i, p] of ps.entries()) { const im = new Image(); im.src = `atolye://kasa/${p.split('/').map(encodeURIComponent).join('/')}`; await im.decode().catch(() => {}); const k = Math.min(1, 560 / (im.naturalWidth || 560)); place(path, p, x + i * 40, y + i * 40, [Math.round((im.naturalWidth || 320) * k), Math.round((im.naturalHeight || 240) * k)]) } }
  const paste = async (x: number, y: number) => {
    const got = await api.copied().catch(() => null), t = (got ?? '').trim()
    // Kartlardan sonra başka bir şey kopyalandıysa o yapıştırılır.
    if (clip.length && (got === null || t === clipText)) { const x0 = Math.min(...clip.map((n) => n.x)), y0 = Math.min(...clip.map((n) => n.y)); const out: CanvasNode[] = []
      for (const n of clip) { const q = { ...n, id: id(), x: Math.round(n.x - x0 + x), y: Math.round(n.y - y0 + y) }
        if (n.file) { const e = extOf(n.file); if (e === 'chat') { const ch = await api.chat.open(n.file); q.file = await api.vault.create(dirOf(path), baseOf(n.file), '.chat', JSON.stringify({ provider: ch.doc.provider, model: ch.doc.model, effort: ch.doc.effort, permission: ch.doc.permission, instructions: ch.doc.instructions, cwd: ch.doc.cwd })) } else if (['md', 'html', 'term', 'sketch'].includes(e)) q.file = await api.vault.create(dirOf(path), baseOf(n.file), '.' + e, await api.vault.read(n.file)); else if (!isPicture(n.file) && doc!.nodes.some((o) => o.file === n.file)) continue }
        out.push(q) }
      edit(path, (d) => ({ ...d, nodes: [...d.nodes, ...out] })); useS.setState({ sel: out.map((n) => n.id) }); return }
    if (/^https?:\/\/\S+$/.test(t)) edit(path, (d) => ({ ...d, nodes: [...d.nodes, { id: id(), type: 'link', url: t, x: Math.round(x), y: Math.round(y), width: 640, height: 480 }] }))
  }
  const ready = (e: React.MouseEvent) => menu(e, CARDS.map((k) => ({ label: k.name, run: () => { const [x, y] = mid(); void make(dirAt(x, y), 'html', k.name, k.html).then((p) => { if (p) place(path, p, x, y) }) } })))
  const mid = (): [number, number] => [(size.w / 2 - v.current.x) / v.current.z - 200, (size.h / 2 - v.current.y) / v.current.z - 200]
  const tidy = () => { const ns = doc!.nodes.filter((n) => sel.includes(n.id) && n.type !== 'group').toSorted((a, b) => a.y - b.y || a.x - b.x); if (ns.length < 2) return; const k = Math.ceil(Math.sqrt(ns.length)), w = Math.max(...ns.map((n) => n.width)), h = Math.max(...ns.map((n) => n.height)), x = Math.min(...ns.map((n) => n.x)), y = Math.min(...ns.map((n) => n.y)); const p = new Map(ns.map((n, i) => [n.id, { x: x + (i % k) * (w + 24), y: y + Math.floor(i / k) * (h + 24), width: isPicture(n.file ?? '') ? n.width : w, height: isPicture(n.file ?? '') ? n.height : h }])); edit(path, (d) => ({ ...d, nodes: d.nodes.map((n) => ({ ...n, ...p.get(n.id) })) })) }
  const space_ = (e: React.MouseEvent) => { const [x, y] = at(e); menu(e, [
    { label: 'Yeni sohbet', run: () => void add('chat', x, y) }, { label: 'Yeni not', run: () => void add('md', x, y) }, { label: 'Yeni çizim', run: () => void add('sketch', x, y) }, { label: 'Yeni terminal', run: () => void add('term', x, y) },
    { label: 'Web sayfası…', run: () => askUrl((u) => edit(path, (d) => ({ ...d, nodes: [...d.nodes, { id: id(), type: 'link', url: u, x: Math.round(x), y: Math.round(y), width: 640, height: 480 }] }))) },
    { sep: true, label: '' }, { label: 'Yeni çerçeve', run: () => frame([], x, y) }, { label: 'Yeni akış', run: () => frame([], x, y, true) },
    { sep: true, label: '' }, { label: 'Yapıştır', hint: 'Ctrl+V', run: () => void paste(x, y).catch(fail) }, { label: 'Geri al', hint: 'Ctrl+Z', run: () => undo(path) }
  ]) }
  const grab = useCallback((e: React.MouseEvent, n: CanvasNode) => { const f = n.file, items: MenuItem[] = [
    ...(f ? [{ label: 'Sekmede aç', run: () => openTab(f) }, { label: 'Yanda aç', run: () => openTab(f, true) }, { label: 'Yeni pencerede aç', run: () => void attempt(api.openWindow(f)) }, { label: 'Yeniden adlandır…', run: () => renameFile(f) }, ...(f.endsWith('.chat') ? chatMenu(f) : [])] : []),
    ...(n.file?.endsWith('.term') ? [{ label: 'Açılışta çalışacak komut…', run: () => void api.vault.read(n.file!).then((t) => { let d: { start?: string } = {}; try { d = JSON.parse(t) } catch { /* boş dosya */ } prompt('Terminal her açıldığında çalışacak komut (örnek: npm run dev)', d.start ?? '', 'Kaydet', (v) => void attempt(api.term.start(n.file!, v)).then(() => toast(v ? 'Kaydedildi. Terminal yeniden açılınca çalışır.' : 'Komut kaldırıldı')), false, true) }) }, { label: 'Akışta çalışacak komut…', run: () => void api.vault.read(n.file!).then((t) => { let d: { step?: string } = {}; try { d = JSON.parse(t) } catch { /* boş dosya */ } prompt('Sırası gelince çalışacak komut (örnek: npm test)', d.step ?? '', 'Kaydet', (v) => void attempt(api.vault.write(n.file!, JSON.stringify({ ...d, v: 1, step: v.trim() || undefined }))).then(() => toast(v.trim() ? 'Komut kaydedildi. Çalışmadan önce sana sorulur.' : 'Komut kaldırıldı')), false, true) }) }] : []),
    ...(n.type === 'link' ? [{ label: 'Adresi değiştir…', run: () => askUrl((u) => node(path, n.id, { url: u })) }, { label: 'Sayfayı yenile', run: () => useS.setState((s) => ({ edited: { ...s.edited, ['web:' + n.id]: Date.now() } })) }, { label: 'Tarayıcında aç', run: () => void api.openExternal(n.url!) }] : []),
    { label: '', colors: (col) => node(path, n.id, { color: col }) },
    { label: 'Saydamlık…', run: () => setTimeout(() => menu(e, [[undefined, 'Kapalı'], [0.85, 'Hafif'], [0.65, 'Orta'], [0.45, 'Çok']].map(([k, l]) => ({ label: `${(n.atolye?.opacity ?? undefined) === k ? '✓ ' : ''}${l}`, run: () => node(path, n.id, { atolye: { opacity: k as number | undefined } }) })))) },
    ...(!/\.(md|png|jpe?g|gif|webp|svg)$/i.test(n.file ?? '') ? [] : [{ label: 'İçeriğe sığdır', run: () => act2.current.snug(n) }]), { label: 'Bağlam olarak kopyala', run: () => void act2.current.context([n]).catch(fail) },
    { label: 'Tuvalden kaldır', hint: 'Delete', run: () => dropNodes(path, [n.id]) }, ...(f ? [{ label: 'Dosyayı sil', danger: true, run: () => void removeFile(f) }] : [])
  ]; useS.setState({ sel: [n.id] }); menu(e, items) }, [path])

  useEffect(() => {
    if (!active) return
    const typing = (e: Event) => !!(e.target as HTMLElement).closest?.('input,textarea,select,.term,[contenteditable]')
    const key = (e: KeyboardEvent) => {
      // Üstte pencere ya da menü açıkken tuşlar arkadaki tuvale gitmez.
      if (document.querySelector('.veil,.menu,.prefbox')) return
      if (e.code === 'Space' && !typing(e) && !(e.target as HTMLElement).closest?.('button,a,summary,[role=button],.sketch')) { space.current = true; box.current?.classList.add('hand'); e.preventDefault() }
      const d = live.current; if (!d) return
      const ids = useS.getState().sel.filter((x) => d.nodes.some((n) => n.id === x)), ctl = e.ctrlKey || e.metaKey
      if (ctl && (e.key === '=' || e.key === '+')) { e.preventDefault(); return zoom(1.2) }
      if (ctl && e.key === '-') { e.preventDefault(); return zoom(1 / 1.2) }
      if (ctl && e.key === '0') { e.preventDefault(); return zoom(1 / v.current.z) }
      if (ctl && e.key.toLowerCase() === 'f' && !(e.target as HTMLElement).closest?.('.term,webview')) { e.preventDefault(); return setFind({ q: '', i: 0 }) }
      if ((e.target as HTMLElement).closest?.('.sketch')) return
      if (typing(e) || useS.getState().palette || useS.getState().prefs || useS.getState().ask) return
      if (ctl && e.key.toLowerCase() === 'z') { e.preventDefault(); return undo(path, !e.shiftKey) }
      if (ctl && e.key.toLowerCase() === 'y') { e.preventDefault(); return undo(path, false) }
      if (ctl && e.key.toLowerCase() === 'a') { e.preventDefault(); return useS.setState({ sel: d.nodes.map((n) => n.id) }) }
      if (ctl && e.key.toLowerCase() === 'g' && ids.length) { e.preventDefault(); return frame(ids) }
      if (ctl && e.key.toLowerCase() === 'c' && ids.length && !getSelection()?.toString()) { clip = d.nodes.filter((n) => ids.includes(n.id)).map((n) => ({ ...n })); clipText = clip.map((n) => n.url ?? (n.file ? baseOf(n.file) : n.label ?? 'Kart')).join(', ').trim(); void api.copy(clipText).catch(() => {}); return }
      if (e.key === 'Delete' && ids.length) return dropNodes(path, ids)
      if (e.key === 'Escape') { setRule(null); return useS.setState({ sel: [] }) }
      const a = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
      if (a && ids.length) { e.preventDefault(); const k = e.shiftKey ? 48 : 8; edit(path, (x) => ({ ...x, nodes: x.nodes.map((n) => (ids.includes(n.id) ? { ...n, x: n.x + a[0] * k, y: n.y + a[1] * k } : n)) }), !e.repeat) }
    }
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') { space.current = false; box.current?.classList.remove('hand') } }
    const pst = (e: ClipboardEvent) => { if (typing(e)) return; const f = [...(e.clipboardData?.files ?? [])], [x, y] = mid(); e.preventDefault(); if (f.length) void drops(f, x, y); else void paste(x + 60, y + 60).catch(fail) }
    addEventListener('keydown', key); addEventListener('keyup', up); addEventListener('paste', pst)
    return () => { removeEventListener('keydown', key); removeEventListener('keyup', up); removeEventListener('paste', pst) }
  })

  /** Kart adında, sohbetlerin ve notların metninde arar. */
  const [found, setFound] = useState(new Set<string>()), ask = find?.q.trim() ?? ''
  useEffect(() => { if (ask.length < 2) return setFound((o) => (o.size ? new Set() : o)); let on = true; const t = setTimeout(() => void api.vault.search(ask).then((h) => { if (on) setFound(new Set(h.filter((x) => x.kind !== 'file').map((x) => x.path))) }, () => {}), 350); return () => { on = false; clearTimeout(t) } }, [ask])
  const hits = (q: string) => { const w = fold(q.trim()); return w ? doc!.nodes.filter((n) => fold(n.file ? baseOf(n.file) : n.label ?? n.url ?? n.text ?? '').includes(w) || (n.file && found.has(n.file))) : [] }
  const seek = (q: string, i: number) => { const h = hits(q), k = h.length ? (i + h.length) % h.length : 0; setFind({ q, i: k }); if (h.length) { useS.setState({ sel: [h[k].id] }); fit([h[k]]) } }
  const jump = useCallback((x: number, y: number) => look({ ...v.current, x: dims.current.w / 2 - x * v.current.z, y: dims.current.h / 2 - y * v.current.z }), [look]), full = useCallback(() => { const o = v.current, x = dims.current.w / 2, y = dims.current.h / 2; look({ z: 1, x: x - (x - o.x) / o.z, y: y - (y - o.y) / o.z }) }, [look])
  useLayoutEffect(() => mini.current?.(v.current, size.w, size.h))
  // İlk kez açılan tuval içeriğine sığarak gelir.
  const fitRef = useRef(fit); fitRef.current = fit
  useEffect(() => { const on = (e: Event) => { if ((e as CustomEvent).detail === path) { fitRef.current(useS.getState().canv[path]?.doc.nodes ?? []); const w = world.current; w?.classList.add('born'); setTimeout(() => w?.classList.remove('born'), 900) } }; addEventListener('masa', on); return () => removeEventListener('masa', on) }, [path])
  const ahead = useRef(''), [, warm] = useState(0)
  useEffect(() => { if (!active || !doc || kept.current.size >= Math.min(KEEP, doc.nodes.filter((n) => n.type !== 'group').length)) return; const i = requestIdleCallback((d) => { if (ahead.current && !moving.current && !busy && d.timeRemaining() > 4) kept.current = new Set([ahead.current, ...kept.current]); setTimeout(() => warm((n) => n + 1), moving.current || busy ? 120 : 0) }); return () => cancelIdleCallback(i) })
  const first = useRef(looking === undefined && !settings.views[path]); useEffect(() => { if (!first.current || !doc || !box.current?.clientWidth) return; first.current = false; if (doc.nodes.length) { dims.current = { w: box.current.clientWidth, h: box.current.clientHeight }; fit(doc.nodes) } }, [doc, size])
  // Araçlar yol satırında durur, kartları örtmez; satır yoksa (tam ekran, yan görünüm) tuvalin sağında açılır.
  const [slot, setSlot] = useState<Element | null>(null)
  useLayoutEffect(() => { const f = () => setSlot(document.fullscreenElement ? null : document.querySelector(`[data-slot="${CSS.escape(path)}"]`)); f(); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f) }, [path])
  if (!doc) return <div className="canvas" ref={box}>{bad ? <Broken path={path} why={bad} retry={() => void loadCanvas(path).catch(() => {})} /> : <div className="empty">Açılıyor…</div>}</div>
  const L = -view.x / view.z, T = -view.y / view.z, W = size.w / view.z, H = size.h / view.z, pad = Math.max(240, W * 0.25)
  drawn.current = { x0: L - pad, y0: T - pad, x1: L + W + pad, y1: T + H + pad, pad, z: view.z }
  const seen = (n: CanvasNode) => sel.includes(n.id) || (n.x + n.width > L - pad && n.x < L + W + pad && n.y + n.height > T - pad && n.y < T + H + pad)
  const groups = doc.nodes.filter((n) => n.type === 'group'), cards = doc.nodes.filter((n) => n.type !== 'group'), byId = new Map(doc.nodes.map((n) => [n.id, n]))
  const inFlow = new Set(groups.filter((g) => g.atolye?.flow).flatMap((g) => cards.filter((n) => inside(g, n)).map((n) => n.id))), edges = groups.filter((g) => g.atolye?.flow).flatMap((g) => flowEdges(doc, g).map((e) => ({ e, f: flows[`${path}#${g.id}`] })))
  const picked = doc.nodes.filter((n) => sel.includes(n.id)), far = view.z < 0.34 && cards.length > 12
  // Son bakılan kartlar kurulu kalır; geri dönünce yeniden açılmaz.
  const shown = new Set(cards.filter(seen).map((n) => n.id)), had = kept.current
  for (const i of shown) { had.delete(i); had.add(i) }
  // İçine tıklanan kart sökülmez: ekrandan çıkıp dönünce kaldığı yerdedir.
  const inner = document.activeElement?.tagName === 'IFRAME' ? document.activeElement.closest<HTMLElement>('[data-node]')?.dataset.node : undefined
  if (inner && byId.has(inner) && played.current[0] !== inner) played.current = [inner, ...played.current.filter((x) => x !== inner)].slice(0, 6)
  trim(had, shown, played.current, KEEP)
  // Boş anlarda en yakın kartlar önceden kurulur; ilk gezinmede kurulum beklenmez.
  const cold = had.size < Math.min(KEEP, cards.length) ? cards.filter((n) => !had.has(n.id)) : []
  if (cold.length && !moving.current && !busy) { const cx = L + W / 2, cy = T + H / 2, far_ = (n: CanvasNode) => Math.hypot(n.x + n.width / 2 - cx, n.y + n.height / 2 - cy); ahead.current = cold.reduce((a, n) => (far_(n) < far_(a) ? n : a)).id } else ahead.current = ''
  const tools = <><span><button title={`Yeni sohbet (${hint('chat')})`} onClick={() => void add('chat', ...mid())}><MessageSquarePlus size={15} /><span className="lb first">Sohbet</span></button><button title="Yeni not" onClick={() => void add('md', ...mid())}><StickyNote size={15} /><span className="lb first">Not</span></button><button title="Hazır kart ekle" onClick={ready}><ChartNoAxesColumn size={15} /><span className="lb first">Hazır kart</span></button></span><span><button title="Yakınlaş" onClick={() => zoom(1.2)}><Plus size={15} /><span className="lb far">Yakınlaş</span></button><button title="Uzaklaş" onClick={() => zoom(1 / 1.2)}><Minus size={15} /><span className="lb far">Uzaklaş</span></button></span><span><button title="Geri al" disabled={!c.undo.length} onClick={() => undo(path)}><Undo2 size={15} /><span className="lb">Geri al</span></button><button title="Yinele" disabled={!c.redo.length} onClick={() => undo(path, false)}><Redo2 size={15} /><span className="lb">Yinele</span></button></span><span><button title="Hepsini göster" onClick={() => fit(doc.nodes)}><Fit size={14} /><span className="lb">Hepsini göster</span></button><button title={`Tam ekran (${hint('full')})`} onClick={() => ACTS.full.run()}><Maximize2 size={14} /><span className="lb">Tam ekran</span></button><button title="Resim olarak kaydet" onClick={(e) => menu(e, [{ label: 'Görünen alan', run: () => void snap(box.current!, baseOf(path)) }, { label: 'Tuvalin tamamı', run: () => { const was = { ...v.current }; fit(doc.nodes); setTimeout(() => void snap(box.current!, baseOf(path)).finally(() => look(was)), 700) } }])}><Camera size={15} /><span className="lb">Resim kaydet</span></button></span></>
  return <div className="canvas" ref={box}
    onPointerDownCapture={(e) => { if (e.button === 1 || (space.current && e.button === 0)) { e.preventDefault(); e.stopPropagation(); pan(e) } }}
    onPointerDown={(e) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest('.tools,.minimap,.selbar,.rulebox,.card,.findbar')) return
      setRule(null); (document.activeElement as HTMLElement | null)?.blur(); if (!e.shiftKey) useS.setState({ sel: [] })
      const [x, y] = at(e), keep = e.shiftKey ? sel : []
      drag(e, (dx, dy) => { const r = [Math.min(x, x + dx), Math.min(y, y + dy), Math.abs(dx), Math.abs(dy)]; setMar(r); useS.setState({ sel: [...new Set([...keep, ...doc.nodes.filter((n) => (n.type === 'group' ? n.x >= r[0] && n.y >= r[1] && n.x + n.width <= r[0] + r[2] && n.y + n.height <= r[1] + r[3] : n.x < r[0] + r[2] && n.x + n.width > r[0] && n.y < r[1] + r[3] && n.y + n.height > r[1])).map((n) => n.id)])] }) }, () => setMar(null))
    }}
    onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest('.card,.tools,.minimap,.selbar,.rulebox,.gname,.flowbar,.findbar')) { const [x, y] = at(e); void add(e.shiftKey ? 'term' : 'chat', x - 20, y - 16) } }}
    onContextMenu={(e) => { if (!(e.target as HTMLElement).closest('.card,.tools,.minimap,.rulebox')) space_(e) }}
    onDragOver={(e) => e.preventDefault()}
    onDrop={(e) => { e.preventDefault(); const [x, y] = at(e), p = e.dataTransfer.getData('atolye'), u = e.dataTransfer.getData('text/uri-list'); if (p && !/^https?:/.test(p)) { if (flat(useS.getState().tree).some((q) => q.path === p && q.dir)) folderFrame(p, x, y); else if (p !== path && /\.\w+$/.test(p)) place(path, p, x, y) } else if (e.dataTransfer.files.length) void drops([...e.dataTransfer.files], x, y); else if (/^https?:/.test(p || u)) edit(path, (d) => ({ ...d, nodes: [...d.nodes, { id: id(), type: 'link', url: p || u, x: Math.round(x), y: Math.round(y), width: 640, height: 480 }] })) }}>
    <div className={`ground grid-${settings.grid}`} ref={ground} />
    <div className="world" ref={world}><div className="guide" ref={guide}><i /><i /></div>
      {groups.map((g) => <div key={g.id} className={`group ${sel.includes(g.id) ? 'sel' : ''} ${g.atolye?.flow ? 'flow' : ''}`} data-node={g.id} style={{ left: g.x, top: g.y, width: g.width, height: g.height, '--tint': g.color } as React.CSSProperties}>
        <div className="gname" style={{ transform: `scale(${Math.min(4, Math.max(1, 0.8 / view.z))})` }}><b onPointerDown={(e) => down(e, g, 'move')} onDoubleClick={() => fit([g])} onContextMenu={(e) => menu(e, [
          { label: 'Yeniden adlandır…', run: () => prompt('Ad', g.label ?? '', 'Kaydet', (l) => node(path, g.id, { label: l })) }, { label: '', colors: (col) => node(path, g.id, { color: col }) },
          g.atolye?.flow ? { label: 'Akışın amacı…', run: () => prompt('Bu akıştaki her sohbet bunu bilsin', g.atolye!.flow!.brief ?? '', 'Kaydet', (b) => node(path, g.id, { atolye: { flow: { ...g.atolye!.flow, brief: b } } }), true) } : { label: 'Akışa çevir', run: () => node(path, g.id, { atolye: { flow: {} } }) },
          { label: g.atolye?.folder !== undefined ? `Klasör: ${g.atolye.folder || 'Ana klasör'}` : 'Klasöre bağla…', run: () => menu(e, [{ label: 'Klasöre bağlı değil', run: () => node(path, g.id, { atolye: { ...g.atolye, folder: undefined } }) }, { label: 'Ana klasör', run: () => node(path, g.id, { atolye: { ...g.atolye, folder: '' } }) }, ...flat(useS.getState().tree).filter((x) => x.dir).slice(0, 60).map((x) => ({ label: x.path, run: () => { node(path, g.id, { atolye: { ...g.atolye, folder: x.path } }); toast(`Bu çerçevede açılan kartlar ${x.path} klasörüne konur`) } }))]) },
          { label: 'Çerçeveyi kaldır', run: () => dropNodes(path, [g.id]) }])}>{g.label || 'Çerçeve'}<small>{doc.nodes.filter((n) => n.type !== 'group' && n.x >= g.x && n.y >= g.y && n.x + n.width <= g.x + g.width && n.y + n.height <= g.y + g.height).length}</small></b>{g.atolye?.flow && <FlowBar canvas={path} g={g} f={flows[`${path}#${g.id}`]} />}</div>
        {(['right', 'bottom', 'left', 'top'] as const).map((s) => <i key={s} className={`rs ${s}`} onPointerDown={(e) => down(e, g, s)} />)}<i className="rs corner" onPointerDown={(e) => down(e, g, 'corner')} />
      </div>)}
      <svg className="wires"><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" /></marker></defs>
        {edges.map(({ e, f }) => { const a = byId.get(e.fromNode)!, b = byId.get(e.toNode)!, s = e.fromSide ?? 'right', t = e.toSide ?? 'left', p = pt(a, s), q = pt(b, t), dd = curve(p, s, q, t), on = f?.live.includes(e.toNode), wait = f?.pending.some((x) => x.edge === e.id), txt = ruleText(e.atolye); const pick = (x: React.MouseEvent) => { x.stopPropagation(); const [mx, my] = at(x); setRule({ id: e.id, x: mx, y: my }) }
          return <g key={e.id} className={`${on ? 'on' : ''} ${wait ? 'wait' : ''}`}><path className="fat" d={dd} onPointerDown={(x) => x.stopPropagation()} onClick={pick} /><path className="line" d={dd} markerEnd="url(#arrow)" />{((k) => [['from', k], ['to', 1 - k]] as const)(Math.max(0.08, Math.min(0.32, 30 / (Math.hypot(q[0] - p[0], q[1] - p[1]) || 1)))).map(([k, u]) => { const [cx, cy] = along(dd, u); return <circle key={k} className="tip" cx={cx} cy={cy} r={7} onPointerDown={(x) => regrab(x, e, k)}><title>Başka bir karta taşımak için sürükle</title></circle> })}{on && <circle r="4"><animateMotion dur="1.6s" repeatCount="indefinite" path={dd} /></circle>}{txt && <foreignObject x={midOf(dd)[0] - 130} y={midOf(dd)[1] - 13} width={260} height={26}><div className="wlab"><button className={/^(pass|onay|evet|tamam)/i.test(e.atolye?.when ?? '') ? 'ok' : /^(fail|red|hayır|düzelt|no$|revise|reject)/i.test(e.atolye?.when ?? '') || e.atolye?.fail ? 'no' : ''} title={txt} onPointerDown={(x) => x.stopPropagation()} onClick={pick}>{txt}</button></div></foreignObject>}</g> })}
        {wire && <path className="line draft" d={wire.d} markerEnd="url(#arrow)" />}</svg>
      {cards.filter((n) => had.has(n.id)).map((n) => <Shell key={n.id} n={n} canvas={path} hue={hues[n.file ?? '']} sel={sel.includes(n.id)} far={far} flow={inFlow.has(n.id)} down={down} link={link} grab={grab} />)}
      {mar && <div className="marquee" style={{ left: mar[0], top: mar[1], width: mar[2], height: mar[3] }} />}
      {rule && doc.edges.some((e) => e.id === rule.id) && <div style={{ position: 'absolute', left: rule.x, top: rule.y, transform: `scale(${1 / view.z})`, transformOrigin: '0 0', zIndex: 9 }}><RuleBox canvas={path} e={doc.edges.find((e) => e.id === rule.id)!} close={() => setRule(null)} /></div>}
    </div>
    {find && <div className="findbar" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}><input autoFocus placeholder="Tuvalde bul" value={find.q} onChange={(e) => seek(e.target.value, 0)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') setFind(null); if (e.key === 'Enter') seek(find.q, find.i + (e.shiftKey ? -1 : 1)) }} /><small>{find.q.trim() ? (hits(find.q).length ? `${find.i + 1} / ${hits(find.q).length}` : 'yok') : ''}</small><button title="Kapat" onClick={() => setFind(null)}><X size={13} /></button></div>}
    {!doc.nodes.length && <div className="welcome"><b>Neyle başlayalım?</b><span>Hazır bir masa kur ya da boş yere çift tıkla.</span><div className="pickrow" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}><Gallery pick={(l) => void build(path, l)} /></div><div className="quick" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}><button onClick={() => void add('chat', ...mid())}><MessageSquarePlus size={15} />Sohbet</button><button onClick={() => void add('md', ...mid())}><StickyNote size={15} />Not</button><button onClick={() => void add('sketch', ...mid())}><PenTool size={15} />Çizim</button><button onClick={() => void add('term', ...mid())}><Terminal size={15} />Terminal</button></div><span>{keyText('Kaydır: gez · Ctrl + kaydır: yakınlaş · Boşluk + sürükle: gez')}</span></div>}
    {picked.length > 0 && active && <div className="selbar" onPointerDown={(e) => e.stopPropagation()}>
      {picked.length > 1 && <span>{picked.length} seçili</span>}
      <button title="Odakla: seçilenleri ekrana yay" onClick={() => { const f = picked.flatMap((n) => (n.type === 'group' ? cards.filter((x) => inside(n, x)) : [n])).map((n) => n.file).filter((x): x is string => !!x && !/\.(canvas|focus)$/.test(x)); if (f.length) void focusOn(dirOf(path), [...new Set(f)]) }}><Maximize2 size={14} /><span className="lb">Odakla</span></button>
      {picked.length > 1 && <button title="Düzenli diz" onClick={tidy}><LayoutGrid size={14} /><span className="lb">Diz</span></button>}
      <button title="Çerçeve içine al (Ctrl+G)" onClick={() => frame(sel)}><Frame size={14} /><span className="lb">Çerçeve</span></button>
      {picked.some((n) => n.file) && <><button title="İçeriği küçült" onClick={() => picked.forEach((n) => node(path, n.id, { atolye: { zoom: Math.max(0.4, (n.atolye?.zoom ?? 1) - 0.1) } }))}><Minus size={14} /></button><button title="İçeriği büyüt" onClick={() => picked.forEach((n) => node(path, n.id, { atolye: { zoom: Math.min(3, (n.atolye?.zoom ?? 1) + 0.1) } }))}><Plus size={14} /></button></>}
      <button title="Bağlam olarak kopyala" onClick={() => void context(picked.flatMap((n) => (n.type === 'group' ? cards.filter((x) => inside(n, x)) : [n]))).catch(fail)}><Copy size={14} /><span className="lb">Kopyala</span></button>
      <button title="Renk" onClick={() => setPal(!pal)}><Palette size={14} /><span className="lb">Renk</span></button>
      {pal && <div className="swatches">{COLORS.map((x) => <button key={x} title={x} style={{ background: x }} onClick={() => { edit(path, (d) => ({ ...d, nodes: d.nodes.map((n) => (sel.includes(n.id) ? { ...n, color: x } : n)) })); setPal(false) }} />)}<button title="Renksiz" onClick={() => { edit(path, (d) => ({ ...d, nodes: d.nodes.map((n) => (sel.includes(n.id) ? { ...n, color: undefined } : n)) })); setPal(false) }}><X size={12} /></button><button title="Özel renk" className="mix" onClick={() => { setPal(false); askColor((c) => edit(path, (d) => ({ ...d, nodes: d.nodes.map((n) => (sel.includes(n.id) ? { ...n, color: c } : n)) }))) }} /></div>}
      <button title="Tuvalden kaldır (Delete)" onClick={() => dropNodes(path, sel)}><Trash2 size={14} /><span className="lb">Kaldır</span></button>
    </div>}
    {slot ? createPortal(<div className="ctools" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>{tools}</div>, slot) : <div className="tools">{tools}</div>}
    {doc.nodes.length > 0 && settings.map === false && <button className="mapback" title="Haritayı göster" onClick={() => void patchSettings({ map: true })}><MapIcon size={14} /></button>}{doc.nodes.length > 0 && settings.map !== false && <MiniMap hues={hues} doc={doc} bind={mini} look={jump} zoom={full} />}
  </div>
}
