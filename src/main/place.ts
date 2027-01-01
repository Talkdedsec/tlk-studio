import { tool } from './which'
import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
/** Çalışma yeri: bu bilgisayarda bir klasör ya da ssh://kullanıcı@sunucu[:port]/yol */
export interface Place { path: string; host?: string; port?: string }
export const isRemote = (cwd: string) => cwd.startsWith('ssh://')
export const place = (cwd: string): Place => {
  if (!isRemote(cwd)) return { path: cwd }
  const m = /^ssh:\/\/((?:[A-Za-z0-9._][\w.-]*@)?[A-Za-z0-9][\w.-]*)(?::(\d{1,5}))?(\/.*)$/.exec(cwd)
  if (!m || /[\0\r\n]/.test(cwd)) throw new Error('Uzak klasör ssh://kullanıcı@sunucu/yol biçiminde olmalı')
  return { host: m[1], port: m[2], path: m[3].startsWith('/~') ? m[3].slice(1) : m[3] }
}
/** Uzak bağlantının ham hatasını ne yapılacağını söyleyen cümleye çevirir; tanınmayan hata olduğu gibi kalır. */
export const explain = (p: Place, err: string): string => {
  const e = err.trim(), last = e.split('\n').at(-1)?.trim() ?? ''; if (!p.host || !e) return e
  if (/host key verification failed/i.test(e)) return `Sunucunun kimliği henüz onaylanmamış. Bir terminalde ssh ${p.host} yazıp anahtarını onayla, sonra yeniden dene.`
  if (/permission denied/i.test(e) && /publickey|password|keyboard/i.test(e)) return `${p.host} girişi kabul etmedi. Bu bilgisayardan SSH anahtarıyla, şifre sorulmadan girilebilmeli.`
  if (/connection refused|timed out|could not resolve|no route to host|network is unreachable|connection (closed|reset)/i.test(e)) return `Sunucuya bağlanılamadı: ${last}`
  if (/cd: .*(no such file|not a directory)/i.test(e)) return `Sunucuda bu klasör yok: ${p.path}`
  const no = /(?:exec|line \d+|sh|bash|zsh): (?:command not found: )?([\w.-]+): (?:command )?not found|command not found: ([\w.-]+)/i.exec(e); if (no) return `Sunucuda ${no[1] ?? no[2]} kurulu değil`
  return e
}
export const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`
const dir = (p: string) => (p === '~' ? '~' : p.startsWith('~/') ? '~/' + quote(p.slice(2)) : quote(p))
/** Uzakta, kullanıcının kendi giriş kabuğuyla çalıştırılacak tek satır. */
export const remoteLine = (p: Place, argv: string[]) => `cd ${dir(p.path)} && exec "\${SHELL:-sh}" -lc ${quote('exec ' + argv.map(quote).join(' '))}`
export const sshArgs = (p: Place, line: string, tty = false, more: string[] = []) => [tty ? '-t' : '-T', ...(tty ? [] : ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=20']), '-o', 'ServerAliveInterval=30', ...more, ...(p.port ? ['-p', p.port] : []), '--', p.host!, line]
export const cdLine = (path: string) => `cd ${dir(path)}`
/** Uzakta etkileşimli kabuk; run verilirse önce o çalışır, kabuk açık kalır. */
export const remoteShell = (p: Place, run?: string) => `cd ${dir(p.path)} && exec "\${SHELL:-sh}" -l${run ? `c ${quote(`${run}; exec "\${SHELL:-sh}" -l`)}` : ''}`
export const spawnRemote = (p: Place, argv: string[]): ChildProcessWithoutNullStreams => spawn(tool('ssh'), sshArgs(p, remoteLine(p, argv)), { windowsHide: true })
