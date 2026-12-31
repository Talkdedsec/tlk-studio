import { expect, test } from 'vitest'
import { plain } from '../src/shared/canvas'
test('özet satırında ham bağlantı, yol ve işaret kalmaz', () => {
  expect(plain('Ekranda [Tam deneme.canvas](file:///C:/Users/biri/Kasa/Tam deneme.canvas) var.')).toBe('Ekranda Tam deneme.canvas var.')
  expect(plain('Bak: [Plan](file:///C:/Users/biri/Ka')).toBe('Bak: Plan')
  expect(plain('Yazdım: `C:\\Users\\biri\\proje\\lib\\esitle.ts`')).toBe('Yazdım: esitle.ts')
  expect(plain('**Tamam** _bitti_ dosya_adi 3-4 gün')).toBe('Tamam bitti dosya_adi 3-4 gün')
  expect(plain('| a | b |\n|---|---|\n| 1 | 2 |')).toBe('a b 1 2')
  expect(plain(undefined)).toBeUndefined()
})
