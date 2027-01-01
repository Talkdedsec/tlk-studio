import { expect, test, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
const base = mkdtempSync(join(tmpdir(), 'atolye-proje-')), dir = join(base, 'kasa'), did: string[] = []
mkdirSync(join(dir, '.atolye', 'trash'), { recursive: true }); mkdirSync(join(dir, 'src', 'alt'), { recursive: true }); mkdirSync(join(base, 'dis'))
process.env.ATOLYE_VAULT = dir; delete process.env.ATOLYE_GIZLI
vi.mock('electron', () => ({ shell: { trashItem: async (f: string) => void did.push('cop ' + f), openPath: async (f: string) => { did.push('ac ' + f); return '' }, showItemInFolder: (f: string) => void did.push('goster ' + f), openExternal: async () => {} }, dialog: {}, nativeTheme: {}, net: {}, safeStorage: { isEncryptionAvailable: () => false }, app: { getPath: () => base, getAppPath: () => process.cwd(), getVersion: () => '0', getAppMetrics: () => [] }, BrowserWindow: { getAllWindows: () => [] } }))
const f = await import('../src/main/files'), v = await import('../src/main/vault'), of = 'Masa.canvas'
writeFileSync(join(dir, 'a.txt'), 'bir'); writeFileSync(join(dir, 'b.bat'), 'x'); writeFileSync(join(base, 'dis', 'gelen.txt'), 'dış')

test('dosya oluşturma, adlandırma, taşıma ve çoğaltma var olanın üstüne yazmaz', async () => {
  expect(await f.make(of, 'src', 'yeni.ts')).toBe('src/yeni.ts'); await expect(f.make(of, 'src', 'yeni.ts')).rejects.toThrow('zaten var'); expect(await f.make(of, '', 'klasor', true)).toBe('klasor')
  expect(await f.twin(of, 'a.txt')).toBe('a 2.txt'); expect(readFileSync(join(dir, 'a 2.txt'), 'utf8')).toBe('bir')
  await expect(f.rename(of, 'a 2.txt', 'a.txt')).rejects.toThrow('zaten var'); expect(await f.rename(of, 'a 2.txt', 'c.txt')).toBe('c.txt'); expect(await f.rename(of, 'c.txt', 'C.txt')).toBe('C.txt')
  expect(await f.move(of, 'C.txt', 'src')).toBe('src/C.txt'); // Bağlı projede klasör taşınır; kasanın kendi sohbeti, notu ve klasörü buradan değişmez.
  const proje = join(base, 'proje'); mkdirSync(join(proje, 'x', 'y'), { recursive: true }); writeFileSync(join(proje, 'not.md'), '1'); await v.mkdir('', 'Bağlı'); v.setLink('Bağlı', proje); const on = 'Bağlı/Masa.canvas'
  await expect(f.move(on, 'x', 'x/y')).rejects.toThrow('kendi içine'); expect(await f.rename(on, 'x', 'z')).toBe('z'); expect(await f.rename(on, 'not.md', 'notlar.md')).toBe('notlar.md'); v.setLink('Bağlı', null)
  writeFileSync(join(dir, 'Sohbet.chat'), '{}'); for (const p of ['Sohbet.chat', 'Bağlı']) { await expect(f.rename(of, p, 'Yeni'), p).rejects.toThrow('sol menüden'); await expect(f.trash(of, p), p).rejects.toThrow('sol menüden'); await expect(f.move(of, p, 'src'), p).rejects.toThrow('sol menüden') } expect(existsSync(join(dir, 'Sohbet.chat'))).toBe(true)
})
test('klasör dışı, gizli dosya ve kötü adlar geri çevrilir', async () => {
  for (const n of ['../x', 'a/b', 'CON', 'nul.txt', 'a:b', '', '..', '.env', '.git']) await expect(f.make(of, '', n), n).rejects.toThrow()
  for (const p of ['../dis', '..', '', 'src/..', '//sunucu/x', '.git', '.env']) { await expect(f.trash(of, p), p).rejects.toThrow(); await expect(f.rename(of, p, 'z'), p).rejects.toThrow() }
  await expect(f.rename(of, 'a.txt', '.env')).rejects.toThrow(); await expect(f.move(of, 'a.txt', '../dis')).rejects.toThrow(); expect(did).toEqual([])
})
test('açılınca çalışan dosya başlatılmaz, yalnız yeri gösterilir', async () => {
  await expect(f.launch(of, 'b.bat')).rejects.toThrow('Güvenlik'); expect(did.at(-1)).toMatch(/^goster .*b\.bat$/); await f.launch(of, 'a.txt'); expect(did.at(-1)).toMatch(/^ac .*a\.txt$/)
  await f.show(of, 'a.txt'); expect(did.at(-1)).toMatch(/^goster /); await f.trash(of, 'a.txt'); expect(did.at(-1)).toMatch(/^cop .*a\.txt$/)
  for (const n of ['x.PS1', 'x.lnk', 'x.sh', 'x.url', 'x.docm', 'x.desktop', 'x.msc', 'x.pyz', 'x.jnlp']) expect(f.RUNS.test(n), n).toBe(true); for (const n of ['x.pdf', 'x.png', 'x.docx', 'exe.txt']) expect(f.RUNS.test(n), n).toBe(false)
})
test('dışarıdan bırakılan dosya onaysız kopyalanmaz', async () => {
  const out = join(base, 'dis', 'gelen.txt'); expect(await f.bring(of, '', [out, join(dir, 'src')])).toEqual([{ path: 'gelen.txt', dir: false, out: true }, { path: 'src', dir: true, out: false }]); expect(existsSync(join(dir, 'gelen.txt'))).toBe(false)
  await f.bring(of, '', [out], true); expect(readFileSync(join(dir, 'gelen.txt'), 'utf8')).toBe('dış'); await expect(f.bring(of, '', [join(base, 'dis')], true)).rejects.toThrow('klasör')
})
test('terminal kartı yalnız çalışma klasörünün içindeki alt klasörde açılır', () => {
  expect(v.termDir('T.term', 'src')).toMatch(/src$/); for (const d of ['../dis', '..', 'yok', 5, 'b.bat']) expect(v.termDir('T.term', d)).toBe(v.workdir('T.term'))
  try { symlinkSync(join(base, 'dis'), join(dir, 'kacak'), 'junction') } catch { return } expect(v.termDir('T.term', 'kacak')).toBe(v.workdir('T.term'))
})
