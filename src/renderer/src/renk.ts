/** Küçük kod renklendirici: açıklama, metin, sayı ve anahtar kelimeyi ayırır; paket gerektirmez. */
const WORDS = new Set('abstract and as async await bool boolean break case catch char class const continue crate def default del delete do double elif else enum except export extends false final finally float fn for foreach from func function go if impl implements import in include instanceof int interface is lambda let long match mod module mut namespace new nil none not null of or package pass private protected pub public raise readonly return select self static string struct super switch this throw throws trait true try type typeof undefined union unless until use using var void when where while with yield begin end then echo fi done local insert into values update set create table join on group order by limit'.split(' '))
const HASH = /^(py|python|sh|bash|zsh|shell|rb|ruby|yaml|yml|toml|ini|conf|r|perl|pl|dockerfile|make|makefile|ps1|powershell|elixir|ex)$/i, DASH = /^(sql|lua|haskell|hs|elm)$/i, MARK = /^(html|xml|svg|vue)$/i
export interface Tok { c?: 'com' | 'str' | 'num' | 'key' | 'fun' | 'tag'; t: string }
export const tokens = (code: string, lang = ''): Tok[] => {
  if (/^(diff|patch)$/i.test(lang)) return code.split(/(?<=\n)/).map((t) => ({ t, c: t[0] === '+' ? 'str' : t[0] === '-' ? 'key' : t[0] === '@' ? 'num' : undefined }))
  if (code.length > 60000 || /^(text|txt|plain|)$/i.test(lang)) return [{ t: code }]
  const com = MARK.test(lang) ? '<!--[\\s\\S]*?(?:-->|$)' : `${HASH.test(lang) ? '#[^\\n]*' : DASH.test(lang) ? '--[^\\n]*' : '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?(?:\\*\\/|$)'}`
  const re = new RegExp(`(${com})|("""[\\s\\S]*?(?:"""|$)|"(?:\\\\.|[^"\\\\\\n])*"?|'(?:\\\\.|[^'\\\\\\n])*'?|\`(?:\\\\.|[^\`\\\\])*\`?)|(\\b\\d[\\w.]*\\b)|(<\\/?[A-Za-z][\\w-]*)|([\\p{L}_$][\\p{L}\\p{N}_$]*)`, 'gu'), out: Tok[] = []
  let at = 0; const put = (t: string, c?: Tok['c']) => { const l = out.at(-1); if (l && l.c === c) l.t += t; else if (t) out.push({ t, c }) }
  for (const m of code.matchAll(re)) {
    put(code.slice(at, m.index)); at = m.index + m[0].length
    put(m[0], m[1] ? 'com' : m[2] ? 'str' : m[3] ? 'num' : m[4] ? (MARK.test(lang) ? 'tag' : undefined) : WORDS.has(/^sql$/i.test(lang) ? m[0].toLowerCase() : m[0]) ? 'key' : code[at] === '(' ? 'fun' : undefined)
  }
  put(code.slice(at)); return out
}
/** ==metin== biçimini vurgu yapar. */
export const remarkMark = () => (tree: any) => { const walk = (n: any) => { if (!n.children) return; n.children = n.children.flatMap((c: any) => { if (c.type !== 'text' || !c.value.includes('==')) { walk(c); return [c] } const p = c.value.split(/==(?=\S)([^=\n]+?)(?<=\S)==/); return p.map((v: string, i: number) => (i % 2 ? { type: 'emphasis', data: { hName: 'mark' }, children: [{ type: 'text', value: v }] } : { type: 'text', value: v })).filter((x: any) => x.children || x.value) }) }; walk(tree) }
