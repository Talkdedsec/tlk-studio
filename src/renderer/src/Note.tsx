import { ctl } from './os'
import { Body } from './Cards'
import { Code } from './Code'
import { remarkMark } from './highlight'
import { createContext, memo, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { baseOf, dirOf, extOf, isPicture, plainUrl } from '@shared/canvas'
import { join, openAt, seal, split, stay, whole, type Edit } from '@shared/blocks'
import { Broken } from './Guard'
import { api, flat, menu, openTab, toast, useS, why } from './store'
import { openPath } from './Files'

const pic = (p: string) => `atolye://kasa/${p.split('/').map(encodeURIComponent).join('/')}`
const Deep = createContext(false)
/** ![[dosya]] satırı: sohbet, kart, çizim ya da başka not yerinde görünür. Gömülü notun içindekiler yalnız bağlantı olur. */
const Embed = ({ name, from }: { name: string; from: string }) => {
  const deep = useContext(Deep), tree = useS((s) => s.tree), l = useMemo(() => flat(tree).filter((e) => !e.dir), [tree]), d = dirOf(from), q = name.split('|')[0].trim()
  const hit = l.find((e) => e.path === (d ? d + '/' : '') + q) ?? l.find((e) => e.path === q) ?? l.find((e) => e.name === q || baseOf(e.path) === q)
  if (!hit) return <p className="dim">“{q}” bulunamadı</p>
  const go = <button className="ehead" onClick={(e) => { e.stopPropagation(); openTab(hit.path) }}>{baseOf(hit.path)}</button>
  return deep || hit.path === from || /\.(canvas|focus)$/.test(hit.path) ? go : <div className={`embed e-${extOf(hit.path)}`} onClick={(e) => e.stopPropagation()}>{go}<div className="ebody"><Deep.Provider value><Body path={hit.path} /></Deep.Provider></div></div>
}
interface Act { open(i: number): void; tick(i: number, n: number): void }
const One = memo(({ text, path, i, act, from = 0 }: { text: string; path: string; i: number; act: React.RefObject<Act>; from?: number }) => {
  // Parçalar sabit kalmalı: her çizimde yenilenirse işaretlenen kutu odağını kaybeder.
  const parts = useMemo<Components>(() => ({
    code: ({ className, children }) => { const lang = /language-([\w+#-]+)/.exec(className ?? '')?.[1]; return lang ? <Code text={String(children)} lang={lang} /> : <code>{children}</code> },
    a: ({ href, children }) => <a href={href} onClick={(e) => { e.preventDefault(); if (href && /^(https?|mailto):/.test(href)) void api.openExternal(href); else if (href) void openPath(path, plainUrl(href)) }}>{children}</a>,
    img: ({ alt, src }) => { const s = String(src ?? ''), d = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : ''; return isPicture(s) && !/^\w+:/.test(s) ? <img alt={alt} src={pic(d + plainUrl(s))} /> : <span className="dim">[{alt || 'resim'}]</span> },
    input: ({ checked }) => <input type="checkbox" ref={(e) => { e?.setAttribute('aria-label', e.closest('li')?.textContent?.trim().split('\n')[0] || 'Yapılacak') }} checked={!!checked} onChange={(e) => act.current.tick(i, from + [...e.currentTarget.closest('.piece')!.querySelectorAll('input')].indexOf(e.currentTarget))} />
  }), [path, i, from, act])
  const em = /^\s*!\[\[([^\]\n]+)\]\]\s*$/.exec(text); if (em) return <div className="piece"><Embed name={em[1]} from={path} /><button className="epen" title="Bu satırı düzenle" onClick={() => act.current.open(i)}>Düzenle</button></div>
  return <div className="piece" onClick={(e) => { if (!(e.target as HTMLElement).closest('a,input') && !getSelection()?.toString()) act.current.open(i) }}><Markdown remarkPlugins={[remarkGfm, remarkMark]} components={parts}>{text}</Markdown></div>
}, (a, b) => a.text === b.text && a.path === b.path && a.i === b.i && a.from === b.from)
/** Tek parça halindeki çok uzun yazı satır sınırından bölünüp geldikçe kurulur; dosyadaki yazı değişmez. */
const Long = (p: { text: string; path: string; i: number; act: React.RefObject<Act> }) => {
  const [n, setN] = useState(1), l = useMemo(() => { const code = /^ {0,3}(`{3,}|~{3,})/.test(p.text), out: { text: string; from: number }[] = []; let s = '', from = 0; const end = () => { if (!s) return; out.push({ text: s, from }); from += code ? 0 : s.match(/^\s*(?:[-*+]|\d+\.)\s+\[[ xX]\]/gm)?.length ?? 0; s = '' }; for (const x of p.text.match(/[^\n]*\n|[^\n]+$/g) ?? []) { s += x; if (s.length > 6000) end() } end(); return { code, out } }, [p.text])
  return <>{l.out.slice(0, n).map((x, k) => (l.code ? <div key={k} className="piece" onClick={() => { if (!getSelection()?.toString()) p.act.current.open(p.i) }}><pre><code>{x.text}</code></pre></div> : <One key={k} {...p} {...x} />))}{n < l.out.length && <More on={() => setN((v) => v + 3)} />}</>
}
const Piece = (p: { text: string; path: string; i: number; act: React.RefObject<Act> }) => (p.text.length > 12000 && !/^\s*\|?\s*:?-+:?\s*\|/m.test(p.text) ? <Long {...p} /> : <One {...p} />)
const TOOLS: [string, string, string][] = [['B', 'Kalın (Ctrl+B)', '**'], ['I', 'Eğik (Ctrl+I)', '*'], ['S', 'Üstü çizili', '~~'], ['<>', 'Kod', '`'], ['▮', 'Vurgula', '==']]
const LINES: [string, string, string][] = [['H1', 'Büyük başlık', '# '], ['H2', 'Başlık', '## '], ['•', 'Liste', '- '], ['1.', 'Sıralı liste', '1. '], ['☐', 'Yapılacak', '- [ ] '], ['❝', 'Alıntı', '> ']]

/** Uzun not parça parça kurulur; sona yaklaşınca devamı gelir. */
const More = ({ on }: { on: () => void }) => { const ref = useRef<HTMLDivElement>(null), f = useRef(on); f.current = on; useEffect(() => { const o = new IntersectionObserver((l) => { if (l.some((x) => x.isIntersecting)) { o.unobserve(ref.current!); f.current(); requestAnimationFrame(() => { if (ref.current) o.observe(ref.current) }) } }, { rootMargin: '1200px' }); o.observe(ref.current!); return () => o.disconnect() }, []); return <div ref={ref} className="dim">Devamı geliyor…</div> }
/** Aynı not iki yerde açıksa kaydedilen yazı ötekine de gider. */
const twins = new EventTarget()
/** Sekme değişip geri gelince not kaldığı yerden açılır. */
const kept = new Map<string, { i: number; off: number; many: number }>()

/** Not: her paragraf biçimli görünür, tıklanan paragraf yerinde yazılır. */
export const Note = ({ path, page }: { path: string; page?: boolean }) => {
  const [t, setT] = useState<string | null>(null), [cur, setCur] = useState<Edit | null>(null), [raw, setRaw] = useState(false), at = useS((s) => s.edited[path]), ref = useRef<HTMLTextAreaElement>(null), caret = useRef<number | null>(null), act = useRef<Act>({ open() {}, tick() {} })
  const st = useRef({ dirty: false, win: false, text: '', base: '', timer: 0 as unknown as ReturnType<typeof setTimeout>, path, cur: null as Edit | null, tries: 0, gone: false })
  st.current.path = path
  const edit = (e: Edit | null) => { st.current.cur = e; setCur(e) }
  /** Windows satır sonları yazarken sadeleşir, kaydederken geri gelir. */
  const show = (x: string) => { st.current.win = x.includes('\r\n'); st.current.base = x; const n = x.replace(/\r\n/g, '\n'); edit(st.current.cur && stay(st.current.cur, n)); setT(n) }
  const save = () => {
    const s = st.current; clearTimeout(s.timer); if (!s.dirty) return
    const mine = s.win ? s.text.replace(/\n/g, '\r\n') : s.text, base = s.base; s.dirty = false; s.base = mine
    void api.vault.write(s.path, mine, base).then((x) => {
      s.tries = 0; if (x !== mine) { s.base = x; if (!s.dirty) show(x); else if (x.startsWith(mine)) { const more = x.slice(mine.length).replace(/\r\n/g, '\n'); s.text += more; if (s.cur) edit({ ...s.cur, post: s.cur.post + more }); setT(s.text) } }
      twins.dispatchEvent(new CustomEvent(s.path, { detail: { by: st, text: x } }))
    }, (e) => {
      // Kaydedilemeyen yazı kaybolmaz: ekranda kalır, yeniden denenir.
      if (!s.dirty) { s.dirty = true; s.base = base }
      if (!s.tries++) toast(`Not kaydedilemedi, yeniden deneniyor: ${(e as Error).message.replace(/^.*Error: /, '')}`)
      clearTimeout(s.timer); if (!s.gone || s.tries < 12) s.timer = setTimeout(save, 5000)
    })
  }
  const [bad, setBad] = useState(''), [many, setMany] = useState(() => (page && kept.get(path)?.many) || 60), read = useRef<HTMLDivElement>(null), back = useRef(0), ready = t !== null
  const load = () => void api.vault.read(path).then((x) => { setBad(''); if (!st.current.dirty && x !== st.current.base) show(x); else if (x === '') setT((o) => o ?? '') }, (e) => setBad(why(e)))
  useEffect(() => { if (!st.current.dirty) load() }, [path, at])
  useEffect(() => { const on = (e: Event) => { const d = (e as CustomEvent).detail; if (d.by !== st && !st.current.dirty && d.text !== st.current.base) show(d.text) }; twins.addEventListener(path, on); return () => twins.removeEventListener(path, on) }, [path])
  useEffect(() => { st.current.gone = false; addEventListener('beforeunload', save); return () => { removeEventListener('beforeunload', save); st.current.gone = true; save() } }, [])
  const put = (v: string) => { setT(v); const s = st.current; s.text = v; s.dirty = true; clearTimeout(s.timer); s.timer = setTimeout(save, 500) }
  // Yazı alanı içeriği kadar uzar; imleç istenen yere konur.
  useLayoutEffect(() => { const e = ref.current; if (!e) return; if (!raw) { e.style.height = '0'; e.style.height = `${e.scrollHeight}px` } if (caret.current !== null) { e.focus(); e.setSelectionRange(caret.current, caret.current); caret.current = null } })
  // Çizilmemiş paragrafların boyu tahminidir: üstteki paragraf tutulur, yerleşene dek düzeltilir.
  const settling = useRef(false)
  useLayoutEffect(() => {
    const b = read.current, at = kept.get(path); if (!page || !ready || raw || !b) return; if (!at) { b.scrollTop = 0; return }
    let n = 0, f = 0; settling.current = true
    const stop = () => { settling.current = false; cancelAnimationFrame(f) }, fit = () => { const x = b.children[at.i]; if (x) b.scrollTop += x.getBoundingClientRect().top - b.getBoundingClientRect().top - at.off; if (n++ < 10) f = requestAnimationFrame(fit); else stop() }
    const how = ['wheel', 'pointerdown', 'keydown']; fit(); for (const k of how) b.addEventListener(k, stop, { passive: true })
    return () => { stop(); for (const k of how) b.removeEventListener(k, stop) }
  }, [ready, raw])
  // Başka paragrafa basılınca yazılan, tıklama bitene kadar kapanmaz; yoksa sayfa kayar ve tıklama boşa düşer.
  const held = useRef(false), late = useRef(() => {})
  const press = (e: React.MouseEvent) => { if (!st.current.cur || e.target === ref.current) return; held.current = true; addEventListener('mouseup', () => setTimeout(() => { held.current = false; if (document.activeElement !== ref.current && !getSelection()?.toString()) late.current() }), { once: true }) }
  if (t === null) return bad ? <Broken path={path} why={bad} retry={load} /> : <div className="empty">Açılıyor…</div>
  const change = (e: Edit) => { edit(e); put(whole(e)) }, set = (v: string) => (raw ? put(v) : change({ ...st.current.cur!, text: v }))
  /** Yazılan paragrafı kapatır; notun son halini verir. */
  const shut = () => { const c = st.current.cur; if (!c) return st.current.dirty ? st.current.text : t; const now = whole(c) === t || st.current.dirty ? (c.text.trim() ? whole(c) : seal(c)) : t; edit(null); if (now !== t) put(now); return now }
  late.current = () => { if (st.current.cur) { shut(); save() } }
  const go = (all: string, i: number, end = false) => { const e = openAt(all, i); caret.current = end ? e.text.length : 0; setMany((n) => Math.max(n, i + 40)); edit(e) }
  const wrap = (m: string) => { const e = ref.current!, a = e.selectionStart, b = e.selectionEnd; caret.current = b + m.length; set(e.value.slice(0, a) + m + e.value.slice(a, b) + m + e.value.slice(b)) }
  const head = (m: string) => { const e = ref.current!, a = e.value.lastIndexOf('\n', e.selectionStart - 1) + 1, rest = e.value.slice(a), old = /^(#{1,6} |[-*+] \[[ xX]\] |[-*+] |\d+\. |> )/.exec(rest)?.[0] ?? '', add = old === m ? '' : m; caret.current = Math.max(a, e.selectionStart + add.length - old.length); set(e.value.slice(0, a) + add + rest.slice(old.length)) }
  const keys = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const x = e.currentTarget, a = x.selectionStart, one = a === x.selectionEnd, c = st.current.cur
    if (e.key === 'Escape') { e.stopPropagation(); back.current = c ? split(c.pre).length : 0; x.blur(); if (page && !raw) read.current?.focus({ preventScroll: true }); return }
    // Listede Tab satırı üsttekinin altına alır, Shift+Tab geri çıkarır; başka yerde Tab her zamanki gibi gezer.
    if (e.key === 'Tab' && one && !ctl(e) && !e.altKey) {
      const v = x.value, from = v.lastIndexOf('\n', a - 1) + 1, li = /^([ \t]*)(?:[-*+]|\d+\.) /, rows = v.slice(0, from).split('\n').slice(0, -1).map((r) => li.exec(r)), up = rows.at(-1), n = li.exec(v.slice(from))?.[1].length ?? -1
      const to = n < 0 ? n : e.shiftKey ? rows.findLast((r) => r && r[1].length < n)?.[1].length ?? 0 : !up || n > up[1].length ? n : n === up[1].length ? up[0].length : up[1].length
      if (to !== n) { e.preventDefault(); caret.current = Math.max(from, a + to - n); return set(v.slice(0, from) + ' '.repeat(to) + v.slice(from + n)) }
    }
    if (ctl(e) && (e.key === 'b' || e.key === 'i')) { e.preventDefault(); e.stopPropagation(); return wrap(e.key === 'b' ? '**' : '*') }
    if (raw || !c || !one || e.nativeEvent.isComposing) return
    if (e.key === 'ArrowUp' && c.pre.trim() && !c.text.slice(0, a).includes('\n')) { e.preventDefault(); const i = split(c.pre).length - 1; return go(shut(), i, true) }
    if (e.key === 'ArrowDown' && c.post.trim() && !c.text.slice(a).includes('\n')) { e.preventDefault(); const i = split(c.pre).length + split(c.text).length; return go(shut(), i) }
    if (e.key === 'Enter' && !e.shiftKey && !/^\s*(`{3}|~{3})/.test(c.text)) {
      e.preventDefault()
      const from = c.text.lastIndexOf('\n', a - 1) + 1, row = c.text.slice(from, a), m = /^(\s*)([-*+] \[[ xX]\] |[-*+] |(\d+)\. |> )/.exec(row)
      if (m && row !== m[0]) { const next = `\n${m[1]}${m[3] ? `${+m[3] + 1}. ` : m[2].replace(/\[[xX]\]/, '[ ]')}`; caret.current = a + next.length; return set(c.text.slice(0, a) + next + c.text.slice(a)) }
      // Boş liste satırında Enter listeyi bitirir; diğer yerlerde paragrafı imleçten ikiye ayırır. Shift+Enter aynı paragrafta satır atlar.
      const before = c.text.slice(0, m ? from : a).replace(/\s+$/, ''), after = c.text.slice(a); if (!before && !after.trim()) return m ? set(after) : undefined
      caret.current = 0; return change({ pre: before ? `${c.pre}${before}\n\n` : c.pre, text: after, post: c.post })
    }
    if (e.key === 'Backspace' && a === 0 && c.pre.trim()) { e.preventDefault(); const l = split(c.pre), p = l.pop()!; caret.current = p.text.length; change({ pre: join(l), text: p.text + c.text, post: c.post }) }
  }
  const words = t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length, list = split(cur ? cur.pre : t), rest = cur ? split(cur.post) : []
  /** Yazılanın altındaki paragraflar sondan sayılır (eksi numara); üstte paragraf eklenip silinse de yeri kaymaz. */
  const spot = (all: string, i: number) => (i < 0 ? Math.max(0, split(all).length + i) : i)
  act.current = { open: (i) => { const all = shut(); go(all, spot(all, i), true) }, tick: (i0, n) => { const all = shut(), l = split(all), i = spot(all, i0); if (!l[i]) return; let k = -1; l[i] = { ...l[i], text: l[i].text.replace(/^(\s*(?:[-*+]|\d+\.)\s+\[)([ xX])(\])/gm, (m, a, x, c) => (++k === n ? a + (x === ' ' ? 'x' : ' ') + c : m)) }; put(join(l)); save() } }
  /** Yazılan paragrafın altına, yazılmıyorsa notun sonuna eklenir. */
  const embed = (p: string) => {
    const c = raw ? null : st.current.cur, all = c ? c.pre + c.text : shut(), post = c ? c.post.replace(/^\s*\n/, '') : ''; edit(null); put(`${all.trim() ? all.trimEnd() + '\n\n' : ''}![[${p}]]\n${post.trim() ? '\n' + post : ''}`); save()
    if (!c) { setMany((n) => Math.max(n, split(all).length + 20)); requestAnimationFrame(() => { const e = raw ? ref.current : read.current; if (e) e.scrollTop = e.scrollHeight }) }
  }
  const pickEmbed = (e: React.MouseEvent) => {
    const d = dirOf(path), l = flat(useS.getState().tree).filter((x) => !x.dir && x.path !== path && !/\.(canvas|focus|term)$/.test(x.path)).toSorted((a, b) => +(dirOf(b.path) === d) - +(dirOf(a.path) === d))
    menu(e, l.length ? [...l.slice(0, 60).map((x) => ({ label: x.path, run: () => embed(x.path) })), ...(l.length > 60 ? [{ label: 'Diğerleri için ![[dosya adı]] yaz', off: true }] : [])] : [{ label: 'Gömülecek dosya yok', off: true }])
  }
  const field = (value: string) => <textarea ref={ref} className={raw ? 'raw' : `edit ${/^(#{1,6}) /.exec(value)?.[1].length === 1 ? 'h1' : /^#{2,6} /.test(value) ? 'h2' : ''}`} autoFocus value={value} onChange={(e) => set(e.target.value)} onKeyDown={keys} onBlur={(e) => { if ((e.relatedTarget as HTMLElement | null)?.closest('.ntools')) return; if (!raw && !held.current) shut(); save() }} />
  const piece = (b: { text: string }, i: number) => (b.text ? <Piece key={i} text={b.text} path={path} i={i} act={act} /> : null)
  return <div className={`note ${page ? 'page' : ''}`}>
    {page && <div className="ntools" onMouseDown={(e) => e.preventDefault()}>{TOOLS.map(([l, h, m]) => <button key={l} title={h} disabled={!cur && !raw} className={`t-${l}`} onClick={() => wrap(m)}>{l}</button>)}{LINES.map(([l, h, m]) => <button key={l} title={h} disabled={!cur && !raw} onClick={() => head(m)}>{l}</button>)}<button title="Sohbet, kart, çizim ya da not göm" aria-haspopup="menu" onClick={pickEmbed}>Göm</button><span className="grow" /><button className={raw ? 'on' : ''} aria-pressed={raw} title="İşaretleriyle düz metin olarak göster" onClick={() => { shut(); save(); setRaw(!raw) }}>Düz metin</button></div>}
    {raw ? field(t) : <div className="md read blocks" ref={read} tabIndex={page ? -1 : undefined} onScroll={(e) => { const b = e.currentTarget; if (!page || e.target !== b || settling.current) return; const t = b.getBoundingClientRect().top, i = [...b.children].findIndex((x) => x.getBoundingClientRect().bottom > t); if (i >= 0) kept.set(path, { i, off: b.children[i].getBoundingClientRect().top - t, many }) }} onKeyDown={(e) => { if (page && e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); go(t, Math.max(0, Math.min(back.current, list.length - 1)), true) } }} onMouseDown={press} onClick={(e) => { if (e.target === e.currentTarget && !cur) go(t, list.length) }}>
      {list.slice(0, many).map(piece)}{cur && <div key="yaz" className="piece">{field(cur.text)}</div>}{rest.slice(0, Math.max(20, many - list.length)).map((b, i) => piece(b, i - rest.length))}{list.length + rest.length > many && <More on={() => setMany((n) => n + 80)} />}
      {!t.trim() && !cur && <span className="dim">Yazmak için tıkla</span>}</div>}
    {page && <div className="count">{words} kelime · {t.length} karakter</div>}
  </div>
}
