/** Codex ayar dosyasını okumaya yetecek kadar TOML: bölümler, yazı, sayı, liste ve tek satırlık tablolar. Anlamadığı satırı atlar. */
export const toml = (text: string): any => {
  const root: any = Object.create(null); let at = root, i = 0
  const step = (o: any, k: string) => { const n = (o[k] ??= Object.create(null)); return Array.isArray(n) ? n[n.length - 1] : typeof n === 'object' ? n : Object.create(null) }
  const gap = (nl: boolean) => { for (; i < text.length; i++) { if (text[i] === '#') while (i < text.length && text[i] !== '\n') i++; if (!(nl ? /\s/ : /[ \t\r]/).test(text[i] ?? 'x')) break } }
  const str = (): string => {
    const q = text[i]
    if (text.startsWith(q.repeat(3), i)) { const e = text.indexOf(q.repeat(3), i + 3); if (e < 0) throw 0; const s = text.slice(i + 3, e).replace(/^\r?\n/, ''); i = e + 3; return q === '"' ? esc(s) : s }
    let e = i + 1; while (e < text.length && text[e] !== q) { if (text[e] === '\n') throw 0; e += q === '"' && text[e] === '\\' ? 2 : 1 }
    const s = text.slice(i + 1, e); i = e + 1; return q === '"' ? esc(s) : s
  }
  const esc = (s: string) => s.replace(/\\(\r?\n\s*|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|.)/g, (_, c: string) => (/^\r?\n/.test(c) ? '' : c.length > 1 ? String.fromCodePoint(parseInt(c.slice(1), 16)) : ({ n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' } as Record<string, string>)[c] ?? c))
  const keys = (end: string) => { const l: string[] = []; for (;;) { gap(false); if (text[i] === '"' || text[i] === "'") l.push(str()); else { const m = /^[\w-]+/.exec(text.slice(i, i + 200)); if (!m) throw 0; l.push(m[0]); i += m[0].length } gap(false); if (text[i] === '.') { i++; continue } if (text[i] !== end) throw 0; i++; return l } }
  const val = (): any => {
    gap(false); const c = text[i]
    if (c === '"' || c === "'") return str()
    if (c === '[') { i++; const l: any[] = []; for (;;) { gap(true); if (text[i] === ']') { i++; return l } l.push(val()); gap(true); if (text[i] === ',') i++; else if (text[i] !== ']') throw 0 } }
    if (c === '{') { i++; const o: any = Object.create(null); for (;;) { gap(true); if (text[i] === '}') { i++; return o } put(o, keys('=')); gap(true); if (text[i] === ',') i++; else if (text[i] !== '}') throw 0 } }
    const m = /^[^\s,\]}#]+/.exec(text.slice(i, i + 200)); if (!m) throw 0; i += m[0].length
    return m[0] === 'true' ? true : m[0] === 'false' ? false : isNaN(+m[0].replace(/_/g, '')) ? m[0] : +m[0].replace(/_/g, '')
  }
  const put = (o: any, k: string[]) => { const last = k.pop()!; for (const x of k) o = step(o, x); o[last] = val() }
  while (gap(true), i < text.length) {
    try {
      if (text[i] === '[') { const many = text[i + 1] === '['; i += many ? 2 : 1; const k = keys(']'); if (many) { i++; const last = k.pop()!; let o = root; for (const x of k) o = step(o, x); (Array.isArray(o[last]) ? o[last] : (o[last] = [])).push((at = Object.create(null))) } else { at = root; for (const x of k) at = step(at, x) } }
      else put(at, keys('='))
    } catch { while (i < text.length && text[i] !== '\n') i++ }
  }
  return root
}
