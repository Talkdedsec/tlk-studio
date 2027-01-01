import { LOC, dec, pct } from '@shared/lang'
import { Bot } from './Bot'
import { useEffect, useState } from 'react'
import type { Limit, Usage as U } from '@shared/types'
import { api, attempt } from './store'
import { nameOf } from './names'
const big = (n: number) => (n >= 1e6 ? `${dec((n / 1e6).toFixed(1))} milyon` : n >= 1e3 ? `${dec((n / 1e3).toFixed(1))} bin` : String(n))
const time = (ms: number) => { const m = Math.round(ms / 6e4); return m < 60 ? `${m} dk` : `${Math.floor(m / 60)} sa ${m % 60} dk` }
const date = (d: string) => new Date(d + 'T12:00').toLocaleDateString(LOC, { day: 'numeric', month: 'long' })
export const Usage = () => {
  const [u, setU] = useState<U | null>(null), [l, setL] = useState<Limit[] | null>(null), [n, setN] = useState<7 | 30 | 90>(30), [bad, setBad] = useState(false)
  const read = () => { setBad(false); void api.usage.get().then(setU, () => setBad(true)) }
  useEffect(() => { read(); void attempt(api.usage.limits()).then((x) => setL(x ?? [])) }, [])
  if (bad) return <div className="row"><span className="dim grow">Kullanım bilgisi okunamadı.</span><button onClick={read}>Yeniden dene</button></div>
  if (!u) return <p className="dim">Okunuyor…</p>
  const days = u.days.slice(-n), turns = days.reduce((a, d) => a + d.turns, 0), tok = days.reduce((a, d) => a + d.tokens, 0), ms = days.reduce((a, d) => a + d.ms, 0), max = Math.max(1, ...days.map((d) => d.turns)), top = Math.max(1, ...u.days.map((d) => d.turns)), hmax = Math.max(1, ...u.hours), all = Math.max(1, u.by.reduce((a, b) => a + b.turns, 0))
  const pad = (new Date(u.days[0].day + 'T12:00').getDay() + 6) % 7
  return <>
    <div className="seg">{([7, 30, 90] as const).map((k) => <button key={k} aria-pressed={n === k} className={n === k ? 'on' : ''} onClick={() => setN(k)}>{`${k} gün`}</button>)}</div>
    <div className="stats"><div><b>{turns}</b><small>cevap</small></div><div><b>{big(tok)}</b><small>üretilen token</small></div><div><b>{time(ms)}</b><small>çalışma süresi</small></div><div><b>{u.streak}</b><small>gün üst üste</small></div></div>
    <h3>Günlük cevap</h3><div className="bars" role="img" aria-label={`Son ${n} günde ${turns} cevap`}>{days.map((d) => <i key={d.day} title={`${date(d.day)}: ${d.turns} cevap, ${big(d.tokens)} token`} style={{ height: `${d.turns ? Math.max(4, (d.turns / max) * 100) : 1.5}%`, opacity: d.turns ? 1 : 0.35 }} />)}</div><div className="row dim"><small>{date(days[0].day)}</small><span className="grow" /><small>bugün</small></div>
    <h3>Son 90 gün</h3><div className="heat">{Array.from({ length: pad }, (_, i) => <i key={'p' + i} className="none" />)}{u.days.map((d) => <i key={d.day} title={`${date(d.day)}: ${d.turns} cevap`} style={d.turns ? { background: `color-mix(in srgb,var(--acc) ${25 + Math.round((d.turns / top) * 75)}%,var(--up))` } : undefined} />)}</div>
    {u.by.length > 0 && <><h3>Yapay zekâya göre</h3>{u.by.map((b) => <div key={b.provider} className="meter"><span><Bot id={b.provider} size={14} />{nameOf(b.provider)}</span><i><em style={{ width: `${(b.turns / all) * 100}%` }} /></i><small>{`${b.turns} cevap · ${big(b.tokens)} token`}</small></div>)}</>}
    <h3>Günün saatleri</h3><div className="bars low">{u.hours.map((h, i) => <i key={i} title={`${String(i).padStart(2, '0')}.00: ${h} cevap`} style={{ height: `${h ? Math.max(6, (h / hmax) * 100) : 3}%`, opacity: h ? 1 : 0.35 }} />)}</div><div className="row dim"><small>00.00</small><span className="grow" /><small>23.00</small></div>
    <p className="dim">{`${u.files} dosya değişikliği · `}<em className="add">+{u.add}</em> <em className="del">−{u.del}</em> satır</p>
    <h3>Kalan hak</h3>{l === null ? <p className="dim">Okunuyor…</p> : l.length ? l.map((x, i) => <div key={i} className="meter"><span>{x.name}{x.mins ? ` · ${x.mins >= 1440 ? `${Math.round(x.mins / 1440)} gün` : `${Math.round(x.mins / 60)} saat`}` : ''}</span><i><em style={{ width: `${Math.min(100, x.used)}%` }} /></i><small>{pct(Math.round(x.used))} kullanıldı{x.resets ? ` · ${new Date(x.resets).toLocaleString(LOC, { weekday: 'short', hour: '2-digit', minute: '2-digit' })} yenilenir` : ''}</small></div>) : <p className="dim">Şu an okunamadı.</p>}
    <p className="dim">Kalan hak Codex ve Claude için gösterilir; Claude’unki son cevabıyla birlikte gelir. Token sayısını her program bildirmez. Bu kayıt yalnız bu bilgisayarda durur, ileti metni içermez.</p></>
}
