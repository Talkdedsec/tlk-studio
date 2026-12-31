/** Notu paragraflara ayırır. Parçalar ve aralarındaki boşluklar birleşince metin harfi harfine aynıdır. */
export interface Block { text: string; gap: string }
export const split = (t: string): Block[] => {
  const out: Block[] = [], lines = t.match(/[^\n]*\n|[^\n]+$/g) ?? []; let cur = '', fence = ''
  const end = () => { if (!cur) return; const m = /\n+$/.exec(cur)?.[0] ?? ''; out.push({ text: m ? cur.slice(0, -m.length) : cur, gap: m }); cur = '' }
  for (const l of lines) {
    const f = /^ {0,3}(`{3,}|~{3,})/.exec(l)?.[1]
    if (fence) { cur += l; if (f && f[0] === fence[0] && f.length >= fence.length && !l.trim().slice(f.length).trim()) fence = ''; continue }
    if (!l.trim()) { if (cur) { cur += l; if (/\S/.test(cur)) { const i = cur.search(/\s*$/); out.push({ text: cur.slice(0, i), gap: cur.slice(i) }); cur = '' } } else if (out.length) out.at(-1)!.gap += l; else out.push({ text: '', gap: l }); continue }
    if (f) { end(); fence = f }
    else if (/^#{1,6}\s/.test(l)) { end(); cur = l; end(); continue }
    cur += l
  }
  end(); return out
}
export const join = (b: Block[]) => b.map((x) => x.text + x.gap).join('')

/** Yazılan paragraf bir bütün olarak tutulur; öncesi ve sonrası olduğu gibi kalır. Yazarken hiçbir harf ya da boşluk değişmez. */
export interface Edit { pre: string; text: string; post: string }
export const whole = (e: Edit) => e.pre + e.text + e.post
export const openAt = (t: string, i: number): Edit => {
  const l = split(t), b = l[i]; if (b) return { pre: join(l.slice(0, i)), text: b.text, post: b.gap + join(l.slice(i + 1)) }
  return { pre: t && !/\n\s*\n$/.test(t) ? t.replace(/\n*$/, '\n\n') : t, text: '', post: '' }
}
/** Yazma bitince: boş bırakılan paragrafın yeri kapanır. */
export const seal = (e: Edit) => (e.text.trim() ? whole(e) : e.post.trim() ? e.pre + e.post.replace(/^\s*\n/, '') : e.pre.trim() ? e.pre.replace(/\s+$/, '') + '\n' : '')
/** Not başka yerde değişince açık paragraf aynen duruyorsa açık kalır. */
export const stay = (e: Edit, t: string): Edit | null => {
  const a = e.pre + e.text, b = e.text + e.post
  return t.startsWith(a) && (t.length === a.length || t[a.length] === '\n') ? { ...e, post: t.slice(a.length) } : t.endsWith(b) && (t.length === b.length || t[t.length - b.length - 1] === '\n') ? { ...e, pre: t.slice(0, t.length - b.length) } : null
}
