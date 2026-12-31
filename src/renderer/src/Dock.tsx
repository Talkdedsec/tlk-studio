import { useEffect, useState } from 'react'
import { Plus, X } from './icons'
import { api, attempt, dirOfActive, fillChat, here, loadChat, openTab, sure, toast, useS } from './store'
import { Term, Web, killTerm, termOn } from './Cards'
import { Chat } from './Chat'
import { Files } from './Files'
import { hueOf } from './hue'
import { baseOf } from '@shared/canvas'
import { ModSide, useSides } from './Mods'

/** Yardımcı sohbet: TLK Studio'yu yönetir, yan panelde durur. */
const Helper = () => {
  const [p, setP] = useState<string | null>(null), known = useS((s) => (p ? !!s.chats[p] : true))
  useEffect(() => { void attempt(api.chat.assistant()).then((x) => { if (x) { setP(x); loadChat(x) } }) }, [])
  return p ? <Chat key={p + known} path={p} /> : <div className="empty">Açılıyor…</div>
}
const KINDS = [['helper', 'Yardımcı'], ['files', 'Dosyalar'], ['term', 'Terminal'], ['web', 'Tarayıcı']] as const
/** Kullanıcının sayfası ya da bir ajanınki. Ajanın sayfası burada değil, hep açık duran AgentPages katmanında yaşar; burası yalnız yerini gösterir. */
const WebDock = (p: { url: string; onUrl: (u: string) => void; onPick: (t: string) => void }) => {
  const webs = useS((s) => s.webs), of = useS((s) => s.webOf), on = webs.includes(of) ? of : ''
  return <div className="webdock">{!!webs.length && <div className="webtabs"><button className={on ? '' : 'on'} onClick={() => useS.setState({ webOf: '' })}>Benim sayfam</button>{webs.map((w) => <button key={w} className={on === w ? 'on' : ''} title={`${w} bu sayfayı kullanıyor`} onClick={() => useS.setState({ webOf: w })}><i style={{ background: hueOf(w) }} />{baseOf(w)}</button>)}</div>}{on ? <div className="webslot" /> : <Web url={p.url} bar onUrl={p.onUrl} onPick={p.onPick} />}</div>
}
export const Dock = () => {
  const active = useS((s) => s.settings.active), sel = useS((s) => s.sel[0]), kind = useS((s) => s.dockKind), mods = useSides(), dir = dirOfActive(), [n, setN] = useState<Record<string, number[]>>({}), [cur, setCur] = useState<Record<string, number>>({}), [w, setW] = useState(460), [url, setUrl] = useState('http://localhost:3000')
  const of = here(); void active; void sel
  const ids = n[dir] ?? [1], c = cur[dir] ?? ids[0], next = () => { const k = Math.max(0, ...ids) + 1; setN({ ...n, [dir]: [...ids, k] }); setCur({ ...cur, [dir]: k }) }
  const shut = (k: number) => { const id = `dock:${dir}:${k}`; if (termOn(id)) sure('Terminal kapansın mı?', 'Kapat', () => close(k), 'İçinde çalışan komut varsa durur.'); else close(k) }
  const close = (k: number) => { killTerm(`dock:${dir}:${k}`); const l = ids.filter((x) => x !== k); setN({ ...n, [dir]: l.length ? l : [k + 1] }); setCur({ ...cur, [dir]: k === c ? l[0] ?? k + 1 : c }) }
  const size = (e: React.PointerEvent) => { const x = e.clientX, m = (q: PointerEvent) => setW(Math.max(300, Math.min(innerWidth * 0.7, w + x - q.clientX))), u = () => { document.body.classList.remove('dragging'); removeEventListener('pointermove', m); removeEventListener('pointerup', u) }; document.body.classList.add('dragging'); addEventListener('pointermove', m); addEventListener('pointerup', u) }
  /** Sayfadan seçilen öğe, bakılan sohbetin (yoksa yardımcının) yazı kutusuna gider. */
  const picked = async (t: string) => { const p = of.endsWith('.chat') ? of : await attempt(api.chat.assistant()); if (!p) return; loadChat(p); fillChat(p, t); if (of.endsWith('.chat')) { const s = useS.getState().settings; if (s.active !== p && !s.active?.endsWith('.canvas')) openTab(p); toast('Öğe sohbetin yazı kutusuna eklendi') } else useS.setState({ dockKind: 'helper' }) }
  return <aside className="dock" style={{ width: w }}><i className="grip" onPointerDown={size} /><div className="fbar"><div className="seg">{KINDS.map(([k, l]) => <button key={k} className={kind === k ? 'on' : ''} onClick={() => useS.setState({ dockKind: k })}>{l}</button>)}{mods.map((m) => <button key={m.key} className={kind === m.key ? 'on' : ''} title={m.of} onClick={() => useS.setState({ dockKind: m.key })}>{m.name}</button>)}</div>{kind === 'term' && <>{ids.map((k) => <button key={k} className={k === c ? 'on' : ''} onClick={() => setCur({ ...cur, [dir]: k })} onAuxClick={(e) => { if (e.button === 1) shut(k) }} title={`Terminal ${k}`}>{k}</button>)}<button title="Yeni terminal" onClick={next}><Plus size={13} /></button><button title={`Terminal ${c} kapansın mı?`} onClick={() => shut(c)}><X size={13} /></button></>}</div>
    <div className="fill">{kind.startsWith('mod:') ? <ModSide of={kind} /> : kind === 'helper' ? <Helper /> : kind === 'files' ? <Files of={of} /> : kind === 'term' ? <Term key={`dock:${dir}:${c}`} id={`dock:${dir}:${c}`} of={dir ? dir + '/x' : 'x'} /> : <WebDock url={url} onUrl={setUrl} onPick={(t) => void picked(t)} />}</div></aside>
}
