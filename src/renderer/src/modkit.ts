/** Modların ekrandan bağımsız kuralları: biçimin süzülmesi, izin ve hız sınırı, tuş eşleşmesi. */
export const NEED: Record<string, string> = { 'files.list': 'files.list', 'notes.read': 'notes.read', 'notes.write': 'notes.write', 'cards.add': 'cards.add', 'chats.list': 'chats.read', 'chats.read': 'chats.read', 'chats.send': 'chats.send', 'ai.ask': 'ai.ask', 'net.fetch': 'internet', run: 'komut' }
export const FREE = ['data.get', 'data.set', 'toast', 'open', 'page.open']
/** Betik ve sayfa aynı denetimden geçer. */
export const allowed = (ad: string, perms: string[]) => { if (FREE.includes(ad)) return; const need = Object.hasOwn(NEED, ad) ? NEED[ad] : ''; if (!need) throw new Error(`Böyle bir işlev yok: ${ad}`); if (!perms.includes(need)) throw new Error(`İzin yok: ${ad}`) }
/** Olayın istediği izin; komut, düğme, açılış ve tema izin istemez. */
export const hears = (olay: string, perms: string[]) => ['command', 'button', 'start', 'theme'].includes(olay) || (olay === 'chat' && perms.includes('chats.read')) || ((olay === 'tab' || olay === 'note') && perms.includes('files.list'))

const LIMITS: Record<string, [number, number]> = { toast: [4, 10e3], open: [6, 10e3], 'page.open': [6, 10e3], 'cards.add': [10, 60e3], 'chats.send': [20, 600e3], 'notes.write': [60, 60e3], 'net.fetch': [60, 60e3], run: [30, 60e3] }
const used = new Map<string, number[]>()
/** Bir işlev belli sürede en çok kaç kez çalışır. */
export const spend = (id: string, ad: string, now = Date.now()) => { const m = LIMITS[ad]; if (!m) return true; const k = `${id}|${ad}`, l = (used.get(k) ?? []).filter((t) => now - t < m[1]), ok = l.length < m[0]; if (ok) l.push(now); used.set(k, l); return ok }

interface Press { key: string; code?: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; getModifierState?: (k: string) => boolean }
/** Tuşun mod kısayolu yazımı; AltGr ile yazılan harfler kısayol sayılmaz. */
export const modCombo = (e: Press) => { if (e.getModifierState?.('AltGraph')) return ''; const c = /^(?:Key([A-Z])|Digit(\d)|(F\d{1,2}))$/.exec(e.code ?? ''), k = (c ? c[1] ?? c[2] ?? c[3] : e.key).toLowerCase(); return /^([a-z0-9]|f\d{1,2})$/.test(k) ? [e.ctrlKey || e.metaKey ? 'ctrl' : '', e.altKey ? 'alt' : '', e.shiftKey ? 'shift' : '', k].filter(Boolean).join('+') : '' }

// --- biçim
/** Üst düzeydeki ayırıcıdan böler; ayraç ve tırnak içine girmez. */
const split = (s: string, at: (c: string) => boolean) => { const out: string[] = []; let d = 0, q = '', last = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '\\') i++; else if (c === q) q = '' } else if (c === '"' || c === "'") q = c; else if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; else if (!d && at(c)) { out.push(s.slice(last, i)); last = i + 1 } } out.push(s.slice(last)); return out.map((x) => x.trim()).filter(Boolean) }
/** html, body, :root ve .app ile başlayan seçiciler ana pencereye çevrilir. */
export const aim = (sel: string) => split(sel, (c) => c === ',').map((p) => {
  if (/:scope/.test(p)) return p
  const root = /^(?::root|html)((?:\[[^\]]*\])*)(?=$|[\s>])/.exec(p); if (!root) return p.replace(/^(?:body|\.app)(?=$|[\s>])/, ':scope')
  const rest = p.slice(root[0].length).replace(/^\s*>?\s*(?:body|\.app)(?=$|[\s>])/, '').trim()
  return [root[1] && `:root${root[1]}`, ':scope', rest].filter(Boolean).join(' ')
}).join(', ')
/** Seçicilerden biri ana pencerenin kendisini mi hedefliyor? */
export const onRoot = (sel: string) => split(sel, (c) => c === ',').some((p) => /:scope|&/.test(split(p, (c) => /[\s>+~]/.test(c)).at(-1) ?? ''))
/** Soru ekrandayken de geçerli kalanlar: yalnız renkler ve köşeler. */
const CALM = /^(--[\w-]+|color|caret-color|accent-color|background(-color|-image|-position(-[xy])?|-size|-repeat)?|border(-(top|right|bottom|left|block|inline))?-color|border(-\w+)*-radius|scrollbar-color|cursor)$/
const NEVER = /^(-webkit-)?app-region$|^all$/
/** Ana pencerenin kendisinde izin sorularını saklayabilecek ya da kaydırabilecek olanlar. */
const FIXED = /^(-webkit-)?(opacity|visibility|transform.*|translate|rotate|scale|zoom|perspective.*|offset.*|(backdrop-)?filter|clip.*|mask.*|contain.*|content-visibility|will-change|pointer-events|animation.*|transition.*|z-index|position|inset.*|top|left|right|bottom|mix-blend-mode|view-transition.*)$/
const TOP = 40
/** Bildirimleri iki gruba ayırır: her zaman geçerli olanlar ve izin sorusu varken duranlar. */
export const sift = (body: string, root = false) => {
  const calm: string[] = [], bold: string[] = []
  for (const d of split(body, (c) => c === ';')) {
    const i = d.indexOf(':'), k = d.slice(0, i).trim(); let v = d.slice(i + 1).trim(); if (i < 1 || !v || NEVER.test(k)) continue
    if (k === 'z-index') { const m = /^(-?\d+)(\s*!important)?$/.exec(v); if (!m && !/^auto/.test(v)) continue; if (m) v = Math.min(TOP, +m[1]) + (m[2] ?? '') }
    if (CALM.test(k)) calm.push(`${k}:${v}`); else if (!root || !(FIXED.test(k) || (k === 'display' && /none/.test(v)))) bold.push(`${k}:${v}`)
  }
  return { calm: calm.join(';'), bold: bold.join(';') }
}
/** Modların ulaşamadığı yerler: izin soruları, onay pencereleri ve modları kapatan ayar bölümü. */
export const CLOSED = '.ask, .hard, .modpage'
/** Modun biçimini ana pencereyle sınırlar. Tarayıcının kendi ayrıştırıcısını kullanır; yarım kalan ayraç dışarı taşamaz. */
export const confine = (id: string, css: string) => {
  const sheet = new CSSStyleSheet(); sheet.replaceSync(css)
  const moves = [...sheet.cssRules].filter((r) => r instanceof CSSKeyframesRule).map((r) => (r as CSSKeyframesRule).name), own = (n: string) => `mod-${id}-${n}`
  const name = (t: string) => moves.reduce((s, m) => s.replace(new RegExp(`(^|[\\s,:])${m.replace(/[^\w-]/g, '\\$&')}(?=$|[\\s,;!])`, 'g'), `$1${own(m)}`), t)
  const free: string[] = [], fonts: string[] = []
  // Yazı tipi adları moda özel olur; programın kendi yazı tipi değiştirilip sorulardaki harfler bozulamaz.
  for (const r of sheet.cssRules) if (r instanceof CSSFontFaceRule) { const n = r.style.getPropertyValue('font-family').replace(/^["']|["']$/g, '').trim(); if (n && !fonts.includes(n)) fonts.push(n) }
  const plain = (n: string) => n.replace(/[^\w-]/g, '-'), face = (t: string) => fonts.reduce((s, f) => { const e = f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return s.replace(new RegExp(`"${e}"|'${e}'|(?<=^|[\\s,:])${e}(?=$|[\\s,;!])`, 'g'), `"${own(plain(f))}"`) }, t)
  const local = (d: string) => (/^(-webkit-)?animation(-name)?:/.test(d) ? name(d) : /^font(-family)?:/.test(d) ? face(d) : d)
  for (const r of sheet.cssRules) if (r instanceof CSSFontFaceRule) { const f = r.style.getPropertyValue('font-family').replace(/^["']|["']$/g, '').trim(), src = r.style.getPropertyValue('src'); if (f && src) free.push(`@font-face{font-family:"${own(plain(f))}";src:${src};${['font-weight', 'font-style', 'font-stretch', 'unicode-range'].map((k) => [k, r.style.getPropertyValue(k)]).filter((x) => x[1]).map(([k, v]) => `${k}:${v}`).join(';')}}`) }
  const walk = (rules: CSSRuleList, over = ''): { calm: string; bold: string } => {
    let calm = '', bold = ''; const put = (sel: string, body: string) => { const x = sift(body, onRoot(sel)); if (x.calm) calm += `${sel}{${x.calm}}\n`; if (x.bold) bold += `${sel}{${split(x.bold, (c) => c === ';').map(local).join(';')}}\n` }
    for (const r of rules) {
      if (r instanceof CSSStyleRule) {
        const own = over ? (r.selectorText.includes('&') ? r.selectorText.replaceAll('&', `:is(${over})`) : split(r.selectorText, (c) => c === ',').map((p) => `:is(${over}) ${p}`).join(', ')) : aim(r.selectorText)
        put(own, r.style.cssText); if (r.cssRules.length) { const x = walk(r.cssRules, own); calm += x.calm; bold += x.bold }
      } else if (r instanceof CSSMediaRule || r instanceof CSSSupportsRule || r instanceof CSSContainerRule) { const x = walk(r.cssRules, over), head = r.cssText.slice(0, r.cssText.indexOf('{')); if (x.calm) calm += `${head}{${x.calm}}\n`; if (x.bold) bold += `${head}{${x.bold}}\n` }
      else if (r instanceof CSSKeyframesRule && !over) free.push(`@keyframes ${own(r.name)}{${[...r.cssRules].map((k) => { const x = sift((k as CSSKeyframeRule).style.cssText); return `${(k as CSSKeyframeRule).keyText}{${[x.calm, x.bold].filter(Boolean).join(';')}}` }).join('')}}`)
      else if ('style' in r && over) put(over, (r as unknown as { style: CSSStyleDeclaration }).style.cssText)
    }
    return { calm, bold }
  }
  const x = walk(sheet.cssRules)
  return `${free.join('\n')}\n@scope (.app) to (${CLOSED}) {\n${x.calm}}\n@scope (.app:not(:has(.ask))) to (${CLOSED}) {\n${x.bold}}`
}
const TEXT = ['font-family', 'font-weight', 'font-style', 'font-stretch', 'letter-spacing', 'word-spacing', 'line-height', 'text-transform', 'text-indent', 'text-align', 'text-shadow', 'direction', 'writing-mode', 'visibility', 'white-space', '-webkit-text-fill-color', '-webkit-text-security']
const HELD = ['--bg', '--panel', '--card', '--up', '--line', '--ink', '--dim', '--grid', '--red', '--green', '--amber', '--acc', '--on', '--text', '--scale']
/** Soruların ve pencerelerin görünümünü programın kendi değerlerine sabitler; önemli işaretli katman moddan üstündür. */
export const guardCss = (value: (k: string) => string, body: (k: string) => string = () => '') => { const same = TEXT.filter((k) => k !== '-webkit-text-fill-color').map((k) => [k, body(k)]).filter((x) => x[1]).map(([k, v]) => `${k}:${v}!important`).join(';'); return `@layer koruma {
.app { opacity:1!important; visibility:visible!important; transform:none!important; filter:none!important; clip-path:none!important; mask:none!important; pointer-events:auto!important; animation:none!important; translate:none!important; rotate:none!important; scale:none!important; perspective:none!important; contain:none!important }
.app :is(${CLOSED}) { ${HELD.map((k) => [k, value(k).trim()]).filter((x) => x[1]).map(([k, v]) => `${k}:${v}!important`).join(';')} }
.app :is(${CLOSED}) { color:var(--ink)!important; -webkit-text-fill-color:currentcolor!important; cursor:auto!important; ${same} }
.app .ask { background:var(--card)!important; font-size:var(--text)!important }
.app .hard { font-size:${body('font-size') || '13.5px'}!important; z-index:200!important }
}` }
