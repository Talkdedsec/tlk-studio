import { memo, useEffect, useRef, useState } from 'react'
import { AUTO, INKS, NAMES, inkOf, sceneOf } from '@shared/wallnames'
import { useS } from './store'
export const PIXWALLS = Object.entries(NAMES)
export const wallUrl = (w: string) => `atolye://duvar/${encodeURIComponent(w)}`
let worker: Worker | undefined, serial = 0
const boss = () => { if (!worker) { worker = new Worker(new URL('./scene.worker.ts', import.meta.url)); document.addEventListener('visibilitychange', () => worker!.postMessage({ op: 'on', on: !document.hidden })) } return worker }
/** Tuvalde gezinirken arka plan bekler; ekran kartı yalnız kartlara çalışır. */
let held = false
export const holdWall = (hold: boolean) => { if (hold !== held) { held = hold; worker?.postMessage({ op: 'hold', hold }) } }
const night = matchMedia('(prefers-color-scheme:dark)')
const useDark = () => { const t = useS((s) => s.settings.theme), [sys, set] = useState(night.matches); useEffect(() => { const f = () => set(night.matches); night.addEventListener('change', f); return () => night.removeEventListener('change', f) }, []); return t === 'system' ? sys : t !== 'light' }
/** Seçili arka plan; "gün içinde değişsin" seçiliyken saat ilerledikçe kendisi değişir. */
export const useWall = () => { const w = useS((s) => s.settings.wallpaper), [, tick] = useState(0); useEffect(() => { if (w !== undefined && w !== AUTO) return; const i = setInterval(() => tick((n) => n + 1), 3e5); return () => clearInterval(i) }, [w]); return sceneOf(w) }
/** Geniş alanda konunun kesilmemesi için dikey odak. */
const AT: Record<string, number> = { 'nokta-dalga': 0.22, 'nokta-el': 0.3, 'nokta-dag': 0.35, 'nokta-cicek': 0.25 }
/** Nokta baskı. `power` mürekkebin gücüdür. Kareler ekrandaki alana göre tam sayıyla çizilir; o yüzden hiç bulanmaz. Küçük resimlerde ve hareket azaltılmışken durur. */
export const PixScene = memo(({ id, still, power = 1, cell = 3 }: { id: string; still?: boolean; power?: number; cell?: number }) => {
  const ref = useRef<HTMLSpanElement>(null), calm = useS((s) => !!s.settings.calm || !!s.settings.still || s.saving), tone = useS((s) => s.settings.tone), dark = useDark()
  useEffect(() => {
    const box = ref.current!, c = document.createElement('canvas'), key = ++serial, w = boss()
    const fit = () => { const x = Math.max(1, Math.ceil(box.clientWidth / cell)), y = Math.max(1, Math.ceil(box.clientHeight / cell)); c.style.width = `${x * cell}px`; c.style.height = `${y * cell}px`; return { w: x, h: y } }
    box.append(c); const o = c.transferControlToOffscreen()
    w.postMessage({ op: 'play', key, canvas: o, id, url: wallUrl(NAMES[id] ? `hazir-${id}.webp` : id), auto: !NAMES[id], at: AT[id] ?? 0.5, ink: inkOf(tone, dark, power), move: !still && !calm && !matchMedia('(prefers-reduced-motion:reduce)').matches, ...fit() }, [o])
    const ro = new ResizeObserver(() => w.postMessage({ op: 'size', key, ...fit() })); ro.observe(box)
    return () => { ro.disconnect(); w.postMessage({ op: 'stop', key }); c.remove() }
  }, [id, still, power, calm, cell, tone, dark])
  return <span ref={ref} className="scene" aria-hidden="true" />
})
const VIDEO = /\.(mp4|webm)$/i
/** Bütün programın arka planı: menü, sekmeler ve sayfalar bunun üstünde saydam durur. */
export const Wall = () => {
  const w = useWall(), s = useS((x) => x.settings), dark = useDark(), video = !!w && VIDEO.test(w), dots = !!w && (!!NAMES[w] || (!video && s.dots !== false && !w.startsWith('hazir-')))
  useEffect(() => { document.documentElement.style.setProperty('--ink1', (INKS[s.tone ?? 'mavi'] ?? INKS.mavi)[dark ? 2 : 1]) }, [s.tone, dark])
  if (!w) return null
  return <div className="wall">{dots ? <PixScene id={w} power={s.power ?? 0.25} cell={s.cell ?? 3} /> : video ? <video src={wallUrl(w)} autoPlay loop muted /> : <img src={wallUrl(w)} alt="" />}{!dots && <i style={{ opacity: s.dim }} />}</div>
}
