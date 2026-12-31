import { useEffect, useState } from 'react'
import type { BoardDoc, Issue, Provider, Task } from '@shared/types'
import { boardOf } from '@shared/board'
import { baseOf } from '@shared/canvas'
import { Bot } from './Bot'
import { Check, ChevronDown, Plus, X } from './icons'
import { nameOf } from './names'
import { api, attempt, loadChat, menu, reveal, sure, toast, useS, why, type MenuItem } from './store'

const COLS: [Task['col'], string, string][] = [['todo', 'Yapılacak', 'Aşağıya bir görev yaz.'], ['run', 'Yapılıyor', 'Görevi bir yapay zekânın üstüne bırak.'], ['done', 'Bitti', 'Biten görevler buraya gelir.']]
/** Panoda dosya sürüklenmesiyle karışmasın diye görevin kendi türü var. */
const KIND = 'gorev'
const site = (e: React.MouseEvent, u: string) => { e.preventDefault(); e.stopPropagation(); void api.openExternal(u) }

const Form = ({ t, done, save }: { t?: Task; done: () => void; save: (title: string, text: string) => Promise<unknown> }) => {
  const [a, setA] = useState(t?.title ?? ''), [b, setB] = useState(t?.text ?? ''), [more, setMore] = useState(!!t)
  const go = async () => { if (!a.trim()) return; if ((await attempt(save(a, b).then(() => true)))) { setA(''); setB(''); if (t) done() } }
  return <div className="tform" onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') done(); if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && ((e.target as HTMLElement).tagName === 'INPUT' || e.ctrlKey)) { e.preventDefault(); void go() } }}>
    <input autoFocus aria-label="Görevin adı" placeholder="Ne yapılacak?" value={a} onChange={(e) => setA(e.target.value)} />
    {more ? <textarea aria-label="Ayrıntı" rows={4} placeholder="Ne zaman bitmiş sayılır, nereye bakılmalı?" value={b} onChange={(e) => setB(e.target.value)} /> : <button className="link" onClick={() => setMore(true)}>Ayrıntı ekle</button>}
    <div className="row"><span className="grow" /><button onClick={done}>Vazgeç</button><button className="pri" disabled={!a.trim()} onClick={() => void go()}>{t ? 'Kaydet' : 'Ekle'}</button></div></div>
}
const Issues = ({ path, have, close }: { path: string; have: Set<string>; close: () => void }) => {
  const [r, set] = useState<{ repo: string; list: Issue[] } | null>(null), [bad, setBad] = useState(''), [on, setOn] = useState<Set<string>>(new Set())
  useEffect(() => { void api.github.issues(path).then(set, (e) => setBad(why(e))) }, [path])
  const l = r?.list.filter((x) => !have.has(x.url)) ?? [], flip = (u: string) => setOn((s) => { const n = new Set(s); if (!n.delete(u)) n.add(u); return n })
  const add = async () => { const ok = await attempt(api.board.add(path, l.filter((x) => on.has(x.url)).map((x) => ({ title: x.title, text: x.text, issue: { no: x.no, url: x.url } })))); if (ok) { toast(`${ok.length} sorun kaydı panoya geldi`); close() } }
  return <div className="veil" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }} onPointerDown={(e) => { if (e.target === e.currentTarget) close() }}><div role="dialog" aria-modal="true" aria-label="GitHub sorun kayıtları" className="dialog wide issues"><div className="row"><b>GitHub sorun kayıtları</b>{r && <small>{r.repo}</small>}<span className="grow" /><button title="Kapat" autoFocus onClick={close}><X size={14} /></button></div>
    {bad ? <p className="keep">{bad}</p> : !r ? <span className="dim">Okunuyor…</span> : !l.length ? <span className="dim">{r.list.length ? 'Açık kayıtların hepsi panoda.' : 'Bu depoda açık kayıt yok.'}</span> : <div className="glist">{l.map((x) => <label key={x.url}><input type="checkbox" checked={on.has(x.url)} onChange={() => flip(x.url)} /><span><b>{x.title}</b><small>{[`${x.no} numara`, ...x.labels].join(' · ')}</small></span></label>)}</div>}
    {!!l.length && <div className="row"><small className="grow">Bu yazıları başkaları yazmış olabilir. Göreve dönüşünce yapay zekâ ayrı kopyada çalışır ve komutları önce sorar.</small><button className="pri" disabled={!on.size} onClick={() => void add()}>{on.size ? `${on.size} kayıt ekle` : 'Ekle'}</button></div>}</div></div>
}
export const Board = ({ path, v }: { path: string; v?: number }) => {
  const [d, set] = useState<BoardDoc | null>(null), [bad, setBad] = useState(''), [form, setForm] = useState<string | null>(null), [git, setGit] = useState(false), [drag, setDrag] = useState<string | null>(null), [over, setOver] = useState(''), stat = useS((s) => s.stat), chats = useS((s) => s.chats), provs = useS((s) => s.providers).filter((p) => p.found)
  useEffect(() => { let on = true; void api.vault.read(path).then((t) => { if (on) { set(boardOf(t)); setBad('') } }).catch((e) => on && setBad(why(e))); return () => { on = false } }, [path, v])
  const at = (d?.tasks ?? []).filter((t) => t.chat && stat[t.chat] === 'working').map((t) => t.chat!).join('|')
  useEffect(() => { for (const c of at.split('|')) if (c) loadChat(c) }, [at])
  if (bad) return <div className="empty">{bad}</div>; if (!d) return null
  const start = (id: string, p?: Provider) => void attempt(api.board.start(path, id, p))
  const put = (id: string, col: Task['col'], before?: string) => void attempt(api.board.move(path, id, col, before))
  const taken = (e: React.DragEvent) => e.dataTransfer.types.includes(KIND)
  const items = (t: Task): MenuItem[] => [
    ...(t.chat ? [{ label: 'Sohbeti aç', run: () => reveal(t.chat!) }] : []),
    ...provs.map((p) => ({ label: t.chat ? `${p.name} ile sürdür` : `${p.name} yapsın`, run: () => start(t.id, p.id) })), { sep: true, label: '' },
    ...COLS.filter(([c]) => c !== t.col).map(([c, l]) => ({ label: `Taşı: ${l}`, run: () => put(t.id, c) })), { label: 'Düzenle…', run: () => setForm(t.id) },
    ...(t.issue ? [{ label: 'GitHub’da aç', run: () => void api.openExternal(t.issue!.url) }] : []),
    { label: 'Sil', danger: true, run: () => sure(`“${t.title.slice(0, 60)}” silinsin mi?`, 'Sil', () => void attempt(api.board.remove(path, t.id)), t.chat ? 'Sohbeti kalır, yalnız kart silinir.' : undefined) }]
  const card = (t: Task) => {
    const st = t.chat ? stat[t.chat] : undefined, busy = st === 'working' || st === 'needs'
    return <article key={t.id} draggable className={`task ${drag === t.id ? 'gone' : ''} ${over === t.id ? 'over' : ''}`} onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData(KIND, t.id); e.dataTransfer.effectAllowed = 'move'; setDrag(t.id) }} onDragEnd={() => { setDrag(null); setOver('') }}
      onDragOver={(e) => { if (taken(e)) { e.preventDefault(); e.stopPropagation(); setOver(t.id) } }} onDrop={(e) => { const i = e.dataTransfer.getData(KIND); if (!i) return; e.preventDefault(); e.stopPropagation(); setOver(''); put(i, t.col, t.id) }} onContextMenu={(e) => menu(e, items(t))}>
      <header><b>{t.title}</b><button title="Seçenekler" aria-label={`${t.title} seçenekleri`} onClick={(e) => menu(e, items(t))}><ChevronDown size={14} /></button></header>
      {(t.note || t.text) && <p className={t.state === 'error' ? 'err' : ''}>{t.note || t.text}</p>}
      <footer>{busy ? <span className="st"><i className={`dot ${st}`} />{st === 'needs' ? 'Senden cevap bekliyor' : chats[t.chat!]?.wait ? 'Bilgisayar yoğun, sırada bekliyor' : 'Çalışıyor'}</span> : t.state === 'error' ? <span className="st err">Durdu</span> : t.col === 'done' ? <span className="st"><Check size={12} />Bitti</span> : null}
        {t.issue && <a href={t.issue.url} onClick={(e) => site(e, t.issue!.url)}>{`GitHub ${t.issue.no}`}</a>}{t.pr && <a href={t.pr} onClick={(e) => site(e, t.pr!)}>Gönderildi</a>}<span className="grow" />
        {t.chat ? <>{t.state === 'error' && !busy && <button onClick={() => start(t.id, t.provider)}>Yeniden dene</button>}{t.col === 'done' && t.issue && !busy && <button className="pri" onClick={() => useS.setState({ gonder: { chat: t.chat!, title: t.title, body: `Closes ${t.issue!.url}` } })}>{t.pr ? 'Güncelle…' : 'Gönder…'}</button>}<button onClick={() => reveal(t.chat!)} title={baseOf(t.chat)}>{t.provider && <Bot id={t.provider} size={13} />}Sohbet</button></>
          : <button onClick={(e) => menu(e, provs.map((p) => ({ label: `${p.name} yapsın`, run: () => start(t.id, p.id) })))} disabled={!provs.length}>Başlat</button>}</footer></article>
  }
  const n = (c: Task['col']) => d.tasks.filter((t) => t.col === c)
  return <div className="board">
    <div className="bbar"><div className="takers" role="group" aria-label="Yapay zekâlar">{provs.map((p) => <span key={p.id} title={`Görevi buraya bırak: ${p.name} yapsın`} className={over === 'p:' + p.id ? 'over' : drag ? 'hot' : ''} onDragOver={(e) => { if (taken(e)) { e.preventDefault(); setOver('p:' + p.id) } }} onDragLeave={() => setOver('')} onDrop={(e) => { const i = e.dataTransfer.getData(KIND); if (!i) return; e.preventDefault(); e.stopPropagation(); setOver(''); setDrag(null); start(i, p.id) }}><Bot id={p.id} size={16} />{nameOf(p.id)}</span>)}{!provs.length && <small>Kurulu yapay zekâ yok. Ayarlar’dan bağlayabilirsin.</small>}</div><span className="grow" />
      <label title="Her görev klasörün ayrı bir kopyasında yapılır; sonucu sen ana klasöre getirirsin. Aynı anda birkaç görev çalışacaksa aç."><input type="checkbox" checked={!!d.copy} onChange={(e) => void attempt(api.board.copies(path, e.target.checked))} />Ayrı kopyada</label><button onClick={() => setGit(true)}>GitHub’dan al…</button></div>
    <div className="cols">{COLS.map(([c, l, none]) => <section key={c} aria-label={l} className={over === c ? 'over' : ''} onDragOver={(e) => { if (taken(e)) { e.preventDefault(); setOver(c) } }} onDrop={(e) => { const i = e.dataTransfer.getData(KIND); if (!i) return; e.preventDefault(); e.stopPropagation(); setOver(''); put(i, c) }}>
      <h3>{l}<small>{n(c).length || ''}</small></h3><div className="tasks">{n(c).map((t) => (form === t.id ? <Form key={t.id} t={t} done={() => setForm(null)} save={(title, text) => api.board.edit(path, t.id, { title, text })} /> : card(t)))}{!n(c).length && form !== 'new' && <p className="dim">{none}</p>}
        {c === 'todo' && (form === 'new' ? <Form done={() => setForm(null)} save={(title, text) => api.board.add(path, [{ title, text }])} /> : <button className="addt" onClick={() => setForm('new')}><Plus size={14} />Görev ekle</button>)}</div></section>)}</div>
    {git && <Issues path={path} have={new Set(d.tasks.flatMap((t) => (t.issue ? [t.issue.url] : [])))} close={() => setGit(false)} />}
  </div>
}
