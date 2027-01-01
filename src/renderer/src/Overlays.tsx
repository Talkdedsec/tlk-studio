import { ctl, keyText } from './os'
import { Bot } from './Bot'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronRight, X } from './icons'
import type { SearchHit, TrashItem } from '@shared/types'
import { baseOf, dirOf, fold } from '@shared/canvas'
import { api, askColor, attempt, dirOfActive, flat, here, make, openTab, prefsAt, refresh, reveal, toast, useS, wish, type MenuItem } from './store'
import { iconOf } from './Sidebar'
import { DiffText, openPath } from './Files'
import { COLORS } from './Canvas'
import { modRows } from './Mods'

const live = (i: MenuItem) => !i.sep && !i.colors && !i.off
/** Menünün bir katı; alt menü yanında açılır, sığmazsa öbür yana geçer. */
const Level = ({ items, x, y, from, path, set, depth, close }: { items: MenuItem[]; x: number; y: number; from?: DOMRect; path: number[]; set: (p: number[]) => void; depth: number; close: () => void }) => {
  const ref = useRef<HTMLDivElement>(null), [p, setP] = useState<{ x: number; y: number } | null>(null), [side, setSide] = useState<DOMRect | null>(null), at = path[depth] ?? -1, open = path.length > depth + 1 ? items[at]?.sub : undefined, wait = useRef<ReturnType<typeof setTimeout>>(undefined)
  useLayoutEffect(() => { const el = ref.current!, w = el.offsetWidth, h = el.offsetHeight, a = from ? (from.right + w - 4 > innerWidth - 8 && from.left - w + 4 >= 8 ? from.left - w + 4 : from.right - 4) : x, b = from ? from.top - 5 : y; setP({ x: Math.max(8, Math.min(a, innerWidth - w - 8)), y: Math.max(8, Math.min(b, innerHeight - h - 8)) }) }, [items, x, y, from])
  useLayoutEffect(() => { const el = ref.current?.querySelector<HTMLElement>(`[data-i="${at}"]`); if (at >= 0 && depth === path.length - 1) el?.scrollIntoView({ block: 'nearest' }); setSide(open && el ? el.getBoundingClientRect() : null) }, [at, !!open, p])
  useEffect(() => () => clearTimeout(wait.current), [])
  const over = (n: number) => { clearTimeout(wait.current); const i = items[n], here = [...path.slice(0, depth), n]; if (at !== n && !open) set(here); wait.current = setTimeout(() => set(i.sub ? [...here, -1] : here), i.sub ? 90 : 180) }
  return <><div role="menu" className={`menu ${depth ? 'deep' : ''}`} ref={ref} style={{ left: p?.x ?? x, top: p?.y ?? y, visibility: p ? undefined : 'hidden' }}>{items.map((i, n) => i.sep ? <hr key={n} /> : i.colors ? <div key={n} className="swatches">{COLORS.map((c, k) => <button key={c} aria-label={`Renk ${k + 1}`} style={{ background: c }} onClick={() => { i.colors!(c); close() }} />)}<button title="Renksiz" onClick={() => { i.colors!(); close() }}><X size={11} /></button><button title="Özel renk" className="mix" onClick={() => { close(); askColor((c) => i.colors!(c)) }} /></div> : <button key={n} role="menuitem" data-i={n} disabled={i.off} aria-haspopup={i.sub ? 'menu' : undefined} aria-expanded={i.sub ? !!open && at === n : undefined} className={`${i.danger ? 'danger' : ''} ${at === n ? 'at' : ''} ${i.on ? 'chosen' : ''}`} onPointerMove={() => { if (live(i) && (at !== n || (i.sub && !open))) over(n) }} onClick={() => { if (i.sub) { clearTimeout(wait.current); return set([...path.slice(0, depth), n, -1]) } close(); i.run?.() }}>{i.bot && <Bot id={i.bot} size={20} />}<span>{i.label}</span>{i.on && <Check size={12} />}{i.hint && <small>{keyText(i.hint)}</small>}{i.sub && <ChevronRight size={12} />}</button>)}</div>
    {open && side && <Level key={at} items={open} x={side.right} y={side.top} from={side} path={path} set={set} depth={depth + 1} close={close} />}</>
}
export const Menu = () => {
  const m = useS((s) => s.menu), ref = useRef<HTMLDivElement>(null), [path, set] = useState<number[]>([-1]), close = () => useS.setState({ menu: null }), now = useRef(path); now.current = path
  useLayoutEffect(() => set([-1]), [m])
  useEffect(() => {
    if (!m) return
    const key = (e: KeyboardEvent) => {
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return
      e.preventDefault(); e.stopPropagation()
      const p = now.current, d = p.length - 1; let l = m.items; for (const i of p.slice(0, d)) l = l[i]?.sub ?? []
      const ok = l.map((i, n) => [i, n] as const).filter(([i]) => live(i)).map(([, n]) => n), k = ok.indexOf(p[d]), go = (n: number) => set([...p.slice(0, d), n]); if (!ok.length) return e.key === 'Escape' ? close() : undefined
      if (e.key === 'Escape') return d ? set(p.slice(0, d)) : close()
      if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) return go(ok[(k + 1) % ok.length])
      if (e.key === 'ArrowUp' || e.key === 'Tab') return go(ok[(k < 0 ? ok.length - 1 : k - 1 + ok.length) % ok.length])
      if (e.key === 'Home') return go(ok[0]); if (e.key === 'End') return go(ok.at(-1)!)
      const it = l[p[d]], sub = it?.sub; if ((e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') && sub) return set([...p, Math.max(0, sub.findIndex(live))])
      if (e.key === 'ArrowLeft') return d ? set(p.slice(0, d)) : undefined
      if ((e.key === 'Enter' || e.key === ' ') && it) { close(); return it.run?.() }
      // Harfe basınca o harfle başlayan satıra gider.
      if (e.key.length === 1) { const w = fold(e.key), hit = [...ok.slice(k + 1), ...ok.slice(0, k + 1)].find((n) => fold(l[n].label).startsWith(w)); if (hit !== undefined) go(hit) }
    }, out = (e: Event) => { if (!ref.current?.contains(e.target as Node)) close() }
    addEventListener('pointerdown', out, true); addEventListener('keydown', key, true); addEventListener('blur', close); addEventListener('resize', close); return () => { removeEventListener('pointerdown', out, true); removeEventListener('keydown', key, true); removeEventListener('blur', close); removeEventListener('resize', close) }
  }, [m])
  // Yazı kutusundaki imleç ve seçim menü açıkken yerinde kalır.
  return m && <div className="menus" ref={ref} onMouseDown={(e) => e.preventDefault()} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation() }}><Level key={`${m.x},${m.y}`} items={m.items} x={m.x} y={m.y} path={path} set={set} depth={0} close={close} /></div>
}
/** Kendi menüsü olmayan yerlerde: yazı kutusunda kes, kopyala, yapıştır; seçili yazıda kopyala; bağlantıda aç. */
export const textMenu = (e: MouseEvent) => {
  if (e.defaultPrevented) return
  const t = e.target as HTMLElement, box = t.closest<HTMLInputElement | HTMLTextAreaElement>('textarea,input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file])'), ed = box ?? t.closest<HTMLElement>('[contenteditable=true]'), s = getSelection()?.toString().trim() ?? '', link = t.closest<HTMLAnchorElement>('a[href]')?.getAttribute('href') ?? ''
  const open = (items: MenuItem[]) => { e.preventDefault(); useS.setState({ menu: { x: e.clientX, y: e.clientY, items } }) }, web = /^https?:/.test(link) ? [{ label: 'Bağlantıyı aç', run: () => void api.openExternal(link) }, { label: 'Bağlantıyı kopyala', run: () => void api.copy(link).then(() => toast('Kopyalandı')) }] : []
  if (ed) {
    ed.focus({ preventScroll: true }); const some = box ? box.selectionStart !== box.selectionEnd : !!s, fix = !!box && (box.readOnly || box.disabled), secret = box?.type === 'password', act = (c: string) => () => { ed.focus({ preventScroll: true }); document.execCommand(c) }
    return open([{ label: 'Kes', hint: 'Ctrl+X', off: !some || fix || secret, run: act('cut') }, { label: 'Kopyala', hint: 'Ctrl+C', off: !some || secret, run: act('copy') }, { label: 'Yapıştır', hint: 'Ctrl+V', off: fix, run: () => void api.copied().then((x) => { ed.focus({ preventScroll: true }); if (x) document.execCommand('insertText', false, x) }) }, { sep: true, label: '' }, { label: 'Tümünü seç', hint: 'Ctrl+A', run: act('selectAll') }])
  }
  if (s || web.length) open([...(s ? [{ label: 'Kopyala', hint: 'Ctrl+C', run: () => void api.copy(s).then(() => toast('Kopyalandı')) }] : []), ...web])
}
export const Ask = () => { const a = useS((s) => s.ask); return a && <AskIn key={a.title + a.value} a={a} /> }
const AskIn = ({ a }: { a: NonNullable<ReturnType<typeof useS.getState>['ask']> }) => {
  const [v, setV] = useState(a.value), close = () => useS.setState({ ask: null }), empty = !a.multi && !a.bare && !v.trim()
  const ok = () => { if (empty) return; close(); a.run(v.trim()) }
  const key = (e: React.KeyboardEvent) => { e.stopPropagation(); if (e.key === 'Escape') close(); if (e.key === 'Enter' && !e.nativeEvent.isComposing && (!a.multi || ctl(e))) { e.preventDefault(); ok() } }
  // Uzun yazı, pencerenin dışına yanlışlıkla basınca kaybolmaz.
  return <div className="veil" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }} onPointerDown={(e) => { if (e.target === e.currentTarget && (!a.multi || v.trim() === a.value.trim())) close() }}><div role="dialog" aria-modal="true" aria-label={a.title} className="dialog"><b>{a.title}</b>{a.multi ? <textarea autoFocus rows={6} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={key} /> : <div className="row">{a.color && <input type="color" aria-label="Renk seç" value={/^#[0-9a-f]{6}$/i.test(v) ? v : '#888888'} onChange={(e) => setV(e.target.value)} />}<input className="grow" autoFocus value={v} onFocus={(e) => e.target.select()} onChange={(e) => setV(e.target.value)} onKeyDown={key} /></div>}<div className="row"><span className="grow" /><button onClick={close}>Vazgeç</button><button className="pri" disabled={empty} title={a.multi ? `${a.ok} (Ctrl+Enter)` : undefined} onClick={ok}>{a.ok}</button></div></div></div>
}
export const Toast = () => { const t = useS((s) => s.toast); return t ? <div className="toast" role="status">{t.text}{t.act && <button onClick={() => { useS.setState({ toast: null }); t.act!.run() }}>{t.act.label}</button>}</div> : null }
export const Diff = () => {
  const d = useS((s) => s.diff), [t, setT] = useState<string>(), close = () => useS.setState({ diff: null })
  useEffect(() => { setT(undefined); if (!d) return; let up = true; void attempt(api.chat.diff(d.path, d.msg, d.file)).then((x) => { if (!up) return; if (x === undefined) close(); else setT(x) }); return () => { up = false } }, [d])
  if (!d) return null
  return <div className="veil" tabIndex={-1} ref={(e) => { if (e && !e.contains(document.activeElement)) e.focus() }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }} onPointerDown={(e) => { if (e.target === e.currentTarget) close() }}><div role="dialog" aria-modal="true" aria-label={d.file} className="dialog wide"><div className="row"><b className="cut grow" title={d.file}>{d.file}</b><button title="Kapat" onClick={close}><X size={14} /></button></div><DiffText t={t ?? 'Okunuyor…'} /></div></div>
}

/** Kendi kopyasında çalışan sohbetin getireceği değişiklikler, satır satır. */
export const Review = () => {
  const p = useS((s) => s.review), [l, setL] = useState<{ path: string; add: number; del: number; text: string }[] | null>(null), [i, setI] = useState(0), [busy, setBusy] = useState(false), close = () => useS.setState({ review: null })
  useEffect(() => { setL(null); setI(0); if (!p) return; let up = true; void attempt(api.chat.copyDiff(p)).then((x) => { if (!up) return; if (x) setL(x); else close() }); return () => { up = false } }, [p])
  if (!p) return null
  const bring = () => { setBusy(true); void attempt(api.chat.copy(p, 'bring')).then((r) => { if (r) { toast(`${r.files} dosya ana klasöre getirildi`); close() } }).finally(() => setBusy(false)) }
  return <div className="veil" tabIndex={-1} ref={(e) => { if (e && !e.contains(document.activeElement)) e.focus() }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }} onPointerDown={(e) => { if (e.target === e.currentTarget) close() }}><div role="dialog" aria-modal="true" aria-label={baseOf(p)} className="dialog wide review"><div className="row"><b>{baseOf(p)} · getirilecek değişiklikler</b><span className="grow" /><button title="Kapat" onClick={close}><X size={14} /></button></div>
    {!l ? <span className="dim">Okunuyor…</span> : !l.length ? <span className="dim">Getirilecek değişiklik yok</span> : <div className="cols"><nav>{l.map((f, n) => <button key={f.path} className={n === i ? 'on' : ''} title={f.path} onClick={() => setI(n)}><span>{f.path}</span><em className="add">+{f.add}</em><em className="del">−{f.del}</em></button>)}</nav><DiffText t={l[i].text} /></div>}
    {!!l?.length && <div className="row"><span className="grow" /><button className="pri" disabled={busy} onClick={bring}>{busy ? 'Getiriliyor…' : 'Ana klasöre getir'}</button></div>}</div></div>
}
export const Palette = () => {
  const on = useS((s) => s.palette), tree = useS((s) => s.tree), [q, setQ] = useState(''), [i, setI] = useState(0), [trash, setTrash] = useState<TrashItem[]>([]), [hits, setHits] = useState<SearchHit[] | null>(null), [busy, setBusy] = useState(false), list = useRef<HTMLDivElement>(null), turn = useRef(0)
  const stale = () => { turn.current++; setI(0); setHits(null); setBusy(false) }
  useEffect(() => { if (on) { setQ(''); stale(); void api.vault.trash().then(setTrash, () => {}) } }, [on])
  useEffect(() => { void list.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }) }, [i])
  const close = () => useS.setState({ palette: false })
  const rows = useMemo(() => {
    const w = fold(q).split(/\s+/).filter(Boolean), ok = (s: string) => w.every((x) => fold(s).includes(x)), d = dirOfActive(), go = (p?: string) => { if (p) openTab(p) }
    const cmd = [['Bir şey yaptır…', () => wish(d)], ['Yeni sohbet', () => void make(d, 'chat').then(go)], ['Yeni not', () => void make(d, 'md').then(go)], ['Yeni tuval', () => void make(d, 'canvas').then(go)], ['Yeni çizim', () => void make(d, 'sketch').then(go)], ['Telefondan kontrol', () => prefsAt('remote')], ['Kullanım istatistiği', () => prefsAt('usage')], ['Kısayollar', () => prefsAt('keys')], ['Beceriler', () => prefsAt('skills')], ['Diğer programlardan getir', () => prefsAt('bring')], ['API ile model ekle', () => prefsAt('ai')], ['Yardımcıya sor', () => useS.setState({ dock: true, dockKind: 'helper' })], ['Dosyalar', () => useS.setState({ dock: true, dockKind: 'files' })], ['Yeni görev panosu', () => void make(d, 'pano').then(go)], ['Yeni yarış', () => void make(d, 'yaris').then(go)], ['Gün özeti', () => openTab('gun:')], ['Yeni odak', () => void make(d, 'focus').then(go)], ['Ayarlar', () => useS.setState({ prefs: true })], ['Terminal ve tarayıcıyı göster veya gizle', () => useS.setState((s) => ({ dock: !s.dock }))], ['Kenar çubuğunu göster veya gizle', () => useS.setState((s) => ({ side: !s.side }))]] as [string, () => void][]
    return [
      ...flat(tree).filter((e) => !e.dir && ok(e.path)).slice(0, 12).map((e) => ({ k: e.path, label: baseOf(e.path), sub: dirOf(e.path), I: iconOf(e.path), run: () => reveal(e.path) })),
      ...cmd.filter(([l]) => ok(l)).map(([l, run]) => ({ k: l, label: l, sub: 'komut', I: null, run })),
      ...modRows().filter((r) => ok(r.label + ' ' + r.sub)).map((r) => ({ ...r, I: null })),
      ...(q ? trash.filter((t) => ok(t.path)).slice(0, 5).map((t) => ({ k: t.id, label: `Geri getir: ${baseOf(t.path)}`, sub: 'çöp', I: null, run: () => void attempt(api.vault.restore(t.id)).then((p) => { void refresh(); if (p) openTab(p) }) })) : []),
      ...(hits ?? []).map((h, n) => ({ k: 'h' + n, label: h.text, sub: h.kind === 'file' ? `${h.path.split(/[\\/]/).slice(-2).join('/')}:${h.line}` : baseOf(h.path), I: h.kind === 'file' ? null : iconOf(h.path), run: () => { if (h.kind === 'file') { const d = flat(tree).find((e) => e.link && h.path.toLowerCase().startsWith(e.link.toLowerCase())); void openPath(d ? d.path + '/x' : here(), `${h.path}:${h.line}`) } else { if (h.msg) useS.setState({ spot: { path: h.path, msg: h.msg } }); reveal(h.path) } } }))
    ]
  }, [q, tree, trash, hits, on])
  if (!on) return null
  const deep = () => { if (busy) return; setBusy(true); const n = ++turn.current; void attempt(api.vault.search(q)).then((h) => { if (n !== turn.current) return; setHits(h ?? null); setBusy(false) }) }
  return <div className="veil top" onPointerDown={(e) => { if (e.target === e.currentTarget) close() }}><div role="dialog" aria-modal="true" aria-label="Ara" className="palette"><input autoFocus placeholder="Dosya, sohbet veya komut ara" value={q} onChange={(e) => { setQ(e.target.value); stale() }} onKeyDown={(e) => {
    e.stopPropagation()
    if (e.key === 'Escape') close()
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = rows.length + (q && !hits ? 1 : 0); if (n) setI((i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n) }
    if (e.key === 'Enter') { e.preventDefault(); if (e.shiftKey || i >= rows.length) { if (q) deep() } else { close(); rows[i].run() } }
  }} /><div className="results" ref={list}>{rows.map((r, n) => <button key={r.k} data-cut className={n === i ? 'on' : ''} onPointerMove={() => { if (n !== i) setI(n) }} onClick={() => { close(); r.run() }}>{r.I && <r.I size={14} />}<span>{r.label}</span><small>{r.sub}</small></button>)}
    {q && !hits && <button className={i === rows.length ? 'on' : ''} onClick={deep}><span>{busy ? 'Aranıyor…' : `İçeriklerde ara: “${q}”`}</span><small>Shift+Enter</small></button>}{hits && !hits.length && <span role="status" className="dim pad">İçeriklerde bulunamadı</span>}</div></div></div>
}
export const Sure = () => {
  const a = useS((s) => s.sure); if (!a) return null
  const close = () => useS.setState({ sure: null })
  return <div className="veil hard" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }} onPointerDown={(e) => { if (e.target === e.currentTarget) close() }}><div role="dialog" aria-modal="true" aria-label={a.title} className="dialog"><b>{a.title}</b>{a.detail && <p className="keep">{a.detail}</p>}<div className="row"><span className="grow" /><button autoFocus onClick={close}>Vazgeç</button><button className="pri" onClick={() => { close(); a.run() }}>{a.ok}</button></div></div></div>
}
export const Zoom = () => {
  const z = useS((s) => s.zoom), l = useS((s) => s.zooms), n = z ? l.indexOf(z) : -1, go = (d: number) => useS.setState({ zoom: l[(n + d + l.length) % l.length] })
  return z ? <div className="veil" tabIndex={-1} ref={(e) => e?.focus()} onKeyDown={(e) => { e.stopPropagation(); if (n >= 0 && l.length > 1 && /^Arrow(Left|Right)$/.test(e.key)) return go(e.key === 'ArrowLeft' ? -1 : 1); if (['Escape', 'Enter', ' '].includes(e.key)) useS.setState({ zoom: null }) }} onClick={() => useS.setState({ zoom: null })}><img className="zoomed" src={z} alt="" />{l.length > 1 && n >= 0 && <span className="zoomn">{n + 1} / {l.length} · ← →</span>}</div> : null
}
