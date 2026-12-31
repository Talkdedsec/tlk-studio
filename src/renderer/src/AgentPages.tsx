import { useEffect, useRef, useState } from 'react'
import { api, useS } from './store'

/** Ajanların tarayıcı sayfaları. Panel kapanınca da çalışsınlar diye hep açık durur: seçili olan yan paneldeki yerine oturur, diğerleri görünmez bekler. */
export const AgentPages = () => {
  const webs = useS((s) => s.webs), of = useS((s) => s.webOf), dock = useS((s) => s.dock), kind = useS((s) => s.dockKind), [r, setR] = useState<DOMRect | null>(null)
  const show = dock && kind === 'web' && webs.includes(of)
  useEffect(() => {
    if (!show) return setR(null)
    const e = document.querySelector('.webslot'); if (!e) return
    const put = () => setR(e.getBoundingClientRect()), o = new ResizeObserver(put); o.observe(e); o.observe(document.body); put(); return () => o.disconnect()
  }, [show, of])
  // Taşınan sohbetin sayfası yeniden açılmasın diye anahtar sırayla değil, ilk adla tutulur.
  return <>{webs.map((w) => { const on = show && w === of && !!r; return <div key={keyOf(w)} className={`agentpage ${on ? 'on' : ''}`} style={on ? { left: r!.x, top: r!.y, width: r!.width, height: r!.height } : undefined}><One of={w} /></div> })}</>
}
const ids = new Map<string, number>(); let n = 0
useS.subscribe((s, o) => { if (s.webs === o.webs) return; if (s.webs.length === o.webs.length) s.webs.forEach((w, i) => { const k = ids.get(o.webs[i]); if (w !== o.webs[i] && !o.webs.includes(w) && k !== undefined) { ids.delete(o.webs[i]); ids.set(w, k) } }); for (const w of [...ids.keys()]) if (!s.webs.includes(w)) ids.delete(w) })
const keyOf = (w: string) => { let k = ids.get(w); if (k === undefined) ids.set(w, (k = ++n)); return k }
const One = ({ of }: { of: string }) => {
  const ref = useRef<HTMLElement & { getWebContentsId(): number }>(null), name = useRef(of); name.current = of
  // Sayfa ekranda kaldıysa yeniden açma isteğine de aynı sayfa cevap verir.
  useEffect(() => { const w = ref.current!; let ok = false; const say = () => void api.web.greet(name.current, w.getWebContentsId()).catch(() => {}), up = () => { ok = true; say() }, off = api.on((e) => { if (ok && e.type === 'web' && e.open && e.of === name.current) say() }); w.addEventListener('dom-ready', up, { once: true }); return () => { off(); w.removeEventListener('dom-ready', up) } }, [])
  // Ajan tıklayınca imleç kullanıcının yazdığı yerden çıkmasın: fare sayfanın üstünde değilse odak geri verilir.
  useEffect(() => { const w = ref.current!, back = (e: FocusEvent) => { const old = e.relatedTarget as HTMLElement | null; if (!w.matches(':hover') && old?.isConnected) old.focus({ preventScroll: true }) }; w.addEventListener('focus', back); return () => w.removeEventListener('focus', back) }, [])
  return <webview ref={ref as never} src="about:blank" partition="persist:web" />
}
