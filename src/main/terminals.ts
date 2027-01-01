import * as pty from 'node-pty'
import { existsSync } from 'fs'
import { which } from './which'
import { emit } from './bus'
import { isRemote, place, remoteShell, sshArgs } from './place'
const MAX = 200_000
const open_ = new Map<string, { id: string; p: pty.IPty; back: string }>()
const shellPath = () => (process.platform === 'win32' ? which('pwsh.exe') ?? which('powershell.exe') ?? 'cmd.exe' : process.env.SHELL ?? '/bin/sh')
export const open = (id: string, cwd: string, cols: number, rows: number, more: { env?: Record<string, string>; run?: string; wait?: string } = {}) => {
  const h = open_.get(id)
  if (h) { h.p.resize(Math.max(2, cols), Math.max(1, rows)); return { back: h.back } }
  const far = isRemote(cwd), sh = far ? which('ssh.exe') ?? 'ssh' : shellPath()
  const p = pty.spawn(sh, far ? sshArgs(place(cwd), remoteShell(place(cwd), more.run), true) : /pwsh|powershell/i.test(sh) ? ['-NoLogo', ...(more.run ? ['-NoExit', '-Command', more.run] : [])] : more.run ? (/cmd/i.test(sh) ? ['/k', more.run] : ['-c', `${more.run}; exec "\${SHELL:-/bin/sh}"`]) : [], { name: 'xterm-256color', cols: Math.max(2, cols), rows: Math.max(1, rows), cwd: !far && existsSync(cwd) ? cwd : undefined, env: { ...process.env, ...more.env } as Record<string, string> })
  const t = { id, p, back: '' }; open_.set(id, t)
  p.onData((d) => { t.back = (t.back + d).slice(-MAX); emit({ type: 'term', id: t.id, data: d }) })
  p.onExit(() => { if (open_.get(t.id) === t) { open_.delete(t.id); emit({ type: 'termExit', id: t.id }) } })
  return { back: '', wait: more.wait }
}
export const back = (id: string) => open_.get(id)?.back ?? ''
export const write = (id: string, d: string) => open_.get(id)?.p.write(d)
export const resize = (id: string, c: number, r: number) => { try { open_.get(id)?.p.resize(Math.max(2, c), Math.max(1, r)) } catch { /* kapanmakta olan kabuk */ } }
export const kill = (id: string) => { const t = open_.get(id); open_.delete(id); t?.p.kill() }
/** Terminalin adı ya da yeri değişince çalışan kabuk yeni yola geçer. */
export const moved = (from: string, to: string) => { for (const [k, t] of [...open_]) { const [, dir, no] = /^dock:(.*)(:\d+)$/.exec(k) ?? [], p = no ? dir : k; if (p !== from && !p.startsWith(from + '/')) continue; const q = to + p.slice(from.length); open_.delete(k); t.id = no ? `dock:${q}${no}` : q; open_.get(t.id)?.p.kill(); open_.set(t.id, t) } }
export const killIn = (path: string) => { for (const k of [...open_.keys()]) if (k === path || k.startsWith(path + '/')) { kill(k); emit({ type: 'termExit', id: k, gone: true }) } }
export const killAll = () => { for (const id of [...open_.keys()]) kill(id) }
