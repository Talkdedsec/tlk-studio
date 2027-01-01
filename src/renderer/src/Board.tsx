import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { BoardDoc, Issue, Provider, Task } from '@shared/types'
import { boardOf } from '@shared/board'
import { baseOf } from '@shared/canvas'
import { Bot } from './Bot'
import { Broken } from './Guard'
import { Check, ChevronDown, Plus, X } from './icons'
import { nameOf } from './names'
import { api, attempt, loadChat, menu, reveal, sure, toast, useS, why, type MenuItem } from './store'

const COLS: [Task['col'], string, string][] = [['todo', 'Yapılacak', 'Aşağıya bir görev yaz.'], ['run', 'Yapılıyor', 'Görevi bir yapay zekânın üstüne bırak.'], ['done', 'Bitti', 'Biten görevler buraya gelir.']]
/** Panoda dosya sürüklenmesiyle karışmasın diye görevin kendi türü var. */
const KIND = 'gorev'
const site = (e: React.MouseEvent, u: string) => { e.preventDefault(); e.stopPropagation(); void api.openExternal(u) }

/** Yarım kalan yazı, form ya da sekme kapansa da durur; Vazgeç siler. */
const drafts = new Map<string, [string, string]>()
const Form = ({ t, path, done, save }: { t?: Task; path: string; done: () => void; save: (title: string, text: string) => Promise<unknown> }) => {
  const key = t ? `${path}|${t.id}` : path, old = drafts.get(key), [a, setA] = useState(old?.[0] ?? t?.title ?? ''), [b, setB] = useState(old?.[1] ?? t?.text ?? ''), [more, setMore] = useState(!!t || !!old?.[1]), name = useRef<HTMLInputElement>(null), busy = useRef(false)
  useEffect(() => { if (t ? a !== t.title || b !== (t.text ?? '') : a || b) drafts.set(key, [a, b]); else drafts.delete(key) }, [a, b])
  const go = async () => { if (!a.trim() || busy.current) return; busy.current = true; const ok = await attempt(save(a, b).then(() => true)); busy.current = false; if (ok) { drafts.delete(key); if (t) return done(); setA(''); setB(''); name.current?.focus() } }
  return <div className="tform" onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') done(); if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && ((e.target as HTMLElement).tagName === 'INPUT' || e.ctrlKey)) { e.preventDefault(); void go() } }}>
    <input autoFocus ref={name} aria-label="Görevin adı" placeholder="Ne yapılacak?" value={a} onChange={(e) => setA(e.target.value)} />
    {more ? <textarea aria-label="Ayrıntı" rows={4} placeholder="Ne zaman bitmiş sayılır, nereye bakılmalı?" value={b} onChange={(e) => setB(e.target.value)} /> : <button className="link" onClick={() => setMore(true)}>Ayrıntı ekle</button>}
    <div className="row"><span className="grow" /><button onClick={() => { drafts.delete(key); done() }}>Vazgeç</button><button className="pri" disabled={!a.trim()} onClick={() => void go()}>{t ? 'Kaydet' : 'Ekle'}</button></div></div>
}
const Issues = ({ path, have, close }: { path: string; have: Set<string>; close: () => void }) => {
  const [r, set] = useState<{ repo: string; list: Issue[] } | null>(null), [bad, setBad] = useState(''), [on, setOn] = useState<Set<string>>(new Set()), [busy, setBusy] = useState(false)
  const load = () => { setBad(''); void api.github.issues(path).then(set, (e) => setBad(why(e))) }; useEffect(load, [path])
  const l = r?.list.filter((x) => !have.has(x.url)) ?? [], flip = (u: string) => setOn((s) => { const n = new Set(s); if (!n.delete(u)) n.add(u); return n })
  const add = async () => { setBusy(true); const ok = await attempt(api.board.add(path, l.filter((x) => on.has(x.url)).map((x) => ({ title: x.title, text: x.text, issue: { no: x.no, url: x.url } })))); setBusy(false); if (ok) { toast(`${ok.length} sorun kaydı panoya geldi`); close() } }
  return <div className="veil" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }} onPointerDown={(e) => { if (e.target === e.currentTarget) close() }}><div role="dialog" aria-modal="true" aria-label="GitHub sorun kayıtları" className="dialog wide issues"><div className="row"><b>GitHub sorun kayıtları</b>{r && <small>{r.repo}</small>}<span className="grow" />{l.length > 1 && <button onClick={() => setOn(new Set(l.every((x) => on.has(x.url)) ? [] : l.map((x) => x.url)))}>{l.every((x) => on.has(x.url)) ? 'Seçimi kaldır' : 'Tümünü seç'}</button>}<button title="Kapat" autoFocus onClick={close}><X size={14} /></button></div>
    {bad ? <div className="row"><p className="keep grow">{bad}</p><button onClick={load}>Yeniden dene</button></div> : !r ? <span className="dim">Okunuyor…</span> : !l.length ? <span className="dim">{r.list.length ? 'Açık kayıtların hepsi panoda.' : 'Bu depoda açık kayıt yok.'}</span> : <div className="glist">{l.map((x) => <label key={x.url}><input type="checkbox" checked={on.has(x.url)} onChange={() => flip(x.url)} /><span><b>{x.title}</b><small>{[`${x.no} numara`, ...x.labels].join(' · ')}</small></span></label>)}</div>}
    {!!l.length && <div className="row"><small className="grow">Bu yazıları başkaları yazmış olabilir. Göreve dönüşünce yapay zekâ ayrı kopyada çalışır ve komutları önce sorar.</small><button className="pri" disabled={!on.size || busy} onClick={() => void add()}>{on.size ? `${on.size} kayıt ekle` : 'Ekle'}</button></div>}</div></div>
}
export const Board = ({ path, v }: { path: string; v?: number }) => {
  const [d, set] = useState<BoardDoc | null>(null), [bad, setBad] = useState(''), [form, setForm] = useState<string | null>(null), [git, setGit] = useState(false), [drag, setDrag] = useState<string | null>(null), [over, setOver] = useState(''), [again, setAgain] = useState(0), [soon, setSoon] = useState<string[]>([]), box = useRef<HTMLDivElement>(null), stat = useS((s) => s.stat), chats = useS((s) => s.chats), provs = useS((s) => s.providers).filter((p) => p.found)
  useEffect(() => { let on = true; void api.vault.read(path).then((t) => { if (on) { set(boardOf(t)); setBad('') } }).catch((e) => on && setBad(why(e))); return () => { on = false } }, [path, v, again])
  /** Klavyeyle taşınan kart yer değiştirince odağı kaybetmez. */
  const now = useRef(d), hold = useRef(''); now.current = d
  useLayoutEffect(() => {
    const e = hold.current ? box.current?.querySelector<HTMLElement>(`[data-task="${hold.current}"]`) : null; hold.current = ''; if (!e) return
    // Odak tuvali kaydırmasın; yalnız sütun kayar.
    e.focus({ preventScroll: true }); const l = e.closest<HTMLElement>('.tasks'); if (!l) return
    const a = e.getBoundingClientRect(), b = l.getBoundingClientRect(), z = b.height / l.offsetHeight || 1; if (a.top < b.top) l.scrollTop += (a.top - b.top) / z; else if (a.bottom > b.bottom) l.scrollTop += (a.bottom - b.bottom) / z
  }, [d])
  const at = (d?.tasks ?? []).filter((t) => t.chat && stat[t.chat] === 'working').map((t) => t.chat!).join('|')
  useEffect(() => { for (const c of at.split('|')) if (c) loadChat(c) }, [at])
  if (bad) return <Broken path={path} why={bad} retry={() => setAgain(again + 1)} />; if (!d) return <div className="empty">Açılıyor…</div>
  /** Form ya da pencere kapanınca odak açıldığı düğmeye döner. */
  const back = (q: string) => requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(q)?.focus()), shut = () => { back(form === 'new' ? '.addt' : `[data-task="${form}"] header button`); setForm(null) }
  // Klasör kopyalanırken başlatmak birkaç saniye sürebilir; kart bunu söyler, ikinci basış boşa gider.
  const start = (id: string, p?: Provider) => { if (soon.includes(id)) return; setSoon((l) => [...l, id]); void attempt(api.board.start(path, id, p).then(async () => set(boardOf(await api.vault.read(path))))).finally(() => setSoon((l) => l.filter((x) => x !== id))) }
  const put = (id: string, col: Task['col'], before?: string) => void attempt(api.board.move(path, id, col, before))
  const peers = (t: Task) => (now.current?.tasks ?? []).filter((x) => x.col === t.col)
  /** Kartı kendi sütununda bir yukarı ya da bir aşağı alır. */
  const shift = (t: Task, up: boolean) => { const l = peers(t), k = l.findIndex((x) => x.id === t.id), to = k + (up ? -1 : 1); if (k < 0 || !l[to]) return; hold.current = t.id; void attempt(api.board.move(path, t.id, t.col, l[up ? to : to + 1]?.id).catch((e) => { hold.current = ''; throw e })) }
  const drop = (t: Task) => void attempt(api.board.remove(path, t.id)).then((k) => { if (k) toast(`“${t.title.slice(0, 60)}” silindi`, { label: 'Geri al', run: () => void attempt(api.board.restore(k)) }) })
  const taken = (e: React.DragEvent) => e.dataTransfer.types.includes(KIND)
  const live = (t: Task) => soon.includes(t.id) || (!!t.chat && (stat[t.chat] === 'working' || stat[t.chat] === 'needs'))
  const items = (t: Task): MenuItem[] => [
    ...(t.chat ? [{ label: 'Sohbeti aç', run: () => reveal(t.chat!) }] : []),
    ...provs.map((p) => ({ bot: p.id, off: live(t), label: t.chat ? `${p.name} ile sürdür` : `${p.name} yapsın`, run: () => start(t.id, p.id) })), { sep: true, label: '' },
    ...COLS.filter(([c]) => c !== t.col).map(([c, l]) => ({ label: `Taşı: ${l}`, off: live(t), run: () => put(t.id, c) })),
    { label: 'Yukarı taşı', hint: 'Alt+↑', off: peers(t)[0]?.id === t.id, run: () => shift(t, true) }, { label: 'Aşağı taşı', hint: 'Alt+↓', off: peers(t).at(-1)?.id === t.id, run: () => shift(t, false) }, { label: 'Düzenle…', run: () => setForm(t.id) },
    ...(t.issue ? [{ label: 'GitHub’da aç', run: () => void api.openExternal(t.issue!.url) }] : []),
    { label: 'Sil', danger: true, off: live(t), run: () => sure(`“${t.title.slice(0, 60)}” silinsin mi?`, 'Sil', () => drop(t), t.chat ? 'Sohbeti kalır, yalnız kart silinir.' : undefined) }]
  const card = (t: Task) => {
    const st = t.chat ? stat[t.chat] : undefined, busy = st === 'working' || st === 'needs', wait = soon.includes(t.id), more = t.note || t.text
    return <article key={t.id} data-task={t.id} tabIndex={0} aria-label={t.title} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" draggable onKeyDown={(e) => { if (e.target === e.currentTarget && !e.altKey && !e.ctrlKey && !e.metaKey && /^(Delete|Backspace|F2|Arrow(Up|Down|Left|Right))$/.test(e.key)) return e.stopPropagation(); if (!e.altKey || e.shiftKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return; e.preventDefault(); e.stopPropagation(); shift(t, e.key === 'ArrowUp') }} onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest('button,a')) setForm(t.id) }} className={`task ${drag === t.id ? 'gone' : ''} ${over === t.id ? 'over' : ''}`} onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData(KIND, t.id); e.dataTransfer.effectAllowed = 'move'; setDrag(t.id) }} onDragEnd={() => { setDrag(null); setOver('') }}
      onDragOver={(e) => { if (taken(e)) { e.preventDefault(); e.stopPropagation(); setOver(t.id) } }} onDrop={(e) => { const i = e.dataTransfer.getData(KIND); if (!i) return; e.preventDefault(); e.stopPropagation(); setOver(''); put(i, t.col, t.id) }} onContextMenu={(e) => menu(e, items(t))}>
      <header><b>{t.title}</b><button title="Seçenekler" aria-label={`${t.title} seçenekleri`} onClick={(e) => menu(e, items(t))}><ChevronDown size={14} /></button></header>
      {more && <p title={more.length > 90 ? more.slice(0, 600) : undefined} className={t.state === 'error' ? 'err' : ''}>{more}</p>}
      <footer>{wait && !busy ? <span className="st">Başlatılıyor…</span> : busy ? <span className="st"><i className={`dot ${st}`} />{st === 'needs' ? 'Senden cevap bekliyor' : chats[t.chat!]?.wait ? 'Bilgisayar yoğun, sırada bekliyor' : 'Çalışıyor'}</span> : t.state === 'error' ? <span className="st err">Durdu</span> : t.col === 'done' ? <span className="st"><Check size={12} />Bitti</span> : null}
        {t.issue && <a href={t.issue.url} onClick={(e) => site(e, t.issue!.url)}>{`GitHub ${t.issue.no}`}</a>}{t.pr && <a href={t.pr} onClick={(e) => site(e, t.pr!)}>Gönderildi</a>}<span className="grow" />
        {t.chat ? <>{t.state === 'error' && !busy && !wait && <button onClick={() => start(t.id, t.provider)}>Yeniden dene</button>}{t.col === 'done' && t.issue && !busy && <button className="pri" onClick={() => useS.setState({ gonder: { chat: t.chat!, title: t.title, body: `Closes ${t.issue!.url}` } })}>{t.pr ? 'Güncelle…' : 'Gönder…'}</button>}<button onClick={() => reveal(t.chat!)} title={baseOf(t.chat)}>{t.provider && <Bot id={t.provider} size={13} />}Sohbet</button></>
          : <button onClick={(e) => menu(e, provs.map((p) => ({ bot: p.id, label: `${p.name} yapsın`, run: () => start(t.id, p.id) })))} aria-haspopup="menu" disabled={!provs.length || wait}>Başlat</button>}</footer></article>
  }
  const n = (c: Task['col']) => d.tasks.filter((t) => t.col === c)
  return <div className="board" ref={box}>
    <div className="bbar"><div className="takers" role="group" aria-label="Yapay zekâlar">{provs.map((p) => <span key={p.id} title={`Görevi buraya bırak: ${p.name} yapsın`} className={over === 'p:' + p.id ? 'over' : drag ? 'hot' : ''} onDragOver={(e) => { if (taken(e)) { e.preventDefault(); setOver('p:' + p.id) } }} onDragLeave={() => setOver('')} onDrop={(e) => { const i = e.dataTransfer.getData(KIND); if (!i) return; e.preventDefault(); e.stopPropagation(); setOver(''); setDrag(null); start(i, p.id) }}><Bot id={p.id} size={16} />{nameOf(p.id)}</span>)}{!provs.length && <small>Kurulu yapay zekâ yok. Ayarlar’dan bağlayabilirsin.</small>}</div><span className="grow" />
      <label title="Her görev klasörün ayrı bir kopyasında yapılır; sonucu sen ana klasöre getirirsin. Aynı anda birkaç görev çalışacaksa aç."><input type="checkbox" checked={!!d.copy} onChange={(e) => void attempt(api.board.copies(path, e.target.checked))} />Ayrı kopyada</label><button data-git="" onClick={() => setGit(true)}>GitHub’dan al…</button></div>
    <div className="cols">{COLS.map(([c, l, none]) => <section key={c} aria-label={l} className={over === c ? 'over' : ''} onDragOver={(e) => { if (taken(e)) { e.preventDefault(); setOver(c) } }} onDrop={(e) => { const i = e.dataTransfer.getData(KIND); if (!i) return; e.preventDefault(); e.stopPropagation(); setOver(''); put(i, c) }}>
      <h3>{l}<small>{n(c).length || ''}</small></h3><div className="tasks">{n(c).map((t) => (form === t.id ? <Form key={t.id} t={t} path={path} done={shut} save={(title, text) => api.board.edit(path, t.id, { title, text })} /> : card(t)))}{!n(c).length && form !== 'new' && <p className="dim">{none}</p>}
        {c === 'todo' && (form === 'new' ? <Form path={path} done={shut} save={(title, text) => api.board.add(path, [{ title, text }])} /> : <button className="addt" onClick={() => setForm('new')}><Plus size={14} />Görev ekle</button>)}</div></section>)}</div>
    {git && <Issues path={path} have={new Set(d.tasks.flatMap((t) => (t.issue ? [t.issue.url] : [])))} close={() => { setGit(false); back('[data-git]') }} />}
  </div>
}
