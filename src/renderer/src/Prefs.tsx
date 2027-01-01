import { keyText } from './os'
import { dec, EN, pct } from '@shared/lang'
import { Bot as Logo } from './Bot'
import { VoiceRows } from './Voice'
import { HelperPage } from './Talk'
import { Fragment, createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Bell, Bot, ChartColumn, Check, FolderOpen, FolderPlus, Gauge, Keyboard, MessageSquare, Palette, Plug, Plus, Puzzle, Smartphone, Sparkles, Wand2, X } from './icons'
import { AUTO, INKS, byHour, sceneOf } from '@shared/wallnames'
import { PIXWALLS, PixScene } from './Wall'
import type { NewVersion, Permission, Provider, Settings, WorkState } from '@shared/types'
import { baseOf, fold } from '@shared/canvas'
import { api, attempt, beep, loadModels, patchSettings, prompt, sure, toast, useS } from './store'
import { ACTS, comboOf, keyOf, nice } from './keys'
import { nameOf } from './names'
import { Accounts, Customs, Remote, Servers } from './Extras'
import { Mods } from './Mods'
import { Bring } from './Bring'
import { Skills } from './Skills'
import { Usage } from './Usage'

const PERMS: [Permission, string][] = [['ask', 'Önce sor'], ['edits', 'Düzenleyebilir'], ['auto', 'Oto'], ['full', 'Sınırsız'], ['read', 'Salt okunur']]
export const Seg = <T extends string>({ v, of, on }: { v: T; of: [T, ReactNode][]; on: (v: T) => void }) => <div className="seg wrap" role="group" aria-label={useContext(Name) || undefined}>{of.map(([k, l]) => <button key={k} aria-pressed={k === v} className={k === v ? 'on' : ''} onClick={() => on(k)}>{l}</button>)}</div>
const Name = createContext('')
const Row = ({ t, d, children }: { t: ReactNode; d?: string; children?: ReactNode }) => <Name.Provider value={typeof t === 'string' ? t : ''}><div className="set"><div><b>{t}</b>{d && <small>{d}</small>}</div>{children}</div></Name.Provider>
const Tick = ({ v, on }: { v: boolean; on: (v: boolean) => void }) => <input type="checkbox" role="switch" aria-label={useContext(Name)} className="switch" checked={v} onChange={(e) => on(e.target.checked)} />
const put = (p: Partial<Settings>) => void patchSettings(p)

const Ai = () => { const provs = useS((x) => x.providers); return <><p className="dim">Bu bilgisayarda kurulu programlarda giriş yaptığın hesapları kullanır. TLK Studio ücretsizdir; hesap, üyelik ya da sınır yoktur.</p>
  {provs.map((p) => <Row key={p.id} t={<><i className={`dot ${p.found ? 'ok' : ''}`} /><Logo id={p.id} size={26} />{p.name}</>} d={p.found ? p.path : `Kurulu değil · ${p.hint}`}>{!p.found && p.hint && !p.id.startsWith('ozel-') && <button className="pri" onClick={() => useS.setState({ kur: p.id })}>Kur</button>}{!p.found && p.hint && <button onClick={() => void api.copy(p.hint).then(() => toast('Kurulum komutu kopyalandı'))}>Komutu kopyala</button>}</Row>)}<Customs /><Accounts /></> }
const Chats = () => {
  const s = useS((x) => x.settings), provs = useS((x) => x.providers), models = useS((x) => x.models), [ins, setIns] = useState(s.instructions)
  useEffect(() => loadModels(s.provider), [s.provider]); const have = provs.filter((p) => p.found)
  return <><p className="dim">Yeni açılan sohbetler bu ayarlarla başlar. Açık sohbetler değişmez.</p>
    <Row t="Yapay zekâ">{!have.length ? <small className="dim">Kurulu yapay zekâ yok</small> : <Seg<Provider> v={s.provider} of={have.map((p) => [p.id, <><Logo id={p.id} size={15} />{p.name}</>])} on={(provider) => put({ provider })} />}</Row>
    <Row t={`${nameOf(s.provider)} modeli`}><select aria-label={`${nameOf(s.provider)} modeli`} value={s.models[s.provider] ?? ''} onChange={(e) => put({ models: { ...s.models, [s.provider]: e.target.value || undefined } })}><option value="">Varsayılan</option>{models[s.provider]?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Row>
    <Row t="Yetki"><Seg v={s.permission} of={PERMS.filter(([k]) => k !== 'auto' || s.provider === 'claude' || s.permission === 'auto')} on={(permission) => put({ permission })} /></Row>
    <Row t="Sohbete kendiliğinden ad ver" d="“Yeni sohbet” adı, ilk iletinin başlığıyla değişir."><Tick v={s.autoName !== false} on={(autoName) => put({ autoName })} /></Row>
    <div className="set col"><b>Her sohbetin uyacağı talimatlar</b><textarea rows={5} value={ins} placeholder="Örnek: Türkçe cevap ver. Dosya silmeden önce sor." onChange={(e) => setIns(e.target.value)} onBlur={() => { if (ins !== s.instructions) { put({ instructions: ins }); toast('Talimatlar kaydedildi') } }} /></div></>
}
/** Paylaşılabilen görünüm ayarları; kasa yolu ya da kendi resmin girmez. */
const LOOK: Partial<Settings> = { theme: 'dark', accent: '#B6FF00', scale: 1, text: 15, density: 'normal', grid: 'dots', wallpaper: AUTO, tone: undefined, cell: undefined, power: undefined, dim: 0.35, dots: true, still: false, calm: false, skin: undefined }
const READY: [string, Partial<Settings>][] = [['Varsayılan', { theme: 'dark', accent: '#B6FF00', tone: undefined }], ['Talkdedsec', { theme: 'dark', accent: '#B6FF00', tone: 'yesil' }], ['Gece', { theme: 'dark', accent: '#6fb1e8', tone: 'mavi' }], ['Mürekkep', { theme: 'dark', accent: '#c9ccd2', tone: 'gri' }], ['Akşam', { theme: 'dark', accent: '#d9a653', tone: 'turuncu' }], ['Leylak', { theme: 'dark', accent: '#8f8ce6', tone: 'mor' }], ['Kâğıt', { theme: 'light', accent: '#3c8a3a', tone: 'yesil' }], ['Gündüz', { theme: 'light', accent: '#2c70c8', tone: 'mavi' }]]
const pack = (s: Settings) => 'tlk-tema:' + JSON.stringify(Object.fromEntries(Object.keys(LOOK).filter((k) => k !== 'skin' && s[k as 'tone'] !== undefined && (k !== 'wallpaper' || /^(nokta|hazir)-|^$/.test(s.wallpaper ?? 'x') || s.wallpaper === AUTO)).map((k) => [k, s[k as 'tone']])))
export const unpack = (t: string): Partial<Settings> | null => {
  try {
    const o = JSON.parse(t.trim().replace(/^tlk-tema:/, '')), one = (k: string, l: unknown[]) => (l.includes(o[k]) ? { [k]: o[k] } : {}), num = (k: string, a: number, b: number) => (typeof o[k] === 'number' && o[k] >= a && o[k] <= b ? { [k]: o[k] } : {})
    if (!t.trim().startsWith('tlk-tema:') || !o || typeof o !== 'object') return null
    return { ...one('theme', ['dark', 'light', 'system']), ...(/^#[0-9a-f]{6}$/i.test(o.accent) ? { accent: o.accent } : {}), ...num('scale', 0.8, 1.4), ...num('text', 12, 22), ...one('density', ['tight', 'normal']), ...one('grid', ['dots', 'lines', 'none']), ...one('wallpaper', ['', AUTO, ...PIXWALLS.map((x) => x[0])]), ...one('tone', Object.keys(INKS)), ...num('cell', 1, 8), ...num('power', 0, 1), ...num('dim', 0, 0.9), ...one('dots', [true, false]), ...one('still', [true, false]), ...one('calm', [true, false]) }
  } catch { return null }
}
const Themes = () => { const s = useS((x) => x.settings); return <>
  <Row t="Hazır görünümler" d={READY.some(([, p]) => Object.entries(p).every(([k, v]) => s[k as 'tone'] === v)) ? undefined : 'Şu an kendi seçimin kullanılıyor.'}><div className="looks-row">{READY.map(([n, p]) => { const on = Object.entries(p).every(([k, v]) => s[k as 'tone'] === v), c = INKS[p.tone ?? 'mavi']; return <button key={n} aria-pressed={on} className={on ? 'on' : ''} onClick={() => put({ ...p, skin: undefined })}><i style={{ background: p.theme === 'light' ? '#f4f3ef' : '#141518' }}><u style={{ background: c[p.theme === 'light' ? 1 : 2] }} /><u style={{ background: p.accent }} />{on && <Check size={14} />}</i>{n}</button> })}</div></Row>
  <Row t="Görünümü paylaş" d="Renk, yazı ve arka plan seçimini kısa bir metin olarak kopyalar. Kendi resmin paylaşılmaz."><div className="row"><button onClick={() => void api.copy(pack(s)).then(() => toast('Görünüm kopyalandı'))}>Kopyala</button><button onClick={() => prompt('Görünüm metnini yapıştır', '', 'Uygula', (v) => { const p = unpack(v); if (!p || !Object.keys(p).length) return toast('Bu bir görünüm metni değil'); put({ ...p, skin: undefined }) })}>Yapıştır…</button><button onClick={() => sure('Görünüm ilk hâline dönsün mü?', 'Sıfırla', () => put(LOOK))}>Sıfırla</button></div></Row></> }
const Look = () => { const s = useS((x) => x.settings), w = sceneOf(s.wallpaper), auto = s.wallpaper === undefined || s.wallpaper === AUTO, own = !!w && !/^(hazir|nokta)-/.test(w), video = /\.(mp4|webm)$/i.test(w ?? ''), dots = !!w && !video && (!own || s.dots !== false) && !w.startsWith('hazir-'); return <>
  <Row t="Dil" d="Yapay zekâya verilen program bilgisi de bu dilde olur."><Seg v={EN ? 'en' : 'tr'} of={[['tr', 'Türkçe'], ['en', 'English']]} on={(lang) => { if ((lang === 'en') !== EN) sure('Program yeniden başlasın mı?', 'Yeniden başlat', () => void attempt(api.settings.set({ lang })).then((r) => r && attempt(api.restart())), 'Dil değişince program kapanıp yeniden açılır. Sohbetlerin ve dosyaların olduğu gibi kalır.') }} /></Row>
  <Row t="Tema"><Seg v={s.theme} of={[['dark', 'Koyu'], ['light', 'Açık'], ['system', 'Sistem']]} on={(theme) => put({ theme })} /></Row>
  <Themes />
  <Row t="Vurgu rengi"><div className="swatches flat">{['#B6FF00', '#6fb1e8', '#8f8ce6', '#d987a8', '#dd7f64', '#d9a653'].map((c) => <button key={c} className={c === s.accent ? 'on' : ''} style={{ background: c }} title={c} onClick={() => put({ accent: c })} />)}<input type="color" aria-label="Başka renk" value={s.accent} onChange={(e) => put({ accent: e.target.value })} /></div></Row>
  <Row t="Arayüz boyutu"><Seg v={String(s.scale)} of={[['0.9', '%90'], ['1', '%100'], ['1.1', '%110'], ['1.25', '%125']]} on={(v) => put({ scale: +v })} /></Row>
  <Row t="Sohbet yazısı"><Seg v={String(s.text ?? 15)} of={[['13', 'Küçük'], ['15', 'Normal'], ['17', 'Büyük'], ['19', 'Çok büyük']]} on={(v) => put({ text: +v })} /></Row>
  <Row t="Yoğunluk"><Seg v={s.density ?? 'normal'} of={[['normal', 'Rahat'], ['tight', 'Sıkı']]} on={(density) => put({ density })} /></Row>
  <Row t="Hareketi azalt" d="Yanıp sönme ve geçişler kapanır."><Tick v={!!s.calm} on={(calm) => put({ calm })} /></Row>
  <Row t="Izgara"><Seg v={s.grid} of={[['dots', 'Nokta'], ['lines', 'Çizgi'], ['none', 'Yok']]} on={(grid) => put({ grid })} /></Row>
  <div className="set col"><b>Arka plan</b><small>Menü ve sekmeler dâhil bütün programı kaplar.</small><div className="walls"><button className={auto ? 'on' : ''} onClick={() => put({ wallpaper: AUTO })}><PixScene id={byHour()} still cell={2} /><span>Gün içinde değişsin</span></button><button className={w === '' ? 'on' : ''} onClick={() => put({ wallpaper: '' })}><i className="none" /><span>Düz</span></button>{PIXWALLS.map(([f, l]) => <button key={f} className={!auto && w === f ? 'on' : ''} onClick={() => put({ wallpaper: f })}><PixScene id={f} still cell={2} /><span>{l}</span></button>)}<button className={own ? 'on' : ''} onClick={() => void attempt(api.vault.pickWallpaper()).then((x) => x && put({ wallpaper: x }))}><i className="own"><Plus size={18} /></i><span>Kendi resmin ya da videon…</span></button></div></div>
  {own && !video && <Row t="Resmimi nokta baskıya çevir"><Tick v={s.dots !== false} on={(dots) => put({ dots })} /></Row>}
  {w && dots && <><Row t="Mürekkep"><div className="swatches">{Object.entries(INKS).map(([k, [l, c, d]]) => <button key={k} title={l} aria-label={l} className={(s.tone ?? 'mavi') === k ? 'on' : ''} style={{ background: `linear-gradient(135deg,${c} 50%,${d} 50%)` }} onClick={() => put({ tone: k })} />)}</div></Row>
    <Row t="Nokta boyu"><Seg v={String(s.cell ?? 3)} of={[['2', 'İnce'], ['3', 'Orta'], ['5', 'İri']]} on={(v) => put({ cell: +v })} /></Row>
    <Row t="Belirginlik"><Seg v={String(s.power ?? 0.25)} of={[['0.25', 'Hafif'], ['0.4', 'Orta'], ['0.7', 'Güçlü']]} on={(v) => put({ power: +v })} /></Row>
    <Row t="Resim hareketli olsun"><Tick v={!s.still} on={(v) => put({ still: !v })} /></Row></>}
  {own && !dots && <Row t="Karartma"><input type="range" aria-label="Karartma" min={0} max={0.9} step={0.05} value={s.dim} onChange={(e) => put({ dim: +e.target.value })} /></Row>}</> }
const Notices = () => { const s = useS((x) => x.settings), ev = s.events ?? {}, sound = s.sound ?? 'off'; return <>
  <Row t="Başka uygulamadayken bildirim göster"><Tick v={s.notify} on={(notify) => put({ notify })} /></Row>
  <Row t="Ses"><div className="row"><Seg v={sound} of={[['off', 'Kapalı'], ['soft', 'Yumuşak'], ['bell', 'Çan'], ['tick', 'Tık'], ['low', 'Kalın']]} on={(k) => { put({ sound: k }); beep(k) }} />{sound !== 'off' && <button onClick={() => beep(sound, 'needs')}>Dinle</button>}</div></Row>
  <h3>Ne zaman haber versin?</h3>{([['needs', 'Bir yapay zekâ izin ya da cevap beklediğinde'], ['done', 'Bir yapay zekâ işini bitirdiğinde'], ['error', 'Bir yapay zekâ hatayla durduğunda'], ['limit', 'Kullanım hakkı dolduğunda'], ['flow', 'Bir akış baştan sona bittiğinde']] as const).map(([k, l]) => <Row key={k} t={l}><Tick v={ev[k] !== false} on={(v) => put({ events: { ...ev, [k]: v } })} /></Row>)}
  <VoiceRows /></> }
const Keys = () => {
  const mine = useS((x) => x.settings.keys) ?? {}, [on, setOn] = useState<string | null>(null)
  return <><p className="dim">Değiştirmek için kısayola tıkla, yeni tuşlara bas. Vazgeçmek için Esc.</p>
    {Object.entries(ACTS).map(([id, a]) => <Row key={id} t={a.label}><div className="row" data-keys>{mine[id] && <button onClick={() => { const { [id]: _, ...keys } = mine, used = Object.keys(ACTS).find((x) => x !== id && keyOf(x) === a.key); if (used) return toast(`${nice(a.key)} zaten “${ACTS[used].label}” için kullanılıyor`); put({ keys }) }}>Varsayılan</button>}<button className={`kbd ${on === id ? 'lit' : ''}`} onClick={() => setOn(id)} onBlur={() => setOn(null)} onKeyDown={(e) => {
      if (on !== id) return; e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape') return setOn(null); const c = comboOf(e); if (!c) return
      if (!/ctrl|alt|^f\d+$/.test(c)) return toast(keyText('Ctrl ya da Alt ile bir tuş seç')); if (/^ctrl\+[acvxyz]$/.test(c)) return toast(`${nice(c)} kopyalama ve geri alma için ayrılmış`); if (/^(alt\+[1-9]|(shift\+)?f6|f2|ctrl\+alt\+shift\+m)$/.test(c)) return toast(`${nice(c)} programın kendi işi için ayrılmış`); const used = Object.keys(ACTS).find((x) => x !== id && keyOf(x) === c); if (used) return toast(`${nice(c)} zaten “${ACTS[used].label}” için kullanılıyor`)
      put({ keys: { ...mine, [id]: c } }); setOn(null) }}>{on === id ? 'Tuşlara bas…' : nice(keyOf(id))}</button></div></Row>)}
    <h3>Tuvalde</h3><p className="dim">{keyText('Çift tık: sohbet · Boşluk ile sürükle: gez · Ctrl ile kaydır: yakınlaş · Ctrl+G: çerçeve · Ctrl+D: çoğalt · Ctrl+X / C / V: kes, kopyala, yapıştır · F2: yeniden adlandır · Ctrl+F: bul · Ctrl+Z / Ctrl+Y: geri al, yinele · Delete: kaldır')}</p></>
}
const System = () => {
  const s = useS((x) => x.settings), [l, setL] = useState<{ total: number; free: number; own: number; cpu: number; agents: string[] } | null>(null), gb = (n: number) => dec((n / 1e9).toFixed(1))
  useEffect(() => { let on = true; const f = () => void api.usage.load().then((x) => { if (on) setL(x) }, () => {}); f(); const t = setInterval(f, 2000); return () => { on = false; clearInterval(t) } }, [])
  return <>{l && <div className="stats"><div><b>{pct(Math.round((1 - l.free / l.total) * 100))}</b><small>bellek dolu ({gb(l.total - l.free)} / {gb(l.total)} GB)</small></div><div><b>{gb(l.own)} GB</b><small>TLK Studio kullanıyor</small></div><div><b>{l.agents.length}</b><small>çalışan yapay zekâ</small></div></div>}
    <Row t="Bellek koruması" d="Bellek kullanımı beş saniye bu oranın üstünde kalırsa yeni işler yer açılana kadar bekler. Çalışanlar sürer."><Seg v={String(s.guard ?? 92)} of={[['85', '%85'], ['92', '%92'], ['0', 'Kapalı']]} on={(v) => put({ guard: +v })} /></Row>
    <Row t="İşlemci koruması" d="Aynı kural işlemci için de geçerli."><Seg v={String(s.guardCpu ?? 95)} of={[['90', '%90'], ['95', '%95'], ['0', 'Kapalı']]} on={(v) => put({ guardCpu: +v })} /></Row>
    <Memory />
    <Row t="Pil tasarrufu" d="Bilgisayar pildeyken arka plan hareketi ve geçişler durur."><Tick v={s.saver !== false} on={(saver) => put({ saver })} /></Row>
    <Row t="Ekran kartını kullan" d="Görüntü bozuluyorsa kapat. Program yeniden açılınca geçerli olur."><Tick v={s.gpu !== false} on={(gpu) => put({ gpu })} /></Row>
    <Version />
    <Row t="Yeni sürümü günde bir denetle" d="Yalnız haber verir, kendiliğinden kurmaz."><Tick v={!!s.updates} on={(updates) => put({ updates })} /></Row>
    <Row t="Boştaki yapay zekâyı kapat" d="Konuşma kaybolmaz; yeni iletide kaldığı yerden sürer."><Seg v={String(s.sleep ?? 10)} of={[['5', '5 dk'], ['10', '10 dk'], ['60', '1 saat'], ['0', 'Hiç']]} on={(v) => put({ sleep: +v })} /></Row>
    <Row t="Bilgisayarı uyanık tut"><Seg v={s.awake ?? 'off'} of={[['off', 'Kapalı'], ['work', 'Yapay zekâ çalışırken'], ['on', 'Hep']]} on={(awake) => put({ awake })} /></Row>
    <Row t="Kapatınca tepside çalışmaya devam et" d="Yapay zekâlar ve zamanlı iletiler sürer. Tamamen kapatmak için saatin yanındaki simgeye sağ tıkla."><Tick v={!!s.tray} on={(tray) => put({ tray })} /></Row>
    <Row t="Bilgisayar açılınca başlat"><Tick v={!!s.autostart} on={(autostart) => put({ autostart })} /></Row></>
}
const Memory = () => { const [l, set] = useState<{ path: string; bytes: number }[] | null>(null), run = useRef(false), read = () => { if (run.current) return; run.current = true; void api.usage.memory().then(set, () => set([])).finally(() => { run.current = false }) }; useEffect(() => { read(); const t = setInterval(read, 8000); return () => clearInterval(t) }, [])
  return <div className="set col"><b>Yapay zekâların belleği</b>{!l ? <small>Ölçülüyor…</small> : !l.length ? <small>Şu an açık yapay zekâ yok.</small> : l.map((x) => <div key={x.path} className="row"><span className="grow">{x.path === 'codex:' ? 'Codex (bütün sohbetler için ortak)' : x.path ? baseOf(x.path) : 'Arka plan işi'}</span><small>{Math.round(x.bytes / 1e6)} MB</small>{x.path && x.path !== 'codex:' && <button title="Yapay zekâyı kapat; konuşma kalır, yeni iletide sürer" onClick={() => void attempt(api.usage.rest(x.path)).then(read)}>Durdur</button>}</div>)}</div> }
const Data = () => {
  const s = useS((x) => x.settings), [cmd, setCmd] = useState<string | null>(null), [w, setW] = useState<WorkState | null>(null), mb = (n: number) => Math.ceil(n / 1e6)
  useEffect(() => { void api.workspace.state().then((x) => setW(x ?? null), () => {}); return api.on((e) => { if (e.type === 'workspace') setW(e.state) }) }, [])
  const going = !w ? '' : w.stop ? 'Durduruluyor…' : !w.out ? `Açılıyor: ${pct(Math.floor(w.got / (w.size || 1) * 100))}, ${w.n} dosya` : !w.of ? `Hazırlanıyor… ${w.n} dosya bulundu` : `Kaydediliyor: ${Math.min(w.n, w.of)} / ${w.of} dosya, ${mb(Math.min(w.got, w.size))} / ${mb(w.size)} MB`, quit = <button disabled={w?.stop} onClick={() => void attempt(api.workspace.cancel())}>Vazgeç</button>
  return <><Row t="Dosyaları kendiliğinden kaydet" d="Yan paneldeki düzenleyicide yazmayı bırakınca kaydeder."><Tick v={!!s.autoSave} on={(autoSave) => put({ autoSave })} /></Row>
    <Row t="Dosyaları açan düzenleyici" d="Bilgisayarında kurulu olmalı."><Seg v={s.editor ?? 'vscode'} of={[['vscode', 'VS Code'], ['cursor', 'Cursor'], ['windsurf', 'Windsurf'], ['zed', 'Zed'], ['folder', 'Klasörde göster']]} on={(editor) => put({ editor })} /></Row>
    <Row t="Kasa klasörü" d={s.vault}><button disabled={!!w} onClick={() => void attempt(api.vault.pickVault())}>Başka klasör seç…</button></Row>
    <Row t="Çalışma alanını dışa aktar" d={w?.out ? going : 'Bütün sohbet, not, kart ve tuvaller tek dosyada. Bağlı proje klasörleri ve anahtarlar dışa aktarılmaz.'}>{w?.out ? quit : <button disabled={!!w} onClick={() => void attempt(api.workspace.export()).then((f) => f && toast('Çalışma alanı kaydedildi'))}>Kaydet…</button>}</Row>
    <Row t="Çalışma alanını içe aktar" d={w && !w.out ? going : 'Yeni bir klasöre açılır, var olanlara dokunmaz. Yalnız güvendiğin dosyayı aç.'}>{w && !w.out ? quit : <button disabled={!!w} onClick={() => void attempt(api.workspace.import()).then((d) => d && toast(`${d} klasörüne açıldı`))}>Dosya seç…</button>}</Row>
    <Row t="Dışarıdaki Claude Code TLK Studio’yu yönetebilsin" d="Yalnız bu bilgisayardan ve anahtarla. Yetkisi “Düzenleyebilir” düzeyindedir; silme gibi işlerde burada sana sorulur."><Tick v={!!s.external} on={(v) => void attempt(api.external(v)).then((r) => { if (r !== undefined) { setCmd(r?.command ?? null); useS.setState((q) => ({ settings: { ...q.settings, external: v } })) } })} /></Row>
    {s.external && <div className="row"><button onClick={() => void attempt(api.external(true)).then((r) => { const c = r?.command ?? cmd; if (c) void api.copy(c).then(() => toast('Komut kopyalandı. İçinde anahtar var, paylaşma.')) })}>Bağlama komutunu kopyala</button></div>}
    <Allowed />
    <Row t="Tanıtım turu"><button onClick={() => { useS.setState({ prefs: false }); put({ toured: false }) }}>Yeniden göster</button></Row></>
}
const Version = () => {
  const [r, set] = useState<NewVersion | null>(null), [busy, setBusy] = useState(false), [got, setGot] = useState<number | null>(null), fresh = !!r?.last && r.last !== r.now
  useEffect(() => api.on((e) => { if (e.type === 'update') setGot(e.got) }), [])
  const look = () => { setBusy(true); void attempt(api.update.check()).then((x) => { set(x ?? null); setBusy(false) }) }
  const install = () => sure(`${r!.last} sürümü kurulsun mu?`, 'İndir ve kur', () => { setGot(0); void attempt(api.update.install()).finally(() => setGot(null)) }, 'Dosya indirilip denetlenir, program kapanıp yeni sürümle açılır. Dosyaların ve ayarların yerinde kalır.')
  const mb = (n: number) => `${Math.round(n / 1048576)} MB`
  return <Row t="Sürüm" d={got !== null ? (got >= (r?.size ?? 0) ? 'Kuruluyor, program birazdan yeniden açılacak…' : `İndiriliyor: ${mb(got)} / ${mb(r?.size ?? 0)}`) : !r ? 'Denetlerken bilgisayarın hakkında bilgi gönderilmez.' : r.none ? `${r.now} · Henüz yayımlanmış bir sürüm yok.` : !fresh ? `${r.now} · Güncel` : `${r.now} · Yeni sürüm ${r.last}`}>
    {got !== null ? <button disabled={got >= (r?.size ?? 0)} onClick={() => void api.update.cancel()}>Vazgeç</button> : fresh && r?.size ? <button className="pri" onClick={install}>{`Güncelle (${mb(r.size)})`}</button> : fresh && r?.url ? <button className="pri" onClick={() => void api.openExternal(r.url!)}>İndirme sayfasını aç</button> : <button disabled={busy} onClick={look}>{busy ? 'Bakılıyor…' : 'Güncellemeleri denetle'}</button>}</Row>
}
const Allowed = () => { const [l, set] = useState<{ cwd: string; cmd: string }[]>([]); useEffect(() => { void api.flow.allowed().then(set, () => {}) }, []); return <Row t="Sorulmadan çalışan akış komutları" d={l.length ? l.map((x) => x.cmd).join(' · ') : 'Yok. Her komut önce sana sorulur.'}><button disabled={!l.length} onClick={() => void attempt(api.flow.allowed(true)).then((r) => r && set(r))}>İzinleri geri al</button></Row> }
const PAGES: [string, string, string, () => ReactNode][] = [
  ['ai', 'Yapay zekâlar', 'claude codex gemini copilot opencode ollama openrouter openai deepseek mistral groq api anahtar model hesap giriş özel program', Ai], ['chats', 'Yeni sohbetler', 'model yetki izin talimat varsayılan', Chats], ['helper', 'Yardımcı', 'asistan model sesle konuş mikrofon sesli oku yetki', HelperPage], ['skills', 'Beceriler', 'skill komut hazır talimat', Skills], ['servers', 'Bağlantılar', 'mcp araç notion linear github veritabanı tarayıcı browser chrome brave web', Servers], ['bring', 'İçeri taşı', 'getir aktar import beceri skill mcp api anahtar claude desktop codex cursor vscode windsurf ollama', Bring],
  ['look', 'Görünüm', 'dil language ingilizce türkçe english tema renk koyu açık boyut ızgara arka plan duvar vurgu yoğunluk yazı hareket mürekkep nokta resim video paylaş sıfırla', Look], ['notify', 'Bildirim ve ses', 'bildirim ses çan haber sesle yazma dikte mikrofon konuşma', Notices], ['keys', 'Kısayollar', 'tuş klavye', Keys], ['plugins', 'Modlar', 'mod eklenti görünüm komut', Mods], ['remote', 'Telefon', 'telefon uzaktan karekod', Remote],
  ['usage', 'Kullanım', 'istatistik token hak limit', Usage], ['system', 'Başarım', 'bellek işlemci uyku tepsi açılış başlat uyanık sürüm güncelleme pil tasarruf ekran kartı boştaki', System], ['data', 'Dosyalar', 'kasa dışa içe aktar yedek claude code yönet tur düzenleyici vscode cursor kaydet izin tanıtım', Data]
]
const GROUPS: Record<string, string> = { ai: 'Yapay zekâ', look: 'Program', remote: 'Bu bilgisayar' }
const ICONS: Record<string, typeof X> = { ai: Bot, chats: MessageSquare, helper: Sparkles, skills: Wand2, servers: Plug, bring: FolderPlus, look: Palette, notify: Bell, keys: Keyboard, plugins: Puzzle, remote: Smartphone, usage: ChartColumn, system: Gauge, data: FolderOpen }
const hit = (p: (typeof PAGES)[number], q: string) => { const t = fold(p[1] + ' ' + p[2]); return fold(q).split(/\s+/).every((w) => t.includes(w)) }
export const Prefs = () => {
  const on = useS((s) => s.prefs), page = useS((s) => s.page), [q, setQ] = useState(''), nav = useRef<HTMLElement>(null), form = useRef<Element | null>(null)
  useEffect(() => { void nav.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }) }, [on, page])
  useEffect(() => { if (on) { setQ(''); void api.agents.providers().then((providers) => useS.setState({ providers }), () => {}) } }, [on])
  if (!on) return null
  const close = () => { (document.activeElement as HTMLElement | null)?.blur(); useS.setState({ prefs: false }) }, list = PAGES.filter((p) => hit(p, q)), cur = PAGES.find((p) => p[0] === page) ?? PAGES[0], P = cur[3]
  // Doldurulan form kaydedilmeden kapanacaksa önce sorulur.
  const dirty = () => !!form.current?.isConnected, leave = (go: () => void) => (dirty() ? sure('Yazdıkların silinsin mi?', 'Sil', () => { form.current = null; go() }, 'Açık formda kaydetmediğin bilgiler var.') : go()), turn = (p: string) => { if (p !== cur[0]) leave(() => useS.setState({ page: p })) }
  const step = (e: React.KeyboardEvent<HTMLElement>) => {
    const box = e.target instanceof HTMLInputElement, d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (box && e.key === 'Enter') { e.preventDefault(); return e.currentTarget.parentElement?.querySelector<HTMLElement>('.prefs :is(.set,.form,.row:not(:first-child)) :is(button,input,select,textarea):not(:disabled)')?.focus() }
    if (!d || !list.length) return; e.preventDefault(); const n = (list.findIndex((p) => p[0] === cur[0]) + d + list.length) % list.length; turn(list[n][0]); if (!box) e.currentTarget.querySelectorAll('button')[n]?.focus()
  }
  return <div className="veil" tabIndex={-1} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); leave(close) } }} onInput={(e) => { form.current = (e.target as Element).closest('.form') ?? form.current }} onPointerDown={(e) => { if (e.target === e.currentTarget) leave(close) }}><div className="prefbox" role="dialog" aria-modal="true" aria-label="Ayarlar"><nav ref={nav} onKeyDown={step}><input autoFocus placeholder="Ayar ara" value={q} onChange={(e) => { setQ(e.target.value); const h = PAGES.find((p) => hit(p, e.target.value)); if (e.target.value.trim() && h && !dirty()) useS.setState({ page: h[0] }) }} />{list.map((p) => <Fragment key={p[0]}>{!q && GROUPS[p[0]] && <h6>{GROUPS[p[0]]}</h6>}<button className={p[0] === cur[0] ? 'on' : ''} aria-current={p[0] === cur[0] ? 'page' : undefined} onClick={() => turn(p[0])}>{(() => { const I = ICONS[p[0]]; return <I size={15} /> })()}{p[1]}</button></Fragment>)}{!list.length && <small className="pad">Bulunamadı</small>}</nav>
    <div className="prefs" key={cur[0]}><div className="row"><h2>{cur[1]}</h2><span className="grow" /><button title="Kapat" onClick={() => leave(close)}><X size={15} /></button></div><P /></div></div></div>
}
