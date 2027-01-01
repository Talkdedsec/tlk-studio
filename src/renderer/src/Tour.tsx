import { useEffect, useRef, useState } from 'react'
import { Check, Moon, Sun } from './icons'
import { Gallery, start } from './Layouts'
import { Bot } from './Bot'
import { Mark } from './Pixel'
import { NAMES, sceneOf } from '@shared/wallnames'
import { PIXWALLS, PixScene } from './Wall'
import { looking, api, moveIn, openTab, patchSettings, prefsAt, toast, useS } from './store'

const COLORS = ['#B6FF00', '#6fb1e8', '#8f8ce6', '#d987a8', '#dd7f64', '#d9a653'], STEPS = ['Yapay zekân', 'Görünüm', 'İlk masan']
/** İlk açılış: yapay zekâyı seç, görünümü seç, dolu bir masayla başla. */
export const Tour = () => (looking === undefined ? <TourIn /> : null)
const TourIn = () => {
  const done = useS((s) => s.settings.toured), s = useS((x) => x.settings), provs = useS((x) => x.providers), [i, setI] = useState(0), [wait, setWait] = useState(false), [out, setOut] = useState(false), skip = useRef<HTMLButtonElement>(null)
  useEffect(() => { setOut(false); if (done === 3) return; setI(0); void api.agents.providers().then((providers) => { useS.setState({ providers }); const f = providers.filter((p) => p.found); if (f.length && !f.some((p) => p.id === useS.getState().settings.provider)) void patchSettings({ provider: f[0].id }) }, () => {}) }, [done])
  if (done === 3) return null
  const end = () => { void patchSettings({ toured: 3 }); setWait(false) }, any = provs.some((p) => p.found)
  // Tek Esc turu kapatmaz: önce sorar, ikincisi “Atla” gibi çalışır. Basılı tutmak sayılmaz.
  const key = (e: React.KeyboardEvent) => { if (e.key !== 'Escape') return setOut(false); e.stopPropagation(); if (e.repeat) return; if (out) return end(); setOut(true); skip.current?.focus() }
  return <div className="veil first" onKeyDown={key} onPointerDown={() => setOut(false)}><div className="hello-box" role="dialog" aria-label="TLK Studio’ya hoş geldin">
    <aside><PixScene id={NAMES[sceneOf(s.wallpaper) ?? ''] ? sceneOf(s.wallpaper)! : 'nokta-bulut'} /><Mark size={44} /><h1>TLK Studio’ya<br />hoş geldin</h1><p>Yapay zekâ sohbetlerin, notların ve terminallerin tek masada.</p><ol>{STEPS.map((x, n) => <li key={x} className={n === i ? 'on' : n < i ? 'ok' : ''}><i>{n < i ? <Check size={12} /> : n + 1}</i>{x}</li>)}</ol><small>Tamamen ücretsiz. Hesap ya da üyelik yok.</small></aside>
    <section>
      {i === 0 && <>{!provs.length ? <><h2>Hangisiyle çalışacaksın?</h2><p role="status">Bilgisayarındaki programlara bakılıyor…</p></> : any ? <><h2>Hangisiyle çalışacaksın?</h2><p>Bilgisayarındaki programlar bulundu. Onlarda giriş yaptığın hesaplar kullanılır; istediğin sohbette değiştirebilirsin.</p></> : <><h2>Önce bir yapay zekâ kur</h2><p>Bilgisayarında henüz yok. Hangisine üyeysen onu seç; kurulum ve giriş burada yapılır.</p></>}<div className="ais">{provs.map((p) => <button key={p.id} aria-pressed={p.id === s.provider && p.found} className={p.id === s.provider && p.found ? 'on' : ''} onClick={() => (p.found ? void patchSettings({ provider: p.id }) : useS.setState({ kur: p.id }))}><em><Bot id={p.id} size={40} /></em><span><b>{p.name}</b><small>{p.found ? 'Hazır' : 'Kurulu değil'}</small></span>{!p.found && <u>Kur</u>}{p.id === s.provider && p.found && <Check size={16} />}</button>)}</div>{!any && provs.length > 0 && <p>Şimdi kurmak istemezsen not ve kartlarla başlayabilirsin.</p>}</>}
      {i === 1 && <><h2>Nasıl görünsün?</h2><p>İstediğin zaman Ayarlar’dan değiştirebilirsin.</p><div className="looks">{([['dark', 'Koyu', Moon], ['light', 'Açık', Sun]] as const).map(([k, l, I]) => <button key={k} aria-pressed={s.theme === k} className={`${k} ${s.theme === k ? 'on' : ''}`} onClick={() => void patchSettings({ theme: k })}><span className="mock"><i /><b><u /><u /><u /></b></span><em><I size={14} />{l}</em></button>)}</div><h3>Arka plan</h3><div className="walls"><button className={s.wallpaper === '' ? 'on' : ''} title="Düz" onClick={() => void patchSettings({ wallpaper: '' })}><i className="none" /></button>{PIXWALLS.map(([k, l]) => <button key={k} title={l} aria-label={l} className={sceneOf(s.wallpaper) === k ? 'on' : ''} onClick={() => void patchSettings({ wallpaper: k })}><PixScene id={k} still cell={2} /></button>)}</div><h3>Vurgu rengi</h3><div className="swatches flat">{COLORS.map((c) => <button key={c} className={c === s.accent ? 'on' : ''} style={{ background: c }} title={c} aria-label={c} onClick={() => void patchSettings({ accent: c })} />)}</div></>}
      {i === 2 && <><h2>Dolu bir masayla başla</h2><p>Birini seç, kartları kurulu gelsin. Dosyalar senindir; sil, taşı, değiştir.</p><Gallery pick={(l) => { if (wait) return; setWait(true); void start(l).then(end, (e) => { setWait(false); toast(String(e.message ?? e)) }) }} /><h3>Başka programdan mı geçiyorsun?</h3><p>Claude Code, Codex, Cursor ve benzerlerindeki becerilerini, MCP bağlantılarını ve API’lerini buraya alabilirsin.</p><div className="row">{any && <button className="start" onClick={() => { end(); void moveIn() }}>{`${provs.find((p) => p.id === s.provider)?.name ?? 'Yapay zekâ'} incelesin, eksikleri söylesin`}</button>}<button onClick={() => { openTab('ana:'); end(); prefsAt('bring') }}>Kendim seçeyim</button></div></>}
      <footer><button ref={skip} onClick={end}>Atla</button>{out && <small role="status">Turu atlamak için Esc’ye bir kez daha bas.</small>}<span className="grow" />{i > 0 && <button onClick={() => setI(i - 1)}>Geri</button>}{i < 2 ? <button autoFocus className="pri" onClick={() => setI(i + 1)}>Devam</button> : <button onClick={() => { openTab('ana:'); end() }}>Boş başla</button>}</footer>
    </section></div></div>
}
