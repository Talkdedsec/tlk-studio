import { app } from 'electron'
import { execFile } from 'child_process'
import { createHash } from 'crypto'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'fs'
import { homedir } from 'os'
import { dirname, join, parse, resolve } from 'path'
import type { TurnUndo } from '@shared/types'
import { root } from './vault'
import { isRemote } from './place'
import { addAll } from './git'
import { tool } from './which'
import { low, put } from './disk'

const store = (cwd: string) => join(app.getPath('userData'), 'checkpoints', createHash('sha1').update(low(cwd)).digest('hex').slice(0, 16))
const git = (cwd: string, args: string[], ms = 20000, buf = false) =>
  new Promise<string>((ok, no) =>
    execFile(tool('git'), ['--git-dir', store(cwd), '--work-tree', cwd, '-c', 'core.autocrlf=false', '-c', 'core.longpaths=true', '-c', 'core.quotepath=false', '-c', 'core.fsmonitor=false', ...args],
      { cwd, timeout: ms, maxBuffer: 64e6, windowsHide: true, encoding: buf ? 'latin1' : 'utf8' }, (e, o) => (e ? no(new Error('Değişiklik kaydı okunamadı', { cause: e })) : ok(String(o)))))

/** Kasa, ev klasörü, disk kökü ve kullanıcı ana klasörlerinde kopya alınmaz. */
const allowed = (cwd: string) => {
  if (isRemote(cwd)) return false
  const c = resolve(cwd).toLowerCase(), h = homedir().toLowerCase()
  const no = [h, resolve(root()).toLowerCase(), ...['desktop', 'documents', 'downloads', 'onedrive'].map((d) => join(h, d))]
  return c !== parse(c).root && !no.includes(c) && !h.startsWith(c)
}
const locks = new Map<string, Promise<unknown>>()
const serial = <T>(k: string, f: () => Promise<T>): Promise<T> => {
  const p = (locks.get(k) ?? Promise.resolve()).catch(() => {}).then(f)
  locks.set(k, p.catch(() => {})); return p
}

export const snapshot = (cwd: string): Promise<string | null> => {
  if (!allowed(cwd)) return Promise.resolve(null)
  return serial(cwd, async () => {
    try {
      const s = store(cwd)
      if (!existsSync(join(s, 'HEAD'))) {
        mkdirSync(s, { recursive: true }); await git(cwd, ['init', '-q'])
        mkdirSync(join(s, 'info'), { recursive: true })
        writeFileSync(join(s, 'info', 'exclude'), 'node_modules/\n.next/\n.venv/\ntarget/\n__pycache__/\n.env*\n*.pem\n*.key\n')
      }
      // Yarıda kesilen kayıttan kalan kilit; işler sırayla yürüdüğü için şu an kimse kullanmıyor.
      rmSync(join(s, 'index.lock'), { force: true })
      await addAll((a) => git(cwd, a), cwd, ['--ignore-errors'])
      return (await git(cwd, ['write-tree'])).trim()
    } catch { return null }
  })
}
export const compare = async (cwd: string, before: string, after: string): Promise<TurnUndo | undefined> => {
  if (before === after) return
  const out = await git(cwd, ['diff', '--numstat', '--no-renames', '-z', before, after]).catch(() => '')
  const files = out.split('\0').filter(Boolean).map((l) => { const [a, d, ...p] = l.split('\t'); return { path: p.join('\t'), add: +a || 0, del: +d || 0 } })
  return files.length ? { before, after, files } : undefined
}
export const diff = (cwd: string, u: TurnUndo, file: string) => git(cwd, ['diff', '--no-renames', '--no-ext-diff', u.before, u.after, '--', file])

const blob = (cwd: string, tree: string, f: string) => git(cwd, ['ls-tree', tree, '--', f]).then((s) => s.split(/\s+/)[2] ?? '')
/** Turun dosyalarını (ya da yalnız birini) önceki haline, geri alınmışsa sonraki haline döndürür. O zamandan beri değişen dosyaya dokunmaz. */
export const revert = async (cwd: string, u: TurnUndo, only?: string) => {
  const now = await snapshot(cwd)
  if (!now) throw new Error('Bu klasörde geri alma kullanılamıyor')
  const all = u.files.filter((x) => !only || x.path === only), back = all.some((x) => !x.undone), [from, to] = back ? [u.after, u.before] : [u.before, u.after]
  const kept: string[] = []
  for (const x of all) {
    const { path } = x
    if (!!x.undone === back) continue
    if ((await blob(cwd, now, path)) !== (await blob(cwd, from, path))) { kept.push(path); continue }
    const want = await blob(cwd, to, path), f = resolve(cwd, path)
    if (!want) { rmSync(f, { force: true }); x.undone = back; continue }
    mkdirSync(dirname(f), { recursive: true })
    put(f, Buffer.from(await git(cwd, ['cat-file', 'blob', want], 20000, true), 'latin1')); x.undone = back
  }
  u.undone = u.files.every((x) => x.undone)
  return { kept, back }
}
