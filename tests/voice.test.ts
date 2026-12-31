import { expect, test, vi } from 'vitest'
import { mkdtempSync, readdirSync, existsSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
const base = mkdtempSync(join(tmpdir(), 'atolye-ses-'))
let body = Buffer.alloc(0)
vi.mock('electron', () => ({ app: { getPath: () => base }, BrowserWindow: { getAllWindows: () => [] }, net: { fetch: async () => new Response(new Uint8Array(body)) } }))
const v = await import('../src/main/voice')
test('uydurma çıktı yazılmaz, gerçek söz kalır', () => {
  for (const x of ['', ' .\n', ' TLK Studio, GitHub, commit, pull request,\n', 'Altyazı M.K.', '[Müzik]', '(gülüşmeler)']) expect(v.tidy(x)).toBe('')
  expect(v.tidy(' GitHub deposunu aç.\n Sonra bak. ')).toBe('GitHub deposunu aç. Sonra bak.'); expect(v.tidy('Docker')).toBe('Docker')
})
test.runIf(process.platform === 'win32')('sağlaması tutmayan indirme kurulmaz ve diskte kalmaz', async () => {
  body = Buffer.alloc(1000, 1); await expect(v.install()).rejects.toThrow('bozuk'); expect(existsSync(join(base, 'ses', 'model.bin'))).toBe(false); expect(readdirSync(join(base, 'ses'))).toEqual([]); expect(v.state()).toMatchObject({ ready: false, got: null })
})
test('kurulu değilken ve bozuk kayıtta iş başlamaz', async () => {
  await expect(v.warm()).rejects.toThrow('kurulu değil'); await expect(v.hear(new ArrayBuffer(10))).rejects.toThrow('okunamadı'); await expect(v.hear('x' as never)).rejects.toThrow('okunamadı')
})
