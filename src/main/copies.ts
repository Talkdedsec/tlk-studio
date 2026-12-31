import { app } from 'electron'
import { execFile } from 'child_process'
import { mkdirSync, promises as fs, rmSync } from 'fs'
import { basename, join } from 'path'
import { id } from '@shared/canvas'
import type { Copy } from '@shared/types'
import { isRemote } from './place'
// Sohbetin kendi çalışma kopyası: ana klasör olduğu gibi kalır, sonuç istenince commit'siz değişiklik olarak getirilir.
const git = (cwd: string, args: string[], o: { env?: Record<string, string>; input?: Buffer } = {}) => new Promise<Buffer>((ok, no) => {
  const c = execFile('git', ['-c', 'core.longpaths=true', '-c', 'core.quotepath=false', '-c', 'core.fsmonitor=false', ...args], { cwd, timeout: 60000, maxBuffer: 256e6, windowsHide: true, encoding: 'buffer', env: { ...process.env, ...o.env } }, (e, out, err) => (e ? no(new Error(String(err).trim().split('\n')[0] || e.message)) : ok(out)))
  c.stdin?.on('error', () => {}); c.stdin?.end(o.input)
})
const line = async (cwd: string, args: string[]) => String(await git(cwd, args)).trim()
const slug = (s: string) => s.toLowerCase().replace(/[ıİ]/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'sohbet'
export const start = async (cwd: string, name: string): Promise<{ copy: Copy; cwd: string }> => {
  if (isRemote(cwd)) throw new Error('Uzak klasörde kendi kopya açılamaz')
  let repo: string, from: string, sub: string
  try { repo = await line(cwd, ['rev-parse', '--show-toplevel']); sub = await line(cwd, ['rev-parse', '--show-prefix']); from = await line(cwd, ['rev-parse', 'HEAD']) } catch { throw new Error('Bunun için klasör en az bir kayıtlı sürümü (commit) olan bir git deposu olmalı') }
  const tag = `${slug(name)}-${id().slice(0, 4)}`, dir = join(app.getPath('userData'), 'kopyalar', `${slug(basename(repo))}-${tag}`), branch = `tlk/${tag}`
  mkdirSync(join(app.getPath('userData'), 'kopyalar'), { recursive: true })
  await git(repo, ['worktree', 'add', '-q', '-b', branch, dir, from])
  return { copy: { dir, repo, branch, from, base: await line(repo, ['rev-parse', `${from}^{tree}`]) }, cwd: sub ? join(dir, sub) : dir }
}
/** Kopyanın şu anki halini git nesnesi olarak yazar; kopyanın kendi hazırlık alanına dokunmaz. */
const tree = async (c: Copy) => {
  const idx = join(app.getPath('temp'), `tlkstudio-${id()}.idx`), env = { GIT_INDEX_FILE: idx }
  try { await git(c.dir, ['read-tree', 'HEAD'], { env }); await git(c.dir, ['add', '-A'], { env }); return String(await git(c.dir, ['write-tree'], { env })).trim() } finally { rmSync(idx, { force: true }) }
}
export const status = async (c: Copy) => { const now = await tree(c); return { files: now === c.base ? 0 : (await line(c.dir, ['diff', '--name-only', c.base, now])).split('\n').filter(Boolean).length } }
/** Getirilecek değişiklikler, dosya dosya. */
export const diff = async (c: Copy) => {
  const now = await tree(c); if (now === c.base) return []
  const out = String(await git(c.dir, ['diff', '--no-ext-diff', '--no-textconv', '--no-renames', c.base, now]))
  return out.split(/^(?=diff --git )/m).filter(Boolean).slice(0, 300).map((t) => { const l = t.split('\n'), body = l.slice(Math.max(0, l.findIndex((x) => x.startsWith('@@')))); return { path: / b\/(.*)$/.exec(l[0])?.[1] ?? l[0], add: body.filter((x) => x[0] === '+').length, del: body.filter((x) => x[0] === '-').length, text: t.slice(0, 2e5) } })
}
/** Son getirmeden beri değişenleri ana klasöre uygular. Aynı yer orada da değiştiyse hiçbir şeye dokunmaz. */
export const bring = async (c: Copy) => {
  const now = await tree(c); if (now === c.base) return { files: 0, base: now }
  const patch = await git(c.dir, ['diff', '--binary', '--no-ext-diff', '--no-textconv', c.base, now]), files = (await status(c)).files
  try { await git(c.repo, ['apply', '--check', '--whitespace=nowarn', '-'], { input: patch }) } catch (e) { throw new Error(`Ana klasörde aynı yerler değişmiş, getirilmedi: ${(e as Error).message}`) }
  await git(c.repo, ['apply', '--whitespace=nowarn', '-'], { input: patch }); return { files, base: now }
}
/** Kopyadaki değişiklikleri kendi dalına işler; ana klasöre dokunmaz. */
export const commit = async (c: Copy, text: string) => {
  const list = (await line(c.dir, ['status', '--porcelain', '-uall'])).split('\n').filter(Boolean); if (!list.length) return 0
  await git(c.dir, ['add', '-A']); await git(c.dir, ['commit', '-q', '-m', text]); return list.length
}
export const drop = async (c: Copy) => {
  const tip = await line(c.repo, ['rev-parse', c.branch]).catch(() => c.from)
  // Önce adı değişir: klasörü tutan bir program varsa bu adım başarısız olur ve içindeki hiçbir dosyaya dokunulmaz.
  const old = `${c.dir}.sil`
  for (let i = 0; ; i++) try { await fs.rename(c.dir, old); break } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') break
    if (i > 11) throw new Error('Kopya klasörü şu an başka bir program tarafından kullanılıyor, kaldırılmadı. Çalışan sohbetler bitince yeniden dene', { cause: e })
    await new Promise((r) => setTimeout(r, 500))
  }
  await fs.rm(old, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  await git(c.repo, ['worktree', 'prune'])
  if (tip === c.from) { await git(c.repo, ['branch', '-D', c.branch]).catch(() => {}); return }
  return `${c.branch} dalında kayıtlar olduğu için dal silinmedi`
}
