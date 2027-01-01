import { ChevronDown, Folder } from './icons'
import { extOf } from '@shared/canvas'
import { Bot } from './Bot'
import { nameOf } from './names'
import { api, attempt, get, menu, prefsAt, useS, type MenuItem } from './store'

/** Kart ve odak bölmesinin ortak başlığı: ad, yapay zekâ, çalışma klasörü. */
export const Head = ({ path, title }: { path?: string; title: string }) => {
  const chat = !!path && extOf(path) === 'chat', st = useS((s) => (path ? s.stat[path] ?? (chat ? s.chats[path]?.status : undefined) : undefined)), doc = useS((s) => (chat ? s.chats[path!]?.doc : undefined)), cwd = useS((s) => (chat ? s.chats[path!]?.cwd : undefined))
  const pick = (e: React.MouseEvent) => { const l: MenuItem[] = get().providers.filter((p) => p.found && p.id !== doc!.provider).map((p) => ({ bot: p.id, label: `${p.name} ile sürdür`, run: () => void attempt(api.chat.set(path!, { provider: p.id })) })); menu(e, l.length ? l : [{ label: 'Başka kurulu yapay zekâ yok', off: true }, { label: 'Yapay zekâ ayarları…', run: () => prefsAt('ai') }]) }
  return <>{doc && <span className={`face ${st ?? ''}`}><Bot id={doc.provider} size={22} /></span>}{(doc ? st === 'needs' || st === 'error' : chat || st) && <i className={`dot ${st ?? ''}`} />}{doc?.icon && <span>{doc.icon}</span>}<b title={title}>{title}</b>
    {doc && <button className="prov" title="Yapay zekâyı değiştir" onPointerDown={(e) => e.stopPropagation()} onClick={pick}>{nameOf(doc.provider)}<ChevronDown size={11} /></button>}<span className="grow" />
    {cwd && <small className="where" title={[cwd, ...(doc?.dirs ?? [])].join('\n')}><Folder size={12} />{cwd.split(/[\\/]/).filter(Boolean).pop()}{!!doc?.dirs?.length && ` +${doc.dirs.length}`}</small>}</>
}
/** Tam ekran sohbette üst satır: kim çalışıyor, hangi klasörde. */
export const Who = ({ path }: { path: string }) => {
  const doc = useS((s) => s.chats[path]?.doc), cwd = useS((s) => s.chats[path]?.cwd); if (!doc) return null
  return <><span className="grow" /><em className="who"><Bot id={doc.provider} size={15} />{nameOf(doc.provider)}</em>{cwd && <em className="who" title={[cwd, ...(doc.dirs ?? [])].join('\n')}><Folder size={12} />{cwd.split(/[\\/]/).filter(Boolean).pop()}</em>}</>
}
