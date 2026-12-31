/** Serbest odak düzeni: her bölme ya bir karttır ya da ikiye ayrılmıştır. */
export type Cut = string | { d: 'row' | 'col'; r: number; a: Cut; b: Cut }
export type Edge = 'left' | 'right' | 'top' | 'bottom'
export interface Pane { item: string; x: number; y: number; w: number; h: number }
export interface Bar { at: string; d: 'row' | 'col'; x: number; y: number; w: number; h: number; r: number; box: [number, number, number, number] }
export const leaves = (c?: Cut): string[] => (!c ? [] : typeof c === 'string' ? [c] : [...leaves(c.a), ...leaves(c.b)])
export const without = (c: Cut | undefined, item: string): Cut | undefined => { if (!c || c === item) return; if (typeof c === 'string') return c; const a = without(c.a, item), b = without(c.b, item); return a && b ? { ...c, a, b } : a ?? b }
/** Kartı, başka bir kartın verilen kenarına yerleştirir. */
export const beside = (c: Cut, target: string, item: string, e: Edge): Cut => {
  if (c === target) { const first = e === 'left' || e === 'top', d = e === 'left' || e === 'right' ? 'row' : 'col'; return { d, r: 0.5, a: first ? item : c, b: first ? c : item } }
  return typeof c === 'string' ? c : { ...c, a: beside(c.a, target, item, e), b: beside(c.b, target, item, e) }
}
/** Listeden çıkan kartlar düzenden de çıkar; yeni gelen en geniş bölmeyi ikiye ayırır. */
export const settle = (c: Cut | undefined, items: string[]): Cut | undefined => {
  let out = c; const seen = new Set<string>()
  for (const x of leaves(c)) if (!items.includes(x)) out = without(out, x)
  for (const x of leaves(out)) { if (seen.has(x)) return settle(undefined, items); seen.add(x) }
  for (const x of items) if (!seen.has(x)) { if (!out) out = x; else { const p = panes(out).toSorted((a, b) => b.w * b.h - a.w * a.h)[0]; out = beside(out, p.item, x, p.w >= p.h * 0.7 ? 'right' : 'bottom') } }
  return out
}
export const panes = (c?: Cut, x = 0, y = 0, w = 1, h = 1): Pane[] => !c ? [] : typeof c === 'string' ? [{ item: c, x, y, w, h }] : c.d === 'row' ? [...panes(c.a, x, y, w * c.r, h), ...panes(c.b, x + w * c.r, y, w * (1 - c.r), h)] : [...panes(c.a, x, y, w, h * c.r), ...panes(c.b, x, y + h * c.r, w, h * (1 - c.r))]
export const bars = (c?: Cut, at = '', x = 0, y = 0, w = 1, h = 1): Bar[] => !c || typeof c === 'string' ? [] : c.d === 'row'
  ? [{ at, d: c.d, x: x + w * c.r, y, w: 0, h, r: c.r, box: [x, y, w, h] }, ...bars(c.a, at + 'a', x, y, w * c.r, h), ...bars(c.b, at + 'b', x + w * c.r, y, w * (1 - c.r), h)]
  : [{ at, d: c.d, x, y: y + h * c.r, w, h: 0, r: c.r, box: [x, y, w, h] }, ...bars(c.a, at + 'a', x, y, w, h * c.r), ...bars(c.b, at + 'b', x, y + h * c.r, w, h * (1 - c.r))]
export const ratio = (c: Cut, at: string, r: number): Cut => typeof c === 'string' ? c : at === '' ? { ...c, r: Math.min(0.85, Math.max(0.15, r)) } : at[0] === 'a' ? { ...c, a: ratio(c.a, at.slice(1), r) } : { ...c, b: ratio(c.b, at.slice(1), r) }
