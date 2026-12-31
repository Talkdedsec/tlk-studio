import { LOC, dec } from '@shared/dil'
import { useEffect, useState } from 'react'
import type { DaySum, Limit } from '@shared/types'
import { baseOf } from '@shared/canvas'
import { Bot } from './Bot'
import { ArrowLeft, ArrowRight } from './icons'
import { nameOf } from './names'
import { span } from './util'
import { api, attempt, make, openTab, reveal, useS } from './store'
const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const big = (n: number) => (n >= 1e6 ? `${dec((n / 1e6).toFixed(1))} milyon` : n >= 1e4 ? `${Math.round(n / 1e3)} bin` : n.toLocaleString(LOC))
/** Bir günde kim ne yaptı, ne harcadı, ne yarım kaldı. */
export const Day = () => {
  const [at, setAt] = useState(() => keyOf(new Date())), [d, set] = useState<DaySum | null>(null), [lim, setLim] = useState<Limit[]>([]), n = useS((s) => s.recent.filter((r) => r.status === 'working' || r.status === 'needs').length), today = at === keyOf(new Date())
  useEffect(() => { let on = true; set((x) => (x?.day === at ? x : null)); void attempt(api.usage.day(at)).then((x) => { if (on && x) set(x) }); return () => { on = false } }, [at, n])
  useEffect(() => { void api.usage.limits().then(setLim, () => {}) }, [])
  const step = (k: number) => { const x = new Date(`${at}T12:00`); x.setDate(x.getDate() + k); setAt(keyOf(x)) }
  const title = new Date(`${at}T12:00`).toLocaleDateString(LOC, { weekday: 'long', day: 'numeric', month: 'long' }), sum = (k: 'turns' | 'tokens' | 'ms') => d?.by.reduce((a, b) => a + b[k], 0) ?? 0
  const save = async () => {
    if (d?.day !== at) return
    const l = [`# ${title}`, '', ...d.by.map((b) => `- ${nameOf(b.provider)}: ${b.turns} cevap, ${big(b.tokens)} token, ${span(b.ms)}`), '', '## Yapılanlar', '', ...d.chats.map((c) => `- **${baseOf(c.path)}**: ${c.last || c.ask}${c.files ? ` (${c.files} dosya, +${c.add} −${c.del})` : ''}`), ...(d.open.length ? ['', '## Yarım kalanlar', '', ...d.open.map((o) => `- [ ] ${o.title ?? baseOf(o.path)}: ${o.why}`)] : []), '']
    const p = await make('', 'md', `Gün özeti ${at}`, l.join('\n')); if (p) openTab(p)
  }
  return <div className="day"><div>
    <header><h1>{today ? 'Bugün' : title}</h1>{today && <small>{title}</small>}<span className="grow" /><button title="Önceki gün" onClick={() => step(-1)}><ArrowLeft size={15} /></button><button title="Sonraki gün" disabled={today} onClick={() => step(1)}><ArrowRight size={15} /></button><button disabled={!d?.chats.length || d.day !== at} onClick={() => void save()}>Not olarak kaydet</button></header>
    {!d ? null : !d.by.length && !d.open.length ? <p className="dim">{today ? 'Bugün henüz bir iş yapılmadı.' : 'Bu tarihte bir iş yapılmamış.'}</p> : <>
      {d.open.length > 0 && <section><h3>Yarım kalanlar</h3>{d.open.map((o) => <button key={o.path + (o.title ?? '')} className="open" onClick={() => reveal(o.path)}><b>{o.title ?? baseOf(o.path)}</b><span>{o.why}</span></button>)}</section>}
      {d.by.length > 0 && <section><h3>Harcanan</h3><table><thead><tr><th>Yapay zekâ</th><th>Cevap</th><th>Token</th><th>Süre</th>{today && <th>Kalan hak</th>}</tr></thead><tbody>{d.by.map((b) => { const l = lim.filter((x) => x.name.toLowerCase().includes(b.provider.toLowerCase())); return <tr key={b.provider}><td><Bot id={b.provider} size={15} />{nameOf(b.provider)}</td><td>{b.turns}</td><td>{big(b.tokens)}</td><td>{span(b.ms)}</td>{today && <td>{l.length ? `%${Math.max(0, Math.round(100 - Math.max(...l.map((x) => x.used))))}` : '–'}</td>}</tr> })}</tbody>
        {d.by.length > 1 && <tfoot><tr><td>Toplam</td><td>{sum('turns')}</td><td>{big(sum('tokens'))}</td><td>{span(sum('ms'))}</td>{today && <td />}</tr></tfoot>}</table></section>}
      {d.chats.length > 0 && <section><h3>Yapılanlar</h3>{d.chats.map((c) => <button key={c.path} className="did" onClick={() => reveal(c.path)}><header>{c.providers.map((p) => <Bot key={p} id={p} size={15} />)}<b>{baseOf(c.path)}</b><span className="grow" />{c.files > 0 && <small>{`${c.files} dosya`} <em className="add">+{c.add}</em> <em className="del">−{c.del}</em></small>}<small>{new Date(c.ts).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' })}</small></header>{(c.last || c.ask !== baseOf(c.path)) && <p>{c.last || c.ask}</p>}</button>)}</section>}</>}
  </div></div>
}
