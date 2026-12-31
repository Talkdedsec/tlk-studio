import { Bot } from './Bot'
import { useEffect, useState } from 'react'
import { X } from './icons'
import type { Past as P } from '@shared/types'
import { fold } from '@shared/canvas'
import { nameOf } from './names'
import { api, attempt, openTab, refresh, useS } from './store'
import { ago } from './util'
/** Aynı klasörde Claude Code ya da Codex ile yapılmış eski konuşmalar. */
export const Past = () => {
  const of = useS((s) => s.past), [l, setL] = useState<P[] | null>(null), [q, setQ] = useState(''), close = () => useS.setState({ past: null })
  useEffect(() => { setL(null); setQ(''); if (of) void attempt(api.chat.past(of)).then((x) => setL(x ?? [])) }, [of])
  if (!of) return null
  const shown = l?.filter((x) => fold(x.title).includes(fold(q))) ?? []
  return <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) close() }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}><div className="dialog pastbox">
    <div className="row"><b className="grow">Eski konuşmalar</b><button title="Kapat" onClick={close}><X size={14} /></button></div><small>Bu klasörde Claude Code ya da Codex ile yaptığın konuşmalar. Seçtiğin konuşma yeni bir sohbette kaldığı yerden sürer.</small>
    <input autoFocus placeholder="Konuşma ara" value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="results">{!l ? <span className="dim pad">Okunuyor…</span> : !shown.length ? <span className="dim pad">Bu klasörde eski konuşma bulunamadı.</span> : shown.map((x) => <button key={x.id} onClick={() => void attempt(api.chat.resume(of, x)).then((p) => { if (p) { close(); void refresh(); openTab(p) } })}><span>{x.title}</span><small><Bot id={x.provider} size={12} />{nameOf(x.provider)} · {ago(x.ts)}</small></button>)}</div></div></div>
}
