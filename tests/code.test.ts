import { expect, test } from 'vitest'
import { remarkMark, tokens } from '../src/renderer/src/highlight'
const got = (s: string, l: string) => tokens(s, l).filter((x) => x.c).map((x) => `${x.c}:${x.t}`)
test('kod renkleri metni bozmaz', () => {
  expect(got('const a = "x" // not', 'ts')).toEqual(['key:const', 'str:"x"', 'com:// not']); expect(got('def f(): # x', 'py')).toEqual(['key:def', 'fun:f', 'com:# x'])
  for (const s of ['a `b\n${c}` /* açık', "it's «ı» 12", '<a href="x">\n<!-- y', '"""a\nb', '\\']) for (const l of ['ts', 'py', 'html', 'sql', 'diff', '']) expect(tokens(s, l).map((x) => x.t).join('')).toBe(s)
})
test('vurgu yalnız çift eşittir arasında', () => { const t = { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', value: 'a ==b c== d == e' }] }] }; remarkMark()(t); const p = t.children[0].children as any[]; expect(p.map((x) => x.type)).toEqual(['text', 'emphasis', 'text']); expect(p[1].children[0].value).toBe('b c'); expect(p[2].value).toBe(' d == e') })
