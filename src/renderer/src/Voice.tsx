import { MAC, WINDOWS } from './os'
import { dec, EN } from '@shared/lang'
import { useEffect, useRef, useState } from 'react'
import type { VoiceState } from '@shared/types'
import { api, attempt, sure, toast, useS } from './store'
import { Mic } from './icons'

const mb = (n: number) => (n >= 1e9 ? `${dec((n / 1e9).toFixed(1))} GB` : `${Math.round(n / 1e6)} MB`)
export const useVoiceState = () => { const [s, set] = useState<VoiceState | null>(null); useEffect(() => { let on = true; void api.voice.state().then((x) => { if (on) set(x) }, () => {}); const off = api.on((e) => { if (e.type === 'voice') set(e.state) }); return () => { on = false; off() } }, []); return s }
/** İndirme ancak ne, nereden ve ne kadar olduğu gösterilip onaylanınca başlar. */
export const askVoice = (s: VoiceState) => sure('Sesle yazma kurulsun mu?', `İndir (${mb(s.size)})`, () => void attempt(api.voice.install()).then((r) => { if (r?.ready) toast('Sesle yazma hazır') }), `Whisper large-v3-turbo modeli Hugging Face’ten, onu çalıştıran whisper.cpp ise GitHub’dan iner. İndirme bir kez yapılır; sonra internetsiz çalışır ve sesin bilgisayarından çıkmaz.${s.gpu ? '' : ' NVIDIA ekran kartı bulunamadı: bir cümlenin yazıya çevrilmesi 10 saniye ya da daha uzun sürebilir.'}`)

/** 16 kHz, tek kanal, 16 bit WAV. */
export const wavOf = (d: Float32Array) => {
  const b = new ArrayBuffer(44 + d.length * 2), v = new DataView(b), s = (o: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)) }
  s(0, 'RIFF'); v.setUint32(4, 36 + d.length * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, d.length * 2, true)
  d.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true)); return b
}
/** En yüksek 30 ms'lik dilimin gücü: söz var mı, yalnız uğultu mu? */
export const loud = (d: Float32Array) => { let m = 0; for (let i = 0; i < d.length; i += 480) { let e = 0; const n = Math.min(480, d.length - i); for (let k = 0; k < n; k++) e += d[i + k] ** 2; m = Math.max(m, Math.sqrt(e / n)) } return m }
const flat = async (b: Blob) => { const a = new AudioContext(); try { const s = await a.decodeAudioData(await b.arrayBuffer()), o = new OfflineAudioContext(1, Math.max(1, Math.ceil(s.duration * 16000)), 16000), n = o.createBufferSource(); n.buffer = s; n.connect(o.destination); n.start(); return (await o.startRendering()).getChannelData(0) } finally { void a.close() } }

const MAX = 600
let busy: (() => void) | null = null
/** Mikrofonu aynı anda tek iş kullanır. */
export const takeMic = () => { if (busy) return false; busy = () => {}; return true }
export const freeMic = () => { busy = null }
export const noMic = (e: unknown) => toast((e as Error).name === 'NotFoundError' ? 'Mikrofon bulunamadı' : MAC ? 'Mikrofon açılamadı. Sistem Ayarları > Gizlilik ve Güvenlik > Mikrofon iznine bak.' : WINDOWS ? 'Mikrofon açılamadı. Windows ayarlarında Gizlilik > Mikrofon iznine bak.' : 'Mikrofon açılamadı. Sistemin mikrofon iznine bak.')
export const VoiceButton = ({ say, late }: { say: (text: string) => void; /** Kayıt sürerken ekran kapandıysa yazı buraya gider. */ late: (text: string) => void }) => {
  const s = useVoiceState(), [on, setOn] = useState<'' | 'rec' | 'text'>(''), [sec, setSec] = useState(0), dot = useRef<HTMLSpanElement>(null), rec = useRef<{ end: (keep: boolean) => void } | null>(null), alive = useRef(true), last = useRef({ say, late }); last.current = { say, late }
  useEffect(() => { alive.current = true; return () => { alive.current = false; rec.current?.end(true) } }, [])
  useEffect(() => { if (on !== 'rec') return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); rec.current?.end(false) } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true) }, [on])
  const start = async () => {
    if (!s) return; if (!s.able) return void api.copy(s.tool ?? '').then(() => toast(`Önce terminalde şunu çalıştır (kopyalandı): ${s.tool}`))
    if (s.got !== null) return sure('İndirme durdurulsun mu?', 'Durdur', () => void api.voice.cancel())
    if (!s.ready) return askVoice(s)
    if (busy) return toast('Mikrofon başka bir sohbette açık')
    let gone = false; busy = () => {}; setOn('rec'); setSec(0); rec.current = { end: () => { gone = true } }
    let m: MediaStream
    try { m = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }) }
    catch (e) { busy = null; rec.current = null; setOn(''); return noMic(e) }
    if (gone || !alive.current) { m.getTracks().forEach((t) => t.stop()); busy = null; rec.current = null; if (alive.current) setOn(''); return }
    void api.voice.warm().catch(() => {})
    const r = new MediaRecorder(m), parts: Blob[] = [], a = new AudioContext(), an = a.createAnalyser(), buf = new Float32Array(an.fftSize), t0 = Date.now(); let keep = true; a.createMediaStreamSource(m).connect(an)
    const tick = setInterval(() => { an.getFloatTimeDomainData(buf); let e = 0; for (const x of buf) e += x * x; if (dot.current) dot.current.style.transform = `scale(${1 + Math.min(1, Math.sqrt(e / buf.length) * 8)})`; const n = Math.floor((Date.now() - t0) / 1000); setSec(n); if (n >= MAX) rec.current?.end(true) }, 100)
    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data) }
    r.onstop = async () => {
      clearInterval(tick); void a.close(); m.getTracks().forEach((t) => t.stop()); busy = null; rec.current = null
      if (!keep) { if (alive.current) setOn(''); return }
      if (alive.current) setOn('text')
      try { const d = await flat(new Blob(parts, { type: r.mimeType })); if (d.length < 4800 || loud(d) < 0.006) { toast('Ses duyulmadı. Mikrofonunu denetle.'); return } const x = await api.voice.hear(wavOf(d)); if (x) { if (alive.current) last.current.say(x); else { last.current.late(x); toast('Söylediğin ileti taslağına eklendi') } } else toast('Söylediğin anlaşılamadı') }
      catch (e) { toast(String((e as Error).message ?? e).replace(/^Error invoking.*?Error: /, '')) } finally { if (alive.current) setOn('') }
    }
    // Mikrofon koparsa kayıt kendiliğinden biter; söylenen atılmaz, yazıya çevrilir.
    m.getAudioTracks()[0].onended = () => toast('Mikrofon bağlantısı koptu; söylediğin yazıya çevriliyor')
    rec.current = { end: (k) => { if (r.state === 'inactive') return; keep = k; r.stop() } }; r.start()
  }
  const down = s?.got != null && s.size > 0 ? Math.floor(100 * s.got / s.size) : null
  return <button data-voice disabled={on === 'text'} className={`tool voice ${on === 'rec' ? 'rec' : ''}`} title={on === 'rec' ? 'Bitir ve yaz (Esc: vazgeç)' : on === 'text' ? 'Yazıya çevriliyor' : down !== null ? `İndiriliyor: %${down}` : 'Sesle yaz'} onMouseDown={(e) => e.preventDefault()} onClick={() => (on === 'rec' ? rec.current?.end(true) : void start())}>
    {on === 'rec' ? <span className="vdot" ref={dot} /> : <Mic size={14} />}{on === 'rec' ? <span className="vt">{`Bitir ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`}</span> : on === 'text' ? <span className="vt">Yazılıyor…</span> : down !== null ? <span className="vt">{`%${down}`}</span> : <span className="lb">Sesle yaz</span>}</button>
}
/** Ayarlar satırları. */
export const VoiceRows = () => {
  const s = useVoiceState(), lang = useS((x) => x.settings.voice) ?? (EN ? 'en' : 'tr'); if (!s) return null
  return <><h3>Sesle yazma</h3><div className="set"><div><b>{s.got !== null ? `İndiriliyor: ${mb(s.got)} / ${mb(s.size)}` : s.ready ? 'Kurulu' : 'Kurulu değil'}</b><small>{!s.able ? `Önce terminalde şunu çalıştır: ${s.tool}` : s.ready ? `Whisper large-v3-turbo, ${s.gpu ? 'ekran kartında' : 'işlemcide'} çalışıyor. Sesin bilgisayarından çıkmaz.` : 'Türkçe ve İngilizce konuşmanı yazıya çevirir. İnternetsiz çalışır.'}</small></div>
    {s.got !== null ? <button onClick={() => void api.voice.cancel()}>Durdur</button> : s.ready ? <button onClick={() => sure('Sesle yazma kaldırılsın mı?', 'Kaldır', () => void attempt(api.voice.remove()), 'Model silinir. İstersen yeniden indirebilirsin.')}>Kaldır</button> : s.able && <button className="pri" onClick={() => askVoice(s)}>Kur…</button>}</div>
    <div className="set"><div><b>Konuşma dili</b></div><div className="seg">{([['tr', 'Türkçe'], ['en', 'İngilizce'], ['auto', 'Kendisi anlasın']] as const).map(([k, l]) => <button key={k} className={lang === k ? 'on' : ''} onClick={() => void api.settings.set({ voice: k }).then((settings) => useS.setState({ settings }))}>{l}</button>)}</div></div></>
}
