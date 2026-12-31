import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { ModCommand, ModPage, Plugin } from '@shared/types'
import { create } from 'zustand'
import { X } from './icons'
import { alone, api, attempt, flat, get, looking, make, openTab, place, prefsAt, sure, toast, useS, wish } from './store'
import { ACTS, comboOf, keyOf, nice, onKey } from './keys'
import { passOf } from './pass'
import { allowed, confine, guardCss, hears, modCombo, spend } from './modkit'

const FLAG = 'mod-acilis', OFF = 'mod-kapali', main = !alone && looking === undefined
/** Son açılış modlar yüklenirken yarıda kaldıysa kapalı başlarlar; kullanıcı yeniden açana kadar öyle kalırlar. */
const broke = main && !!localStorage.getItem(FLAG)
if (main) { if (broke) localStorage.setItem(OFF, '1'); localStorage.removeItem(FLAG) }
export const useMods = create<{ list: Plugin[]; off: boolean }>(() => ({ list: [], off: !!localStorage.getItem(OFF) }))
export const loadMods = async () => { const list = await api.plugins.list().catch(() => null); if (list) useMods.setState({ list }) }
/** Açık modlar; güvenli kipte hiçbiri. */
export const live = () => { const { list, off } = useMods.getState(), on = get().settings.plugins ?? []; return off ? [] : list.filter((p) => on.includes(p.id) && !p.pending) }
/** Ekranda kullanılan aynı liste; açma ya da kapama anında değişir. */
const useLive = () => { const list = useMods((s) => s.list), off = useMods((s) => s.off), on = useS((s) => s.settings.plugins); return off ? [] : list.filter((p) => on?.includes(p.id) && !p.pending) }
export const modsOff = (off: boolean) => { if (off) localStorage.setItem(OFF, '1'); else localStorage.removeItem(OFF); useMods.setState({ off }); toast(off ? 'Bütün modlar kapatıldı' : 'Modlar yeniden açıldı') }
const isOn = (id: string) => live().find((p) => p.id === id)
const taken = (key: string) => Object.keys(ACTS).some((a) => keyOf(a) === key) || key === 'ctrl+alt+shift+m'

// --- çerçeveler: her modun betiği ve açık sayfası
interface Frame { win: Window; script: boolean }
const frames = new Map<string, Set<Frame>>(), later = new Map<string, { olay: string; v: unknown }[]>()
const tell = (id: string, olay: string, v: unknown, only?: 'script') => { let n = 0; for (const f of frames.get(id) ?? []) if (!only || f.script) { f.win.postMessage({ olay, v }, '*'); n++ } return n }
const everyone = (olay: string, v: unknown) => { for (const p of live()) if (hears(olay, p.permissions)) tell(p.id, olay, v) }
/** Yüzen pencereler; yerleri hatırlanır, açık kalanlar yeniden açılışta gelir. */
interface Win { key: string; x: number; y: number; w: number; h: number }
const WINS = 'mod-pencere', winsAt = (): Win[] => { try { const l = JSON.parse(localStorage.getItem(WINS) ?? '[]'); return Array.isArray(l) ? l.filter((x) => typeof x?.key === 'string' && [x.x, x.y, x.w, x.h].every(Number.isFinite)) : [] } catch { return [] } }
const useWins = create<{ list: Win[]; own: boolean }>(() => ({ list: winsAt(), own: !!localStorage.getItem('asil-ana') }))
const setWins = (list: Win[]) => { useWins.setState({ list }); localStorage.setItem(WINS, JSON.stringify(list)) }
const ownHome = (own: boolean) => { if (own) localStorage.setItem('asil-ana', '1'); else localStorage.removeItem('asil-ana'); useWins.setState({ own }) }
const keyOfPage = (p: Plugin, g: ModPage) => `mod:${p.id}/${g.id}` as const
const pageAt = (l: Plugin[], way: string) => { const [id, g] = way.replace(/^mod:/, '').split('/'), p = l.find((x) => x.id === id), page = p && (g ? p.pages.find((x) => x.id === g) : p.pages.find((x) => x.place === 'tab') ?? p.pages[0]); return page ? { p: p!, page } : null }
export const pageName = (way: string) => pageAt(useMods.getState().list, way)?.page.name
/** Sayfayı modun seçtiği yerde açar. */
const openPage = (p: Plugin, page = p.pages[0]) => {
  if (!page) return; useS.setState({ prefs: false })
  if (page.place === 'side') return useS.setState({ dock: true, dockKind: keyOfPage(p, page) })
  if (page.place === 'home') { ownHome(false); return openTab('ana:') }
  if (page.place === 'tab') return openTab(`eklenti:${p.id}/${page.id}`)
  const l = useWins.getState().list, key = keyOfPage(p, page); if (l.some((x) => x.key === key)) return setWins([...l.filter((x) => x.key !== key), l.find((x) => x.key === key)!])
  const w = Math.min(page.w ?? 380, innerWidth - 40), h = Math.min(page.h ?? 300, innerHeight - 80), d = (l.length % 5) * 28; setWins([...l, { key, w, h, x: Math.max(10, innerWidth - w - 40 - d), y: Math.max(50, 90 + d) }])
}
/** Betik varsa ona, yoksa modun sayfasına gider. */
const call = (id: string, olay: 'command' | 'button', v?: unknown) => {
  const p = isOn(id); if (!p) return; if (p.script) { if (!tell(id, olay, v, 'script')) toast(`${p.name} henüz hazır değil`); return }
  if (!p.pages.length) return; if (olay === 'command' && !tell(id, olay, v)) later.set(id, [{ olay, v }]); openPage(p)
}
export const modRows = () => live().flatMap((p) => p.commands.map((c) => ({ k: `mod:${p.id}:${c.id}`, label: c.name, sub: p.name, run: () => call(p.id, 'command', c.id) })))
/** Programın kendi kısayolu eşleşmediyse buraya bakılır. */
export const modKey = (e: KeyboardEvent) => { const k = modCombo(e); if (!k || taken(k)) return false; for (const p of live()) { const c = p.commands.find((x) => x.key === k); if (c) { call(p.id, 'command', c.id); return true } } return false }

let shift = 0
const onCanvas = async (name: string, html: string) => {
  const s = get(), a = [s.settings.active, s.settings.split].find((t) => t?.endsWith('.canvas') && s.canv[t]), path = await make(a ? a.split('/').slice(0, -1).join('/') : '', 'html', name.replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 60) || 'Kart', html + '\n<!-- atolye:mod -->')
  if (!path) throw new Error('Kart oluşturulamadı'); if (!a) { openTab(path); return path }
  const v = get().settings.views[a], d = (shift++ % 6) * 36; place(a, path, (-(v?.x ?? 0) + 300 + d) / (v?.z ?? 1), (-(v?.y ?? 0) + 120 + d) / (v?.z ?? 1)); return path
}
/** Modun istediği iş. İzin ve açıklık her çağrıda yeniden denetlenir. */
const run = async (id: string, rev: string | undefined, ad: string, a: unknown[]): Promise<unknown> => {
  const p = isOn(id); if (!p || p.rev !== rev) throw new Error('Bu mod kapalı ya da kaldırılmış.'); allowed(ad, p.permissions)
  if (!spend(id, ad)) throw new Error(`Çok sık çağrıldı: ${ad}`)
  const f = String(a[0] ?? ''), t = String(a[1] ?? ''), md = () => { if (!f.endsWith('.md')) throw new Error('Yalnız notlar'); return f }, ch = () => { if (!f.endsWith('.chat')) throw new Error('Sohbet değil'); return f }
  switch (ad) {
    case 'data.get': return api.plugins.get(id)
    case 'data.set': return api.plugins.set(id, a[0])
    case 'toast': return toast(`${p.name}: ${f.slice(0, 200)}`)
    case 'open': if (!get().paths.has(f)) throw new Error('Dosya bulunamadı'); return openTab(f)
    case 'page.open': { const g = f ? p.pages.find((x) => x.id === f) : p.pages[0]; if (!g) throw new Error('Sayfa bulunamadı'); return openPage(p, g) }
    case 'net.fetch': return api.plugins.fetch(id, f, (a[1] ?? {}) as object)
    case 'run': return api.plugins.run(id, f)
    case 'files.list': return flat(await api.vault.tree()).map((e) => ({ path: e.path, dir: !!e.dir }))
    case 'notes.read': return api.vault.read(md())
    case 'notes.write': return api.vault.write(md(), t)
    case 'cards.add': { if (!t.trim() || t.length > 2e6) throw new Error('Kartın içeriği boş ya da çok büyük'); const path = await onCanvas(f, t); toast(`${p.name} bir kart ekledi`, { label: 'Göster', run: () => openTab(path) }); return path }
    case 'chats.list': return (await api.chat.list()).map((c) => ({ path: c.path, status: c.status }))
    case 'chats.read': return (await api.chat.open(ch(), true)).doc.messages
    case 'chats.send': return api.chat.send(ch(), t)
    case 'ai.ask': if (!f.trim()) throw new Error('Soru boş'); return api.plugins.ask(id, f.slice(0, 2e4))
  }
}
const colors = () => { const c = getComputedStyle(document.documentElement); return Object.fromEntries(['--bg', '--panel', '--card', '--up', '--line', '--ink', '--dim', '--acc', '--on'].map((k) => [k, c.getPropertyValue(k)])) }
const Frame = ({ p, page }: { p: Plugin; page?: ModPage }) => {
  const script = !page
  const ref = useRef<HTMLIFrameElement>(null), look = useS((s) => `${s.settings.theme}${s.settings.skin}${s.settings.accent}`)
  useEffect(() => {
    const back = (m: object) => ref.current?.contentWindow?.postMessage(m, '*')
    const h = (e: MessageEvent) => {
      if (!ref.current || e.source !== ref.current.contentWindow || e.data?.atolye !== 1) return
      const { n, ad } = e.data, a = Array.isArray(e.data.a) ? e.data.a : []
      if (ad === 'hazir') return back({ renk: colors(), tema: document.documentElement.dataset.theme })
      if (ad === 'tus') { const k = a[0]; if (!script && document.activeElement === ref.current && typeof k?.key === 'string') { const ev = { key: k.key, code: String(k.code ?? ''), ctrlKey: !!k.ctrlKey, metaKey: !!k.metaKey, altKey: !!k.altKey, shiftKey: !!k.shiftKey, target: ref.current, preventDefault() {}, stopPropagation() {} } as unknown as KeyboardEvent, c = modCombo(ev); if (passOf(k, comboOf, keyOf) || c === 'ctrl+alt+shift+m' || p.commands.some((x) => x.key === c)) onKey(ev) } return }
      void run(p.id, p.rev, String(ad), a).then((v) => back({ n, v }), (x) => back({ n, hata: String(x?.message ?? x) }))
    }
    addEventListener('message', h); return () => removeEventListener('message', h)
  }, [p.id, p.rev, script])
  useEffect(() => { const t = setTimeout(() => ref.current?.contentWindow?.postMessage({ renk: colors(), tema: document.documentElement.dataset.theme }, '*'), 60); return () => clearTimeout(t) }, [look])
  const mine = useRef<Frame | null>(null), drop = () => { if (mine.current) frames.get(p.id)?.delete(mine.current); mine.current = null }
  useEffect(() => drop, [])
  // Olaylar ancak betik okunup dinlemeye başlayınca gider.
  const loaded = () => { drop(); const win = ref.current?.contentWindow; if (!win) return; mine.current = { win, script }; if (!frames.has(p.id)) frames.set(p.id, new Set()); frames.get(p.id)!.add(mine.current); win.postMessage({ olay: 'start' }, '*'); if (!script) { for (const m of later.get(p.id) ?? []) win.postMessage(m, '*'); later.delete(p.id) } }
  return <iframe ref={ref} style={script ? { display: 'none' } : undefined} aria-hidden={script} className="html" sandbox="allow-scripts" src={`eklenti://${p.id}/${page?.file ?? '__mod'}`} title={page?.name ?? p.name} onLoad={loaded} />
}
/** Modun sekmede açılan sayfası; yol: kimlik ya da kimlik/sayfa. */
export const PluginPage = ({ id }: { id: string }) => {
  const g = useMods((s) => pageAt(s.list, id)?.page), l = useLive(), off = useMods((s) => s.off), hit = pageAt(l, id), [asked, setAsked] = useState(false)
  useEffect(() => { void loadMods().then(() => setAsked(true)) }, [id])
  if (hit) return <Frame key={hit.p.id + hit.p.rev + hit.page.id} p={hit.p} page={hit.page} />
  if (!asked) return <div className="empty">Açılıyor…</div>
  return <div className="empty">{off && g ? 'Modlar şu an kapalı.' : 'Bu mod kapalı ya da kaldırılmış.'}{off && g && <button onClick={() => modsOff(false)}>Modları aç</button>}</div>
}
/** Yan panelde duran mod sayfaları. */
export const useSides = () => useLive().flatMap((p) => p.pages.filter((g) => g.place === 'side').map((g) => ({ key: keyOfPage(p, g), name: g.name, of: p.name })))
export const ModSide = ({ of }: { of: string }) => { const hit = pageAt(useLive(), of); return hit ? <Frame key={of + hit.p.rev} p={hit.p} page={hit.page} /> : <div className="empty">Bu mod kapalı ya da kaldırılmış.</div> }
/** Ana sayfanın yerini alan mod varsa onu gösterir; kullanıcı her an programınkine döner. */
export const ModHome = ({ children }: { children: ReactNode }) => {
  const own = useWins((s) => s.own), hit = useLive().flatMap((p) => p.pages.filter((g) => g.place === 'home').map((page) => ({ p, page }))).at(-1)
  if (!hit) return <>{children}</>
  return <div className="modhome">{own ? children : <Frame key={hit.p.id + hit.p.rev} p={hit.p} page={hit.page} />}<button className="hard back" onClick={() => ownHome(!own)}>{own ? hit.page.name : 'Asıl ana sayfa'}</button></div>
}
/** Sürüklenen, boyutu değişen mod pencereleri. İzin sorusunun üstüne gelirse yalnız başlığı kalır. */
export const ModWindows = () => {
  const l = useLive(), wins = useWins((s) => s.list), [over, setOver] = useState(''), shown = main ? wins.flatMap((w) => { const hit = pageAt(l, w.key); return hit?.page.place === 'float' ? [{ w, ...hit }] : [] }) : []
  const some = shown.length > 0
  useEffect(() => {
    if (!some) return
    const look = () => { const asks = [...document.querySelectorAll('.app .ask')].map((e) => e.getBoundingClientRect()); setOver(asks.length ? useWins.getState().list.filter((w) => asks.some((r) => r.width && r.left < w.x + w.w && r.right > w.x && r.top < w.y + w.h && r.bottom > w.y)).map((w) => w.key).join() : '') }
    const t = setInterval(look, 300); return () => clearInterval(t)
  }, [some])
  const drag = (e: React.PointerEvent, w: Win, how: 'move' | 'size') => {
    if (e.button || (e.target as HTMLElement).closest('button')) return; e.preventDefault(); let now = w; const { clientX: x, clientY: y } = e, put = (n: Win) => { now = n; useWins.setState((s) => ({ list: s.list.map((q) => (q.key === w.key ? n : q)) })) }
    const m = (q: PointerEvent) => { const a = q.clientX - x, b = q.clientY - y; put(how === 'move' ? { ...w, x: Math.max(60 - w.w, Math.min(innerWidth - 60, w.x + a)), y: Math.max(40, Math.min(innerHeight - 34, w.y + b)) } : { ...w, w: Math.max(200, Math.min(innerWidth, w.w + a)), h: Math.max(120, Math.min(innerHeight, w.h + b)) }) }
    const u = () => { document.body.classList.remove('dragging'); removeEventListener('pointermove', m); removeEventListener('pointerup', u); setWins(useWins.getState().list.map((q) => (q.key === w.key ? now : q))) }
    document.body.classList.add('dragging'); addEventListener('pointermove', m); addEventListener('pointerup', u)
  }
  return some ? <div className="modwins">{shown.map(({ w, p, page }) => { const hid = over.split(',').includes(w.key); return <section key={w.key} className="modwin" aria-label={page.name} style={{ left: Math.min(w.x, innerWidth - 60), top: Math.min(w.y, innerHeight - 34), width: w.w, height: hid ? undefined : w.h }}>
    <header onPointerDown={(e) => drag(e, w, 'move')}><b>{page.name}</b>{page.name !== p.name && <small>{p.name}</small>}<span className="grow" /><button title="Kapat" onClick={() => setWins(wins.filter((x) => x.key !== w.key))}><X size={13} /></button></header>
    <div hidden={hid}><Frame key={p.rev} p={p} page={page} /></div>{!hid && <i className="rsz" onPointerDown={(e) => drag(e, w, 'size')} />}</section> })}</div> : null
}
/** Açık modların biçimini ve betiklerini çalıştırır; ana pencerede bir kez durur. */
export const ModHost = () => {
  const l = useLive(), theme = useS((s) => s.settings.theme), first = useRef(true), [ready, setReady] = useState(false)
  useEffect(() => {
    void (main ? api.plugins.stuck().catch(() => false) : Promise.resolve(false)).then((hung) => { if (hung) { modsOff(true); prefsAt('plugins') } return loadMods() }).then(() => { if (main && !broke && live().length) localStorage.setItem(FLAG, '1'); setReady(true) })
    const undo = api.on((e) => { if (e.type === 'mods' || e.type === 'settings') void loadMods(); else if (main && (e.type === 'note' || (e.type === 'file' && e.path.endsWith('.md')))) everyone('note', { path: e.path }) }), clean = () => localStorage.removeItem(FLAG), t = main ? setTimeout(clean, 6000) : undefined
    const other = (e: StorageEvent) => { if (e.key === OFF) useMods.setState({ off: !!e.newValue }) }
    if (main) addEventListener('beforeunload', clean); addEventListener('storage', other)
    if (broke) { toast('Son açılış yarıda kaldı; modlar kapatıldı'); prefsAt('plugins') }
    return () => { undo(); clearTimeout(t); removeEventListener('beforeunload', clean); removeEventListener('storage', other) }
  }, [])
  const mods = ready ? l : [], css = mods.filter((p) => p.css), sign = css.map((p) => p.id + p.rev).join()
  useEffect(() => {
    if (!css.length || looking !== undefined) return
    const el = document.createElement('style'), guard = document.createElement('style'), hold = () => { const c = getComputedStyle(document.documentElement); const b = getComputedStyle(document.body); guard.textContent = guardCss((k) => c.getPropertyValue(k), (k) => b.getPropertyValue(k)) }
    el.textContent = css.map((p) => { try { return confine(p.id, p.css!) } catch { return '' } }).join('\n'); hold(); document.head.append(el, guard)
    const o = new MutationObserver(hold); o.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-theme'] })
    return () => { o.disconnect(); el.remove(); guard.remove() }
  }, [sign])
  useEffect(() => { if (first.current) { first.current = false; return } const t = setTimeout(() => everyone('theme', document.documentElement.dataset.theme), 80); return () => clearTimeout(t) }, [theme])
  useEffect(() => main ? useS.subscribe((s, was) => {
    if (s.stat !== was.stat) for (const [path, status] of Object.entries(s.stat)) if (was.stat[path] !== status) everyone('chat', { path, status })
    const a = s.settings.active; if (a && a !== was.settings.active && s.paths.has(a)) everyone('tab', a)
  }) : undefined, [])
  return main ? <>{mods.filter((p) => p.script).map((p) => <Frame key={p.id + p.rev} p={p} />)}</> : null
}
/** Üst çubuktaki mod düğmeleri. */
export const ModButtons = () => {
  const l = useLive()
  if (!main) return null
  return <>{l.filter((p) => p.button && (p.script || p.pages.length)).slice(0, 4).map((p) => <button key={p.id} className="modb" title={p.name} onClick={() => call(p.id, 'button')}>{p.button}</button>)}</>
}

// --- ayar sayfası
const turns = (p: Plugin) => !!(p.css || p.script || p.pages.length || p.commands.length)
const adopt = (x?: ReturnType<typeof get>['settings']) => { if (x) useS.setState((s) => ({ settings: { ...s.settings, plugins: x.plugins, skin: x.skin } })) }
const useSkin = (skin?: string) => { useS.setState((q) => ({ settings: { ...q.settings, skin } })); void api.settings.set({ skin }) }
/** Kurulan mod hemen çalışır; yalnız renkten oluşan görünüm olarak seçilir. */
const settle = async (p?: Plugin | null) => { if (!p) return; if (turns(p)) adopt(await attempt(api.plugins.toggle(p.id, true))); else if (p.skin) useSkin(p.id); await loadMods(); toast(`${p.name} kuruldu`) }
const Keys = ({ l }: { l: ModCommand[] }) => <small>{l.map((c) => c.name + (c.key ? ` (${taken(c.key) ? 'kısayolu program kullanıyor' : nice(c.key)})` : '')).join(' · ')}</small>
export const Mods = () => {
  const s = useS((x) => x.settings), l = useMods((x) => x.list), off = useMods((x) => x.off), [ready, setReady] = useState<Plugin[]>([])
  useEffect(() => { void loadMods(); void api.plugins.ready().then(setReady, () => {}) }, [])
  const rest = ready.filter((p) => !l.some((x) => x.id === p.id))
  return <div className="modpage">
    <p className="dim">Programı istediğin gibi değiştir: görünüm, düzen, yeni sayfalar, yan panel, yüzen pencere, komutlar, arka planda işler. İstediğini yazman yeter; yapay zekâ hazırlar, kurmadan önce sana sorulur.</p>
    <div className="row wrap"><button className="pri" onClick={() => { useS.setState({ prefs: false }); wish('') }}>Bir şey yaptır…</button><button onClick={() => void attempt(api.plugins.open()).then(settle)}>Dosyadan kur…</button><button onClick={() => void attempt(api.plugins.install()).then(settle)}>Klasörden kur…</button><button onClick={() => void attempt(api.plugins.sample()).then(loadMods)}>Örnekten başla</button></div>
    {off && <div className="set"><div><b>Modlar şu an kapalı</b><small>Sorun çıkaran modu kapat ya da kaldır, sonra yeniden aç.</small></div><button className="pri" onClick={() => modsOff(false)}>Modları aç</button></div>}
    {l.map((p) => { const on = !!s.plugins?.includes(p.id); return <div key={p.id} className="set modrow"><div><b>{p.name}</b><small>{p.description || p.id} · {p.version}</small>{p.commands.length > 0 && <Keys l={p.commands} />}</div><div className="row wrap">
      {on && p.pending && <button className="pri" onClick={() => void attempt(api.plugins.toggle(p.id, true)).then((x) => { adopt(x); void loadMods() })}>İzinleri gözden geçir…</button>}
      {on && !off && !p.pending && p.pages.map((g) => <button key={g.id} onClick={() => openPage(p, g)}>{p.pages.length > 1 ? g.name : 'Aç'}</button>)}
      {p.skin && <button className={s.skin === p.id ? 'pri' : ''} onClick={() => useSkin(s.skin === p.id ? undefined : p.id)}>{s.skin === p.id ? 'Kullanılıyor' : 'Görünümü kullan'}</button>}
      <button onClick={() => void attempt(api.plugins.share(p.id)).then((f) => { if (f) toast('Mod dosyası kaydedildi') })}>Paylaş…</button>
      {p.old && <button onClick={() => sure(`“${p.name}” önceki hâline dönsün mü?`, 'Önceki hâline dön', () => void attempt(api.plugins.back(p.id)).then((x) => { if (x) { void loadMods(); toast(`${x.name} ${x.version} geri geldi`) } }))}>Önceki hâline dön</button>}
      <button className="danger" onClick={() => sure(`“${p.name}” modu kaldırılsın mı?`, 'Kaldır', () => void attempt(api.plugins.remove(p.id)).then((x) => { adopt(x); void loadMods() }))}>Kaldır</button>
      {turns(p) && <input type="checkbox" role="switch" className="switch" aria-label={`${p.name} açık`} checked={on} onChange={() => void attempt(api.plugins.toggle(p.id, !on)).then(adopt)} />}</div></div> })}
    {rest.length > 0 && <><h3>Hazır modlar</h3>{rest.map((p) => <div key={p.id} className="set"><div><b>{p.name}</b><small>{p.description}</small></div><button onClick={() => void attempt(api.plugins.add(p.id)).then(settle)}>Kur</button></div>)}</>}
    <p className="dim">{`Bir mod sorun çıkarırsa ${nice('ctrl+alt+shift+m')} hepsini kapatır, yeniden basınca açar.`}</p></div>
}
