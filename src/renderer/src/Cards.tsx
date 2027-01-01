import { ctl } from './os'
import { pct } from '@shared/lang'
import { Suspense, lazy, memo, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ExternalLink, X as Cross, MousePointerClick, ChevronDown, RotateCw, Smartphone, Volume2, VolumeX } from './icons'
import { Mark } from './Pixel'
import type { FreshInfo } from '@shared/types'
import { baseOf, extOf, isPicture } from '@shared/canvas'
import { looking, api, attempt, menu, make, refresh, fillChat, loadCanvas, loadFocus, openTab, patchSettings, prompt, sure, toast, movers, useS } from './store'
import { Chat } from './Chat'
import { ACTS, comboOf, keyOf } from './keys'
import { passOf } from './pass'
import { Note } from './Note'
import { looksPath, openPath } from './Files'

const Board = lazy(() => import('./Board').then((m) => ({ default: m.Board })))
const Race = lazy(() => import('./Race').then((m) => ({ default: m.Race })))
const Sketch = lazy(() => import('./Sketch').then((m) => ({ default: m.Sketch })))
const url = (scheme: string, p: string, v?: number) => `${scheme}://kasa/${p.split('/').map(encodeURIComponent).join('/')}${v ? '?v=' + v : ''}`

type X = typeof import('./xterm')
let X: X | undefined
const screens = new Map<string, { term: InstanceType<X['Terminal']>; fit: InstanceType<X['FitAddon']>; find: InstanceType<X['SearchAddon']>; el: HTMLDivElement; id: string; of: string; up: boolean; /** Bu terminali gösteren yerler; sonuncusu çizer. */ boxes: HTMLDivElement[] }>()
/** Terminal açık ve çalışıyor mu? */
export const termOn = (id: string) => !!screens.get(id)?.up
/** Yan paneldeki terminalin kimliği klasörün yolunu içinde taşır; ana süreç de aynı kuralla çevirir. */
movers.add((fix) => { for (const [k, s] of [...screens]) { const [, dir, no] = /^dock:(.*)(:\d+)$/.exec(k) ?? [], to = no ? `dock:${fix(dir)}${no}` : fix(k); s.of = fix(s.of); if (to !== k) { screens.get(to)?.term.dispose(); screens.delete(k); s.id = to; screens.set(to, s) } } })
api.on((e) => { if (e.type === 'term') screens.get(e.id)?.term.write(e.data); if (e.type === 'termExit') { if (e.gone) { for (const [k, x] of [...screens]) if (k === e.id || k.startsWith(e.id + '/')) { x.up = false; screens.delete(k); x.el.remove(); x.term.dispose() } return } const s = screens.get(e.id); if (s) s.up = false; s?.term.write('\r\n\x1b[90mTerminal kapandı. Yeniden açmak için Enter’a bas.\x1b[0m\r\n') } })
/** Tuval büyütülüp küçültülünce fare noktası terminalin kendi ölçüsüne çevrilir; yoksa yanlış harf seçilir. */
let heldTerm: HTMLElement | null = null
for (const t of ['mousedown', 'mousemove', 'mouseup'] as const) addEventListener(t, (e) => {
  if (t === 'mousemove' && !e.buttons) heldTerm = null
  const s = heldTerm ?? (e.target instanceof Element ? e.target.closest('.xt')?.querySelector<HTMLElement>('.xterm-screen') : null); if (!s) return
  heldTerm = t === 'mousedown' ? s : t === 'mouseup' ? null : heldTerm
  const r = s.getBoundingClientRect(), k = r.width / (parseFloat(s.style.width) || s.offsetWidth); if (!(k > 0) || Math.abs(k - 1) < 0.002) return
  const x = r.left + (e.clientX - r.left) / k, y = r.top + (e.clientY - r.top) / k
  Object.defineProperties(e, { clientX: { value: x }, clientY: { value: y } })
}, true)
/** Terminal çizicisi ilk terminal açılınca yüklenir. */
const Shut = ({ what, name }: { what: string; name: string }) => <div className="empty">{what}: {name}</div>
export const Term = (p: { id: string; of: string }) => (looking !== undefined ? <Shut what="Terminal" name={baseOf(p.id)} /> : <TermIn {...p} />)
const TermIn = (p: { id: string; of: string }) => { const [ok, set] = useState(!!X); useEffect(() => { if (!X) void import('./xterm').then((m) => { X = m; set(true) }) }, []); return ok ? <Screen {...p} /> : <div className="empty">Açılıyor…</div> }
const Screen = ({ id, of }: { id: string; of: string }) => {
  const box = useRef<HTMLDivElement>(null), dark = useS((s) => s.settings.theme)
  useEffect(() => {
    let s = screens.get(id), dead = false
    if (!s) {
      const term = new X!.Terminal({ fontFamily: 'Cascadia Mono, Consolas, monospace', fontSize: 13, cursorBlink: true, allowProposedApi: false, scrollback: 5000 }), fit = new X!.FitAddon(), find = new X!.SearchAddon(); term.loadAddon(fit); term.loadAddon(find)
      term.registerLinkProvider({ provideLinks: (y, cb) => { const t = term.buffer.active.getLine(y - 1)?.translateToString(true) ?? ''; cb([...t.matchAll(/https?:\/\/[^\s"'<>)]+|[^\s"'<>|]+/g)].map((m) => ({ text: m[0].replace(/[,;.:]+$/, ''), at: m.index })).filter((x) => /^https?:/.test(x.text) || looksPath(x.text)).map((x) => ({ text: x.text, range: { start: { x: x.at + 1, y }, end: { x: x.at + x.text.length, y } }, activate: () => void (/^https?:/.test(x.text) ? api.openExternal(x.text) : openPath(me.of, x.text)) }))) } })
      const el = document.createElement('div'); el.className = 'xt'; term.open(el); const me = s = { term, fit, find, el, id, of, up: true, boxes: [] }; screens.set(id, me)
      const open = () => void attempt(api.term.open(me.id, me.of, term.cols, term.rows)).then((r) => { if (r?.back) term.write(r.back); if (r?.wait) { const w = r.wait; toast(`Bu terminal açılınca şunu çalıştırmak istiyor: ${w.slice(0, 120)}`, { label: 'Çalıştır', run: () => void attempt(api.term.start(id, w)).then(() => api.term.write(id, w + '\r')) }) } })
      term.onData((d) => { if (me.up) api.term.write(me.id, d); else if (d === '\r') { me.up = true; term.reset(); open() } })
      term.attachCustomKeyEventHandler((e) => {
        if (e.type !== 'keydown' || !ctl(e)) return true
        if (e.key === 'c' && term.hasSelection()) { void api.copy(term.getSelection()); term.clearSelection(); return false }
        if (e.key === 'v') return false
        if (e.key === 'f') { el.dispatchEvent(new CustomEvent('ara', { bubbles: true, detail: term.getSelection() })); return false }
        return true
      })
      setTimeout(() => { if (el.isConnected) fit.fit(); open() }, 30)
    }
    const { term, fit, el, boxes } = s, mine = box.current!, own = s; mine.append(el); boxes.push(mine)
    const css = getComputedStyle(document.documentElement), v = (n: string) => css.getPropertyValue(n).trim()
    term.options.theme = { background: v('--card'), foreground: v('--ink'), cursor: v('--ink'), selectionBackground: '#8886' }
    const ro = new ResizeObserver(() => { if (dead || !mine.clientWidth || el.parentElement !== mine) return; try { fit.fit(); api.term.resize(own.id, term.cols, term.rows) } catch { /* ekranda değil */ } }); ro.observe(mine)
    // Başka bir yer aynı terminali gösteriyorsa ekran oraya döner; kart boş kalmaz.
    return () => { dead = true; ro.disconnect(); boxes.splice(boxes.lastIndexOf(mine), 1); const next = boxes.at(-1); if (el.parentElement === mine) { if (next) { next.append(el); try { fit.fit(); api.term.resize(own.id, term.cols, term.rows) } catch { /* ekranda değil */ } } else el.remove() } }
  }, [id, of, dark])
  const [q, setQ] = useState<string | null>(null), [none, setNone] = useState(false), go = (v: string, back = true, inc = false) => { const f = screens.get(id)?.find; if (!f) return; if (!v) { f.clearDecorations(); return setNone(false) } setNone(!(back ? f.findPrevious(v, { incremental: inc }) : f.findNext(v))) }, shut = () => { setQ(null); screens.get(id)?.term.focus() }
  useEffect(() => { const b = box.current!, on = (e: Event) => setQ((e as CustomEvent).detail || ''); b.addEventListener('ara', on); return () => b.removeEventListener('ara', on) }, [])
  /** Sağ tık: seçiliyse kopyalar, değilse yapıştırır. */
  const right = (e: React.MouseEvent) => { e.preventDefault(); e.stopPropagation(); const t = screens.get(id)?.term; if (!t) return; if (t.hasSelection()) { void api.copy(t.getSelection()).then(() => toast('Kopyalandı')); t.clearSelection() } else void api.copied().then((x) => { if (x) t.paste(x); t.focus() }) }
  return <div className="term" ref={box} onKeyDown={(e) => e.stopPropagation()} onContextMenu={right}>{q !== null && <div className="findbar" onContextMenu={(e) => e.stopPropagation()}><input autoFocus placeholder="Terminalde bul" value={q} onChange={(e) => { setQ(e.target.value); go(e.target.value, true, true) }} onKeyDown={(e) => { if (e.key === 'Escape') shut(); if (e.key === 'Enter') go(q, !e.shiftKey) }} /><small>{none ? 'yok' : ''}</small><button title="Önceki" onClick={() => go(q)}>↑</button><button title="Sonraki" onClick={() => go(q, false)}>↓</button><button title="Kapat" onClick={shut}>×</button></div>}</div>
}
export const killTerm = (id: string) => { screens.get(id)?.term.dispose(); screens.delete(id); void api.term.kill(id) }

type Wv = HTMLElement & { src: string; goBack(): void; goForward(): void; canGoBack(): boolean; canGoForward(): boolean; reload(): void; stop(): void; loadURL(u: string): Promise<void>; getURL(): string; getWebContentsId(): number; setAudioMuted(m: boolean): void; executeJavaScript(s: string): Promise<any> }
/** Sayfada öğe seçtirir. Sayfanın kendi içinde çalışır; sonuç yalnız metin ve konumdur. */
const PICK = `new Promise((ok)=>{window.__atolyeSec?.();const d=document,b=d.createElement('div');b.style.cssText='position:fixed;z-index:2147483647;pointer-events:none;border:2px solid #7ab800;background:#b6ff0026;border-radius:3px';d.documentElement.append(b);let el=null;const mv=(e)=>{el=e.target;const r=el.getBoundingClientRect();Object.assign(b.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'})},end=(v)=>{b.remove();for(const [n,f] of [['mousemove',mv],['click',ck],['keydown',ky]])removeEventListener(n,f,true);delete window.__atolyeSec;requestAnimationFrame(()=>requestAnimationFrame(()=>ok(v)))},ck=(e)=>{e.preventDefault();e.stopPropagation();el=e.target;const r=el.getBoundingClientRect(),p=[];for(let x=el;x&&x.nodeType===1&&p.length<5;x=x.parentElement){if(x.id){p.unshift('#'+x.id);break}const c=[...x.classList].slice(0,2).map((k)=>'.'+k).join(''),s=x.parentElement?[...x.parentElement.children].filter((q)=>q.tagName===x.tagName):[];p.unshift(x.tagName.toLowerCase()+c+(s.length>1?':nth-of-type('+(s.indexOf(x)+1)+')':''))}const c=el.cloneNode(true);c.querySelectorAll?.('input,textarea').forEach((i)=>i.removeAttribute('value'));c.removeAttribute?.('value');const x=Math.max(0,r.left),y=Math.max(0,r.top);end({url:location.origin+location.pathname,sel:p.join(' > '),text:(el.innerText||el.alt||'').trim().slice(0,600),html:c.outerHTML.slice(0,1800),box:{x,y,width:Math.min(innerWidth,r.right)-x,height:Math.min(innerHeight,r.bottom)-y}})},ky=(e)=>{if(e.key==='Escape'){e.preventDefault();end(null)}};window.__atolyeSec=()=>end(null);addEventListener('mousemove',mv,true);addEventListener('click',ck,true);addEventListener('keydown',ky,true)})`
export const fixUrl = (u: string) => { const t = u.trim(); if (/^https?:\/\//i.test(t)) return t; if (/^(localhost|127\.|192\.168\.|10\.|\[::1\])/.test(t)) return 'http://' + t; if (/^[^\s/]+\.[^\s]{2,}/.test(t)) return 'https://' + t; return 'https://www.google.com/search?q=' + encodeURIComponent(t) }
const PHONES: [string, string, number, number, number, boolean][] = [['ip15', 'iPhone 15', 393, 852, 3, true], ['ipse', 'iPhone SE', 375, 667, 2, true], ['px8', 'Pixel 8', 412, 915, 2.625, false], ['ipad', 'iPad mini', 744, 1133, 2, true]]
type WebProps = { url: string; bar?: boolean; live?: boolean; onUrl?: (u: string) => void; onPick?: (t: string) => void }
export const Web = (p: WebProps) => (looking !== undefined ? <Shut what="Web sayfası" name={p.url} /> : <WebIn {...p} />)
const WebIn = ({ url: first, bar, live = true, onUrl, onPick }: WebProps) => {
  const ref = useRef<Wv>(null), [u, setU] = useState(first), [start] = useState(first), [err, setErr] = useState(''), [sel, setSel] = useState(false), [mute, setMute] = useState(false), [busy, setBusy] = useState(false), [can, setCan] = useState([false, false]), lost = useRef('')
  const saved = useS((s) => s.settings.phone), [ph, setPh] = useState(''), [side, setSide] = useState(false), [room, setRoom] = useState([0, 0]), hold = useRef<HTMLDivElement>(null), ready = useRef(false), was = useRef('')
  const p = PHONES.find((x) => x[0] === ph), pw = p ? (side ? p[3] : p[2]) : 0, phh = p ? (side ? p[2] : p[3]) : 0, fit = p && room[0] ? Math.max(0.1, Math.min(1, (room[0] - 28) / pw, (room[1] - 52) / phh)) : 1
  useEffect(() => { const b = hold.current!, ro = new ResizeObserver(() => setRoom([b.clientWidth, b.clientHeight])); ro.observe(b); return () => ro.disconnect() }, [])
  useEffect(() => { if (!ready.current || (!p && !was.current)) return; const t = setTimeout(() => { const f = was.current !== ph; was.current = ph; void attempt(api.web.device(ref.current!.getWebContentsId(), p ? { w: pw, h: phh, dpr: p[4], scale: fit, ios: p[5], fresh: f } : null)) }, 60); return () => clearTimeout(t) }, [ph, side, fit])
  const phones = (e: React.MouseEvent) => { if (!ready.current) return void toast('Sayfa açılınca dene'); menu(e, [...PHONES.map(([k, n, w, h]) => ({ label: `${n} · ${w}×${h}`, on: k === ph, run: () => { setPh(k); void patchSettings({ phone: k }) } })), ...(p ? [{ label: side ? 'Dik çevir' : 'Yan çevir', run: () => setSide(!side) }, { label: 'Bilgisayar görünümü', run: () => setPh('') }] : [])]) }
  const pick = async () => {
    const w = ref.current!; if (sel) { setSel(false); return void w.executeJavaScript('window.__atolyeSec?.()') }
    if (err || !/^https?:/.test(w.getURL())) return toast('Önce bir sayfa aç')
    setSel(true); const r = await w.executeJavaScript(PICK).catch(() => null); setSel(false); if (!r || typeof r !== 'object') return
    const s = (v: unknown, n: number) => String(v ?? '').slice(0, n), pic = r.box?.width > 1 && r.box?.height > 1 ? await attempt(api.web.shot(w.getWebContentsId(), r.box)) : undefined
    onPick!(`Sayfadaki şu öğe hakkında:\nAdres: ${s(r.url, 300)}\nYeri: ${s(r.sel, 400)}${r.text ? `\nYazısı: ${s(r.text, 600)}` : ''}\n\`\`\`html\n${s(r.html, 1800)}\n\`\`\`\n${pic ? `@[${pic}] ` : ''}`)
  }
  useEffect(() => {
    const w = ref.current; if (!w) return
    const nav = () => { setU(w.getURL()); setErr(''); setCan([w.canGoBack(), w.canGoForward()]); onUrl?.(w.getURL()) }, bad = (e: any) => { if (e.isMainFrame && e.errorCode !== -3) lost.current = e.validatedURL, setErr(e.errorDescription === 'ERR_CONNECTION_REFUSED' ? 'Bu adreste çalışan bir şey yok.' : `Sayfa açılamadı (${e.errorDescription})`) }
    const go = () => setBusy(true), end = () => setBusy(false); w.addEventListener('did-start-loading', go); w.addEventListener('did-stop-loading', end)
    const up = () => { ready.current = true }; w.addEventListener('dom-ready', up); w.addEventListener('did-navigate', nav); w.addEventListener('did-navigate-in-page', nav); w.addEventListener('did-fail-load', bad)
    return () => { w.removeEventListener('did-start-loading', go); w.removeEventListener('did-stop-loading', end); w.removeEventListener('dom-ready', up); w.removeEventListener('did-navigate', nav); w.removeEventListener('did-navigate-in-page', nav); w.removeEventListener('did-fail-load', bad) }
  }, [])
  return <div className="web">
    {bar && <div className="bar"><button title="Geri" disabled={!can[0]} onClick={() => ref.current?.goBack()}><ArrowLeft size={14} /></button><button title="İleri" disabled={!can[1]} onClick={() => ref.current?.goForward()}><ArrowRight size={14} /></button><button title={busy ? 'Durdur' : 'Yenile'} onClick={() => { if (busy) { try { ref.current?.stop() } catch { /* sayfa daha bağlanmadı */ } } else if (ready.current) ref.current?.reload() }}>{busy ? <Cross size={13} /> : <RotateCw size={13} />}</button><input aria-label="Web adresi" value={u} onChange={(e) => setU(e.target.value)} onFocus={(e) => e.target.select()} onKeyDown={(e) => { if (e.key === 'Enter' && u.trim()) void ref.current?.loadURL(fixUrl(u)).catch(() => {}); if (e.key === 'Escape' && ready.current) setU(ref.current!.getURL()) }} />{onPick && <button className={sel ? 'lit' : ''} title={sel ? 'Seçmekten vazgeç (Esc)' : 'Sayfadan öğe seçip sohbete ekle'} onClick={() => void pick()}><MousePointerClick size={14} /></button>}<button className={p ? 'lit' : ''} title="Telefon görünümü" onClick={(e) => (p || !saved ? phones(e) : ready.current && setPh(saved))}><Smartphone size={14} /></button><button className={mute ? 'lit' : ''} title={mute ? 'Sesi aç' : 'Sayfayı sessize al'} onClick={() => { if (ready.current) { ref.current?.setAudioMuted(!mute); setMute(!mute) } }}>{mute ? <VolumeX size={14} /> : <Volume2 size={14} />}</button><button title="Tarayıcında aç" onClick={() => void api.openExternal(u)}><ExternalLink size={13} /></button></div>}
    {busy && !bar && <i className="load" role="status" aria-label="Açılıyor…" />}
    <div ref={hold} className={`hold ${p ? 'phone' : ''}`}><webview ref={ref} src={start} partition="persist:web" style={{ pointerEvents: live ? 'auto' : 'none', ...(p ? { flex: 'none', width: Math.round(pw * fit), height: Math.round(phh * fit) } : {}) }} />{p && <button className="size" title="Döndür" onClick={() => setSide(!side)}>{p[1]} · {pw} × {phh} · {pct(Math.round(fit * 100))}<RotateCw size={12} /></button>}</div>
    {err && <div className="empty over tall"><span>{err}</span><button disabled={busy} onClick={() => void ref.current?.loadURL(lost.current || fixUrl(u)).catch(() => {})}>Yeniden dene</button></div>}
  </div>
}

const MiniCanvas = ({ path }: { path: string }) => {
  const c = useS((s) => s.canv[path]), stat = useS((s) => s.stat), bad = useS((s) => s.bad[path])
  useEffect(() => { void loadCanvas(path).catch(() => {}) }, [path])
  if (!c) return <div className="empty">{bad ?? 'Açılıyor…'}</div>
  const ns = c.doc.nodes; if (!ns.length) return <button className="empty" onClick={() => openTab(path)}>Boş tuval · aç</button>
  const x0 = Math.min(...ns.map((n) => n.x)), y0 = Math.min(...ns.map((n) => n.y)), w = Math.max(...ns.map((n) => n.x + n.width)) - x0, h = Math.max(...ns.map((n) => n.y + n.height)) - y0
  return <button className="mini" aria-label={baseOf(path)} onClick={() => openTab(path)}><svg viewBox={`${x0 - 40} ${y0 - 40} ${w + 80} ${h + 80}`}>{ns.map((n) => <rect key={n.id} x={n.x} y={n.y} width={n.width} height={n.height} rx={18} className={n.type === 'group' ? 'g' : stat[n.file ?? ''] ?? ''} />)}</svg></button>
}
const MiniFocus = ({ path }: { path: string }) => { const f = useS((s) => s.focus[path]), bad = useS((s) => s.bad[path]); useEffect(() => { void loadFocus(path).catch(() => {}) }, [path]); if (!f) return <div className="empty">{bad ?? 'Açılıyor…'}</div>; if (!f.items.length) return <button className="empty" onClick={() => openTab(path)}>Boş odak · aç</button>; return <button className="mini list" onClick={() => openTab(path)}>{f.items.map((i) => <span key={i}>{baseOf(i)}</span>)}</button> }

const EVERY: [number, string][] = [[0, 'Yalnız ben isteyince'], [5, '5 dakikada bir'], [15, '15 dakikada bir'], [30, '30 dakikada bir'], [60, 'Saatte bir'], [360, '6 saatte bir'], [1440, 'Günde bir']]
const allowFresh = (path: string, i: FreshInfo, every = i.every) => new Promise<boolean>((ok) => { if (i.ok) return ok(true); sure(`“${baseOf(path)}” kendini yenilesin mi?`, 'İzin ver ve çalıştır', () => void attempt(api.card.allow(path, i.hash, every).then(() => true)).then((x) => ok(!!x)), `Bu kod bilgisayarında, senin yetkinle çalışır${every ? ` ve ${every} dakikada bir yinelenir` : ''}. Kod değişirse yeniden sorulur. Tanımadığın bir koda izin verme.\n\n${i.code}`); const off = useS.subscribe((s) => { if (!s.sure) { off(); setTimeout(() => ok(false), 1500) } }) })
const refreshCard = async (path: string) => { const i = await api.card.fresh(path); if (!i) throw new Error('Kartta yenileme betiği yok'); if (!(await allowFresh(path, i))) throw new Error('İzin verilmedi'); await api.card.refresh(path) }
const ago = (t: number) => { const m = Math.floor((Date.now() - t) / 6e4); return m < 1 ? 'şimdi' : m < 60 ? `${m} dk önce` : m < 1440 ? `${Math.floor(m / 60)} sa önce` : `${Math.floor(m / 1440)} gün önce` }
/** Kendini yenileyen kartın köşesindeki durum düğmesi. */
const Fresh = ({ path, v }: { path: string; v?: number }) => {
  const [i, setI] = useState<FreshInfo | null>(null), [busy, setBusy] = useState(false), load = () => void api.card.fresh(path).then(setI, () => setI(null))
  useEffect(() => { load(); const t = setInterval(load, 6e4); return () => clearInterval(t) }, [path, v]); if (!i) return null
  const go = () => { setBusy(true); void attempt(refreshCard(path)).finally(() => { setBusy(false); load() }) }, gap = (n: number) => void allowFresh(path, i, n).then((ok) => { if (ok) void attempt(api.card.allow(path, i.hash, n)).then(load) })
  return <div className={`fresh ${i.err ? 'bad' : ''} ${i.ok ? '' : 'ask'}`}><button disabled={busy || i.busy} title={i.err ?? 'Şimdi yenile'} onClick={go}><RotateCw size={12} />{busy || i.busy ? 'Yenileniyor' : !i.ok ? 'Yenilemeye izin ver' : i.err ? 'Yenilenemedi' : i.last ? ago(i.last) : 'Yenile'}</button><button title="Ne sıklıkla" onClick={(e) => menu(e, [...EVERY.map(([n, l]) => ({ label: l, on: i.ok && i.every === n, run: () => gap(n) })), ...(i.ok ? [{ label: 'İzni kaldır', danger: true, run: () => void attempt(api.card.forbid(path)).then(load) }] : [])])}><ChevronDown size={11} /></button></div>
}
export const BLANK = '<!doctype html>\n<!-- atolye:bos -->\n<meta charset="utf-8">\n<body class="atolye"></body>\n'
export const newTab = (dir: string) => prompt('Sekmenin adı', 'Panom', 'Oluştur', (n) => void make(dir, 'html', n, BLANK).then((p) => { if (p) openTab(p) }))
const IDEAS = ['Haftalık planımı gösteren bir çizelge', 'Gelir ve giderimi tuttuğum bir sayfa', 'Birim çeviren bir hesaplayıcı', 'Güneş sistemi simülasyonu', 'Klavyeyle oynanan küçük bir oyun']
/** Tam sayfa açılan kart: yanındaki sohbetle konuşarak geliştirilir. */
const TabPage = ({ path, v }: { path: string; v?: number }) => {
  const [chat, setChat] = useState(''), [open, setOpen] = useState(false), [blank, setBlank] = useState(false), [t, setT] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { void api.vault.read(path).then((x) => setBlank(x.includes('<!-- atolye:bos -->')), () => {}) }, [path, v]); useEffect(() => { setChat(''); setOpen(false) }, [path])
  const talk = async () => { if (chat) return chat; const p = await attempt(api.chat.tab(path)); if (p) { setChat(p); void refresh() } return p }
  const say = async (x: string) => { if (!x.trim() || busy) return; setBusy(true); const p = await talk(); setBusy(false); if (p) { setOpen(true); setT(''); void attempt(api.chat.send(p, x)) } }
  return <div className="tabpage"><div className="sheet"><Card path={path} v={v} />
    {blank && !open && <div className="blank"><Mark size={72} /><h2>Bu sekme ne olsun?</h2><form onSubmit={(e) => { e.preventDefault(); void say(t) }}><input autoFocus value={t} placeholder="İstediğini yaz, yapay zekâ kursun" onChange={(e) => setT(e.target.value)} /><button className="pri" disabled={!t.trim() || busy}>Kur</button></form><div>{IDEAS.map((x) => <button key={x} onClick={(e) => { setT(x); e.currentTarget.closest('.blank')?.querySelector('input')?.focus() }}>{x}</button>)}</div></div>}
    {!open && !blank && <button className="shape" title="Bu sayfayı sohbetle değiştir" onClick={() => void talk().then((p) => p && setOpen(true))}><Mark size={18} />Değiştir</button>}</div>
    {open && chat && <aside><header><b>Sekmeyi geliştir</b><button onClick={() => setOpen(false)}>Kapat</button></header><Chat path={chat} /></aside>}</div>
}
/** Tam sayfa not ve isteyince yanında açılan kendi sohbeti. */
const NotePage = ({ path }: { path: string }) => {
  const [chat, setChat] = useState(''); useEffect(() => setChat(''), [path])
  return <div className="tabpage"><div className="sheet"><Note path={path} page />{!chat && <button className="shape" title="Bu notla ilgili konuş" onClick={() => void attempt(api.chat.tab(path)).then((p) => { if (p) { setChat(p); void refresh() } })}><Mark size={18} />Not hakkında konuş</button>}</div>{chat && <aside><header><b>Not sohbeti</b><button onClick={() => setChat('')}>Kapat</button></header><Chat path={chat} /></aside>}</div>
}
/** Kapalı kutudaki HTML kart. Kendi verisini saklar; ileti göndermesi için bir kez izin istenir. */
const Card = ({ path, v }: { path: string; v?: number }) => {
  const ref = useRef<HTMLIFrameElement>(null), theme = useS((s) => s.settings.theme), acc = useS((s) => s.settings.accent)
  useEffect(() => {
    const back = (m: object) => ref.current?.contentWindow?.postMessage(m, '*')
    const colors = () => { const c = getComputedStyle(document.documentElement); return Object.fromEntries([['--tema', document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'], ...['--bg', '--panel', '--card', '--up', '--line', '--ink', '--dim', '--acc', '--on'].map((k) => [k, c.getPropertyValue(k)])]) }
    const allowed = () => new Promise<void>((ok, no) => { let yes = false; if (useS.getState().settings.cards?.includes(path)) return ok(); sure(`“${baseOf(path)}” kartına izin ver`, 'İzin ver', () => { yes = true; void patchSettings({ cards: [...new Set([...(useS.getState().settings.cards ?? []), path])] }).then(ok) }, 'Bu kart yardımcıya ya da akışa kendi başına ileti gönderebilecek, yapay zekâya soru sorabilecek. Sorular kullanım hakkından gider. Kartı tanımıyorsan vazgeç.'); const off = useS.subscribe((s) => { if (!s.sure) { off(); setTimeout(() => { if (!yes) no(new Error('İzin verilmedi')) }) } }) })
    const run = async (ad: string, a: unknown[]) => {
      if (ad === 'veri.al') return api.card.get(path)
      if (looking !== undefined) return null
      if (ad === 'veri.yaz') return api.card.set(path, a[0] ?? null)
      if (ad === 'yenile') return refreshCard(path)
      const t = String(a[0] ?? '').slice(0, 8000); if (!t.trim()) throw new Error('Metin boş')
      if (ad === 'doldur') { const h = await api.chat.assistant(); useS.setState({ dock: true, dockKind: 'helper' }); return fillChat(h, t) }
      if (ad === 'gonder') { await allowed(); return void (await api.card.send(path, t)) }
      if (ad === 'sor') { await allowed(); return api.card.ask(path, t) }
      if (ad === 'gecir') { await allowed(); if (!(await api.card.emit(path, t))) throw new Error('Kart bir akışın içinde değil'); return }
      throw new Error(`Bilinmeyen istek: ${ad}`)
    }
    // Yalnız içinde olunan kartın tuşu sayılır. Kart önce odağı bırakır ki kapanmadan yarım işini saklayabilsin.
    const press = (k: unknown) => {
      const id = looking === undefined && document.activeElement === ref.current ? passOf(k, comboOf, keyOf) : undefined; if (!id) return
      if (id === 'full') return ACTS.full.run()
      ref.current?.blur(); setTimeout(() => ACTS[id].run(), 80)
    }
    const h = (e: MessageEvent) => { if (e.source !== ref.current?.contentWindow || e.data?.atolye !== 1) return; const { n, ad, a } = e.data; if (ad === 'hazir') return back({ renk: colors() }); if (ad === 'tus') return press(a?.[0]); void run(String(ad), Array.isArray(a) ? a : []).then((x) => back({ n, v: x }), (x) => back({ n, hata: String(x.message ?? x) })) }
    addEventListener('message', h); requestAnimationFrame(() => back({ renk: colors() })); return () => removeEventListener('message', h)
  }, [path, theme, acc])
  return <><iframe ref={ref} className="html" sandbox="allow-scripts allow-pointer-lock" allow="autoplay; gamepad; fullscreen" src={url('kart', path, v)} title={baseOf(path)} /><Fresh path={path} v={v} /></>
}
const Pic = ({ path, v }: { path: string; v?: number }) => { const [bad, set] = useState(false); useEffect(() => set(false), [path, v]); return bad ? <div className="empty">{`${baseOf(path)} açılamadı`}</div> : <img className="pic" draggable={false} src={url('atolye', path, v)} alt={baseOf(path)} onError={() => set(true)} /> }
const wait = <div className="empty">Açılıyor…</div>
/** Kasadaki bir dosyanın kart içi; tuval, odak ve sekme aynı parçayı kullanır. */
export const Body = memo(({ path, page }: { path: string; page?: boolean }) => {
  const v = useS((s) => s.edited[path]), known = useS((s) => s.paths.size === 0 || s.paths.has(path))
  if (!known) return <div className="empty">Bu dosya artık yok.</div>
  const x = extOf(path)
  if (x === 'chat') return <Chat path={path} />
  if (x === 'md') return page ? <NotePage path={path} /> : <Note path={path} />
  if (x === 'term') return <Term id={path} of={path} />
  if (x === 'sketch') return <Suspense fallback={wait}><Sketch path={path} /></Suspense>
  if (x === 'pano') return <Suspense fallback={wait}><Board path={path} v={v} /></Suspense>
  if (x === 'yaris') return <Suspense fallback={wait}><Race path={path} v={v} /></Suspense>
  if (x === 'canvas') return <MiniCanvas path={path} />
  if (x === 'focus') return <MiniFocus path={path} />
  if (x === 'html') return page ? <TabPage path={path} v={v} /> : <Card path={path} v={v} />
  if (isPicture(path)) return <Pic path={path} v={v} />
  return <div className="empty">Bu dosya türü gösterilemiyor.</div>
})
export const askUrl = (run: (u: string) => void) => prompt('Web adresi', '', 'Aç', (v) => run(fixUrl(v)))
