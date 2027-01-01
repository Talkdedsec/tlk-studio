import { tool } from './which'
import { execFile, execFileSync, spawn } from 'child_process'
/** "pid ppid …" satırlarından bir sürecin bütün alt süreçleri; en alttakiler önce. */
export const under = (out: string, root: number): number[] => {
  const kids = new Map<number, number[]>(); for (const l of out.split('\n')) { const [i, p] = l.trim().split(/\s+/).map(Number); if (i && i !== p) kids.set(p, [...(kids.get(p) ?? []), i]) }
  const got: number[] = [], go = (i: number) => { for (const k of kids.get(i) ?? []) if (!got.includes(k) && k !== root) { got.push(k); go(k) } }; go(root); return got.reverse()
}
/** Süreci altındakilerle birlikte kapatır. */
export const endTree = (pid: number, fail: () => void) => {
  if (process.platform === 'win32') return void spawn(tool('taskkill'), ['/pid', String(pid), '/t', '/f'], { windowsHide: true }).on('error', fail)
  let l: number[] = []; try { l = under(execFileSync('ps', ['-axo', 'pid=,ppid='], { encoding: 'utf8', timeout: 3000 }), pid) } catch { /* ps yoksa yalnız kendisi */ }
  for (const i of [...l, pid]) try { process.kill(i, 'SIGTERM') } catch { /* zaten kapanmış */ }
}
/** Bütün süreçler: numara, üst süreç, bellek (bayt). */
export const table = () => new Promise<string>((ok) => {
  if (process.platform === 'win32') return void execFile(tool('powershell'), ['-NoProfile', '-NonInteractive', '-Command', 'Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,WorkingSetSize | % { "$($_.ProcessId) $($_.ParentProcessId) $($_.WorkingSetSize)" }'], { windowsHide: true, timeout: 15e3, maxBuffer: 4e6 }, (_e, o) => ok(o ?? ''))
  execFile('ps', ['-axo', 'pid=,ppid=,rss='], { timeout: 5000, maxBuffer: 4e6 }, (_e, o) => ok(kilo(o ?? '')))
})
/** ps belleği KB verir. */
export const kilo = (out: string) => out.split('\n').map((l) => l.trim().split(/\s+/)).filter((x) => x.length === 3).map(([i, p, k]) => `${i} ${p} ${+k * 1024}`).join('\n')
