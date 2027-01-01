// Bu işlevler metin olarak sayfaya gönderilir ve sayfanın kendi kodundan ayrı bir ortamda çalışır; dışarıdan hiçbir şey kullanamazlar.
/** Sayfayı kısa metne çevirir ve tıklanabilen öğeleri numaralar. Sayı verilirse yalnız o öğenin adını döner. */
export const READ = function READ(only?: number): unknown {
  const g = globalThis as any, A = 'a[href],button,input,select,textarea,summary,[contenteditable=""],[contenteditable="true"],[onclick],[role=button],[role=link],[role=tab],[role=menuitem],[role=checkbox],[role=radio],[role=switch],[role=option],[role=combobox],[role=textbox]'
  const cut = (t: string, n = 140) => { t = t.replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + '…' : t }
  const name = (e: any) => cut(e.getAttribute('aria-label') || [...(e.labels ?? [])].map((l: any) => l.innerText).join(' ') || (/^(submit|button|reset)$/.test(e.type) && e.value) || (e.tagName === 'SELECT' ? '' : e.innerText) || e.placeholder || e.title || e.querySelector?.('img[alt]')?.alt || e.querySelector?.('svg title')?.textContent || e.querySelector?.('svg[aria-label]')?.getAttribute('aria-label') || e.name || (e.tagName === 'A' ? e.getAttribute('href') ?? '' : ''))
  if (only) { const e = g.__at?.[only]; return e ? name(e) : '' }
  const at: (Element | null)[] = (g.__at = [null]), out: string[] = []; let buf = ''
  const flush = () => { const t = buf.replace(/\s+/g, ' ').trim(); if (t) out.push(t); buf = '' }
  const walk = (n: any) => {
    if (n.nodeType === 3) { buf += n.data; return }
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|HEAD)$/.test(n.tagName) || n.getAttribute('aria-hidden') === 'true') return
    const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden') return
    if (n.matches(A) && n.type !== 'hidden') {
      const r = n.getBoundingClientRect(); if (!r.width && !r.height) return
      const i = at.push(n) - 1, tag = n.tagName, kind = n.type === 'file' && tag === 'INPUT' ? 'dosya alanı' : tag === 'A' ? 'bağlantı' : tag === 'SELECT' ? 'seçim' : tag === 'TEXTAREA' || n.isContentEditable || (tag === 'INPUT' && !/^(button|submit|reset|checkbox|radio|file|image)$/.test(n.type)) ? 'yazı alanı' : /^(checkbox|radio)$/.test(n.type) ? 'işaret' : 'düğme'
      let x = `[${i}] ${kind} “${name(n)}”`
      if (kind === 'işaret') x += n.checked ? ' (seçili)' : ''
      else if (tag === 'SELECT') x += ` = ${cut(n.selectedOptions[0]?.text ?? '')} {${[...n.options].slice(0, 25).map((o: any) => cut(o.text, 40)).join(' | ')}}`
      else if (kind === 'yazı alanı' && n.value) x += n.type === 'password' ? ' = (••••)' : ` = ${cut(n.value)}`
      if (n.disabled) x += ' (kapalı)'
      flush(); out.push(x); return
    }
    if (n.tagName === 'IFRAME') { flush(); out.push('(içeride başka sayfa: ' + cut(n.src ?? '') + ')'); return }
    if (n.tagName === 'IMG') { if (n.alt) buf += ` (resim: ${cut(n.alt, 80)}) `; return }
    const block = !/^inline/.test(s.display) && s.display !== 'contents'; if (block) flush()
    const h = /^H([1-6])$/.exec(n.tagName); if (h) buf += '#'.repeat(+h[1]) + ' '
    for (const c of (n.shadowRoot ?? n).childNodes) walk(c)
    if (block) flush(); else if (n.tagName === 'BR') flush()
  }
  if (document.body) walk(document.body); flush()
  if ([...document.querySelectorAll('input[type=file]')].some((e: any) => !at.includes(e))) out.push('(Sayfada dosya yükleme yeri var: web_yukle)')
  return { url: location.href, title: document.title, text: out.join('\n') }
}
/** Basılınca ne olacağını söyler: düğmenin görünen ve gizli bütün adları; Enter’da gönderilecek formun düğmesi. Ne olacağı bilinmiyorsa loose. */
export const HIT = function HIT(no: number, enter: boolean) {
  const e: any = no ? (globalThis as any).__at?.[no] : document.activeElement, all = (x: any) => [...new Set([x.getAttribute('aria-label'), x.innerText, x.value, x.title, x.querySelector?.('img[alt]')?.alt, x.querySelector?.('svg[aria-label]')?.getAttribute('aria-label')].filter(Boolean).map((t: string) => t.replace(/\s+/g, ' ').trim()))].join(' / ').slice(0, 160)
  if (!e || e === document.body) return { label: '', loose: false }
  if (!enter || /^(A|BUTTON|SUMMARY)$/.test(e.tagName) || /^(button|submit|image|reset)$/.test(e.type)) return { label: all(e), loose: false }
  if (/^(checkbox|radio)$/.test(e.type)) return { label: '', loose: false }
  if (e.type === 'search' || e.getAttribute('role') === 'searchbox' || e.closest('[role=search]') || /\b(q|query|search|arama|ara)\b/i.test(`${e.name} ${e.id} ${e.placeholder}`)) return { label: '', loose: false }
  const b = e.tagName === 'INPUT' && e.form?.querySelector('button:not([type=button]):not([type=reset]),input[type=submit],input[type=image]')
  return b ? { label: all(b), loose: false } : { label: '', loose: true }
}
/** Öğeyi görünür yere getirir, basılacak noktayı verir. */
export const POINT = async function POINT(no: number) {
  const e = (globalThis as any).__at?.[no]; if (!e) throw new Error('Bu numarada öğe yok; web_oku ile yeniden bak')
  if (!e.isConnected) throw new Error('Öğe sayfadan kalkmış; web_oku ile yeniden bak')
  if (e.type === 'file') throw new Error('Bu bir dosya alanı; web_yukle kullan')
  if (e.disabled) throw new Error('Öğe devre dışı, basılamıyor')
  e.closest('a[target]')?.removeAttribute('target'); e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); await new Promise((r) => setTimeout(r, 80))
  const r = [...e.getClientRects()].find((q: DOMRect) => q.width && q.height) ?? e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
  let t: any = document.elementFromPoint(x, y); while (t?.shadowRoot?.elementFromPoint(x, y) && t.shadowRoot.elementFromPoint(x, y) !== t) t = t.shadowRoot.elementFromPoint(x, y)
  if (t && t !== e && !e.contains(t) && !t.contains(e) && ![...(e.labels ?? [])].some((l: any) => l.contains(t))) throw new Error('Öğenin üstünde başka bir şey var: ' + (t.innerText || t.tagName).slice(0, 80))
  return { x, y }
}
/** Dosya kutusunu bulur: numaralı öğenin kendisi, içindeki ya da etiketinin kutusu; numara yoksa açık penceredeki ve türü uyan kutu. */
export const FILE = function FILE(no: number, files: string[]) {
  const is = (e: any) => e?.tagName === 'INPUT' && e.type === 'file' && !e.disabled
  if (no) { const e = (globalThis as any).__at?.[no]; if (!e?.isConnected) throw new Error('yok'); return is(e) ? e : is(e.control) ? e.control : is(e.closest('label')?.control) ? e.closest('label').control : e.querySelector('input[type=file]:not(:disabled)') }
  const all: any[] = [], walk = (r: any) => { for (const e of r.querySelectorAll('*')) { if (is(e)) all.push(e); if (e.shadowRoot) walk(e.shadowRoot) } }; walk(document)
  const kind = (f: string) => { const x = f.split('.').pop()!.toLowerCase(); return /^(mp4|mov|webm|m4v|avi|mkv)$/.test(x) ? 'video/' : /^(jpe?g|png|gif|webp|heic|avif|bmp)$/.test(x) ? 'image/' : /^(mp3|wav|m4a|ogg|flac)$/.test(x) ? 'audio/' : '' }
  const fits = (e: any) => { const a = (e.accept ?? '').toLowerCase(); return !a || files.every((f) => { const k = kind(f), x = '.' + f.split('.').pop()!.toLowerCase(); return a.includes(x) || a.includes('*/*') || (!!k && a.includes(k)) }) }
  const score = (e: any) => (e.closest('[role=dialog],dialog') ? 2 : 0) + (files.length < 2 || e.multiple ? 1 : 0)
  return all.filter(fits).sort((x, y) => score(y) - score(x))[0] ?? null
}
/** Alanı yazmaya hazırlar; seçim, tarih gibi alanları kendisi doldurur. */
export const FILL = function FILL(no: number, text: string, local: boolean) {
  const e = (globalThis as any).__at?.[no]; if (!e?.isConnected) throw new Error('Bu numarada öğe yok; web_oku ile yeniden bak')
  const id = `${e.name} ${e.id} ${e.autocomplete} ${e.placeholder} ${e.getAttribute('aria-label')}`
  if (!local && (e.type === 'password' || /\bcc-|one-time-code|card.?(number|no)|kart.?(no|numara)|\b(cvv|cvc|iban|tckn)\b|kimlik.?no|passport/i.test(id))) throw new Error('Şifre, kart ve kimlik alanlarını kullanıcı kendisi doldurur; ona söyle')
  if (e.disabled || e.readOnly) throw new Error('Bu alana yazılamıyor')
  const tell = () => { e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })) }
  if (e.tagName === 'SELECT') { const o = [...e.options].find((q: any) => q.text.trim() === text.trim() || q.value === text) as any; if (!o) throw new Error('Bu seçenek listede yok'); e.value = o.value; tell(); return 'oldu' }
  if (/^(checkbox|radio|button|submit|file|image|reset)$/.test(e.type)) throw new Error('Bu bir yazı alanı değil; web_tikla kullan')
  if (/^(date|time|month|week|datetime-local|color|range)$/.test(e.type)) { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(e, text); tell(); return 'oldu' }
  e.scrollIntoView({ block: 'center', behavior: 'instant' }); e.focus()
  if (e.select) e.select(); else if (e.isContentEditable) { const r = document.createRange(); r.selectNodeContents(e); const s = getSelection()!; s.removeAllRanges(); s.addRange(r) } else throw new Error('Bu bir yazı alanı değil')
  return 'yaz'
}
// İçteki tarayıcıda klavye ve fare taklit edilmez: tuşlar pencerede odakta olan yere, yani kullanıcının yazı kutusuna düşebiliyor. Aynı iş sayfanın içinden yapılır.
export const CLICK = function CLICK(no: number, x: number, y: number) {
  const e = (globalThis as any).__at[no]; let t: any = document.elementFromPoint(x, y); while (t?.shadowRoot?.elementFromPoint(x, y) && t.shadowRoot.elementFromPoint(x, y) !== t) t = t.shadowRoot.elementFromPoint(x, y)
  if (!t || !e.contains(t)) t = e
  const o = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, button: 0, detail: 1 }, p = { ...o, pointerId: 1, pointerType: 'mouse', isPrimary: true }
  for (const n of ['pointerover', 'pointermove']) t.dispatchEvent(new PointerEvent(n, p)); for (const n of ['mouseover', 'mousemove']) t.dispatchEvent(new MouseEvent(n, o))
  t.dispatchEvent(new PointerEvent('pointerdown', { ...p, buttons: 1 })); if (t.dispatchEvent(new MouseEvent('mousedown', { ...o, buttons: 1 }))) e.focus?.({ preventScroll: true })
  t.dispatchEvent(new PointerEvent('pointerup', p)); t.dispatchEvent(new MouseEvent('mouseup', o)); if (t.click) t.click(); else t.dispatchEvent(new MouseEvent('click', o))
}
export const TYPE = function TYPE(text: string) { if (!document.execCommand(text ? 'insertText' : 'delete', false, text)) { const e = document.activeElement as any; if (e?.value) throw new Error('Alana yazılamadı') } }
export const KEY = function KEY(key: string, code: string, num: number) {
  const e: any = document.activeElement ?? document.body, o = { key, code, keyCode: num, which: num, bubbles: true, cancelable: true, composed: true }, go = e.dispatchEvent(new KeyboardEvent('keydown', o))
  if (go && key === 'Enter') { if (e.tagName === 'TEXTAREA' || e.isContentEditable) document.execCommand('insertText', false, '\n'); else if (e.form) { const b = e.form.querySelector('button:not([type=button]):not([type=reset]),input[type=submit],input[type=image]'); if (e.tagName === 'INPUT') { if (b) b.click(); else e.form.requestSubmit() } else e.click?.() } else if (e !== document.body) e.click?.() }
  else if (go && key === ' ' && /^(BUTTON|SUMMARY)$|^INPUT$/.test(e.tagName) && !/^(text|search|email|url|tel|number|password)$/.test(e.type)) e.click()
  else if (go && key === ' ' && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA')) document.execCommand('insertText', false, ' ')
  else if (go && key === 'Backspace') document.execCommand('delete')
  else if (go && key === 'Tab') { const l = [...document.querySelectorAll<HTMLElement>('a[href],button,input,select,textarea,[tabindex]')].filter((q) => q.tabIndex >= 0 && q.offsetParent && !(q as any).disabled); l[(l.indexOf(e) + 1) % l.length]?.focus() }
  else if (go && /^(PageDown|PageUp|ArrowDown|ArrowUp)$/.test(key) && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)) scrollBy({ top: (key.endsWith('Down') ? 1 : -1) * (key.startsWith('Page') ? innerHeight * 0.9 : 60), behavior: 'instant' })
  e.dispatchEvent(new KeyboardEvent('keyup', o))
}
