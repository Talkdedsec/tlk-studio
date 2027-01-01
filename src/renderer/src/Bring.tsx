import { useEffect, useState } from 'react'
import type { Bring as Found, Brought } from '@shared/types'
import { adopt } from './Extras'
import { api, attempt, moveIn, sure, toast, useS } from './store'

const told = (r: Brought & { need?: string[] }) => {
  adopt(r.settings); void api.agents.providers().then((providers) => useS.setState({ providers, models: {} }))
  toast(r.bad.length ? `${r.n} eklendi, ${r.bad.length} eklenemedi. ${r.bad[0].name}: ${r.bad[0].why}` : r.need?.length ? `${r.n} eklendi. Eksik anahtarı Bağlantılar’da yaz: ${r.need.join(', ')}` : `${r.n} eklendi`)
}
/** Aracın sayfasından kopyalanan ayar yazısını ekler. */
export const Paste = () => {
  const [t, setT] = useState<string | null>(null), [busy, setBusy] = useState(false)
  if (t === null) return <button className="start" onClick={() => setT('')}>Ayar yazısını yapıştır…</button>
  const go = () => { setBusy(true); void attempt(api.bring.paste(t)).then((r) => { if (r) { told(r); setT(null) } }).finally(() => setBusy(false)) }
  return <div className="form"><textarea autoFocus rows={7} spellCheck={false} aria-label="Ayar yazısı" placeholder={'{ "mcpServers": { "ornek": { "command": "npx", "args": ["-y", "paket"] } } }'} value={t} onChange={(e) => setT(e.target.value)} /><div className="row"><small className="grow">Aracın kendi sayfasındaki MCP ayarını olduğu gibi yapıştır.</small><button onClick={() => setT(null)}>Vazgeç</button><button className="pri" disabled={busy || !t.trim()} onClick={go}>Ekle</button></div></div>
}
/** Bilgisayardaki diğer programlardan beceri, bağlantı ve API getirme. */
export const Bring = () => {
  const [f, setF] = useState<Found | null>(null), [sv, setSv] = useState<string[]>([]), [ap, setAp] = useState<string[]>([]), [busy, setBusy] = useState(false), [bad, setBad] = useState(false), some = useS((s) => s.providers.some((p) => p.found))
  const look = () => attempt(api.bring.scan()).then((r) => { setBad(!r); if (!r) return; setF(r); setSv(r.servers.filter((x, i, l) => l.findIndex((q) => q.name === x.name) === i && !x.have && !x.off && !x.old && !x.need.length && !x.lack).map((x) => x.id)); setAp(r.apis.filter((x) => !x.have && (x.key || x.local)).map((x) => x.id)) })
  useEffect(() => { void look() }, [])
  const again = () => { setBad(false); setBusy(true); void look().finally(() => setBusy(false)) }
  if (!f && bad) return <div className="row"><span className="dim grow">Bilgisayarındaki programlar okunamadı.</span><button onClick={again}>Yeniden dene</button></div>
  if (!f) return <p className="dim" role="status">Bilgisayarındaki programlara bakılıyor…</p>
  const flip = (l: string[], set: (l: string[]) => void, id: string) => set(l.includes(id) ? l.filter((x) => x !== id) : [...l, id]), n = sv.length + ap.length
  const run = () => { setBusy(true); void attempt(api.bring.take({ servers: sv, apis: ap })).then((r) => { if (r) { told(r); return look() } }).finally(() => setBusy(false)) }
  const go = () => { const p = f.servers.filter((x) => sv.includes(x.id)); if (p.length) sure(`${p.length} bağlantı eklensin mi?`, 'Ekle', run, `Bütün sohbetler kullanabilir ve bilgisayarında program çalıştırabilirler: ${p.map((x) => x.name).join(', ')}`); else run() }
  const skill = (id: string, on: boolean) => void attempt(api.skills.toggle(id, on)).then((s) => { if (!s) return; useS.setState((q) => ({ settings: { ...q.settings, skills: s.skills }, skillsN: q.skillsN + 1 })); setF({ ...f, skills: f.skills.map((x) => (x.id === id ? { ...x, have: on } : x)) }) })
  const none = !f.skills.length && !f.servers.length && !f.apis.length
  return <><p className="dim">Claude Code, Claude Desktop, Codex, Gemini, Cursor, VS Code, Windsurf, Copilot, LM Studio ve OpenCode ayarlarına bakıldı. O programlarda hiçbir şey değişmez; anahtarlar yalnız sen seçince alınır ve burada şifreli saklanır.</p>
    {some && <div className="set"><div><b>Yapay zekâ incelesin</b><small>Kurulumuna bakar; neyin hazır, neyin eksik olduğunu yazar. Getirmeden önce sana sorar, anahtarlarını görmez.</small></div><button className="pri" onClick={() => void moveIn()}>İncelet</button></div>}
    {none && <div className="row"><span className="grow">Getirilecek bir şey bulunamadı. Aşağıdan elle ekleyebilirsin.</span><button disabled={busy} onClick={again}>Yeniden bak</button></div>}
    {f.skills.length > 0 && <><h3>Beceriler</h3><p className="dim">Açtığın klasör bağlanır; orada yaptığın değişiklik burada da görünür.</p>{f.skills.map((x) => <label key={x.id} className="set"><div><b>{x.name}</b><small>{`${x.count} beceri`}</small></div><input type="checkbox" checked={x.have} onChange={(e) => skill(x.id, e.target.checked)} /></label>)}</>}
    {f.servers.length > 0 && <><h3>MCP bağlantıları</h3>{f.servers.map((x) => <label key={x.id} className="set"><div><b>{x.name}</b><small className="cut" title={x.line}>{x.from} · {x.line}</small>{x.need.length > 0 && !x.have && <small className="warn">{`Eksik: ${x.need.join(', ')}. Kapalı eklenir, sonra yazarsın.`}</small>}{x.lack && !x.have && <small className="warn">{`Bilgisayarında ${x.lack} kurulu değil; kurunca çalışır.`}</small>}{x.old && !x.have && <small className="warn">Eski bağlantı türü (SSE). Çalışmayabilir.</small>}</div>{x.have ? <small>Ekli</small> : <input type="checkbox" checked={sv.includes(x.id)} onChange={() => flip(sv, setSv, x.id)} />}</label>)}</>}
    {f.apis.length > 0 && <><h3>API ve yerel modeller</h3>{f.apis.map((x) => <label key={x.id} className="set"><div><b>{x.name}</b><small className="cut" title={x.url}>{x.local ? 'Bu bilgisayarda çalışıyor' : x.key ? `Anahtar bulundu: ${x.from}` : `${x.from} · anahtar yok, sonra yazarsın`} · {x.url}</small></div>{x.have ? <small>Ekli</small> : <input type="checkbox" checked={ap.includes(x.id)} onChange={() => flip(ap, setAp, x.id)} />}</label>)}</>}
    {(f.servers.some((x) => !x.have) || f.apis.some((x) => !x.have)) && <div className="row bringbar"><button disabled={busy} onClick={again}>Yeniden bak</button><span className="grow" /><button className="pri" disabled={!n || busy} onClick={go}>{busy ? 'Getiriliyor…' : n ? `Seçilenleri getir (${n})` : 'Seçilenleri getir'}</button></div>}
    <h3>Elle ekle</h3><Paste /></>
}
