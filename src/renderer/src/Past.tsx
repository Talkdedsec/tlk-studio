import { Bot } from './Bot'
import { useEffect, useState } from 'react'
import { X } from './icons'
import type { Past as P } from '@shared/types'
import { fold } from '@shared/canvas'
import { nameOf } from './names'
import { api, attempt, openTab, refresh, useS, why } from './store'
import { ago } from './util'
/** Aynı klasörde Claude Code ya da Codex ile yapılmış eski konuşmalar. */
export const Past = () => {
  const of = useS((s) => s.past), [l, setL] = useState<P[] | null>(null), [q, setQ] = useState(''), [busy, setBusy] = useState(''), [bad, setBad] = useState(''), [n, again] = useState(0), close = () => useS.setState({ past: null })
  useEffect(() => { setQ(''); setBusy('') }, [of])
  useEffect(() => { setL(null); setBad(''); let on = true; if (of) void api.chat.past(of).then((x) => { if (on) setL(x) }, (e) => { if (on) setBad(why(e)) }); return () => { on = false } }, [of, n])
  if (!of) return null
  const shown = l?.filter((x) => fold(x.title).includes(fold(q))) ?? []
  const go = (x: P) => { if (busy) return; setBusy(x.id); void attempt(api.chat.resume(of, x)).then((p) => { setBusy(''); if (p) { close(); void refresh(); openTab(p) } }) }
  // Aşağı ve yukarı ok, arama kutusu ile satırlar arasında gezdirir.
  const move = (e: React.KeyboardEvent<HTMLElement>) => { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; const l = [...e.currentTarget.querySelectorAll<HTMLElement>('input,.results button')], i = l.indexOf(document.activeElement as HTMLElement); e.preventDefault(); l[Math.max(0, Math.min(l.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus() }
  return <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) close() }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}><div role="dialog" aria-modal="true" aria-label="Eski konuşmalar" className="dialog pastbox" onKeyDown={move}>
    <div className="row"><b className="grow">Eski konuşmalar</b><button title="Kapat" onClick={close}><X size={14} /></button></div><small>Bu klasörde Claude Code ya da Codex ile yaptığın konuşmalar. Seçtiğin konuşma yeni bir sohbette kaldığı yerden sürer.</small>
    <input autoFocus placeholder="Konuşma ara" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && shown.length && !e.nativeEvent.isComposing) { e.preventDefault(); go(shown[0]) } }} />
    {bad ? <div className="empty tall" role="alert"><span>Eski konuşmalar okunamadı.</span><small>{bad}</small><button onClick={(e) => { e.currentTarget.closest('.dialog')?.querySelector('input')?.focus(); again(n + 1) }}>Yeniden dene</button></div> : <div className="results">{!l ? <span className="dim pad">Okunuyor…</span> : !shown.length ? <span className="dim pad">{l.length ? 'Aramana uyan konuşma yok.' : 'Bu klasörde eski konuşma bulunamadı.'}</span> : shown.map((x) => <button key={x.id} title={x.title} disabled={!!busy} onClick={() => go(x)}><span>{x.title}</span><small><Bot id={x.provider} size={12} />{busy === x.id ? 'Açılıyor…' : <>{nameOf(x.provider)} · {ago(x.ts)}</>}</small></button>)}</div>}</div></div>
}
