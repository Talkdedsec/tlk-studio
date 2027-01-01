import { app } from 'electron'
import { existsSync, readFileSync, statSync } from 'fs'
import { dirname, isAbsolute, join, resolve } from 'path'
import type { AgentEvent, Agent } from './agents/base'
import type { ChatDoc, ChatPatch, ChatState, ChatStatus, Decision, Later, Message, Past, Question, Step } from '@shared/types'
import { baseOf, dirOf, id, plain } from '@shared/canvas'
import { known, maker } from './agents'
import { which } from './agents/base'
import { codexLimits, codexPast, codexRead, restCodex } from './agents/codex'
import { claudePast, claudeRead, clean } from './past'
import { isRemote } from './place'
import { type Reach, reach } from './far'
import { ownKey, ownOn } from './servers'
import { CARD_GUIDE, GUIDE, KNOWS, chatGuide, helperDir } from './helper'
import { attach } from './skills'
import * as copies from './copies'
import * as usage from './usage'
import { getSettings, setSettings } from './settings'
import { emit } from './bus'
import * as vault from './vault'
import * as undo from './undo'
import * as granted from './granted'
import { low, put } from './disk'
import { accountFor, current } from './accounts'
import { place } from './place'

const CARRY = 24
interface Live { /** Uzak sohbetin araç yolu; sohbet kapanınca bırakılır. */ far?: Reach | null; s: ChatState; agent?: Agent; cur?: Message; before?: string | null; timer?: NodeJS.Timeout; save?: NodeJS.Timeout; sleep?: NodeJS.Timeout; fresh: boolean; used: number; out?: boolean; dirty: Set<number>; told?: string; stopped?: boolean; /** Turun asıl iletisi ajana ulaştı; araya girme bundan sonra olur. */ sent?: boolean; mates?: Set<string>; /** Tur bitti, değişen dosyalar sayılıyor; bu sırada gelen ileti sıraya girer. */ closing?: boolean; /** Son kayıt başarısız; dosyaya geçene kadar bellekten çıkmaz. */ unsaved?: boolean; /** Çalışırken ayarı değişti; sonraki tur yeni programla başlar. */ stale?: boolean; resets?: number; /** Ajandan en son ne zaman ses geldi. */ heard?: number }
const live = new Map<string, Live>()
const on = (l: Live) => !!l.cur || !!l.closing
type Done = (path: string, answer: string, error: string | undefined, mine: string | undefined, info?: { model?: string; tokens?: number }) => void
const onDone: Done[] = []
/** Bilerek durdurulan ya da sıradan çıkarılan iş; hata sayılmaz. */
export const STOPPED = 'Durduruldu', PULLED = 'İleti sıradan çıkarıldı'
export const whenDone = (f: Done) => { onDone.push(f) }
/** Tur kesildi. all: kullanıcı durdurdu, açtığı işler de durur; değilse yalnız süren araç çağrıları bırakılır. */
type Halt = (path: string, all: boolean) => void
const onHalt: Halt[] = []
export const whenHalted = (f: Halt) => { onHalt.push(f) }

export const newDoc = (p: Partial<ChatDoc> = {}): ChatDoc => { const s = getSettings(), provider = p.provider ?? s.provider; return { v: 1, provider, model: s.models[provider], permission: s.permission, sessions: {}, messages: [], ...p } }
const parse = (raw: string): ChatDoc => { const d = JSON.parse(raw || '{}'); const x = newDoc(d); x.messages = Array.isArray(d.messages) ? d.messages : []; x.sessions ??= {}; if (x.copy) { const o = x.copy, c = typeof o === 'object' ? copies.found(o) : undefined; if (!c) delete x.copy; else if (c !== o) { x.cwd = x.cwd?.startsWith(o.dir) ? c.dir + x.cwd.slice(o.dir.length) : c.dir; x.copy = c } } if (!known(x.provider)) x.provider = getSettings().provider; if (!(Number.isInteger(x.level) && x.level! > 0)) delete x.level; if (!['full', 'auto', 'edits', 'ask', 'read'].includes(x.permission)) x.permission = 'ask'; return x }

const where = (path: string, d: ChatDoc) => d.cwd ?? (d.role === 'yardimci' ? helperDir() : vault.workdir(path))
/** Dosyanın çalıştığı klasör: sohbetse kendi klasörü, değilse üstündeki bağlı klasör. */
export const cwdOf = async (p: string) => (p.endsWith('.chat') ? (await get(p)).s.cwd : vault.workdir(p))
const get = async (path: string): Promise<Live> => {
  let h = live.get(path); if (!h) { path = vault.canon(path); h = live.get(path) } if (h) { h.used = Date.now(); return h }
  const doc = parse(await vault.read(path)), narrowed = granted.check(path, doc)
  const again = live.get(path); if (again) return again
  const last = doc.messages.at(-1)
  if (last?.role === 'assistant' && !last.end) { last.end = last.ts; last.error = 'TLK Studio kapanınca yarıda kaldı' }
  const queue = Array.isArray(doc.queue) ? doc.queue : []; delete doc.queue
  const l: Live = { s: { path, doc, status: 'idle', ...rest.get(path), asks: [], queue, cwd: where(path, doc) }, fresh: true, used: Date.now(), dirty: new Set() }
  live.set(path, l); if (narrowed) { doc.messages.push(note('Sohbet dosyası program dışında değiştiği için yetki “Önce sor” yapıldı')); save(l) } return l
}
export const open = async (path: string) => (await get(path)).s
/** Pencereye son iletiler gider; eskisi istenince gelir. Uzun sohbet açılışı ve belleği şişirmez. */
const LAST = 40
export const view = async (path: string, all?: boolean): Promise<ChatState> => { const { s } = await get(path), n = s.doc.messages.length; return all || n <= LAST ? s : { ...s, more: n - LAST, doc: { ...s.doc, messages: s.doc.messages.slice(-LAST) } } }
export const older = async (path: string, before: string) => { const ms = (await get(path)).s.doc.messages, i = ms.findIndex((m) => m.id === before), a = Math.max(0, i - 60); return { messages: i > 0 ? ms.slice(a, i) : [], more: i > 0 ? a : 0 } }
/** Boştaki sohbetleri bellekten bırakır; dosyası zaten kayıtlıdır, gerekince yeniden okunur. */
const rest = new Map<string, Pick<ChatState, 'status' | 'context'>>()
export const trim = (now = Date.now(), idle = 12e4) => { for (const [p, l] of live) if (!on(l) && !l.agent && !l.save && !l.timer && !l.s.asks.length && !l.s.queue.length && !l.s.doc.later?.length && !squeeze.has(p) && now - l.used > idle) { l.out = true; rest.set(p, { status: l.s.status, context: l.s.context }); live.delete(p) } }
const push = (l: Live, p: Omit<ChatPatch, 'path'>) => emit({ type: 'chat', patch: { path: l.s.path, ...p } })
const save = (l: Live, now = false) => {
  clearTimeout(l.save)
  const go = () => { l.save = undefined; if (live.get(l.s.path) === l || (l.out && !live.has(l.s.path))) try { const queue = l.s.queue.filter((q) => !q.by || q.by === 'yz').map(({ id, text, skills, by }) => ({ id, by, text, skills })); const d = queue.length ? { ...l.s.doc, queue } : l.s.doc; vault.writeNow(l.s.path, JSON.stringify(d, null, 1)); granted.note(l.s.path, d); l.unsaved = false } catch (e) { console.error('sohbet kaydı', e); if (!l.unsaved) emit({ type: 'say', text: `“${baseOf(l.s.path)}” kaydedilemedi. Disk dolu ya da kasa klasörüne ulaşılamıyor; yeniden deneniyor.` }); l.unsaved = true; clearTimeout(l.save); l.save = setTimeout(go, 5000) } }
  if (now) go(); else l.save = setTimeout(go, 600)
}
/** Sıradaki iletiler değişti: ekrana ve dosyaya yazılır, kapanışta kaybolmaz. */
const queued = (l: Live) => { push(l, { meta: { queue: l.s.queue } }); save(l) }
const status = (l: Live, s: ChatStatus) => { l.s.status = s; push(l, { meta: { status: s, asks: l.s.asks, queue: l.s.queue, limited: l.s.limited } }) }
const flush = (l: Live, i = (l.cur?.parts.length ?? 0) - 1) => { if (i >= 0) l.dirty.add(i); l.timer ??= setTimeout(() => { l.timer = undefined; const c = l.cur, list = c ? [...l.dirty].filter((k) => c.parts[k]).map((k) => [k, c.parts[k]] as [number, Message['parts'][number]]) : []; l.dirty.clear(); if (c && list.length) push(l, { part: { id: c.id, list } }) }, 50) }
const sleep = (l: Live) => { clearTimeout(l.sleep); const IDLE = (getSettings().sleep ?? 10) * 60e3; if (IDLE) l.sleep = setTimeout(() => { if (l.s.status !== 'working' && l.s.status !== 'needs') drop(l) }, IDLE) }
const drop = (l: Live) => { const a = l.agent; l.agent = undefined; l.fresh = true; a?.dispose(); l.far?.free(); l.far = undefined }

export const answerOf = (m?: Message) => { if (!m) return ''; const i = m.parts.findLastIndex((p) => p.t === 'step'); const tail = m.parts.slice(i + 1); return (tail.length ? tail : m.parts).filter((p) => p.t === 'text').map((p) => p.text).join('\n\n').trim() }

/** Süren düşünme adımını kapatır. */
const shut = (l: Live, c: Message) => { const i = c.parts.length - 1, p = c.parts[i]; if (p?.t === 'step' && p.kind === 'think' && p.status === 'run' && p.id.startsWith('dusun:')) { p.status = 'ok'; p.end = Date.now(); l.dirty.add(i) } }
const event = (l: Live, a: () => Agent | undefined, e: AgentEvent) => {
  if (l.agent !== a() || !l.agent) return
  const c = l.cur; l.heard = Date.now(); if (l.s.quiet) { l.s.quiet = undefined; push(l, { meta: { quiet: undefined } }) }
  if (c && (e.t === 'delta' || e.t === 'text' || e.t === 'step' || e.t === 'ask')) shut(l, c)
  switch (e.t) {
    case 'session': if (l.s.doc.sessions[l.s.doc.provider] !== e.id) { l.s.doc.sessions[l.s.doc.provider] = e.id; save(l) } break
    case 'delta': case 'text': {
      if (!c) break
      const last = c.parts.at(-1)
      if (e.t === 'text' || e.text === '\0') { if (last?.t !== 'text' || last.text) c.parts.push({ t: 'text', text: e.t === 'text' ? e.text : '' }) }
      else if (last?.t === 'text') last.text += e.text
      else c.parts.push({ t: 'text', text: e.text })
      flush(l); break
    }
    case 'think': {
      if (!c) break
      const last = c.parts.at(-1)
      if (last?.t === 'step' && last.id.startsWith('dusun:') && last.status === 'run') { if (last.output!.length < 12000) last.output += e.text }
      else if (e.text.trim()) c.parts.push({ t: 'step', id: 'dusun:' + id(), kind: 'think', title: 'Düşünce', output: e.text, status: 'run', ts: Date.now() })
      else break
      flush(l); break
    }
    case 'step': {
      if (!c) break
      const i = c.parts.findLastIndex((p) => p.t === 'step' && p.id === e.step.id)
      if (i >= 0) { const s = Object.assign(c.parts[i], e.step) as Step; if (s.status !== 'run') s.end ??= Date.now() }
      else if (e.step.title) c.parts.push({ t: 'step', kind: 'other', status: 'run', title: '', ts: Date.now(), ...e.step } as Step)
      flush(l, i >= 0 ? i : undefined); break
    }
    case 'ask': l.s.asks.push(e.ask); status(l, 'needs'); break
    case 'unask': l.s.asks = l.s.asks.filter((x) => x.id !== e.id); if (l.s.status === 'needs' && !l.s.asks.length) status(l, 'working'); break
    case 'context': l.s.context = { used: e.used < 0 ? l.s.context?.used ?? 0 : e.used, size: e.size ?? l.s.context?.size }; push(l, { meta: { context: l.s.context } }); break
    case 'limit': l.resets = e.resets; break
    case 'done': void finish(l, e.error, e.tokens); break
    case 'exit': drop(l); if (e.left?.length) l.s.queue.unshift(...e.left.map((text) => ({ id: id(), text }))); if (l.cur) void finish(l, e.error ?? 'Yapay zekâ programı kapandı'); break
  }
}
const LIMIT = /(usage|rate|session|weekly|hourly|5-hour)[ -]?limit|limit (reached|exceeded)|hit your .*limit|quota|insufficient_quota|too many requests|\b429\b/i
const resetOf = async (p: ChatDoc['provider']) => (p === 'codex' ? (await codexLimits().catch(() => [])).filter((x) => x.used >= 99 && x.resets && x.resets > Date.now()).map((x) => x.resets!).sort((a, b) => b - a)[0] : undefined)
/** Hakkı dolan hesaplar ve ne zamana kadar dolu oldukları. */
const spent = new Map<string, number>()
/** Kullanıcı açtıysa: hak dolunca aynı yapay zekânın hakkı olan başka hesabına geçip kaldığı yerden sürer. */
const hop = (l: Live, c: Message, by?: string) => {
  const s = getSettings(), p = l.s.doc.provider, mine = s.accounts?.filter((a) => a.provider === p) ?? [], key = (a?: string) => `${p}:${a ?? ''}`
  spent.set(key(l.s.doc.acct), c.limit!.resets ?? Date.now() + 36e5)
  if (!s.autoSwitch || !mine.length) return false
  const next = [undefined, ...mine.map((a) => a.id)].find((a) => (spent.get(key(a)) ?? 0) < Date.now()); if (next === undefined && (spent.get(key()) ?? 0) >= Date.now()) return false
  // Hesabı sohbete ya da klasöre bağlıysa yalnız bu sohbet geçer; genel seçim değişmez.
  if (l.s.doc.useAcct !== undefined || accountFor(p, l.s.path) !== (current(p) ?? '')) { l.s.doc.useAcct = next ?? ''; push(l, { doc: { useAcct: l.s.doc.useAcct } }) }
  else { setSettings({ account: { ...getSettings().account, [p]: next } }); emit({ type: 'settings', settings: getSettings() }); renew() }
  const n = note(next ? `Hak doldu · “${mine.find((a) => a.id === next)!.name}” hesabına geçildi` : 'Hak doldu · ana hesaba geçildi'); l.s.doc.messages.push(n); push(l, { messages: [n] })
  const r = againOf(l, c); void turn(l, r.text, by, r.skills); return true
}
/** Yarıda kalan turu yeniden başlatacak ileti: iş başlamışsa kaldığı yerden, başlamamışsa aynı istek. */
const againOf = (l: Live, c: Message) => { const i = l.s.doc.messages.indexOf(c), u = l.s.doc.messages[i - 1], m = u?.parts[0]; return c.parts.length || m?.t !== 'text' ? { text: 'Kullanım hakkı dolduğu için yarıda kaldın. Kaldığın yerden devam et.' } : { text: m.text, skills: u.skills } }
/** Limit kartının düğmeleri: yenilenince gönder, başka yapay zekâya ya da hesaba geç. */
export const again = async (path: string, message: string, how: { at?: number; provider?: ChatDoc['provider']; account?: string | null }) => {
  const l = await get(path), c = l.s.doc.messages.find((m) => m.id === message); if (!c?.limit) throw new Error('İleti bulunamadı'); if (on(l)) throw new Error('Sohbet şu an çalışıyor')
  const { text, skills } = againOf(l, c)
  if (how.at) return later(path, { text, skills, at: Math.max(how.at, Date.now()) + 6e4, of: message })
  if (how.provider) await set(path, { provider: how.provider })
  if (how.account !== undefined && (l.s.doc.useAcct !== undefined || accountFor(l.s.doc.provider, path) !== (current(l.s.doc.provider) ?? ''))) { l.s.doc.useAcct = how.account ?? ''; push(l, { doc: { useAcct: l.s.doc.useAcct } }) }
  else if (how.account !== undefined) { setSettings({ account: { ...getSettings().account, [l.s.doc.provider]: how.account ?? undefined } }); emit({ type: 'settings', settings: getSettings() }); renew() }
  await turn(l, text, undefined, skills)
}
const finish = async (l: Live, error?: string, tokens?: number) => {
  const c = l.cur; if (!c) return
  if (l.s.quiet) { l.s.quiet = undefined; push(l, { meta: { quiet: undefined } }) }
  for (const a of l.s.asks) own.get(a.id)?.(false)
  l.cur = undefined; l.closing = true
  for (const p of c.parts) if (p.t === 'step' && p.status === 'run') { p.status = p.kind !== 'think' && (error || l.stopped) ? 'fail' : 'ok'; p.end = c.end = Date.now() }
  c.parts = c.parts.filter((p) => p.t !== 'text' || p.text.trim())
  c.end = Date.now(); c.tokens = tokens
  c.error = l.stopped ? STOPPED : error
  if (c.error && !l.stopped && (l.resets || LIMIT.test(c.error))) c.limit = { resets: l.resets && l.resets > Date.now() ? l.resets : await resetOf(l.s.doc.provider) }
  l.resets = undefined; save(l, true) // değişen dosyalar sayılırken kapanırsa cevap kaybolmasın
  if (l.before) try { const after = await undo.snapshot(l.s.cwd); if (after) c.undo = await undo.compare(l.s.cwd, l.before, after); if (c.undo) { c.undo.cwd = l.s.cwd; if (l.mates?.size) c.undo.shared = [...l.mates] } } catch (e) { console.error('değişen dosyalar', e) }
  l.closing = false
  l.s.doc.marks = { ...l.s.doc.marks, [l.s.doc.provider]: c.id }
  l.s.asks = []; push(l, { messages: [c] }); save(l, true)
  usage.record(c, l.s.doc.provider)
  const mine = l.told; l.told = undefined; l.stopped = false
  if (c.limit && hop(l, c, mine)) return
  l.s.limited = !!c.limit; status(l, c.error ? 'error' : 'done'); sleep(l)
  for (const f of onDone) f(l.s.path, answerOf(c), c.error, mine, { model: l.s.doc.model || l.s.doc.provider, tokens: c.tokens })
  // Hak dolduysa sıradakiler boşa harcanmaz; sohbet yeniden sürünce sırayla gider.
  const q = c.limit ? undefined : l.s.queue.shift(); if (q) { queued(l); await turn(l, q.text, q.by, q.skills) }
}

const rulesOf = (d: ChatDoc) => [getSettings().instructions, d.instructions].filter((x) => x?.trim()).join('\n\n')
/** Yardımcının kendi tanıtımı var; uzak klasördeki sohbet ancak sunucu geri bağlantıya izin veriyorsa araçlara ulaşır. */
const tells = (l: Live) => l.s.doc.role !== 'yardimci' && getSettings().studio !== false && (!isRemote(l.s.cwd) || !!l.far)
const wiped = (m: Message) => m.role === 'note' && m.parts[0]?.t === 'text' && /^(Temizlendi|Cleared)/.test(m.parts[0].text)
/** Süren konuşmanın iletileri: temizlenenler girmez, geri dönülen konuşma girer. */
export const talkOf = (ms: Message[]) => { let now: Message[] = []; const kept = new Map<string, Message[]>(); for (const m of ms) if (wiped(m)) { kept.set(m.id, now); now = [] } else if (m.ret) now = [...(kept.get(m.ret) ?? [])]; else now.push(m); return now }
const intro = (l: Live) => { const d = l.s.doc; return tells(l) && (!d.sessions[d.provider] || d.knows?.[d.provider] !== KNOWS) ? [`<program>\n${chatGuide(l.s.path)}\n</program>`] : [] }
/** Yardımcının tanıtımı program yenilenince süren konuşmaya da yeniden gider. */
const taught = (d: ChatDoc) => d.knows?.[d.provider] === KNOWS
/** Yeni konuşmanın ilk iletisine kalıcı talimatları, ajan değişmişse konuşmanın sonunu ekler. */
const preface = (l: Live, bare: boolean) => {
  const d = l.s.doc, out: string[] = []
  if (!bare && !isRemote(l.s.cwd)) out.push(...intro(l))
  if (d.role === 'yardimci' && (!d.sessions[d.provider] || (!bare && !taught(d)))) out.push(`<gorev>\n${GUIDE}\n</gorev>`)
  if (!d.sessions[d.provider]) {
    if (rulesOf(d)) out.push(`<talimatlar>\n${rulesOf(d)}\n</talimatlar>`)
  } else if (d.rules !== undefined && d.rules !== rulesOf(d)) out.push(`<talimatlar>\n${rulesOf(d) ? `Kalıcı talimatlar değişti. Öncekilerin yerine bunlara uy:\n${rulesOf(d)}` : 'Kalıcı talimatlar kaldırıldı; öncekilere artık uyma.'}\n</talimatlar>`)
  if (d.dirs?.length ? !d.sessions[d.provider] || d.dirsNew : d.dirsNew) out.push(`<ek_klasorler>\n${d.dirs?.length ? `Çalışma klasörüne ek olarak şu klasörler de bu işin parçası:\n${d.dirs.join('\n')}` : 'Ek klasör kalmadı; yalnız çalışma klasöründe çalış.'}\n</ek_klasorler>`)
  if (d.carry && d.summary) out.push(`<konusma_ozeti>\n${d.summary}\n</konusma_ozeti>\nBuradan sürdür.`)
  else if (d.carry) {
    const talk = talkOf(d.messages), seen = d.sessions[d.provider] ? talk.findIndex((m) => m.id === d.marks?.[d.provider]) : -1
    const past = talk.slice(seen + 1).filter((m) => m.role !== 'note').slice(-CARRY).map((m) => `${m.role === 'user' ? 'Kullanıcı' : 'Yapay zekâ'}: ${m.parts.filter((p) => p.t === 'text').map((p) => p.text).join('\n').slice(0, 4000)}`)
    if (past.length) out.push(`<onceki_konusma>\n${past.join('\n\n')}\n</onceki_konusma>\n${seen >= 0 ? 'Sen yokken yukarıdakiler konuşuldu. Buradan sürdür.' : 'Yukarıdaki konuşmayı buradan sürdür.'}`)
  }
  return out
}
/** Bellek ya da işlemci doluysa yeni tur, çalışan başka ajan varken yer açılmasını bekler. */
let gate = Promise.resolve()
const room = (l: Live) => {
  const why = () => usage.strain(getSettings().guard ?? 92, getSettings().guardCpu ?? 95), tight = () => { const w = l.stopped || l.s.doc.role === 'yardimci' ? '' : why(); if (w && l.s.wait && w !== l.s.load) { l.s.load = w; push(l, { meta: { load: w } }) } return !!w && [...live.values()].some((o) => o !== l && o.cur && !o.s.wait) }
  if (!tight()) return Promise.resolve()
  l.s.wait = true; l.s.load = why(); push(l, { meta: { wait: true, load: l.s.load } })
  const mine = gate.then(async () => { while (tight()) await new Promise((r) => setTimeout(r, 2000)); await new Promise((r) => setTimeout(r, l.stopped ? 0 : 1500)) })
  gate = mine; return mine.finally(() => { l.s.wait = false; push(l, { meta: { wait: false } }) })
}
const turn = async (l: Live, text: string, by?: string, skills?: string[]) => {
  const d = l.s.doc, acct = accountFor(d.provider, l.s.path, d.useAcct)
  // Hesap değiştiyse eski oturum yeni hesapta bulunmaz; konuşma metin olarak taşınır.
  if ((d.acct ?? '') !== acct) { if (d.sessions[d.provider]) { delete d.sessions[d.provider]; d.carry = true } d.acct = acct || undefined; drop(l) }
  if (l.stale) drop(l); l.stale = false
  // Eğik çizgiyle başlayan ajan komutunun önüne tanıtım konursa komut çalışmaz; sonraki iletiye kalır.
  const old = d.at && low(d.at) !== low(where(l.s.path, d)); if (old && Object.keys(d.sessions).length) { d.sessions = {}; d.carry = d.messages.length > 0 }
  const bare = /^\s*\//.test(text), pre = preface(l, bare)
  const me: Message = { id: id(), role: 'user', ts: Date.now(), parts: [{ t: 'text', text }], ...(skills?.length ? { skills } : {}) }
  const bot: Message = { id: id(), role: 'assistant', ts: Date.now(), parts: [], provider: d.provider }
  d.messages.push(me, bot); l.cur = bot; l.dirty.clear(); l.told = by; l.stopped = l.sent = false; l.heard = Date.now(); clearTimeout(l.sleep)
  push(l, { messages: [me, bot] }); status(l, 'working')
  // Klasör başka projeye bağlandıysa ya da sohbet taşındıysa eski klasörde açılmış ajan ve oturum bırakılır.
  const cwd = where(l.s.path, d); if (d.at && low(d.at) !== low(cwd)) drop(l)
  l.s.cwd = d.at = cwd
  // Aynı klasörde aynı anda çalışan sohbetlerin değişiklikleri birbirinden ayrılamaz; ikisi de bunu bilir.
  l.mates = new Set()
  for (const o of live.values()) if (o !== l && o.cur && low(o.s.cwd) === low(l.s.cwd)) { l.mates.add(baseOf(o.s.path)); o.mates?.add(baseOf(l.s.path)) }
  try {
    // Kopyası bulunamayan sohbet sessizce ana klasöre geçmez; kararı kullanıcı verir.
    if (d.copy && !copies.alive(d.copy)) throw new Error('Bu sohbetin ayrı kopyası bulunamadı, ileti gönderilmedi. Ana klasörde sürdürmek için üstteki “Ana klasörde çalış” düğmesine bas')
    pre.push(...(skills ?? []).map(attach))
    await room(l); if (l.cur !== bot) return
    const before = await undo.snapshot(l.s.cwd); if (l.cur !== bot) return
    l.before = before
    if (l.stopped) return void (await finish(l))
    if (!l.agent) {
      if (isRemote(l.s.cwd) && ownOn({ helper: d.role === 'yardimci' })) { l.far = await reach(place(l.s.cwd), l.s.path, ownKey(l.s.path)); if (l.cur !== bot) return; if (l.stopped) return void (await finish(l)); if (!bare) pre.unshift(...intro(l)) }
      let a: Agent | undefined
      a = maker(d.provider)({ far: l.far ?? undefined, path: l.s.path, helper: d.role === 'yardimci', provider: d.provider, cwd: l.s.cwd, dirs: isRemote(l.s.cwd) ? undefined : d.dirs?.filter((x) => existsSync(x)), model: d.model, effort: d.effort, permission: d.permission, session: d.sessions[d.provider], account: acct }, (e) => event(l, () => a, e))
      l.agent = a; l.fresh = false
    }
    await l.agent.send([...pre, text].join('\n\n')); l.sent = true
    d.carry = false; d.summary = undefined; d.dirsNew = undefined; d.rules = rulesOf(d); if (!bare && (d.role === 'yardimci' || tells(l))) d.knows = { ...d.knows, [d.provider]: KNOWS }; save(l)
  } catch (e) { drop(l); await finish(l, (e as Error).message) }
}
export const busy = (path: string) => { const l = live.get(path); return !!l && on(l) }
/** Sırada bu gönderenin iletisi var mı. */
export const due = (path: string, by: string) => !!live.get(path)?.s.queue.some((x) => x.by === by)
export const send = async (path: string, text: string, by?: string, skills?: string[]) => {
  const l = await get(path)
  if (!text.trim() && !skills?.length) return
  if (on(l)) { l.s.queue.push({ id: id(), text, by, skills }); return queued(l) }
  await turn(l, text, by, skills)
}
/** TLK Studio'nun kendi sorusu: sohbette izin kartı açar, kullanıcının cevabını bekler. */
const own = new Map<string, (ok: boolean, d?: Decision) => void>()
/** Ajan vazgeçer ya da bağlantısı koparsa kart ekranda asılı kalmaz; geç gelen onay işi çalıştırmaz. */
const letGo = (l: Live, aid: string, sig?: AbortSignal) => { const f = () => { if (!own.has(aid)) return; l.s.asks = l.s.asks.filter((x) => x.id !== aid); own.get(aid)!(false); if (l.cur && l.s.status === 'needs' && !l.s.asks.length) status(l, 'working') }; if (sig?.aborted) f(); else sig?.addEventListener('abort', f, { once: true }) }
export const confirm = async (path: string, title: string, detail: string, sig?: AbortSignal) => {
  const l = await get(path); if (!l.cur) return false
  const aid = 'atolye:' + id()
  return new Promise<boolean>((ok) => { own.set(aid, (v) => { own.delete(aid); ok(v) }); l.s.asks.push({ id: aid, kind: 'tool', title, detail }); status(l, 'needs'); letGo(l, aid, sig) })
}
/** Ajanın kullanıcıya seçenekli sorusu; geçilirse boş döner. */
export const askUser = async (path: string, questions: Question[], sig?: AbortSignal) => {
  const l = await get(path); if (!l.cur) throw new Error('Sohbet şu an çalışmıyor')
  const aid = 'atolye:' + id()
  return new Promise<Record<string, string> | null>((ok) => { own.set(aid, (v, d) => { own.delete(aid); ok(v ? d?.answers ?? {} : null) }); l.s.asks.push({ id: aid, kind: 'question', title: 'Sana bir sorusu var', questions }); status(l, 'needs'); letGo(l, aid, sig) })
}
/** Sohbetin dosya değiştirdiği son turlar. */
export const changes = async (path: string) => (await get(path)).s.doc.messages.filter((m) => m.undo).slice(-8).reverse()
export const permissionOf = async (path: string) => (await get(path)).s.doc.permission
/** Kullanıcının sohbeti 0, onun alt sohbeti 1, onunki 2. */
export const levelOf = async (path: string) => (await get(path)).s.doc.level ?? 0
export const isHelper = async (path: string) => (await get(path)).s.doc.role === 'yardimci'
/** mark verilirse yalnız o akışın başlattığı tur durur; kullanıcının kendi işi sürer. */
export const stop = async (path: string, mark?: string) => {
  const l = await get(path); if (mark && !(l.cur && l.told?.startsWith(mark))) return
  // Başka sohbetten gelip sırada bekleyen ileti durdurulan sohbeti yeniden başlatmasın; kullanıcının yazdıkları kalır.
  const q = l.s.queue.filter((x) => x.by !== 'yz'); if (q.length < l.s.queue.length) { l.s.queue = q; queued(l) }
  halt(l, true)
}
const halt = (l: Live, all: boolean) => {
  const c = l.cur; if (c) l.stopped = true
  for (const f of onHalt) f(l.s.path, all)
  if (!c) return
  l.agent?.stop(); setTimeout(() => { if (l.cur === c) { drop(l); void finish(l) } }, 4000)
}
/** Tur durduruldu, ajan daha susmadı: bu arada istediği iş yapılmaz. */
export const halted = (path: string) => { const l = live.get(path); return !!l?.cur && !!l.stopped }
export const unqueue = async (path: string, q: string) => { const l = await get(path), it = l.s.queue.find((x) => x.id === q); if (!it) return; l.s.queue = l.s.queue.filter((x) => x !== it); queued(l); if (it.by) for (const f of onDone) f(path, '', PULLED, it.by) }
/** Durdurulan akışın sohbette sıra bekleyen iletilerini kaldırır; kullanıcının yazdıkları kalır. */
export const unqueueBy = async (path: string, mark: string) => { const l = await get(path); l.s.queue = l.s.queue.filter((x) => !x.by?.startsWith(mark)); queued(l) }
export const steer = async (path: string, q: string) => {
  const l = await get(path), it = l.s.queue.find((x) => x.id === q); if (!it) return
  if (!l.cur || !l.agent) return
  // Çalışırken söz alamayan yapay zekâda süren iş kesilir, ileti hemen ardından gider; konuşma kaybolmaz.
  if (!l.agent.steer) { l.s.queue = [it, ...l.s.queue.filter((x) => x !== it)]; queued(l); return halt(l, false) }
  if (!l.sent) throw new Error('Tur daha başlamadı, birazdan yeniden dene')
  l.s.queue = l.s.queue.filter((x) => x !== it); queued(l)
  try { await l.agent.steer([...(it.skills ?? []).map(attach), it.text].join('\n\n')) } catch (e) { l.s.queue.unshift(it); queued(l); throw e }
  l.cur?.parts.push({ t: 'step', id: id(), kind: 'other', title: `Araya girdin: ${it.text.split('\n')[0].slice(0, 140)}`, input: it.text, status: 'ok' }); flush(l)
}
/** Bu sohbetin klasöründe Claude Code ve Codex ile daha önce yapılmış konuşmalar. */
export const past = async (path: string): Promise<Past[]> => {
  const { cwd } = (await get(path)).s, mine = new Set((await docs()).flatMap((d) => Object.values(d.sessions)))
  const got = await Promise.allSettled([known('codex') ? codexPast(cwd) : [], isRemote(cwd) ? [] : claudePast(cwd)])
  const l = got.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])).filter((p) => !mine.has(p.id)).sort((a, b) => b.ts - a.ts).slice(0, 60)
  // Okunamayan varken “yok” denmez; kurulu olmayan Codex hata sayılmaz.
  const bad = got.find((r, i): r is PromiseRejectedResult => r.status === 'rejected' && (i > 0 || isRemote(cwd) || !!which('codex'))); if (bad && !l.length) throw bad.reason
  return l
}
export const resume = async (path: string, p: Past) => {
  const l = await get(path), cwd = l.s.cwd, from = p.provider === 'codex' ? await codexRead(cwd, p.id) : await claudeRead(cwd, p.id)
  const messages: Message[] = from.map((m) => ({ id: id(), role: m.me ? 'user' : 'assistant', ts: p.ts, end: p.ts, parts: [{ t: 'text', text: m.me ? clean(m.text) || m.text : m.text }], ...(m.me ? {} : { provider: p.provider }) })), end = note('Eski konuşma buradan sürüyor')
  const doc = newDoc({ provider: p.provider, model: getSettings().models[p.provider], cwd: l.s.doc.copy ? cwd : l.s.doc.cwd, sessions: { [p.provider]: p.id }, marks: { [p.provider]: end.id }, acct: current(p.provider), messages: [...messages, end] })
  return vault.create(dirOf(path), p.title.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 50).trim() || 'Eski konuşma', '.chat', JSON.stringify(doc, null, 1))
}
export const decide = async (path: string, ask: string, d: Decision) => {
  const l = await get(path), a = l.s.asks.find((x) => x.id === ask); if (!a) return
  l.s.asks = l.s.asks.filter((x) => x !== a)
  l.cur?.parts.push({ t: 'step', id: id(), kind: 'other', title: `${a.title.slice(0, 120)} · ${d.answers ? 'cevaplandı' : d.ok ? 'izin verildi' : 'reddedildi'}`, status: d.ok ? 'ok' : 'fail' })
  if (own.has(ask)) own.get(ask)!(d.ok, d); else l.agent?.decide(ask, d)
  status(l, l.s.asks.length ? 'needs' : 'working'); flush(l)
}
export const set = async (path: string, p: Partial<ChatDoc>) => {
  const l = await get(path), d = l.s.doc
  const ok = Object.fromEntries(Object.entries(p).filter(([k]) => ['provider', 'model', 'effort', 'permission', 'cwd', 'dirs', 'instructions', 'icon', 'useAcct'].includes(k)))
  if (on(l) && ('provider' in ok || 'cwd' in ok || 'dirs' in ok)) throw new Error('Yapay zekâ çalışırken değiştirilemez')
  if (ok.provider && ok.provider !== d.provider) { Object.assign(ok, { useAcct: undefined, model: getSettings().models[ok.provider as ChatDoc["provider"]], effort: undefined }); const to = ok.provider as ChatDoc['provider']; if (!d.messages.some((m) => m.id === d.marks?.[to])) delete d.sessions[to]; d.carry = d.messages.length > 0 && !(d.sessions[to] && d.messages.at(-1)?.id === d.marks?.[to]) }
  if ('cwd' in ok && d.copy) throw new Error('Önce ayrı kopyadaki çalışmayı bitir')
  if ('cwd' in ok) { d.sessions = {}; d.carry = d.messages.length > 0 }
  if (ok.cwd) place(ok.cwd as string)
  if ('dirs' in ok) {
    const l2 = [...new Set(((ok.dirs as string[] | undefined) ?? []).map((x) => resolve(String(x))))]
    if (l2.length && isRemote(where(path, d))) throw new Error('Uzak klasörde çalışırken ek klasör kullanılamaz')
    if (l2.length > 12 || !((ok.dirs as string[] | undefined) ?? []).every((x) => isAbsolute(x)) || !l2.every((x) => existsSync(x) && statSync(x).isDirectory())) throw new Error('Klasör bulunamadı')
    if (l2.length) ok.dirs = l2; else Object.assign(ok, { dirs: undefined }); if (Object.keys(d.sessions).length) ok.dirsNew = true
  }
  Object.assign(d, ok); l.s.cwd = where(path, d)
  if (!l.cur) drop(l); else if ('permission' in ok || 'model' in ok || 'effort' in ok) l.stale = true
  push(l, { doc: { ...ok, carry: d.carry }, meta: { cwd: l.s.cwd } }); save(l, true)
}
const note = (text: string): Message => ({ id: id(), role: 'note', ts: Date.now(), parts: [{ t: 'text', text }] })
export const clear = async (path: string) => {
  const l = await get(path); if (on(l)) throw new Error('Önce yapay zekâyı durdur')
  drop(l); const back = l.s.doc.sessions; l.s.doc.sessions = {}; l.s.doc.carry = false; l.s.context = undefined
  const n: Message = { ...note('Temizlendi · yeni konuşma'), ...(talkOf(l.s.doc.messages).some((m) => m.role !== 'note') ? { back } : {}) }; l.s.doc.messages.push(n); push(l, { messages: [n], meta: { context: undefined } }); save(l, true); status(l, 'idle')
}
/** Temizlenmiş konuşmaya döner: oturumu duruyorsa oradan, durmuyorsa konuşma metniyle sürer. */
export const back = async (path: string, nid: string) => {
  const l = await get(path), d = l.s.doc, n = d.messages.find((m) => m.id === nid); if (on(l)) throw new Error('Önce yapay zekâyı durdur'); if (!n?.back) throw new Error('Bu konuşma bulunamadı')
  drop(l); if (talkOf(d.messages).some((m) => m.role !== 'note')) { const w: Message = { ...note('Temizlendi · öteki konuşma burada kaldı'), back: d.sessions }; d.messages.push(w); push(l, { messages: [w] }) }
  d.sessions = { ...n.back }; d.carry = !d.sessions[d.provider]; d.summary = undefined; l.s.context = undefined
  const r: Message = { ...note('Önceki konuşmaya dönüldü'), ret: nid }; d.messages.push(r); push(l, { messages: [r], doc: { carry: d.carry }, meta: { context: undefined } }); save(l, true); status(l, 'idle')
}
export const calm = async (path: string) => { const l = await get(path); l.heard = Date.now(); l.s.quiet = undefined; push(l, { meta: { quiet: undefined } }) }
/** Zamanlı iletiyi beklemeden gönderir; tekrarlanan ileti sıradaki zamanını korur. */
export const laterNow = async (path: string, lid: string) => { const l = await get(path), it = l.s.doc.later?.find((x) => x.id === lid); if (!it) return; if (!it.every) await unlater(path, lid); await send(path, named(it.text), undefined, it.skills) }
/** Özel sekmenin sohbeti: sekmenin yanında durur, dosyayı doğrudan düzenler. */
export const tab = async (path: string) => {
  const note = path.endsWith('.md'); if (!note && !path.endsWith('.html')) throw new Error('Yalnız not, kart ve sekmelerde çalışır'); await vault.read(path)
  const dir = dirOf(path), name = `${baseOf(path)} ${note ? 'notu' : 'sekmesi'}`, p = (dir ? dir + '/' : '') + name + '.chat'; if (existsSync(vault.abs(p))) return p
  const s = getSettings(); return vault.create(dir, name, '.chat', JSON.stringify(newDoc({ cwd: dirname(vault.abs(path)), permission: s.permission === 'read' ? 'ask' : s.permission, instructions: note ? `Bu sohbet “${baseOf(path)}.md” notunun yanında açık. Kullanıcı notla ilgili konuşuyor: önce dosyayı oku, isteneni doğrudan dosyada düzenle; kaydettiğin an not ekranda yenilenir. İstenmeyen bölümlere dokunma. Cevabın bir iki cümle olsun.` : `İşin bu klasördeki “${baseOf(path)}.html” dosyasını geliştirmek: o dosya TLK Studio'da tam sayfa bir sekme olarak açık. Dosyayı kullanıcının isteğine göre düzenle; kaydettiğin an sekme yenilenir. Yeni kart ya da tuval açma, hep bu dosyayı değiştir. İçinde <!-- atolye:bos --> varsa sekme boştur, sayfayı baştan yaz ve o satırı kaldır. Cevabın bir iki cümle olsun.\n${CARD_GUIDE}` }), null, 1))
}
/** Kart ya da mod yapay zekâya sorar. Cevaplar yalnız okuyan ayrı bir sohbette durur; kullanıcı ne sorulduğunu ve ne harcandığını orada görür. */
const ASKED = 'Sana TLK Studio içindeki bir oyun ya da araç soru soruyor; cevabını bir program okuyacak. Yalnız istenen biçimde, kısa cevap ver. Dosya okuma, araç kullanma, açıklama ekleme.'
const asking = new Set<string>(), asked = new Map<string, number[]>(), HOURLY = 60
export const answer = async (of: string, name: string, q: string): Promise<string> => {
  const t = q.trim().slice(0, 8000); if (!t) throw new Error('Metin boş')
  if (asking.has(of)) throw new Error('Önceki sorunun cevabı bekleniyor')
  const now = Date.now(), was = (asked.get(of) ?? []).filter((x) => now - x < 36e5); if (was.length >= HOURLY) throw new Error(`Saatte en çok ${HOURLY} soru sorulabilir`)
  asking.add(of); asked.set(of, [...was, now])
  try {
    const dir = of.endsWith('.html') ? dirOf(of) : '', base = `${name} soruları`, at = (n: number) => (dir ? dir + '/' : '') + base + (n ? ` ${n + 1}` : '') + '.chat'
    // Aynı adlı başka bir sohbet varsa ona yazılmaz; yalnız bu kaynağın kendi soru sohbeti sürer.
    let path = ''; for (let n = 0; n < 50 && !path; n++) { const p = at(n); if (!existsSync(vault.abs(p))) path = vault.create(dir, baseOf(p), '.chat', JSON.stringify(newDoc({ permission: 'read', cwd: helperDir(), instructions: ASKED, asker: of }), null, 1)); else if ((await get(p)).s.doc.asker === of) path = p }
    if (!path || !existsSync(vault.abs(path))) throw new Error('Soru sohbeti açılamadı')
    const l = await get(path); if (l.s.doc.permission !== 'read') throw new Error(`“${base}” sohbetinin yetkisi değişmiş; Salt okunur yapınca kart yeniden sorabilir`); if (on(l)) throw new Error('Önceki sorunun cevabı bekleniyor')
    const last = l.s.doc.messages.at(-1)?.id; await send(path, t)
    for (let i = 0; i < 360; i++) { await new Promise((r) => setTimeout(r, 500)); const s = (await get(path)).s, all = s.doc.messages, m = all.slice(all.findIndex((x) => x.id === last) + 1).find((x) => x.role === 'assistant'); if (on(l)) continue; if (s.status === 'error' || !m) throw new Error(s.status === 'error' ? 'Yapay zekâ cevap veremedi' : 'Cevap gelmedi'); const a = answerOf(m).trim(); if (!a) throw new Error('Cevap gelmedi'); return a.slice(0, 20000) }
    await stop(path); throw new Error('Cevap üç dakikada gelmedi')
  } finally { asking.delete(of) }
}
/** Konuşmayı özetletir, sonra aynı sohbette özetten sürer. */
const squeeze = new Set<string>()
export const compact = async (path: string) => {
  const l = await get(path); if (on(l)) throw new Error('Önce yapay zekâyı durdur'); if (!l.s.doc.messages.length) throw new Error('Özetlenecek konuşma yok')
  squeeze.add(path); await send(path, 'Bu konuşmayı, sıfırdan başlayan biri devam edebilsin diye özetle: amaç, verilen kararlar, yapılanlar, değişen dosyalar, kalan işler. Hiçbir dosyayı değiştirme.')
}
whenDone((path, answer, error) => { if (!squeeze.delete(path) || error || !answer) return; void clear(path).then(async () => { const l = await get(path); l.s.doc.summary = answer; l.s.doc.carry = true; push(l, { doc: { carry: true } }); save(l, true) }).catch(() => {}) })
/** Akış her çalışmaya temiz konuşmayla başlasın diye. */
export const freshen = async (path: string) => { const l = await get(path); if (!on(l) && l.s.doc.messages.length && l.s.doc.messages.at(-1)!.role !== 'note') await clear(path) }
export const branch = async (path: string, message: string, level = 0) => {
  const l = await get(path), i = l.s.doc.messages.findIndex((m) => m.id === message)
  if (i < 0) throw new Error('İleti bulunamadı')
  const doc: ChatDoc = { ...structuredClone(l.s.doc), sessions: {}, carry: true, later: undefined, queue: undefined, at: undefined, copy: undefined, level: level || undefined, cwd: l.s.doc.copy ? l.s.doc.copy.cwd : l.s.doc.cwd ?? (dirOf(path) ? undefined : l.s.doc.cwd) }
  doc.messages = [...doc.messages.slice(0, i + 1).map((m) => ({ ...m, undo: undefined })), note(`${baseOf(path)} sohbetinden ayrıldı`)]
  return vault.create(dirOf(path), `Dal · ${baseOf(path)}`, '.chat', JSON.stringify(doc, null, 1))
}
const undoOf = async (path: string, message: string) => {
  const l = await get(path), m = l.s.doc.messages.find((x) => x.id === message)
  if (!m?.undo || ![m.undo.before, m.undo.after].every((h) => /^[0-9a-f]{40,64}$/.test(h))) throw new Error('Bu turda değişen dosya yok')
  return { l, m, u: m.undo }
}
export const revert = async (path: string, message: string, file?: string) => {
  const { l, m, u } = await undoOf(path, message)
  if (on(l)) throw new Error('Önce yapay zekâyı durdur')
  if (u.shared && !file) throw new Error(`${u.shared.join(', ')} aynı klasörde aynı anda çalıştı. Dosyaları listeden tek tek geri al.`)
  const { kept, back } = await undo.revert(u.cwd ?? l.s.cwd, u, file)
  push(l, { messages: [m] }); save(l, true)
  return kept.length ? `${kept.length} dosya sonradan değiştiği için olduğu gibi bırakıldı: ${kept.slice(0, 3).join(', ')}` : back ? (file ? `${file} geri alındı` : 'Turun değişiklikleri geri alındı') : 'Değişiklikler yeniden uygulandı'
}
export const diff = async (path: string, message: string, file: string) => { const { l, u } = await undoOf(path, message); return undo.diff(u.cwd ?? l.s.cwd, u, file) }

/** Bağlı klasörler değişti: boştaki sohbetler yeni klasörünü gösterir, eski klasördeki ajanı kapanır. */
export const relinked = () => { for (const l of live.values()) { const cwd = where(l.s.path, l.s.doc); if (cwd === l.s.cwd || on(l)) continue; drop(l); l.s.cwd = cwd; push(l, { meta: { cwd } }) } }
export const moved = (from: string, to: string) => {
  for (const [p, l] of [...live]) if (p === from || p.startsWith(from + '/')) { const n = to + p.slice(from.length); live.delete(p); l.s.path = n; live.set(n, l) }
  relinked()
  for (const m of [heads, rest] as Map<string, any>[]) for (const [p, h] of [...m]) if (p === from || p.startsWith(from + '/')) { m.delete(p); m.set(to + p.slice(from.length), h) }
}
/** Silinen yolun sohbetlerini kapatır; çalışan varsa silmeyi engeller. */
export const closing = (path: string) => {
  const hit = [...live].filter(([p]) => p === path || p.startsWith(path + '/'))
  if (hit.some(([, l]) => on(l))) throw new Error('Çalışan sohbet silinemez, önce durdur')
  for (const [p, l] of hit) { if (l.save) save(l, true); drop(l); clearTimeout(l.sleep); live.delete(p) }
}
export const flushMoves = (path: string) => { for (const [p, l] of live) if ((p === path || p.startsWith(path + '/')) && l.save) save(l, true) }
/** Sohbet listesinin özeti. Değişmemiş dosya yeniden okunmaz; açılışta yüzlerce sohbet belleğe alınmaz. */
interface Head { m: number; ts: number; last: string; n: number; role?: string; later?: boolean }
let heads = new Map<string, Head>(), headsOf = '', hs: NodeJS.Timeout | undefined
const headsFile = () => join(app.getPath('userData'), 'sohbet-ozeti.json')
const headOf = (d: ChatDoc, m: number): Head => { const x = d.messages.at(-1); return { m, ts: x?.end ?? x?.ts ?? 0, n: d.messages.length, last: plain(answerOf(d.messages.findLast((q) => q.role === 'assistant')).slice(0, 600))!.slice(0, 120), role: d.role, later: !!d.later?.length || undefined } }
const chatFiles = async () => { const walk = (es: Awaited<ReturnType<typeof vault.tree>>): typeof es => es.flatMap((e) => (e.dir ? walk(e.children!) : e.path.endsWith('.chat') ? [e] : [])); return walk(await vault.tree()) }
export const list = async () => {
  const root = getSettings().vault
  if (headsOf !== root) { headsOf = root; try { const x = JSON.parse(readFileSync(headsFile(), 'utf8')); heads = new Map(x.root === root ? Object.entries(x.heads as Record<string, Head>) : []) } catch { heads = new Map() } }
  const files = await chatFiles().catch(() => null); if (!files) return []; const have = new Set(files.map((e) => e.path)), out: { path: string; status: ChatStatus; ts: number; last: string }[] = []
  let changed = false, k = 0
  for (const p of heads.keys()) if (!have.has(p)) { heads.delete(p); changed = true }
  const one = async (e: (typeof files)[number]) => {
    const l = live.get(e.path); let h = heads.get(e.path)
    if (l) heads.set(e.path, (h = headOf(l.s.doc, l.save || l.cur ? 0 : e.mtime)))
    else if (!h || h.m !== e.mtime) { try { h = headOf(parse(await vault.read(e.path)), e.mtime) } catch { return } heads.set(e.path, h); changed = true }
    if (h.later && !live.has(e.path)) await get(e.path).catch(() => {})
    if (h.n) out.push({ path: e.path, status: live.get(e.path)?.s.status ?? rest.get(e.path)?.status ?? 'idle', ts: h.ts, last: h.last })
  }
  await Promise.all(Array.from({ length: 6 }, async () => { while (k < files.length) await one(files[k++]) }))
  if (changed) { clearTimeout(hs); hs = setTimeout(saveHeads, 1500) }
  return out.sort((a, b) => b.ts - a.ts)
}
const saveHeads = () => { clearTimeout(hs); hs = undefined; if (headsOf) try { put(headsFile(), JSON.stringify({ root: headsOf, heads: Object.fromEntries(heads) })) } catch (e) { console.error('sohbet özeti', e) } }
/** Hesap ya da bağlantı ayarı değişince boştaki ajanlar kapanır; sonraki iletide yeni ayarla açılır. */
export const renew = () => { for (const l of live.values()) if (!on(l)) drop(l); else l.stale = true }

const STEP = { hour: 36e5, five: 18e6, day: 864e5, week: 6048e5 }
export const later = async (path: string, it: Omit<Later, 'id'>) => {
  const l = await get(path), text = it.text?.trim()
  if ((!text && !it.skills?.length) || !Number.isFinite(it.at)) throw new Error('İleti ve zaman gerekli')
  if (it.at < Date.now() - 60e3) throw new Error('Bu zaman geçmişte kaldı')
  l.s.doc.later = [...(l.s.doc.later ?? []), { id: id(), text: text ?? '', at: it.at, ...(it.of ? { of: it.of } : {}), ...(it.skills?.length ? { skills: it.skills.map(String).slice(0, 20) } : {}), ...(it.every && it.every in STEP ? { every: it.every } : {}) }].sort((a, b) => a.at - b.at)
  push(l, { doc: { later: l.s.doc.later } }); save(l, true)
}
export const unlater = async (path: string, lid: string) => { const l = await get(path); l.s.doc.later = (l.s.doc.later ?? []).filter((x) => x.id !== lid); push(l, { doc: { later: l.s.doc.later } }); save(l, true) }
/** @[dosya] yazısını, ajanın açabileceği gerçek yola çevirir. */
export const named = (t: string) => t.replace(/@\[([^\]\n]+)\]/g, (all, p) => { try { return `"${vault.abs(p).replace(/\\/g, '/')}"` } catch { return all } })
/** Zamanı gelen iletileri gönderir. TLK Studio kapalıyken geçenler açılışta bir kez gider; tekrarlananlar geçmişi biriktirmez. */
export const tick = (now = Date.now()) => {
  for (const l of live.values()) {
    // Uzun süren komut sessiz olabilir; ona daha çok süre tanınır.
    if (l.cur && l.s.status === 'working' && !l.s.wait && !l.s.quiet && l.heard && now - l.heard > (l.cur.parts.some((p) => p.t === 'step' && p.status === 'run' && (p.kind === 'run' || p.kind === 'agent')) ? 9e5 : 24e4)) { l.s.quiet = l.heard; push(l, { meta: { quiet: l.heard } }) }
    const due = l.s.doc.later?.find((x) => x.at <= now && !x.held); if (!due || on(l)) continue
    let at = due.at; if (due.every) while (at <= now) at += STEP[due.every]
    l.s.doc.later = l.s.doc.later!.flatMap((x) => (x !== due ? [x] : due.every ? [{ ...x, at }] : [])).sort((a, b) => a.at - b.at)
    push(l, { doc: { later: l.s.doc.later } }); save(l, true); void turn(l, named(due.text), undefined, due.skills)
  }
}
export const copyDiff = async (path: string) => { const l = await get(path); return l.s.doc.copy ? copies.diff(l.s.doc.copy) : [] }
/** Kendi kopyada çalışma: başlat, durumuna bak, değişiklikleri ana klasöre getir, bitir. */
export const copy = async (path: string, act: 'start' | 'status' | 'bring' | 'drop' | 'commit', text?: string): Promise<{ files: number; note?: string; lost?: boolean }> => {
  const l = await get(path), d = l.s.doc
  if (act === 'status' && d.copy && !copies.alive(d.copy)) return { files: 0, lost: true }
  if (act === 'status') return d.copy ? copies.status(d.copy) : { files: 0 }
  if (on(l)) throw new Error('Önce yapay zekâyı durdur')
  const settle = () => { drop(l); l.s.cwd = where(path, d); push(l, { doc: { copy: d.copy, cwd: d.cwd, carry: d.carry }, meta: { cwd: l.s.cwd } }); save(l, true) }
  const fresh = () => { d.sessions = {}; d.carry = d.messages.length > 0 }
  if (act === 'start') { if (d.copy) throw new Error('Bu sohbet zaten ayrı kopyada'); const r = await copies.start(l.s.cwd, baseOf(path)); d.copy = { ...r.copy, cwd: d.cwd }; d.cwd = r.cwd; fresh(); settle(); return { files: 0 } }
  if (!d.copy) throw new Error('Bu sohbetin ayrı kopyası yok')
  if (act === 'commit') { const n = await copies.commit(d.copy, text?.trim() || baseOf(path)); return { files: n, note: n ? `${n} dosya ${d.copy.branch} dalına işlendi` : 'İşlenecek yeni değişiklik yok' } }
  if (act === 'bring') { const r = await copies.bring(d.copy); d.copy = { ...d.copy, base: r.base }; settle(); return { files: r.files } }
  drop(l); await restCodex(); const note = copies.alive(d.copy) ? await copies.drop(d.copy) : void (await copies.drop(d.copy).catch(() => {})); d.cwd = typeof d.copy.cwd === 'string' ? d.copy.cwd : undefined; d.copy = undefined; fresh(); settle(); return { files: 0, note }
}
/** Kopyaya not düşer. pr: açılan istek, sonraki gönderim onu günceller; race: ait olduğu yarış. */
export const mark = async (path: string, x: { pr?: string; race?: string }) => { const l = await get(path), d = l.s.doc; if (!d.copy) return; d.copy = { ...d.copy, ...x }; push(l, { doc: { copy: d.copy } }); save(l, true) }
/** En son kullanılan yardımcı sohbet; yoksa açar. */
export const helper = async () => {
  await list()
  const l = [...heads].filter(([, h]) => h.role === 'yardimci').sort((a, b) => b[1].ts - a[1].ts)[0]
  return l ? l[0] : vault.create('', 'Yardımcı', '.chat', JSON.stringify(newDoc({ role: 'yardimci', ...(known(getSettings().helper?.provider as ChatDoc['provider']) ? { ...getSettings().helper, model: getSettings().helper?.model } : {}) }), null, 1))
}
/** Verilen andan sonra dokunulmuş sohbetler. */
export const since = async (t: number) => { const out: { path: string; doc: ChatDoc; status?: string; queue: number }[] = []; for (const e of await chatFiles()) { const l = live.get(e.path); if (!l && e.mtime < t) continue; try { out.push({ path: e.path, doc: l?.s.doc ?? parse(await vault.read(e.path)), status: l?.s.status, queue: l?.s.queue.length ?? 0 }) } catch { /* bozuk sohbet atlanır */ } } return out }
/** Sohbet dosyaları diskteki haliyle. */
export const docsAt = async () => { const out: [string, ChatDoc][] = []; for (const { path } of await chatFiles()) try { out.push([path, parse(await vault.read(path))]) } catch { /* bozuk sohbet atlanır */ } return out }
export const docs = async () => { const out: ChatDoc[] = []; for (const p of (await chatFiles()).map((e) => e.path)) try { out.push(live.get(p)?.s.doc ?? parse(await vault.read(p))) } catch { /* bozuk sohbet atlanır */ } return out }
export const session = async (path: string) => { const l = await get(path); if (l.cur) throw new Error('Önce yapay zekâyı durdur'); drop(l); return { provider: l.s.doc.provider, sid: l.s.doc.sessions[l.s.doc.provider], cwd: l.s.cwd, acct: l.s.doc.acct ?? '' } }
/** Çalışmayan sohbetin ajanını kapatıp belleğini boşaltır; konuşma kalır. */
export const quit = (path: string) => { const l = live.get(path); if (!l) return; if (l.cur) throw new Error('Sohbet şu an çalışıyor'); drop(l) }
export const working = () => [...live.values()].filter((l) => l.cur).map((l) => l.s.path)
export const closeAll = () => { for (const l of live.values()) { const open = l.cur || l.save || l.closing; if (l.cur) { l.stopped = true; l.cur.end = Date.now(); l.cur.error = 'TLK Studio kapanınca yarıda kaldı' } if (open) save(l, true); drop(l) } if (hs) saveHeads() }
