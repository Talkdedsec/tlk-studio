import { LOC, dec } from '@shared/lang'
import { Bot } from './Bot'
import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Plus } from './icons'
import type { Provider, Usage } from '@shared/types'
import { baseOf, dirOf, isPicture, plain } from '@shared/canvas'
import { PIX } from './Pixel'
import { askUrl } from './Cards'
import { boxes } from './Chat'
import { huesOf } from './hue'
import { iconOf } from './Sidebar'
import { byHour } from '@shared/wallnames'
import { PixScene, useWall } from './Wall'
import { Gallery, start } from './Layouts'
import { nameOf } from './names'
import { api, attempt, draft, drafts, fail, fillChat, flat, get, make, menu, openTab, prompt, refresh, removeFile, renameFile, reveal, useS, type MenuItem } from './store'
import { vaultMenu } from './Disk'
import { ago, span } from './util'

const hello = (h = new Date().getHours()) => (h < 6 ? 'İyi geceler' : h < 12 ? 'Günaydın' : h < 18 ? 'İyi günler' : 'İyi akşamlar')
const big = (n: number) => (n >= 1e6 ? `${dec((n / 1e6).toFixed(1))} milyon` : n >= 1e4 ? `${Math.round(n / 1e3)} bin` : n.toLocaleString(LOC))
type Bar = { day: string; v: number; tip: string }
/** Haftanın tek grafiği. Yalnız bugün renklidir; üstüne gelince o günün değeri okunur. */
const Week = ({ bars }: { bars: Bar[] }) => {
  const [at, setAt] = useState(-1), max = Math.max(1, ...bars.map((b) => b.v)), day = (d: string) => new Date(d + 'T12:00').toLocaleDateString(LOC, { weekday: 'short' })
  return <div className="gbars" role="img" aria-label={bars.map((b) => b.tip).join(', ')} onPointerLeave={() => setAt(-1)}>{bars.map((b, i) => <span key={b.day} className={i === at ? 'on' : ''} onPointerEnter={() => setAt(i)}><i className={i === bars.length - 1 ? 'now' : ''} style={{ height: `${Math.max(2, (b.v / max) * 100)}%` }} /><small>{day(b.day)}</small></span>)}
    {at >= 0 && <div className="gtip" style={{ left: `${Math.min(80, Math.max(20, ((at + 0.5) / bars.length) * 100))}%` }}>{bars[at].tip}</div>}</div>
}
const IDEAS: [string, string][] = [['Beni bekleyen ne var?', 'Hangi sohbetler beni bekliyor, hangileri bitti? Kısaca özetle.'], ['Projeyi tanı', 'Bu klasördeki projeyi incele, ne yaptığını ve nasıl çalıştırıldığını kısaca anlat.'], ['Değişiklikleri incele', 'Kaydedilmemiş değişiklikleri incele, hataları önem sırasıyla yaz. Hiçbir şeyi değiştirme.']]
/** Kenar çubuğundaki dosya menüsünün aynısı. */
const fileItems = (p: string): MenuItem[] => [{ label: 'Aç', run: () => openTab(p) }, { label: 'Yanda aç', run: () => openTab(p, true) }, { label: 'Yeniden adlandır…', run: () => renameFile(p) }, ...vaultMenu(p), { sep: true, label: '' }, { label: 'Sil', danger: true, run: () => void removeFile(p) }]
/** Ana ekran: ortada yazıp başlama yeri, yanlarda çalışmanın sayıları, altta sohbetlerin son hali. */
export const Home = () => {
  const wall = useWall()
  const recent = useS((s) => s.recent), tree = useS((s) => s.tree), provs = useS((s) => s.providers), def = useS((s) => s.settings.provider)
  const [t, setTxt] = useState(() => drafts.get('ana:') ?? ''), setT = (v: string) => { setTxt(v); draft('ana:', v) }, sending = useRef(false), [picked, setP] = useState<Provider | null>(null), p = picked ?? def, [dir, setDir] = useState(''), [u, setU] = useState<Usage | null>(null), ref = useRef<HTMLTextAreaElement>(null)
  const live = recent.filter((r) => r.status === 'working'), need = recent.filter((r) => r.status === 'needs'), done = recent.filter((r) => r.status === 'done')
  useEffect(() => { ref.current?.focus(); if (!get().providers.length) void api.agents.providers().then((providers) => useS.setState({ providers }), () => {}) }, [])
  useEffect(() => { void api.usage.get().then(setU, () => {}) }, [live.length])
  const go = async () => {
    const text = t.trim(); if (!text || sending.current) return
    sending.current = true; const path = await make(dir, 'chat', text.split('\n')[0].replace(/[\\/:*?"<>|.]/g, ' ').slice(0, 42).trim() || undefined); if (!path) { sending.current = false; return }
    if (p !== def) await attempt(api.chat.set(path, { provider: p }))
    setT(''); sending.current = false; openTab(path)
    // Gitmeyen ilk ileti yeni sohbetin yazı kutusuna döner; sohbete yazıldıysa ikinci kez konmaz.
    void api.chat.send(path, text).catch(async (e) => { fail(e); const c = get().chats[path] ?? await api.chat.open(path).catch(() => undefined); if (c?.doc.messages.some((m) => m.role === 'user')) return; if (boxes.has(path)) fillChat(path, text); else draft(path, [drafts.get(path), text].filter(Boolean).join('\n\n')) })
  }
  const last = u?.days.slice(-14) ?? [], from = last.findIndex((d) => d.turns > 0), days = from < 0 ? last : last.slice(Math.min(from, Math.max(0, last.length - 7))), week = days.slice(-7), sum = (k: 'turns' | 'tokens' | 'ms') => week.reduce((a, d) => a + d[k], 0)
  const bars = (k: 'turns' | 'tokens' | 'ms', f: (n: number) => string): Bar[] => week.map((d) => ({ day: d.day, v: d[k], tip: `${new Date(d.day + 'T12:00').toLocaleDateString(LOC, { day: 'numeric', month: 'long' })}: ${f(d[k])}` }))
  const files = flat(tree).filter((e) => !e.dir && !e.path.endsWith('.chat') && !isPicture(e.path)).sort((a, b) => b.mtime - a.mtime).slice(0, 5), dirs = flat(tree).filter((e) => e.dir)
  const rank = (s: string) => (s === 'needs' ? 0 : s === 'working' ? 1 : 2), box = recent.toSorted((a, b) => rank(a.status) - rank(b.status) || b.ts - a.ts).slice(0, 8), hues = huesOf(box.map((r) => r.path)), open = (x?: string) => { if (x) openTab(x) }
  const NEW: [string, typeof PIX.web, () => void][] = [
    ['Sohbet', PIX.chat, () => void make(dir, 'chat').then(open)], ['Tuval', PIX.canvas, () => void make(dir, 'canvas').then(open)], ['Not', PIX.md, () => void make(dir, 'md').then(open)], ['Görev panosu', PIX.pano, () => void make(dir, 'pano').then(open)], ['Yarış', PIX.yaris, () => void make(dir, 'yaris').then(open)], ['Çizim', PIX.sketch, () => void make(dir, 'sketch').then(open)], ['Web sayfası', PIX.web, () => askUrl((x) => openTab(x))],
    ['Proje', PIX.dir, () => prompt('Projenin adı', '', 'Oluştur', (v) => void attempt(api.vault.mkdir('', v)).then(async (d) => { if (d) { await attempt(api.vault.link(d)); void refresh() } }))]]
  // Birkaç günlük veriyle büyük grafik boş durur; o zaman aynı sayılar tek satırda gösterilir.
  const rich = days.filter((d) => d.turns > 0).length >= 4
  const facts: [string, string][] = [[big(sum('turns')), 'cevap'], [span(sum('ms')), 'çalışma süresi'], [big(sum('tokens')), 'token'], [String(need.length + live.length), 'açık iş']]
  return <div className="home"><div className={`cockpit ${rich ? '' : 'lite'}`}>
    <div className="center">
      <header><div><h1>{hello()}</h1><small>{need.length ? `${need.length} sohbet senden cevap bekliyor` : live.length ? `${live.length} sohbet çalışıyor` : new Date().toLocaleDateString(LOC, { weekday: 'long', day: 'numeric', month: 'long' })}</small></div><span className="grow" /><button className="dayb" onClick={() => openTab('gun:')}><PIX.gun size={14} />Gün özeti</button></header>
      {!wall && <div className="band"><PixScene id={byHour()} /></div>}
      <div className="desk">
        <div className="composer lone"><textarea ref={ref} rows={2} value={t} placeholder="Ne yapılsın?" onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void go() } }} />
          <div className="row"><Bot id={p} size={24} /><select aria-label="Yapay zekâ" value={p} onChange={(e) => setP(e.target.value as Provider)}>{(provs.some((x) => x.found) ? provs.filter((x) => x.found).map((x) => x.id) : [def]).map((x) => <option key={x} value={x}>{nameOf(x)}</option>)}</select>
            <select aria-label="Klasör" value={dir} onChange={(e) => setDir(e.target.value)}><option value="">Ana klasör</option>{dirs.map((d) => <option key={d.path} value={d.path}>{d.path}</option>)}</select><span className="grow" /><button className="send" title="Başlat" disabled={!t.trim()} onClick={() => void go()}><ArrowUp size={15} /></button></div></div>
      </div>
      {!t && <div className="ideas">{IDEAS.map(([l, x]) => <button key={l} onClick={() => { setT(x); ref.current?.focus() }}>{l}</button>)}</div>}
      {!rich && u && sum('turns') > 0 && <div className="facts"><small>Bu hafta</small>{facts.map(([n, l]) => <span key={l}><b>{n}</b>{l}</span>)}</div>}
      {!rich && <div className="quick">{NEW.map(([l, I, run]) => <button key={l} onClick={run}><I size={14} />{l}</button>)}</div>}
      {box.length < 4 && <section className="starters"><h3>Hazır masalar</h3><Gallery pick={(l) => void attempt(start(l, dir))} /></section>}
      {box.length > 0 && <section className="inbox"><h3>Sohbetler <small>{done.length ? `${done.length} biten` : `${recent.length} sohbet`}</small><span className="grow" /><button title="Yeni" aria-label="Yeni" onClick={(e) => menu(e, NEW.map(([label, , run]) => ({ label, run })))}><Plus size={14} /></button></h3><div>{box.map((r) => <button key={r.path} className={r.status} style={{ '--tint': hues[r.path] } as React.CSSProperties} data-cut onContextMenu={(e) => menu(e, fileItems(r.path))} onClick={() => reveal(r.path)}><b><i className={`dot ${r.status}`} /><em>{baseOf(r.path)}</em></b><span>{r.status === 'needs' ? 'Senden cevap bekliyor' : plain(r.last) || (r.status === 'working' ? 'Çalışıyor' : 'Henüz cevap yok')}</span><small><em>{dirOf(r.path) || 'Ana klasör'}</em>{ago(r.ts)}</small></button>)}</div></section>}
    </div>
    {rich && <aside><section><h3>Bu hafta</h3><strong>{big(sum('turns'))}</strong><p>cevap</p><Week bars={bars('turns', (n) => `${n} cevap`)} /><dl><div><dt>Çalışma</dt><dd>{span(sum('ms'))}</dd></div><div><dt>Token</dt><dd>{big(sum('tokens'))}</dd></div><div><dt>Üst üste</dt><dd>{`${u?.streak ?? 0} gün`}</dd></div></dl></section>
      {files.length > 0 && <section><h3>Son dosyalar</h3>{files.map((e) => { const I = iconOf(e.path); return <button key={e.path} data-cut onContextMenu={(x) => menu(x, fileItems(e.path))} onClick={() => openTab(e.path)}><I size={14} /><em>{baseOf(e.path)}</em><small>{ago(e.mtime)}</small></button> })}</section>}</aside>}
  </div></div>
}
