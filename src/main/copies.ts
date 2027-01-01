import { app } from 'electron'
import { execFile } from 'child_process'
import { createHash } from 'crypto'
import { existsSync, mkdirSync, promises as fs, realpathSync, rmSync } from 'fs'
import { basename, dirname, join } from 'path'
import { id } from '@shared/canvas'
import type { Copy } from '@shared/types'
import { isRemote } from './place'
import { low } from './disk'
import { safeEnv } from './git'
import { tool } from './which'
import { SECRET } from './vault'
// Sohbetin kendi çalışma kopyası: ana klasör olduğu gibi kalır, sonuç istenince commit'siz değişiklik olarak getirilir.
// Projenin kendi süzgeçleri hiç, kancaları yalnız kullanıcının istediği kayıt ve gönderimde çalışır: indirilen bir proje kendi komutunu başlatamaz.
const git = async (cwd: string, args: string[], o: { env?: Record<string, string>; input?: Buffer } = {}) => { const safe = await safeEnv(cwd); return new Promise<Buffer>((ok, no) => {
  const c = execFile(tool('git'), ['-c', 'core.longpaths=true', '-c', 'core.quotepath=false', '-c', 'core.fsmonitor=false', ...(args[0] === 'commit' || args[0] === 'push' ? [] : ['-c', `core.hooksPath=${noHooks()}`]), ...args], { cwd, timeout: 60000, maxBuffer: 256e6, windowsHide: true, encoding: 'buffer', env: { ...process.env, ...safe, ...o.env } }, (e, out, err) => (e ? no(new Error(String(err).trim().split('\n')[0] || e.message)) : ok(out)))
  c.stdin?.on('error', () => {}); c.stdin?.end(o.input)
}) }
const noHooks = () => { const d = join(app.getPath('userData'), 'bos-kanca'); mkdirSync(d, { recursive: true }); return d }
const home = () => join(app.getPath('userData'), 'kopyalar')
const real = (p: string) => { try { return low(realpathSync(p)) } catch { return low(p) } }
/** Kopya bilgisi sohbet dosyasından gelir, dosya başkasından gelmiş olabilir: yalnız programın kendi açtığı klasör kabul edilir. */
export const ours = (c: Partial<Copy> | undefined) => { const hex = /^([0-9a-f]{40}|[0-9a-f]{64})$/; return !!c && [c.dir, c.repo, c.branch, c.from, c.base].every((x) => typeof x === 'string') && !/[\\/]\.{1,2}([\\/]|$)/.test(c.dir!) && real(dirname(c.dir!)) === real(home()) && (!existsSync(c.dir!) || dirname(real(c.dir!)) === real(home())) && /^tlk\/[\w-]+$/.test(c.branch!) && hex.test(c.from!) && hex.test(c.base!) }
/** Kopya gerçekten o deponun kopyası mı; değilse hiçbir şey getirilmez, silinmez. */
const sure = async (c: Copy) => { const at = async (d: string) => real(await line(d, ['rev-parse', '--path-format=absolute', '--git-common-dir'])); if (!ours(c) || (existsSync(c.dir) && (await at(c.dir).catch(() => '?')) !== (await at(c.repo).catch(() => '!')))) throw new Error('Bu kopya bu programın açtığı bir kopya değil, dokunulmadı') }
const line = async (cwd: string, args: string[]) => String(await git(cwd, args)).trim()
const slug = (s: string) => s.toLowerCase().replace(/[ıİ]/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'sohbet'
export const start = async (cwd: string, name: string): Promise<{ copy: Copy; cwd: string }> => {
  if (isRemote(cwd)) throw new Error('Uzak klasörde ayrı kopya açılamaz')
  let repo: string, from: string, sub: string
  try { repo = await line(cwd, ['rev-parse', '--show-toplevel']); sub = await line(cwd, ['rev-parse', '--show-prefix']); from = await line(cwd, ['rev-parse', 'HEAD']) } catch { throw new Error('Bunun için klasör, en az bir kaydı (commit) olan bir Git deposu olmalı') }
  const tag = `${slug(name)}-${id().slice(0, 4)}`, dir = join(home(), `${slug(basename(repo))}-${tag}`), branch = `tlk/${tag}`
  mkdirSync(home(), { recursive: true })
  await git(repo, ['worktree', 'add', '-q', '-b', branch, dir, from])
  return { copy: { dir, repo, branch, from, base: await line(repo, ['rev-parse', `${from}^{tree}`]) }, cwd: sub ? join(dir, sub) : dir }
}
/** Kopyanın şu anki halini git nesnesi olarak yazar; kopyanın kendi hazırlık alanına dokunmaz. */
const tree = async (c: Copy) => {
  if (!ours(c)) throw new Error('Bu kopya bu programın açtığı bir kopya değil, dokunulmadı')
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
  await sure(c)
  const now = await tree(c); if (now === c.base) return { files: 0, base: now }
  const patch = await git(c.dir, ['diff', '--binary', '--no-ext-diff', '--no-textconv', c.base, now]), files = (await status(c)).files
  try { await git(c.repo, ['apply', '--check', '--whitespace=nowarn', '-'], { input: patch }) } catch (e) { throw new Error(`Ana klasörde de aynı yerler değişmiş, şunlar getirilmedi: ${(e as Error).message}`) }
  await git(c.repo, ['apply', '--whitespace=nowarn', '-'], { input: patch }); return { files, base: now }
}
/** Kopyadaki değişiklikleri kendi dalına işler; ana klasöre dokunmaz. */
export const commit = async (c: Copy, text: string) => {
  await sure(c)
  const list = (await line(c.dir, ['status', '--porcelain', '-uall'])).split('\n').filter(Boolean); if (!list.length) return 0
  await git(c.dir, ['add', '-A']); await git(c.dir, ['commit', '-q', '-m', text]); return list.length
}
export const drop = async (c: Copy) => {
  await sure(c)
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
  return `${c.branch} dalında Git kayıtları olduğu için dal silinmedi`
}
/** Klasör kopyaya uygun mu, kaydedilmemiş kaç dosya var. */
export const look = async (cwd: string): Promise<{ ok: boolean; why?: string; dirty: number }> => {
  if (isRemote(cwd)) return { ok: false, why: 'Uzak klasörde ayrı kopya açılamaz', dirty: 0 }
  try { await line(cwd, ['rev-parse', 'HEAD']); return { ok: true, dirty: (await line(cwd, ['status', '--porcelain'])).split('\n').filter(Boolean).length } } catch { return { ok: false, why: 'Bunun için klasör, en az bir kaydı (commit) olan bir Git deposu olmalı', dirty: 0 } }
}
/** Eklenen satırlarda bilinen anahtar biçimi olan dosyalar. */
export const keysIn = (t: string) => t.split(/^(?=diff --git )/m).filter((x) => /^\+.*(-----BEGIN [A-Z ]*PRIVATE KEY|\bsk-(ant|proj|live|or)-[\w-]{16}|\bgh[pousr]_\w{30}|\bgithub_pat_\w{30}|\bAKIA[0-9A-Z]{16}\b|\bxox[abps]-[\w-]{16}|\bAIza[\w-]{35})/m.test(x)).map((x) => / b\/(.*)$/m.exec(x.split('\n')[0])?.[1] ?? '?')
/** origin'in gerçek gönderme adresindeki "sahip/depo". Başka sunucu ya da birden çok adres kabul edilmez. */
export const repoAt = async (cwd: string) => {
  const l = (await line(cwd, ['remote', 'get-url', '--push', '--all', 'origin']).catch(() => '')).split('\n').filter(Boolean), host = /^(?:\w+:\/\/)?(?:[^@/]+@)?([^/:]+)[:/]/.exec(l[0] ?? '')?.[1] ?? '', m = /([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(l[0] ?? '')
  if (l.length !== 1 || !m || ((host.includes('.') || /^http/i.test(l[0])) && !/^(ssh\.|www\.)?github\.com$/i.test(host))) throw new Error('Bu klasör bir GitHub deposuna bağlı değil')
  return `${m[1]}/${m[2]}`
}
export interface Going { files: { path: string; add: number; del: number }[]; others: string[]; risky: string[]; mark: string; head: string; tree: string }
/** GitHub'daki ana dala göre gidecek her şey: kopyadaki iş ve daha önce gönderilmemiş kayıtlar. */
export const outgoing = async (c: Copy, base: string, repo = ''): Promise<Going> => {
  // Yalnız programın açtığı, şu an açık olan dal gönderilir.
  await sure(c)
  if (!/^tlk\/[\w-]+$/.test(c.branch) || c.branch === base || (await line(c.dir, ['symbolic-ref', '--short', 'HEAD']).catch(() => '')) !== c.branch) throw new Error('Kopyada başka bir dal açık, değişiklikler gönderilmedi')
  await git(c.dir, ['fetch', '-q', 'origin', base], { env: { GIT_TERMINAL_PROMPT: '0' } }).catch(() => {})
  const top = await line(c.dir, ['merge-base', `refs/remotes/origin/${base}`, 'HEAD']).catch(() => { throw new Error(`GitHub’daki ${base} dalı bulunamadı`) }), head = await line(c.dir, ['rev-parse', 'HEAD']), now = await tree(c)
  const files = (await line(c.dir, ['diff', '--no-renames', '--numstat', top, now])).split('\n').filter(Boolean).map((l) => { const [a, d, ...p] = l.split('\t'); return { path: p.join('\t'), add: +a || 0, del: +d || 0 } })
  // Kayıtların hepsi gider: sonradan silinmiş gizli dosya da geçmişte kalacağından her kayda tek tek bakılır.
  const plain = ['--no-renames', '--no-ext-diff', '--no-textconv'], past = String(await git(c.dir, ['log', '-p', '-m', '--format=', ...plain, `${top}..${head}`])), last = String(await git(c.dir, ['diff', ...plain, top, now]))
  const names = [past, last].flatMap((t) => t.split(/^(?=diff --git )/m).filter((x) => x.startsWith('diff --git') && !/^deleted file mode/m.test(x.slice(0, 600))).map((x) => / b\/(.*)$/m.exec(x.split('\n')[0])?.[1] ?? ''))
  return { files, head, tree: now, mark: createHash('sha256').update([repo, c.branch, base, top, head, now].join('\n')).digest('hex'), others: (await line(c.dir, ['log', '--format=%s', `${top}..${c.from}`])).split('\n').filter(Boolean).slice(0, 20), risky: [...new Set([...names.filter((f) => SECRET.test(basename(f))), ...keysIn(past), ...keysIn(last)])] }
}
/** Yalnız bakılıp onaylanan hali kaydeder ve gönderir; o arada klasörde değişen bir şey bu kayda girmez. */
export const push = async (c: Copy, g: Going, text: string) => {
  let tip = g.head
  if ((await line(c.dir, ['rev-parse', `${g.head}^{tree}`])) !== g.tree) {
    tip = await line(c.dir, ['commit-tree', g.tree, '-p', g.head, '-m', text]); await git(c.dir, ['update-ref', `refs/heads/${c.branch}`, tip, g.head]); await git(c.dir, ['reset', '-q'])
  }
  await git(c.dir, ['push', '-q', 'origin', `${tip}:refs/heads/${c.branch}`], { env: { GIT_TERMINAL_PROMPT: '0' } })
}
