import { expect, test, vi } from 'vitest'
vi.mock('electron', () => ({ app: undefined }))
import { pack, unpack } from '../src/main/portable'
test.runIf(process.platform === 'win32')('taşınabilir: kasa yolu programın klasörüne göre saklanır', () => {
  const r = 'E:\\TLK Studio'
  expect(pack('E:\\TLK Studio\\Vault', r)).toBe('./Vault'); expect(unpack('./Vault', 'F:\\TLK Studio')).toBe('F:\\TLK Studio\\Vault')
  for (const p of ['E:\\Belgeler', 'C:\\x', 'E:\\TLK Studio', 'E:\\TLK Studio 2\\Vault']) expect(pack(p, r)).toBe(p)
  expect(unpack('./Vault', '')).toBe('./Vault'); expect(pack('E:\\a', '')).toBe('E:\\a')
})
