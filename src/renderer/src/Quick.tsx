import { useEffect, useState } from 'react'
import { api, attempt, get, loadChat, refresh, sameKey, toast, useS, why } from './store'
import { Chat } from './Chat'
import { ExternalLink, MessageSquarePlus, X } from './icons'
let asking = false
/** Yardımcı sohbeti yeniden sorulur: silinmiş, değişmiş ya da başkası kullanılmaya başlanmış olabilir. Açılamazsa nedeni döner. */
const ask = async () => {
  if (asking) return; asking = true
  try {
    const x = await api.chat.assistant()
    if (!get().paths.has(x)) { await refresh(); if (!get().paths.has(x)) return 'Yardımcı sohbeti bulunamadı.' }
    if (get().helper !== x) { useS.setState({ helper: x }); loadChat(x) }
    // Yapay zekâ bu arada ana pencereden kurulmuş olabilir.
    const by = get().chats[x]?.doc.provider; if (get().providers.some((p) => p.id === by && !p.found)) void api.agents.providers().then((providers) => useS.setState({ providers }), () => {})
    return ''
  } catch (e) { return why(e) } finally { asking = false }
}
/** Her yerden kısayolla açılan küçük Yardımcı. Aynı sohbet yan panelde de sürer. */
export const Quick = () => {
  const p = useS((s) => s.helper), gone = useS((s) => !!s.helper && !s.paths.has(s.helper)), known = useS((s) => !!s.chats[p]), has = useS((s) => { const m = s.chats[p]?.doc.messages.at(-1); return !!m && (m.role !== 'note' || !!m.ret) }), busy = useS((s) => s.chats[p]?.status === 'working'), [bad, setBad] = useState('')
  const open = () => void ask().then((e) => { if (e === undefined) return; setBad(e); if (e && get().helper) toast(e) })
  useEffect(() => { const f = () => { if (!document.hidden) open() }; open(); addEventListener('focus', f); document.addEventListener('visibilitychange', f); return () => { removeEventListener('focus', f); document.removeEventListener('visibilitychange', f) } }, [])
  // Sohbet silindiyse eskisi bellekten düşer; pencere gizliyse yenisi ancak açılınca sorulur.
  useEffect(() => { if (!gone) return; useS.setState((s) => { const { [s.helper]: _, ...chats } = s.chats; return { helper: '', chats } }); if (!document.hidden) open() }, [gone])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.veil,.menu')) void api.quick('hide') }, at = () => { if (!document.querySelector('.veil,.menu')) document.querySelector<HTMLElement>('.composer textarea')?.focus() }
    addEventListener('keydown', esc); addEventListener('focus', at); return () => { removeEventListener('keydown', esc); removeEventListener('focus', at) }
  }, [])
  return <div className="yrd"><header><b>Yardımcı</b><span className="grow" />
    {has && !busy && <button title="Yeni konuşma" aria-label="Yeni konuşma" onClick={() => void attempt(api.chat.clear(p)).then(() => document.querySelector<HTMLElement>('.composer textarea')?.focus())}><MessageSquarePlus size={15} /></button>}
    <button title="TLK Studio’yu göster" aria-label="TLK Studio’yu göster" onClick={() => void api.quick('main')}><ExternalLink size={15} /></button><button title="Gizle (Esc)" aria-label="Gizle" onClick={() => void api.quick('hide')}><X size={15} /></button></header>
    <div className="fill">{p ? <Chat key={sameKey(p) + known} path={p} /> : bad ? <div className="empty tall" role="alert"><span>Yardımcı açılamadı.</span><small>{bad}</small><button onClick={() => { setBad(''); open() }}>Yeniden dene</button></div> : <div className="empty">Açılıyor…</div>}</div></div>
}
