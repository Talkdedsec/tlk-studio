import { expect, test } from 'vitest'
import { isBack, route, starts, verdict } from '../src/shared/flow'
import type { CanvasDoc, CanvasEdge, CanvasNode } from '../src/shared/types'
const n = (id: string, x: number, y = 100): CanvasNode => ({ id, type: 'file', file: id + '.chat', x, y, width: 100, height: 100 })
const e = (a: string, b: string, when?: string): CanvasEdge => ({ id: a + b, fromNode: a, toNode: b, ...(when ? { atolye: { when } } : {}) })
const g: CanvasNode = { id: 'g', type: 'group', x: 0, y: 0, width: 1000, height: 500 }

test('karar yalnız son satırdan okunur', () => {
  const w = ['PASS', 'FAIL']
  expect(verdict('PASS\nFAIL', w)).toBe('FAIL')
  expect(verdict('bitti\n**Pass**', w)).toBe('PASS')
  expect(verdict('Verdict: FAIL.', w)).toBe('FAIL')
  expect(verdict('Fail', w)).toBe('FAIL')
  expect(verdict('PASS (3 hata)', w)).toBeUndefined()
  expect(verdict('PASS\nbaşka söz', w)).toBeUndefined()
})
test('koşullu yol: tutan ve koşulsuz oklar gider, tutmazsa takılır', () => {
  const es = [e('a', 'b', 'PASS'), e('a', 'c', 'FAIL'), e('a', 'd')]
  expect(route(es, 'FAIL').go.map((x) => x.toNode)).toEqual(['c', 'd'])
  expect(route(es, 'bilmem').stuck).toBe(true)
  expect(route([e('a', 'd')], 'bilmem').stuck).toBe(false)
})
test('geri dönen ok başlangıcı bozmaz', () => {
  const es = [e('yaz', 'bak'), e('bak', 'yaz', 'FAIL')], doc: CanvasDoc = { nodes: [g, n('yaz', 50), n('bak', 300), n('disarda', 2000)], edges: es }
  expect(isBack(es, es[1])).toBe(true)
  expect(starts(doc, g).map((x) => x.id)).toEqual(['yaz'])
})
test('her döngüde sınırlanan bir ok vardır', () => {
  const kosulsuz = [e('a', 'b'), e('b', 'a')], karisik = [e('a', 'b'), e('b', 'c', 'FAIL'), e('c', 'a')]
  expect(kosulsuz.every((x) => isBack(kosulsuz, x))).toBe(true)
  expect(karisik.map((x) => isBack(karisik, x))).toEqual([false, true, false])
  expect(starts({ nodes: [g, n('b', 400), n('a', 50)], edges: kosulsuz }, g).map((x) => x.id)).toEqual(['a'])
})
test('hata oku: olağan cevap oradan gitmez, akış onunla başlamaz, döngüsü sınırlanır', () => {
  const h = (a: string, b: string): CanvasEdge => ({ id: a + '!' + b, fromNode: a, toNode: b, atolye: { fail: true } }), es = [e('yaz', 'bak'), h('yaz', 'onar'), e('onar', 'yaz')]
  expect(route(es.slice(0, 2), 'her şey').go.map((x) => x.toNode)).toEqual(['bak']); expect(route([es[1]], 'x')).toMatchObject({ go: [], stuck: false })
  expect(starts({ nodes: [g, n('yaz', 10), n('onar', 200), n('bak', 500)], edges: es }, g).map((x) => x.id)).toEqual(['yaz']); expect(isBack(es, es[1])).toBe(true); expect(isBack(es, es[0])).toBe(false)
  const don = [e('a', 'b', 'PASS'), h('b', 'a')], uzun = [e('a', 'b'), e('b', 'c'), h('c', 'a')], yer = [g, n('a', 10), n('b', 200), n('c', 400)]
  expect(starts({ nodes: yer.slice(0, 3), edges: don }, g).map((x) => x.id)).toEqual(['a']); expect(starts({ nodes: yer, edges: uzun }, g).map((x) => x.id)).toEqual(['a'])
  const son = [h('a', 'b'), e('b', 'c')]; expect(starts({ nodes: [g, n('a', 10), n('b', 200), n('c', 400)], edges: son }, g).map((x) => x.id)).toEqual(['a'])
})
