import { WINDOWS } from './os'
import { useEffect, useState } from 'react'
import type { ProviderInfo } from '@shared/types'
import { Bot } from './Bot'
import { Term, killTerm } from './Cards'
import { api, get, patchSettings, toast, useS } from './store'

/** Kurulu programları yeniden arar; seçili yapay zekâ yoksa yeni bulunan seçilir. */
const look = async () => { const providers = await api.agents.providers(); useS.setState({ providers, models: {} }); const f = providers.filter((p) => p.found); if (f.length && !f.some((p) => p.id === get().settings.provider)) void patchSettings({ provider: f[0].id }); return providers }
/** Bir yapay zekâyı programın içinden kurar ve giriş ekranını açar. */
export const Install = () => {
  const id = useS((s) => s.kur), p = useS((s) => s.providers).find((x) => x.id === id), [busy, setBusy] = useState(false), [stop, setStop] = useState(false)
  useEffect(() => setStop(false), [id, p?.found])
  // Kurulum sürerken arada bakılır; bitince yazı kendiliğinden değişir.
  useEffect(() => { if (!id) return; const t = setInterval(() => { if (!get().providers.find((x) => x.id === id)?.found) void look().catch(() => {}) }, 4000); return () => clearInterval(t) }, [id])
  if (!id || !p) return null
  // Süren kurulum tek yanlış tıkla kesilmez.
  const end = async () => { if (!p.found && !stop) return setStop(true); setBusy(true); const l = await look().catch(() => get().providers); setBusy(false); killTerm('kur:' + id); useS.setState({ kur: null }); const now = l.find((x) => x.id === id); toast(now?.found ? `${p.name} hazır` : `${p.name} kurulmadı. İstediğin zaman Ayarlar’dan kurabilirsin.`) }
  return <div className="veil over"><div className="kur" role="dialog" aria-label={`${p.name} kurulumu`}>
    <header><Bot id={id} size={30} /><div><b>{p.found ? `${p.name} kuruldu` : `${p.name} kuruluyor`}</b><small>{p.found ? 'Şimdi aşağıdan hesabına gir. TLK Studio şifreni görmez.' : WINDOWS ? 'Windows sorarsa onayla. Bitince giriş ekranı burada açılır.' : 'Şifre istenirse bu bilgisayarın şifresini yaz. Bitince giriş ekranı burada açılır.'}</small></div></header>
    <Term key={id} id={'kur:' + id} of="" />
    <footer>{stop ? <small role="status">Kurulum sürüyorsa yarıda kalır.</small> : <code>{p.hint}</code>}<button className="pri" disabled={busy} onClick={() => void end()}>{p.found ? 'Girişi yaptım, kapat' : stop ? 'Yine de kapat' : 'Kapat'}</button></footer></div></div>
}
/** Sohbetin yapay zekâsı bu bilgisayarda yoksa boş sohbette görünür. */
export const Missing = ({ p }: { p: ProviderInfo }) => <><p className="dim">{`${p.name} bu bilgisayarda kurulu değil.`}</p>{!p.id.startsWith('ozel-') && <button className="pri" onClick={() => useS.setState({ kur: p.id })}>{`${p.name} kur`}</button>}</>
