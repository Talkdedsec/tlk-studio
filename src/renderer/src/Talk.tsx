import { EN } from '@shared/lang'
import { Ear, aloud, choose, exact, order } from '@shared/ear'
import { useEffect, useRef } from 'react'
import { create } from 'zustand'
import type { Ask, ChatState, Message, Provider } from '@shared/types'
import { alone, api, attempt, get, loadChat, loadModels, movers, patchSettings, toast, useS, why } from './store'
import { askVoice, freeMic, noMic, takeMic, wavOf } from './Voice'
import { Mic, X } from './icons'
import { nameOf } from './names'

/** Yardımcıyla elleri kullanmadan konuşma: mikrofon açık kalır, her cümle Yardımcı'ya gider, cevap sesli okunur. */
type Phase = 'off' | 'open' | 'hear' | 'text' | 'say'
export const useTalk = create<{ phase: Phase; path: string; heard: string; ask: boolean }>(() => ({ phase: 'off', path: '', heard: '', ask: false }))
const put = useTalk.setState, now = useTalk.getState
const IDLE = 600000
let end: (() => void) | null = null, level: ((v: number) => void) | null = null, told = new Set<string>(), part: { id: string; a: Record<string, string> } = { id: '', a: {} }

const LANG = () => { const v = get().settings.voice; return v === 'tr' || v === 'en' ? v : EN ? 'en' : 'tr' }
/** Yalnız bilgisayardaki sesler: cevap internete gitmez. */
const voiceOf = () => { const l = speechSynthesis.getVoices().filter((v) => v.localService && v.lang.toLowerCase().startsWith(LANG())); return l.find((v) => v.default) ?? l[0] }
/** mid: kullanıcı cümlenin ortasında; cevap sözünü kesmez, bitince okunur. */
let line: string[] = [], talking = false, mid = false, watch: ReturnType<typeof setTimeout> | undefined
const quiet = () => { line = []; talking = false; clearTimeout(watch); speechSynthesis.cancel() }
const next = () => {
  clearTimeout(watch); const t = line.shift(), v = voiceOf()
  // Son sözün yankısı mikrofona girmesin.
  if (!t || !v) { line = []; return void setTimeout(() => { if (line.length) return next(); talking = false; if (now().phase === 'say') put({ phase: 'open' }) }, 350) }
  const u = new SpeechSynthesisUtterance(t); u.voice = v; u.lang = v.lang; let done = false
  const go = () => { if (done) return; done = true; if (talking) next() }; u.onend = go; u.onerror = go; watch = setTimeout(go, 4000 + t.length * 150); speechSynthesis.speak(u)
}
const say = (t: string) => { if (!t || now().phase === 'off' || get().settings.spoken === false || !voiceOf()) return; line.push(t); speak() }
const speak = () => { if (talking || mid || !line.length) return; talking = true; put({ phase: 'say' }); next() }

const tail = (m: Message) => { const i = m.parts.findLastIndex((p) => p.t === 'step'), x = m.parts.slice(i + 1).filter((p) => p.t === 'text'); return (x.length ? x : m.parts.filter((p) => p.t === 'text')).map((p) => (p.t === 'text' ? p.text : '')).join('\n') }
const openQ = (a: Ask) => a.questions?.find((q) => !(part.id === a.id && q.id in part.a))
const readAsk = (a: Ask) => {
  if (a.kind === 'question') { const q = openQ(a); return q ? `${q.text} ${q.options.map((o, i) => `${i + 1}: ${o.label}`).join('. ')}` : '' }
  if (a.kind === 'plan') return `Plan hazır. ${aloud(a.detail ?? '', 260)} “İzin ver” ya da “reddet” de.`
  const x = job(a); return `İzin istiyor. ${x.text} ${x.whole ? '“İzin ver” ya da “reddet” de.' : 'Devamı ekranda. Okuyup ekrandan izin ver ya da “reddet” de.'}`
}
const job = (a: Ask) => exact(`${a.title}. ${a.detail ?? ''}`)
/** Ekranda cevap bekleyen sorunun kimliği; söz, başladığı andaki soruya sayılır. */
const due = () => { const a = get().chats[now().path]?.asks[0]; return a ? a.id + (openQ(a)?.id ?? '') : '' }
/** Sohbet değişince: yeni soru ve biten cevap okunur. */
const look = (c?: ChatState) => {
  if (!c) return; const a = c.asks[0]; put({ ask: !!a })
  if (a) { const k = a.id + (openQ(a)?.id ?? ''); if (!told.has(k)) { told.add(k); say(readAsk(a)) } return }
  for (const m of c.doc.messages.slice(-4)) if (m.role === 'assistant' && m.end && !told.has(m.id)) { told.add(m.id); if (m.error !== 'Durduruldu') say(m.error ? `Hata: ${aloud(m.error, 160)}` : aloud(tail(m))) }
}
const took = (t: string, to: string) => {
  const p = now().path, c = get().chats[p], a = c?.asks[0], o = order(t); put({ heard: t })
  if (o === 'off') return stopTalk()
  if (o === 'stop') { quiet(); put({ phase: 'open' }); return void attempt(api.chat.stop(p)) }
  // Söz söylenirken bu soru yoktu: cevap sayılmaz, soru yeniden okunur. Kapanmış sorunun “izin ver”i de iletilmez.
  if (to !== due()) { if (a) return say(readAsk(a)); if (o) return }
  if (a?.kind === 'question') {
    const q = openQ(a); if (!q) return; if (o === 'skip') return void attempt(api.chat.decide(p, a.id, { ok: false }))
    if (part.id !== a.id) part = { id: a.id, a: {} }; part.a[q.id] = choose(t, q.options.map((x) => x.label))
    if (openQ(a)) look(c); else void attempt(api.chat.decide(p, a.id, { ok: true, answers: part.a })); return
  }
  // İzin yalnız tam sözle ve bir kez verilir; başka söz ne izin sayılır ne de iletilir.
  if (a && o === 'yes' && a.kind === 'tool' && !job(a).whole) return say('Bu uzun; okuyup ekrandan izin ver.')
  if (a) { if (o === 'yes' || o === 'no') return void attempt(api.chat.decide(p, a.id, { ok: o === 'yes' })); return say('Önce “izin ver” ya da “reddet” de.') }
  void api.chat.send(p, t).catch((e) => toast(why(e)))
}
/** Konuşma başlarken bitmiş cevaplar yeniden okunmaz; yazılmakta olan bitince okunur. */
const old = (c: ChatState) => { for (const x of c.doc.messages) if (x.role !== 'assistant' || x.end) told.add(x.id) }
movers.add((fix) => { const p = now().path; if (p && fix(p) !== p) put({ path: fix(p) }) })
export const stopTalk = () => { end?.(); end = null }
export const startTalk = async () => {
  if (alone || now().phase !== 'off') return
  const s = await attempt(api.voice.state()); if (!s) return
  if (!s.able) return void api.copy(s.tool ?? '').then(() => toast(`Önce terminalde şunu çalıştır (kopyalandı): ${s.tool}`))
  if (s.got !== null) return toast('Ses modeli iniyor; bitince yeniden dene')
  if (!s.ready) return askVoice(s)
  if (!takeMic()) return toast('Mikrofon başka bir sohbette açık')
  let gone = false, m: MediaStream | undefined, ctx: AudioContext | undefined, off = () => {}, clock: ReturnType<typeof setInterval> | undefined
  const shut = () => { if (gone) return; gone = true; mid = false; quiet(); off(); clearInterval(clock); m?.getTracks().forEach((t) => t.stop()); void ctx?.close(); freeMic(); part = { id: '', a: {} }; put({ phase: 'off', heard: '', ask: false }); if (end === shut) end = null }
  end = shut; put({ phase: 'open', heard: '' })
  try {
    const path = await api.chat.assistant(); if (gone) return
    loadChat(path); put({ path }); useS.setState({ dock: true, dockKind: 'helper' })
    try { m = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }) } catch (e) { shut(); return noMic(e) }
    if (gone) return m.getTracks().forEach((t) => t.stop())
    void api.voice.warm().catch(() => {}); speechSynthesis.getVoices()
    told = new Set(); const c0 = get().chats[path]; if (c0) old(c0); let known = !!c0
    off = useS.subscribe((n, o) => {
      const p = now().path, c = n.chats[p]; if (c === o.chats[p] || !c) { if (!n.paths.has(p) && (o.paths.has(p) || o.chats[p])) { shut(); toast('Yardımcı sohbeti silindi, konuşma kapandı') } else if (!c && o.chats[p]) loadChat(p); return }
      if (!known) { known = true; old(c) } look(c)
    })
    let at = Date.now(), to = '', jobs = Promise.resolve()
    const ear = new Ear(), a = ctx = new AudioContext({ sampleRate: 16000 }), src = a.createMediaStreamSource(m), node = a.createScriptProcessor(1024, 1, 1)
    node.onaudioprocess = (e) => {
      const d = e.inputBuffer.getChannelData(0); if (gone) return; if (talking) { at = Date.now(); return ear.reset() }
      const on = ear.speaking, w = ear.feed(d); if (!on && ear.speaking) to = due(); let g = 0; for (const x of d) g += x * x; level?.(Math.sqrt(g / d.length))
      mid = ear.speaking; if (!mid && !w) { speak(); if (talking) return }
      if (ear.speaking) { at = Date.now(); if (now().phase === 'open') put({ phase: 'hear' }) } else if (!w && now().phase === 'hear') put({ phase: 'open' })
      if (w) { const q = to; put({ phase: 'text' }); jobs = jobs.then(async () => { const t = await api.voice.hear(wavOf(w)); if (gone) return; if (now().phase === 'text') put({ phase: 'open' }); if (t) took(t, q) }).catch((x) => { if (!gone) { put({ phase: 'open' }); toast(why(x)) } }) }
    }
    src.connect(node); node.connect(a.destination)
    m.getAudioTracks()[0].onended = () => { if (!gone) { shut(); toast('Mikrofon bağlantısı koptu, konuşma kapandı') } }
    clock = setInterval(() => { const c = get().chats[now().path]; if (c?.status === 'working') at = Date.now(); if (Date.now() - at > IDLE) { shut(); toast('10 dakikadır ses yok, mikrofon kapandı') } }, 5000)
  } catch (e) { shut(); toast(why(e)) }
}
export const flipTalk = () => (now().phase === 'off' ? void startTalk() : stopTalk())

const WORD: Record<Exclude<Phase, 'off'>, string> = { open: 'Dinliyorum', hear: 'Duyuyorum…', text: 'Anlıyorum…', say: 'Konuşuyorum' }
/** Yardımcının üstündeki konuşma satırı. */
export const TalkBar = () => {
  const { phase, heard, ask, path } = useTalk(), busy = useS((s) => s.chats[path]?.status === 'working'), dot = useRef<HTMLElement>(null)
  useEffect(() => { level = (v) => { if (dot.current) dot.current.style.transform = `scale(${1 + Math.min(1, v * 8)})` }; return () => { level = null } }, [])
  if (alone) return null
  if (phase === 'off') return <div className="voicebar"><button className="go" onClick={() => void startTalk()}><Mic size={15} />Sesle konuş</button><small>Mikrofon açık kalır; söylediğini yapar, cevabı okur.</small></div>
  return <div className="voicebar on" role="status"><i ref={dot} /><div><b>{ask && phase === 'open' ? 'Cevabını bekliyorum' : busy && phase === 'open' ? 'Çalışıyor, dinliyorum' : WORD[phase]}</b><small title={heard}>{heard ? `“${heard}”` : 'Durdurmak için “dur”, kapatmak için “mikrofonu kapat” de.'}</small></div>
    {phase === 'say' && <button onClick={() => { quiet(); put({ phase: 'open' }) }}>Sustur</button>}<button title="Mikrofonu kapat" onClick={stopTalk}><X size={13} />Kapat</button></div>
}
/** Mikrofon açıkken üst çubukta hep görünür. */
export const TalkPill = () => { const on = useTalk((s) => s.phase !== 'off'); return on ? <button className="talkpill" title="Mikrofonu kapat" onClick={stopTalk}><i />Mikrofon açık</button> : null }

/** Ayarlar → Yardımcı. */
export const HelperPage = () => {
  const s = useS((x) => x.settings), provs = useS((x) => x.providers).filter((p) => p.found), models = useS((x) => x.models), all = useS((x) => x.chats), path = useS((x) => x.helper)
  useEffect(() => { void attempt(api.chat.assistant()).then((p) => { if (p) { useS.setState({ helper: p }); loadChat(p) } }) }, [])
  const c = all[path], who = c?.doc.provider, model = c?.doc.model ?? '', list = who ? models[who] : undefined
  useEffect(() => { if (who) loadModels(who) }, [who])
  const set = (provider: Provider, m?: string) => void attempt((async () => { if (provider !== who) await api.chat.set(path, { provider }); await api.chat.set(path, { model: m }); await patchSettings({ helper: { provider, model: m } }) })())
  return <><p className="dim">Yardımcı programı senin yerine kullanır: sohbet açar, yazar, gönderir, tuvali düzenler. Yazarak ya da konuşarak anlatabilirsin.</p>
    <div className="set"><div><b>Yapay zekâ</b></div>{!provs.length ? <small className="dim">Kurulu yapay zekâ yok</small> : <div className="seg wrap" role="group" aria-label="Yapay zekâ">{provs.map((p) => <button key={p.id} disabled={!c} aria-pressed={p.id === who} className={p.id === who ? 'on' : ''} onClick={() => p.id !== who && set(p.id)}>{p.name}</button>)}</div>}</div>
    <div className="set"><div><b>Model</b><small>Hızlı bir model konuşurken daha çabuk cevap verir.</small></div><select aria-label="Model" disabled={!c} value={model} onChange={(e) => who && set(who, e.target.value || undefined)}><option value="">Varsayılan</option>{model && !list?.some((m) => m.id === model) && <option value={model}>{model}</option>}{list?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
    <div className="set"><div><b>Yetki</b><small>{c?.doc.permission === 'full' ? 'Sınırsız: işleri sormadan yapar.' : 'Sınırsız değilse bazı işleri önce sana sorar.'}</small></div><div className="seg" role="group" aria-label="Yetki">{([['ask', 'Önce sor'], ['edits', 'Düzenleyebilir'], ['full', 'Sınırsız']] as const).map(([k, l]) => <button key={k} disabled={!c} aria-pressed={c?.doc.permission === k} className={c?.doc.permission === k ? 'on' : ''} onClick={() => void attempt(api.chat.set(path, { permission: k }))}>{l}</button>)}</div></div>
    <div className="set"><div><b>Cevabı sesli oku</b><small>Sesle konuşurken çalışır. Bilgisayarındaki sesi kullanır.</small></div><input type="checkbox" role="switch" aria-label="Cevabı sesli oku" className="switch" checked={s.spoken !== false} onChange={(e) => void patchSettings({ spoken: e.target.checked })} /></div>
    <p className="dim">{`Konuşmayı başlatmak için Yardımcı panelindeki “Sesle konuş” düğmesine ya da kısayola bas. ${who ? nameOf(who) : 'Yardımcı'} her cümleni duyar; odadaki başka konuşmalar da ona gidebilir. 10 dakika ses gelmezse mikrofon kapanır.`}</p></>
}
