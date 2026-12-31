import type { BoardDoc, Provider, RaceDoc, Task } from './types'
import { id } from './canvas'
// Pano ve yarış dosyaları elle ya da bir ajan tarafından bozulmuş olabilir; ana süreç de ekran da bu süzgeçten okur.
export const COLS = ['todo', 'run', 'done'] as const
const str = (v: unknown, n: number) => String(v ?? '').slice(0, n)
/** Dosya elle ya da bir ajan tarafından bozulmuş olabilir; tanınmayan alanlar atılır. */
export const boardOf = (raw: string): BoardDoc => {
  const d = JSON.parse(raw || '{}'), had = new Set<string>()
  const tasks = (Array.isArray(d.tasks) ? d.tasks : []).filter((t: any) => t && typeof t === 'object' && typeof t.title === 'string' && t.title.trim()).slice(0, 500).map((t: any): Task => {
    let i = String(t.id ?? ''); if (!/^[\w-]{1,40}$/.test(i) || had.has(i)) i = id(); had.add(i)
    return { id: i, title: str(t.title, 300), ...(t.text ? { text: str(t.text, 20000) } : {}), col: COLS.includes(t.col) ? t.col : 'todo', ts: +t.ts || 0,
      ...(typeof t.chat === 'string' && t.chat.endsWith('.chat') ? { chat: t.chat, ...(/^[\w-]{1,60}$/.test(t.provider ?? '') ? { provider: t.provider } : {}) } : {}), ...(t.state === 'needs' || t.state === 'error' ? { state: t.state } : {}), ...(t.note ? { note: str(t.note, 600) } : {}),
      ...(t.issue && /^https:\/\//.test(t.issue.url ?? '') ? { issue: { no: +t.issue.no || 0, url: str(t.issue.url, 400) } } : {}), ...(/^https:\/\//.test(t.pr ?? '') ? { pr: str(t.pr, 400) } : {}) }
  })
  return { v: 1, ...(d.copy ? { copy: true } : {}), tasks }
}
export const raceOf = (raw: string): RaceDoc => { const d = JSON.parse(raw || '{}'); return { v: 1, ...(typeof d.id === 'string' ? { id: d.id } : {}), text: String(d.text ?? '').slice(0, 20000), runs: (Array.isArray(d.runs) ? d.runs : []).filter((r: any) => typeof r?.chat === 'string' && r.chat.endsWith('.chat')).slice(0, 4).map((r: any) => ({ chat: r.chat, provider: String(r.provider) as Provider })), ...(typeof d.pick === 'string' ? { pick: d.pick } : {}), ...(d.shut ? { shut: true } : {}) } }
