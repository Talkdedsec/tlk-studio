import { ctl, keyText } from './os'
import { Bot } from './Bot'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { X } from './icons'
import type { SearchHit, TrashItem } from '@shared/types'
import { baseOf, dirOf, fold } from '@shared/canvas'
import { api, askColor, attempt, dirOfActive, flat, here, make, openTab, prefsAt, refresh, reveal, toast, useS, wish } from './store'
import { iconOf } from './Sidebar'
import { DiffText, openPath } from './Files'
import { COLORS } from './Canvas'
import { modRows } from './Mods'

export const Menu = () => {
  const m = useS((s) => s.menu), ref = useRef<HTMLDivElement>(null), [p, setP] = useState({ x: 0, y: 0 }), close = () => useS.setState({ menu: null })
  useLayoutEffect(() => { if (m && ref.current) { const r = ref.current.getBoundingClientRect(); setP({ x: Math.max(8, Math.min(m.x, innerWidth - r.width - 8)), y: Math.max(8, Math.min(m.y, innerHeight - r.height - 8)) }) } }, [m])
  useEffect(() => { if (!m) return; const h = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) close() }; addEventListener('pointerdown', h, true); addEventListener('keydown', h, true); addEventListener('blur', close); return () => { removeEventListener('pointerdown', h, true); removeEventListener('keydown', h, true); removeEventListener('blur', close) } }, [m])
  if (!m) return null
  return <div role="menu" className="menu" ref={ref} style={{ left: p.x, top: p.y }}>{m.items.map((i, n) => i.sep ? <hr key={n} /> : i.colors ? <div key={n} className="swatches">{COLORS.map((c) => <button key={c} style={{ background: c }} onClick={() => { i.colors!(c); close() }} />)}<button title="Renksiz" onClick={() => { i.colors!(); close() }}><X size={11} /></button><button title="Özel renk" className="mix" onClick={() => { close(); askColor((c) => i.colors!(c)) }} /></div> : <button key={n} className={i.danger ? 'danger' : ''} onClick={() => { close(); i.run?.() }}>{i.bot && <Bot id={i.bot} size={20} />}{i.label}{i.hint && <small>{keyText(i.hint)}</small>}</button>)}</div>
}
export const Ask = () => {
  const a = useS((s) => s.ask), [v, setV] = useState(''), close = () => useS.setState({ ask: null })
  useEffect(() => { if (a) setV(a.value) }, [a])
  if (!a) return null
  const ok = () => { if (!a.multi && !a.bare && !v.trim()) return; close(); a.run(v.trim()) }
  const key = (e: React.KeyboardEvent) => { e.stopPropagation(); if (e.key === 'Escape') close(); if (e.key === 'Enter' && (!a.multi || ctl(e))) { e.preventDefault(); ok() } }
  return <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) close() }}><div role="dialog" aria-modal="true" className="dialog"><b>{a.title}</b>{a.multi ? <textarea autoFocus rows={6} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={key} /> : <div className="row">{a.color && <input type="color" aria-label="Renk seç" value={/^#[0-9a-f]{6}$/i.test(v) ? v : '#888888'} onChange={(e) => setV(e.target.value)} />}<input className="grow" autoFocus value={v} onFocus={(e) => e.target.select()} onChange={(e) => setV(e.target.value)} onKeyDown={key} /></div>}<div className="row"><span className="grow" /><button onClick={close}>Vazgeç</button><button className="pri" onClick={ok}>{a.ok}</button></div></div></div>
}
export const Toast = () => { const t = useS((s) => s.toast); return t ? <div className="toast" role="status">{t.text}{t.act && <button onClick={() => { useS.setState({ toast: null }); t.act!.run() }}>{t.act.label}</button>}</div> : null }
export const Diff = () => {
  const d = useS((s) => s.diff), [t, setT] = useState<string>()
  useEffect(() => { setT(undefined); if (d) void attempt(api.chat.diff(d.path, d.msg, d.file)).then((x) => setT(x ?? '')) }, [d])
  if (!d) return null
  const close = () => useS.setState({ diff: null })
  return <div className="veil" tabIndex={-1} ref={(e) => e?.focus()} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }} onPointerDown={(e) => { if (e.target === e.currentTarget) close() }}><div role="dialog" aria-modal="true" className="dialog wide"><div className="row"><b>{d.file}</b><span className="grow" /><button title="Kapat" onClick={close}><X size={14} /></button></div><DiffText t={t ?? 'Okunuyor…'} /></div></div>
}

/** Kendi kopyasında çalışan sohbetin getireceği değişiklikler, satır satır. */
export const Review = () => {
  const p = useS((s) => s.review), [l, setL] = useState<{ path: string; add: number; del: number; text: string }[] | null>(null), [i, setI] = useState(0)
  useEffect(() => { setL(null); setI(0); if (p) void attempt(api.chat.copyDiff(p)).then((x) => setL(x ?? [])) }, [p])
  if (!p) return null
  const close = () => useS.setState({ review: null })
  return <div className="veil" tabIndex={-1} ref={(e) => { if (e && !e.contains(document.activeElement)) e.focus() }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }} onPointerDown={(e) => { if (e.target === e.currentTarget) close() }}><div role="dialog" aria-modal="true" className="dialog wide review"><div className="row"><b>{baseOf(p)} · getirilecek değişiklikler</b><span className="grow" /><button title="Kapat" onClick={close}><X size={14} /></button></div>
    {!l ? <span className="dim">Okunuyor…</span> : !l.length ? <span className="dim">Getirilecek değişiklik yok</span> : <div className="cols"><nav>{l.map((f, n) => <button key={f.path} className={n === i ? 'on' : ''} title={f.path} onClick={() => setI(n)}><span>{f.path}</span><em className="add">+{f.add}</em><em className="del">−{f.del}</em></button>)}</nav><DiffText t={l[i].text} /></div>}
    {!!l?.length && <div className="row"><span className="grow" /><button className="pri" onClick={() => void attempt(api.chat.copy(p, 'bring')).then((r) => { if (r) { toast(`${r.files} dosya ana klasöre getirildi`); close() } })}>Ana klasöre getir</button></div>}</div></div>
}
export const Palette = () => {
  const on = useS((s) => s.palette), tree = useS((s) => s.tree), [q, setQ] = useState(''), [i, setI] = useState(0), [trash, setTrash] = useState<TrashItem[]>([]), [hits, setHits] = useState<SearchHit[] | null>(null), [busy, setBusy] = useState(false)
  useEffect(() => { if (on) { setQ(''); setI(0); setHits(null); void api.vault.trash().then(setTrash) } }, [on])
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
  const deep = () => { setBusy(true); void attempt(api.vault.search(q)).then((h) => { setHits(h ?? []); setBusy(false) }) }
  return <div className="veil top" onPointerDown={(e) => { if (e.target === e.currentTarget) close() }}><div role="dialog" aria-modal="true" aria-label="Ara" className="palette"><input autoFocus placeholder="Dosya, sohbet veya komut ara" value={q} onChange={(e) => { setQ(e.target.value); setI(0); setHits(null) }} onKeyDown={(e) => {
    e.stopPropagation()
    if (e.key === 'Escape') close()
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = rows.length + (q && !hits ? 1 : 0); if (n) setI((i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n) }
    if (e.key === 'Enter') { if (e.shiftKey || i >= rows.length) { if (q) deep() } else { close(); rows[i].run() } }
  }} /><div className="results">{rows.map((r, n) => <button key={r.k} className={n === i ? 'on' : ''} onPointerEnter={() => setI(n)} onClick={() => { close(); r.run() }}>{r.I && <r.I size={14} />}<span>{r.label}</span><small>{r.sub}</small></button>)}
    {q && !hits && <button className={i === rows.length ? 'on' : ''} onClick={deep}><span>{busy ? 'Aranıyor…' : `İçeriklerde ara: “${q}”`}</span><small>Shift+Enter</small></button>}{hits && !hits.length && <span className="dim pad">İçeriklerde bulunamadı</span>}</div></div></div>
}
export const Sure = () => {
  const a = useS((s) => s.sure); if (!a) return null
  const close = () => useS.setState({ sure: null })
  return <div className="veil hard" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }} onPointerDown={(e) => { if (e.target === e.currentTarget) close() }}><div role="dialog" aria-modal="true" className="dialog"><b>{a.title}</b>{a.detail && <p className="keep">{a.detail}</p>}<div className="row"><span className="grow" /><button autoFocus onClick={close}>Vazgeç</button><button className="pri" onClick={() => { close(); a.run() }}>{a.ok}</button></div></div></div>
}
export const Zoom = () => {
  const z = useS((s) => s.zoom), l = useS((s) => s.zooms), n = z ? l.indexOf(z) : -1, go = (d: number) => useS.setState({ zoom: l[(n + d + l.length) % l.length] })
  return z ? <div className="veil" tabIndex={-1} ref={(e) => e?.focus()} onKeyDown={(e) => { e.stopPropagation(); if (n >= 0 && l.length > 1 && /^Arrow(Left|Right)$/.test(e.key)) return go(e.key === 'ArrowLeft' ? -1 : 1); useS.setState({ zoom: null }) }} onClick={() => useS.setState({ zoom: null })}><img className="zoomed" src={z} alt="" />{l.length > 1 && n >= 0 && <span className="zoomn">{n + 1} / {l.length} · ← →</span>}</div> : null
}
