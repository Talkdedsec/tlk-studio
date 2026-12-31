import { LOC } from '@shared/dil'
import { Bot } from './Bot'
import { useEffect, useRef, useState } from 'react'
import type { Custom, Later, Limit, Plugin, Provider, RemoteState, Server } from '@shared/types'
import { api, attempt, flat, get, prompt, sure, toast, patchSettings, useS } from './store'
import { Term, killTerm } from './Cards'
import { nameOf } from './names'

const adopt = (settings?: ReturnType<typeof useS.getState>['settings']) => { if (settings) useS.setState((s) => ({ settings: { ...s.settings, accounts: settings.accounts, account: settings.account, dirAccounts: settings.dirAccounts, servers: settings.servers, plugins: settings.plugins, skin: settings.skin, customs: settings.customs, provider: settings.provider } })) }

const NOTES: Partial<Record<Provider, string>> = { copilot: 'Çıkış kendi ekranında /logout ile yapılır.', opencode: 'Çıkış kendi ekranından yapılır.' }
/** Her yapay zekânın giriş durumu, bağlanma, çıkış ve hesap değiştirme. */
export const Accounts = () => {
  const s = useS((x) => x.settings), provs = useS((x) => x.providers), [login, setLogin] = useState<string | null>(null), [st, setSt] = useState<Record<string, { in: boolean; plan?: string } | null | undefined>>({})
  const read = (p: Provider, a?: string) => void api.accounts.status(p, a).then((r) => setSt((o) => ({ ...o, [`${p}:${a ?? ''}`]: r })), () => setSt((o) => ({ ...o, [`${p}:${a ?? ''}`]: null })))
  const all = () => { for (const p of ['claude', 'codex'] as Provider[]) if (provs.find((x) => x.id === p)?.found) { read(p); for (const a of get().settings.accounts ?? []) if (a.provider === p) read(p, a.id) } }
  useEffect(all, [provs, s.accounts?.length])
  const end = () => { if (login) killTerm('giris:' + login); setLogin(null); setSt({}); all() }
  const say = (p: Provider, a?: string) => { const x = st[`${p}:${a ?? ''}`]; return p !== 'claude' && p !== 'codex' ? 'Giriş durumunu bildirmiyor' : x === undefined ? 'Bakılıyor…' : !x ? 'Durum okunamadı' : x.in ? `Giriş yapıldı${x.plan ? ` · ${x.plan}` : ''}` : 'Giriş yapılmadı' }
  const out = (p: Provider, a?: string) => sure(`${nameOf(p)} hesabından çıkılsın mı?`, 'Çıkış yap', () => void attempt(api.accounts.logout(p, a).then(() => { toast('Çıkış yapıldı'); read(p, a) })), 'Bu bilgisayarda aynı programı kullanan her yerde çıkış yapılmış olur. Yeniden bağlanmak için giriş yapman gerekir.')
  return <><h3>Hesaplar</h3><p className="dim">Giriş, programın kendi ekranında olur; TLK Studio şifreni görmez. Aynı yapay zekâda birden çok hesap ekleyebilirsin.</p>
    <div className="set"><div><b>Hak dolunca öteki hesaba geç</b><small>Aynı yapay zekânın hakkı olan başka hesabı varsa sohbet kendiliğinden onunla sürer.</small></div><button role="switch" aria-checked={!!s.autoSwitch} aria-label="Hak dolunca öteki hesaba geç" className={`switch ${s.autoSwitch ? 'on' : ''}`} onClick={() => void patchSettings({ autoSwitch: !s.autoSwitch })} /></div>
    {provs.filter((x) => x.found && !x.id.startsWith('ozel-')).map(({ id: p }) => { const a = s.account?.[p], x = st[`${p}:${a ?? ''}`], many = p === 'claude' || p === 'codex', mine = s.accounts?.filter((q) => q.provider === p) ?? []; return <div key={p} className="set"><div><b><Bot id={p} size={22} />{nameOf(p)}</b><small><i className={`dot ${x?.in ? 'ok' : ''}`} /> {say(p, a)}{NOTES[p] ? ` · ${NOTES[p]}` : ''}</small></div><div className="row wrapr">
      {mine.length > 0 && <div className="seg wrap"><button className={a ? '' : 'on'} onClick={() => void attempt(api.accounts.use(p)).then(adopt)}>Ana hesap</button>{mine.map((q) => <button key={q.id} className={a === q.id ? 'on' : ''} onClick={() => void attempt(api.accounts.use(p, q.id)).then(adopt)}>{q.name}</button>)}</div>}
      {!x?.in && <button className="pri" onClick={() => setLogin(a ?? `ana-${p}`)}>Bağlan</button>}
      {(many ? x?.in : p === 'gemini') && <button onClick={() => out(p, a)}>Çıkış yap</button>}
      {a && <button className="danger" title="TLK Studio'dan çıkarır, giriş dosyalarını silmez" onClick={() => sure('Bu hesap TLK Studio’dan kaldırılsın mı?', 'Kaldır', () => void attempt(api.accounts.remove(a)).then(adopt), 'Giriş dosyaları bilgisayarında kalır.')}>Kaldır</button>}
      {many && <button onClick={() => prompt('Hesabın adı', '', 'Ekle', (n) => void attempt(api.accounts.add(p, n)).then((q) => { if (q) { void attempt(api.accounts.use(p, q)).then(adopt); setLogin(q) } }))}>Hesap ekle…</button>}</div></div> })}
    {login && <div className="loginbox"><Term key={login} id={'giris:' + login} of="" /><div className="row"><span className="dim grow">Girişi bu pencerede tamamla, sonra kapat.</span><button className="pri" onClick={end}>Tamam, kapat</button></div></div>}</>
}

/** Adresleri denenmiş hazır bağlantılar. giris: tarayıcıda giriş ister, bunu mcp-remote aracı yürütür. */
const READY: [string, string, string, boolean?][] = [['notion', 'Notion', 'https://mcp.notion.com/mcp', true], ['linear', 'Linear', 'https://mcp.linear.app/mcp', true], ['sentry', 'Sentry', 'https://mcp.sentry.dev/mcp', true], ['atlassian', 'Jira ve Confluence', 'https://mcp.atlassian.com/v1/mcp', true], ['supabase', 'Supabase', 'https://mcp.supabase.com/mcp', true], ['vercel', 'Vercel', 'https://mcp.vercel.com', true], ['netlify', 'Netlify', 'https://netlify-mcp.netlify.app/mcp', true], ['cloudflare', 'Cloudflare', 'https://mcp.cloudflare.com/mcp', true], ['stripe', 'Stripe', 'https://mcp.stripe.com', true], ['posthog', 'PostHog', 'https://mcp.posthog.com/mcp', true], ['airtable', 'Airtable', 'https://mcp.airtable.com/mcp', true], ['todoist', 'Todoist', 'https://ai.todoist.net/mcp', true], ['canva', 'Canva', 'https://mcp.canva.com/mcp', true], ['context7', 'Context7', 'https://mcp.context7.com/mcp'], ['huggingface', 'Hugging Face', 'https://huggingface.co/mcp']]
/** Sohbetlerin kullanabildiği tarayıcılar. */
const Uses = () => {
  const on = useS((x) => x.settings.studio) !== false
  return <><h3>Program</h3><div className="set"><div><b>Sohbetler TLK Studio'yu kullanabilsin</b><small>Tuvale kart koyar, not yazar, başka sohbet açar. Var olanı taşımak, silmek ve başka sohbetlere karışmak için önce sorar.</small></div><button role="switch" aria-label="Sohbetler programı kullanabilsin" aria-checked={on} className={`switch ${on ? 'on' : ''}`} onClick={() => void patchSettings({ studio: !on })} /></div></>
}
const Browsers = () => {
  const s = useS((x) => x.settings), [st, setSt] = useState(''), put = (p: object) => void patchSettings(p)
  const tryIt = () => { setSt('Tarayıcında çıkan izin sorusunu onayla…'); void api.web.mine().then((r) => setSt(`${r.name} bağlandı`), (e: Error) => setSt(e.message.replace(/^.*Error: /, ''))) }
  return <><h3>Tarayıcı</h3>
    <div className="set"><div><b>İçteki tarayıcı</b><small>Sohbetler sayfa açıp okuyabilir, tıklayıp yazabilir. Yan panelde izlersin.</small></div><button role="switch" aria-label="İçteki tarayıcı" aria-checked={s.webIn !== false} className={`switch ${s.webIn !== false ? "on" : ""}`} onClick={() => put({ webIn: s.webIn === false })} /></div>
    <div className="set"><div><b>Kendi tarayıcım</b><small>Açık hesapların gereken işler için. Ajan kendi açtığı pencerede çalışır, her site için önce sana sorar.</small></div><button role="switch" aria-label="Kendi tarayıcım" aria-checked={!!s.webMine} className={`switch ${s.webMine ? "on" : ""}`} onClick={() => { setSt(''); put({ webMine: !s.webMine }) }} /></div>
    {s.webMine && <div className="form"><small>1. Tarayıcında (Chrome, Brave, Edge) şu adresi aç: <button className="link" onClick={() => void api.copy('chrome://inspect/#remote-debugging').then(() => toast('Adres kopyalandı'))}>chrome://inspect/#remote-debugging</button><br />2. “Allow remote debugging” kutusunu işaretle.<br />3. Aşağıdan dene, tarayıcıda çıkan soruyu onayla.</small><small>Bu izin açıkken bilgisayarındaki başka programlar da tarayıcına bağlanmak isteyebilir. Tanımadığın bir soruyu onaylama, işin bitince kutuyu kapat.</small><div className="row"><small className="grow" role="status">{st}</small><button className="pri" onClick={tryIt}>Bağlantıyı dene</button></div></div>}</>
}
export const Servers = () => {
  const dirs = flat(useS((x) => x.tree)).filter((e) => e.dir), [found, setFound] = useState<{ name: string; from: string }[]>([]), [more, setMore] = useState(false)
  useEffect(() => { void api.servers.found().then(setFound, () => {}) }, [])
  const ready = ([id, , url, login]: (typeof READY)[number]) => { const win = navigator.userAgent.includes('Windows'), run = ['npx', '-y', 'mcp-remote@0.21.1', url]; void attempt(api.servers.save({ name: id, ...(login ? { command: win ? 'cmd' : 'npx', args: win ? ['/c', ...run] : run.slice(1) } : { url, args: [] }), on: true, scope: 'all' }, {})).then((s) => { if (s) { adopt(s); toast(login ? 'Bağlandı. İlk kullanımda tarayıcıda giriş isteyecek.' : 'Bağlandı') } }) }
  const scope = (s: Server, v: string) => void attempt(api.servers.save({ ...s, scope: v === 'all' || v === 'yardimci' ? v : [v] }, KEEP)).then(adopt)
  const list = useS((x) => x.settings.servers) ?? [], [f, setF] = useState<{ id?: string; name: string; line: string; keys: string } | null>(null)
  const save = () => {
    const url = /^https?:\/\//.test(f!.line.trim()) ? f!.line.trim() : undefined, parts = (f!.line.match(/"[^"]*"|\S+/g) ?? []).map((x) => x.replace(/^"|"$/g, ''))
    const values = Object.fromEntries(f!.keys.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.indexOf('='); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : [l, ''] }))
    void attempt(api.servers.save({ id: f!.id, name: f!.name, url, command: url ? undefined : parts[0], args: url ? [] : parts.slice(1), on: true, scope: 'all' }, values)).then((s) => { if (s) { adopt(s); setF(null) } })
  }
  const flip = (s: Server) => useS.getState().settings.servers && void attempt(api.servers.save({ ...s, on: !s.on }, KEEP)).then(adopt)
  return <><Uses /><Browsers /><h3>Araçlar</h3><p className="dim">MCP destekleyen araçları (veritabanı, tasarım, hata takibi…) bütün sohbetlere bağlar. Yalnız güvendiğin aracı ekle; bilgisayarında program çalıştırır.</p>
    {list.map((s) => <div key={s.id} className="set"><div><b>{s.name}</b><small>{s.url ?? [s.command, ...s.args].join(' ')}{s.keys.length ? ` · ${s.keys.join(', ')}` : ''}</small></div><div className="row"><select title="Hangi sohbetler kullansın?" value={Array.isArray(s.scope) ? s.scope[0] : s.scope ?? 'all'} onChange={(e) => scope(s, e.target.value)}><option value="all">Bütün sohbetler</option><option value="yardimci">Yalnız yardımcı</option>{dirs.map((d) => <option key={d.path} value={d.path}>{d.path} klasörü</option>)}</select><input type="checkbox" checked={s.on} title="Açık" aria-label={`${s.name} açık`} onChange={() => flip(s)} /><button className="danger" onClick={() => sure(`“${s.name}” bağlantısı silinsin mi?`, 'Sil', () => void attempt(api.servers.remove(s.id)).then(adopt), s.keys.length ? 'Kayıtlı anahtarları da silinir, geri gelmez.' : undefined)}>Sil</button></div></div>)}
    {f ? <div className="form"><input autoFocus placeholder="Ad (örnek: veritabani)" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /><input placeholder="Komut ya da https adresi" value={f.line} onChange={(e) => setF({ ...f, line: e.target.value })} /><textarea rows={2} placeholder={'Gerekirse anahtarlar, her satıra bir tane: AD=değer'} value={f.keys} onChange={(e) => setF({ ...f, keys: e.target.value })} /><div className="row"><small className="grow">Anahtarlar şifreli saklanır, bir daha gösterilmez.</small><button onClick={() => setF(null)}>Vazgeç</button><button className="pri" onClick={save}>Bağla</button></div></div> : <button className="start" onClick={() => setF({ name: '', line: '', keys: '' })}>Kendi bağlantını ekle…</button>}
    <h3>Hazır bağlantılar</h3><p className="dim">Giriş isteyenler tarayıcıda açılır. Bunun için bilgisayarında Node.js olmalı; ilk kullanımda mcp-remote adlı küçük bir araç iner.</p><div className="chips">{READY.filter((r) => !list.some((s) => s.name === r[0])).slice(0, more ? 99 : 8).map((r) => <button key={r[0]} title={r[2]} onClick={() => ready(r)}>{r[1]}</button>)}{!more && <button className="dim" onClick={() => setMore(true)}>Hepsi…</button>}</div>
    {found.length > 0 && <><h3>Claude Code’da bulunanlar</h3>{found.map((x) => <div key={x.name + x.from} className="set"><div><b>{x.name}</b><small>{x.from}</small></div><button onClick={() => void attempt(api.servers.adopt(x.name, x.from)).then((s) => { if (s) { adopt(s); setFound(found.filter((q) => q !== x)) } })}>Buraya da ekle</button></div>)}</>}</>
}
/** Aç/kapa sırasında kayıtlı gizli değerlere dokunulmaz. */
const KEEP = { __ayni: '1' }

export const Plugins = () => {
  const s = useS((x) => x.settings), [l, setL] = useState<Plugin[]>([]), [ready, setReady] = useState<Plugin[]>([]), read = () => void attempt(api.plugins.list()).then((x) => x && setL(x))
  useEffect(() => { void api.plugins.ready().then(setReady, () => {}) }, [])
  useEffect(read, [])
  return <>
    {l.map((p) => { const on = s.plugins?.includes(p.id); return <div key={p.id} className="set"><div><b>{p.name}</b><small>{p.description || p.id} · {p.version}</small></div><div className="row">
      {p.skin && <button className={s.skin === p.id ? 'pri' : ''} onClick={() => { const skin = s.skin === p.id ? undefined : p.id; useS.setState((q) => ({ settings: { ...q.settings, skin } })); void api.settings.set({ skin }) }}>{s.skin === p.id ? 'Kullanılıyor' : 'Görünümü kullan'}</button>}
      {p.page && <>{on && <button onClick={() => { useS.setState({ prefs: false }); void import('./store').then((m) => m.openTab('eklenti:' + p.id)) }}>Aç</button>}<input type="checkbox" checked={!!on} title="Açık" onChange={() => void attempt(api.plugins.toggle(p.id, !on)).then(adopt)} /></>}
      <button className="danger" onClick={() => sure(`“${p.name}” eklentisi kaldırılsın mı?`, 'Kaldır', () => void attempt(api.plugins.remove(p.id)).then((x) => { adopt(x); read() }))}>Kaldır</button></div></div> })}
    <div className="row"><button onClick={() => void attempt(api.plugins.install()).then((p) => { if (p) { read(); toast(`${p.name} kuruldu`) } })}>Klasörden kur…</button><button onClick={() => void attempt(api.plugins.sample()).then(() => read())}>Örnekten başla</button></div>
    {ready.some((p) => !l.some((x) => x.id === p.id)) && <><h3>Hazır eklentiler</h3>{ready.filter((p) => !l.some((x) => x.id === p.id)).map((p) => <div key={p.id} className="set"><div><b>{p.name}</b><small>{p.description}</small></div><button onClick={() => void attempt(api.plugins.add(p.id)).then(async (x) => { if (!x) return; if (x.page) adopt(await attempt(api.plugins.toggle(x.id, true))); read(); toast(`${x.name} kuruldu`) })}>Kur</button></div>)}</>}</>
}
const NEED: Record<string, string> = { 'files.list': 'files.list', 'notes.read': 'notes.read', 'notes.write': 'notes.write', 'chats.list': 'chats.read', 'chats.read': 'chats.read', 'chats.send': 'chats.send' }
export const PluginPage = ({ id }: { id: string }) => {
  const ref = useRef<HTMLIFrameElement>(null), on = useS((s) => s.settings.plugins?.includes(id)), theme = useS((s) => s.settings.theme), [p, setP] = useState<Plugin | null>()
  useEffect(() => { void api.plugins.list().then((l) => setP(l.find((x) => x.id === id) ?? null)) }, [id])
  useEffect(() => {
    if (!p) return
    const colors = () => { const c = getComputedStyle(document.documentElement); return Object.fromEntries(['--bg', '--panel', '--card', '--up', '--line', '--ink', '--dim', '--acc', '--on'].map((k) => [k, c.getPropertyValue(k)])) }
    const back = (m: object) => ref.current?.contentWindow?.postMessage(m, '*')
    const run = async (ad: string, a: unknown[]) => {
      const need = NEED[ad]; if (!need || !p.permissions.includes(need)) throw new Error(`İzin yok: ${ad}`)
      const f = String(a[0] ?? ''), md = () => { if (!f.endsWith('.md')) throw new Error('Yalnız notlar'); return f }, ch = () => { if (!f.endsWith('.chat')) throw new Error('Sohbet değil'); return f }
      if (ad === 'files.list') return api.vault.tree()
      if (ad === 'notes.read') return api.vault.read(md())
      if (ad === 'notes.write') return api.vault.write(md(), String(a[1] ?? ''))
      if (ad === 'chats.list') return api.chat.list()
      if (ad === 'chats.read') return (await api.chat.open(ch(), true)).doc.messages
      return api.chat.send(ch(), String(a[1] ?? ''))
    }
    const h = (e: MessageEvent) => { if (e.source !== ref.current?.contentWindow || e.data?.atolye !== 1) return; const { n, ad, a } = e.data; if (ad === 'hazir') return back({ renk: colors() }); void run(String(ad), Array.isArray(a) ? a : []).then((v) => back({ n, v }), (x) => back({ n, hata: String(x.message ?? x) })) }
    addEventListener('message', h); back({ renk: colors() }); return () => removeEventListener('message', h)
  }, [p, theme])
  if (p === undefined) return <div className="empty">Açılıyor…</div>
  return p?.page && on ? <iframe ref={ref} className="html" sandbox="allow-scripts" src={`eklenti://${id}/${p.page}`} title={p.name} /> : <div className="empty">Bu eklenti kapalı ya da kaldırılmış.</div>
}

export const Remote = () => {
  const [s, setS] = useState<RemoteState | null>(null)
  useEffect(() => { void api.remote.get().then(setS); return api.on((e) => { if (e.type === 'remote') setS(e.state) }) }, [])
  if (!s) return null
  return <>
    <div className="set"><div><b>Aynı ağdaki telefona aç</b><small>Sohbetleri gör, ileti yaz, izin sorularını cevapla. İnternetten erişilmez.</small></div><input type="checkbox" role="switch" className="switch" aria-label="Aynı ağdaki telefona aç" checked={s.on} onChange={(e) => void attempt(api.remote.toggle(e.target.checked)).then((x) => x && setS(x))} /></div>
    {s.on && <p className="dim">Ağ içi bağlantı şifreli değildir. Yalnız güvendiğin ağda (ev, kendi telefonunun erişim noktası) aç; eşleşen telefon bilgisayarında iş yaptırabilir.</p>}
    {s.error && <p className="err">{s.error}</p>}
    {s.on && s.qr && <div className="qr"><img src={s.qr} alt="Eşleme karekodu" /><div><b>Telefon kamerasıyla okut</b><small>{s.url}</small><small>Kod 10 dakika ve tek telefon için geçerli.</small><button onClick={() => void api.copy(s.link!).then(() => toast('Eşleme bağlantısı kopyalandı'))}>Bağlantıyı kopyala</button><button onClick={() => void attempt(api.remote.renew()).then((x) => x && setS(x))}>Kodu yenile</button></div></div>}
    {s.devices.map((d) => <div key={d.id} className="set"><div><b>{d.name}</b><small>Son görülme: {new Date(d.seen).toLocaleString(LOC)}</small></div><button className="danger" onClick={() => sure(`“${d.name}” artık bağlanamasın mı?`, 'Eşlemeyi kaldır', () => void attempt(api.remote.unpair(d.id)).then((x) => x && setS(x)), 'Yeniden bağlanmak için karekodu tekrar okutman gerekir.')}>Eşlemeyi kaldır</button></div>)}</>
}

const EVERY: [Later['every'] | '', string][] = [['', 'Bir kez'], ['hour', 'Her saat'], ['five', '5 saatte bir'], ['day', 'Her gün'], ['week', 'Her hafta']]
const local = (t: number) => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 16)
export const LaterBox = ({ path, provider, text, skills = [], list, done, close }: { path: string; provider: Provider; text: string; skills?: string[]; list: Later[]; done: () => void; close: () => void }) => {
  const [at, setAt] = useState(() => local(Date.now() + 36e5)), [every, setEvery] = useState<Later['every'] | ''>(''), tom = new Date(); tom.setDate(tom.getDate() + 1); tom.setHours(9, 0, 0, 0)
  const [lim, setLim] = useState<Limit | null>(null); useEffect(() => { if (provider === 'codex' || provider === 'claude') void api.usage.limits().then((l) => setLim(l.filter((x) => x.name.startsWith('Claude') === (provider === 'claude') && x.resets && x.resets > Date.now()).sort((a, b) => b.used - a.used)[0] ?? null), () => {}) }, [provider])
  const go = (t: number) => void attempt(api.chat.later(path, { text, at: t, every: every || undefined, ...(skills.length ? { skills } : {}) }).then(() => { done(); toast(`${new Date(t).toLocaleString(LOC, { weekday: 'short', hour: '2-digit', minute: '2-digit' })} için ayarlandı`) }))
  return <div className="pop later"><h6>Sonra gönder</h6>
    {text || skills.length ? <><div className="seg wrap">{EVERY.map(([k, l]) => <button key={l} className={every === k ? 'on' : ''} onClick={() => setEvery(k)}>{l}</button>)}</div>{([[30, '30 dakika'], [60, '1 saat'], [180, '3 saat']] as const).map(([m, l]) => <button key={m} className="opt" onClick={() => go(Date.now() + m * 6e4)}>{l} sonra</button>)}<button className="opt" onClick={() => go(tom.getTime())}>Yarın 09.00</button>{lim && <button className="opt" onClick={() => go(lim.resets! + 6e4)}>Kullanım hakkı yenilenince<small>{new Date(lim.resets!).toLocaleString(LOC, { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</small></button>}<div className="row"><input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} /><button className="pri" onClick={() => go(new Date(at).getTime())}>Ayarla</button></div><small>TLK Studio kapalıysa açılınca gider.</small></> : <small>Önce iletini yaz.</small>}
    {list.length > 0 && <><h6>Bekleyenler</h6>{list.map((l) => <div key={l.id} className="row"><span className="cut">{l.skills?.map((k) => `/${k} `)}{l.text}</span><small>{new Date(l.at).toLocaleString(LOC, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{l.every ? ` · ${EVERY.find((x) => x[0] === l.every)![1]}` : ''}{l.held && <b title="Dosya program dışında değişmiş. Göndermek için Şimdi'ye bas ya da sil."> · onay bekliyor</b>}</small><button title="Zamanını beklemeden gönder" onClick={() => void attempt(api.chat.laterNow(path, l.id))}>Şimdi</button><button onClick={() => void attempt(api.chat.unlater(path, l.id))}>Sil</button></div>)}</>}
    <div className="row"><span className="grow" /><button onClick={close}>Kapat</button></div></div>
}

const EMPTY = { name: '', kind: 'api' as 'api' | 'acp', line: '', model: '', key: '' }
const PRE: [string, Partial<typeof EMPTY>][] = [['Ollama', { name: 'Ollama', kind: 'api', line: 'http://localhost:11434/v1' }], ['LM Studio', { name: 'LM Studio', kind: 'api', line: 'http://localhost:1234/v1' }], ['Grok (xAI)', { name: 'Grok', kind: 'api', line: 'https://api.x.ai/v1' }], ['OpenRouter', { name: 'OpenRouter', kind: 'api', line: 'https://openrouter.ai/api/v1' }], ['Grok Build', { name: 'Grok', kind: 'acp', line: 'grok agent stdio' }], ['Junie', { name: 'Junie', kind: 'acp', line: 'junie --acp=true' }], ['Cursor', { name: 'Cursor', kind: 'acp', line: 'cursor-agent acp' }], ['Kimi Code', { name: 'Kimi', kind: 'acp', line: 'kimi acp' }], ['Qwen Code', { name: 'Qwen', kind: 'acp', line: 'qwen --acp' }], ['Goose', { name: 'Goose', kind: 'acp', line: 'goose acp' }], ['Başka program', { name: '', kind: 'acp', line: '' }]]
export const Customs = () => {
  const l = useS((s) => s.settings.customs) ?? [], [f, setF] = useState<(typeof EMPTY & { id?: Custom['id'] }) | null>(null)
  const done = (s?: Parameters<typeof adopt>[0]) => { if (!s) return; adopt(s); setF(null); void api.agents.providers().then((providers) => useS.setState({ providers, models: {} })) }
  const [say, setSay] = useState(''), [busy, setBusy] = useState(false)
  const body = () => { const p = (f!.line.match(/"[^"]*"|\S+/g) ?? []).map((x) => x.replace(/^"|"$/g, '')); return { id: f!.id, name: f!.name, kind: f!.kind, ...(f!.kind === 'api' ? { url: f!.line } : { command: p[0], args: p.slice(1) }), model: f!.model } as Parameters<typeof api.customs.save>[0] }
  const save = () => { setBusy(true); void attempt(api.customs.save(body(), f!.key || undefined)).then(done).finally(() => { setBusy(false); setSay('') }) }
  const test = () => { setBusy(true); setSay('Deneniyor…'); void api.customs.test(body(), f!.key || undefined).then((r) => setSay(r.ok ? `Bağlantı çalışıyor${r.models ? ` · ${r.models} model` : ''}${r.chat ? ' · eski biçim, kendiliğinden çevrilecek' : ''}` : r.why ?? 'Bağlanamadı'), (e: Error) => setSay(e.message.replace(/^.*Error: /, ''))).finally(() => setBusy(false)) }
  return <><h3>Başka yapay zekâ ekle</h3><p className="dim">Bilgisayarındaki yerel modeli (Ollama, LM Studio), OpenRouter’ı ya da ACP destekleyen başka bir programı bağla. Hazır adresler Codex programı üzerinden çalışır. Programların bilgisayarında kurulu ve girişinin yapılmış olması gerekir.</p>
    {l.map((c) => <div key={c.id} className="set"><div><b>{c.name}</b><small>{c.url ?? [c.command, ...(c.args ?? [])].join(' ')}{c.model ? ` · ${c.model}` : ''}{c.key ? ' · anahtar kayıtlı' : ''}</small></div><div className="row"><button onClick={() => setF({ ...EMPTY, id: c.id, name: c.name, kind: c.kind, line: c.url ?? [c.command, ...(c.args ?? [])].join(' '), model: c.model ?? '' })}>Düzenle</button><button className="danger" onClick={() => sure(`“${c.name}” kaldırılsın mı?`, 'Kaldır', () => void attempt(api.customs.remove(c.id)).then(done), c.key ? 'Kayıtlı anahtarı da silinir, geri gelmez.' : undefined)}>Kaldır</button></div></div>)}
    {f ? <div className="form"><input autoFocus placeholder="Ad" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /><input placeholder={f.kind === 'api' ? 'Adres (…/v1)' : 'Komut (örnek: program --acp)'} value={f.line} onChange={(e) => setF({ ...f, line: e.target.value })} />{f.kind === 'api' && <><input placeholder="Model adı" value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} /><input type="password" placeholder="Anahtar (yerel modelde gerekmez)" value={f.key} onChange={(e) => setF({ ...f, key: e.target.value })} /></>}<div className="row"><small className="grow" role="status">{say || (f.kind === 'api' ? 'Anahtar şifreli saklanır, bir daha gösterilmez.' : '')}</small><button disabled={busy || !f.line.trim()} onClick={test}>Dene</button><button onClick={() => { setF(null); setSay('') }}>Vazgeç</button><button className="pri" disabled={busy} onClick={save}>Kaydet</button></div></div>
      : <div className="chips">{PRE.map(([n, p]) => <button key={n} onClick={() => setF({ ...EMPTY, ...p })}>{n}…</button>)}</div>}</>
}
