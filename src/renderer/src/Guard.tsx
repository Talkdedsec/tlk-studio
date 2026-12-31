import { Component, type ReactNode } from 'react'
import { api, attempt } from './store'

/** Bir ekran ya da kart hata verirse yalnız o durur, programın kalanı çalışmayı sürdürür. */
export class Guard extends Component<{ children: ReactNode; card?: boolean }, { bad?: string }> {
  state: { bad?: string } = {}
  static getDerivedStateFromError(e: unknown) { return { bad: String((e as Error)?.message ?? e) } }
  render() { return this.state.bad ? <div className="empty"><div><p>{this.props.card ? 'Bu kart açılamadı.' : 'Bu ekran açılamadı. Dosyaların yerinde duruyor.'}</p>{!this.props.card && <small>{this.state.bad}</small>}<p><button className="pri" onClick={() => this.setState({ bad: undefined })}>Yeniden dene</button></p></div></div> : this.props.children }
}
/** Okunamayan dosya: sonsuza dek “Açılıyor” yazmaz, dosyaya da dokunmaz. */
export const Broken = ({ path, why, retry }: { path: string; why: string; retry: () => void }) => <div className="empty"><div className="plate"><p>Bu dosya okunamadı. Üzerine bir şey yazılmadı.</p><small>{why}</small><p><button className="pri" onClick={retry}>Yeniden dene</button> <button onClick={() => void attempt(api.vault.reveal(path))}>Klasörde göster</button></p></div></div>
