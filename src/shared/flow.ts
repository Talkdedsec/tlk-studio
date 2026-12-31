import { fold } from './canvas'
// Akış kuralları: saf işlevler, yan etkisiz. Motor src/main/flows.ts içinde.
import type { CanvasDoc, CanvasEdge, CanvasNode } from './types'

export const inside = (g: CanvasNode, n: CanvasNode) => {
  const cx = n.x + n.width / 2, cy = n.y + n.height / 2
  return n.id !== g.id && cx >= g.x && cx <= g.x + g.width && cy >= g.y && cy <= g.y + g.height
}
export const members = (c: CanvasDoc, g: CanvasNode) => c.nodes.filter((n) => n.type !== 'group' && inside(g, n))

/** Akışın kendi okları: iki ucu da çerçevede olanlar. */
export const flowEdges = (c: CanvasDoc, g: CanvasNode) => {
  const ids = new Set(members(c, g).map((n) => n.id))
  return c.edges.filter((e) => ids.has(e.fromNode) && ids.has(e.toNode))
}

/** Deneme sınırına sayılan ok: döngüdeki koşullu ok, ya da baştan sona koşulsuz bir döngünün oku. Böylece her döngü sınırlanır. */
export const isBack = (edges: CanvasEdge[], e: CanvasEdge) => {
  const seen = new Set<string>(), todo = [e.toNode]
  while (todo.length) {
    const n = todo.pop()!
    if (n === e.fromNode) return true
    if (seen.has(n)) continue
    seen.add(n)
    for (const x of edges) if (x.fromNode === n && x.id !== e.id && (e.atolye?.when || !x.atolye?.when)) todo.push(x.toNode)
  }
  return false
}

/** İş taşımayan, yalnız gösterilen kart. */
export const isSource = (n: CanvasNode) => n.type === 'link' || /\.(sketch|png|jpe?g|gif|webp|svg)$/i.test(n.file ?? '')
/** Kaynak gibi görünen ama içeri ok alan web kartı iş yapar: sayfayı okuyup sonraki karta geçirir. */
export const isPage = (n: CanvasNode, edges: CanvasEdge[]) => n.type === 'link' && edges.some((e) => e.toNode === n.id) && edges.some((e) => e.fromNode === n.id)
/** İlk adımlar: içeri ok almayanlar; geri dönen koşullu oklar sayılmaz. Hepsi döngüdeyse en soldaki. */
export const starts = (c: CanvasDoc, g: CanvasNode) => {
  const all = flowEdges(c, g), src = new Set(members(c, g).filter((n) => isSource(n) && !isPage(n, all)).map((n) => n.id)), edges = all.filter((e) => !src.has(e.fromNode)), m = members(c, g).filter((n) => n.type === 'file' && !src.has(n.id))
  const roots = m.filter((n) => !edges.some((e) => e.toNode === n.id && !(e.atolye?.when && isBack(edges, e))))
  const wired = roots.filter((n) => n.file?.endsWith('.chat') || edges.some((e) => e.fromNode === n.id))
  if (wired.length) return wired
  return m.filter((n) => n.file?.endsWith('.chat')).sort((a, b) => a.x - b.x).slice(0, 1)
}

/** Son satırdaki karar kelimesi: "FAIL", "**Pass**", "Verdict: FAIL." geçer, "PASS (3 hata)" geçmez. */
export const verdict = (answer: string, words: string[]) => {
  const last = answer.trim().split('\n').pop()?.trim() ?? ''
  const clean = (s: string) => fold(s.replace(/[*_`"'.!]/g, '').trim())
  const tail = clean(last.includes(':') ? last.slice(last.lastIndexOf(':') + 1) : last)
  return words.find((w) => clean(w) === tail || clean(w) === clean(last))
}

/** Cevabın hangi oklardan gideceği. Hiçbir koşul tutmazsa ve koşulsuz ok yoksa stuck döner. */
export const route = (edges: CanvasEdge[], answer: string) => {
  const words = edges.map((e) => e.atolye?.when).filter((w): w is string => !!w)
  const hit = words.length ? verdict(answer, words) : undefined
  const go = edges.filter((e) => !e.atolye?.when || (hit && e.atolye.when.toLowerCase() === hit.toLowerCase()))
  return { go, stuck: words.length > 0 && !hit, words }
}
