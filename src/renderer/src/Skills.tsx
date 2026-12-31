import { useEffect, useState } from 'react'
import type { Skill } from '@shared/types'
import { api, attempt, toast, useS } from './store'
let had: { k: string; p: Promise<Skill[]> } | undefined
/** Bütün yazı kutuları aynı listeyi paylaşır. */
export const useSkills = () => { const on = useS((s) => s.settings.skills), n = useS((s) => s.skillsN), [l, setL] = useState<Skill[]>([]); useEffect(() => { const k = n + '|' + (on ?? []).join('|'); if (had?.k !== k) had = { k, p: api.skills.list().catch(() => []) }; let up = true; void had.p.then((x) => { if (up && x.length) setL(x); else if (up) setL((o) => (o.length ? [] : o)) }); return () => { up = false } }, [on, n]); return l }
const again = () => useS.setState((s) => ({ skillsN: s.skillsN + 1 }))
export const Skills = () => {
  const l = useSkills(), on = useS((s) => s.settings.skills) ?? [], [src, setSrc] = useState<{ id: string; name: string; count: number }[]>([]), [f, setF] = useState<{ name: string; text: string; old?: boolean } | null>(null)
  useEffect(() => { void attempt(api.skills.sources()).then((x) => x && setSrc(x)) }, [on])
  const put = (s?: { skills?: string[] }) => { if (s) useS.setState((q) => ({ settings: { ...q.settings, skills: s.skills } })); again() }
  return <><p className="dim">Beceri, ileti kutusunda <b>/</b> yazıp seçtiğin hazır talimattır. Hangi yapay zekâyla konuşursan konuş çalışır.</p>
    {l.map((s) => <div key={s.id} className="set"><div><b>/{s.name}</b><small>{s.description || 'Açıklama yok'} · {s.source}</small></div>{s.source === 'TLK Studio' && <div className="row"><button onClick={() => void attempt(api.skills.read(s.id)).then((text) => text !== undefined && setF({ name: s.name, text, old: true }))}>Düzenle</button><button className="danger" onClick={() => void attempt(api.skills.remove(s.id)).then(again)}>Sil</button></div>}</div>)}
    {f ? <div className="form"><input autoFocus={!f.old} disabled={f.old} placeholder="Ad (örnek: haftalık-özet)" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /><textarea rows={9} placeholder="Yapay zekâ bu beceriyle ne yapsın?" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} /><div className="row"><span className="grow" /><button onClick={() => setF(null)}>Vazgeç</button><button className="pri" onClick={() => void api.skills.save(f.name, f.text).then(() => { setF(null); again() }, (e) => toast(String(e.message).replace(/^.*?Error: /, '')))}>Kaydet</button></div></div>
      : <div className="row"><button onClick={() => setF({ name: '', text: '' })}>Yeni beceri…</button><button onClick={() => void attempt(api.skills.import()).then((n) => { if (n) toast(`${n} beceri eklendi`); again() })}>Dosyadan ekle…</button><button onClick={() => void attempt(api.skills.folder()).then(() => again())}>Klasör bağla…</button></div>}
    {src.length > 0 && <><h3>Diğer programlardaki beceriler</h3><p className="dim">Eklediğin klasördeki dosyalar yalnız okunur, içine bir şey yazılmaz.</p>{src.map((s) => <div key={s.id} className="set"><div><b>{s.name}</b><small>{s.count} beceri</small></div><input type="checkbox" title="Kullan" checked={on.includes(s.id)} onChange={(e) => void attempt(api.skills.toggle(s.id, e.target.checked)).then(put)} /></div>)}</>}</>
}
