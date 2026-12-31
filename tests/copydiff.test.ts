import { afterAll, expect, test, vi } from 'vitest'
import { execFileSync } from 'child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
const base = mkdtempSync(join(tmpdir(), 'atolye-fark-')), repo = join(base, 'depo'); mkdirSync(repo)
vi.mock('electron', () => ({ app: { getPath: (k: string) => (k === 'temp' ? tmpdir() : base) } }))
const c = await import('../src/main/copies'), git = (...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: repo })
afterAll(() => rmSync(base, { recursive: true, force: true, maxRetries: 5 }))
test('kopyanın farkı dosya dosya gelir', async () => {
  writeFileSync(join(repo, 'a.txt'), 'bir\niki\n'); git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'ilk')
  const { copy } = await c.start(repo, 'Deneme'); expect(await c.diff(copy)).toEqual([])
  writeFileSync(join(copy.dir, 'a.txt'), 'bir\nÜÇ\n'); writeFileSync(join(copy.dir, 'yeni ad.txt'), 'x\n')
  const d = await c.diff(copy); expect(d.map((x) => [x.path, x.add, x.del])).toEqual([['a.txt', 1, 1], ['yeni ad.txt', 1, 0]]); expect(d[0].text).toContain('+ÜÇ'); await c.drop(copy)
}, 30000)
