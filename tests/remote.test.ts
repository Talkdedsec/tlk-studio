import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { execFileSync } from 'child_process'
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
// ssh yerine aynı satır bu bilgisayardaki sh ile, ayrı bir ev klasöründe çalışır.
const BASH = process.platform === 'win32' ? 'C:/Program Files/Git/usr/bin/bash.exe' : 'bash', H = mkdtempSync(join(tmpdir(), 'tlk-uzak-')), log: string[][] = []
let deny = 0
vi.mock('child_process', async (real) => { const c = await real<typeof import('child_process')>(); return { ...c, spawn: (b: string, a: string[], o: any) => {
  if (!/(^|[\\/])ssh(\.exe)?$/i.test(b)) return c.spawn(b, a, o)
  log.push(a); const line = a.at(-1)!, no = a.includes('-R') && deny-- > 0
  return c.spawn(BASH, ['-c', no ? 'echo "Error: remote port forwarding failed for listen port" >&2; exit 255' : line], { ...o, env: { ...process.env, HOME: H.replace(/^([A-Z]):/, (_m, d) => '/' + d.toLowerCase()).replace(/\\/g, '/'), PATH: process.platform === 'win32' ? 'C:\\Program Files\\Git\\usr\\bin;C:\\Program Files\\Git\\cmd' : process.env.PATH } })
} } })
vi.mock('electron', () => ({ app: { getPath: () => H }, shell: {}, net: {}, BrowserWindow: { getAllWindows: () => [] }, safeStorage: {} }))
const far = await import('../src/main/far'), { place } = await import('../src/main/place'), P = place('ssh://ben@sunucu/~/proje işi'), D = join(H, 'proje işi')
beforeAll(() => {
  mkdirSync(join(D, 'src/alt'), { recursive: true }); mkdirSync(join(D, 'node_modules')); mkdirSync(join(H, 'dis'))
  writeFileSync(join(D, "src/a'b $x.ts"), 'bir\r\niki\r\n'); writeFileSync(join(D, 'src/çalış.ts'), 'ğüş'); writeFileSync(join(D, '.env'), 'A=1'); writeFileSync(join(D, 'ham.bin'), Buffer.from([0, 10, 13, 255, 10, 0])); writeFileSync(join(H, 'dis/x.ts'), 'gizli')
  const git = (...a: string[]) => execFileSync('git', ['-c', 'user.name=a', '-c', 'user.email=a@a', '-c', 'core.autocrlf=false', ...a], { cwd: D, stdio: 'pipe' }); git('init', '-q'); git('add', 'src'); git('commit', '-qm', 'x'); writeFileSync(join(D, 'src/çalış.ts'), 'ğüş yeni')
})
afterAll(() => far.closeAll())
test('uzak klasör listelenir, gizliler görünmez, dışarı çıkılmaz', async () => {
  expect((await far.list(P, '')).map((x) => [x.path, x.dir])).toEqual([['src', true], ['ham.bin', false]])
  expect((await far.list(P, 'src')).map((x) => x.path)).toEqual(['src/alt', "src/a'b $x.ts", 'src/çalış.ts'])
  for (const f of ['../dis/x.ts', '.env', 'src/../../dis', '/etc/passwd', '.git/config']) await expect(far.read(P, f), f).rejects.toThrow()
  await expect(far.read(P, 'src/yok.ts')).rejects.toThrow('artık yok'); expect(await far.real(P, ['src/çalış.ts', 'yok', '../dis/x.ts', 'src'])).toEqual(['src/çalış.ts'])
  expect((await far.match(P, 'ÇALIŞ')).map((x) => x.path)).toContain('src/çalış.ts'); await expect(far.list(place('ssh://ben@sunucu/~/yok'), '')).rejects.toThrow('Sunucuda bu klasör yok')
}, 60000)
test('uzak dosya bozulmadan okunur ve yazılır, araya giren değişiklik ezilmez', async () => {
  const r = await far.read(P, 'ham.bin'); expect([...r.body!]).toEqual([0, 10, 13, 255, 10, 0]); expect((await far.read(P, 'ham.bin', r.mtime)).body).toBeUndefined()
  const f = "src/a'b $x.ts", a = await far.read(P, f), text = "tek ' çift \" $HOME `id` \\ ş\r\n".repeat(5000), n = await far.write(P, f, Buffer.from(text), a.mtime)
  expect(readFileSync(join(D, f), 'utf8')).toBe(text); expect((await far.read(P, f)).mtime).toBe(n); await expect(far.write(P, f, Buffer.from('x'), a.mtime)).rejects.toThrow('değişmiş')
}, 60000)
test('uzak git değişiklikleri ve farkı görünür', async () => {
  expect((await far.status(P)).split('\0').filter(Boolean)).toContain(' M src/çalış.ts'); expect(await far.diff(P, 'src/çalış.ts')).toContain('+ğüş yeni'); expect(await far.diff(P, 'ham.bin')).toMatch(/^\+/)
}, 60000)
test.skipIf(process.platform === 'win32')('kısayolla dışarı çıkılmaz', async () => { symlinkSync(join(H, 'dis'), join(D, 'kac')); await expect(far.read(P, 'kac/x.ts')).rejects.toThrow('dışında') })
test('araç yolu: kapı doluysa başkası denenir, izin yoksa dosyalar yine çalışır, anahtar komut satırına girmez', async () => {
  far.closeAll(); far.setDoor(1234); deny = 1; log.length = 0
  const r = (await far.reach(P, 'A.chat', { Authorization: 'Bearer cok-gizli' }))!; expect(log.length).toBe(2); expect(far.isDoor(new URL(r.url).host)).toBe(true); expect(far.isDoor('127.0.0.1:1')).toBe(false); expect(far.isDoor('evil:80')).toBe(false)
  const file = join(H, '.tlk-studio', r.file.split('/').at(-1)!); expect(JSON.parse(readFileSync(file, 'utf8')).mcpServers.tlkstudio.headers.Authorization).toBe('Bearer cok-gizli'); expect(JSON.stringify(log)).not.toContain('cok-gizli'); r.free()
  far.closeAll(); await new Promise((ok) => setTimeout(ok, 50)); expect(far.isDoor(new URL(r.url).host)).toBe(false); deny = 9; expect(await far.reach(P, 'A.chat', {})).toBeNull(); expect((await far.list(P, '')).length).toBe(2)
}, 60000)
test('uzak komut adımı önceki metni alır, sonucu ve kodu döner, durdurulunca kapanır', async () => {
  const s = await import('../src/main/steps'), at = 'ssh://ben@sunucu/~/proje işi'
  expect(await s.run(at, 'cat "$ATOLYE_GELEN"; pwd; exit 3', "gelen 'ş' $x").done).toMatchObject({ code: 3, out: expect.stringMatching(/^gelen 'ş' \$x.*proje işi$/s) })
  const r = s.run(at, 'sleep 30; echo bitti > gec.txt', ''), t = Date.now(); setTimeout(r.stop, 800); await r.done; expect(Date.now() - t).toBeLessThan(6000)
}, 60000)
