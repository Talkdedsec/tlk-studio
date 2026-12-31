import { dirOf } from '@shared/canvas'
/** Kart renkleri: her sohbet adına göre kendi rengini alır; kullanıcı seçerse o geçer. */
const HUES = ['#4f8fe6', '#35b48a', '#8b7cf0', '#d86fae', '#2fb0c6', '#e2725f', '#6f9cf5']
const spot = (path: string) => { let h = 7; for (const c of path) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % HUES.length }
/** Verilen renk saklanır: sohbet tuvalde, odakta, ana sayfada ve kendi sekmesinde hep aynı renktedir. */
const KEY = 'renkler'
let hue: Record<string, number> = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } })()
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(hue)) } catch { /* yer yoksa bu oturumda kalır */ } }
/** Yeni sohbete aynı klasörde, sonra genelde en az kullanılan rengi verir. */
export const hueOf = (path: string) => {
  if (hue[path] === undefined) {
    const dir = dirOf(path), near = HUES.map(() => 0), all = HUES.map(() => 0), s = spot(path)
    for (const [p, i] of Object.entries(hue)) { all[i]++; if (dirOf(p) === dir) near[i]++ }
    hue[path] = HUES.map((_, i) => (s + i) % HUES.length).toSorted((a, b) => near[a] - near[b] || all[a] - all[b])[0]; keep()
  }
  return HUES[hue[path]]
}
export const huesOf = (paths: string[]) => Object.fromEntries(paths.map((p) => [p, hueOf(p)]))
export const hueMoved = (from: string, to: string) => { hue = Object.fromEntries(Object.entries(hue).map(([p, i]) => [p === from || p.startsWith(from + '/') ? to + p.slice(from.length) : p, i])); keep() }
