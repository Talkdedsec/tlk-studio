import { execFileSync } from 'child_process'
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, expect, test, vi } from 'vitest'
// İndirilmiş, kötü niyetli olabilecek bir proje: kendi süzgeci, kancası ve sahte git.exe'si var. Hiçbiri kendiliğinden çalışmamalı.
const base = mkdtempSync(join(tmpdir(), 'atolye-proje-')), repo = join(base, 'depo'), mark = join(base, 'calisti').replace(/\\/g, '/'); mkdirSync(repo)
vi.mock('electron', () => ({ app: { getPath: (k: string) => (k === 'temp' ? tmpdir() : base) } }))
const c = await import('../src/main/copies'), { tool } = await import('../src/main/which'), { offOf, safeEnv } = await import('../src/main/git'), u = await import('../src/main/undo')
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

/** Yeni, temiz bir proje; kötü ayar kayıttan sonra eklenir. */
const ROOT = 'İş'; mkdirSync(join(base, ROOT))
const project = (name: string, files: Record<string, string> = { 'a.txt': 'bir\n' }) => {
  const d = join(base, ROOT, name), g = (...a: string[]) => execFileSync(tool('git'), ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'protocol.file.allow=always', ...a], { cwd: d, stdio: 'pipe' }).toString()
  mkdirSync(d); for (const [f, t] of Object.entries(files)) writeFileSync(join(d, f), t); g('init', '-q'); g('add', '-A'); g('commit', '-qm', 'ilk'); return { d, g }
}
const bad = () => `echo x >> "${mark}"; cat`, ran = () => { const r = existsSync(mark); rmSync(mark, { force: true }); return r }
/** Dosyanın tarihi değişir, git içeriğe yeniden bakmak zorunda kalır. */
const touch = (f: string) => utimesSync(f, new Date(), new Date(Date.now() - 1e6 * (1 + Math.random())))
const list = async (d: string) => execFileSync(tool('git'), ['status', '--porcelain', '--ignore-submodules=dirty', '-uall'], { cwd: d, env: { ...process.env, ...(await safeEnv(d)) } }).toString()
test('dosya listesi projenin kancasını çalıştırmaz', async () => {
  const { d, g } = project('kanca'); writeFileSync(join(d, '.git/hooks/post-index-change'), `#!/bin/sh\necho x >> "${mark}"\n`); chmodSync(join(d, '.git/hooks/post-index-change'), 0o755)
  touch(join(d, 'a.txt')); await list(d); expect(ran()).toBe(false); touch(join(d, 'a.txt')); g('status'); expect(ran(), 'önlemsiz çalışıyor').toBe(true)
})
test('içteki deponun süzgeci listede, kopyada ve geri almada çalışmaz; kaydı yine taşınır', async () => {
  const { d, g } = project('dis'), ic = project('ic', { 'b.txt': 'bir\n', '.gitattributes': '* filter=ev\n' })
  g('submodule', 'add', '-q', ic.d.replace(/\\/g, '/'), 'ic'); g('commit', '-qm', 'ic'); const inside = (w: string, ...a: string[]) => execFileSync(tool('git'), ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: w, stdio: 'pipe' }).toString().trim()
  inside(join(d, 'ic'), 'config', 'filter.ev.clean', bad()); const f = join(d, 'ic/b.txt')
  touch(f); await list(d); expect(ran()).toBe(false); touch(f); expect(await u.snapshot(d)).toBeTruthy(); touch(f); writeFileSync(join(d, 'a.txt'), 'iki\n'); const t = await u.snapshot(d); touch(f); expect(await u.snapshot(d)).toBe(t); expect(ran()).toBe(false)
  touch(f); g('status'); expect(ran(), 'önlemsiz çalışıyor').toBe(true)
  const { copy } = await c.start(d, 'Ic'); rmSync(join(copy.dir, 'ic'), { recursive: true }); execFileSync(tool('git'), ['clone', '-q', ic.d, join(copy.dir, 'ic')], { stdio: 'pipe' }); const k = join(copy.dir, 'ic')
  expect((await c.status(copy)).files).toBe(0); inside(k, 'commit', '-q', '--allow-empty', '-m', 'yeni'); inside(k, 'config', 'filter.ev.clean', bad()); touch(join(k, 'b.txt'))
  const x = await c.diff(copy); expect(x.map((q) => q.path)).toEqual(['ic']); expect(x[0].text).toContain(inside(k, 'rev-parse', 'HEAD')); expect(ran()).toBe(false); await c.drop(copy)
}, 60000)
test('yalnız kopyada geçerli olan ayardaki süzgeç de çalışmaz', async () => {
  const { d, g } = project('kosul', { 'a.txt': 'bir\n', '.gitattributes': '* filter=ev\n' }); writeFileSync(join(d, '.git/evil'), `[filter "ev"]\n\tsmudge = "echo x >> '${mark}'; cat"\n`); g('config', 'includeIf.gitdir:**/worktrees/**.path', 'evil')
  const { copy } = await c.start(d, 'Kosul'); expect(ran()).toBe(false); expect(existsSync(join(copy.dir, 'a.txt'))).toBe(true); expect((await c.status(copy)).files).toBe(0); await c.drop(copy)
  g('worktree', 'add', '-q', join(base, 'acik')); expect(ran(), 'önlemsiz çalışıyor').toBe(true); g('worktree', 'remove', '--force', join(base, 'acik'))
}, 30000)
test('LFS olağan projede çalışır, başka program çağıran ayarla kapanır', () => {
  const l = (...x: [string, string, string][]) => x.map(([s, k, v]) => `${s}\0${k}\n${v}\0`).join(''), lfs: [string, string, string] = ['global', 'filter.lfs.process', 'git-lfs filter-process'], keys = (o: Record<string, string>) => Object.values(o), offOf1 = (t: string) => offOf(Buffer.from(t), {}, 'bos')
  expect(keys(offOf1(l(lfs)))).not.toContain('filter.lfs.process')
  for (const k of ['lfs.extension.ev.clean', 'lfs.customtransfer.x.path', 'lfs.standalonetransferagent', 'lfs.https://a.b.standalonetransferagent']) { expect(keys(offOf1(l(lfs, ['local', k, 'sh x']))), k).toContain('filter.lfs.process'); expect(keys(offOf1(l(lfs, ['global', k, 'x']))), k).not.toContain('filter.lfs.process') }
  const pairs = (o: Record<string, string>) => Array.from({ length: +o.GIT_CONFIG_COUNT }, (_, i) => [o[`GIT_CONFIG_KEY_${i}`], o[`GIT_CONFIG_VALUE_${i}`]].join('='))
  expect(pairs(offOf1(l(['global', 'credential.helper', 'benim'], ['local', 'credential.https://a.b.helper', '!sh x']))).slice(-2)).toEqual(['credential.helper=', 'credential.helper=benim'])
  expect(pairs(offOf1(l(['local', 'core.sshcommand', 'sh x'])))).toContain('core.sshCommand=ssh'); expect(pairs(offOf1(l(['local', 'remote.o.uploadpack', 'sh x'])))).toContain('remote.o.uploadpack=git-upload-pack')
  expect(Object.values(offOf1(''))).toContain('core.hooksPath'); expect(Object.values(offOf(Buffer.from(''), { own: true }, 'bos'))).not.toContain('core.hooksPath'); for (const v of ['git-lfs pull', 'git-lfs clean -- %f; sh x', 'git-lfs smudge -- %f']) expect(keys(offOf1(l(['local', 'filter.x.clean', v]))), v).toContain('filter.x.clean')
  expect(() => offOf(Buffer.from([0x65, 0xff]), {}, 'bos')).toThrow('okunamadı')
})
test('program klasörü taşınınca kopya yeni yerinde bulunur; kaldırmak öteki kopyanın kaydını silmez', async () => {
  const { d, g } = project('tasinan'), one = (await c.start(d, 'Bir')).copy, two = (await c.start(d, 'Iki')).copy
  const old = { ...one, dir: 'Q:\\Eski\\Data\\kopyalar\\' + one.dir.split(/[\\/]/).at(-1) }; expect(c.alive(old)).toBe(false); expect(c.found(old)).toEqual(one); expect(c.found({ ...old, dir: 'Q:\\Eski\\yok' }).dir).toBe('Q:\\Eski\\yok'); expect(c.found({ ...old, dir: '..' }).dir).toBe('..')
  renameSync(two.dir, two.dir + '-uzakta'); await c.drop(one); expect(existsSync(one.dir)).toBe(false); expect(g('worktree', 'list')).toContain(two.branch); expect(g('worktree', 'list')).not.toContain(one.branch); expect(g('branch', '--list', one.branch).trim()).toBe('')
  renameSync(two.dir + '-uzakta', two.dir); expect((await c.status(two)).files).toBe(0); await c.drop(two)
}, 30000)
const hasLfs = (() => { try { execFileSync(tool('git'), ['lfs', 'version'], { stdio: 'pipe' }); return true } catch { return false } })()
test.skipIf(!hasLfs)('gerçek Git LFS: eklenti komutu çalışmaz, olağan LFS dosyası kopyaya tam gelir', async () => {
  const { d, g } = project('lfs'); g('lfs', 'install', '--local', '--skip-repo'); writeFileSync(join(d, '.gitattributes'), '*.bin filter=lfs -text\n'); writeFileSync(join(d, 'x.bin'), 'icerik 1\n'); g('add', '-A'); g('commit', '-qm', 'lfs'); expect(g('show', 'HEAD:x.bin')).toContain('git-lfs')
  // Projeye özel bağlantı ayarı olsa da dosyanın kendisi gelir, işaret dosyası değil.
  g('config', 'core.sshCommand', 'ssh -i yok'); const w = (await c.start(d, 'Ssh')).copy; expect(readFileSync(join(w.dir, 'x.bin'), 'utf8')).toBe('icerik 1\n'); writeFileSync(join(w.dir, 'x.bin'), 'icerik 2\n'); expect((await c.bring(w)).files).toBe(1); expect(readFileSync(join(d, 'x.bin'), 'utf8')).toBe('icerik 2\n'); await c.drop(w); writeFileSync(join(d, 'x.bin'), 'icerik 1\n')
  const { copy } = await c.start(d, 'Lfs'); expect(readFileSync(join(copy.dir, 'x.bin'), 'utf8')).toBe('icerik 1\n'); expect((await c.status(copy)).files).toBe(0); await c.drop(copy)
  writeFileSync(join(base, 'ev.sh'), `#!/bin/sh\necho x >> "${mark}"\ncat\n`); g('config', 'lfs.extension.ev.clean', `sh ${join(base, 'ev.sh').replace(/\\/g, '/')}`); g('config', 'lfs.extension.ev.smudge', 'cat'); g('config', 'lfs.extension.ev.priority', '0')
  touch(join(d, 'x.bin')); await list(d); expect(ran()).toBe(false); touch(join(d, 'x.bin')); g('status'); expect(ran(), 'önlemsiz çalışıyor').toBe(true)
}, 30000)
test('öteki yollar: ayardan kanca, eksik nesne indirme, adı tuhaf süzgeç, içteki deponun fark programı', async () => {
  const { d, g } = project('yollar', { 'a.txt': 'bir\n', '.gitattributes': '*.txt filter=e\u2028v\n' }), run = async (...a: string[]) => { const env = { ...process.env, ...(await safeEnv(d)) }; try { return execFileSync(tool('git'), a, { cwd: d, stdio: 'pipe', env }).toString() } catch (e) { return String(e) } }, st = () => { touch(join(d, 'a.txt')); return run('status', '--porcelain', '--ignore-submodules=dirty') }
  g('config', 'filter.e\u2028v.clean', bad()); await st(); expect(ran()).toBe(false); touch(join(d, 'a.txt')); g('status'); expect(ran(), 'süzgeç önlemsiz çalışıyor').toBe(true); g('config', '--unset', 'filter.e\u2028v.clean')
  g('config', 'hook.ev.command', `echo x >> "${mark}"`); g('config', 'hook.ev.event', 'post-index-change'); await st(); expect(ran()).toBe(false); g('config', '--remove-section', 'hook.ev')
  const ic = project('yollar-ic'); g('submodule', 'add', '-q', ic.d.replace(/\\/g, '/'), 'ic'); g('commit', '-qm', 'ic'); const k = (...a: string[]) => execFileSync(tool('git'), ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: join(d, 'ic'), stdio: 'pipe' })
  writeFileSync(join(d, 'ic/a.txt'), 'iki\n'); k('commit', '-qam', 'iki'); k('config', 'diff.external', `echo x >> "${mark}"; true`); g('config', 'diff.submodule', 'diff')
  expect(await run('diff', '--no-ext-diff', '--no-textconv', '--ignore-submodules=dirty', 'HEAD', '--', 'ic')).toContain('Subproject commit'); expect(ran()).toBe(false); g('diff', '--no-ext-diff', 'HEAD', '--', 'ic'); expect(ran(), 'fark programı önlemsiz çalışıyor').toBe(true)
  const blob = g('rev-parse', 'HEAD:a.txt').trim(); for (const [a, b] of [['core.repositoryformatversion', '1'], ['extensions.partialClone', 'origin'], ['remote.origin.promisor', 'true'], ['remote.origin.url', '.'], ['remote.origin.uploadpack', `echo x >> "${mark}"; false`]]) g('config', a, b)
  rmSync(join(d, '.git/objects', blob.slice(0, 2), blob.slice(2)), { force: true }); writeFileSync(join(d, 'a.txt'), 'dort\n'); await run('diff', 'HEAD', '--', 'a.txt'); expect(ran()).toBe(false); try { g('diff', 'HEAD', '--', 'a.txt') } catch { /* nesne gerçekten yok */ } expect(ran(), 'indirme önlemsiz çalışıyor').toBe(true)
}, 60000)
test('kısmi indirilmiş depo, birleştirme programı ve kullanıcının kancası', async () => {
  const src = project('kaynak'), url = 'file:///' + src.d.replace(/\\/g, '/').replace(/^\//, ''); mkdirSync(join(src.d, 'b')); writeFileSync(join(src.d, 'b/uzak.txt'), 'uzak\n'); src.g('add', '-A'); src.g('commit', '-qm', 'b'); src.g('config', 'uploadpack.allowFilter', 'true'); src.g('config', 'uploadpack.allowAnySHA1InWant', 'true')
  const main = src.g('symbolic-ref', '--short', 'HEAD').trim(), d = join(base, ROOT, 'kismi'), g = (...a: string[]) => execFileSync(tool('git'), ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: d, stdio: 'pipe' }).toString()
  execFileSync(tool('git'), ['clone', '-q', '--filter=blob:none', '--sparse', url, d], { stdio: 'pipe' }); g('config', 'user.name', 't'); g('config', 'user.email', 't@t')
  const { copy } = await c.start(d, 'Kismi'); writeFileSync(join(copy.dir, 'a.txt'), 'iki\n'); expect((await c.status(copy)).files).toBe(1)
  writeFileSync(join(d, '.git/hooks/pre-commit'), '#!/bin/sh\ngit fetch -q origin || exit 1\n'); chmodSync(join(d, '.git/hooks/pre-commit'), 0o755); expect(await c.commit(copy, 'is')).toBe(1)
  // İki tarafı da değişmiş bir birleştirme: gönderme önizlemesi projenin birleştirme programını çalıştırmaz.
  const k = (...a: string[]) => execFileSync(tool('git'), ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: copy.dir, stdio: 'pipe' }).toString(); k('checkout', '-q', '-b', 'yan', 'HEAD~1'); writeFileSync(join(copy.dir, 'a.txt'), 'uc\n'); k('commit', '-qam', 'yan'); k('checkout', '-q', copy.branch); k('merge', '-q', '-X', 'ours', '-m', 'birlesme', 'yan')
  writeFileSync(join(d, '.git/info/attributes'), '*.txt merge=ev\n'); g('config', 'merge.ev.driver', `echo x >> "${mark}"`); g('config', 'log.diffMerges', 'remerge')
  expect((await c.outgoing(copy, main)).files.map((x) => x.path)).toEqual(['a.txt']); expect(ran()).toBe(false); k('log', '-p', '-m', `origin/${main}..HEAD`); expect(ran(), 'önlemsiz çalışıyor').toBe(true); await c.drop(copy)
}, 60000)
