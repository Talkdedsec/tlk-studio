import { expect, test } from 'vitest'
import { readdirSync, readFileSync } from 'fs'
import { createRequire } from 'module'
import { basename, join } from 'path'
import en from '../src/shared/en.json'
import { inEnglish, say } from '../src/shared/dil'
import { swapAlways } from '../src/shared/enhtml'
const { scan, plugin, SKIP } = createRequire(import.meta.url)('../araclar/dil.cjs') as { SKIP: RegExp; scan: (c: string, f: (k: string, s: string, n: { loc: { start: { line: number } } }) => void) => void; plugin: (r: string) => { buildStart(): void; transform(c: string, id: string): { code: string } | undefined } }
const T = en as Record<string, string>, TR = /[ğüşıöçĞÜŞİÖÇ]/
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []))
/** Çevrilmesi gerekmeyenler: dosya adları, arama kuralları. */
const KEEP = new Set(['Türkçe', '’', 'Ana tuval.canvas', 'Ana tuval'])
test('ekrana çıkan her Türkçe yazının İngilizcesi var', () => {
  const miss: string[] = []
  for (const f of walk('src')) if (!SKIP.test(f)) scan(readFileSync(f, 'utf8'), (_k, s, n) => { if (TR.test(s) && !(s in T) && !(`${basename(f)}|${s}` in T) && !KEEP.has(s) && !s.startsWith('<!doctype')) miss.push(`${f}:${n.loc.start.line} ${s.slice(0, 120)}`) })
  expect(miss).toEqual([])
})
test('çeviride değer yerleri kaybolmaz', () => {
  const slots = (s: string) => [...new Set([...s.matchAll(/\{(\d)[|}]/g)].map((m) => m[1]))].sort().join()
  expect(Object.entries(T).filter(([k, v]) => slots(k) !== slots(v) || !v.trim()).map(([k]) => k)).toEqual([])
  expect(say(T, '{0} kart', [1])).toBe('1 card'); expect(say(T, '{0} kart', [3])).toBe('3 cards'); expect(say({}, '{0} kart', [3])).toBe('3 kart')
})
test('derleme yazıları sözlüğe bağlar, kod ve anahtarlara dokunmaz', () => {
  const p = plugin(process.cwd()); p.buildStart()
  const out = p.transform("const a = { 'Kaydet': 1 }, b = `${x ? 'Kaydet' : ''} kart`, c = <b title=\"Kaydet\"> Kaydet </b>, d: 'Kaydet' = 'Kaydet'", '/x/src/a.tsx')!.code
  expect(out).toContain("{ 'Kaydet': 1 }"); expect(out).toContain('__L("{0} kart", (x ? __L("Kaydet") : \'\'))'); expect(out).toContain('title={__L("Kaydet")}'); expect(out).toContain("{' ' + __L(\"Kaydet\") + ' '}"); expect(out).toContain("d: 'Kaydet' = __L(\"Kaydet\")")
})
test('hazır sayfalarda Türkçe kalmaz', async () => {
  const { PHONE } = await import('../src/main/phone'), { CARDS } = await import('../src/shared/kit')
  const pages = [PHONE, ...CARDS.map((c) => c.name + c.html), ...['durum-panosu', 'odak-saati'].map((x) => readFileSync(`resources/eklentiler/${x}/index.html`, 'utf8')), ...readdirSync('resources/eklentiler').map((x) => { const m = JSON.parse(readFileSync(`resources/eklentiler/${x}/plugin.json`, 'utf8')); return m.name + m.description })]
  for (const c of CARDS) expect(T[c.name]).toBe(swapAlways(c.name))
  for (const x of pages) expect(swapAlways(x).replace(/\/\/ .*|<!--.*?-->/g, '').match(/.{0,30}[ğüşıöçĞÜŞİÖÇ].{0,30}/g)).toBeNull()
})
test('sayfaya gönderilen işlevler İngilizcede de geçerli kod kalır', async () => {
  const page = await import('../src/main/pagescript')
  for (const f of Object.values(page).filter((x) => typeof x === 'function')) { const s = inEnglish(f as Function, true); expect(() => new Function(`return (${s})`)).not.toThrow(); expect(s.match(/[ğüşıöçĞÜŞİÖÇ][^\n]{0,40}/g)).toBeNull() }
})
test('araçların zorunlu alan adları çevrilmez', async () => {
  const { scan } = require('../araclar/dil.cjs'), src = readFileSync('src/main/control.ts', 'utf8'), T = JSON.parse(readFileSync('src/shared/en.json', 'utf8')), bad: string[] = []
  const spans = [...src.matchAll(/need: \[[^\]]*\]/g)].map((m) => [m.index, m.index + m[0].length])
  expect(spans.length).toBeGreaterThan(20)
  scan(src, (_k: string, s: string, n: { start: number }) => { if ((s in T || `control.ts|${s}` in T) && spans.some(([a, b]) => n.start > a && n.start < b)) bad.push(s) })
  expect(bad).toEqual([])
})
