import { LOC } from './lang'
import type { CanvasDoc } from './types'
export const emptyCanvas = (): CanvasDoc => ({ nodes: [], edges: [] })
export const parseCanvas = (s: string): CanvasDoc => {
  const d = JSON.parse(s || '{}')
  const ids = new Set<string>(), num = (v: unknown, z: number) => (Number.isFinite(v) ? (v as number) : z), obj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x)
  // Tek bozuk kart bütün tuvali kapatmasın: eksik alanlar tamamlanır, gerisi olduğu gibi kalır. Aynı dosya hep aynı sonucu verir.
  const nodes = (Array.isArray(d.nodes) ? d.nodes : []).filter(obj).map((n: Record<string, any>, i: number) => {
    let k = typeof n.id === 'string' && n.id ? n.id : `kart-${i}`; while (ids.has(k)) k += '-2'; ids.add(k)
    const lost = n.type === 'file' ? typeof n.file !== 'string' || !n.file : n.type === 'link' ? typeof n.url !== 'string' : !['group', 'text'].includes(n.type)
    return { ...n, id: k, x: num(n.x, 0), y: num(n.y, 0), width: Math.max(20, num(n.width, 320)), height: Math.max(20, num(n.height, 240)), ...(lost ? { type: 'text', text: typeof n.text === 'string' ? n.text : 'Bu kart bozuk; silebilirsin.' } : {}) }
  })
  return { ...d, nodes, edges: (Array.isArray(d.edges) ? d.edges : []).filter((e: unknown) => obj(e) && ids.has(e.fromNode) && ids.has(e.toNode)).map((e: Record<string, any>, i: number) => (typeof e.id === 'string' ? e : { ...e, id: `ok-${i}` })) }
}
export const id = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
export const extOf = (p: string) => p.slice(p.lastIndexOf('.') + 1).toLowerCase()
export const baseOf = (p: string) => p.slice(p.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '')
export const dirOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '')
export const isPicture = (p: string) => /\.(png|jpe?g|gif|webp|avif|svg)$/i.test(p)

/** Aramada ve karar kelimelerinde I, İ, ı, i aynı sayılır; uzunluk değişmez. */
export const fold = (s: string) => s.replace(/[İIı]/g, 'i').toLowerCase()

type Row = { id: string }
const eq = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)
/** Üç yönlü birleştirme: iki taraf aynı listeyi ayrı ayrı değiştirdiyse ikisinin de işi kalır; aynı alanı ikisi de değiştirdiyse benimki geçer. */
export const mergeRows = <T extends Row>(base: T[], mine: T[], theirs: T[]): T[] => {
  const b = new Map(base.map((x) => [x.id, x])), t = new Map(theirs.map((x) => [x.id, x])), have = new Set(mine.map((x) => x.id)), out: T[] = []
  for (const m of mine) {
    const o = b.get(m.id), h = t.get(m.id)
    if (o && !h) continue // öteki taraf silmiş
    if (!o || !h || eq(o, h)) { out.push(m); continue }
    const r = { ...h } as Record<string, unknown>, mm = m as Record<string, unknown>, oo = o as Record<string, unknown>
    for (const k of new Set([...Object.keys(mm), ...Object.keys(oo)])) if (!eq(mm[k], oo[k])) { if (mm[k] === undefined) delete r[k]; else r[k] = mm[k] }
    out.push(r as T)
  }
  const add = theirs.filter((x) => !have.has(x.id) && !b.has(x.id)) // öteki tarafın yeni eklediği
  return [...add.filter((x) => (x as { type?: string }).type === 'group'), ...out, ...add.filter((x) => (x as { type?: string }).type !== 'group')]
}
export const mergeCanvas = (base: CanvasDoc, mine: CanvasDoc, theirs: CanvasDoc): CanvasDoc => {
  const nodes = mergeRows(base.nodes, mine.nodes, theirs.nodes), ids = new Set(nodes.map((n) => n.id))
  return { ...theirs, ...mine, nodes, edges: mergeRows(base.edges, mine.edges, theirs.edges).filter((e) => ids.has(e.fromNode) && ids.has(e.toNode)) }
}
/** Ekrandan gelen tuval ya da çizimi, bu arada diskte değişen haliyle birleştirir; biri okunamıyorsa null. */
export const mergeText = (ext: string, base: string, mine: string, now: string): string | null => {
  try {
    if (ext === 'canvas') return JSON.stringify(mergeCanvas(parseCanvas(base), parseCanvas(mine), parseCanvas(now)), null, 1)
    const [b, m, t] = [base, mine, now].map((x) => JSON.parse(x)); if (![b, m, t].every((x) => Array.isArray(x.shapes))) return null
    return JSON.stringify({ ...t, ...m, shapes: mergeRows(b.shapes, m.shapes, t.shapes) })
  } catch { return null }
}

/** İlk istekten kısa sohbet adı: ilk anlamlı satır, sözcük ortasından kesilmez. */
export const titleFor = (ms: { role: string; parts: { t: string; text?: string }[] }[]) => {
  const raw = ms.find((m) => m.role === 'user')?.parts.find((p) => p.t === 'text')?.text ?? '', line = raw.replace(/```[\s\S]*?```/g, ' ').split('\n').map((l) => l.replace(/"[^"]*[\\/]([^"\\/]+)"/g, '$1').replace(/@\[(?:[^\]]*\/)?([^\]]+)\]/g, '$1').replace(/^\/\S+\s*/, '').replace(/[\\/:*?"<>|#`\[\]]/g, ' ').replace(/\s+/g, ' ').trim()).find((l) => /\p{L}{2}/u.test(l)) ?? ''
  if (!line) return ''
  let t = line.length > 42 ? line.slice(0, 43).replace(/\s+\S*$/, '') : line; t = t.slice(0, 42).replace(/[\s.,;:!?-]+$/, '')
  return t ? t[0].toLocaleUpperCase(LOC) + t.slice(1) : ''
}
/** Özet satırı: bağlantı yalnız adıyla, dosya yolu yalnız son parçasıyla, işaretler olmadan. Yarıda kesilmiş bağlantıyı da temizler. */
export const plain = (s?: string) => s?.replace(/!?\[([^\]]*)\]\([^)]*\)?/g, '$1').replace(/(?:file:\/{2,3})?\b[A-Za-z]:[\\/][^\s`"')\]]*[\\/]([^\s`"')\]\\/]+)/g, '$1').replace(/^\s*\|?[\s:|-]{4,}$/gm, '').replace(/^\s*[-+] /gm, '').replace(/[`*#>|]+|(?<!\w)_+|_+(?!\w)/g, '').replace(/\s+/g, ' ').trim()
/** Adresteki % yazımlarını açar; bozuksa olduğu gibi bırakır. */
export const plainUrl = (s: string) => { try { return decodeURIComponent(s) } catch { return s } }
