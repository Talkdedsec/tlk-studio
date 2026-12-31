import { plain } from '@shared/canvas'
import type { DaySum } from '@shared/types'
import * as board from './board'
import * as chats from './chats'
import * as usage from './usage'
// Günün özeti eldeki kayıtlardan çıkar; yapay zekâya sorulmaz, hak harcamaz.
export const get = async (want?: string): Promise<DaySum> => {
  const now = usage.day(Date.now()), day = /^\d{4}-\d\d-\d\d$/.test(want ?? '') ? want! : now, from = new Date(`${day}T00:00`).getTime(); if (!Number.isFinite(from)) throw new Error('Tarih YYYY-AA-GG biçiminde olmalı')
  const out: DaySum = { day, by: usage.dayBy(day), chats: [], open: [] }
  for (const c of await chats.since(from)) {
    if (c.doc.role === 'yardimci' && !c.doc.messages.length) continue
    const l = c.doc.messages.filter((m) => m.role === 'assistant' && usage.day(m.end ?? m.ts) === day), end = l.at(-1); if (!end) continue
    const files = new Set(l.flatMap((m) => m.undo?.files.filter((f) => !f.undone).map((f) => f.path) ?? [])), sum = (f: (m: (typeof l)[0]) => number) => l.reduce((a, m) => a + f(m), 0)
    const asked = c.doc.messages[c.doc.messages.indexOf(l[0]) - 1]
    out.chats.push({ path: c.path, providers: [...new Set(l.map((m) => m.provider ?? c.doc.provider))], turns: l.length, tokens: sum((m) => m.tokens ?? 0), ms: sum((m) => Math.max(0, (m.end ?? m.ts) - m.ts)), files: files.size, add: sum((m) => m.undo?.files.reduce((a, f) => a + (f.undone ? 0 : f.add), 0) ?? 0), del: sum((m) => m.undo?.files.reduce((a, f) => a + (f.undone ? 0 : f.del), 0) ?? 0),
      ask: asked?.role === 'user' ? (plain(chats.answerOf(asked).slice(0, 400)) ?? '').slice(0, 160) : '', last: (plain(chats.answerOf(l.findLast((m) => !m.error && m.end) ?? end).slice(0, 1200)) ?? '').slice(0, 260), ts: end.end ?? end.ts })
    if (day !== now) continue
    const why = c.status === 'needs' ? 'Senden cevap bekliyor' : c.status === 'working' ? 'Çalışıyor' : c.queue ? `${c.queue} ileti sırada` : end.limit ? 'Kullanım hakkı doldu' : end.error ? end.error.slice(0, 160) : c.doc.later?.some((x) => x.held) ? 'Zamanlı ileti onay bekliyor' : ''
    if (why) out.open.push({ path: c.path, why })
  }
  out.chats.sort((a, b) => b.ts - a.ts)
  if (day === now) for (const t of await board.open()) if (!out.open.some((o) => o.path === t.chat)) out.open.push({ path: t.board, title: t.title, why: 'Panoda “Yapılıyor” sütununda' })
  return out
}
