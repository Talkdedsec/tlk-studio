import { Fragment, useEffect, useRef, useState } from 'react'
import { ChevronRight, ChevronsDownUp, Link2, Moon, PanelLeft, Plus, Search, Sun } from './icons'
import type { VaultEntry } from '@shared/types'
import { baseOf, dirOf, extOf, fold } from '@shared/canvas'
import { CARDS } from '@shared/kit'
import { PIX, Star } from './Pixel'
import { newTab } from './Cards'
import { accountItems } from './Chat'
import logo from './logo.svg'
import { focusOn, removeMany, api, attempt, chatPdf, savePdf, flat, flushAll, get, make, menu, openTab, patchSettings, prompt, refresh, removeFile, renameFile, reveal, useS, type MenuItem, wish } from './store'
import { hint } from './keys'
import { ago } from './util'

export const iconOf = (p: string) => PIX[extOf(p)] ?? PIX.img
const KIND: Record<string, string> = { canvas: 'tuval', chat: 'sohbet', md: 'not', focus: 'odak', term: 'terminal', html: 'kart', sketch: 'çizim', pano: 'görev panosu', yaris: 'yarış' }
/** Tema tıklanan noktadan daire gibi açılır; hareket azaltılmışsa doğrudan değişir. */
const turnTheme = (e: React.MouseEvent, theme: 'light' | 'dark') => {
  const put = () => patchSettings({ theme }), r = document.documentElement; if (get().settings.calm || matchMedia('(prefers-reduced-motion:reduce)').matches) return void put()
  r.style.setProperty('--tx', `${e.clientX}px`); r.style.setProperty('--ty', `${e.clientY}px`); r.classList.add('turning')
  void document.startViewTransition(async () => { await put(); await new Promise((ok) => setTimeout(ok, 40)) }).finished.finally(() => r.classList.remove('turning'))
}
const made = (p?: string) => { if (p) openTab(p) }
export const newItems = (dir: string): MenuItem[] => [
  { label: 'Bir şey yaptır…', run: () => wish(dir) }, { label: 'Yeni sohbet', run: () => void make(dir, 'chat').then(made) }, { label: 'Yeni tuval', run: () => void make(dir, 'canvas').then(made) }, { label: 'Yeni not', run: () => void make(dir, 'md').then(made) }, { label: 'Yeni çizim', run: () => void make(dir, 'sketch').then(made) }, { label: 'Yeni görev panosu', run: () => void make(dir, 'pano').then(made) }, { label: 'Yeni yarış', run: () => void make(dir, 'yaris').then(made) }, { label: 'Yeni özel sekme…', run: () => newTab(dir) }, { label: 'Yeni odak', run: () => void make(dir, 'focus').then(made) },
  ...CARDS.map((c) => ({ label: `Hazır kart: ${c.name}`, run: () => void make(dir, 'html', c.name, c.html).then(made) })),
  { label: 'Yeni klasör…', run: () => prompt('Klasörün adı', '', 'Oluştur', (v) => void attempt(api.vault.mkdir(dir, v)).then(refresh)) }
]
/** Elle verilen sıra: sırası yazılı olanlar önce, yeni gelenler kendi yerinde. */
const sorted = (l: VaultEntry[], o?: string[]) => (o?.length ? l.toSorted((a, b) => { const x = o.indexOf(a.name), y = o.indexOf(b.name); return (x < 0 ? 1e6 : x) - (y < 0 ? 1e6 : y) }) : l)
const shift = (e: VaultEntry, by: number) => {
  const dir = dirOf(e.path), o = get().settings.order ?? {}, all = dir ? flat(get().tree).find((x) => x.path === dir)?.children ?? [] : get().tree, l = sorted(all, o[dir]).map((x) => x.name), i = l.indexOf(e.name), k = i + by
  if (i < 0 || k < 0 || k >= l.length) return; l.splice(i, 1); l.splice(k, 0, e.name); void patchSettings({ order: { ...o, [dir]: l } })
}
const orders = (e: VaultEntry): MenuItem[] => { const o = get().settings.order, dir = dirOf(e.path); return [{ label: 'Yukarı taşı', run: () => shift(e, -1) }, { label: 'Aşağı taşı', run: () => shift(e, 1) }, ...(o?.[dir] ? [{ label: 'Ada göre sırala', run: () => { const { [dir]: _, ...rest } = o; void patchSettings({ order: rest }) } }] : [])] }
const Row = ({ e, depth, q, shut }: { e: VaultEntry; depth: number; q: string; shut?: boolean }) => {
  const [open, setOpen] = useState(depth === 0 && !shut), [over, setOver] = useState(false), st = useS((s) => s.stat[e.path]), on = useS((s) => s.settings.active === e.path), has = useS((s) => e.dir && !!s.settings.active?.startsWith(e.path + '/')), act = useS((s) => (has ? s.settings.active : '')), me = useRef<HTMLButtonElement>(null), order = useS((s) => (e.dir ? s.settings.order?.[e.path] : undefined))
  // Açık sekmenin klasörü menüde kendiliğinden açılır, satırı görünür olur.
  useEffect(() => { if (has && !shut) setOpen(true) }, [has, act])
  useEffect(() => { if (on) me.current?.scrollIntoView({ block: 'nearest' }) }, [on])
  if (q && !flat([e]).some((x) => fold(x.name).includes(q))) return null
  const I = e.dir ? PIX.dir : iconOf(e.path)
  const picked = useS((s) => s.rows.length > 1 && s.rows.includes(e.path)), group = () => { const l = get().rows; return l.includes(e.path) && l.length > 1 ? l : [e.path] }
  const items = (): MenuItem[] => group().length > 1 ? [{ label: `${group().length} öğe seçili`, run: () => {} }, { label: 'Hepsini sekmede aç', run: () => { for (const p of group()) if (/\.\w+$/.test(p)) openTab(p) } }, { label: 'Birlikte odakla', run: () => { const l = group().filter((p) => /\.\w+$/.test(p) && !/\.(canvas|focus)$/.test(p)); if (l.length) void focusOn(dirOf(l[0]), l) } }, { label: 'Hepsini sil', danger: true, run: () => removeMany(group()) }] : e.dir ? [...newItems(e.path), { sep: true, label: '' }, ...(['claude', 'codex'] as const).flatMap((p) => accountItems(p, get().settings.dirAccounts?.[e.path]?.[p], (a) => void attempt(api.accounts.folder(e.path, p, a)).then((s) => { if (s) useS.setState((x) => ({ settings: { ...x.settings, dirAccounts: s.dirAccounts } })) }))), { label: e.link ? 'Proje klasörünü değiştir…' : 'Proje klasörü bağla…', run: () => void attempt(api.vault.link(e.path)).then(refresh) }, { label: 'Uzak klasör bağla (SSH)…', run: () => prompt('Uzak klasör', e.link?.startsWith('ssh://') ? e.link : 'ssh://kullanici@sunucu/klasor', 'Bağla', (v) => void attempt(api.vault.link(e.path, false, v)).then(refresh)) }, ...(e.link ? [{ label: 'Bağlantıyı kaldır', run: () => void attempt(api.vault.link(e.path, true)).then(refresh) }] : []), ...orders(e), { label: 'Yeniden adlandır…', run: () => renameFile(e.path) }, { label: 'Klasörü göster', run: () => void api.vault.reveal(e.path) }, { label: 'Sil', danger: true, run: () => void removeFile(e.path) }]
    : [{ label: 'Aç', run: () => openTab(e.path) }, { label: 'Yanda aç', run: () => openTab(e.path, true) }, { label: 'Yeni pencerede aç', run: () => void attempt(api.openWindow(e.path)) }, ...orders(e), ...(e.path.endsWith('.md') ? [{ label: 'PDF olarak kaydet…', run: () => void attempt(api.vault.read(e.path)).then((t) => { if (t !== undefined) void savePdf(baseOf(e.path), t) }) }] : e.path.endsWith('.chat') ? [{ label: 'PDF olarak kaydet…', run: () => void chatPdf(e.path) }] : []), { label: 'Yeniden adlandır…', run: () => renameFile(e.path) }, { label: 'Klasörde göster', run: () => void api.vault.reveal(e.path) }, { label: 'Sil', danger: true, run: () => void removeFile(e.path) }]
  return <>
    <button ref={me} className={`row-f ${on ? 'on' : ''} ${picked ? 'picked' : ''} ${over ? 'over' : ''}`} style={{ paddingLeft: 8 + depth * 16, '--d': depth } as React.CSSProperties} draggable title={e.link ? `Çalışma klasörü: ${e.link}` : undefined} data-drop={/\.(canvas|focus)$/.test(e.path) ? e.path : undefined}
      data-row={e.path} onKeyDown={(x) => { if (x.key === 'Delete') { x.preventDefault(); const l = group(); if (l.length > 1) removeMany(l); else void removeFile(e.path) } if (x.key === 'F2') renameFile(e.path) }} onClick={(x) => { const now = get().settings.active, l = get().rows.length || !now || now.includes(':') || now === e.path ? get().rows : [now]; if (x.ctrlKey || x.metaKey) return useS.setState({ rows: l.includes(e.path) ? l.filter((p) => p !== e.path) : [...l, e.path] }); if (x.shiftKey && l.length) { const all = [...document.querySelectorAll<HTMLElement>('[data-row]')].map((n) => n.dataset.row!), a = all.indexOf(l.at(-1)!), b = all.indexOf(e.path); if (a >= 0) return useS.setState({ rows: [...new Set([...l, ...all.slice(Math.min(a, b), Math.max(a, b) + 1)])] }) } useS.setState({ rows: [e.path] }); if (e.dir) setOpen(!open); else openTab(e.path) }} onContextMenu={(x) => menu(x, items())} onDragStart={(x) => { x.stopPropagation(); x.dataTransfer.setData('atolye', e.path) }}
      onDragOver={(x) => { if (e.dir) { x.preventDefault(); setOver(true) } }} onDragLeave={() => setOver(false)} onDrop={(x) => { setOver(false); const p = x.dataTransfer.getData('atolye'); if (e.dir && p && p !== e.path) { x.preventDefault(); x.stopPropagation(); const l = get().rows, many = l.includes(p) && l.length > 1 ? l.filter((q) => q !== e.path && !e.path.startsWith(q + '/') && !l.some((z) => q.startsWith(z + '/'))) : [p]; void flushAll().then(async () => { for (const q of many) await attempt(api.vault.move(q, e.path)); useS.setState({ rows: [] }) }) } }}>
      {e.dir ? <ChevronRight size={12} className={open || q ? 'turn' : ''} /> : <i className="gap" />}<I size={14} /><span>{e.dir ? e.name : baseOf(e.path)}</span>{e.link && <Link2 size={11} />}{!e.dir && st !== 'working' && st !== 'needs' && <small className="kind">{KIND[extOf(e.path)] ?? 'resim'}</small>}{(st === 'working' || st === 'needs') && <i className={`dot ${st}`} />}
    </button>
    {e.dir && open && !q && !e.children!.length && <div className="none" style={{ paddingLeft: 48 + depth * 16 }}>Boş</div>}
    {e.dir && (open || q) && sorted(e.children!, order).map((c) => <Row key={c.path} e={c} depth={depth + 1} q={q} />)}
  </>
}
/** Kaydırma durunca alt kenarda yarım kalan satırı gizler; kaydırırken liste kesintisiz akar. */
const useWhole = () => {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current!; let f = 0
    const free = () => { if (el.style.clipPath) el.style.clipPath = '' }
    const cut = () => { cancelAnimationFrame(f); f = requestAnimationFrame(() => { free(); const b = el.getBoundingClientRect(); if (!b.height || el.scrollHeight - el.scrollTop - el.clientHeight < 2) return; const row = document.elementsFromPoint(b.left + 40, b.bottom - 1).find((x) => x.parentElement === el), r = row?.getBoundingClientRect(); if (r && r.bottom > b.bottom + 1 && r.top > b.top) el.style.clipPath = `inset(0 0 ${Math.ceil(b.bottom - r.top)}px 0)` }) }
    const size = new ResizeObserver(cut), kids = new MutationObserver(cut); size.observe(el); kids.observe(el, { childList: true })
    el.addEventListener('scroll', free, { passive: true }); el.addEventListener('scrollend', cut); cut()
    return () => { cancelAnimationFrame(f); size.disconnect(); kids.disconnect(); el.removeEventListener('scroll', free); el.removeEventListener('scrollend', cut) }
  }, [])
  return ref
}
export const Sidebar = () => {
  const rows = useWhole()
  const order = useS((s) => s.settings.order?.['']), tree = useS((s) => s.tree), recent = useS((s) => s.recent), home = useS((s) => s.settings.active === 'ana:'), theme = useS((s) => s.settings.theme), [raw, setQ] = useState(''), q = fold(raw.trim()), [open, setOpen] = useState(false), [shut, setShut] = useState(0)
  const n = (k: string) => recent.filter((r) => r.status === k).length, need = n('needs'), run = n('working'), done = n('done')
  const rank = (s: string) => (s === 'needs' ? 0 : s === 'working' ? 1 : 2), list = recent.toSorted((a, b) => rank(a.status) - rank(b.status) || b.ts - a.ts).slice(0, 7), dark = theme === 'system' ? !matchMedia('(prefers-color-scheme: light)').matches : theme === 'dark'
  return <nav className="side" style={{ width: get().settings.sidebar }}>
    <header><button className="brand" title="Ana sayfa" onClick={() => openTab('ana:')}><img src={logo} alt="" /><b>TLK Studio</b></button><button title={`Kenar çubuğunu gizle (${hint('side')})`} onClick={() => useS.setState({ side: false })}><PanelLeft size={15} /></button></header>
    <div className="seek"><label><Search size={13} /><input placeholder="Dosya süz" aria-label="Dosyaları ada göre süz" value={raw} onChange={(e) => setQ(e.target.value)} /></label><button title="Sohbet, not, tuval ya da proje klasörü aç" onClick={(e) => menu(e, [...newItems(''), { label: 'Yeni proje klasörü…', run: () => prompt('Projenin adı', '', 'Oluştur', (v) => void attempt(api.vault.mkdir('', v)).then(async (p) => { if (p) { await attempt(api.vault.link(p)); void refresh() } })) }])}><Plus size={14} />Yeni</button><button title="Bütün klasörleri kapat" onClick={() => { setQ(''); setShut(shut + 1) }}><ChevronsDownUp size={15} /></button></div>
    <div className="tree" ref={rows} onContextMenu={(e) => menu(e, newItems(''))} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const p = e.dataTransfer.getData('atolye'); if (p.includes('/')) void flushAll().then(() => attempt(api.vault.move(p, ''))) }}>
      <button className={`row-f home-row ${home ? 'on' : ''}`} onClick={() => openTab('ana:')}><PIX.home size={16} /><span>Ana sayfa</span></button>{sorted(tree, order).map((e, i, l) => <Fragment key={shut + e.path}>{!e.dir && l[i - 1]?.dir && !q && <hr className="loose" />}<Row e={e} depth={0} q={q} shut={shut > 0} /></Fragment>)}{q && !flat(tree).some((x) => fold(x.name).includes(q)) && <p className="dim pad">Bu adda dosya yok.</p>}</div>
    {recent.length > 0 && <div className="cont">{open && <div>{list.map((r) => <button key={r.path} title={r.last} draggable onDragStart={(e) => e.dataTransfer.setData('atolye', r.path)} onClick={() => reveal(r.path)}><i className={`dot ${r.status}`} /><span>{baseOf(r.path)}</span><small>{r.status === 'needs' ? 'bekliyor' : r.status === 'working' ? 'çalışıyor' : ago(r.ts)}</small></button>)}</div>}
      <button className={need ? 'lime' : ''} onClick={() => setOpen(!open)}><Star mood={need ? 'bekle' : run ? 'is' : done ? 'bitti' : 'bos'} px={1} /><span>{[need && `${need} bekliyor`, run && `${run} çalışıyor`, done && `${done} bitti`].filter(Boolean).join(' · ') || 'Son sohbetler'}</span><ChevronRight size={13} className={open ? 'turn' : 'up'} /></button></div>}
    <footer><a href="https://talkdedsec.com" onClick={(e) => { e.preventDefault(); void api.openExternal('https://talkdedsec.com') }}>Talkdedsec</a><span className="grow" /><button title={`Ara (${hint('palette')})`} onClick={() => useS.setState({ palette: true })}>Ara</button><button title={dark ? 'Açık temaya geç' : 'Koyu temaya geç'} onClick={(e) => turnTheme(e, dark ? 'light' : 'dark')}>{dark ? <Sun size={15} /> : <Moon size={15} />}</button><button title="Ayarlar" onClick={() => useS.setState({ prefs: true })}>Ayarlar</button></footer>
  </nav>
}
