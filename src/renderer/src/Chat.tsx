import { Missing } from './Install'
import { LOC, dec, pct } from '@shared/lang'
import { Bot as Logo } from './Bot'
import { Mark } from './Pixel'
/** Gece yarısından sonra karakter uyur. */
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Code } from './Code'
import { remarkMark } from './highlight'
import Markdown from 'react-markdown'
import { Pop } from './Pop'
import remarkGfm from 'remark-gfm'
import { ArrowUp, Bot, Check, ChevronDown, ChevronRight, Clock, Copy, Eye, FileText, Gauge, GitBranch, Globe, Lock, LockOpen, Pencil, Plus, Redo2, Search, ShieldQuestion, Sparkles, Square, Terminal, Undo2, X } from './icons'
import type { Ask, ChatState, FileRow, Limit, Message, Permission, Step } from '@shared/types'
import { baseOf, dirOf, fold, plainUrl, titleFor } from '@shared/canvas'
import { Broken } from './Guard'
import { api, attempt, pickCwd, draft, drafts, fillChat, get, holdChat, menu, loadChat, olderChat, loadModels, make, movers, openTab, patchSettings, prefsAt, prompt, refresh, renameFile, sameKey, sure, toast, useS, type MenuItem } from './store'

import { LaterBox } from './Extras'
import { VoiceButton } from './Voice'
import { readable } from '@shared/tools'
import { askTo, nameOf } from './names'
import { looksPath, openPath, pathMenu } from './Files'
import { DISK, fileMenu, mention, menuAt, refOf, vaultMenu } from './Disk'
import { useSkills } from './Skills'

const PERM: Record<Permission, [string, string]> = { full: ['Sınırsız', 'Sormadan dosya değiştirir, komut çalıştırır'], auto: ['Oto', 'Neyin sorulacağına Claude karar verir'], edits: ['Düzenleyebilir', 'Klasöründe dosya değiştirir, gerisini sorar'], ask: ['Önce sor', 'Dosya değiştirmeden ve komut çalıştırmadan önce sorar'], read: ['Salt okunur', 'Okur ve planlar, hiçbir şeyi değiştirmez'] }
const permsOf = (p: string) => (Object.keys(PERM) as Permission[]).filter((k) => k !== 'auto' || p === 'claude')
const ICON = { read: FileText, edit: Pencil, run: Terminal, search: Search, web: Globe, think: Sparkles, agent: Bot, other: Check }
const VERB = { read: 'Okuyor', edit: 'Düzenliyor', run: 'Çalıştırıyor', search: 'Arıyor', web: 'Web’de arıyor', think: 'Düşünüyor', agent: 'Alt görev', other: 'Çalışıyor' }
const COUNT: Record<Step['kind'], (n: number) => string> = { read: (n) => `${n} okuma`, edit: (n) => `${n} düzenleme`, run: (n) => `${n} komut`, search: (n) => `${n} arama`, web: (n) => `${n} web`, think: (n) => `${n} düşünme`, agent: (n) => `${n} alt görev`, other: (n) => `${n} adım` }
const DID = { read: 'Okudu', edit: 'Düzenledi', run: 'Çalıştırdı', search: 'Aradı', web: 'Web’de aradı', think: 'Düşündü', agent: 'Yardımcı kullandı', other: 'Yaptı' }
const tick = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` }
const dur = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? `${s} sn` : `${Math.floor(s / 60)} dk ${String(s % 60).padStart(2, '0')} sn` }
const clock = (t: number) => new Date(t).toLocaleString(LOC, { ...(new Date(t).toDateString() === new Date().toDateString() ? {} : { day: 'numeric', month: 'short' }), hour: '2-digit', minute: '2-digit' })
/** Kabuk yolu ve sarmalayıcısı atılır, asıl komut kalır. */
const bare = (t: string) => { const m = /^"?[^"\n]*?(?:pwsh|powershell|bash|cmd|sh)(?:\.exe)?"?\s+(?:-\w+\s+)*?(?:-Command|-lc|-c|\/c)\s+([\s\S]+)$/i.exec(t); return m ? m[1].trim().replace(/^(['"])([\s\S]*)\1$/, '$2') : t }
const short = (t: string, s = readable(bare(t)).replace(/^(File|Read|Write|Edit) \/?(?=[A-Za-z]:)/, '')) => (/^[A-Za-z]:[\\/]|^\//.test(s) ? s.split(/[\\/]/).slice(-2).join('/') : s)
const copy = (t: string) => void api.copy(t).then(() => toast('Kopyalandı'))
const textOf = (m?: Message) => m?.parts.filter((p) => p.t === 'text').map((p) => p.text).join('\n\n').trim() ?? ''
/** Çift tıklama aynı işi iki kez yapmasın. */
const doing = new Set<string>()
const once = async (k: string, f: () => Promise<unknown>) => { if (doing.has(k)) return; doing.add(k); try { await f() } finally { setTimeout(() => doing.delete(k), 400) } }
/** Turu geri almadan önce hep aynı onay sorulur. */
const undoAsk = (path: string, m: Message, show?: () => void) => { const u = m.undo!; return u.shared ? (show?.(), toast(`${u.shared.join(', ')} aynı anda çalıştı. Dosyaları tek tek geri al.`)) : sure(u.undone ? 'Değişiklikler yeniden uygulansın mı?' : 'Bu turun değişiklikleri geri alınsın mı?', u.undone ? 'Uygula' : 'Geri al', () => void attempt(api.chat.undo(path, m.id)).then((t) => t && toast(t)), u.files.slice(0, 8).map((f) => `${f.path}  +${f.add} −${f.del}`).join('\n') + (u.files.length > 8 ? `\n… ve ${u.files.length - 8} dosya daha` : '')) }

/** Akan metni bitmiş paragraflardan böler; her kelimede bütün cevap yeniden çözülmez. */
const pieces = (t: string) => { const out: string[] = []; let from = 0, at = 0, fence = false; for (const line of t.split('\n')) { if (/^\s*(```|~~~)/.test(line)) fence = !fence; at += line.length + 1; if (!fence && !line.trim() && at - from > 900 && /^[^\s\-*+\d|>]/.test(t.slice(at, at + 1))) { out.push(t.slice(from, at)); from = at } } out.push(t.slice(from)); return out }
const Live = ({ text, of }: { text: string; of: string }) => <>{pieces(text).map((p, i) => <Md key={i} text={p} of={of} />)}</>
const Md = memo(({ text, of }: { text: string; of: string }) => (
  <div className="md" dir="auto"><Markdown remarkPlugins={[remarkGfm, remarkMark]} components={{
    a: ({ href, children }) => <a href={href} onClick={(e) => { e.preventDefault(); if (href && /^(https?|mailto):/.test(href)) void api.openExternal(href); else if (href) void openPath(of, plainUrl(href)) }} onContextMenu={(e) => { if (href && !/^\w+:/.test(href)) pathMenu(e, of, plainUrl(href)) }}>{children}</a>,
    code: ({ children, className }) => { const s = typeof children === 'string' ? children : ''; return !className && looksPath(s) ? <code className="goto" role="button" tabIndex={0} title="Dosyayı aç (sağ tık: diğer işlemler)" onContextMenu={(e) => pathMenu(e, of, s)} onClick={() => void openPath(of, s)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void openPath(of, s) } }}>{children}</code> : <Code text={String(children)} lang={/language-([\w+#-]+)/.exec(className ?? '')?.[1]} /> },
    img: ({ alt }) => <span className="dim">[{alt || 'resim'}]</span>,
    pre: ({ children, node }) => <div className="code"><button title="Kopyala" onClick={() => copy((node?.children[0] as any)?.children?.[0]?.value ?? '')}><Copy size={12} /></button><pre>{children}</pre></div>
  }}>{text}</Markdown></div>
))
const StepRow = ({ s }: { s: Step }) => {
  const [on, set] = useState(false), I = ICON[s.kind] ?? Check, more = !!(s.input || s.output), took = s.ts && s.end ? s.end - s.ts : 0
  if (s.kind === 'think' && s.output) return <div className={`step think ${s.status}`}><button aria-expanded={on} onClick={() => set(!on)}><I size={12} /><span>{on ? 'Düşünce' : s.output.replace(/[*#`]/g, '').trim().split('\n')[0]}</span>{took >= 1000 && <small>{dur(took)}</small>}<i /></button>{on && <p className="thought" dir="auto">{s.output.trim()}</p>}</div>
  return <div className={`step ${s.status} ${s.of ? 'sub' : ''}`}><button title={s.title.slice(0, 400)} aria-expanded={more ? on : undefined} onClick={() => more && set(!on)} disabled={!more}><I size={12} /><span>{short(s.title)}</span>{!!(s.add || s.del) && <small><em className="add">+{s.add}</em> <em className="del">−{s.del}</em></small>}{took >= 1000 && <small>{dur(took)}</small>}<i /></button>{on && <div className="io">{s.input && <pre>{s.input}</pre>}{s.output && <pre className="out">{s.output}</pre>}</div>}</div>
}
const Tick = ({ from }: { from: number }) => { const [, r] = useState(0); useEffect(() => { const t = setInterval(() => r((x) => x + 1), 1000); return () => clearInterval(t) }, []); return <>{tick(Date.now() - from)}</> }

const Since = ({ from }: { from: number }) => { const [, r] = useState(0); useEffect(() => { const t = setInterval(() => r((x) => x + 1), 15000); return () => clearInterval(t) }, []); return <>{Math.max(1, Math.round((Date.now() - from) / 6e4))} dakikadır</> }
const pic = (p: string) => `atolye://kasa/${p.split('/').map(encodeURIComponent).join('/')}`
const quoted = (t: string) => { const root = get().settings.vault.replace(/\\/g, '/') + '/'; return [...t.matchAll(/"([^"\n]+\.(?:png|jpe?g|gif|webp|svg))"/gi)].map((m) => m[1].replace(/\\/g, '/')).filter((p) => p.startsWith(root)).map((p) => p.slice(root.length)) }
const Pics = ({ list, drop, src = pic, of }: { of?: string; list: string[]; drop?: (p: string) => void; src?: (p: string) => string }) => (list.length ? <div className={`pics ${src === pic ? '' : 'said'}`}>{list.map((p) => <span key={p}><img src={src(p)} loading="lazy" alt={baseOf(p)} title={src === pic ? 'Büyüt' : p} onContextMenu={(e) => { if (src === pic) menu(e, [{ label: 'Büyüt', run: () => useS.setState({ zoom: src(p), zooms: list.map(src) }) }, ...vaultMenu(p)]); else if (of) menuAt(e, fileMenu({ of, path: p }, { by: of })) }} onClick={() => useS.setState({ zoom: src(p), zooms: list.map(src) })} />{drop && <button title="Çıkar" onClick={() => drop(p)}><X size={10} /></button>}</span>)}</div> : null)
/** Cevapta adı geçen resimler: önce adları toplanır, var olanlar cevabın altında gösterilir. */
const NAMED = /!?\[[^\]\n]*\]\(<?([^)\n>]+\.(?:png|jpe?g|gif|webp|svg|avif))>?\)|[`"“]([^`"”\n]+\.(?:png|jpe?g|gif|webp|svg|avif))[`"”]|(?:^|[\s(])((?:[A-Za-z]:[\\/]|\.{0,2}\/)?[\w\-./\\]+\.(?:png|jpe?g|gif|webp|svg|avif))(?=$|[\s),.;:])/gim
export const picsIn = (t: string) => [...new Set([...t.matchAll(NAMED)].map((m) => { const p = (m[1] ?? m[2] ?? m[3]).trim(); try { return m[1] ? decodeURIComponent(p) : p } catch { return p } }).filter((p) => !/^(https?|data|blob):/i.test(p)).map((p) => p.replace(/^file:\/\/\/?/i, '')))]
const Said = memo(({ text, path }: { text: string; path: string }) => {
  const [l, set] = useState<string[]>([]), names = picsIn(text).join('\n')
  useEffect(() => { let on = true; if (names) void api.files.pictures(path, names.split('\n')).then((x) => { if (on) set(x) }, () => {}); return () => { on = false } }, [names, path])
  return <Pics of={path} list={l} src={(p) => `atolye://sohbet/${encodeURIComponent(path)}/${encodeURIComponent(p)}`} />
})
const when = (t: number) => new Date(t).toLocaleString(LOC, { ...(t - Date.now() > 72e6 ? { weekday: 'long' } : {}), hour: '2-digit', minute: '2-digit' })
/** Kullanım hakkı dolunca: yenilenince gönder ya da başka hesap veya yapay zekâyla sürdür. */
const LimitCard = ({ m, path }: { m: Message; path: string }) => {
  const doc = useS((s) => s.chats[path]?.doc), provs = useS((s) => s.providers), s = useS((x) => x.settings), p = doc?.provider, at = m.limit!.resets, go = (how: Parameters<typeof api.chat.again>[2], done?: string) => void attempt(api.chat.again(path, m.id, how).then(() => { if (done) toast(done) }))
  if (!doc) return null
  if (doc.messages.at(-1)?.id !== m.id) return <div className="dim">Kullanım hakkı dolduğu için yarıda kaldı</div>
  const now = s.account?.[p!], accts = [...(now ? [{ id: null, name: 'Ana hesap' }] : []), ...(s.accounts ?? []).filter((a) => a.provider === p && a.id !== now)], set = doc.later?.some((x) => x.of === m.id)
  return <div className="ask limit" title={m.error}><b>{nameOf(p!)} kullanım hakkı doldu</b><small>{at ? `${when(at)} yenilenir.` : 'Ne zaman yenileneceği bildirilmedi.'}</small><div className="row wrap">
    {at && at > Date.now() && <button className="pri" disabled={!!set} onClick={() => go({ at }, 'Hak yenilenince kendiliğinden sürecek')}>{set ? 'Sırada bekliyor' : 'Yenilenince sürdür'}</button>}
    {accts.map((a) => <button key={a.id ?? 'ana'} onClick={() => go({ account: a.id })}>{a.name} ile sürdür</button>)}
    {provs.filter((x) => x.found && x.id !== p).slice(0, 4).map((x) => <button key={x.id} onClick={() => go({ provider: x.id })}><Logo id={x.id} size={14} />{x.name} ile sürdür</button>)}</div></div>
}
/** Yazı kutusunun üstünde kısa kullanım özeti (/kullanım). */
const Quota = ({ c, close }: { c: ChatState; close: () => void }) => {
  const [l, set] = useState<Limit[] | null>(null), [all, setAll] = useState(c.doc.messages); useEffect(() => { void api.usage.limits().then(set, () => set([])); if (c.more) void api.chat.open(c.path, true).then((x) => setAll(x.doc.messages), () => {}) }, [])
  const mine = l?.filter((x) => (c.doc.provider === 'claude' ? x.name.startsWith('Claude') : c.doc.provider === 'codex' && !x.name.startsWith('Claude'))), tok = all.reduce((a, m) => a + (m.tokens ?? 0), 0), n = all.filter((m) => m.role === 'assistant').length
  return <Pop end><h6>{nameOf(c.doc.provider)}</h6>{!l ? <small>Okunuyor…</small> : mine?.length ? mine.map((x) => <div key={x.name + x.mins} className="meter"><span>{x.mins ? (x.mins >= 1440 ? `${Math.round(x.mins / 1440)} günlük` : `${Math.round(x.mins / 60)} saatlik`) : x.name}</span><i><em style={{ width: `${Math.min(100, x.used)}%` }} /></i><small>{pct(Math.round(x.used))}{x.resets ? ` · ${when(x.resets)}` : ''}</small></div>) : <small>{c.doc.provider === 'claude' ? 'Claude kalan hakkı ancak cevap verirken bildiriyor.' : 'Bu yapay zekâ kalan hakkını bildirmiyor.'}</small>}
    <small>{`Bu sohbette ${n} cevap`}{tok ? `, ${tok.toLocaleString(LOC)} token` : ''}.</small><div className="row"><button onClick={() => { close(); prefsAt('usage') }}>Ayrıntılı kullanım</button><span className="grow" /><button onClick={close}>Kapat</button></div></Pop>
}
/** Süre, token ve saat satırı; açılacak dosya listesi yoksa düğme gibi görünmez. */
const Meta = (p: React.ButtonHTMLAttributes<HTMLButtonElement>) => (p.onClick ? <button className="plain" {...p} /> : <span className="plain">{p.children}</span>)
const Turn = memo(({ m, path }: { m: Message; path: string }) => {
  const [open, setOpen] = useState(false), [files, setFiles] = useState(false), [many, setMany] = useState(20)
  if (m.role === 'note') return <div className="rule"><span>{m.parts[0]?.t === 'text' ? m.parts[0].text : ''}</span>{m.back && <button onClick={() => void attempt(api.chat.back(path, m.id))}>Önceki konuşmaya dön</button>}</div>
  if (m.role === 'user') return <div className="me"><div>{m.skills?.map((k) => <em key={k} className="skill">/{k}</em>)}{m.parts.map((p, i) => (p.t === 'text' ? <span key={i} dir="auto">{p.text}</span> : null))}<Pics list={m.parts.flatMap((p) => (p.t === 'text' ? quoted(p.text) : []))} /></div></div>
  const cut = m.parts.findLastIndex((p) => p.t === 'step'), tail = m.parts.slice(cut + 1), head = m.parts.slice(0, cut + 1)
  const steps = head.filter((p): p is Step => p.t === 'step'), work = steps.filter((s) => s.kind !== 'think'), run = !m.end, cur = steps.findLast((s) => s.status === 'run') ?? steps.at(-1)
  const said = steps.findLast((s) => s.kind === 'edit') ?? steps.findLast((s) => s.kind !== 'think') ?? steps.at(-1)
  const counts = Object.entries(steps.reduce<Record<string, number>>((a, s) => ({ ...a, [s.kind]: (a[s.kind] ?? 0) + 1 }), {})).map(([k, n]) => COUNT[k as Step['kind']](n)).join(' · ')
  const lost = tail.length === 0 ? head.findLast((p) => p.t === 'text') : undefined
  const words = textOf(m), add = m.undo?.files.reduce((a, f) => a + f.add, 0), del = m.undo?.files.reduce((a, f) => a + f.del, 0)
  const gone = useS((s) => (m.error ? s.providers.find((x) => x.id === m.provider && !x.found && !x.id.startsWith('ozel-')) : undefined))
  return <div className="bot">
    {steps.length > 0 && <button className="fold" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}{run && cur ? <><b>{VERB[cur.kind]}</b><code>{cur.kind === 'think' && cur.output ? cur.output.replace(/[*#`]/g, '').trim().split('\n').at(-1) : short(cur.title)}</code></> : <><b title={counts}>{work.length ? `${work.length} adım` : 'Düşündü'}</b>{said && work.length > 0 && <code>{DID[said.kind]} {short(said.title)}</code>}</>}</button>}
    {open && <div className="steps">{head.map((p, i) => (p.t === 'step' ? <StepRow key={p.id} s={p} /> : <Md key={i} text={p.text} of={path} />))}</div>}
    {tail.map((p, i) => (p.t === 'text' ? run ? <Live key={i} text={p.text} of={path} /> : <Md key={i} text={p.text} of={path} /> : null))}
    {!run && !open && lost?.t === 'text' && <Md text={lost.text} of={path} />}
    {!run && <Said text={m.parts.filter((p) => p.t === 'text').map((p) => p.text).join('\n')} path={path} />}
    {m.error && !m.limit && <div className={m.error === 'Durduruldu' ? 'dim' : 'err'}>{m.error}{m.error.startsWith('Çalışma klasörü bulunamadı') && <p><button className="solid" onClick={() => void pickCwd(path)}>Klasör seç…</button></p>}{m.error !== 'Durduruldu' && gone && <p><button className="solid" onClick={() => useS.setState({ kur: gone.id })}>{`${gone.name} kur`}</button></p>}</div>}{m.limit && <LimitCard m={m} path={path} />}
    <div className="foot">
      {run ? <><Mark size={18} /> <span>Çalışıyor · <Tick from={m.ts} /></span></>
        : <Meta {...(m.undo ? { title: 'Değişen dosyalar', 'aria-expanded': files, onClick: () => setFiles(!files) } : {})}>{m.undo ? <>{`${m.undo.files.length} dosya değişti · `}<em className="add">+{add}</em> <em className="del">−{del}</em>{m.undo.undone && ' · geri alındı'} · </> : ''}{dur(m.end! - m.ts)}{m.tokens ? ` · ${m.tokens >= 1000 ? `${dec((m.tokens / 1000).toFixed(1))} bin` : m.tokens} token` : ''} · <span title={new Date(m.end!).toLocaleString(LOC)}>{clock(m.end!)}</span></Meta>}
      <span className="acts">
        {words && <button title="Cevabı kopyala" onClick={() => copy(words)}><Copy size={13} /><span className="lb">Kopyala</span></button>}
        {m.undo && <button title={m.undo.undone ? 'Değişiklikleri yeniden uygula' : 'Bu turun değişikliklerini geri al'} onClick={() => undoAsk(path, m, () => setFiles(true))}>{m.undo.undone ? <Redo2 size={13} /> : <Undo2 size={13} />}<span className="lb">{m.undo.undone ? 'Yeniden uygula' : 'Geri al'}</span></button>}
        {!run && <button title="Buradan yeni sohbet ayır" onClick={() => void once('dal' + m.id, () => attempt(api.chat.branch(path, m.id)).then((p) => { if (p) { void refresh(); openTab(p, true) } }))}><GitBranch size={13} /><span className="lb">Dallandır</span></button>}
      </span>
    </div>
    {files && m.undo && <div className="files">{m.undo.shared && <p className="dim">{m.undo.shared.join(', ')} aynı klasörde aynı anda çalıştı; listede onun değişiklikleri de olabilir.</p>}{m.undo.files.slice(0, many).map((f) => <div key={f.path} className="row"><button title={f.path} className={f.undone ? 'gone' : ''} onClick={() => useS.setState({ diff: { path, msg: m.id, file: f.path } })}><span>{f.path}</span><em className="add">+{f.add}</em><em className="del">−{f.del}</em></button><button title={f.undone ? 'Bu dosyadaki değişikliği yeniden uygula' : 'Yalnız bu dosyayı geri al'} onClick={() => void attempt(api.chat.undo(path, m.id, f.path)).then((t) => t && toast(t))}>{f.undone ? <Redo2 size={12} /> : <Undo2 size={12} />}</button></div>)}{m.undo.files.length > many && <button className="dim" onClick={() => setMany(1e4)}>{`${m.undo.files.length - many} dosya daha`}</button>}</div>}
  </div>
})

const REC = /\s*\((recommended|önerilen)\)\s*$/i
/** Soru ve plan kartında yarım kalan cevaplar; sekme değişince kaybolmaz, soru kapanınca silinir. */
const halves = new Map<string, { ans: Record<string, string[]>; own: Record<string, string>; fix: string }>()
const halfOf = (path: string, a: Ask) => `${sameKey(path)}\n${a.id}\n${JSON.stringify(a.questions ?? a.detail)}`
const AskCard = ({ a, path }: { a: Ask; path: string }) => {
  const key = halfOf(path, a), half = halves.get(key), [ans, setAns] = useState(half?.ans ?? {}), [own, setOwn] = useState(half?.own ?? {}), [fix, setFix] = useState(half?.fix ?? '')
  useEffect(() => { if (a.kind !== 'tool') halves.set(key, { ans, own, fix }) }, [ans, own, fix])
  const go = (ok: boolean, always = false, answers?: Record<string, string>) => void attempt(api.chat.decide(path, a.id, { ok, always, answers, ...(!ok && fix.trim() ? { note: fix.trim() } : {}) }))
  const value = (q: string) => own[q]?.trim() || (ans[q] ?? []).join(', '), full = !!a.questions?.every((q) => value(q.id)), reply = () => { if (full) go(true, false, Object.fromEntries(a.questions!.map((q) => [q.id, value(q.id)]))) }
  return <div className="ask">
    <b>{a.title}</b>
    {a.detail && (a.kind === 'plan' ? <Md text={a.detail} of={path} /> : <pre>{a.detail}</pre>)}
    {a.questions?.map((q) => <div key={q.id} className="q"><p>{q.text}</p>{q.options.map((o) => { const on = ans[q.id]?.includes(o.label); return <button key={o.label} aria-pressed={!!on} className={on ? 'on' : ''} onClick={() => { if (a.questions!.length === 1 && !q.multi) return go(true, false, { [q.id]: o.label }); setOwn({ ...own, [q.id]: '' }); setAns({ ...ans, [q.id]: q.multi ? (on ? ans[q.id].filter((x) => x !== o.label) : [...(ans[q.id] ?? []), o.label]) : [o.label] }) }}><span>{o.label.replace(REC, '')}{REC.test(o.label) && <em className="rec">Önerilen</em>}</span>{o.desc && <small>{o.desc}</small>}</button> })}<input placeholder="Kendi cevabın" value={own[q.id] ?? ''} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); reply() } }} onChange={(e) => { setOwn({ ...own, [q.id]: e.target.value }); if (e.target.value.trim() && ans[q.id]?.length) setAns({ ...ans, [q.id]: [] }) }} /></div>)}
    {a.kind === 'plan' && <textarea rows={2} placeholder="Neyi değiştirsin? (isteğe bağlı)" value={fix} onChange={(e) => setFix(e.target.value)} />}
    <div className="row">{a.kind === 'question'
      ? <><button className="pri" disabled={!full} onClick={reply}>Cevapla</button><button onClick={() => go(false)}>Geç</button></>
      : <><button className="pri" onClick={() => go(true)}>{a.kind === 'plan' ? 'Onayla ve başlat' : 'İzin ver'}</button>{a.kind === 'tool' && !a.id.startsWith('atolye:') && <button onClick={() => go(true, true)}>Hep izin ver</button>}<button onClick={() => go(false)}>{a.kind === 'plan' ? (fix.trim() ? 'Düzeltmeyi gönder' : 'Planda kal') : 'Reddet'}</button></>}</div>
  </div>
}

const ModelMenu = ({ c, on, setOn }: { c: ChatState; on: boolean; setOn: (v: boolean) => void }) => {
  const [all, setAll] = useState(false), models = useS((s) => s.models[c.doc.provider]), provs = useS((s) => s.providers)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (!on) return; setMq(''); loadModels(c.doc.provider); const h = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node) && !(e.target as Element).closest?.('.pop')) setOn(false) }; addEventListener('pointerdown', h, true); return () => removeEventListener('pointerdown', h, true) }, [on, c.doc.provider])
  const set = (p: Parameters<typeof api.chat.set>[1]) => void attempt(api.chat.set(c.path, p))
  const m = models?.find((x) => x.id === c.doc.model), eff = m?.efforts ?? (c.doc.model ? undefined : models?.[0]?.efforts), [mq, setMq] = useState(''), shown = mq ? models?.filter((x) => fold(x.name + x.id).includes(fold(mq))).slice(0, 40) : all ? models : models?.slice(0, 6)
  return <div className="mm" ref={ref}>
    <button className="chip" title={m?.name ?? c.doc.model ?? 'Varsayılan model'} aria-expanded={on} onClick={() => setOn(!on)}>{m?.name ?? c.doc.model ?? 'Varsayılan model'}<ChevronDown size={12} /></button>
    {on && <Pop>
      <h6>Yapay zekâ</h6><div className="seg wrap">{provs.filter((p) => p.found || p.id === c.doc.provider).map((p) => <button key={p.id} className={p.id === c.doc.provider ? 'on' : ''} onClick={() => p.id !== c.doc.provider && set({ provider: p.id })}><Logo id={p.id} size={15} />{p.name}</button>)}</div>
      <h6>Model</h6><button className={`opt ${c.doc.model ? '' : 'on'}`} onClick={() => set({ model: undefined })}>Varsayılan</button>
      {!models && <span className="dim">Modeller okunuyor…</span>}
      {(models?.length ?? 0) > 12 && <input placeholder="Model ara" value={mq} onChange={(e) => setMq(e.target.value)} />}
      {shown?.map((x) => <button key={x.id} className={`opt ${x.id === c.doc.model ? 'on' : ''}`} onClick={() => set({ model: x.id })}>{x.name}</button>)}
      {mq && !shown?.length && <span className="dim">{`“${mq}” adında model yok`}</span>}
      {!all && !mq && (models?.length ?? 0) > 6 && <button className="opt dim" onClick={() => setAll(true)}>{`${models!.length - 6} model daha`}</button>}
      {!!eff?.length && <><h6>Düşünme</h6><div className="seg wrap"><button className={c.doc.effort ? '' : 'on'} onClick={() => set({ effort: undefined })}>Oto</button>{eff.map((e) => <button key={e} className={e === c.doc.effort ? 'on' : ''} onClick={() => set({ effort: e })}>{LEVEL[e] ?? e}</button>)}</div></>}
      <h6>Yetki</h6>{permsOf(c.doc.provider).map((p) => <button key={p} className={`opt two ${p === c.doc.permission ? 'on' : ''}`} onClick={() => set({ permission: p })}>{PERM[p][0]}<small>{p === 'ask' && (!['claude', 'codex', 'gemini'].includes(c.doc.provider) || (c.doc.provider === 'gemini' && c.cwd?.startsWith('ssh://'))) ? 'Ne zaman soracağına kendi programı karar verir; dosyaları sormadan değiştirebilir' : PERM[p][1]}</small></button>)}
      <button className="opt dim" onClick={() => { setOn(false); void patchSettings({ provider: c.doc.provider, permission: c.doc.permission, models: { ...get().settings.models, [c.doc.provider]: c.doc.model } }).then(() => toast('Yeni sohbetler bu ayarlarla açılacak')) }}>Yeni sohbetlerde de bunu kullan</button>
    </Pop>}
  </div>
}

const COMMANDS: [string, string][] = [['/temizle', 'Aynı sohbette yeni konuşma başlat'], ['/gözden-geçir', 'Klasördeki kaydedilmemiş değişiklikleri incelet'], ['/tanı', 'Projeyi incelet, AGENTS.md yazdır'], ['/kopyala', 'Son cevabı kopyala'], ['/devam', 'Kaldığı yerden sürdür'], ['/geri-al', 'Son turun dosya değişikliklerini geri al'], ['/sıkıştır', 'Uzun konuşmayı özetleyip özetten sürdür'], ['/model', 'Yapay zekâ, model, düşünme ve yetki seç; adıyla da olur: /model opus'], ['/düşünme', 'Düşünme düzeyi: /düşünme çok'], ['/eski', 'Bu klasördeki eski konuşmayı sürdür'], ['/adlandır', 'Sohbetin adını değiştir'], ['/kullanım', 'Kalan hak ve bu sohbetin kullanımı'], ['/kısayollar', 'Kısayolları göster ve değiştir']]
/** Hazır komutları ajana gidecek cümleye çevirir; hemen ve sonra gönderirken aynıdır. */
const wordsOf = (v: string) => v.startsWith('/gözden-geçir') ? 'Bu klasördeki kaydedilmemiş değişiklikleri (git diff) incele. Hataları ve riskleri önem sırasıyla yaz, hiçbir şeyi değiştirme. ' + v.replace(/^\S+\s*/, '') : v === '/devam' ? 'Kaldığın yerden devam et.' : v.startsWith('/tanı') ? 'Bu klasörü incele ve AGENTS.md dosyasını yaz ya da güncelle: ne olduğu, komutlar, kurallar. ' + v.replace(/^\S+\s*/, '') : v
const LOCK: Partial<Record<Permission, typeof Lock>> = { read: Eye, ask: ShieldQuestion, full: LockOpen, edits: Pencil, auto: Bot }
const LEVEL: Record<string, string> = { none: 'Yok', minimal: 'En az', low: 'Az', medium: 'Orta', high: 'Çok', xhigh: 'Daha çok', max: 'En çok', ultra: 'Ultra', persistent: 'Kesintisiz' }
/** Yetki ve düşünme düzeyi: yazı kutusundan tek tıkla değişir. */
const Quick = ({ c }: { c: ChatState }) => {
  const models = useS((s) => s.models[c.doc.provider]), eff = (c.doc.model ? models?.find((x) => x.id === c.doc.model) : models?.[0])?.efforts, I = LOCK[c.doc.permission] ?? Lock, set = (p: Parameters<typeof api.chat.set>[1]) => void attempt(api.chat.set(c.path, p))
  return <><button className="tool" title={`Yetki: ${PERM[c.doc.permission][0]}`} onClick={(e) => menu(e, permsOf(c.doc.provider).map((p) => ({ label: PERM[p][0], on: p === c.doc.permission, run: () => set({ permission: p }) })))}><I size={14} /><span className="lb first">{PERM[c.doc.permission][0]}</span></button>
    {(!models || !!eff?.length) && <button onPointerEnter={() => loadModels(c.doc.provider)} onFocus={() => loadModels(c.doc.provider)} className={`tool ${c.doc.effort ? 'set' : ''}`} title={`Düşünme: ${c.doc.effort ? LEVEL[c.doc.effort] ?? c.doc.effort : 'Oto'}`} onClick={(e) => !eff ? toast('Modeller okunuyor, birazdan yeniden tıkla') : menu(e, [undefined, ...eff].map((x) => ({ label: x ? LEVEL[x] ?? x : 'Oto', on: x === c.doc.effort, run: () => set({ effort: x }) })))}><Gauge size={14} /><span className="lb">Düşünme: {c.doc.effort ? LEVEL[c.doc.effort] ?? c.doc.effort : 'Oto'}</span></button>}</>
}
/** Ekranda yazı kutusu açık olan sohbetler. */
export const boxes = new Set<string>()
/** Seçilen ama gönderilmemiş beceriler; sekme değişince kaybolmaz. */
const chips = new Map<string, string[]>()
movers.add((fix) => { for (const [k, v] of [...chips]) if (fix(k) !== k) { chips.delete(k); chips.set(fix(k), v) } })
const Composer = ({ c, sent }: { c: ChatState; sent: () => void }) => {
  useEffect(() => { boxes.add(c.path); return () => { boxes.delete(c.path) } }, [c.path])
  const hist = useRef<number | null>(null), pickFile = useRef<HTMLInputElement>(null), [when, setWhen] = useState(false), [quota, setQuota] = useState(false), [near, setNear] = useState<FileRow[]>([]), [mm, setMm] = useState(false), [sk, setChips] = useState<string[]>(chips.get(c.path) ?? []), [over, setOver] = useState(false), [shut, setShut] = useState(-1), pickBox = useRef<HTMLDivElement>(null), skills = useSkills(), fill = useS((s) => (s.fill?.path === c.path ? s.fill : null)), [t, setT] = useState(drafts.get(c.path) ?? ''), [i, setI] = useState(0), ref = useRef<HTMLTextAreaElement>(null), busy = c.status === 'working' || c.status === 'needs'
  const put = (v: string) => { setT(v); draft(c.path, v); setI(0) }
  const setSk = (l: string[]) => { setChips(l); if (l.length) chips.set(c.path, l); else chips.delete(c.path) }
  /** Söylenen söz imlecin yerine girer. */
  const say = (x: string) => { const el = ref.current, a = el?.selectionStart ?? t.length, b = el?.selectionEnd ?? a, pre = t.slice(0, a), add = (pre && !/\s$/.test(pre) ? ' ' : '') + x + (/^\S/.test(t.slice(b)) ? ' ' : ''); put(pre + add + t.slice(b)); requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(a + add.length, a + add.length) }) }
  useEffect(() => { if (!fill) return; useS.setState({ fill: null }); put((t ? t.trimEnd() + '\n\n' : '') + fill.text); requestAnimationFrame(() => { const e = ref.current; e?.focus(); e?.setSelectionRange(e.value.length, e.value.length) }) }, [fill])
  const at = /(?:^|\s)@([^\s@]*)$/.exec(t)?.[1], cmd = /\s\/([^\s/]*)$/.exec(t)?.[1], files = useS((s) => s.tree)
  useEffect(() => { if (!at) return setNear([]); const k = setTimeout(() => void api.files.match(c.path, at).then(setNear, () => setNear([])), 120); return () => clearTimeout(k) }, [at, c.path])
  const found: [string, string][] = t.startsWith('/') && !t.includes(' ') ? [...COMMANDS, ...skills.map((s) => ['/' + s.name, s.description || 'beceri'] as [string, string])].filter(([k]) => fold(k).startsWith(fold(t))).slice(0, 12) : at !== undefined ? [...pathsOf(files).filter((p) => p !== c.path && fold(baseOf(p)).includes(fold(at))).slice(0, 6).map((p) => [p, KINDS[p.split('.').pop()!] ?? (/\.\w+$/.test(p) ? '' : 'klasör')] as [string, string]), ...near.map((f) => ['./' + f.path, f.dir ? 'proje klasörü' : 'proje dosyası'] as [string, string])] : cmd !== undefined ? skills.filter((s) => fold(s.name).startsWith(fold(cmd))).slice(0, 8).map((s) => ['/' + s.name, s.description || 'beceri']) : []
  // Esc ile kapatılan öneri listesi, aynı sözcük yazıldıkça yeniden açılmaz.
  const from = t.length - (at ?? cmd ?? t).length, list = shut === from ? [] : found
  useEffect(() => { if (!found.length) setShut(-1) }, [!found.length])
  useEffect(() => { const b = pickBox.current, e = b?.children[i] as HTMLElement | undefined; if (b && e) b.scrollTop = Math.min(e.offsetTop - 4, Math.max(b.scrollTop, e.offsetTop + e.offsetHeight + 4 - b.clientHeight)) }, [i])
  const choose = (k: string) => { if (k.startsWith('/') && skills.some((s) => '/' + s.name === k) && !COMMANDS.some((x) => x[0] === k)) { setSk([...new Set([...sk, k.slice(1)])]); put(t.replace(/(^|\s)\/[^\s/]*$/, '$1')) } else if (k.startsWith('/')) put(k + ' '); else put(t.replace(/@([^\s@]*)$/, () => (k.startsWith('./') ? `"${c.cwd.replace(/\\/g, '/').replace(/\/$/, '')}/${k.slice(2)}" ` : `@[${k}] `))); ref.current?.focus() }
  const send = async () => {
    const v = t.trim(); if (!v && !sk.length) return
    const last = c.doc.messages.findLast((x) => x.role === 'assistant')
    if (v === '/model') { put(''); setWhen(false); setQuota(false); return setMm(true) }
    const named = /^\/(model|düşünme|thinking|effort|adlandır|rename)\s+(.+)$/.exec(v)
    if (named) {
      const want = named[2].trim(); put('')
      if (/^(adlandır|rename)$/.test(named[1])) return void attempt(api.vault.rename(c.path, want))
      const l = get().models[c.doc.provider] ?? (await attempt(api.agents.models(c.doc.provider))) ?? []
      if (named[1] === 'model') { const m = /^(varsayılan|default)$/i.test(want) ? null : l.find((x) => fold(x.id) === fold(want)) ?? l.find((x) => fold(x.name + ' ' + x.id).includes(fold(want))); return m === undefined ? toast(`“${want}” adında model yok`) : void attempt(api.chat.set(c.path, { model: m?.id })).then(() => toast(m ? `${m.name} seçildi` : 'Varsayılan model seçildi')) }
      const eff = (l.find((x) => x.id === c.doc.model) ?? l[0])?.efforts ?? [], e = /^(oto|auto)$/.test(fold(want)) ? null : eff.find((x) => fold(x) === fold(want) || fold(LEVEL[x] ?? '') === fold(want))
      return e === undefined ? toast(eff.length ? `Seçenekler: ${eff.map((x) => LEVEL[x] ?? x).join(', ')}` : 'Bu modelin düşünme ayarı yok') : void attempt(api.chat.set(c.path, { effort: e ?? undefined })).then(() => toast(`Düşünme: ${e ? LEVEL[e] ?? e : 'Oto'}`))
    }
    if (v === '/düşünme' || v === '/effort') { put(''); setWhen(false); setQuota(false); return setMm(true) }
    if (v === '/eski' || v === '/resume') { put(''); return useS.setState({ past: c.path }) }
    if (v === '/adlandır') { put(''); return renameFile(c.path) }
    if (v === '/kullanım') { put(''); setWhen(false); setMm(false); return setQuota(true) }
    if (v === '/kısayollar') { put(''); return prefsAt('keys') }
    if (v === '/sıkıştır' || v === '/compact') { put(''); return void attempt(api.chat.compact(c.path)) }
    if (v === '/geri-al') { put(''); return !last?.undo ? toast('Son turda değişen dosya yok') : last.undo.undone ? toast('Son tur zaten geri alındı') : undoAsk(c.path, last) }
    if (v === '/temizle' || v === '/clear') { put(''); return void attempt(api.chat.clear(c.path)) }
    if (v === '/kopyala') { put(''); const x = textOf(c.doc.messages.findLast((m) => m.role === 'assistant' && textOf(m))); return x ? copy(x) : toast('Kopyalanacak cevap yok') }
    // @ ile gösterilen kasa dosyalarının gerçek yolu ajana verilir; içeriği kendisi okur.
    const root = get().settings.vault.replace(/\\/g, '/'), msg = wordsOf(v).replace(/@\[([^\]]+)\]/g, (_, p) => `"${root}/${p}"`)
    put(''); const k = sk; setSk([]); sent()
    // Gitmeyen ileti kaybolmaz, yazı kutusuna döner.
    if (!(await attempt(api.chat.send(c.path, msg, k.length ? k : undefined).then(() => true))) && !drafts.get(c.path)) { put(v); setSk(k) }
  }
  const drop = (fs: File[]) => { const ps = fs.map((f) => api.pathOf(f)).filter(Boolean); if (ps.length) put((t ? t + ' ' : '') + ps.map((p) => `"${p}"`).join(' ') + ' '); return ps.length > 0 }
  return <div className={`composer ${over ? 'over' : ''}`} onKeyDown={(e) => { if (e.key === 'Escape' && (mm || when || quota)) { e.preventDefault(); e.stopPropagation(); setMm(false); setWhen(false); setQuota(false); ref.current?.focus() } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false) }} onClick={(e) => { if (e.target === e.currentTarget) ref.current?.focus() }} onDragOver={(e) => { if (e.dataTransfer.types.includes('Files') || e.dataTransfer.types.includes('atolye') || e.dataTransfer.types.includes(DISK)) { e.preventDefault(); setOver(true) } }} onDrop={(e) => { setOver(false); const r = refOf(e.dataTransfer); if (r) { e.preventDefault(); e.stopPropagation(); return void mention(c.path, r).then((x) => put(`${t}${t && !/\s$/.test(t) ? ' ' : ''}${x}`)) } const p = e.dataTransfer.getData('atolye'); if (p) { e.preventDefault(); e.stopPropagation(); put(`${t}${t && !/\s$/.test(t) ? ' ' : ''}@[${p}] `) } else if (drop([...e.dataTransfer.files])) { e.preventDefault(); e.stopPropagation() } }}>
    {list.length > 0 && <div className="pick" ref={pickBox}>{list.map(([k, d], n) => <button key={k} className={n === i ? 'on' : ''} onPointerDown={(e) => { e.preventDefault(); choose(k) }}>{k}<small>{d}</small></button>)}</div>}
    {c.queue.map((q, _i, _l, talks = ['claude', 'codex'].includes(c.doc.provider)) => <div key={q.id} className="queued"><span title={q.text.slice(0, 400)}>{q.skills?.map((k) => `/${k} `)}{q.text}</span>{busy ? <button title={talks ? 'Beklemeden, çalışırken ilet' : 'Süren işi keser, bunu hemen gönderir. Konuşma kaybolmaz.'} onClick={() => void attempt(api.chat.steer(c.path, q.id))}>{talks ? 'Şimdi söyle' : 'Kesip gönder'}</button> : <small>sırada</small>}<button title="Sıradan çıkar" onClick={() => void attempt(api.chat.unqueue(c.path, q.id).then(() => toast('İleti sıradan çıkarıldı', { label: 'Yazı kutusuna al', run: () => { fillChat(c.path, q.text); if (q.skills?.length) setSk([...new Set([...(chips.get(c.path) ?? []), ...q.skills])]) } })))}><X size={12} /></button></div>)}
    {sk.length > 0 && <div className="row">{sk.map((k) => <button key={k} className="skill" title="Çıkar" onClick={() => setSk(sk.filter((x) => x !== k))}>/{k}<X size={10} /></button>)}</div>}
    <Pics list={[...t.matchAll(/@\[([^\]]+\.(?:png|jpe?g|gif|webp|svg))\]/gi)].map((m) => m[1])} drop={(p) => put(t.replace(`@[${p}]`, '').trimStart())} />
    <textarea ref={ref} dir="auto" value={t} placeholder={askTo(c.doc.provider)} onChange={(e) => put(e.target.value)} onKeyDown={(e) => {
      if (list.length) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return setShut(from) } if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); return setI((i + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length) } const hit = list[Math.min(i, list.length - 1)][0]; if ((e.key === 'Enter' && hit !== t) || e.key === 'Tab') { e.preventDefault(); return choose(hit) } }
      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send() }
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.shiftKey && !e.altKey && !e.ctrlKey) {
        const said = c.doc.messages.flatMap((x) => (x.role === 'user' && x.parts[0]?.t === 'text' ? [x.parts[0].text] : [])).filter((x, k, a) => x !== a[k - 1]), h = hist.current, on = h !== null && t === said[said.length - 1 - h]
        if (!t || on) { const n = (on ? h! : -1) + (e.key === 'ArrowUp' ? 1 : -1); if (n >= 0 && n < said.length) { e.preventDefault(); hist.current = n; put(said[said.length - 1 - n]) } else if (on && n < 0) { e.preventDefault(); hist.current = null; put('') } }
      }
      if (e.key === 'Enter' && e.shiftKey) {
        const el = e.currentTarget, a = el.selectionStart, from = t.lastIndexOf('\n', a - 1) + 1, m = /^(\s*)([-*•]|(\d+)[.)])\s+(.*)$/.exec(t.slice(from, a)); if (!m) return; e.preventDefault()
        const add = m[4].trim() ? `\n${m[1]}${m[3] ? `${+m[3] + 1}${m[2].slice(-1)}` : m[2]} ` : '\n', keep = m[4].trim() ? a : from; put(t.slice(0, keep) + add + t.slice(el.selectionEnd)); requestAnimationFrame(() => el.setSelectionRange(keep + add.length, keep + add.length))
      }
    }} onPaste={(e) => { const f = [...e.clipboardData.files]; if (!f.length) return; e.preventDefault(); if (!drop(f)) void Promise.all(f.map(async (x) => api.vault.savePicture('', `ek-${Date.now()}.png`, await x.arrayBuffer()))).then((ps) => put((drafts.get(c.path) ?? '') + ps.map((p) => `@[${p}] `).join(''))).catch((x) => toast(String(x.message))) }} />
    {quota && <Quota c={c} close={() => { setQuota(false); ref.current?.focus() }} />}
    {when && <LaterBox path={c.path} provider={c.doc.provider} text={wordsOf(t.trim())} skills={sk} list={c.doc.later ?? []} done={() => { put(''); setSk([]); setWhen(false); ref.current?.focus() }} close={() => { setWhen(false); ref.current?.focus() }} />}
    <div className="row bar"><input ref={pickFile} type="file" multiple hidden onChange={(e) => { drop([...(e.target.files ?? [])]); e.target.value = ''; ref.current?.focus() }} /><button className="tool" title="Dosya, not ya da komut ekle" onClick={(e) => menu(e, [{ label: 'Dosya ya da resim…', run: () => pickFile.current?.click() }, { label: 'TLK Studio dosyası (@)', run: () => { put(`${t && !/\s$/.test(t) ? t + ' ' : t}@`); ref.current?.focus() } }, { label: 'Komut ya da beceri (/)', run: () => { if (!t) put('/'); else toast('Komutu satırın başına yaz'); ref.current?.focus() } }])}><Plus size={15} /><span className="lb">Ekle</span></button><ModelMenu c={c} on={mm} setOn={(v) => { if (v) { setWhen(false); setQuota(false) } setMm(v) }} /><Quick c={c} />{c.context?.size ? <span className={`ring ${c.context.used / c.context.size >= 0.8 ? 'hot' : ''}`} {...(c.context.used / c.context.size >= 0.8 && !busy ? { role: 'button', tabIndex: 0, onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click() } } } : {})} onClick={() => c.context!.used / c.context!.size! >= 0.8 && !busy && sure('Konuşma özetlensin mi?', 'Özetle', () => void attempt(api.chat.compact(c.path)), 'Konuşma sınırına yaklaştın. Konuşma özetlenir ve aynı sohbette bu özetten sürer.')} title={`Konuşma sınırının %${Math.round((c.context.used / c.context.size) * 100)} kadarı doldu: ${Math.round(c.context.used / 1000)} bin / ${Math.round(c.context.size / 1000)} bin${c.context.used / c.context.size >= 0.8 && !busy ? ' · Tıkla, özetle' : ''}`} style={{ '--p': `${Math.min(100, (c.context.used / c.context.size) * 100)}%` } as React.CSSProperties} /> : null}<span className="grow" /><VoiceButton say={say} late={(x) => { if (boxes.has(c.path)) fillChat(c.path, x); else draft(c.path, `${drafts.get(c.path) ?? ''} ${x}`.trim()) }} /><button className={`tool ${c.doc.later?.length ? 'lit' : ''}`} title={c.doc.later?.length ? `${c.doc.later.length} ileti zamanını bekliyor` : 'Sonra gönder'} aria-expanded={when} onClick={() => { setQuota(false); setMm(false); setWhen(!when) }}><Clock size={14} /><span className="lb">Zamanla</span></button>{busy && <button className="send stop" title="Durdur" onClick={() => void attempt(api.chat.stop(c.path))}><Square size={11} fill="currentColor" /></button>}{(!busy || !!t.trim() || sk.length > 0) && <button className="send" title={busy ? 'Sıraya ekle' : 'Gönder'} disabled={!t.trim() && !sk.length} onClick={() => void send()}><ArrowUp size={15} /></button>}</div>
  </div>
}
const pathsOf = (es: { path: string; dir: boolean; children?: any[] }[]): string[] => es.flatMap((e) => (e.dir ? [e.path, ...pathsOf(e.children ?? [])] : [e.path]))
const KINDS: Record<string, string> = { chat: 'sohbet', md: 'not', canvas: 'tuval', focus: 'odak', html: 'kart', sketch: 'çizim', term: 'terminal' }

/** Birden çok hesap varsa: bu sohbet ya da klasör hangisini kullansın? */
export const accountItems = (p: string | undefined, now: string | undefined, on: (a?: string) => void): MenuItem[] => { const l = get().settings.accounts?.filter((a) => a.provider === p) ?? []; return l.length ? [{ label: `${nameOf(p as 'claude')} hesabı…`, run: () => { const m = [[undefined, 'Genel seçim'], ['', 'Ana hesap'], ...l.map((a) => [a.id, a.name])] as [string | undefined, string][]; setTimeout(() => useS.setState({ menu: { x: innerWidth / 2 - 100, y: innerHeight / 3, items: m.map(([a, n]) => ({ label: n, on: a === now, run: () => on(a) })) } })) } }] : [] }
export const chatMenu = (path: string): MenuItem[] => { const c = get().chats[path]; return [
  { label: 'Eski konuşmalar…', run: () => useS.setState({ past: path }) },
  { label: 'Yeni konuşma', run: () => void attempt(api.chat.clear(path)) },
  { label: 'Kalıcı talimatlar…', run: () => prompt('Bu sohbet hep şöyle çalışsın', c?.doc.instructions ?? '', 'Kaydet', (v) => void attempt(api.chat.set(path, { instructions: v })), true) },
  ...accountItems(c?.doc.provider, c?.doc.useAcct, (a) => void attempt(api.chat.set(path, { useAcct: a }))),
  { label: 'Çalışma klasörünü seç…', run: () => void attempt(api.vault.pickFolder()).then((d) => { if (d) void attempt(api.chat.set(path, { cwd: d })) }) },
  ...(c && !c.cwd.startsWith('ssh://') ? [{ label: 'Klasör ekle…', run: () => void attempt(api.vault.pickFolder()).then((d) => { if (d) void attempt(api.chat.set(path, { dirs: [...(c.doc.dirs ?? []), d] })).then(() => toast('Klasör eklendi. Geri alma yalnız ana klasördeki değişiklikleri kapsar.')) }) }, ...(c.doc.dirs ?? []).map((d) => ({ label: `Çıkar: ${d.split(/[\\/]/).filter(Boolean).pop()}`, run: () => void attempt(api.chat.set(path, { dirs: c.doc.dirs!.filter((x) => x !== d) })) }))] : []),
  { label: 'Uzak klasörde çalış (SSH)…', run: () => prompt('Uzak klasör', c?.doc.cwd?.startsWith('ssh://') ? c.doc.cwd : 'ssh://kullanici@sunucu/klasor', 'Kullan', (v) => void attempt(api.chat.set(path, { cwd: v }))) },
  { label: 'Simge…', run: () => prompt('Sohbetin simgesi (bir emoji ya da harf)', c?.doc.icon ?? '', 'Kaydet', (v) => void attempt(api.chat.set(path, { icon: [...v].slice(0, 2).join('') })), false, true) },
  ...(c && !c.doc.copy ? [{ label: 'Ayrı kopyada çalış', run: () => void attempt(api.chat.copy(path, 'start')).then((r) => r && toast('Sohbet artık klasörün ayrı bir kopyasında çalışıyor')) }] : []),
  ...(c && ['claude', 'codex'].includes(c.doc.provider) && c.doc.sessions[c.doc.provider] ? [{ label: 'Terminalde sürdür', run: () => openTab('sohbet:' + path) }] : []),
  ...(c?.doc.cwd && !c.doc.copy ? [{ label: 'Klasör seçimini kaldır', run: () => void attempt(api.chat.set(path, { cwd: undefined })) }] : [])
] }

const HINTS = ['Bu klasörü tanı ve bana kısaca anlat', 'Kaydedilmemiş değişiklikleri incele', 'Testleri çalıştır, hata varsa nedenini bul']
const HELP = ['Hangi sohbetler çalışıyor, hangileri beni bekliyor?', 'Bir yazar ve bir denetçiyle akış kur', 'Yapılacaklar için bir pano kartı yap', 'Bana nasıl kullanılacağını anlat']
const Hints = ({ path, helper }: { path: string; helper: boolean }) => <div className="hints">{(helper ? HELP : HINTS).map((h) => <button key={h} onClick={() => fillChat(path, h)}>{h}</button>)}</div>
const CopyBar = ({ c }: { c: ChatState }) => {
  const [n, setN] = useState<number | null>(null), read = () => void api.chat.copy(c.path, 'status').then((r) => { setLost(!!r.lost); setN(r.files) }, () => setN(null)), [lost, setLost] = useState(false), [act, setAct] = useState(false), busy = act || c.status === 'working' || c.status === 'needs', run = (p: ReturnType<typeof api.chat.copy>, then: (r: Awaited<ReturnType<typeof api.chat.copy>>) => void) => { setAct(true); void attempt(p).then((r) => { setAct(false); if (r) then(r) }) }
  useEffect(() => { if (!busy) read() }, [busy, c.doc.copy?.base])
  const end = () => run(api.chat.copy(c.path, 'drop'), (r) => toast(r.note ?? 'Kopya kaldırıldı, sohbet ana klasöre döndü'))
  if (lost) return <div className="copybar"><GitBranch size={12} /><span className="grow">Ayrı kopyanın klasörü bulunamadı</span><button disabled={busy} title="Sohbet ana klasöre döner; hiçbir dosya silinmez" onClick={end}>Ana klasörde çalış</button></div>
  return <div className="copybar"><GitBranch size={12} /><span className="grow">Ayrı kopyada{n ? ` · ${n} dosya farklı` : n === 0 ? ' · getirilecek değişiklik yok' : ''}</span>{!!n && <button disabled={busy} onClick={() => useS.setState({ review: c.path })}>İncele</button>}{!!n && <button className="pri" disabled={busy} onClick={() => run(api.chat.copy(c.path, 'bring'), (r) => { toast(`${r.files} dosya ana klasöre getirildi`); read() })}>Ana klasöre getir</button>}<button disabled={busy} title="Değişiklikleri kopyanın kendi dalına kaydet" onClick={() => prompt('Ne değişti? (kısa açıklama)', '', 'İşle', (v) => run(api.chat.copy(c.path, 'commit', v), (r) => { if (r.note) toast(r.note) }))}>Dala işle…</button><button disabled={busy} title="Bu işi GitHub’a birleştirme isteği olarak gönder" onClick={() => useS.setState({ gonder: { chat: c.path } })}>{c.doc.copy?.pr ? 'GitHub’da güncelle…' : 'GitHub’a gönder…'}</button><button disabled={busy} onClick={() => (n === 0 ? end() : sure('Kopyayı kaldır', 'Yine de kaldır', end, n ? `${n} dosyadaki değişiklik ana klasöre getirilmedi. Kaldırırsan kaybolur.` : 'Kopyada ana klasöre getirilmemiş değişiklik var mı, anlaşılamadı. Kaldırırsan bu değişiklikler kaybolabilir.'))}>Bitir</button></div>
}

/** Başka sekmeye geçilince okunan yer: ekranın üstündeki ileti ve ondan uzaklık. */
const places = new Map<string, { id: string; off: number }>()
export const Chat = ({ path }: { path: string }) => {
  const bad = useS((s) => s.bad[path]), c = useS((s) => s.chats[path]), box = useRef<HTMLDivElement>(null), stick = useRef(true), keep = useRef<number | null>(null), hold = useRef<{ id: string; off: number } | null>(null), calm = useRef<ReturnType<typeof setTimeout>>(undefined), tail = useRef(''), wait = useRef(false), [many, setMany] = useState(() => { const s = places.get(path), l = get().chats[path]?.doc.messages ?? [], i = s ? l.findIndex((m) => m.id === s.id) : -1; return i < 0 ? 4 : Math.max(4, l.length - i + 1) }), [far, setFar] = useState(false), [q, setQ] = useState<{ text: string; x: number; y: number } | null>(null)
  useEffect(() => { loadChat(path); return holdChat(path) }, [path])
  useEffect(() => { if (c) for (const k of halves.keys()) if (k.startsWith(sameKey(path) + '\n') && !c.asks.some((a) => halfOf(path, a) === k)) halves.delete(k) }, [c?.asks])
  // Dönülen yer, geç gelen resim ve eski iletiler yerleşene ya da kullanıcı kaydırana kadar tutulur.
  const free = () => { if (!hold.current) return; hold.current = null; clearTimeout(calm.current); const b = box.current; if (b) stick.current = b.scrollHeight - b.scrollTop - b.clientHeight < 40 }
  const rest = () => { clearTimeout(calm.current); calm.current = setTimeout(() => { if (!pin()) free() }, 1500) }
  const pin = () => {
    const b = box.current, s = hold.current, el = s && b?.querySelector<HTMLElement>(`[data-msg="${CSS.escape(s.id)}"]`); if (!b || !s || !el) return false
    const was = b.scrollTop, to = el.offsetTop + s.off; if (Math.abs(was - to) > 1) b.scrollTop = to
    if (b.scrollTop === was) return false
    rest(); return true
  }
  useLayoutEffect(() => {
    const b = box.current; if (!b) return
    const s = places.get(path), l = get().chats[path]?.doc.messages ?? [], i = s ? l.findIndex((m) => m.id === s.id) : -1; places.delete(path); if (s && i >= 0) { stick.current = false; hold.current = s; setMany((n) => Math.max(n, l.length - i + 1)); rest() }
    return () => { const top = b.scrollTop, x = stick.current || hold.current ? undefined : [...b.querySelectorAll<HTMLElement>('[data-msg]')].find((e) => e.offsetTop + e.offsetHeight > top + 1), at = hold.current ?? (x && { id: x.dataset.msg!, off: top - x.offsetTop }); if (at) places.set(path, at); hold.current = null; clearTimeout(calm.current) }
  }, [path, !!c])
  // Yukarısı okunurken gelen yeni ileti, okunan iletiyi listeden düşürmez.
  useLayoutEffect(() => { const l = c?.doc.messages ?? [], i = l.findLastIndex((m) => m.id === tail.current), n = i < 0 ? 0 : l.length - 1 - i; tail.current = l.at(-1)?.id ?? ''; if (n && !stick.current) setMany((x) => x + n) }, [c?.doc.messages])
  // Eski iletiler üste eklenince okunan satır yerinde kalır.
  useLayoutEffect(() => { const b = box.current; if (b && keep.current !== null) { if (!hold.current) b.scrollTop = b.scrollHeight - keep.current; keep.current = null } pin() }, [many, c?.doc.messages, !!c])
  useEffect(() => { const b = box.current; if (!b || !hold.current) return; const o = new ResizeObserver(() => void pin()); for (const e of [b, ...b.children]) o.observe(e); return () => o.disconnect() }, [path, !!c, many, c?.doc.messages.length])
  const more = async () => { const b = box.current, x = get().chats[path]; if (!b || !x || wait.current || (x.doc.messages.length <= many && !x.more)) return; wait.current = true; stick.current = false; if (x.doc.messages.length < many + 30 && x.more) await olderChat(path); keep.current = b.scrollHeight - b.scrollTop; setMany((n) => n + 30); requestAnimationFrame(() => { wait.current = false }) }
  const here = useS((s) => s.providers.find((x) => x.id === s.chats[path]?.doc.provider))
  const count = c?.doc.messages.length ?? 0, spot = useS((s) => (s.spot?.path === path ? s.spot.msg : ''))
  // Aramadan gelindiyse ileti yüklenene kadar geriye gidilir, sonra oraya kayılır.
  useEffect(() => {
    if (!spot || !c) return; let on = true; hold.current = null; stick.current = false
    void (async () => { for (let was = -1; on; ) { const x = get().chats[path], i = x?.doc.messages.findIndex((m) => m.id === spot) ?? -1; if (i >= 0) { setMany((n) => Math.max(n, x.doc.messages.length - i + 2)); break } if (!x?.more || x.doc.messages.length === was) break; was = x.doc.messages.length; await olderChat(path) }
      await new Promise((r) => setTimeout(r, 80)); if (!on) return; const el = box.current?.querySelector(`[data-msg="${CSS.escape(spot)}"]`); if (el) { stick.current = false; el.scrollIntoView({ block: 'center' }); el.classList.add('found'); setTimeout(() => el.classList.remove('found'), 2600) } else toast('İleti artık bu sohbette yok'); useS.setState({ spot: null }) })()
    return () => { on = false }
  }, [spot, !!c])
  // Önce son birkaç mesaj kurulur; alan dolmadıysa gerisi eklenir.
  useLayoutEffect(() => { const b = box.current; if (!b || !stick.current) return; if (count > many && b.scrollHeight < b.clientHeight + 300) { setMany((n) => n + 6); return } b.scrollTop = b.scrollHeight }, [c?.doc.messages, c?.asks, c?.queue, many, count])
  // Seçim başka yere basınca kalkarsa “Bu kısma cevap ver” de kalkar.
  useEffect(() => { const h = () => { if (!getSelection()?.toString().trim()) setQ(null) }; document.addEventListener('selectionchange', h); return () => document.removeEventListener('selectionchange', h) }, [])
  if (!c) return bad ? <Broken path={path} why={bad} retry={() => loadChat(path)} /> : <div className="empty">Açılıyor…</div>
  const ms = c.doc.messages.slice(-many)
  const pick = () => { const s = getSelection(), n = s?.anchorNode?.parentElement; const x = s?.toString().trim(); if (!x || !n?.closest('.bot') || !box.current?.contains(n)) return setQ(null); const r = s!.getRangeAt(0).getBoundingClientRect(), b = box.current.getBoundingClientRect(), k = b.width / box.current.offsetWidth; setQ({ text: x, x: Math.max(4, Math.min((r.left - b.left) / k, box.current.offsetWidth - 170)), y: (r.bottom - b.top) / k + box.current.scrollTop + 4 }) }
  return <div className="chat">
    <div className="log" ref={box} onContextMenu={(e) => { const s = getSelection()?.toString().trim(), n = e.target as HTMLElement, link = n.closest('a[href]')?.getAttribute('href') ?? ''; if (!s && !n.closest('.bot,.me')) return; const all = (n.closest('.bot,.me') as HTMLElement | null)?.querySelector('.md, span')?.parentElement?.innerText.trim() ?? '', text = s || [...(n.closest('.bot,.me')?.querySelectorAll('.md,.me span') ?? [])].map((x) => (x as HTMLElement).innerText).join('\n\n').trim() || all; if (!text) return; const quote = text.split('\n').map((l) => '> ' + l).join('\n') + '\n\n'; menu(e, [{ label: s ? 'Kopyala' : 'İletiyi kopyala', run: () => copy(text) }, { label: 'Bu kısma cevap ver', run: () => fillChat(path, quote) }, ...(/^https?:/.test(link) ? [{ label: 'Bağlantıyı aç', run: () => void api.openExternal(link) }, { label: 'Bağlantıyı kopyala', run: () => copy(link) }] : []), { label: 'Yeni sohbette sor', run: () => void once('sor' + path, () => make(dirOf(path), 'chat').then((p) => { if (p) { draft(p, quote); openTab(p, true) } })) }, { label: 'Not olarak kaydet', run: () => void make(dirOf(path), 'md', titleFor([{ role: 'user', parts: [{ t: 'text', text }] }]) || undefined, text + '\n').then((p) => p && toast(`${baseOf(p)} notu kaydedildi`)) }]) }} onMouseUp={() => setTimeout(pick)} onWheel={free} onPointerDown={free} onKeyDown={free} onScroll={(e) => { const b = e.currentTarget; if (!hold.current) stick.current = b.scrollHeight - b.scrollTop - b.clientHeight < 40; setFar(b.scrollHeight - b.scrollTop - b.clientHeight > 600); if (b.scrollTop < 250 && !stick.current) void more() }}>
      {(c.doc.messages.length > many || !!c.more) && <button className="opt dim" onClick={() => void more()}>Daha eski iletileri göster</button>}
      {!ms.length && <div className="hello"><Mark size={64} />{c.doc.instructions?.trim() && c.doc.role !== 'yardimci' ? <><b>{baseOf(path)}</b><p className="duty">{c.doc.instructions.trim()}</p></> : <><b>Ne üzerinde çalışalım?</b>{c.doc.role !== 'yardimci' && <span title={c.cwd}>{c.cwd.split(/[\\/]/).filter(Boolean).pop()} klasöründe{!!c.doc.dirs?.length && `, ${c.doc.dirs.length} ek klasörle`}</span>}{here && !here.found && !c.cwd.startsWith('ssh://') ? <Missing p={here} /> : <Hints path={path} helper={c.doc.role === 'yardimci'} />}</>}<button className="dim" onClick={() => useS.setState({ past: path })}>Eski bir konuşmayı sürdür…</button></div>}
      {ms.map((m) => <div key={m.id} data-msg={m.id}><Turn m={m} path={path} /></div>)}
      {c.asks.map((a) => <AskCard key={a.id} a={a} path={path} />)}
      {q && <button className="quote" style={{ left: q.x, top: q.y }} onPointerDown={(e) => { e.preventDefault(); fillChat(path, q.text.split('\n').map((l) => '> ' + l).join('\n') + '\n\n'); getSelection()?.removeAllRanges(); setQ(null) }}>Bu kısma cevap ver</button>}
    </div>
    {far && <button className="tolast" title="Son iletiye git" onClick={() => { const b = box.current!; hold.current = null; stick.current = true; b.scrollTo({ top: b.scrollHeight, behavior: 'smooth' }) }}><ChevronDown size={15} /></button>}
    {!!c.quiet && <div className="copybar quiet" role="status"><Clock size={12} /><span className="grow">{nameOf(c.doc.provider)} <Since from={c.quiet} /> ses vermiyor</span><button onClick={() => void api.chat.calm(path)}>Bekle</button><button className="danger" onClick={() => void attempt(api.chat.stop(path))}>Durdur</button></div>}
    {c.wait && <div className="carry">Bilgisayar yoğun{c.load ? ` (${c.load})` : ''}. Yer açılınca kendiliğinden başlayacak.</div>}
    {c.doc.copy && <CopyBar c={c} />}
    {c.doc.carry && c.doc.messages.length > 0 && <div className="carry">Sonraki iletinle birlikte bu konuşma da aktarılır.</div>}
    <Composer c={c} sent={() => { const b = box.current; hold.current = null; stick.current = true; if (b) b.scrollTop = b.scrollHeight }} />
  </div>
}
