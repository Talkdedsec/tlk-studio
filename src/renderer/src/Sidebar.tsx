import { canPlace, placeDisk, vaultMenu } from './Disk'
import { Fragment, useEffect, useRef, useState } from 'react'
import { ChevronRight, ChevronsDownUp, Link2, Moon, PanelLeft, Plus, Search, Sun, X } from './icons'
import type { VaultEntry } from '@shared/types'
import { baseOf, dirOf, extOf, fold } from '@shared/canvas'
import { CARDS } from '@shared/kit'
import { PIX } from './Pixel'
import { newTab } from './Cards'
import { accountItems } from './Chat'
import logo from './logo.svg'
import { focusOn, removeMany, api, attempt, chatPdf, savePdf, flat, flushAll, get, make, menu, openTab, patchSettings, prompt, refresh, removeFile, renameFile, reveal, toast, movers, useS, type MenuItem, wish } from './store'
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
  { label: 'Yeni klasör…', run: () => prompt('Klasörün adı', '', 'Oluştur', (v) => void attempt(api.vault.mkdir(dir, v)).then((p) => { if (p) toast(`“${p.split('/').pop()}” klasörü oluşturuldu`); return refresh() })) }
]
/** Elle verilen sıra: sırası yazılı olanlar önce, yeni gelenler kendi yerinde. */
const sorted = (l: VaultEntry[], o?: string[]) => (o?.length ? l.toSorted((a, b) => { const x = o.indexOf(a.name), y = o.indexOf(b.name); return (x < 0 ? 1e6 : x) - (y < 0 ? 1e6 : y) }) : l)
const shift = (e: VaultEntry, by: number) => {
  const dir = dirOf(e.path), o = get().settings.order ?? {}, all = dir ? flat(get().tree).find((x) => x.path === dir)?.children ?? [] : get().tree, l = sorted(all, o[dir]).map((x) => x.name), i = l.indexOf(e.name), k = i + by
  if (i < 0 || k < 0 || k >= l.length) return; l.splice(i, 1); l.splice(k, 0, e.name); void patchSettings({ order: { ...o, [dir]: l } })
}
const orders = (e: VaultEntry): MenuItem[] => { const o = get().settings.order, dir = dirOf(e.path), l = sorted(dir ? flat(get().tree).find((x) => x.path === dir)?.children ?? [] : get().tree, o?.[dir]), i = l.findIndex((x) => x.path === e.path); return [{ label: 'Yukarı taşı', off: i <= 0, run: () => shift(e, -1) }, { label: 'Aşağı taşı', off: i < 0 || i === l.length - 1, run: () => shift(e, 1) }, ...(o?.[dir] ? [{ label: 'Ada göre sırala', run: () => { const { [dir]: _, ...rest } = o; void patchSettings({ order: rest }) } }] : [])] }
/** Açık ve kapalı klasörler; kenar çubuğu gizlenince ya da program kapanınca unutulmaz. '' bütün klasörlerin varsayılanıdır. */
const opens = new Map<string, boolean>((() => { try { return JSON.parse(localStorage.getItem('acik-klasor') ?? '[]') } catch { return [] } })())
const keepOpen = () => { try { localStorage.setItem('acik-klasor', JSON.stringify([...opens])) } catch { /* yer yoksa bu oturumda kalır */ } }
movers.add((fix) => { for (const [k, v] of [...opens]) if (fix(k) !== k) { opens.delete(k); opens.set(fix(k), v) } keepOpen() })
/** Sürüklenen dosyayı, birlikte seçiliyse hepsini klasöre taşır; yanlış bırakılan geri alınır. */
const carry = (p: string, dir: string) => {
  if (!get().paths.has(p)) return
  const l = get().rows, many = (l.includes(p) && l.length > 1 ? l.filter((q) => !l.some((z) => q.startsWith(z + '/'))) : [p]).filter((q) => q !== dir && dirOf(q) !== dir); if (!many.length) return
  void flushAll().then(async () => {
    const done: [string, string][] = []; for (const q of many) { const to = await attempt(api.vault.move(q, dir)); if (to) done.push([to, dirOf(q)]) }
    useS.setState({ rows: [] }); if (done.length) toast(done.length > 1 ? `${done.length} öğe taşındı` : `${baseOf(done[0][0])} taşındı`, { label: 'Geri al', run: () => void flushAll().then(async () => { for (const [to, was] of done) await attempt(api.vault.move(to, was)) }) })
  })
}
const rowsOf = () => [...document.querySelectorAll<HTMLElement>('.tree [data-row]')]
const Row = ({ e, depth, q, shut }: { e: VaultEntry; depth: number; q: string; shut?: boolean }) => {
  const [open, setO] = useState(() => opens.get(e.path) ?? (depth === 0 && opens.get('') !== false)), setOpen = (v: boolean) => { opens.set(e.path, v); keepOpen(); setO(v) }, fresh = useRef(!!shut), [over, setOver] = useState(false), st = useS((s) => s.stat[e.path]), on = useS((s) => s.settings.active === e.path), has = useS((s) => e.dir && !!s.settings.active?.startsWith(e.path + '/')), act = useS((s) => (has ? s.settings.active : '')), me = useRef<HTMLButtonElement>(null), order = useS((s) => (e.dir ? s.settings.order?.[e.path] : undefined))
  // Açık sekmenin klasörü menüde kendiliğinden açılır, satırı görünür olur.
  useEffect(() => { if (fresh.current) { fresh.current = false; return } if (has) setOpen(true) }, [has, act])
  useEffect(() => { if (on) me.current?.scrollIntoView({ block: 'nearest' }) }, [on])
  const picked = useS((s) => s.rows.length > 1 && s.rows.includes(e.path))
  if (q && !flat([e]).some((x) => fold(x.name).includes(q))) return null
  const I = e.dir ? PIX.dir : iconOf(e.path)
  const group = () => { const l = get().rows; return l.includes(e.path) && l.length > 1 ? l : [e.path] }
  const items = (): MenuItem[] => group().length > 1 ? [{ label: `${group().length} öğe seçili`, off: true }, { label: 'Hepsini sekmede aç', off: !group().some((p) => /\.\w+$/.test(p)), run: () => { for (const p of group()) if (/\.\w+$/.test(p)) openTab(p) } }, { label: 'Birlikte odakla', off: !group().some((p) => /\.\w+$/.test(p) && !/\.(canvas|focus)$/.test(p)), run: () => { const l = group().filter((p) => /\.\w+$/.test(p) && !/\.(canvas|focus)$/.test(p)); if (l.length) void focusOn(dirOf(l[0]), l) } }, { label: 'Hepsini sil', hint: 'Delete', danger: true, run: () => removeMany(group()) }] : e.dir ? [...newItems(e.path), { sep: true, label: '' }, ...(['claude', 'codex'] as const).flatMap((p) => accountItems(p, get().settings.dirAccounts?.[e.path]?.[p], (a) => void attempt(api.accounts.folder(e.path, p, a)).then((s) => { if (s) useS.setState((x) => ({ settings: { ...x.settings, dirAccounts: s.dirAccounts } })) }))), { label: e.link ? 'Proje klasörünü değiştir…' : 'Proje klasörü bağla…', run: () => void attempt(api.vault.link(e.path)).then(refresh) }, { label: 'Uzak klasör bağla (SSH)…', run: () => prompt('Uzak klasör', e.link?.startsWith('ssh://') ? e.link : 'ssh://kullanici@sunucu/klasor', 'Bağla', (v) => void attempt(api.vault.link(e.path, false, v)).then(refresh)) }, ...(e.link ? [{ label: 'Bağlantıyı kaldır', run: () => void attempt(api.vault.link(e.path, true)).then(refresh) }] : []), ...orders(e), { label: 'Yeniden adlandır…', hint: 'F2', run: () => renameFile(e.path) }, { sep: true, label: '' }, ...vaultMenu(e.path), ...(canPlace() ? [{ label: 'Proje dosyalarını tuvale koy', run: () => void placeDisk({ of: e.path + '/x', path: '', dir: true }) }] : []), { sep: true, label: '' }, { label: 'Sil', hint: 'Delete', danger: true, run: () => void removeFile(e.path) }]
    : [{ label: 'Aç', run: () => openTab(e.path) }, { label: 'Yanda aç', run: () => openTab(e.path, true) }, { label: 'Yeni pencerede aç', run: () => void attempt(api.openWindow(e.path)) }, ...orders(e), ...(e.path.endsWith('.md') ? [{ label: 'PDF olarak kaydet…', run: () => void attempt(api.vault.read(e.path)).then((t) => { if (t !== undefined) void savePdf(baseOf(e.path), t) }) }] : e.path.endsWith('.chat') ? [{ label: 'PDF olarak kaydet…', run: () => void chatPdf(e.path) }] : []), { label: 'Yeniden adlandır…', hint: 'F2', run: () => renameFile(e.path) }, ...vaultMenu(e.path), { sep: true, label: '' }, { label: 'Sil', hint: 'Delete', danger: true, run: () => void removeFile(e.path) }]
  return <>
    <button ref={me} className={`row-f ${on ? 'on' : ''} ${picked ? 'picked' : ''} ${over ? 'over' : ''}`} style={{ paddingLeft: 8 + depth * 16, '--d': depth } as React.CSSProperties} draggable aria-expanded={e.dir ? open || !!q : undefined} title={(e.dir ? e.name : baseOf(e.path)) + (e.link ? '\n' + `Çalışma klasörü: ${e.link}` : '')} data-into={e.dir ? e.path : dirOf(e.path)} data-drop={/\.(canvas|focus)$/.test(e.path) ? e.path : undefined}
      data-row={e.path} onKeyDown={(x) => { if (x.key === 'Delete') { x.preventDefault(); x.stopPropagation(); const l = group(); if (l.length > 1) removeMany(l); else void removeFile(e.path) } if (x.key === 'F2') { x.preventDefault(); renameFile(e.path) }
        if (x.key === 'Escape' && get().rows.length > 1) { x.stopPropagation(); useS.setState({ rows: [] }) }
        if (!/^(Arrow|Home$|End$)/.test(x.key) || x.ctrlKey || x.altKey || x.metaKey) return
        x.preventDefault(); x.stopPropagation(); const l = rowsOf(), i = l.indexOf(x.currentTarget), wide = e.dir && (open || !!q)
        if (x.key === 'ArrowRight' && e.dir && !wide) return setOpen(true); if (x.key === 'ArrowLeft' && wide && !q) return setOpen(false)
        const to = x.key === 'Home' ? l[0] : x.key === 'End' ? l.at(-1) : x.key === 'ArrowLeft' ? l.find((n) => n.dataset.row === dirOf(e.path)) : x.key === 'ArrowRight' ? (wide ? l[i + 1] : undefined) : x.key === 'ArrowDown' ? l[i + 1] : i ? l[i - 1] : document.querySelector<HTMLElement>('.seek input')
        to?.focus() }} onClick={(x) => { const now = get().settings.active, l = get().rows.length || !now || now.includes(':') || now === e.path ? get().rows : [now]; if (x.ctrlKey || x.metaKey) return useS.setState({ rows: l.includes(e.path) ? l.filter((p) => p !== e.path) : [...l, e.path] }); if (x.shiftKey && l.length) { const all = [...document.querySelectorAll<HTMLElement>('[data-row]')].map((n) => n.dataset.row!), a = all.indexOf(l.at(-1)!), b = all.indexOf(e.path); if (a >= 0) return useS.setState({ rows: [...new Set([...l, ...all.slice(Math.min(a, b), Math.max(a, b) + 1)])] }) } useS.setState({ rows: [e.path] }); if (e.dir) setOpen(!open); else openTab(e.path) }} onContextMenu={(x) => menu(x, items())} onDragStart={(x) => { x.stopPropagation(); x.dataTransfer.setData('atolye', e.path) }}
      onDragOver={(x) => { if (e.dir) { x.preventDefault(); setOver(true) } }} onDragLeave={() => setOver(false)} onDrop={() => setOver(false)}>
      {e.dir ? <ChevronRight size={12} className={open || q ? 'turn' : ''} /> : <i className="gap" />}<I size={14} /><span>{e.dir ? e.name : baseOf(e.path)}</span>{e.link && <Link2 size={11} />}{!e.dir && st !== 'working' && st !== 'needs' && <small className="kind">{KIND[extOf(e.path)] ?? 'resim'}</small>}{(st === 'working' || st === 'needs') && <i className={`dot ${st}`} />}
    </button>
    {e.dir && open && !q && !e.children!.length && <div className="none" data-into={e.path} style={{ paddingLeft: 48 + depth * 16 }}>Boş</div>}
    {e.dir && (open || q) && sorted(e.children!, order).map((c) => <Row key={c.path} e={c} depth={depth + 1} q={q && flat(e.children!).some((x) => fold(x.name).includes(q)) ? q : ''} />)}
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
let recentOpen = false
export const Sidebar = () => {
  const rows = useWhole()
  const order = useS((s) => s.settings.order?.['']), tree = useS((s) => s.tree), recent = useS((s) => s.recent), home = useS((s) => s.settings.active === 'ana:'), theme = useS((s) => s.settings.theme), [raw, setQ] = useState(''), q = fold(raw.trim()), [open, setOpen] = useState(recentOpen), [shut, setShut] = useState(0), [top, setTop] = useState(false), [right, setRight] = useState(false)
  const n = (k: string) => recent.filter((r) => r.status === k).length, need = n('needs'), run = n('working'), done = n('done')
  const rank = (s: string) => (s === 'needs' ? 0 : s === 'working' ? 1 : 2), list = recent.toSorted((a, b) => rank(a.status) - rank(b.status) || b.ts - a.ts).slice(0, 7), dark = theme === 'system' ? !matchMedia('(prefers-color-scheme: light)').matches : theme === 'dark'
  /** İç kenarından tutunca genişler; çift tık ilk genişliğine döndürür. */
  const wide = useS((s) => s.settings.sidebar), size = (e: React.PointerEvent) => { const x = e.clientX, box = e.currentTarget.parentElement!, from = box.offsetWidth; let to = from; const m = (q: PointerEvent) => { to = Math.round(Math.max(180, Math.min(480, innerWidth * 0.5, from + (right ? x - q.clientX : q.clientX - x)))); box.style.width = `${to}px` }, u = () => { document.body.classList.remove('dragging'); removeEventListener('pointermove', m); removeEventListener('pointerup', u); if (to !== from) void patchSettings({ sidebar: to }) }; document.body.classList.add('dragging'); addEventListener('pointermove', m); addEventListener('pointerup', u) }
  const enter = () => { const hit = rowsOf().map((n) => n.dataset.row!).find((p) => flat(tree).some((x) => x.path === p && !x.dir && fold(x.name).includes(q))); if (hit) openTab(hit) }
  return <nav className="side" style={{ width: wide }} onPointerEnter={(e) => { const b = e.currentTarget.getBoundingClientRect(); setRight(b.left + b.right > innerWidth) }}><i className="grip" style={right ? { left: -3, right: 'auto' } : undefined} onPointerDown={size} onDoubleClick={() => void patchSettings({ sidebar: 250 })} />
    <header><button className="brand" title="Ana sayfa" onClick={() => openTab('ana:')}><img src={logo} alt="" /><b>TLK Studio</b></button><button title={`Kenar çubuğunu gizle (${hint('side')})`} onClick={() => useS.setState({ side: false })}><PanelLeft size={15} /></button></header>
    <div className="seek"><label><Search size={13} /><input placeholder="Dosya süz" aria-label="Dosyaları ada göre süz" value={raw} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && raw) { e.stopPropagation(); setQ('') } if (e.key === 'ArrowDown') { e.preventDefault(); rowsOf()[0]?.focus() } if (e.key === 'Enter' && q) enter() }} />{raw && <button title="Süzmeyi temizle" onClick={(e) => { setQ(''); e.currentTarget.parentElement?.querySelector('input')?.focus() }}><X size={12} /></button>}</label><button title="Sohbet, not, tuval ya da proje klasörü aç" onClick={(e) => menu(e, [...newItems(''), { label: 'Yeni proje klasörü…', run: () => prompt('Projenin adı', '', 'Oluştur', (v) => void attempt(api.vault.mkdir('', v)).then(async (p) => { if (p) { await attempt(api.vault.link(p)); void refresh() } })) }])}><Plus size={14} />Yeni</button><button title="Bütün klasörleri kapat" onClick={() => { setQ(''); opens.clear(); opens.set('', false); keepOpen(); setShut(shut + 1) }}><ChevronsDownUp size={15} /></button></div>
    <div className={`tree ${top ? 'over' : ''}`} ref={rows} onContextMenu={(e) => menu(e, newItems(''))} onDragOver={(e) => { e.preventDefault(); setTop(e.dataTransfer.types.includes('atolye') && !(e.target as HTMLElement).closest<HTMLElement>('[data-into]')?.dataset.into) }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setTop(false) }} onDrop={(e) => { e.preventDefault(); setTop(false); carry(e.dataTransfer.getData('atolye'), (e.target as HTMLElement).closest<HTMLElement>('[data-into]')?.dataset.into ?? '') }}>
      <button className={`row-f home-row ${home ? 'on' : ''}`} onClick={() => openTab('ana:')}><PIX.home size={16} /><span>Ana sayfa</span></button>{sorted(tree, order).map((e, i, l) => <Fragment key={shut + e.path}>{!e.dir && l[i - 1]?.dir && !q && <hr className="loose" />}<Row e={e} depth={0} q={q} shut={shut > 0} /></Fragment>)}{q && !flat(tree).some((x) => fold(x.name).includes(q)) && <p className="dim pad">Bu adda dosya yok.</p>}{!tree.length && <p className="dim pad">Henüz dosya yok. “Yeni” ile başlayabilirsin.</p>}</div>
    {recent.length > 0 && <div className="cont">{open && <div>{list.map((r) => <button key={r.path} title={baseOf(r.path) + (r.last ? '\n' + r.last : '')} onContextMenu={(e) => menu(e, [{ label: 'Aç', run: () => openTab(r.path) }, { label: 'Yanda aç', run: () => openTab(r.path, true) }, { label: 'Yeni pencerede aç', run: () => void attempt(api.openWindow(r.path)) }, { label: 'Yeniden adlandır…', run: () => renameFile(r.path) }])} draggable onDragStart={(e) => e.dataTransfer.setData('atolye', r.path)} onClick={() => reveal(r.path)}><i className={`dot ${r.status}`} /><span>{baseOf(r.path)}</span><small>{r.status === 'needs' ? 'bekliyor' : r.status === 'working' ? 'çalışıyor' : ago(r.ts)}</small></button>)}</div>}
      <button className={need ? 'lime' : ''} aria-expanded={open} onClick={() => { recentOpen = !open; setOpen(!open) }}><span>{[need && `${need} bekliyor`, run && `${run} çalışıyor`, done && `${done} bitti`].filter(Boolean).join(' · ') || 'Son sohbetler'}</span><ChevronRight size={13} className={open ? 'turn' : 'up'} /></button></div>}
    <footer><a href="https://talkdedsec.com" onClick={(e) => { e.preventDefault(); void api.openExternal('https://talkdedsec.com') }}>Talkdedsec</a><span className="grow" /><button title={`Ara (${hint('palette')})`} onClick={() => useS.setState({ palette: true })}>Ara</button><button title={dark ? 'Açık temaya geç' : 'Koyu temaya geç'} onClick={(e) => turnTheme(e, dark ? 'light' : 'dark')}>{dark ? <Sun size={15} /> : <Moon size={15} />}</button><button title="Ayarlar" onClick={() => useS.setState({ prefs: true })}>Ayarlar</button></footer>
  </nav>
}
