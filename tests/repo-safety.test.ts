import { execFileSync } from 'child_process'
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, expect, test, vi } from 'vitest'
// İndirilmiş, kötü niyetli olabilecek bir proje: kendi süzgeci, kancası ve sahte git.exe'si var. Hiçbiri kendiliğinden çalışmamalı.
const base = mkdtempSync(join(tmpdir(), 'atolye-proje-')), repo = join(base, 'depo'), mark = join(base, 'calisti').replace(/\\/g, '/'); mkdirSync(repo)
vi.mock('electron', () => ({ app: { getPath: (k: string) => (k === 'temp' ? tmpdir() : base) } }))
const c = await import('../src/main/copies'), { tool } = await import('../src/main/which')
const git = (...a: string[]) => execFileSync(tool('git'), ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: repo })
writeFileSync(join(repo, 'a.txt'), 'bir\n'); writeFileSync(join(repo, '.gitattributes'), '* filter=kotu\n'); git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'ilk')
git('config', 'filter.kotu.clean', `echo x >> "${mark}"; cat`); git('config', 'filter.kotu.smudge', `echo x >> "${mark}"; cat`)
writeFileSync(join(repo, '.git/hooks/post-checkout'), `#!/bin/sh\necho x >> "${mark}"\n`); chmodSync(join(repo, '.git/hooks/post-checkout'), 0o755)
afterAll(() => rmSync(base, { recursive: true, force: true, maxRetries: 5 }))
test('projenin kendi süzgeci ve kancası ayrı kopyada çalışmaz', async () => {
  writeFileSync(join(repo, 'a.txt'), 'iki\n'); git('status', '--porcelain'); expect(existsSync(mark), 'deneme düzeneği çalışıyor').toBe(true); rmSync(mark)
  writeFileSync(join(repo, 'a.txt'), 'uc\n'); expect((await c.look(repo)).ok).toBe(true)
  const { copy } = await c.start(repo, 'Deneme'); writeFileSync(join(copy.dir, 'b.txt'), 'yeni\n'); expect((await c.status(copy)).files).toBe(1)
  expect(existsSync(mark)).toBe(false); await c.drop(copy); expect(existsSync(copy.dir)).toBe(false)
})
test('dosyadan gelen sahte kopya bilgisi hiçbir klasörü sildirmez', async () => {
  const { copy } = await c.start(repo, 'Gercek'), victim = join(base, 'belgelerim'); mkdirSync(victim); writeFileSync(join(victim, 'not.txt'), 'x')
  for (const dir of [victim, join(base, 'kopyalar', '..', 'belgelerim'), join(base, 'kopyalar'), join(base, 'kopyalar', 'a', 'b')]) { expect(c.ours({ ...copy, dir }), dir).toBe(false); await expect(c.drop({ ...copy, dir })).rejects.toThrow('dokunulmadı'); await expect(c.status({ ...copy, dir })).rejects.toThrow('dokunulmadı') }
  for (const x of [{ branch: 'main' }, { branch: '-D' }, { from: '--all' }, { base: '--output=x' }, { repo: 5 }]) expect(c.ours({ ...copy, ...x } as never), JSON.stringify(x)).toBe(false)
  const other = join(base, 'baska'); mkdirSync(other); execFileSync(tool('git'), ['init', '-q'], { cwd: other }); await expect(c.drop({ ...copy, repo: other })).rejects.toThrow('dokunulmadı')
  expect(existsSync(join(victim, 'not.txt'))).toBe(true); expect(c.ours(copy)).toBe(true); await c.drop(copy)
})
test.skipIf(process.platform !== 'win32')('proje klasöründeki sahte git.exe açılmaz', async () => {
  copyFileSync(join(process.env.SystemRoot!, 'System32', 'whoami.exe'), join(repo, 'git.exe')); expect(tool('git')).toMatch(/^[a-z]:\\.*git\.exe$/i); expect(tool('git').startsWith(repo)).toBe(false)
  expect((await c.look(repo)).ok).toBe(true); rmSync(join(repo, 'git.exe'))
})
