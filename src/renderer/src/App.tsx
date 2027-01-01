import { TalkPill } from './Talk'
import { LOC } from '@shared/lang'
import { Who } from './Head'
import { hueOf } from './hue'
import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, PanelLeft, PanelRight, Plus, Puzzle, Sparkles, X } from './icons'
import { baseOf, dirOf, extOf } from '@shared/canvas'
import { alone, toast, attempt, api, closeTab, dirOfActive, loadCanvas, loadFocus, menu, openTab, patchSettings, prefsAt, renameFile, reopen, sameKey, useS } from './store'
import { Body, Term, Web, askUrl } from './Cards'
import { Canvas } from './Canvas'
import { Guard } from './Guard'
import { ModButtons, ModHome, ModHost, ModWindows, PluginPage, pageName, useMods } from './Mods'
import { Focus } from './Focus'
import { Install } from './Install'
import { Home } from './Home'
import { Past } from './Past'
import { PIX } from './Pixel'
import { Tip } from './Tip'
import { Wall, useWall } from './Wall'
import { Quick } from './Quick'
import { Sidebar, iconOf, newItems } from './Sidebar'
import { textMenu, Ask, Diff, Review, Menu, Palette, Sure, Toast, Zoom } from './Overlays'
import { Send } from './Send'
import { Dock } from './Dock'
import { AgentPages } from './AgentPages'
import { Tour } from './Tour'
import { onKey, hint } from './keys'
import { chatMenu } from './Chat'
import { vaultMenu } from './Disk'

// Az açılan ekranlar ilk kullanıldığında yüklenir.
const Day = lazy(() => import('./Day').then((m) => ({ default: m.Day })))
const Prefs = lazy(() => import('./Prefs').then((m) => ({ default: m.Prefs })))
const plug = (t: string) => /^(eklenti|sohbet|ana|gun):/.test(t)
const host = (u: string) => { if (u === 'ana:') return 'Ana sayfa'; if (u === 'gun:') return 'Gün özeti'; if (u.startsWith('sohbet:')) return `${baseOf(u.slice(7))} · terminal`; if (plug(u)) { const m = pageName(u.slice(8)); if (m) return m; const n = u.slice(8).replaceAll('-', ' '); return n[0].toLocaleUpperCase(LOC) + n.slice(1) } try { return new URL(u).host } catch { return u } }
const Page = ({ path, active }: { path: string; active: boolean }) => (path === 'ana:' ? <ModHome><Home /></ModHome> : path === 'gun:' ? <Suspense><Day /></Suspense> : path.startsWith('sohbet:') ? <div className="page-wrap"><Term id={path} of="" /></div> : plug(path) ? <PluginPage id={path.slice(8)} /> : path.startsWith('http') ? <Web url={path} bar /> : extOf(path) === 'canvas' ? <Canvas path={path} active={active} /> : extOf(path) === 'focus' ? <Focus path={path} /> : <div className={`page-wrap ${extOf(path)} ${extOf(path) === 'chat' ? 'tint' : ''}`} style={extOf(path) === 'chat' ? ({ '--tint': hueOf(path) } as React.CSSProperties) : undefined}><Body path={path} page /></div>)

const idle = (f: () => void) => { const i = requestIdleCallback(f, { timeout: 4000 }); return () => cancelIdleCallback(i) }
/** Tuval ya da odaktaki sohbetlerden bitmiş ve cevap bekleyenlerin sayısı. */
const Badge = ({ t }: { t: string }) => {
  useEffect(() => { if (/\.(canvas|focus)$/.test(t)) return idle(() => { void (t.endsWith('.canvas') ? loadCanvas(t) : useS.getState().focus[t] ? undefined : loadFocus(t))?.catch(() => {}) }) }, [t])
  const n = useS((s) => { const l = t.endsWith('.canvas') ? s.canv[t]?.doc.nodes.map((x) => x.file) : t.endsWith('.focus') ? s.focus[t]?.items : undefined; return l ? l.filter((f) => f && (s.stat[f] === 'needs' || s.stat[f] === 'done')).length : 0 })
  return n ? <em className="badge" title={`${n} sohbet bitti ya da cevap bekliyor`}>{n}</em> : null
}
/** Sekmeler arasında gezilen sıra; geri ve ileri düğmeleri bununla çalışır. */
const trail = { list: [] as string[], at: -1 }
const Crumb = ({ path = 'ana:' }: { path?: string }) => {
  const [, tick] = useState(0)
  useEffect(() => { if (trail.list[trail.at] === path) return; trail.list = [...trail.list.slice(0, trail.at + 1), path].slice(-60); trail.at = trail.list.length - 1; tick((n) => n + 1) }, [path])
  const step = (d: number) => { const { paths, settings } = useS.getState(); let i = trail.at + d; while (trail.list[i] && !paths.has(trail.list[i]) && !settings.tabs.includes(trail.list[i]) && trail.list[i] !== 'ana:') i += d; if (!trail.list[i]) return; trail.at = i; openTab(trail.list[i]); tick((n) => n + 1) }
  const parts = path.startsWith('http') || plug(path) ? [host(path)] : [...dirOf(path).split('/').filter(Boolean), baseOf(path)]
  return <div className="crumb"><button title="Geri" disabled={trail.at <= 0} onClick={() => step(-1)}><ArrowLeft size={14} /></button><button title="İleri" disabled={trail.at >= trail.list.length - 1} onClick={() => step(1)}><ArrowRight size={14} /></button>{parts.map((c, i) => <span key={i} className={i === parts.length - 1 ? 'here' : ''}>{c}</span>)}{path.endsWith('.chat') && <Who path={path} />}{path.endsWith('.canvas') && <div className="cslot" data-slot={path} />}</div>
}
const Tabs = () => {
  const s = useS((x) => x.settings), stat = useS((x) => x.stat), [from, setFrom] = useState<string | null>(null), [over, setOver] = useState('')
  // Tek tek kapanır ki “Kapanan sekmeyi aç” hepsini geri getirebilsin.
  const shut = (l: string[], keep: string) => { if (l.includes(s.active ?? '')) openTab(keep); for (const x of l) closeTab(x) }
  const bar = useRef<HTMLDivElement>(null); useEffect(() => { void bar.current?.querySelector('.tab.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [s.active])
  const key = (e: React.KeyboardEvent<HTMLElement>, t: string) => {
    if (e.target !== e.currentTarget || e.ctrlKey || e.altKey || e.metaKey) return
    const l = [...bar.current!.querySelectorAll<HTMLElement>('.tab')], d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (d) l[l.indexOf(e.currentTarget) + d]?.focus(); else if (e.key === 'Enter' || e.key === ' ') openTab(t); else if (e.key === 'Delete') { closeTab(t); requestAnimationFrame(() => bar.current?.querySelector<HTMLElement>('.tab.on')?.focus()) } else if (e.key === 'F2' && !plug(t) && !t.startsWith('http')) renameFile(t); else return
    e.preventDefault(); e.stopPropagation()
  }
  return <div className="tabs" role="tablist" ref={bar} onWheel={(e) => { e.currentTarget.scrollLeft += e.deltaY }}>{s.tabs.map((t) => { const I = t === 'ana:' ? PIX.home : t === 'gun:' ? PIX.gun : t.startsWith('sohbet:') ? PIX.term : plug(t) ? Puzzle : t.startsWith('http') ? PIX.web : iconOf(t), st = stat[t]
    return <div key={t} data-drop={t} className={`tab ${st ?? ''} ${t === s.active ? 'on' : ''} ${t === s.split ? 'half' : ''} ${from && from !== t && over === t ? 'over' : ''}`} role="tab" aria-selected={t === s.active} tabIndex={t === s.active ? 0 : -1} title={t.startsWith('http') ? t : plug(t) ? host(t) : [...dirOf(t).split('/').filter(Boolean), baseOf(t)].join(' / ')}
      onFocus={(e) => { const el = e.currentTarget; if (e.target === el && !el.matches(':focus-visible')) setTimeout(() => el.blur()) /* hemen bırakılırsa sürükleme başlamaz */ }} onKeyDown={(e) => key(e, t)} draggable onDragStart={(e) => { setFrom(t); e.dataTransfer.setData('atolye', t) }} onDragOver={(e) => { e.preventDefault(); if (over !== t) setOver(t) }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((o) => (o === t ? '' : o)) }} onDrop={(e) => { e.preventDefault(); if (from && from !== t) { const l = s.tabs.filter((x) => x !== from); l.splice(s.tabs.indexOf(t), 0, from); void patchSettings({ tabs: l }) } setFrom(null) }} onDragEnd={() => { setFrom(null); setOver('') }}
      onClick={() => openTab(t)} onAuxClick={(e) => { if (e.button === 1) closeTab(t) }} onContextMenu={(e) => menu(e, [{ label: 'Kapat', hint: hint('close'), run: () => closeTab(t) }, { label: 'Diğerlerini kapat', off: s.tabs.length < 2, run: () => shut(s.tabs.filter((x) => x !== t), t) }, { label: 'Sağdakileri kapat', off: s.tabs.at(-1) === t, run: () => shut(s.tabs.slice(s.tabs.indexOf(t) + 1), t) }, { label: 'Kapanan sekmeyi aç', hint: hint('reopen'), run: reopen }, { sep: true, label: '' }, { label: 'Yana taşı', run: () => openTab(t, true) }, { label: 'Yeni pencereye taşı', run: () => { closeTab(t); void attempt(api.openWindow(t)) } }, ...(t.startsWith('http') ? [{ label: 'Tarayıcında aç', run: () => void api.openExternal(t) }, { label: 'Adresi kopyala', run: () => void api.copy(t).then(() => toast('Kopyalandı')) }] : plug(t) ? [] : [{ label: 'Yeniden adlandır…', run: () => renameFile(t) }, ...(t.endsWith('.chat') ? [{ label: 'Sohbet', sub: chatMenu(t) }] : []), { sep: true, label: '' }, ...vaultMenu(t)])])}>
      <I size={13} /><span>{t.startsWith('http') || plug(t) ? host(t) : baseOf(t)}</span>{(st === 'working' || st === 'needs') && <i className={`dot ${st}`} />}<Badge t={t} /><button title="Kapat" onClick={(e) => { e.stopPropagation(); closeTab(t) }}><X size={12} /></button></div> })}
    <button className="plus" title="Ana sayfa (sağ tık: yeni)" onClick={() => openTab('ana:')} onContextMenu={(e) => menu(e, [...newItems(dirOfActive()).slice(0, 5), { label: 'Web sayfası…', run: () => askUrl((u) => openTab(u)) }])}><Plus size={15} /></button></div>
}
export const App = () => {
  const s = useS((x) => x.settings), side = useS((x) => x.side), dock = useS((x) => x.dock), prefs = useS((x) => x.prefs), kind = useS((x) => x.dockKind), saving = useS((x) => x.saving), [part, setPart] = useState(() => Math.max(0.2, Math.min(0.8, +(localStorage.getItem('bolme') ?? 0.5) || 0.5))), [hot, setHot] = useState(0)
  useLayoutEffect(() => {
    const r = document.documentElement, m = matchMedia('(prefers-color-scheme: light)'), put = () => { r.dataset.theme = s.theme === 'system' ? (m.matches ? 'light' : 'dark') : s.theme }
    put(); m.addEventListener('change', put)
    const [a, b, c] = [1, 3, 5].map((i) => parseInt(s.accent.slice(i, i + 2), 16)); r.style.setProperty('--acc', s.accent); r.style.setProperty('--on', a * 0.299 + b * 0.587 + c * 0.114 > 140 ? '#111' : '#fff'); r.style.setProperty('--scale', String(s.scale)); r.style.setProperty('--text', `${s.text ?? 15}px`); r.dataset.density = s.density ?? 'normal'; r.dataset.calm = s.calm || saving ? '1' : ''
    return () => m.removeEventListener('change', put)
  }, [s.theme, s.accent, s.scale, s.text, s.density, s.calm, saving])
  // Pildeyken hareket durur; fişe takılınca geri gelir.
  useEffect(() => { let b: any; const f = () => useS.setState({ saving: s.saver !== false && !!b && !b.charging }); void (navigator as any).getBattery?.().then((x: any) => { b = x; f(); b.addEventListener('chargingchange', f) }, () => {}); f(); return () => b?.removeEventListener('chargingchange', f) }, [s.saver])
  useEffect(() => { if (!s.updates || alone) return; const f = () => { const k = 'son-denetim'; if (Date.now() - +(localStorage.getItem(k) ?? 0) < 864e5) return; localStorage.setItem(k, String(Date.now())); void api.update.check().then((r) => { if (r.last && r.last !== r.now) toast(`Yeni sürüm var: ${r.last}`, r.size ? { label: 'Güncelle', run: () => prefsAt('system') } : { label: 'İndirme sayfası', run: () => void api.openExternal(r.url!) }) }, () => {}) }; f(); const t = setInterval(f, 36e5); return () => clearInterval(t) }, [s.updates])
  // Seçili görünüm modunun renkleri
  const skin = useMods((m) => (m.off ? undefined : m.list.find((p) => p.id === s.skin)?.skin))
  useEffect(() => {
    const r = document.documentElement
    const names = ['bg', 'panel', 'card', 'up', 'line', 'ink', 'dim', 'grid', 'red', 'green', 'amber'], clear = () => names.forEach((k) => r.style.removeProperty('--' + k))
    clear(); if (skin) for (const [k, v] of Object.entries(skin[r.dataset.theme === 'light' ? 'light' : 'dark'])) r.style.setProperty(k, v)
    return clear
  }, [skin, s.theme])
  useEffect(() => { addEventListener('contextmenu', textMenu); return () => removeEventListener('contextmenu', textMenu) }, [])
  useEffect(() => { if (alone === 'yardimci:') return; addEventListener('keydown', onKey, true); return () => removeEventListener('keydown', onKey, true) }, [])
  // Açık pencere varken Tab arkaya kaçmaz, Esc odak nerede olursa olsun pencereyi kapatır.
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const box = [...document.querySelectorAll<HTMLElement>('.veil')].at(-1); if (!e.isTrusted || !box || (e.key !== 'Tab' && e.key !== 'Escape')) return
      const at = document.activeElement, inside = !!at && at !== box && box.contains(at)
      if (e.key === 'Escape') { if (!inside && at !== box) { e.preventDefault(); e.stopPropagation(); box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) } return }
      const l = [...box.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href],[tabindex="0"]')].filter((x) => !(x as HTMLButtonElement).disabled && x.offsetParent); if (!l.length) return
      const first = l[0], last = l.at(-1)!; if (!inside || at === (e.shiftKey ? first : last)) { e.preventDefault(); (e.shiftKey ? last : first).focus() }
    }
    addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true)
  }, [])
  useEffect(() => localStorage.setItem('bolme', String(part)), [part])
  // Pencere kapanınca imleç, pencere açılmadan önceki yerine döner. Düğmeye yalnız klavyeyle kapatınca dönülür.
  useEffect(() => {
    const back = new WeakMap<Element, HTMLElement>(); let keys = false
    const how = (e: Event) => { keys = e.type === 'keydown' }, into = (e: FocusEvent) => { const v = (e.target as Element).closest?.('.veil'), from = e.relatedTarget; if (v && from instanceof HTMLElement && !v.contains(from) && !back.has(v)) back.set(v, from) }
    const o = new MutationObserver((l) => { for (const r of l) for (const n of r.removedNodes) {
      let to = n instanceof Element ? back.get(n) : undefined; while (to && !to.isConnected) { const v = to.closest('.veil'); to = v ? back.get(v) : undefined }
      if (to && document.activeElement === document.body && (keys || to.matches('input,textarea,[contenteditable=true]'))) to.focus({ preventScroll: true })
    } })
    o.observe(document.querySelector('.app')!, { childList: true }); addEventListener('keydown', how, true); addEventListener('pointerdown', how, true); addEventListener('focusin', into)
    return () => { o.disconnect(); removeEventListener('keydown', how, true); removeEventListener('pointerdown', how, true); removeEventListener('focusin', into) }
  }, [])
  const slide = (e: React.PointerEvent) => { const box = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect(), m = (q: PointerEvent) => setPart(Math.max(0.2, Math.min(0.8, (q.clientX - box.left) / box.width))), u = () => { document.body.classList.remove('dragging'); removeEventListener('pointermove', m); removeEventListener('pointerup', u) }; document.body.classList.add('dragging'); addEventListener('pointermove', m); addEventListener('pointerup', u) }
  const wall = useWall()
  if (alone === 'yardimci:') return <div className="app"><Quick /><Menu /><Ask /><Diff /><Review /><Zoom /><Sure /><Toast /><Tip /></div>
  return <div className={`app ${wall ? 'has-wall' : ''}`}>
    <Wall />
    {side && <Sidebar />}
    <main>
      <div className={side ? 'topbar' : 'topbar lone'}>{!side && <button title={`Kenar çubuğu (${hint('side')})`} onClick={() => useS.setState({ side: true })}><PanelLeft size={15} /></button>}<Tabs /><TalkPill /><ModButtons /><button title={`Yardımcı (${hint('helper')})`} onClick={() => useS.setState(dock && kind === 'helper' ? { dock: false } : { dock: true, dockKind: 'helper' })}><Sparkles size={15} /><span className="lb">Yardımcı</span></button><button title={`Yan panel (${hint('dock')})`} onClick={() => useS.setState({ dock: !dock })}><PanelRight size={15} /><span className="lb">Yan panel</span></button><i className="winbtn" /></div>
      <Crumb path={s.active} />
      <div className="stagearea"><div className="pane" style={{ flex: s.split ? part : 1 }} onPointerDownCapture={() => setHot(0)} onFocusCapture={() => setHot(0)}>{s.active ? <Guard key={sameKey(s.active)}><Page path={s.active} active={!s.split || !hot} /></Guard> : <Guard key="ana"><ModHome><Home /></ModHome></Guard>}</div>
        {s.split && <><i className="grip mid" onPointerDown={slide} onDoubleClick={() => setPart(0.5)} /><div className="pane" style={{ flex: 1 - part }} onPointerDownCapture={() => setHot(1)} onFocusCapture={() => setHot(1)}><button className="unsplit" title="Yan görünümü kapat" onClick={() => void patchSettings({ split: undefined })}><X size={13} /></button><Guard key={sameKey(s.split)}><Page path={s.split} active={!!hot} /></Guard></div></>}{dock && <Guard><Dock /></Guard>}</div><AgentPages />
    </main>
    <Menu /><Palette /><Past />{prefs && <Guard><Suspense><Prefs /></Suspense></Guard>}<Ask /><Diff /><Review /><Send /><Zoom /><Sure /><Tour /><Install /><Toast /><Tip /><ModWindows /><ModHost />
  </div>
}
