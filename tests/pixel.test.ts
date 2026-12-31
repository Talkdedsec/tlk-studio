import { print } from '../src/shared/dots'
import { expect, test } from 'vitest'
import { GLYPHS } from '../src/shared/glyphs'
import { ICONS, finer, textGrid } from '../src/shared/pixel'
import { AUTO, NAMES, byHour, inkOf, sceneOf } from '../src/shared/wallnames'
import { existsSync } from 'fs'
test('simgeler 12×12 tanımlanır, 24×24 çizilir', () => { for (const [k, g] of Object.entries({ ...ICONS, ...GLYPHS })) { expect(g, k).toHaveLength(12); for (const r of g) expect(r, k).toMatch(/^[#o.]{12}$/); const f = finer(g); expect(f, k).toHaveLength(24); expect(f.every((r) => r.length === 24)).toBe(true) } expect(textGrid('ĞÜ 09', 2, true)).toHaveLength(40) })
test('nokta baskı: sıklık tonu izler, hareket küçük kalır', () => {
  const v = new Uint8Array(100 * 50).map((_, i) => ((i % 100) / 99) * 255), src = { w: 100, h: 50, v }, n = 160 * 80, run = (t = -1) => { const o = new Uint8Array(n); print(src, 160, 80, o, 0.5, t); return o }, part = (o: Uint8Array, a: number, b: number) => { let s = 0; for (let y = 0; y < 80; y++) for (let x = a; x < b; x++) s += o[y * 160 + x]; return s / (80 * (b - a)) }
  const l = run(); expect(part(l, 0, 16)).toBeGreaterThan(0.85); expect(part(l, 72, 88)).toBeCloseTo(0.5, 1); expect(part(l, 152, 160)).toBeLessThan(0.05); expect(run()).toEqual(l)
  const a = run(10), b = run(11), diff = a.reduce((s, x, i) => s + (x !== b[i] ? 1 : 0), 0) / n; expect(diff).toBeGreaterThan(0); expect(diff).toBeLessThan(0.08)
})
test('her baskının ton dosyası vardır, eski seçim boşa düşmez', () => { for (const k of Object.keys(NAMES)) expect(existsSync(`resources/duvar/hazir-${k}.webp`), k).toBe(true); expect(NAMES[sceneOf('piksel-uzay')!]).toBeTruthy(); for (let h = 0; h < 24; h++) expect(NAMES[byHour(h)]).toBeTruthy(); expect(NAMES[sceneOf(undefined)!] && NAMES[sceneOf(AUTO)!]).toBeTruthy(); expect(sceneOf('')).toBe(''); expect(inkOf('mavi', false)).toBe(0xffc8702c); expect(inkOf('yok', false, 0)).toBe(0xffffffff); expect(sceneOf('hazir-vadi.jpg')).toBe('hazir-vadi.jpg') })
