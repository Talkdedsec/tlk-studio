/** Nokta baskıları ayrı iş parçasında çizer; arayüz hiç beklemez. */
import { print, type Tone } from '@shared/dots'
import { DRAWN, drawn } from '@shared/draw'
interface Show { c: OffscreenCanvas; ctx: OffscreenCanvasRenderingContext2D; src: Tone; out: Uint8Array; img: ImageData; px: Uint32Array; ink: number; at: number; move: boolean; t: number; draw?: string }
const live = new Map<number, Show>(), tones = new Map<string, Promise<Tone>>()
/** Kullanıcının resmi küçültülür ve tonu açılır; en koyu yer dolu, en açık yer boş kalır. */
const stretch = (v: Uint8Array) => { const n = new Uint32Array(256); for (const x of v) n[x]++; let a = 0, b = 255; for (let s = 0; a < 254 && (s += n[a]) < v.length * 0.02;) a++; for (let s = 0; b > a + 1 && (s += n[b]) < v.length * 0.04;) b--; for (let i = 0; i < v.length; i++) v[i] = Math.max(0, Math.min(255, ((v[i] - a) / (b - a)) * 255)) }
const load = (url: string, auto: boolean) => { let p = tones.get(url); if (!p) tones.set(url, p = (async () => { const full = await createImageBitmap(await (await fetch(url)).blob()), k = Math.min(1, 960 / full.width), b = k < 1 ? await createImageBitmap(full, { resizeWidth: Math.round(full.width * k), resizeHeight: Math.max(1, Math.round(full.height * k)), resizeQuality: 'medium' }) : full, g = new OffscreenCanvas(b.width, b.height).getContext('2d')!; g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, b.width, b.height).data, v = new Uint8Array(b.width * b.height); for (let i = 0; i < v.length; i++) v[i] = d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114; if (auto) stretch(v); return { w: b.width, h: b.height, v } })()); p.catch(() => tones.delete(url)); return p }
const size = (s: Show, w: number, h: number) => { s.c.width = w; s.c.height = h; s.out = new Uint8Array(w * h); s.img = new ImageData(w, h); s.px = new Uint32Array(s.img.data.buffer) }
/** Kodla çizilenler kendi hareket eder; duran küçük resim 40. saniyesini gösterir. */
const show = (s: Show) => { if (s.draw) s.src = drawn(s.draw, s.c.width, s.c.height, 40 + s.t++ / 8, s.src); print(s.src, s.c.width, s.c.height, s.out, s.at, s.draw || !s.move ? -1 : s.t++); for (let i = 0; i < s.px.length; i++) s.px[i] = s.out[i] ? s.ink : 0; s.ctx.putImageData(s.img, 0, 0) }
const gone = new Set<number>()
let on = true
self.onmessage = async ({ data: m }: MessageEvent) => {
  if (m.op === 'on') { on = m.on; return } if (m.op === 'hold') { hold = m.hold; return } if (m.op === 'stop') { if (!live.delete(m.key)) gone.add(m.key); return }
  if (m.op === 'size') { const s = live.get(m.key); if (s && (s.c.width !== m.w || s.c.height !== m.h)) { size(s, m.w, m.h); show(s) } return }
  const c = m.canvas as OffscreenCanvas, draw = DRAWN[m.id] && (m.id as string), src = draw ? { w: 0, h: 0, v: new Uint8Array() } : await load(m.url, m.auto).catch(() => null); if (!src || gone.delete(m.key)) return
  const s = { c, ctx: c.getContext('2d')!, src, ink: m.ink, at: m.at, move: m.move, t: 0, draw } as Show; size(s, m.w, m.h); live.set(m.key, s); show(s)
}
let hold = false
setInterval(() => { if (on && !hold) for (const s of live.values()) if (s.move) show(s) }, 125)
