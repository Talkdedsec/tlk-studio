import { expect, test } from 'vitest'
import { join, openAt, seal, split, stay, whole } from '../src/shared/blocks'
import { bars, beside, leaves, panes, ratio, settle, without, type Cut } from '../src/shared/cut'
test('not parçalanıp birleşince harfi harfine aynı kalır', () => {
  for (const t of ['', '\n\n', 'a', 'a\n', '# B\nmetin\nsürer\n\n\n- [ ] iş\n- [x] öbür\n\n```js\na\n\nb\n```\nson', '~~~\nkapanmayan\n\nblok', 'a  \n  \n b\n', '\n\nbaş', '---\nx: 1\n---\n\nmetin\r\n\r\nson']) expect(join(split(t))).toBe(t)
  expect(split('# B\nmetin\n\n```\na\n\nb\n```\nson').map((b) => b.text)).toEqual(['# B', 'metin', '```\na\n\nb\n```\nson'])
})
test('serbest düzen kart ekler, çıkarır, alanı boşluksuz doldurur', () => {
  let c = settle(undefined, ['a', 'b', 'c', 'd']); expect(leaves(c).toSorted()).toEqual(['a', 'b', 'c', 'd'])
  const area = (x?: Cut) => panes(x).reduce((s, p) => s + p.w * p.h, 0); expect(area(c)).toBeCloseTo(1)
  c = beside(without(c, 'a')!, 'd', 'a', 'top'); expect(leaves(c)).toHaveLength(4); const p = Object.fromEntries(panes(c).map((x) => [x.item, x])); expect(p.a.y).toBeLessThan(p.d.y); expect(p.a.x).toBe(p.d.x)
  c = ratio(c, bars(c)[0].at, 0.99); expect(bars(c)[0].r).toBe(0.85); expect(area(c)).toBeCloseTo(1)
  expect(leaves(settle(c, ['b', 'yeni'])).toSorted()).toEqual(['b', 'yeni']); expect(settle(c, [])).toBeUndefined()
})
test('yazılan paragraf harfi harfine kalır, boş bırakılan iz bırakmaz', () => {
  const t = 'A\n\nB\n\nC\n'; for (const i of [0, 1, 2]) expect(whole(openAt(t, i))).toBe(t)
  expect(whole({ ...openAt(t, 0), text: 'A iki kelime ' })).toBe('A iki kelime \n\nB\n\nC\n'); expect(whole({ ...openAt(t, 1), text: '- ' })).toBe('A\n\n- \n\nC\n')
  expect(seal({ ...openAt(t, 1), text: '' })).toBe('A\n\nC\n'); expect(seal(openAt(t, 9))).toBe(t); expect(seal({ pre: 'A\n\n', text: '', post: '\n\nC' })).toBe('A\n\nC')
})
test('not başka yerde değişince açık paragraf yerinde kalır', () => {
  const e = openAt('A\n\nB\n\nC\n', 1); expect(stay(e, 'A\n\nB\n\nC!\n')?.post).toBe('\n\nC!\n'); expect(stay(e, 'A!\n\nB\n\nC\n')?.pre).toBe('A!\n\n'); expect(stay(e, 'A\n\nBb\n\nC\n')).toBeNull(); expect(stay(e, 'X')).toBeNull()
})
