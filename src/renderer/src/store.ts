import { LOC } from '@shared/lang'
import { create } from 'zustand'
import type { Api, CanvasDoc, CanvasNode, ChatState, FlowState, FocusDoc, ModelInfo, Provider, ProviderInfo, QuickJob, Settings, VaultEntry } from '@shared/types'
import { baseOf, dirOf, extOf, id, isPicture, mergeCanvas, parseCanvas } from '@shared/canvas'
import { hueMoved } from './hue'

declare global { interface Window { api: Api } }
export const api = window.api

export interface MenuItem { label: string; /** Yana açılan alt menü. */ sub?: MenuItem[]; off?: boolean; /** Seçili olan. */ on?: boolean; bot?: string; run?: () => void; danger?: boolean; hint?: string; sep?: boolean; colors?: (c?: string) => void }
export interface Canv { doc: CanvasDoc; undo: string[]; redo: string[]; /** Diskteki son bilinen hali; birleştirme buna göre yapılır. */ base: string }
interface Recent { path: string; status: string; ts: number; last: string }
interface S {
  settings: Settings; tree: VaultEntry[]; /** Kasadaki bütün yollar. */ paths: Set<string>; /** Sohbetin durumu; sohbet belleğe alınmadan da bilinir. */ stat: Record<string, string>; chats: Record<string, ChatState>; recent: Recent[]; flows: Record<string, FlowState>
  canv: Record<string, Canv>; focus: Record<string, FocusDoc>; providers: ProviderInfo[]; models: Partial<Record<Provider, ModelInfo[]>>
  sel: string[]; toast: { text: string; act?: { label: string; run: () => void } } | null; menu: { x: number; y: number; items: MenuItem[] } | null
  palette: boolean; prefs: boolean; ask: { title: string; value: string; multi?: boolean; color?: boolean; /** Boş bırakılabilir. */ bare?: boolean; ok: string; run: (v: string) => void } | null
  /** Küçük penceredeki Yardımcı sohbetinin yolu. */ helper: string
  /** Okunamayan dosyalar ve nedeni. */ bad: Record<string, string>
  /** Kurulum penceresi açık olan yapay zekâ. */ kur: Provider | null
  dock: boolean; dockKind: 'term' | 'web' | 'files' | 'helper' | `mod:${string}`; /** Ajanların açtığı sayfalar ve yan panelde seçili olan; boşsa kullanıcının kendi sayfası. */ webs: string[]; webOf: string; file: { of: string; path: string; line?: number } | null; fill: { path: string; text: string } | null; page: string; past: string | null; zoom: string | null; zooms: string[]; sure: { title: string; detail?: string; ok: string; run: () => void } | null; skillsN: number; side: boolean; diff: { path: string; msg: string; file: string } | null; review: string | null; /** GitHub'a gönderme penceresi. */ gonder: { chat: string; title?: string; body?: string } | null; goto: { path: string; near?: string; n: number } | null; /** Aramada bulunan ileti; sohbet oraya kayar. */ spot: { path: string; msg: string } | null; /** Kenar çubuğunda birlikte seçilen dosyalar. */ rows: string[]; /** Bilgisayar pilde ve tasarruf açık. */ saving: boolean; edited: Record<string, number>
}
export const useS = create<S>(() => ({
  settings: null as unknown as Settings, tree: [], paths: new Set(), stat: {}, chats: {}, recent: [], flows: {}, canv: {}, focus: {}, providers: [], models: {}, sel: [], toast: null, menu: null,
  helper: '', palette: false, prefs: false, kur: null, ask: null, dock: false, dockKind: 'term', webs: [], webOf: '', file: null, fill: null, page: 'ai', past: null, zoom: null, zooms: [], sure: null, bad: {}, skillsN: 0, side: true, diff: null, review: null, gonder: null, goto: null, spot: null, rows: [], saving: false, edited: {}
}))
const set = useS.setState
export const get = useS.getState

let tt: ReturnType<typeof setTimeout>
export const toast = (text: string, act?: { label: string; run: () => void }) => { clearTimeout(tt); set({ toast: { text, act } }); tt = setTimeout(() => set({ toast: null }), act ? 8000 : 4000) }
export const why = (e: unknown) => { const t = String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); return /SyntaxError|JSON/.test(t) ? 'Dosyanın içi bozuk' : /ENOENT/.test(t) ? 'Dosya artık yok' : /EBUSY|EPERM|EACCES/.test(t) ? 'Dosya başka bir programda açık ya da izin yok' : t }
/** Silinmiş ya da taşınmış klasörün yerine yenisini seçtirir. */
export const pickCwd = async (path: string) => { const d = await attempt(api.vault.pickFolder()); if (!d) return false; const ok = await attempt(api.chat.set(path, { cwd: d }).then(() => true)); if (ok) toast('Klasör değişti. İletiyi yeniden gönderebilirsin.'); return !!ok }
export const fail = (e: unknown) => toast(why(e))
const broken = (path: string, e?: unknown) => set((s) => { if (e === undefined && !s.bad[path]) return s; const { [path]: _, ...bad } = s.bad; return { bad: e === undefined ? bad : { ...bad, [path]: why(e) } } })
/** Yolu değişen dosyaya bağlı, ekranda tutulan her şey (taslak, terminal ekranı) buradan haber alır. */
export const movers = new Set<(fix: (p: string) => string) => void>()
const keyOfPath = new Map<string, string>(); let keyN = 0
/** Adı değişen sohbetin ekranı yeniden kurulmaz: imleç, yazılan ve süren kayıt yerinde kalır. */
export const sameKey = (p: string) => keyOfPath.get(p) ?? p
/** Gönderilmemiş yazılar; ad değişince sohbetle gider, program kapanınca saklanır. */
export const drafts = new Map<string, string>((() => { try { return JSON.parse(localStorage.getItem('taslak') ?? '[]') } catch { return [] } })())
let dt: ReturnType<typeof setTimeout>
/** Bu pencerede değişenler; öteki pencerenin yazdıkları ezilmez. */
const changed = new Set<string>()
const keepDrafts = () => {
  clearTimeout(dt); if (!changed.size) return
  try { const all = new Map<string, string>(JSON.parse(localStorage.getItem('taslak') ?? '[]')); for (const k of changed) { const v = drafts.get(k); all.delete(k); if (v?.trim()) all.set(k, v) } localStorage.setItem('taslak', JSON.stringify([...all].slice(-80))); changed.clear() } catch { /* yer yoksa bu oturumda kalır */ }
}
addEventListener('storage', (e) => { if (e.key !== 'taslak') return; try { const all = new Map<string, string>(JSON.parse(e.newValue ?? '[]')); for (const k of [...drafts.keys()]) if (!all.has(k) && !changed.has(k)) drafts.delete(k); for (const [k, v] of all) if (!changed.has(k)) drafts.set(k, v) } catch { /* bozuk kayıt */ } })
export const draft = (path: string, v: string) => { changed.add(path); if (v) drafts.set(path, v); else drafts.delete(path); clearTimeout(dt); dt = setTimeout(keepDrafts, 600) }
export const attempt = async <T,>(p: Promise<T>): Promise<T | undefined> => { try { return await p } catch (e) { fail(e); return undefined } }
export const menu = (e: { clientX: number; clientY: number; preventDefault(): void; stopPropagation(): void }, items: MenuItem[]) => { e.preventDefault(); e.stopPropagation(); set({ menu: { x: e.clientX, y: e.clientY, items } }) }
export const prompt = (title: string, value: string, ok: string, run: (v: string) => void, multi = false, bare = false) => set({ ask: { title, value, ok, run, multi, bare } })

export const askColor = (run: (c: string) => void) => set({ ask: { title: 'Özel renk', value: '#5fb8a5', ok: 'Uygula', color: true, run: (v) => { if (/^#[0-9a-f]{6}$/i.test(v)) run(v); else toast('Renk #RRGGBB biçiminde olmalı') } } })
export const sure = (title: string, ok: string, run: () => void, detail?: string) => set({ sure: { title, ok, run, detail } })
/** Ekranın bir parçasını resim olarak kaydettirir; araç çubukları resme girmez. */
export const snap = async (el: HTMLElement, name: string) => {
  document.body.classList.add('snap'); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  const b = el.getBoundingClientRect(), f = await attempt(api.picture({ x: b.x, y: b.y, width: b.width, height: b.height }, name))
  document.body.classList.remove('snap'); if (f) toast('Resim kaydedildi')
}
/** Notu ya da konuşmayı biçimli PDF olarak kaydettirir. */
export const savePdf = async (name: string, md: string) => {
  const [{ renderToStaticMarkup }, { createElement }, { default: Markdown }, { default: gfm }] = await Promise.all([import('react-dom/server'), import('react'), import('react-markdown'), import('remark-gfm')])
  const f = await attempt(api.pdf(name, renderToStaticMarkup(createElement(Markdown, { remarkPlugins: [gfm], components: { img: ({ alt }: { alt?: string }) => createElement('em', null, `[${alt || 'resim'}]`) } }, md)))); if (f) toast('PDF kaydedildi')
}
export const chatPdf = async (path: string) => { const c = await attempt(api.chat.open(path, true)); if (!c) return; await savePdf(baseOf(path), `# ${baseOf(path)}\n\n` + c.doc.messages.map((m) => { const t = m.parts.filter((p) => p.t === 'text').map((p) => p.text).join('\n\n'); return t.trim() ? `**${m.role === 'user' ? 'Sen' : 'Cevap'}** · ${new Date(m.ts).toLocaleString(LOC)}\n\n${t}` : '' }).filter(Boolean).join('\n\n---\n\n')) }
/** Yapay zekânın ekranda yaptıkları: sekme, yan yana görünüm, paneller, ayar sayfası. */
const onScreen = (is: string, path?: string, what?: string) => {
  if (is === 'sekme_ac' && path) openTab(path); else if (is === 'sekme_kapat' && path) closeTab(path); else if (is === 'yan_yana' && path) openTab(path, true); else if (is === 'tek_ekran') void patchSettings({ split: undefined })
  else if (is === 'yan_panel') set(what === 'kapat' ? { dock: false } : { dock: true, dockKind: what as 'files' }); else if (is === 'kenar_cubugu') set({ side: what !== 'kapat' }); else if (is === 'ayar_sayfasi') prefsAt(what!); else if (is === 'ana_sayfa') openTab('ana:'); else if (is === 'gun_ozeti') openTab('gun:')
}
export const prefsAt = (page: string) => set({ prefs: true, page })
/** Bakılan yerin çalışma klasörünü belirleyen dosya: seçili sohbet, açık sohbet ya da klasör. */
export const here = () => { const s = get(), a = s.settings.active; if (!a || isPage(a)) return 'x'; if (a.endsWith('.canvas')) { const n = s.canv[a]?.doc.nodes.find((x) => x.id === s.sel[0] && x.file?.endsWith('.chat')); if (n) return n.file! } return a }
/** Metni bir sohbetin yazı kutusuna ekler; göndermek kullanıcıya kalır. */
export const fillChat = (path: string, text: string) => set({ fill: { path, text } })

/** İkinci pencerede sekmeler yalnız o pencerenindir, kaydedilmez. */
export const alone = decodeURIComponent(location.hash.slice(1))
/** Küçük Yardımcı penceresi: yalnız sohbeti çizer; sekme, dosya, ayar ve geçmiş ana pencerede açılır. */
const small = alone === 'yardimci:'
const hand = (job: QuickJob) => void attempt(api.quick('main', job))
// Her adım durumu temizler ve bu dinleyiciyi yeniden çağırır; bu yüzden bir seferde tek iş devredilir.
if (small) useS.subscribe((s) => {
  if (s.prefs) { set({ prefs: false }); hand({ is: 'ayar', page: s.page }) }
  else if (s.past) { set({ past: null }); hand({ is: 'gecmis', path: s.past }) }
  else if (s.kur) { set({ kur: null }); hand({ is: 'kur', id: s.kur }) }
  else if (s.gonder) { set({ gonder: null }); hand({ is: 'gonder', path: s.gonder.chat }) }
  else if (s.dock) { set({ dock: false, file: null }); if (s.dockKind === 'files' && s.file) hand({ is: 'dosya', ...s.file }) }
})
/** Küçük pencereden gelen iş; ana pencerede yapılır. */
const onJob = (j: QuickJob) => {
  if (j.is === 'ayar') return prefsAt(j.page)
  if (j.is === 'kur') return set({ kur: j.id })
  set({ prefs: false })
  if (j.is === 'dosya') return set({ dock: true, dockKind: 'files', file: { of: j.of, path: j.path, line: j.line } })
  if (j.is === 'sekme') { if (j.text && !drafts.get(j.path)) draft(j.path, j.text); openTab(j.path, j.right) }
  else if (j.is === 'goster') reveal(j.path); else if (j.is === 'gecmis') set({ past: j.path }); else set({ gonder: { chat: j.path } })
}
/** Ajan için resmi alınan görünmez pencere; dolu ise tuvalde yalnız o karta bakılır. */
export const looking = (window as unknown as { bakis?: string }).bakis
if (looking !== undefined) document.documentElement.classList.add('bakis')
const isPage = (t?: string) => !!t && /^(https?|eklenti|sohbet|ana|gun):/.test(t)
const mine = ({ tabs: _t, active: _a, split: _s, views: _v, ...rest }: Partial<Settings>) => rest
export const patchSettings = async (p: Partial<Settings>) => { set((s) => ({ settings: { ...s.settings, ...p } })); const q = alone ? mine(p) : p; if (Object.keys(q).length) await attempt(api.settings.set(q)) }
let vt: ReturnType<typeof setTimeout>
export const saveView = (path: string, v: { x: number; y: number; z: number }) => { const views = (get().settings.views ??= {}); views[path] = v; clearTimeout(vt); if (!alone) vt = setTimeout(() => void api.settings.set({ views }), 500) }

const recents = async () => { const recent = await api.chat.list(); set((s) => ({ recent, stat: { ...s.stat, ...Object.fromEntries(recent.map((r) => [r.path, r.status])) } })) }
export const refresh = async () => { const r = recents(), tree = await api.vault.tree(); set({ tree, paths: new Set(flat(tree).map((e) => e.path)) }); await r }
export const flat = (es: VaultEntry[]): VaultEntry[] => es.flatMap((e) => (e.dir ? [e, ...flat(e.children!)] : [e]))

// --- sohbetler
const opening = new Set<string>()
const held = new Map<string, number>(), KEEP = 40
/** Ekranda duran sohbeti bellekte tutar; bırakılanlardan en eskisi 40'ı aşınca unutulur. */
export const holdChat = (path: string) => { const n = (held.get(path) ?? 0) + 1; held.delete(path); held.set(path, n); return () => { const k = held.get(path) ?? 0; if (k > 0) held.set(path, k - 1) } }
const forget = (cs: Record<string, ChatState>) => { let over = Object.keys(cs).length - KEEP; if (over <= 0) return cs; const out = { ...cs }; for (const p of [...held.keys(), ...Object.keys(cs).filter((x) => !held.has(x))]) if (over > 0 && !held.get(p) && out[p] && !['working', 'needs'].includes(out[p].status)) { delete out[p]; held.delete(p); over-- } return out }
export const olderChat = async (path: string) => { const c = get().chats[path], first = c?.doc.messages[0]; if (!c?.more || !first) return; const r = await attempt(api.chat.older(path, first.id)); if (r) set((s) => { const x = s.chats[path]; return x && x.doc.messages[0]?.id === first.id ? { chats: { ...s.chats, [path]: { ...x, more: r.more, doc: { ...x.doc, messages: [...r.messages, ...x.doc.messages] } } } } : s }) }
export const loadChat = (path: string) => { if (get().chats[path] || opening.has(path)) return; opening.add(path); void api.chat.open(path).then((c) => set((s) => ({ stat: s.stat[path] === c.status ? s.stat : { ...s.stat, [path]: c.status }, chats: { ...forget(s.chats), [path]: c } }))).then(() => broken(path), (e) => broken(path, e)).finally(() => opening.delete(path)) }
export const loadModels = (p: Provider) => { if (!get().models[p]) void api.agents.models(p).then((m) => set((s) => ({ models: { ...s.models, [p]: m } }))).catch(() => set((s) => ({ models: { ...s.models, [p]: [] } }))) }

// --- tuvaller
const timers = new Map<string, ReturnType<typeof setTimeout>>()
/** Aynı tuvalin okuma ve yazmaları sırayla yürür. */
const lanes = new Map<string, Promise<unknown>>()
const lane = <T,>(path: string, f: () => Promise<T>) => { const p = (lanes.get(path) ?? Promise.resolve()).catch(() => {}).then(f); lanes.set(path, p); void p.catch(() => {}).finally(() => { if (lanes.get(path) === p) lanes.delete(path) }); return p }
/** Dışarıda değişen tuvali, ekrandaki kaydedilmemiş işin ve geri alma adımlarının altına yerleştirir: kimsenin kartı kaybolmaz. */
const adopt = (path: string, from: string, text: string) => set((s) => {
  const c = s.canv[path]; if (!c || from === text) return c ? { canv: { ...s.canv, [path]: { ...c, base: text } } } : s
  const a = parseCanvas(from), b = parseCanvas(text), old = (l: string[]) => l.map((x) => JSON.stringify(mergeCanvas(a, parseCanvas(x), b)))
  return { canv: { ...s.canv, [path]: { doc: mergeCanvas(a, c.doc, b), undo: old(c.undo), redo: old(c.redo), base: text } } }
})
export const loadCanvas = async (path: string, force = false) => {
  if (!force && get().canv[path]) return
  try { await lane(path, async () => { const text = await api.vault.read(path), c = get().canv[path]; if (c) return adopt(path, c.base, text); const doc = parseCanvas(text); set((s) => ({ canv: { ...s.canv, [path]: { doc, undo: [], redo: [], base: text } } })) }); broken(path) } catch (e) { if (!get().canv[path]) broken(path, e); throw e }
}
const persist = (path: string, now = false) => {
  clearTimeout(timers.get(path))
  const go = () => { timers.delete(path); const c = get().canv[path]; return c ? attempt(lane(path, async () => { const c = get().canv[path]; if (!c) return; const mine = JSON.stringify(c.doc, null, 1), out = await api.vault.write(path, mine, c.base); adopt(path, mine, out) })) : Promise.resolve(undefined) }
  if (now) return go()
  timers.set(path, setTimeout(go, 400)); return Promise.resolve(undefined)
}
export const flushAll = () => Promise.all([...[...timers.keys()].map((p) => persist(p, true)), ...[...lanes.values()].map((p) => p.catch(() => {}))])
/** Tuvali değiştirir. mark=false sürükleme gibi ara adımlarda geri alma kaydı tutmaz. */
export const edit = (path: string, f: (d: CanvasDoc) => CanvasDoc, mark = true) => {
  const c = get().canv[path]; if (!c) return
  set((s) => ({ canv: { ...s.canv, [path]: { base: c.base, doc: f(c.doc), undo: mark ? [...c.undo, JSON.stringify(c.doc)].slice(-40) : c.undo, redo: mark ? [] : c.redo } } })); void persist(path)
}
export const mark = (path: string) => edit(path, (d) => d)
export const undo = (path: string, back = true) => {
  const c = get().canv[path], from = back ? c?.undo : c?.redo; if (!c || !from?.length) return
  const doc = JSON.parse(from.at(-1)!), now = JSON.stringify(c.doc)
  set((s) => ({ sel: [], canv: { ...s.canv, [path]: { base: c.base, doc, ...(back ? { undo: from.slice(0, -1), redo: [...c.redo, now] } : { undo: [...c.undo, now], redo: from.slice(0, -1) }) } } })); void persist(path)
}
export const node = (path: string, nid: string, p: Partial<CanvasNode>, m = true) => edit(path, (d) => ({ ...d, nodes: d.nodes.map((n) => (n.id === nid ? { ...n, ...p, atolye: p.atolye ? { ...n.atolye, ...p.atolye } : n.atolye } : n)) }), m)
export const SIZE: Record<string, [number, number]> = { chat: [420, 560], md: [340, 300], html: [420, 360], term: [560, 340], canvas: [300, 200], focus: [300, 200], sketch: [600, 440], pano: [860, 460], yaris: [900, 560] }
export const place = (path: string, file: string, x: number, y: number, size?: [number, number]) => {
  const [w, h] = size ?? SIZE[extOf(file)] ?? [320, 240], nid = id()
  edit(path, (d) => { const old = d.nodes.find((n) => n.file === file); return old ? { ...d, nodes: d.nodes.map((n) => (n === old ? { ...n, x: Math.round(x), y: Math.round(y) } : n)) } : { ...d, nodes: [...d.nodes, { id: nid, type: 'file', file, x: Math.round(x), y: Math.round(y), width: w, height: h }] } })
  const n = get().canv[path].doc.nodes.find((q) => q.file === file)!; set({ sel: [n.id] }); return n.id
}
export const make = async (dir: string, kind: 'chat' | 'md' | 'canvas' | 'term' | 'focus' | 'sketch' | 'html' | 'pano' | 'yaris', name?: string, text?: string) => {
  const def = { chat: 'Yeni sohbet', md: 'Yeni not', canvas: 'Yeni tuval', term: 'Terminal', focus: 'Odak', sketch: 'Çizim', html: 'Kart', pano: 'Görev panosu', yaris: 'Yarış' }[kind]
  const body = text ?? { chat: '', md: `# ${name ?? 'Yeni not'}\n\n`, canvas: '{"nodes":[],"edges":[]}', term: '{"v":1}', focus: '{"v":1,"view":"tiles","items":[]}', sketch: '{"v":1,"shapes":[]}', html: '', pano: '{"v":1,"tasks":[]}', yaris: '{"v":1,"text":"","runs":[]}' }[kind]
  const p = await attempt(api.vault.create(dir, name ?? def, '.' + kind, body)); if (p) void refresh(); return p
}

/** Tek istek kutusu: kart mı, mod mu, proje mi olacağına yapay zekâ karar verir. */
export const wish = (dir: string) => prompt('Ne yaptırmak istiyorsun?', '', 'Yaptır', (t) => { const x = t.trim(); if (x) void make(dir, 'chat', x.replace(/[\\/:*?"<>|#\s]+/g, ' ').trim().split(' ').slice(0, 5).join(' ').slice(0, 40).trim() || 'İstek').then((p) => { if (p) { openTab(p); void attempt(api.chat.send(p, x)) } }) }, true)

/** Seçili yapay zekâya bilgisayardaki kurulumu inceletip geçiş planı çıkartır. */
export const moveIn = async () => { const p = await make('', 'chat', 'TLK Studio’ya geçiş'); if (!p) return; set({ prefs: false }); openTab(p); void attempt(api.chat.send(p, 'TLK Studio’ya geçiyorum. Bilgisayarımdaki kurulumuma bak: neler hazır, neleri getirebiliriz, neler eksik? Sonra önerdiklerini onayımla getir.')) }

// --- odak
export const loadFocus = async (path: string) => { try { await readFocus(path); broken(path) } catch (e) { broken(path, e); throw e } }
const readFocus = async (path: string) => { const d = JSON.parse(await api.vault.read(path)) as FocusDoc; set((s) => ({ focus: { ...s.focus, [path]: { ...d, view: d.view ?? 'tiles', items: Array.isArray(d.items) ? d.items : [] } } })) }
const steps = new Map<string, FocusDoc[]>()
/** Odakta son düzen değişikliğini geri alır. */
export const undoFocus = (path: string) => { const d = steps.get(path)?.pop(); if (!d) return void toast('Geri alınacak değişiklik yok'); set((s) => ({ focus: { ...s.focus, [path]: d } })); void attempt(api.vault.write(path, JSON.stringify(d, null, 1))) }
export const editFocus = (path: string, p: Partial<FocusDoc>) => { const was = get().focus[path]; if (was) steps.set(path, [...(steps.get(path) ?? []), was].slice(-30)); const d = { ...get().focus[path], ...p }; set((s) => ({ focus: { ...s.focus, [path]: d } })); void attempt(api.vault.write(path, JSON.stringify(d, null, 1))) }
export const focusOn = async (dir: string, items: string[]) => {
  for (const e of flat(get().tree)) if (e.path.endsWith('.focus')) { if (!get().focus[e.path]) await loadFocus(e.path).catch(() => {}); const f = get().focus[e.path]; if (f && f.items.length === items.length && items.every((i) => f.items.includes(i))) return openTab(e.path) }
  const p = await make(dir, 'focus', items.length === 1 ? baseOf(items[0]) : 'Odak', JSON.stringify({ v: 1, view: 'tiles', items })); if (p) openTab(p)
}

// --- sekmeler
export const openTab = (path: string, right = false) => {
  // Küçük pencerede kendi sohbeti zaten açıktır; gerisi ana pencerenin sekmesidir.
  if (small) return path === get().helper ? undefined : hand({ is: 'sekme', path, right, text: changed.has(path) ? drafts.get(path) : undefined })
  const s = get().settings, tabs = s.tabs.includes(path) ? s.tabs : [...s.tabs, path]
  set({ sel: [] })
  if (right) void patchSettings({ tabs, split: path, active: s.active === path ? tabs.find((t) => t !== path) : s.active })
  else void patchSettings({ tabs, active: path, split: s.split === path ? undefined : s.split })
}
const closed: string[] = []
export const closeTab = (path: string) => {
  const s = get().settings, i = s.tabs.indexOf(path), tabs = s.tabs.filter((t) => t !== path)
  closed.push(path)
  void patchSettings({ tabs, active: s.active === path ? tabs[Math.min(i, tabs.length - 1)] : s.active, split: s.split === path ? undefined : s.split })
}
export const reopen = () => { const all = new Set(flat(get().tree).map((e) => e.path)); let p; while ((p = closed.pop())) if (all.has(p) || isPage(p)) return openTab(p); toast('Kapanan sekme yok') }

/** Dosyayı kullanıcının son gördüğü yerde gösterir: açık tuvalde varsa orada, yoksa kendi sekmesinde. */
export const reveal = (path: string) => {
  if (small) return path === get().helper ? undefined : hand({ is: 'goster', path })
  const a = get().settings.active
  for (const c of [a, ...get().settings.tabs]) if (c?.endsWith('.canvas')) { const n = get().canv[c]?.doc.nodes.find((x) => x.file === path); if (n) { openTab(c); set({ sel: [n.id], goto: { path, n: Date.now() } }); return } }
  openTab(path)
}
export const removeMany = (l: string[]) => sure(`${l.length} öğe çöpe taşınsın mı?`, 'Çöpe taşı', () => void (async () => { for (const p of l) if (!l.some((x) => p.startsWith(x + '/'))) await removeFile(p); set({ rows: [] }) })(), 'Çöpten geri getirebilirsin.')
export const removeFile = async (path: string) => {
  await flushAll()
  const tid = await attempt(api.vault.remove(path)); if (!tid) return
  const gone = (p?: string) => p === path || !!p?.startsWith(path + '/')
  const took: [string, CanvasDoc][] = []
  for (const [c, v] of Object.entries(get().canv)) if (!gone(c) && v.doc.nodes.some((n) => gone(n.file))) edit(c, (d) => { const lost = d.nodes.filter((n) => gone(n.file)), ids = new Set(lost.map((n) => n.id)); took.push([c, { nodes: lost, edges: d.edges.filter((e) => ids.has(e.fromNode) || ids.has(e.toNode)) }]); const dead = new Set(d.nodes.filter((n) => gone(n.file)).map((n) => n.id)); return { ...d, nodes: d.nodes.filter((n) => !dead.has(n.id)), edges: d.edges.filter((e) => !dead.has(e.fromNode) && !dead.has(e.toNode)) } })
  set((s) => ({ chats: Object.fromEntries(Object.entries(s.chats).filter(([p]) => !gone(p))), canv: Object.fromEntries(Object.entries(s.canv).filter(([p]) => !gone(p))) }))
  const s = get().settings, tabs = s.tabs.filter((t) => !gone(t))
  await patchSettings({ tabs, active: gone(s.active) ? tabs.at(-1) : s.active, split: gone(s.split) ? undefined : s.split })
  void refresh()
  toast(`${baseOf(path)} çöpe taşındı`, { label: 'Geri al', run: () => void attempt(api.vault.restore(tid)).then((p) => { if (!p) return; void refresh(); const at = (f?: string) => (f === path ? p : f?.startsWith(path + '/') ? p + f.slice(path.length) : f)
    for (const [c, o] of took) if (get().canv[c]) edit(c, (d) => { const have = new Set(d.nodes.map((n) => n.id)), nodes = [...d.nodes, ...o.nodes.filter((n) => !have.has(n.id)).map((n) => ({ ...n, file: at(n.file) }))], ids = new Set(nodes.map((n) => n.id)), es = new Set(d.edges.map((e) => e.id)); return { ...d, nodes, edges: [...d.edges, ...o.edges.filter((e) => !es.has(e.id) && ids.has(e.fromNode) && ids.has(e.toNode))] } })
    toast(`${baseOf(p)} geri geldi`) }) })
}
export const renameFile = (path: string) => prompt('Yeniden adlandır', path.endsWith('/') ? path : extOf(path) && path.includes('.') ? baseOf(path) : path.split('/').pop()!, 'Kaydet', (v) => void flushAll().then(() => attempt(api.vault.rename(path, v))))
export const picturesIn = async (dir: string, files: File[]) => {
  const out: string[] = []
  for (const f of files) if (isPicture(f.name) || f.type.startsWith('image/')) { const p = await attempt(api.vault.savePicture(dir, /\.\w+$/.test(f.name) && f.name !== 'image.png' ? f.name : `resim-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.png`, await f.arrayBuffer())); if (p) out.push(p) }
  if (out.length) void refresh(); return out
}

addEventListener('beforeunload', () => { keepDrafts(); void flushAll() })
let rt: ReturnType<typeof setTimeout>, au: AudioContext | undefined
const ring = (st: string) => { const s = get().settings; if (alone || !['done', 'needs', 'error'].includes(st) || s.events?.[st as 'done'] === false) return; beep(s.sound ?? 'off', st) }
export const beep = (kind: string, st = 'done') => {
  if (kind === 'off') return
  au ??= new AudioContext(); const t = au.currentTime, notes = st === 'needs' ? [660, 880] : st === 'error' ? [330, 262] : [523, 784]
  notes.forEach((f, i) => { const o = au!.createOscillator(), g = au!.createGain(); o.type = kind === 'bell' ? 'triangle' : kind === 'tick' ? 'square' : 'sine'; o.frequency.value = kind === 'low' ? f / 2 : kind === 'tick' ? f * 1.5 : f; g.gain.setValueAtTime(0, t + i * 0.13); g.gain.linearRampToValueAtTime(kind === 'bell' ? 0.16 : kind === 'low' ? 0.14 : kind === 'tick' ? 0.025 : 0.07, t + i * 0.13 + 0.015); g.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.13 + 0.42); o.connect(g).connect(au!.destination); o.start(t + i * 0.13); o.stop(t + i * 0.13 + 0.45) })
}
export const boot = async () => {
  const [settings, tree] = await Promise.all([api.settings.get(), api.vault.tree()])
  set({ settings, tree, paths: new Set(flat(tree).map((e) => e.path)) })
  // Liste ve programlar pencereyi bekletmez, hazır olunca gelir.
  void recents().catch(() => {}); void api.agents.providers().then((providers) => set({ providers }), () => {})
  const all = flat(get().tree), have = new Set(all.map((e) => e.path)), ok = (t?: string) => !!t && (have.has(t) || isPage(t))
  const tabs = settings.tabs.filter(ok); if (!tabs.length) { const c = all.find((e) => e.path.endsWith('.canvas')); if (c) tabs.push(c.path) }
  if (alone) set((s) => ({ side: false, settings: { ...s.settings, ...(looking !== undefined ? { wallpaper: '', calm: true } : {}), tabs: [alone], active: alone, split: undefined } }))
  else await patchSettings({ tabs, active: ok(settings.active) ? settings.active : tabs[0], split: ok(settings.split) ? settings.split : undefined })
  api.on((e) => {
    if (e.type === 'chat') {
      const p = e.patch
      set((s) => {
        const st = p.meta?.status, stat = st && s.stat[p.path] !== st ? { ...s.stat, [p.path]: st } : s.stat, c = s.chats[p.path]; if (!c) return stat === s.stat ? s : { stat }
        const messages = p.messages || p.part ? [...c.doc.messages] : c.doc.messages
        for (const m of p.messages ?? []) { const i = messages.findLastIndex((x) => x.id === m.id); if (i >= 0) messages[i] = m; else if (!messages.length || m.ts >= messages[0].ts) messages.push(m) }
        if (p.part) { const i = messages.findLastIndex((x) => x.id === p.part!.id); if (i < 0) return s; const parts = [...messages[i].parts]; for (const [k, v] of p.part.list) parts[k] = v; messages[i] = { ...messages[i], parts } }
        return { stat, chats: { ...s.chats, [p.path]: { ...c, ...p.meta, doc: { ...c.doc, ...p.doc, messages } } } }
      })
      if (p.meta?.status) { ring(p.meta.status); clearTimeout(rt); rt = setTimeout(() => void recents(), 250) }
    } else if (e.type === 'vault') void refresh()
    else if (e.type === 'file') { set((s) => ({ edited: { ...s.edited, [e.path]: Date.now() } })); if (e.path.endsWith('.canvas') && get().canv[e.path]) void loadCanvas(e.path, true).catch(() => {}); if (e.path.endsWith('.focus')) { const was = JSON.stringify(get().focus[e.path]); void loadFocus(e.path).then(() => { if (JSON.stringify(get().focus[e.path]) !== was) steps.delete(e.path) }, () => {}) } }
    else if (e.type === 'say') toast(e.text)
    else if (e.type === 'moved') {
      set((s) => { const f = (x: string) => (x === e.from ? e.to : x.startsWith(e.from + '/') ? e.to + x.slice(e.from.length) : x); return { webs: s.webs.map(f), webOf: f(s.webOf) } })
      hueMoved(e.from, e.to)
      const fix = (p: string) => (p === e.from ? e.to : p.startsWith(e.from + '/') ? e.to + p.slice(e.from.length) : p)
      for (const [k, v] of [...drafts]) if (fix(k) !== k) { drafts.delete(k); changed.add(k); draft(fix(k), v) }
      steps.clear();
      for (const f of movers) f(fix)
      const late = [...timers.keys()].filter((k) => fix(k) !== k); for (const k of late) { clearTimeout(timers.get(k)); timers.delete(k) }
      const keys = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [fix(k), v]))
      // Hepsi tek adımda değişir: sohbetin ekranı arada eski yolla kalıp yeniden kurulmaz.
      const s = get().settings, next = { tabs: s.tabs.map(fix), active: s.active && fix(s.active), split: s.split && fix(s.split), views: keys(s.views), ...(s.order ? { order: Object.fromEntries(Object.entries(s.order).map(([d, l]) => [fix(d), d === dirOf(e.from) && d === dirOf(e.to) ? l.map((x) => (x === e.from.split('/').pop() ? e.to.split('/').pop()! : x)) : l])) } : {}) }
      for (const k of Object.keys(get().chats)) if (fix(k) !== k) { keyOfPath.set(fix(k), sameKey(k)); keyOfPath.set(k, `${k}#${++keyN}`) }
      const canv = Object.fromEntries(Object.entries(keys(get().canv)).map(([k, c]) => [k, c.doc.nodes.some((n) => (n.file && fix(n.file) !== n.file) || (n.atolye?.folder && fix(n.atolye.folder) !== n.atolye.folder) || n.atolye?.seen?.some((x) => fix(x) !== x)) ? { ...c, doc: { ...c.doc, nodes: c.doc.nodes.map((n) => ({ ...n, ...(n.file ? { file: fix(n.file) } : {}), ...(n.atolye?.folder || n.atolye?.seen ? { atolye: { ...n.atolye, ...(n.atolye.folder ? { folder: fix(n.atolye.folder) } : {}), ...(n.atolye.seen ? { seen: n.atolye.seen.map(fix) } : {}) } } : {}) })) } } : c]))
      set((s) => ({ settings: { ...s.settings, ...next }, chats: Object.fromEntries(Object.entries(s.chats).map(([k, v]) => [fix(k), { ...v, path: fix(k) }])), canv, helper: fix(s.helper), focus: keys(s.focus), stat: keys(s.stat), paths: new Set([...s.paths].map(fix)) })); for (const [k, v] of [...held]) if (fix(k) !== k) { held.delete(k); held.set(fix(k), v) }
      for (const k of late) void persist(fix(k))
      void patchSettings(next)
    } else if (e.type === 'flow') set((s) => ({ flows: { ...s.flows, [e.state.key]: e.state } }))
    else if (e.type === 'ekran') { if (!alone) void refresh().then(() => onScreen(e.is, e.path, e.what)) }
    else if (e.type === 'is') { if (!alone) void refresh().catch(() => {}).then(() => onJob(e.job)) }
    else if (e.type === 'goto' && e.near) { if (!alone) set({ goto: { path: e.path, near: e.near, n: Date.now() } }) }
    else if (e.type === 'goto') { if (!alone) void refresh().then(() => (e.focus ? openTab(e.path) : reveal(e.path))) }
    else if (e.type === 'web') {
      if (alone) return
      if (!e.open) return void (get().dock && get().dockKind === 'web' && get().webOf === e.of && get().stat[e.of] === 'working' ? 0 : set((s) => ({ webs: s.webs.filter((x) => x !== e.of), webOf: s.webOf === e.of ? '' : s.webOf })))
      // Bakılan sohbet sayfa açınca yan panelde görünür; başka sohbetinki sessizce arkada açılır.
      const near = here() === e.of; set((s) => ({ webs: [...s.webs.filter((x) => x !== e.of), e.of], ...(near ? { webOf: e.of, ...(s.dock ? {} : { dock: true, dockKind: 'web' as const }) } : {}) }))
    }
    else if (e.type === 'settings') set((s) => ({ settings: { ...s.settings, ...mine(e.settings) } }))
  })
}
export const dirOfActive = () => { const a = get().settings.active; return a && !isPage(a) ? dirOf(a) : '' }
