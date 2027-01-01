import { table } from './procs'
import { app } from 'electron'
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'fs'
import { cpus, freemem, totalmem } from 'os'
import { join } from 'path'
import type { ChatDoc, Message, Provider, Usage } from '@shared/types'
// Kullanım kaydı yalnız bu bilgisayarda durur; ileti metni yazılmaz.
interface Row { t: number; p: Provider; k: number; ms: number; f: number; a: number; d: number }
const file = () => join(app.getPath('userData'), 'kullanim.jsonl')
const row = (m: Message, p: Provider): Row => ({ t: m.end ?? m.ts, p: m.provider ?? p, k: m.tokens ?? 0, ms: Math.max(0, (m.end ?? m.ts) - m.ts), f: m.undo?.files.length ?? 0, a: m.undo?.files.reduce((x, f) => x + f.add, 0) ?? 0, d: m.undo?.files.reduce((x, f) => x + f.del, 0) ?? 0 })
export const record = (m: Message, p: Provider) => { try { appendFileSync(file(), JSON.stringify(row(m, p)) + '\n') } catch (e) { console.error('kullanım kaydı', e) } }
export const seeded = () => existsSync(file())
/** İlk açılışta eski sohbetlerden bir kez doldurur. */
export const seed = (docs: ChatDoc[]) => { if (!existsSync(file())) writeFileSync(file(), docs.flatMap((d) => d.messages.filter((m) => m.role === 'assistant' && m.end).map((m) => JSON.stringify(row(m, d.provider)) + '\n')).join('')) }
export const day = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const sum = (rows: Row[], now = Date.now()): Usage => {
  const days = new Map<string, Usage['days'][0]>(), by = new Map<Provider, Usage['by'][0]>(), hours = Array(24).fill(0) as number[], u = { files: 0, add: 0, del: 0 }
  for (const r of rows) {
    const k = day(r.t), d = days.get(k) ?? { day: k, tokens: 0, turns: 0, ms: 0 }, b = by.get(r.p) ?? { provider: r.p, tokens: 0, turns: 0, ms: 0 }
    for (const x of [d, b]) { x.tokens += r.k; x.turns++; x.ms += r.ms }
    days.set(k, d); by.set(r.p, b); hours[new Date(r.t).getHours()]++; u.files += r.f; u.add += r.a; u.del += r.d
  }
  const back = (n: number) => { const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return day(d.getTime()) }
  let streak = 0; for (let i = days.has(back(0)) ? 0 : 1; days.has(back(i)); i++) streak++
  return { days: Array.from({ length: 90 }, (_, i) => back(89 - i)).map((k) => days.get(k) ?? { day: k, tokens: 0, turns: 0, ms: 0 }), by: [...by.values()].sort((a, b) => b.turns - a.turns), hours, streak, ...u, since: rows[0]?.t }
}
const all = () => { let rows: Row[] = []; try { rows = readFileSync(file(), 'utf8').split('\n').flatMap((l) => { try { const r = l && JSON.parse(l); return typeof r?.t === 'number' ? [r] : [] } catch { return [] } }) } catch { /* kayıt yok */ } return rows }
export const get = () => sum(all())
/** Bir günde her yapay zekânın harcadığı; silinen sohbetler de sayılır. */
export const dayBy = (d: string) => sum(all().filter((r) => day(r.t) === d)).by
export const load = (agents: string[]) => { const m = app.getAppMetrics(); return { total: totalmem(), free: freemem(), own: m.reduce((a, x) => a + x.memory.workingSetSize * 1024, 0), cpu: m.reduce((a, x) => a + x.cpu.percentCPUUsage, 0), agents } }
/** Her ajanın alt süreçleriyle birlikte tuttuğu bellek. İşletim sistemine sorulur, bu yüzden yalnız sayfa açıkken istenir. */
export const memory = async (alive: Map<number, string>): Promise<{ path: string; bytes: number }[]> => {
  if (!alive.size) return []
  const out = await table()
  return sumOf(out, alive)
}
export const sumOf = (out: string, alive: Map<number, string>) => {
  const l = out.split(/\r?\n/).map((x) => x.trim().split(' ').map(Number)).filter((x) => x.length === 3 && x.every(Number.isFinite)), size = new Map(l.map((x) => [x[0], x[2]])), kids = new Map<number, number[]>()
  for (const [i, p] of l) if (i !== p) kids.set(p, [...(kids.get(p) ?? []), i])
  const add = (i: number, seen: Set<number>): number => { if (seen.has(i)) return 0; seen.add(i); return (size.get(i) ?? 0) + (kids.get(i) ?? []).reduce((a, k) => a + add(k, seen), 0) }
  const by = new Map<string, number>(); for (const [i, p] of alive) if (size.has(i)) by.set(p, (by.get(p) ?? 0) + add(i, new Set()))
  return [...by].map(([path, bytes]) => ({ path, bytes })).sort((a, b) => b.bytes - a.bytes)
}
/** Bellek doluluk yüzdesi. */
export const full = () => (1 - freemem() / totalmem()) * 100
/** İşlemci ve bellek son beş saniyedir hep sınırın üstündeyse nedenini yazar. Kısa sıçramalar işi bekletmez. */
let marks: { t: number; idle: number; all: number; cpu: number; mem: number }[] = []
export const sample = (now = Date.now()) => {
  let idle = 0, all = 0; for (const c of cpus()) { idle += c.times.idle; for (const v of Object.values(c.times)) all += v }
  const p = marks.at(-1), cpu = p && all > p.all ? (1 - (idle - p.idle) / (all - p.all)) * 100 : 0
  marks = [...marks, { t: now, idle, all, cpu, mem: full() }].filter((m) => m.t > now - 5500); return marks
}
export const strainOf = (l: { cpu: number; mem: number }[], mem: number, cpu: number) => { if (l.length < 4) return ''; const lo = (k: 'cpu' | 'mem') => Math.round(Math.min(...l.map((m) => m[k]))); return mem > 0 && lo('mem') >= mem ? `bellek %${lo('mem')}` : cpu > 0 && lo('cpu') >= cpu ? `işlemci %${lo('cpu')}` : '' }
export const strain = (mem: number, cpu: number) => strainOf(marks, mem, cpu)
