import { ctl } from './os'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { HLJSApi } from 'highlight.js'
import { ExternalLink, FileText, Pencil, RotateCw, X } from './icons'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { remarkMark } from './highlight'
import type { FileRow } from '@shared/types'
import { plainUrl } from '@shared/canvas'
import { api, attempt, pickCwd, why, fillChat, flat, get, loadChat, openTab, prompt, sure, reveal, toast, movers, useS } from './store'
import { DISK, Dir, canPlace, fileMenu, menuAt, moveInto, placeDisk, refOf, rowKeys, stir, toRows, useMarks, useTurn, vaultMenu } from './Disk'
const GONE = 'Çalışma klasörü bulunamadı. Silinmiş ya da taşınmış olabilir.'

/** Cevapta ya da terminalde yazan dosyayı açar: önce kasada, sonra bağlı klasörde arar. */
export const openPath = async (of: string, raw: string) => {
  const p = raw.trim().replace(/^["'`]|["'`]$/g, '').replace(/\\/g, '/'), root = get().settings.vault.replace(/\\/g, '/') + '/', v = p.startsWith(root) ? p.slice(root.length) : p
  if (flat(get().tree).some((e) => e.path === v)) return reveal(v)
  const f = await attempt(api.files.find(of, p)); if (!f) return toast('Bu dosya çalışma klasöründe bulunamadı')
  useS.setState({ dock: true, dockKind: 'files', file: { of, path: f.path, line: f.line } })
}
/** Yazıda geçen dosya adına sağ tık: dosya bulunursa bütün işlemleri sunar. */
export const pathMenu = (e: React.MouseEvent, of: string, raw: string) => menuAt(e, (async () => {
  const p = raw.trim().replace(/^["'`]|["'`]$/g, '').replace(/\\/g, '/'), root = get().settings.vault.replace(/\\/g, '/') + '/', v = p.startsWith(root) ? p.slice(root.length) : p, copyIt = { label: 'Yazıyı kopyala', run: () => void api.copy(raw).then(() => toast('Kopyalandı')) }
  if (flat(get().tree).some((x) => x.path === v)) return [{ label: 'Aç', run: () => reveal(v) }, ...vaultMenu(v), { sep: true, label: '' }, copyIt]
  const f = await api.files.find(of, p); return f ? [{ label: 'Aç', run: () => void openPath(of, raw) }, ...(await fileMenu({ of, path: f.path }, { by: of })), { sep: true, label: '' }, copyIt] : [copyIt, { label: 'Dosya bulunamadı', off: true }]
})())
export const looksPath = (s: string) => s.length < 220 && !/^\w+:\/\//.test(s) && /^(?:[A-Za-z]:)?[^\s<>|*?"'`:]*[^\s<>|*?"'`:.\\/]\.[A-Za-z]\w{0,7}(?::\d+(?::\d+)?|\(\d+(?:,\d+)?\))?$/.test(s) && (/[\\/]/.test(s) || /\.(md|html|canvas|chat|focus|ts|tsx|js|jsx|mjs|cjs|json|css|scss|py|rs|go|java|kt|cs|cpp|c|h|php|rb|sh|ps1|sql|yml|yaml|toml|txt|xml|vue|svelte)\b/i.test(s))

const STATE: Record<string, string> = { M: 'değişti', '??': 'yeni', A: 'yeni', D: 'silindi' }
let hl: HLJSApi | undefined
type FileRef = NonNullable<ReturnType<typeof get>['file']>
type Content = { text?: string; image?: string; mtime: number; big?: boolean; old?: boolean }
type Draft = { text: string; base: Content }
/** Kaydedilmemiş dosya taslakları program kapanınca da saklanır. */
const drafts = new Map<string, Draft>((() => { try { return JSON.parse(localStorage.getItem('dosya-taslak') ?? '[]') } catch { return [] } })()), id = ({ of, path }: FileRef) => JSON.stringify([of, path])
/** Bu pencerede değişen taslaklar; öteki pencerenin yazdıkları ezilmez. */
const touched = new Set<string>()
let kt: ReturnType<typeof setTimeout>
/** Yazarken de saklanır; ekran çökerse en çok son saniye gider. */
const soon = () => { clearTimeout(kt); kt = setTimeout(keepFiles, 1000) }
const keepFiles = () => {
  if (!touched.size) return
  try {
    const all = new Map<string, Draft>(JSON.parse(localStorage.getItem('dosya-taslak') ?? '[]')); for (const k of touched) { const d = drafts.get(k); if (d) all.set(k, { text: d.text, base: { mtime: d.base.mtime } }); else all.delete(k) }
    // Yer yetmezse en büyükler dışarıda kalır, ötekiler saklanır.
    let left = 4.6e6; localStorage.setItem('dosya-taslak', JSON.stringify([...all].sort((a, b) => a[1].text.length - b[1].text.length).filter(([, d]) => (left -= JSON.stringify(d.text).length + 300) > 0)))
  } catch { /* yer yoksa saklanamaz */ }
}
addEventListener('beforeunload', keepFiles)
movers.add((fix) => { for (const [k, v] of [...drafts]) { const [of, path] = JSON.parse(k), n = JSON.stringify([fix(of), path]); if (n !== k) { drafts.delete(k); drafts.set(n, v); touched.add(k); touched.add(n); soon() } } tabs = tabs.map((t) => ({ ...t, of: fix(t.of) })); const f = get().file; if (f && fix(f.of) !== f.of) useS.setState({ file: { ...f, of: fix(f.of) } }) })
let tabs: FileRef[] = []
const dot = (of: string, path: string) => drafts.has(id({ of, path })) ? '● ' : ''
export const dirty = (of: string, path: string) => drafts.has(id({ of, path }))
/** Aynı dosya hem kartta hem yan panelde açık olabilir; biri değişince hepsi yenilenir. */
const views = new Set<() => void>(), update = () => views.forEach((f) => f())
export const useDrafts = () => { const [, bump] = useState(0); useEffect(() => { const f = () => bump((n) => n + 1); views.add(f); return () => { views.delete(f) } }, []) }
/** Dosyanın adı değişti: açık sekme ve taslak onunla gider. */
export const fileMoved = (of: string, fix: (p: string) => string) => {
  for (const [k, v] of [...drafts]) { const [o, p] = JSON.parse(k); if (o === of && fix(p) !== p) { const n = JSON.stringify([o, fix(p)]); drafts.delete(k); drafts.set(n, v); touched.add(k); touched.add(n); soon() } }
  tabs = tabs.map((t) => (t.of === of ? { ...t, path: fix(t.path) } : t)); const f = get().file; if (f?.of === of && fix(f.path) !== f.path) useS.setState({ file: { ...f, path: fix(f.path) } }); update()
}
export const fileGone = (of: string, hit: (p: string) => boolean) => {
  for (const k of [...drafts.keys()]) { const [o, p] = JSON.parse(k); if (o === of && hit(p)) { drafts.delete(k); touched.add(k); soon() } }
  tabs = tabs.filter((t) => t.of !== of || !hit(t.path)); const f = get().file; if (f?.of === of && hit(f.path)) useS.setState({ file: tabs[0] ?? null }); update()
}
const saving = new Set<string>()
const H = 20
/** Son tıklama ya da odak dosya panelindeyse kısayollar panelindir. */
let last: Element | null = null
addEventListener('pointerdown', (e) => { last = e.target as Element }, true); addEventListener('focusin', (e) => { last = e.target as Element }, true)
/** card: tuvaldeki kart; adı ve kapatma düğmesi kartın kendi başlığında durur. */
export const View = ({ file, close, card, touched: wrote }: { file: FileRef; close: () => void; card?: boolean; touched?: () => void }) => {
  useDrafts(); const root = useRef<HTMLDivElement>(null), inPanel = () => !!last?.isConnected && (!!root.current?.contains(last) || (!card && !!last.closest('.filesdock')))
  const { of, path, line } = file, key = id(file), draft = drafts.get(key)
  const [f, setF] = useState<Content>(), [err, setErr] = useState(''), [d, setD] = useState<string | null>(null), [hljs, setHl] = useState(() => hl), web = /\.html?$/i.test(path), md = /\.(md|markdown)$/i.test(path), [shown, setShown] = useState(md && !line), auto = useS((s) => !!s.settings.autoSave), have = useRef<number>(undefined)
  const box = useRef<HTMLDivElement>(null), editor = useRef<HTMLTextAreaElement>(null), input = useRef<HTMLInputElement>(null), seq = useRef(0)
  const [top, setTop] = useState(0), [height, setHeight] = useState(0), [sel, setSel] = useState<number[]>([])
  const [q, setQ] = useState<string | null>(null), [pos, setPos] = useState(0)
  const text = draft?.text ?? f?.text, changed = draft && f && (draft.base.mtime !== f.mtime || (draft.base.text !== undefined && draft.base.text !== f.text))
  useEffect(() => { if (!hl) void import('highlight.js/lib/common').then((m) => { hl = m.default; setHl(() => hl) }) }, [])
  const read = async (silent = false, discard?: Draft) => {
    const n = ++seq.current
    try {
      const next = await api.files.read(of, path, silent ? have.current : undefined)
      if (n !== seq.current) return
      if (next.same) return setErr('')
      have.current = next.mtime
      setErr('')
      setF((old) => old?.mtime === next.mtime && old?.text === next.text && old?.image === next.image ? old : next)
      if (discard && drafts.get(key) === discard) edit()
    } catch (e) { if (!silent && n === seq.current) setErr(String((e as Error).message).replace(/^.*?Error: /, '')) }
  }
  useEffect(() => {
    let live = true, timer: number
    const poll = async (silent: boolean) => { await read(silent); if (live) timer = window.setTimeout(() => void poll(true), 2500) }
    void poll(false)
    return () => { live = false; ++seq.current; clearTimeout(timer) }
  }, [key])
  const edit = (value?: Draft) => {
    touched.add(key); soon()
    if (value) { drafts.set(key, value); wrote?.() } else drafts.delete(key)
    if (!draft || !value) { setD(null); setSel([]) }
    update()
  }
  const save = async () => {
    if (!draft || saving.has(key)) return
    saving.add(key); const m = await attempt(api.files.write(of, path, draft.text, draft.base.mtime)); saving.delete(key)
    if (!m) return
    const base = { text: draft.text, mtime: m }, current = drafts.get(key)
    ++seq.current; have.current = m; setF(base); setErr('')
    if (current?.base === draft.base) edit(current === draft ? undefined : { ...current, base })
    if (!auto) toast('Kaydedildi')
  }
  const late = useRef(save); late.current = save
  useEffect(() => { if (!auto || !draft || changed || draft.text === draft.base.text) return; const t = setTimeout(() => void late.current(), 1200); return () => clearTimeout(t) }, [auto, draft?.text, changed])
  const split = !draft || !!q, lines = useMemo(() => split ? text?.split('\n') ?? [] : [], [split, text])
  const rows = useMemo(() => {
    if (draft || !text || text.length >= 300e3) return null
    const x = path.split('.').pop()!
    if (!hljs?.getLanguage(x)) return null
    const open: string[] = []
    return hljs.highlight(text, { language: x }).value.split('\n').map((t) => {
      const s = open.join('') + t
      for (const m of t.matchAll(/<span[^>]*>|<\/span>/g)) if (m[0] === '</span>') open.pop(); else open.push(m[0])
      return s + '</span>'.repeat(open.length)
    })
  }, [text, path, hljs, draft])
  const hits = useMemo(() => {
    const a: { row: number; col: number; offset: number }[] = []
    if (!q) return a
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
    let offset = 0
    lines.forEach((l, row) => { for (const m of l.matchAll(re)) a.push({ row, col: m.index!, offset: offset + m.index! }); offset += l.length + 1 })
    return a
  }, [lines, q])
  const index = hits.length ? pos % hits.length : 0, hit = hits[index], step = (n: number) => setPos(hits.length ? (index + n + hits.length) % hits.length : 0)
  /** Arama kapanınca odak dosyada kalır; Ctrl+F yeniden çalışır. */
  const shutFind = () => { (editor.current ?? box.current)?.focus({ preventScroll: true }); setQ(null) }
  useEffect(() => {
    const find = (e: KeyboardEvent) => {
      if (ctl(e) && e.key.toLowerCase() === 'f' && text !== undefined && inPanel()) {
        e.preventDefault(); e.stopPropagation(); setD(null); setShown(false); setQ((v) => v ?? ''); input.current?.select()
      } else if (e.key === 'Escape' && q !== null && inPanel()) { e.stopPropagation(); shutFind() }
    }
    window.addEventListener('keydown', find, true)
    return () => window.removeEventListener('keydown', find, true)
  }, [text, q])
  const look = shown && !draft && d === null && text !== undefined && (web || md), viewing = !look && !draft && d === null && text !== undefined
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setHeight(el.clientHeight), observer = new ResizeObserver(measure)
    measure(); observer.observe(el)
    return () => observer.disconnect()
  }, [viewing])
  const previous = useRef<{ file: FileRef; viewing: boolean } | null>(null)
  useLayoutEffect(() => {
    const prev = previous.current
    previous.current = { file, viewing }
    if (!hit && prev?.file === file && prev.viewing === viewing) return
    const el = box.current, t = editor.current, row = hit?.row ?? (line ? line - 1 : 0)
    if (el) { el.scrollTop = Math.max(0, row * H - el.clientHeight / 2 + H); setTop(el.scrollTop) }
    if (t && (hit || line)) {
      if (hit && q) t.setSelectionRange(hit.offset, hit.offset + q.length)
      t.scrollTop = row * H - t.clientHeight / 2 + H
    }
  }, [file, viewing, hit?.row, hit?.col, q])
  useLayoutEffect(() => { box.current?.querySelector('mark')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [hit?.row, hit?.col, top])
  useEffect(() => {
    const pick = () => {
      const s = window.getSelection()
      if (!box.current || !s?.rangeCount || s.isCollapsed) return setSel([])
      const r = s.getRangeAt(0), row = (n: Node) => box.current?.contains(n) && (n instanceof Element ? n : n.parentElement)?.closest<HTMLElement>('[data-l]')?.dataset.l
      const a = Number(row(r.startContainer)), b = Number(row(r.endContainer))
      setSel(a && b ? [a, b] : [])
    }
    if (!viewing) return
    document.addEventListener('selectionchange', pick)
    return () => document.removeEventListener('selectionchange', pick)
  }, [viewing])
  const add = async () => {
    const [a, b] = sel, p = of.endsWith('.chat') ? of : await attempt(api.chat.assistant())
    if (!p) return
    const code = (draft ? draft.text.split('\n') : lines).slice(a - 1, b).join('\n'), fence = '`'.repeat((code.match(/`+/g) ?? []).reduce((n, m) => Math.max(n, m.length + 1), 3))
    loadChat(p); fillChat(p, path + ':' + a + (b > a ? '-' + b : '') + '\n' + fence + '\n' + code + '\n' + fence + '\n')
    if (p !== of) useS.setState({ dockKind: 'helper' })
    else if (get().settings.active !== p && !get().settings.active?.endsWith('.canvas')) openTab(p)
    toast('Sohbete eklendi')
  }
  const start = Math.max(0, Math.min(Math.floor(top / H), lines.length - Math.ceil(height / H)) - 4), end = Math.min(lines.length, start + Math.ceil(height / H) + 10)
  return <div className="fview" ref={root}><div className="fbar">{card ? <span className="grow" /> : <b className="grow cut" title={path} onContextMenu={(e) => menuAt(e, fileMenu({ of, path }))}>{dot(of, path)}{path.split('/').pop()}</b>}
    {!!sel.length && d === null && <button onMouseDown={(e) => e.preventDefault()} onClick={add}>Sohbete ekle</button>}
    {draft ? <><button onClick={() => (draft.text === draft.base.text ? edit() : sure('Yazdıkların silinsin mi?', 'Vazgeç', () => edit(), 'Dosya son kayıtlı hâline döner.'))}>Vazgeç</button><button className="pri" title="Kaydet (Ctrl+S)" onClick={save}>Kaydet</button></> : <>
      {(web || md) && <button className={look ? 'on' : ''} title={web ? 'Sayfayı burada göster; sayfa internete çıkmaz' : 'Biçimli göster'} onClick={() => { setD(null); setQ(null); setShown(!look) }}>{web ? 'Önizle' : 'Biçimli'}</button>}
      <button className={d !== null ? 'on' : ''} title="Son Git kaydından beri değişenler" onClick={() => { setQ(null); setSel([]); if (d !== null) setD(null); else void attempt(api.files.diff(of, path)).then((x) => { if (!drafts.has(key)) setD(x ?? '') }) }}>Fark</button>
      {f?.text !== undefined && !f.big && !f.old && <button title="Düzenle" onClick={() => edit({ text: f.text!, base: f })}><Pencil size={13} /></button>}
      <button title="Yenile" onClick={() => { setD(null); void read() }}><RotateCw size={13} /></button><button title="Düzenleyicide aç" onClick={() => void attempt(api.files.editor(of, path, line))}><ExternalLink size={13} /></button></>}
    {!card && <button title="Kapat" onClick={close}><X size={13} /></button>}</div>
    {changed && <div className="fbar">Dosya dışarıda değişti<button onClick={() => sure('Taslak silinip dosya yeniden okunsun mu?', 'Yenile', () => void read(false, draft))}>Yenile</button></div>}
    {q !== null && <div className="fbar"><input ref={input} autoFocus className="grow" style={{ minWidth: 0 }} placeholder="Dosyada ara" aria-label="Dosyada ara" value={q} onChange={(e) => { setQ(e.target.value); setPos(0) }} onKeyDown={(e) => { if (e.key === 'Enter') step(e.shiftKey ? -1 : 1) }} />
      {hit ? index + 1 : 0}/{hits.length}<button title="Önceki" onClick={() => step(-1)}>↑</button><button title="Sonraki" onClick={() => step(1)}>↓</button><button title="Aramayı kapat" onClick={shutFind}><X size={13} /></button></div>}
    {err && <div className="dim pad"><p>{err}</p>{!/artık yok|bulunamadı|ENOENT/.test(err) && <div className="row"><button className="solid" onClick={() => void attempt(api.files.launch(of, path))}>Varsayılan programla aç</button><button className="solid" onClick={() => void attempt(api.files.show(of, path))}>Dosya konumunu göster</button></div>}</div>}
    {!f && !err && !draft && d === null && <p className="dim pad">Açılıyor…</p>}
    {f?.big && <div className="dim pad">Dosya büyük olduğu için salt okunur açıldı.</div>}
    {f?.old && <div className="dim pad">Bu dosya UTF-8 değil. Harfleri bozulmasın diye yalnız okunur; düzenleyicinde açabilirsin.</div>}
    {look ? web ? <iframe key={f?.mtime} className="webview" title={path} sandbox="allow-scripts" src={`onizle://dosya/${[of, ...path.split('/')].map(encodeURIComponent).join('/')}`} /> : <div className="md read mdview"><Markdown remarkPlugins={[remarkGfm, remarkMark]} components={{ a: ({ href, children }) => <a href={href} onClick={(e) => { e.preventDefault(); if (href && /^(https?|mailto):/.test(href)) void api.openExternal(href); else if (href) void openPath(of, plainUrl(href)) }}>{children}</a>, img: ({ alt }) => <span className="dim">[{alt || 'resim'}]</span> }}>{text!}</Markdown></div> : draft ? <textarea ref={editor} className="codeedit" aria-label={path} style={{ lineHeight: H + 'px' }} autoFocus spellCheck={false} value={draft.text} onChange={(e) => edit({ ...draft, text: e.target.value })}
      onSelect={(e) => { const t = e.currentTarget, a = t.selectionStart, b = t.selectionEnd, n = (i: number) => t.value.slice(0, i).split('\n').length; setSel(a === b ? [] : [n(a), n(b - 1)]) }}
      onKeyDown={(e) => { if (ctl(e) && e.key === 's') { e.preventDefault(); void save() } if (e.key === 'Tab') { e.preventDefault(); const t = e.currentTarget; t.setRangeText('  ', t.selectionStart, t.selectionEnd, 'end'); edit({ ...draft, text: t.value }) } }} />
      : d !== null ? <DiffText t={d || 'Son Git kaydından beri değişiklik yok.'} /> : f?.image ? <img className="pic" src={f.image} alt={path} /> : viewing && <div className="codeview" ref={box} tabIndex={-1} style={{ overflowAnchor: 'none' }} onScroll={(e) => setTop(e.currentTarget.scrollTop)}>
        <div style={{ height: start * H }} />
        {lines.slice(start, end).map((l, j) => {
          const i = start + j
          return <div key={i} data-l={i + 1} style={{ height: H, lineHeight: H + 'px', width: 'max-content', minWidth: '100%' }} className={(hit ? hit.row === i : i + 1 === line) ? 'hit' : ''}><i>{i + 1}</i>
            {hit?.row === i && q ? <code>{l.slice(0, hit.col)}<mark>{l.slice(hit.col, hit.col + q.length)}</mark>{l.slice(hit.col + q.length)}</code> : rows ? <code dangerouslySetInnerHTML={{ __html: rows[i] || ' ' }} /> : <code>{l || ' '}</code>}</div>
        })}
        <div style={{ height: (lines.length - end) * H }} />
      </div>}
  </div>
}
export const DiffText = ({ t }: { t: string }) => <pre className="diff">{t.split('\n').filter((l) => !/^(diff|index|---|\+\+\+)/.test(l)).map((l, i) => <div key={i} className={l[0] === '+' ? 'add' : l[0] === '-' ? 'del' : l[0] === '@' ? 'at' : ''}>{l || ' '}</div>)}</pre>
/** Açık alt klasörler; yan panel kapanıp açılınca ağaç kaldığı gibi durur. */
const unfolded = new Map<string, string[]>()
/** Listenin kaydığı yer; sekme değişince ya da panel kapanınca program açık kaldıkça unutulmaz. */
const tops = new Map<string, number>()
movers.add((fix) => { const f = <T,>(m: Map<string, T>) => { for (const [k, v] of [...m]) if (fix(k) !== k) { m.delete(k); m.set(fix(k), v) } }; f(unfolded); f(tops) })
let kindWas: 'all' | 'new' = 'all'
export const Files = ({ of }: { of: string }) => {
  const file = useS((s) => s.file), [rows, setRows] = useState<FileRow[] | null>(null), [ch, setCh] = useState<{ path: string; state: string }[]>([]), [err, setErr] = useState(''), [kind, setK] = useState(kindWas), src = file?.of ?? of
  const turn = useTurn(), [opened, setOpened] = useState<string[]>(() => unfolded.get(src) ?? []), marks = useMarks(src, turn), active = file && id(file)
  useDrafts(); useEffect(() => setOpened(unfolded.get(src) ?? []), [src])
  const tree = { of: src, open: (r: FileRow) => open(r.path), pin: (r: FileRow) => { if (canPlace()) void placeDisk({ of: src, path: r.path }) }, on: file?.of === src ? file.path : undefined, opened, toggle: (p: string) => { const n = opened.includes(p) ? opened.filter((x) => x !== p) : [...opened, p]; unfolded.set(src, n); setOpened(n) }, turn, marks }
  const row = (path: string) => ({ draggable: true, onDragStart: (e: React.DragEvent) => { e.dataTransfer.setData(DISK, JSON.stringify({ of: src, path })) }, onContextMenu: (e: React.MouseEvent) => menuAt(e, fileMenu({ of: src, path }, { row: true })), 'data-file': path, onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => rowKeys(e, { of: src, path }) })
  /** Arama açıkken liste seçilince arama kapanır; yoksa seçim görünmezdi. */
  const setKind = (k: 'all' | 'new') => { kindWas = k; setK(k); setName('') }
  const current = useRef<HTMLButtonElement>(null), list = file && !tabs.some((t) => id(t) === active) ? [...tabs, file] : tabs
  useLayoutEffect(() => { current.current?.scrollIntoView({ inline: 'nearest', block: 'nearest' }) }, [active])
  useLayoutEffect(() => { tabs = list }, [list])
  const close = (t: FileRef) => {
    const i = tabs.findIndex((v) => id(v) === id(t))
    tabs = tabs.filter((v) => id(v) !== id(t))
    if (id(t) === active) useS.setState({ file: tabs[i] ?? tabs[i - 1] ?? null })
    update()
  }
  const no = useRef(0), load = () => { const k = ++no.current, ok = <T,>(f: (v: T) => void) => (v: T) => { if (k === no.current) f(v) }; void api.files.list(src, '').then(ok((x: FileRow[]) => { setErr(''); setRows(x) }), ok((e: Error) => { setRows([]); setErr(/ENOENT|bulunamadı|not found|couldn.t (be )?f/.test(e.message) ? GONE : why(e)) })); void api.files.changes(src).then(ok(setCh), ok(() => setCh([]))) }
  useEffect(load, [src, turn])
  const open = (path: string) => useS.setState({ file: { of: src, path } }), [name, setName] = useState(''), [near, setNear] = useState<FileRow[] | null>(null)
  useEffect(() => { const w = name.trim(); if (!w) return setNear(null); let on = true; const t = setTimeout(() => void api.files.match(src, w).then((l) => { if (on) setNear(l.filter((x) => !x.dir)) }, () => {}), 180); return () => { on = false; clearTimeout(t) } }, [name, src, turn])
  const box = useRef<HTMLDivElement>(null), spot = near || kind === 'new' ? '' : src
  // Alt klasörler sonradan dolduğu için kullanıcı listeye dokunana kadar yer korunur.
  useLayoutEffect(() => {
    const el = box.current!, want = tops.get(spot) ?? 0; el.scrollTop = want; if (!spot) return
    const put = () => { el.scrollTop = want }, seen = new MutationObserver(put), keep = () => { tops.set(spot, el.scrollTop) }, by = ['wheel', 'pointerdown', 'keydown', 'focusin', 'dragover']
    const off = () => { seen.disconnect(); for (const k of by) el.removeEventListener(k, free) }, free = () => { off(); el.addEventListener('scroll', keep, { passive: true }) }
    seen.observe(el, { childList: true, subtree: true }); for (const k of by) el.addEventListener(k, free, { passive: true })
    return () => { off(); el.removeEventListener('scroll', keep) }
  }, [spot, kind, !!near])
  return <div className="filesdock"><div className="flist"><div className="seg"><button className={kind === 'all' ? 'on' : ''} onClick={() => setKind('all')}>Hepsi</button><button className={kind === 'new' ? 'on' : ''} onClick={() => setKind('new')}>Değişen{ch.length ? ` ${ch.length}` : ''}</button></div><button title="Yolunu yazarak dosya aç" onClick={() => prompt('Dosya yolu (satır için :12)', '', 'Aç', (v) => void openPath(src, v))}>Dosyaya git…</button>{canPlace() && <button title="Bu klasörü tuvale kart olarak koy" onClick={() => void placeDisk({ of: src, path: '', dir: true })}>Tuvale koy</button>}<button title="Yenile" onClick={stir}><RotateCw size={12} /></button></div>
    <input className="fname" placeholder="Dosya adı ara" aria-label="Dosya adı ara" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { toRows(e); if (e.key === 'Enter' && near?.[0]) open(near[0].path); if (e.key === 'Escape' && name) { e.stopPropagation(); setName('') } }} />
    <div ref={box} className={`ftree ${file ? 'half' : ''}`} onDragOver={(e) => { if (e.dataTransfer.types.includes(DISK)) e.preventDefault() }} onDrop={(e) => { const r = refOf(e.dataTransfer); if (r?.of === src) { e.preventDefault(); e.stopPropagation(); moveInto(r, '') } }} onContextMenu={(e) => { if (!(e.target as HTMLElement).closest('button')) menuAt(e, fileMenu({ of: src, path: '', dir: true })) }}>{err ? <div className="dim pad"><p>{err}</p>{err === GONE && src.endsWith('.chat') && <button className="solid" onClick={() => void pickCwd(src).then((x) => { if (x) load() })}>Klasör seç…</button>}</div> : near ? near.length ? near.map((c) => <button key={c.path} className={`row-f ${file?.path === c.path ? 'on' : ''}`} {...row(c.path)} onClick={() => open(c.path)}><FileText size={13} /><span title={c.path}>{c.path}</span></button>) : <p className="dim pad">Bu adda dosya bulunamadı.</p> : kind === 'all' ? !rows ? <p className="dim pad">Açılıyor…</p> : rows.length ? rows.map((r) => <Dir key={src + r.path} t={tree} row={r} depth={0} />) : <div className="dim pad"><p>Bu klasör boş. Yapay zekâ dosya oluşturunca burada görünür.</p>{src.endsWith('.chat') && <button className="solid" onClick={() => void pickCwd(src).then((x) => { if (x) load() })}>Başka klasör seç…</button>}</div> : ch.length ? ch.map((c) => <button key={c.path} className={`row-f ${file?.path === c.path ? 'on' : ''}`} {...row(c.path)} onClick={() => open(c.path)}><FileText size={13} /><span title={c.path}>{dot(src, c.path)}{c.path}</span><small>{STATE[c.state] ?? c.state}</small></button>) : <p className="dim pad">Son Git kaydından beri değişen dosya yok.</p>}</div>
    {file && <><div className="fbar" style={{ overflowX: 'auto', flexShrink: 0, padding: 3 }}>{list.map((t) => <div key={id(t)} style={{ display: 'flex', flexShrink: 0, background: id(t) === active ? 'var(--up)' : undefined }}
      onMouseDown={(e) => { if (e.button === 1) e.preventDefault() }} onAuxClick={(e) => { if (e.button === 1) close(t) }} onContextMenu={(e) => menuAt(e, fileMenu(t).then((l) => [{ label: 'Kapat', run: () => close(t) }, { label: 'Diğerlerini kapat', off: list.length < 2, run: () => { tabs = [t]; useS.setState({ file: t }); update() } }, { sep: true, label: '' }, ...l]))}>
      <button className="cut" style={{ maxWidth: 160 }} title={t.path} ref={id(t) === active ? current : undefined} onClick={() => useS.setState({ file: t })}>{dot(t.of, t.path)}{t.path.split('/').pop()}</button>
      <button title="Sekmeyi kapat" onClick={() => close(t)}><X size={12} /></button></div>)}</div>
    <View key={active} file={file} close={() => close(file)} /></>}</div>
}
