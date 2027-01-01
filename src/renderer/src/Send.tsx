import { useEffect, useState } from 'react'
import type { Outgoing } from '@shared/types'
import { baseOf } from '@shared/canvas'
import { X } from './icons'
import { api, attempt, toast, useS, why } from './store'
/** GitHub'a gitmeden önce kullanıcının gördüğü son ekran: nereye, hangi dosyalar. */
export const Send = () => {
  const g = useS((s) => s.gonder), [o, set] = useState<Outgoing | null>(null), [bad, setBad] = useState(''), [t, setT] = useState(''), [b, setB] = useState(''), [busy, setBusy] = useState(false), [n, again] = useState(0)
  useEffect(() => { set(null); setBad(''); if (!g) return; setT(g.title ?? baseOf(g.chat)); setB(g.body ?? ''); let on = true; void api.github.preview(g.chat).then((x) => on && set(x), (e) => on && setBad(why(e))); return () => { on = false } }, [g, n])
  if (!g) return null
  const close = () => { if (!busy) useS.setState({ gonder: null }) }
  const go = async () => { setBusy(true); const r = await attempt(api.github.send(g.chat, t, b, o!.mark)); setBusy(false); if (r) { useS.setState({ gonder: null }); toast('GitHub’a gönderildi', { label: 'Aç', run: () => void api.openExternal(r.url) }) } }
  // Yazılan başlık ya da açıklama, pencerenin dışına yanlışlıkla tıklanınca kaybolmaz.
  const same = t === (g.title ?? baseOf(g.chat)) && b === (g.body ?? '')
  return <div className="veil" tabIndex={-1} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }} onPointerDown={(e) => { if (e.target === e.currentTarget && same) close() }}><div role="dialog" aria-modal="true" aria-label="GitHub’a gönder" className="dialog wide gonder"><div className="row"><b>GitHub’a gönder</b><span className="grow" /><button title="Kapat" autoFocus onClick={close}><X size={14} /></button></div>
    {bad ? <><p className="keep" role="alert">{bad}</p><div className="row"><span className="grow" /><button className="pri" onClick={() => again(n + 1)}>Yeniden dene</button></div></> : !o ? <span className="dim">Neyin gideceğine bakılıyor…</span> : !o.files.length ? <span className="dim">Gönderilecek değişiklik yok.</span> : <>
      <p>{o.pr ? `Değişiklikler ${o.repo} deposundaki açık birleştirme isteğine eklenir.` : `Değişiklikler ${o.repo} deposunda yeni bir dala gider, ${o.base} dalı için birleştirme isteği (pull request) açılır. Birleştirmeyi sen yaparsın.`}</p>
      {o.risky.length > 0 && <p className="err">{`Gizli bilgi olabilir, bu yüzden gönderilmez: ${o.risky.join(', ')}`}</p>}
      {o.others.length > 0 && <p className="warn">{`Bu işten önce yapılmış ama GitHub’a gitmemiş ${o.others.length} Git kaydı da birlikte gider: ${o.others.slice(0, 4).join(' · ')}`}</p>}
      <label>Başlık<input value={t} maxLength={200} onChange={(e) => setT(e.target.value)} /></label>{!o.pr && <label>Açıklama<textarea rows={4} value={b} onChange={(e) => setB(e.target.value)} /></label>}
      <h6>{`Gidecek dosyalar (${o.files.length})`}</h6><div className="glist">{o.files.map((f) => <span key={f.path} className={o.risky.includes(f.path) ? 'err' : ''}><em>{f.path}</em><em className="add">+{f.add}</em><em className="del">−{f.del}</em></span>)}</div>
      <div className="row"><span className="grow" /><button disabled={busy} onClick={close}>Vazgeç</button><button className="pri" disabled={busy || !t.trim() || o.risky.length > 0} onClick={() => void go()}>{busy ? 'Gönderiliyor…' : 'Gönder'}</button></div></>}</div></div>
}
