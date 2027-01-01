import { keyText } from './os'
import { useEffect } from 'react'

/** Düğme açıklamaları: üzerinde kısa bekleyince ya da Tab ile gelince çıkar. Metin düğmenin `title` alanından okunur, kısayol ayrı kutuda gösterilir. */
/** `data-cut` taşıyan satırda sığmayıp kesilen yazı; hepsi görünüyorsa boş. */
const cutOf = (e: HTMLElement) => e.dataset.cut === undefined ? '' : [...e.querySelectorAll<HTMLElement>('span,em,b')].find((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).textOverflow === 'ellipsis')?.innerText.slice(0, 240) ?? ''
export const Tip = () => {
  useEffect(() => {
    const box = document.createElement('div'); box.className = 'tip'; box.setAttribute('aria-hidden', 'true'); document.body.append(box)
    let on: HTMLElement | null = null, held = '', wait = 0, last = 0
    // Windows'un kendi kutusu ikinci kez çıkmasın diye `title` gösterim boyunca kaldırılır.
    const hide = () => { clearTimeout(wait); if (box.classList.contains('show')) last = performance.now(); box.classList.remove('show'); if (on && held && !on.hasAttribute('title')) { on.setAttribute('title', held); if (on.dataset.tipname) { on.removeAttribute('aria-label'); delete on.dataset.tipname } } on = null; held = '' }
    const show = () => {
      const text = keyText(on?.isConnected ? on.getAttribute('title') ?? cutOf(on) : ''); if (!on || !text || (on.closest('.tools') && !/\((Ctrl|Alt|Shift|F\d|[⌘⌥⇧])/.test(text))) return hide()
      if (on.hasAttribute('title')) held = text; if (held && !on.hasAttribute('aria-label')) { on.setAttribute('aria-label', text); on.dataset.tipname = '1' } on.removeAttribute('title')
      const m = /^(.*?)\s*\(((?:Ctrl|Alt|Shift|F\d|Delete|[⌘⌥⇧])[^)]*)\)$/s.exec(text); box.textContent = m ? m[1] : text; if (m) { const k = document.createElement('kbd'); k.textContent = m[2]; box.append(k) }
      const r = on.getBoundingClientRect(), b = box.getBoundingClientRect(), side = !!on.closest('.tools'), under = r.bottom + 7 + b.height < innerHeight && !on.closest('.composer,.selbar,.side footer')
      const x = side ? r.left - b.width - 8 : r.left + r.width / 2 - b.width / 2, y = side ? r.top + r.height / 2 - b.height / 2 : under ? r.bottom + 7 : r.top - b.height - 7
      box.style.translate = `${Math.round(Math.max(6, Math.min(innerWidth - b.width - 6, x)))}px ${Math.round(Math.max(6, y))}px`; box.classList.add('show')
    }
    const aim = (t: EventTarget | null, ms: number) => { const e = t instanceof Element ? t.closest<HTMLElement>('[title]:not(iframe,webview),[data-tipname],[data-cut]') : null; if (e === on) return; hide(); if (!e) return; on = e; wait = window.setTimeout(show, performance.now() - last < 400 ? 0 : ms) }
    const over = (e: PointerEvent) => { if (!e.buttons) aim(e.target, 350) }, focus = (e: FocusEvent) => { if (e.target instanceof HTMLElement && e.target.matches(':focus-visible')) aim(e.target, 350) }
    const out = (e: PointerEvent) => { if (!e.relatedTarget) hide() }
    addEventListener('pointerover', over, true); addEventListener('pointerout', out, true); addEventListener('focusin', focus); addEventListener('focusout', hide)
    for (const k of ['pointerdown', 'keydown', 'wheel', 'blur']) addEventListener(k, hide, { capture: true, passive: true })
    return () => { hide(); box.remove(); removeEventListener('pointerover', over, true); removeEventListener('pointerout', out, true); removeEventListener('focusin', focus); removeEventListener('focusout', hide); for (const k of ['pointerdown', 'keydown', 'wheel', 'blur']) removeEventListener(k, hide, true) }
  }, [])
  return null
}
