/** Mikrofondan gelen 16 kHz sesi cümlelere böler: söz başlayınca toplar, susulunca verir. */
export class Ear {
  private floor = 0.004; private on = false; private loud = 0; private quiet = 0; private said = 0; private pre: Float32Array[] = []; private buf: Float32Array[] = []
  constructor(private rate = 16000, private pause = 1.1, private max = 60) {}
  get speaking() { return this.on }
  reset() { this.on = false; this.loud = this.quiet = this.said = 0; this.pre = []; this.buf = [] }
  /** Cümle bitince sesi, yoksa null döner. */
  feed(b: Float32Array): Float32Array | null {
    let e = 0; for (const x of b) e += x * x
    const r = Math.sqrt(e / b.length), sec = b.length / this.rate, hot = r > Math.max(0.01, this.floor * 3)
    if (!this.on) {
      // Ortam uğultusu yavaş yükselir, hemen iner; sürekli ses konuşma sayılmaz.
      this.floor = r < this.floor ? r : Math.min(0.05, this.floor + (r - this.floor) * Math.min(1, sec * 0.25))
      this.pre.push(b.slice()); while (this.pre.length * sec > 0.6) this.pre.shift()
      this.loud = hot ? this.loud + sec : 0
      if (this.loud < 0.12) return null
      this.on = true; this.buf = this.pre; this.pre = []; this.said = this.loud; this.quiet = 0; return null
    }
    this.buf.push(b.slice()); if (hot) { this.said += sec; this.quiet = 0 } else this.quiet += sec
    const long = this.buf.length * sec >= this.max; if (this.quiet < this.pause && !long) return null
    const l = this.buf, ok = this.said >= 0.25; if (long) this.floor = Math.min(0.05, r); this.reset(); if (!ok) return null
    const out = new Float32Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { out.set(x, i); i += x.length } return out
  }
}
const flat = (s: string) => s.toLowerCase().replace(/\u0307/g, '').replace(/’/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim()
/** Yapay zekâya gitmeyen sözler: yalnız cümlenin tamamı buysa geçerlidir. */
export const order = (s: string): 'stop' | 'off' | 'yes' | 'no' | 'skip' | '' => {
  // Kısa sözü çevirici bazen arka arkaya yazar.
  const t = flat(s).replace(/^(.+?)(?: \1)+$/, '$1')
  return /^(dur|durdur|işi durdur|stop|stop it)$/.test(t) ? 'stop'
    : /^(dinlemeyi (kapat|bırak|durdur)|mi[kt]rofonu kapat|konuşmayı kapat|stop listening|turn off the (mic|microphone))$/.test(t) ? 'off'
    : /^(izin ver|izin veriyorum|onaylıyorum|i allow it|allow it)$/.test(t) ? 'yes'
    : /^(reddet|reddediyorum|izin verme|izin vermiyorum|hayır|deny|deny it|don't allow it|no)$/.test(t) ? 'no'
    : /^(geç|boş ver|skip|skip it)$/.test(t) ? 'skip' : ''
}
const NUM = [/^(bir|birinci|birincisi|1|one|the first|first|first one)$/, /^(iki|ikinci|ikincisi|2|two|second|second one)$/, /^(üç|üçüncü|üçüncüsü|3|three|third|third one)$/, /^(dört|dördüncü|dördüncüsü|4|four|fourth|fourth one)$/]
/** Söylenen seçenek: sırası ya da adı. Hiçbiri değilse söz kendi cevabı sayılır. */
export const choose = (s: string, options: string[]) => {
  const t = flat(s), i = NUM.findIndex((r) => r.test(t)); if (i >= 0 && options[i]) return options[i]
  const hits = options.filter((o) => { const f = flat(o.replace(/\s*\((recommended|önerilen)\)\s*$/i, '')); return f === t || (f.length > 2 && ` ${t} `.includes(` ${f} `)) })
  return hits.length === 1 ? hits[0] : s.trim()
}
const SIGNS: Record<string, string> = { '*': ' yıldız ', '~': ' tilde ', '|': ' boru ', '&': ' ve işareti ', ';': ' noktalı virgül ', '>': ' büyüktür ', '<': ' küçüktür ', $: ' dolar ', '`': ' ters tırnak ', '#': ' diyez ' }
/** İzin istenen iş eksiksiz okunur: işaretler adıyla söylenir. Sığmazsa whole false olur ve sesle izin verilemez. */
export const exact = (s: string, most = 260) => {
  const t = s.replace(/\s+/g, ' ').trim().replace(/[*~|&;><$`#]/g, (c) => SIGNS[c]).replace(/ +/g, ' ').trim()
  return t.length <= most ? { text: t, whole: true } : { text: t.slice(0, t.lastIndexOf(' ', most) > 80 ? t.lastIndexOf(' ', most) : most) + '…', whole: false }
}
/** Cevabın sesli okunacak kısmı: kod, bağlantı ve işaretler çıkar, uzun cevabın başı kalır. */
export const aloud = (s: string, most = 360) => {
  const t = s.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/^\s*\|.*$/gm, ' ').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, ' ')
    .replace(/`([^`]+)`/g, (_, c: string) => c.split(/[\\/]/).pop()!.replace(/\.(chat|md|html|canvas|sketch|pano)$/, '')).replace(/^\s*(#+|[-*+]|\d+\.|>)\s+/gm, '').replace(/[*_~#]+/g, '').replace(/\n+/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => (/[.!?:;…]$/.test(l) ? l : l + '.')).join(' ').replace(/\s+/g, ' ').trim()
  if (t.length <= most) return t
  const cut = t.slice(0, most), i = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? ')); return i > 80 ? cut.slice(0, i + 1) : cut.slice(0, cut.lastIndexOf(' ')) + '…'
}
