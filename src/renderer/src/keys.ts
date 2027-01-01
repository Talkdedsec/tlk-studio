import { keyText } from './os'
import { modKey, modsOff, useMods } from './Mods'
import { modCombo } from './modkit'
import { flipTalk } from './Talk'
import { closeTab, dirOfActive, get, make, openTab, patchSettings, place, reopen, reveal, toast, useS } from './store'
/** Bütün kısayollar: ad, varsayılan tuş, iş. always: terminaldeyken de çalışır. */
export interface Act { label: string; key: string; always?: boolean; run: (e?: KeyboardEvent) => void }
const cycle = (d: number) => { const s = get().settings, t = s.tabs, i = t.indexOf(s.active ?? ''); if (t.length) openTab(t[(i + d + t.length) % t.length]) }
const fresh = (tab: boolean) => void make(dirOfActive(), 'chat').then((p) => { if (!p) return; const st = get(), a = st.settings.active, v = a ? st.settings.views[a] : undefined; if (!tab && a?.endsWith('.canvas') && st.canv[a]) { let x = (-(v?.x ?? 0) + 300) / (v?.z ?? 1), y = (-(v?.y ?? 0) + 120) / (v?.z ?? 1); while (st.canv[a].doc.nodes.some((n) => n.type !== 'group' && Math.abs(n.x - x) < 12 && Math.abs(n.y - y) < 12)) { x += 36; y += 36 } place(a, p, x, y) } else openTab(p) })
const dock = (k: 'term' | 'web' | 'files' | 'helper') => { const s = get(); useS.setState(s.dock && s.dockKind === k ? { dock: false } : { dock: true, dockKind: k }) }
export const ACTS: Record<string, Act> = {
  palette: { label: 'Ara', key: 'ctrl+k', always: true, run: () => useS.setState((s) => ({ palette: !s.palette })) },
  prefs: { label: 'Ayarlar', key: 'ctrl+,', always: true, run: () => useS.setState((s) => ({ prefs: !s.prefs })) },
  helper: { label: 'Yardımcıyı göster', key: 'ctrl+m', always: true, run: () => dock('helper') },
  files: { label: 'Dosyaları göster', key: 'ctrl+shift+e', always: true, run: () => dock('files') },
  dock: { label: 'Yan paneli göster', key: 'ctrl+shift+b', always: true, run: () => useS.setState((s) => ({ dock: !s.dock })) },
  full: { label: 'Tam ekran', key: 'f11', always: true, run: () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()) },
  side: { label: 'Kenar çubuğunu göster', key: 'ctrl+b', run: () => useS.setState((s) => ({ side: !s.side })) },
  next: { label: 'Sonraki sekme', key: 'ctrl+tab', always: true, run: () => cycle(1) },
  prev: { label: 'Önceki sekme', key: 'ctrl+shift+tab', always: true, run: () => cycle(-1) },
  chat: { label: 'Yeni sohbet', key: 'ctrl+n', run: () => fresh(false) },
  tab: { label: 'Yeni sekmede sohbet', key: 'ctrl+t', run: () => fresh(true) },
  note: { label: 'Yeni not', key: 'ctrl+alt+n', run: () => void make(dirOfActive(), 'md').then((p) => p && openTab(p)) },
  canvas: { label: 'Yeni tuval', key: 'ctrl+alt+t', run: () => void make(dirOfActive(), 'canvas').then((p) => p && openTab(p)) },
  term: { label: 'Terminali göster', key: 'ctrl+shift+"', always: true, run: () => dock('term') },
  web: { label: 'Tarayıcıyı göster', key: 'ctrl+shift+u', always: true, run: () => dock('web') },
  theme: { label: 'Koyu ya da açık tema', key: 'ctrl+alt+k', run: () => void patchSettings({ theme: document.documentElement.dataset.theme === 'light' ? 'dark' : 'light' }) },
  reopen: { label: 'Kapanan sekmeyi aç', key: 'ctrl+shift+t', run: reopen },
  close: { label: 'Sekmeyi kapat', key: 'ctrl+w', run: () => { const a = get().settings.active; if (a) closeTab(a) } },
  voice: { label: 'Sesle yaz, bitir', key: 'ctrl+shift+d', run: () => { const l = [...document.querySelectorAll<HTMLElement>('[data-voice]')].filter((x) => x.offsetParent), b = l.find((x) => x.classList.contains('rec')) ?? l.find((x) => x.closest('.composer')?.contains(document.activeElement)) ?? l[0]; if (b) b.click(); else toast('Önce bir sohbet aç') } },
  talk: { label: 'Yardımcıyla sesle konuş, kapat', key: 'ctrl+shift+m', always: true, run: flipTalk },
  jump: { label: 'Bekleyen sohbete git', key: 'ctrl+j', run: () => { const r = get().recent.find((x) => x.status === 'needs') ?? get().recent.find((x) => x.status === 'done'); if (r) reveal(r.path); else toast('Seni bekleyen sohbet yok') } }
}
export const keyOf = (id: string) => get().settings.keys?.[id] ?? ACTS[id].key
export const comboOf = (e: KeyboardEvent | React.KeyboardEvent) => { const k = e.key.toLowerCase(); return ['control', 'shift', 'alt', 'meta'].includes(k) ? '' : [e.ctrlKey || e.metaKey ? 'ctrl' : '', e.altKey ? 'alt' : '', e.shiftKey ? 'shift' : '', k === ' ' ? 'space' : k].filter(Boolean).join('+') }
export const nice = (c: string) => c.split('+').map((x) => ({ ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift', tab: 'Tab' })[x] ?? x.toUpperCase()).join('+').replace(/^.*$/, (t) => (c.includes('tab') ? t : keyText(t)))
export const onKey = (e: KeyboardEvent) => {
  // Bozuk bir mod ekranı kullanılmaz hâle getirse de bu tuşlar çalışır.
  if (modCombo(e) === 'ctrl+alt+shift+m') { e.preventDefault(); e.stopPropagation(); return modsOff(!useMods.getState().off) }
  const t = e.target as HTMLElement; if (t.closest?.('[data-keys]')) return
  const c = comboOf(e); if (!c) return
  // Alt+1…9 sekmeye gider; F6 bölümler arasında gezdirir.
  const no = /^alt\+([1-9])$/.exec(c); if (no) { const l = get().settings.tabs, p = no[1] === '9' ? l.at(-1) : l[+no[1] - 1]; if (p) { e.preventDefault(); e.stopPropagation(); openTab(p) } return }
  if (c === 'f6' || c === 'shift+f6') { const l = ['.side', '.tabs', '.pane', '.dock'].flatMap((q) => [...document.querySelectorAll<HTMLElement>(q)]), i = l.findIndex((x) => x.contains(document.activeElement)), n = l[(i + (c === 'f6' ? 1 : l.length - (i < 0 ? 0 : 1)) + l.length) % l.length], to = n?.querySelector<HTMLElement>('textarea,input,button:not([disabled]),[tabindex]'); if (to) { e.preventDefault(); e.stopPropagation(); to.focus() } return }
  const hit = Object.keys(ACTS).find((id) => keyOf(id) === c); if (!hit) { if (!t.closest?.('.term') && !document.querySelector('.veil') && modKey(e)) { e.preventDefault(); e.stopPropagation() } return }
  if (t.closest?.('.term') && !ACTS[hit].always) return
  if (c === 'ctrl+b' && t.closest?.('.note textarea')) return
  e.preventDefault(); e.stopPropagation(); ACTS[hit].run(e)
}
/** Düğme ipucu: kullanıcının seçtiği tuşu gösterir. */
export const hint = (id: string) => nice(keyOf(id))
