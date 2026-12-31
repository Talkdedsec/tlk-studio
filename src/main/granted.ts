import { app } from 'electron'
import { createHash } from 'crypto'
import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import type { ChatDoc, Later } from '@shared/types'
import { getSettings } from './settings'
import { put } from './disk'
// Geniş yetki, zamanlı ileti ve zamanlı akış yalnız programın içinden verilir. Kaydı kasada değil program verisinde durur:
// kasadaki dosyayı değiştiren bir ajan ya da dışarıdan gelen bir dosya kendine izin açamaz.
interface One { p?: string; l?: string[] }
interface Book { chats: Record<string, One>; flows: Record<string, string[]> }
const file = () => join(app.getPath('userData'), 'verilen-izinler.json')
let all: Record<string, Book> | null = null
const load = () => { if (!all) try { all = JSON.parse(readFileSync(file(), 'utf8')) as Record<string, Book> } catch { all = {} } return all }
const book = (): Book => { const a = load(), k = getSettings().vault; return (a[k] ??= { chats: {}, flows: {} }) }
const keep = () => put(file(), JSON.stringify(load()))
const key = (p: string) => p.replace(/\\/g, '/').toLowerCase()
const sum = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 24)
const wide = (d: ChatDoc) => d.permission === 'full' || d.permission === 'auto'
const stamp = (d: ChatDoc) => sum([d.permission, d.cwd ?? '', d.dirs ?? [], d.instructions ?? '', d.role ?? ''])
const item = (x: Pick<Later, 'id' | 'text' | 'skills' | 'every'>) => sum([x.id, x.text, x.skills ?? [], x.every ?? ''])
const queued = (x: { id: string; text: string; skills?: string[] }) => sum(['sira', x.id, x.text, x.skills ?? []])

/** Programın kendi yazdığı sohbet: verdiği yetki ve zamanlı iletiler kaydedilir. */
export const note = (path: string, d: ChatDoc) => {
  const b = book().chats, k = key(path), l = [...(d.later ?? []).filter((x) => !x.held).map(item), ...(d.queue ?? []).map(queued)]
  const one: One = { ...(wide(d) ? { p: stamp(d) } : {}), ...(l.length ? { l } : {}) }, was = b[k]
  if (JSON.stringify(was ?? {}) === JSON.stringify(one)) return
  if (one.p || one.l) b[k] = one; else delete b[k]; keep()
}
/** Diskten okunan sohbet: kaydı olmayan yetki “önce sor”a iner, zamanlı ileti bekletilir. Yetki indiyse true. */
export const check = (path: string, d: ChatDoc) => {
  const g = book().chats[key(path)]
  if (d.later && !Array.isArray(d.later)) delete d.later
  for (const x of d.later ?? []) if (g?.l?.includes(item(x))) delete x.held; else x.held = true
  if (d.queue) d.queue = Array.isArray(d.queue) ? d.queue.filter((x) => g?.l?.includes(queued(x))) : undefined
  if (!wide(d) || g?.p === stamp(d)) return false
  d.permission = 'ask'; return true
}
const flowKey = (canvas: string, group: string) => `${key(canvas)}#${group}`
export const clock = (canvas: string, group: string, every?: string, input?: string) => { const b = book().flows, k = flowKey(canvas, group); if (!every) { if (!b[k]) return; delete b[k] } else { const h = sum([every, input ?? '']); if (b[k]?.includes(h)) return; b[k] = [...(b[k] ?? []), h].slice(-20) } keep() }
export const clockOk = (canvas: string, group: string, every?: string, input?: string) => !!book().flows[flowKey(canvas, group)]?.includes(sum([every, input ?? '']))
/** Yolu verilen dosya ya da klasörün kayıtlarını yeni yola geçirir; yeni yol yoksa siler. */
export const moved = (from: string, to?: string) => {
  const b = book(), k = key(from); let hit = false
  for (const o of [b.chats, b.flows] as Record<string, unknown>[]) for (const x of Object.keys(o)) if (x === k || x.startsWith(k + '/') || x.startsWith(k + '#')) { const v = o[x]; hit = true; delete o[x]; if (to !== undefined) o[key(to) + x.slice(k.length)] = v }
  if (hit) keep()
}
/** İlk kez çalışırken eldeki kasa olduğu gibi kabul edilir; kullanıcının eski ayarları düşmez. */
export const first = () => !existsSync(file())
export const begin = () => { if (first()) { book(); keep() } }
