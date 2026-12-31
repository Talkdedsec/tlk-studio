import { memo, useEffect, useState } from 'react'
import { ICONS, TEXT_H, finer, gridPath, textGrid } from '@shared/pixel'
import yildiz from './art/yildiz.webp'

const shade = (g: string[]) => g.map((r, y) => [...r].map((c, x) => (c === '#' && y / g.length > 0.42 + (((x & 1) * 2 + ((x ^ y) & 1)) / 4) * 0.4 ? '#' : '.')).join(''))
/** Piksel harflerle yazı. px: harf karesinin ekrandaki boyu; büyüdükçe daha ince karelere bölünür. */
export const PixText = memo(({ children, px = 2, className = '', bold }: { children: string; px?: number; className?: string; bold?: boolean }) => {
  const n = px >= 4 ? 2 : 1, g = textGrid(children, n, bold), k = 2 ** n, w = g[0].length
  return <svg className={`pxt ${className}`} role="img" aria-label={children} width={(w / k) * px} height={TEXT_H * px} viewBox={`0 0 ${w} ${TEXT_H * k}`} shapeRendering="crispEdges"><path d={gridPath(g, '#')} fill="currentColor" />{px >= 4 && <path d={gridPath(shade(g), '#')} fill="#0b0f04" opacity={0.2} />}</svg>
})
const paths = new Map<string, [string, string]>()
/** Simge iki kat ince ızgarada çizilir. */
export const Fine = ({ k, g, size, cls }: { k: string; g: string[]; size: number; cls: string }) => { let p = paths.get(k); if (!p) { const q = finer(g); paths.set(k, p = [gridPath(q, 'o'), gridPath(q, '#')]) } return <svg className={cls} aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" style={{ '--px': size + 'px' } as React.CSSProperties}><path d={p[0]} fill="currentColor" opacity={0.28} /><path d={p[1]} fill="currentColor" /></svg> }
type P = { size?: number }
const icon = (k: string) => { const I = ({ size = 14 }: P) => <Fine k={'i:' + k} g={ICONS[k]} size={size >= 20 ? 24 : size > 15 ? 18 : 12} cls="pxi" />; I.displayName = `Px_${k}`; return I }
export const PIX = Object.fromEntries(Object.keys(ICONS).map((k) => [k, icon(k)])) as Record<string, (p: P) => React.JSX.Element>

export type Mood = 'bos' | 'is' | 'bekle' | 'bitti' | 'uyku' | 'dusun' | 'oku' | 'hata' | 'dans'
const ROW: Mood[] = ['bos', 'is', 'bekle', 'bitti', 'uyku', 'dusun', 'oku', 'hata', 'dans']
const SAY: Record<Mood, string> = { bos: 'Yıldız hazır', is: 'Yıldız çalışıyor', bekle: 'Yıldız seni bekliyor', bitti: 'Yıldız sevindi', uyku: 'Yıldız uyuyor', dusun: 'Yıldız düşünüyor', oku: 'Yıldız okuyor', hata: 'Yıldız şaşırdı', dans: 'Yıldız dans ediyor' }
/** Karakter. Her halin iki çizimi vardır; dış kutu gövdeyi, iç kutu yüzü ve kolları oynatır. */
export const Star = ({ mood: given = 'bos', px = 3 }: { mood?: Mood; px?: number }) => {
  const [play, set] = useState<Mood | null>(null), mood = play ?? given, w = 40 * px
  useEffect(() => { if (play) { const t = setTimeout(() => set(null), 3200); return () => clearTimeout(t) } }, [play])
  return <i onClick={() => set(play === 'dans' ? 'bitti' : 'dans')} className={`starling m-${mood}`} role="img" aria-label={SAY[mood]} style={{ width: w, height: w }}><i style={{ maskImage: `url(${yildiz})`, maskSize: `${w * 2}px ${w * 9}px`, '--fy': `${-w * ROW.indexOf(mood)}px`, '--fw': `${-w}px` } as React.CSSProperties} /></i>
}
