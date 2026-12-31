import { expect, test } from 'vitest'
import { strainOf } from '../src/main/usage'
import { vi } from 'vitest'
vi.mock('electron', () => ({ app: { getPath: () => '.', getAppMetrics: () => [] } }))
test('yük koruması kısa sıçramayı saymaz, süren yükün nedenini yazar', () => {
  const l = (n: number[]) => n.map((cpu) => ({ cpu, mem: 50 }))
  expect(strainOf(l([99, 99]), 92, 95)).toBe(''); expect(strainOf(l([99, 40, 99, 99]), 92, 95)).toBe(''); expect(strainOf(l([99, 97, 98, 99]), 92, 95)).toBe('işlemci %97')
  expect(strainOf([1, 2, 3, 4].map(() => ({ cpu: 99, mem: 95 })), 92, 95)).toBe('bellek %95'); expect(strainOf(l([99, 99, 99, 99]), 0, 0)).toBe('')
})
import { titleFor } from '../src/shared/canvas'
test('ilk istekten sohbet adı', () => {
  const t = (text: string) => titleFor([{ role: 'user', parts: [{ t: 'text', text }] }])
  expect(t('giriş sayfasını düzelt.')).toBe('Giriş sayfasını düzelt'); expect(t('"C:/a/b/rapor.pdf" dosyasını özetle')).toBe('Rapor.pdf dosyasını özetle'); expect(t('```\nkod\n```\n\nbunu açıkla')).toBe('Bunu açıkla'); expect(t('...')).toBe('')
  expect(t('bu çok uzun bir istek cümlesi olduğu için sözcük ortasından kesilmemeli').length).toBeLessThanOrEqual(42)
})
