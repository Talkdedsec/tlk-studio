import { expect, test, vi } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
const base = mkdtempSync(join(tmpdir(), 'atolye-ek-')), dir = join(base, 'kasa'); mkdirSync(join(dir, '.atolye', 'trash'), { recursive: true })
process.env.ATOLYE_VAULT = dir
vi.mock('electron', () => ({ shell: { trashItem: async () => {} }, dialog: {}, nativeTheme: {}, net: {}, safeStorage: { isEncryptionAvailable: () => false }, app: { getPath: () => base, getAppPath: () => process.cwd(), getVersion: () => '0', getAppMetrics: () => [] }, BrowserWindow: { getAllWindows: () => [] } }))
const vault = await import('../src/main/vault'), files = await import('../src/main/files'), usage = await import('../src/main/usage'), plugins = await import('../src/main/plugins'), steps = await import('../src/main/steps')
test('arama bulunan iletinin kimliğini verir, yalnız sohbetlerde de arar', async () => {
  writeFileSync(join(dir, 'A.chat'), JSON.stringify({ v: 1, provider: 'claude', sessions: {}, messages: [{ id: 'm1', role: 'user', ts: 1, parts: [{ t: 'text', text: 'elma ağacı' }] }, { id: 'm2', role: 'user', ts: 2, parts: [{ t: 'text', text: 'armut' }] }] })); writeFileSync(join(dir, 'N.md'), 'elma notu')
  expect((await vault.search('elma')).map((h) => [h.kind, h.msg])).toEqual(expect.arrayContaining([['chat', 'm1'], ['note', undefined]]))
  expect((await vault.search('elma', true)).every((h) => h.kind === 'chat')).toBe(true)
})
test('telefondan gelen dosya kasanın gizli klasöründe kalır', async () => {
  const f = await vault.receive('..\\..\\kötü?.txt', Buffer.from('x')); expect(f.startsWith(join(dir, '.atolye', 'gelen'))).toBe(true); expect(readFileSync(f, 'utf8')).toBe('x')
})
test('önizleme klasör dışına, gizli dosyaya ve programa açılmaz; değişmeyen dosya yeniden okunmaz', async () => {
  writeFileSync(join(dir, 'x.html'), '<p>a'); writeFileSync(join(dir, '.env'), 'A=1'); writeFileSync(join(base, 'dis.html'), 'x'); writeFileSync(join(dir, 'a.exe'), 'x')
  expect(await files.real('A.chat', 'x.html')).toContain('x.html')
  for (const p of ['.env', '../dis.html', 'a.exe']) await expect(files.real('A.chat', p)).rejects.toThrow()
  const a = await files.read('A.chat', 'x.html'); expect((await files.read('A.chat', 'x.html', a.mtime)).same).toBe(true)
})
test('ajan belleği alt süreçlerle toplanır', () => {
  expect(usage.sumOf('10 1 100\r\n11 10 50\r\n12 11 5\r\n20 1 7\r\n', new Map([[10, 'A.chat'], [99, 'yok']]))).toEqual([{ path: 'A.chat', bytes: 155 }])
})
test('hazır eklentiler okunur', () => { expect(plugins.ready().map((p) => p.id).sort()).toEqual(['derin-mavi', 'durum-panosu', 'hizli-not', 'kum', 'odak-saati', 'retro-ekran']) })
test('açılış komutu onaysız sayılmaz', () => { expect(steps.trusted(dir, 'npm run dev')).toBe(false); steps.trust(dir, 'npm run dev'); expect(steps.trusted(dir, 'npm run dev')).toBe(true); expect(steps.trusted(dir, 'npm run kotu')).toBe(false) })
