import { execFile } from 'child_process'
import { existsSync } from 'fs'
import { homedir } from 'os'
import { delimiter, join } from 'path'
/** reg.exe çıktısındaki Path değerini klasörlere ayırır; %DEĞİŞKEN% yerleri doldurulur. */
export const pathsOf = (out: string, env: NodeJS.ProcessEnv = process.env): string[] => (/^\s*Path\s+REG_(?:EXPAND_)?SZ\s+(.*)$/im.exec(out)?.[1] ?? '').trim().split(';').map((x) => x.trim().replace(/^"|"$/g, '').replace(/%([^%]+)%/g, (all, k: string) => env[Object.keys(env).find((e) => e.toLowerCase() === k.toLowerCase()) ?? ''] ?? all)).filter(Boolean)
/** Giriş kabuğunun yazdığı yol; kabuğun açılışta bastığı başka yazılar atılır. */
export const shellPaths = (out: string): string[] => (/__TLK__(.*?)__TLK__/s.exec(out)?.[1] ?? '').trim().split(':').filter((x) => x.startsWith('/'))
const reg = (key: string) => new Promise<string>((ok) => execFile(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'reg.exe'), ['query', key, '/v', 'Path'], { windowsHide: true, timeout: 5000 }, (_, out) => ok(String(out ?? ''))))
const shell = () => new Promise<string>((ok) => { const c = execFile(process.env.SHELL || '/bin/sh', ['-ilc', 'command printenv PATH | sed "s/^/__TLK__/;s/$/__TLK__/"'], { timeout: 5000, env: { ...process.env, DISABLE_AUTO_UPDATE: 'true' } }, (_, out) => ok(String(out ?? ''))); c.stdin?.end() })
/** Kurulum araçlarının Mac ve Linux'ta kullandığı yerler. */
const USUAL = () => [join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin', '/home/linuxbrew/.linuxbrew/bin', join(homedir(), '.opencode/bin'), join(homedir(), '.npm-global/bin'), join(homedir(), '.bun/bin')]
/** Kurulu programlar yeniden başlatmadan bulunsun: Windows'ta güncel Path, Mac ve Linux'ta giriş kabuğunun yolu eklenir (masaüstünden açılan program orada kısa bir yolla başlar). */
export const freshPath = async () => {
  if (process.env.ATOLYE_YOL === 'sabit') return // boş bilgisayar denemesi
  const win = process.platform === 'win32', same = (x: string) => { const y = x.replace(/[\\/]+$/, ''); return win ? y.toLowerCase() : y }
  const now = (process.env.PATH ?? '').split(delimiter), had = new Set(now.map(same))
  const all = win ? (await Promise.all([reg('HKCU\\Environment'), reg('HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment')])).flatMap((x) => pathsOf(x)) : [...shellPaths(await shell()), ...USUAL()]
  const more = all.filter((d) => { const k = same(d); if (had.has(k) || !existsSync(d)) return false; had.add(k); return true })
  // Mac ve Linux'ta kullanıcının kendi sırası öne geçer: eski sistem sürümü yerine onun kurduğu çalışır.
  if (more.length) process.env.PATH = (win ? [...now, ...more] : [...more, ...now]).join(delimiter)
}
