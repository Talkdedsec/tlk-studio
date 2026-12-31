import type { ChatState } from '@shared/types'
export const answerPreview = (c?: ChatState) => {
  if (!c) return ''
  if (c.asks[0]) return c.asks[0].title
  const t = c.doc.messages.findLast((m) => m.role === 'assistant')?.parts.findLast((p) => p.t === 'text')
  const now = c.status === 'working' ? c.doc.messages.at(-1)?.parts.at(-1) : undefined; if (now && now.t !== 'text' && 'title' in now) return `${String(now.title)}…`
  return t?.t === 'text' ? t.text.replace(/[*_`#>]/g, '').slice(-600) : 'Henüz yazılmadı'
}
export const ago = (t: number) => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'şimdi' : m < 60 ? `${m} dk` : m < 1440 ? `${Math.floor(m / 60)} sa` : `${Math.floor(m / 1440)} g` }
export const span = (ms: number) => { const m = Math.round(ms / 6e4); return ms > 0 && m < 1 ? `${Math.max(1, Math.round(ms / 1000))} sn` : m < 60 ? `${m} dk` : `${Math.floor(m / 60)} sa ${m % 60} dk` }
