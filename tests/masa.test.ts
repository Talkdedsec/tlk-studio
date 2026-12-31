import { expect, test } from 'vitest'
import { route } from '../src/shared/flow'
import type { CanvasEdge } from '../src/shared/types'
const e = (id: string, when: string) => ({ id, fromNode: 'b', toNode: id, atolye: { when } }) as CanvasEdge
test('hazır masadaki TAMAM ve DÜZELT kararları doğru oka gider', () => {
  const es = [e('geri', 'DÜZELT'), e('not', 'TAMAM')], to = (s: string) => route(es, s).go.map((x) => x.id)
  expect(to('Metin iyi.\nTAMAM')).toEqual(['not']); expect(to('İkinci cümle eksik.\n**Düzelt**')).toEqual(['geri']); expect(to('DÜZELT')).toEqual(['geri']); expect(route(es, 'Bilmiyorum').stuck).toBe(true)
})
