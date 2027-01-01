import { LOC } from '@shared/lang'
import { useEffect, useState } from 'react'
import type { Provider, RaceDoc } from '@shared/types'
import { raceOf } from '@shared/board'
import { plain } from '@shared/canvas'
import { Bot } from './Bot'
import { Broken } from './Guard'
import { Check, Plus, X } from './icons'
import { nameOf } from './names'
import { DiffText } from './Files'
import { span } from './util'
import { api, attempt, loadChat, openTab, sure, toast, useS, why } from './store'

type File = { path: string; add: number; del: number; text: string }
/** Başlamamış yarışın yazısı ve seçimleri sekme değişince kaybolmaz. */
const drafts = new Map<string, { t: string; who: Provider[] | null }>()
const Setup = ({ path, d }: { path: string; d: RaceDoc }) => {
  const provs = useS((s) => s.providers).filter((p) => p.found), [t, setT] = useState(drafts.get(path)?.t ?? d.text), [who, setWho] = useState(drafts.get(path)?.who ?? null), [ok, setOk] = useState<{ ok: boolean; why?: string; dirty: number } | null>(null), [busy, setBusy] = useState(false)
  const look = () => { setOk(null); void api.race.check(path).then(setOk, (e) => setOk({ ok: false, why: why(e), dirty: 0 })) }; useEffect(look, [path])
  useEffect(() => { drafts.set(path, { t, who }) }, [path, t, who])
  const l = who ?? (provs.length ? [provs[0].id, (provs[1] ?? provs[0]).id] : []), put = (i: number, p: Provider) => setWho(l.map((x, k) => (k === i ? p : x)))
  const can = !busy && !!ok?.ok && !!t.trim() && l.length > 1
  const go = async () => { if (!can) return; setBusy(true); if (await attempt(api.race.start(path, t, l).then(() => true))) drafts.delete(path); setBusy(false) }
  return <div className="race new"><div className="rset"><h2>Aynı işi yan yana yaptır</h2><p className="dim">Her yapay zekâ klasörün ayrı bir kopyasında çalışır. Bitince sonuçlara bakıp birini seçersin; yalnız seçtiğin sonuç ana klasöre gelir.</p>
    <textarea aria-label="Yapılacak iş" rows={5} placeholder="Ne yapılsın?" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void go() } }} />
    <div className="rwho">{l.map((p, i) => <span key={i}><Bot id={p} size={18} /><select aria-label={`${i + 1}. yapay zekâ`} value={p} onChange={(e) => put(i, e.target.value as Provider)}>{provs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>{l.length > 2 && <button title="Çıkar" onClick={() => setWho(l.filter((_, k) => k !== i))}><X size={12} /></button>}</span>)}{l.length > 0 && l.length < 4 && <button onClick={() => setWho([...l, provs[l.length % provs.length].id])}><Plus size={13} />Bir tane daha</button>}{!provs.length && <small>Kurulu yapay zekâ yok. Ayarlar’dan bağlayabilirsin.</small>}</div>
    {ok && !ok.ok && <div className="row"><p className="err grow">{ok.why}</p><button onClick={look}>Yeniden dene</button></div>}{!!ok?.dirty && <p className="warn">{`Klasörde Git’e kaydedilmemiş ${ok.dirty} dosya var. Kopyalar son Git kaydından açılır, bu değişiklikler yarışa girmez.`}</p>}
    <div className="row"><small className="grow">Her yapay zekâ kendi hakkından harcar.</small><button className="pri" disabled={!can} title="Başlat (Ctrl+Enter)" onClick={() => void go()}>{busy ? 'Kopyalar hazırlanıyor…' : 'Başlat'}</button></div></div></div>
}
export const Race = ({ path, v }: { path: string; v?: number }) => {
  const [d, set] = useState<RaceDoc | null>(null), [bad, setBad] = useState(''), stat = useS((s) => s.stat), chats = useS((s) => s.chats), [files, setFiles] = useState<Record<string, File[] | null>>({}), [at, setAt] = useState(''), [busy, setBusy] = useState(false), [again, setAgain] = useState(0)
  useEffect(() => { let on = true; void api.vault.read(path).then((t) => { if (on) { set(raceOf(t)); setBad('') } }).catch((e) => on && setBad(why(e))); return () => { on = false } }, [path, v, again])
  const runs = d?.runs ?? [], key = runs.map((r) => `${r.chat}:${stat[r.chat]}`).join('|'), busyOf = (c: string) => stat[c] === 'working' || stat[c] === 'needs'
  useEffect(() => { for (const r of runs) loadChat(r.chat) }, [runs.map((r) => r.chat).join('|')])
  useEffect(() => { if (!d || d.shut) return; let on = true; for (const r of runs) if (!busyOf(r.chat)) void api.chat.copyDiff(r.chat).then((l) => { if (on) setFiles((f) => ({ ...f, [r.chat]: l })) }, () => { if (on) setFiles((f) => ({ ...f, [r.chat]: f[r.chat] ?? null })) }); return () => { on = false } }, [key, d?.shut])
  if (bad) return <Broken path={path} why={bad} retry={() => setAgain(again + 1)} />; if (!d) return <div className="empty">Açılıyor…</div>
  if (!runs.length) return <Setup path={path} d={d} />
  const going = runs.some((r) => busyOf(r.chat)), all = [...new Set(runs.flatMap((r) => files[r.chat]?.map((f) => f.path) ?? []))].sort(), now = all.includes(at) ? at : all[0]
  const end = async (chat?: string) => { setBusy(true); const r = await attempt(api.race.pick(path, chat)); setBusy(false); if (r) toast(r.left.length ? `Şu kopyalar kaldırılamadı: ${r.left.join(', ')}. Birazdan yeniden dene.` : chat ? `${r.files} dosya ana klasöre getirildi` : 'Yarış kapandı, hiçbir değişiklik alınmadı') }
  const pick = (chat: string, name: string) => sure(`${name} seçilsin mi?`, 'Bunu al', () => void end(chat), 'Bunun yaptığı değişiklikler ana klasöre gelir. Ötekilerin kopyaları kaldırılır; sohbetleri durur.')
  return <div className="race"><div className="rtop"><p title={d.text}>{d.text}</p>{going ? <button onClick={() => void attempt(api.race.stop(path))}>Hepsini durdur</button> : !d.shut && (d.pick ? <button disabled={busy} onClick={() => void end()}>Kopyaları kaldır</button> : <button disabled={busy} onClick={() => sure('Hiçbiri alınmasın mı?', 'Hiçbirini alma', () => void end(), 'Bütün kopyalar kaldırılır, ana klasör olduğu gibi kalır. Sohbetler durur.')}>Hiçbirini alma</button>)}</div>
    <div className="lanes" style={{ '--n': runs.length } as React.CSSProperties}>{runs.map((r, i) => {
      const c = chats[r.chat], st = stat[r.chat], m = c?.doc.messages.findLast((x) => x.role === 'assistant'), l = files[r.chat], same = runs.filter((x) => x.provider === r.provider).length > 1, name = nameOf(r.provider) + (same ? ` ${runs.slice(0, i + 1).filter((x) => x.provider === r.provider).length}` : ''), f = l?.find((x) => x.path === now), add = l?.reduce((a, x) => a + x.add, 0) ?? 0, del = l?.reduce((a, x) => a + x.del, 0) ?? 0
      const text = m?.parts.filter((p) => p.t === 'text').map((p) => p.text).at(-1) ?? ''
      return <section key={r.chat} className={d.pick === r.chat ? 'won' : ''}><header><Bot id={r.provider} size={18} /><b>{name}</b><span className="grow" />{busyOf(r.chat) ? <span className="st"><i className={`dot ${st}`} />{st === 'needs' ? 'Cevap bekliyor' : c?.wait ? 'Sırada bekliyor' : 'Çalışıyor'}</span> : m?.error ? <span className="st err">Durdu</span> : d.pick === r.chat ? <span className="st"><Check size={12} />Seçildi</span> : <span className="st">Bitti</span>}</header>
        <dl><div><dt>Süre</dt><dd>{m?.end ? span(m.end - m.ts) : '–'}</dd></div><div><dt>Token</dt><dd>{m?.tokens ? m.tokens.toLocaleString(LOC) : '–'}</dd></div>{!d.shut && <div><dt>Dosya</dt><dd>{l ? <>{l.length} <em className="add">+{add}</em> <em className="del">−{del}</em></> : '–'}</dd></div>}</dl>
        <p className={`say ${m?.error ? 'err' : ''}`}>{m?.error || plain(text.slice(0, 1200)) || (c?.wait ? 'Bilgisayar yoğun. Yer açılınca kendiliğinden başlayacak.' : 'Henüz cevap yok')}</p>
        {!!all.length && !d.shut && <div className="one">{f ? <DiffText t={f.text.replace(/^new file mode \d+\n/m, '')} /> : <span className="dim">{l ? 'Bu dosyaya dokunmadı' : busyOf(r.chat) ? 'Bitince burada görünecek' : l === null ? 'Değişiklikler okunamadı' : 'Okunuyor…'}</span>}</div>}
        <footer><button onClick={() => openTab(r.chat)}>Sohbeti aç</button><span className="grow" />{!d.pick && !d.shut && <button className="pri" disabled={going || busy || !l?.length} title={going ? 'Hepsi bitince seçebilirsin' : l && !l.length ? 'Hiçbir dosyayı değiştirmedi' : undefined} onClick={() => pick(r.chat, name)}>Bunu seç</button>}</footer></section> })}</div>
    {all.length > 1 && !d.shut && <nav aria-label="Karşılaştırılan dosya">{all.map((p) => <button key={p} aria-pressed={p === now} className={p === now ? 'on' : ''} onClick={() => setAt(p)}>{p}</button>)}</nav>}
  </div>
}
