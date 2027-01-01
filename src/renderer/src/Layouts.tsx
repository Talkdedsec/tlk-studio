import { CARDS } from '@shared/kit'
import type { CanvasEdge, CanvasNode } from '@shared/types'
import { dirOf } from '@shared/canvas'
import { edit, fail, get, loadCanvas, make, openTab } from './store'

type Kind = 'chat' | 'md' | 'html'
interface Part { id: string; kind: Kind; name: string; at: [number, number, number, number]; text?: string }
interface Frame { label: string; at: [number, number, number, number]; color?: string; brief?: string }
export interface Layout { id: string; name: string; info: string; frames: Frame[]; parts: Part[]; edges?: Omit<CanvasEdge, 'id'>[] }
const card = (n: string) => CARDS.find((c) => c.name === n)!.html, who = (instructions: string) => JSON.stringify({ instructions })

/** Boş ekran yerine başlanacak düzenler. Dosyalar gerçektir; silinebilir, taşınabilir, değiştirilebilir. */
export const LAYOUTS: Layout[] = [
  { id: 'proje', name: 'Proje panosu', info: 'Geliştirme ve inceleme sohbetleri, plan, yapılacaklar',
    frames: [{ label: 'Yapım', at: [0, 0, 960, 640], color: '#8b7cf0' }, { label: 'Plan', at: [1010, 0, 440, 640] }],
    parts: [{ id: 'a', kind: 'chat', name: 'Geliştirme', at: [30, 30, 435, 580] }, { id: 'b', kind: 'chat', name: 'İnceleme', at: [495, 30, 435, 580], text: who('Kodu incele, hataları ve riskleri önem sırasıyla yaz. İstenmedikçe dosya değiştirme.') },
      { id: 'c', kind: 'html', name: 'Yapılacaklar', at: [1040, 30, 380, 300], text: card('Yapılacaklar') }, { id: 'd', kind: 'md', name: 'Plan', at: [1040, 355, 380, 255], text: '# Plan\n\nNe yapıyoruz, bitince ne olacak?\n\n- [ ] İlk adım\n- [ ] Sonraki adım\n' }] },
  { id: 'ikili', name: 'Yazar ve denetçi', info: 'Biri yapar, diğeri denetler; onayınla sonuç nota geçer',
    frames: [{ label: 'Yaz ve denetle', at: [0, 0, 1640, 790], color: '#35b48a', brief: '' }],
    parts: [{ id: 'a', kind: 'chat', name: 'Yazar', at: [40, 40, 400, 540], text: who('İsteneni yap. Denetçiden düzeltme gelirse yalnız onu düzelt ve sonucu yeniden ver.') }, { id: 'b', kind: 'chat', name: 'Denetçi', at: [620, 40, 400, 540], text: who('Gelen işi denetle, kendin düzeltme. Eksik ya da hata varsa kısaca yaz ve son satıra DÜZELT yaz. Kusursuzsa işin son hâlini aynen ver ve son satıra TAMAM yaz.') }, { id: 'c', kind: 'md', name: 'Sonuç', at: [1230, 40, 370, 540], text: '# Sonuç\n\n' }],
    edges: [{ fromNode: 'a', toNode: 'b' }, { fromNode: 'b', toNode: 'a', fromSide: 'bottom', toSide: 'bottom', atolye: { when: 'DÜZELT', tries: 3 } }, { fromNode: 'b', toNode: 'c', atolye: { when: 'TAMAM', ask: true } }] },
  { id: 'gun', name: 'Günlük masa', info: 'Sohbet, yapılacaklar, sayaç ve hızlı notlar',
    frames: [{ label: 'Bugün', at: [0, 0, 1310, 640], color: '#d86fae' }],
    parts: [{ id: 'a', kind: 'chat', name: 'Günün sohbeti', at: [30, 30, 440, 580] }, { id: 'b', kind: 'html', name: 'Bugün yapılacaklar', at: [500, 30, 380, 580], text: card('Yapılacaklar') }, { id: 'c', kind: 'html', name: 'Günlük sayaç', at: [910, 30, 370, 390], text: card('Günlük sayaç') }, { id: 'd', kind: 'md', name: 'Hızlı notlar', at: [910, 445, 370, 165], text: '# Hızlı notlar\n\n' }] }
]
let going = false
/** Aynı anda tek düzen kurulur; çift tıklama ikinci bir takım dosya açmaz. */
const once = async <T,>(f: () => Promise<T>) => { if (going) return; going = true; try { return await f() } finally { going = false } }
/** Düzeni boş tuvale kurar. */
export const build = (path: string, l: Layout) => once(() => lay(path, l)).catch(fail)
const lay = async (path: string, l: Layout) => {
  await loadCanvas(path); const ids: Record<string, string> = {}, nid = () => Math.random().toString(36).slice(2, 12), nodes: CanvasNode[] = l.frames.map((f) => ({ id: nid(), type: 'group', label: f.label, x: f.at[0], y: f.at[1], width: f.at[2], height: f.at[3], ...(f.color ? { color: f.color } : {}), ...(f.brief !== undefined ? { atolye: { flow: { brief: f.brief } } } : {}) }))
  for (const p of l.parts) { const file = await make(dirOf(path), p.kind, p.name, p.text); if (!file) return false; ids[p.id] = nid(); nodes.push({ id: ids[p.id], type: 'file', file, x: p.at[0], y: p.at[1], width: p.at[2], height: p.at[3] }) }
  edit(path, (d) => ({ nodes: [...d.nodes, ...nodes], edges: [...d.edges, ...(l.edges ?? []).map((e) => ({ ...e, id: nid(), fromNode: ids[e.fromNode], toNode: ids[e.toNode] }))] }))
  setTimeout(() => dispatchEvent(new CustomEvent('masa', { detail: path })), 80); return true
}
/** Yeni tuval açıp düzeni kurar. Açık duran boş tuval varsa onu kullanır. */
export const start = (l: Layout, dir = '') => once(async () => { const now = ['Ana tuval.canvas', 'Main canvas.canvas'].find((x) => get().canv[x]) ?? '', p = !dir && now && !get().canv[now].doc.nodes.length ? now : await make(dir, 'canvas', l.name); if (p && (await lay(p, l))) openTab(p) })

const Lines = ({ p }: { p: Part }) => { const [x, y, w, h] = p.at, m = 26, r = (dx: number, dy: number, W: number, H = 16, o = 0.22) => <rect key={`${dx}-${dy}`} x={x + dx} y={y + dy} width={W} height={H} rx={H / 2} fill="currentColor" opacity={o} />
  return <>{p.kind === 'chat' ? [r(w * 0.42, 74, w * 0.58 - m, 44, 0.16), r(m, 150, w * 0.7), r(m, 182, w * 0.52), h > 400 && r(w * 0.55, 232, w * 0.45 - m, 44, 0.16), h > 400 && r(m, 308, w * 0.62)] : p.id === 'c' && p.name.includes('sayaç') ? Array.from({ length: 9 }, (_, i) => <rect key={i} x={x + m + i * 35} y={y + h - 40 - (i * 13 + 40)} width={24} height={i * 13 + 40} rx={5} fill="var(--acc)" opacity={0.3 + i * 0.07} />) : [r(m, 66, w * 0.5, 24, 0.5), ...[0, 1, 2, 3].filter((i) => 120 + i * 42 < h - 30).map((i) => r(m + 40, 120 + i * 42, w * (0.55 - i * 0.06))), ...[0, 1, 2, 3].filter((i) => p.kind === 'html' && 114 + i * 42 < h - 30).map((i) => <rect key={'k' + i} x={x + m} y={y + 114 + i * 42} width={26} height={26} rx={7} fill="var(--acc)" opacity={i < 2 ? 0.85 : 0.22} />)]}</> }
/** Düzenin küçük resmi; gerçek yerleşimden çizilir. */
export const Preview = ({ l }: { l: Layout }) => { const W = Math.max(...l.frames.map((f) => f.at[0] + f.at[2]))
  return <svg viewBox={`-30 -30 ${W + 60} ${Math.max(...l.frames.map((f) => f.at[3])) + 60}`} aria-hidden="true">{l.frames.map((f) => <rect key={f.label} x={f.at[0]} y={f.at[1]} width={f.at[2]} height={f.at[3]} rx={26} fill={f.color ?? '#7d86a0'} fillOpacity={0.09} stroke={f.color ?? '#7d86a0'} strokeOpacity={0.5} strokeWidth={3} />)}
    {l.edges?.map((e, i) => { const a = l.parts.find((p) => p.id === e.fromNode)!.at, b = l.parts.find((p) => p.id === e.toNode)!.at; return <path key={i} d={e.fromSide === 'bottom' ? `M${a[0] + a[2] / 2} ${a[1] + a[3]} q0 46 -60 46 H${b[0] + b[2] / 2 + 60} q-60 0 -60 -46` : `M${a[0] + a[2]} ${a[1] + a[3] / 2} H${b[0]}`} fill="none" stroke="currentColor" strokeOpacity={0.6} strokeWidth={5} /> })}
    {l.parts.map((p) => { const h = p.kind === 'chat' ? ['#8f8ce6', '#4fb3a5', '#d987a8'][l.parts.indexOf(p) % 3] : '#8b8f98'; return <g key={p.id}><rect x={p.at[0]} y={p.at[1]} width={p.at[2]} height={p.at[3]} rx={18} className="pv" style={{ '--h': h } as React.CSSProperties} /><path d={`M${p.at[0]} ${p.at[1] + 46} h${p.at[2]}`} stroke={h} strokeOpacity={0.45} strokeWidth={2} /><circle cx={p.at[0] + 28} cy={p.at[1] + 24} r={7} fill={h} /><rect x={p.at[0] + 46} y={p.at[1] + 17} width={110} height={14} rx={7} fill="currentColor" opacity={0.55} />{p.kind === 'chat' && <rect x={p.at[0] + 20} y={p.at[1] + p.at[3] - 104} width={p.at[2] - 40} height={84} rx={16} fill="currentColor" opacity={0.09} />}<Lines p={p} /></g> })}</svg> }
export const Gallery = ({ pick, only }: { pick: (l: Layout) => void; only?: number }) => <div className="layouts">{LAYOUTS.slice(0, only).map((l) => <button key={l.id} onClick={() => pick(l)}><Preview l={l} /><b>{l.name}</b><small>{l.info}</small></button>)}</div>
