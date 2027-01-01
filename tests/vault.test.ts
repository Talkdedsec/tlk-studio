import { afterAll, expect, test, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
const base = mkdtempSync(join(tmpdir(), 'atolye-test-')), dir = join(base, 'kasa')
mkdirSync(dir)
vi.mock('electron', () => ({ shell: {}, app: { getPath: () => base }, BrowserWindow: { getAllWindows: () => [] } }))
vi.mock('../src/main/settings', () => ({ getSettings: () => ({ vault: dir }) }))
const v = await import('../src/main/vault')
mkdirSync(join(dir, '.atolye', 'trash'), { recursive: true })
afterAll(() => rmSync(base, { recursive: true, force: true }))

test('kasa dışına çıkan yollar reddedilir', () => {
  for (const p of ['../x', 'a/../../x', '/etc/passwd', 'a\0b', ...(process.platform === 'win32' ? ['C:/Windows/x', '\\\\sunucu\\x'] : [])]) expect(() => v.abs(p), p).toThrow()
  expect(() => v.abs('../kasa-yan')).toThrow()
})
test('kasadan dışarı bağlanan klasör izlenmez', () => {
  mkdirSync(join(base, 'dis')); writeFileSync(join(base, 'dis', 'gizli.md'), 'x'); symlinkSync(join(base, 'dis'), join(dir, 'kapi'), 'junction')
  expect(() => v.abs('kapi/gizli.md')).toThrow()
  expect(() => v.abs('kapi/yeni.md')).toThrow()
})
test('yeniden adlandırma tuvaldeki kartı takip eder', async () => {
  const a = v.create('', 'Not', '.md', 'selam'); v.create('', 'T', '.canvas', JSON.stringify({ nodes: [{ id: '1', type: 'file', file: a, x: 0, y: 0, width: 1, height: 1 }], edges: [] }))
  const b = await v.rename(a, 'Yeni ad')
  expect(b).toBe('Yeni ad.md'); expect(JSON.parse(await v.read('T.canvas')).nodes[0].file).toBe(b)
})
test('klasörün adı değişince ona bağlı çerçeve de yeni adı izler', async () => {
  v.create('Eski', 'A', '.md', 'a'); v.create('', 'Bag', '.canvas', JSON.stringify({ nodes: [{ id: 'g', type: 'group', x: 0, y: 0, width: 9, height: 9, atolye: { folder: 'Eski', live: true, seen: ['Eski/A.md', 'B.md'] } }], edges: [] }))
  await v.rename('Eski', 'Yeni')
  expect(JSON.parse(await v.read('Bag.canvas')).nodes[0].atolye).toMatchObject({ folder: 'Yeni', seen: ['Yeni/A.md', 'B.md'] })
})
test('silinen dosya çöpten geri gelir, aynı ad doluysa üstüne yazmaz', async () => {
  const a = v.create('', 'Sil', '.md', 'eski'), t = await v.remove(a)
  expect(existsSync(join(dir, a))).toBe(false)
  v.create('', 'Sil', '.md', 'yeni')
  const back = await v.restore(t)
  expect(back).toBe('Sil 2.md'); expect(await v.read(back)).toBe('eski'); expect(await v.read('Sil.md')).toBe('yeni')
})
test('build ve out adlı kullanıcı klasörleri menüde görünür, node_modules gizlenir', async () => {
  for (const d of ['build', 'out', 'node_modules']) mkdirSync(join(dir, d), { recursive: true })
  const n = (await v.tree()).map((e) => e.name); expect(n).toContain('build'); expect(n).toContain('out'); expect(n).not.toContain('node_modules')
})
