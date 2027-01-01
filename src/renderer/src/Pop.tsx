import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Yazı kutusundan açılan pencere. Tuval kartında kartın kenarına kesilmesin diye kartın dışında açılır; iletişim kutularının altında kalır. */
export const Pop = ({ end, children }: { /** Sağa yaslı açılır. */ end?: boolean; children: ReactNode }) => {
  const mark = useRef<HTMLElement>(null), [at, setAt] = useState<CSSProperties | null>(), to = useRef<Element>(document.body)
  useLayoutEffect(() => {
    const by = mark.current!.parentElement!; if (!by.closest('.card')) return setAt(null)
    const full = document.fullscreenElement; to.current = (full && full !== document.documentElement ? full : by.closest('.app')) ?? document.body
    let was = '', next = 0
    // Tuval kayınca ya da yakınlaşınca pencere düğmesinin yanında kalır.
    const follow = () => {
      next = requestAnimationFrame(follow); const r = by.getBoundingClientRect(), now = [r.left, r.right, r.top, r.bottom, innerWidth, innerHeight].join(); if (now === was) return; was = now
      const up = r.top - 14, low = innerHeight - r.bottom - 14, top = up >= 300 || up >= low
      setAt({ position: 'fixed', zIndex: 45, right: 'auto', left: Math.max(8, Math.min(innerWidth - 308, end ? r.right - 309 : r.left)), maxHeight: Math.min(440, top ? up : low), ...(top ? { bottom: innerHeight - r.top + 5 } : { bottom: 'auto', top: r.bottom + 5 }) })
    }
    follow(); return () => cancelAnimationFrame(next)
  }, [])
  if (at === undefined) return <i ref={mark} hidden />
  const cls = `pop ${end ? 'later' : ''}`; if (!at) return <div className={cls}>{children}</div>
  const stop = (e: { stopPropagation(): void }) => e.stopPropagation()
  return createPortal(<div className={cls} style={at} onPointerDown={stop} onDoubleClick={stop} onContextMenu={stop}>{children}</div>, to.current)
}
