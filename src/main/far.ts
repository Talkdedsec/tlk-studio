import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import { createHash, randomBytes, randomInt } from 'crypto'
import { posix } from 'path'
import type { FileRow } from '@shared/types'
import { fold } from '@shared/canvas'
import { type Place, cdLine, explain, quote, sshArgs } from './place'
import { tool } from './which'
import { KEYS, offOf, OLD_GIT, PROBE } from './git'
import { HEAVY, SECRET } from './vault'
// Uzak sunucu: sunucu başına tek ssh bağlantısı açık kalır; dosya işleri oradaki kabuğa yazılır, program araçları aynı bağlantıdan geri yönlendirilir.
interface Line { run: (script: string, ms?: number) => Promise<{ code: number; out: Buffer }>; port: number; home: string; end: () => void }
let local = 0
/** Program araçlarının bu bilgisayardaki kapısı. */
export const setDoor = (port: number) => { local = port }
const doors = new Set<number>()
/** Sunucu tarafında açılmış kapılar; araç sunucusu yalnız bunlardan gelen adresi tanır. */
export const isDoor = (host = '') => { const m = /^127\.0\.0\.1:(\d+)$/.exec(host); return !!m && doors.has(+m[1]) }
const keyOf = (p: Place) => `${p.host}:${p.port ?? ''}`
const lines = new Map<string, Promise<Line>>(), held = new Map<string, Set<string>>(), idle = new Map<string, NodeJS.Timeout>()
class Taken extends Error {}
const dial = (p: Place, door: number, gone: () => void) => new Promise<Line>((ok, no) => {
  const c: ChildProcessWithoutNullStreams = spawn(tool('ssh'), sshArgs(p, 'exec sh', false, door ? ['-o', 'ExitOnForwardFailure=yes', '-R', `127.0.0.1:${door}:127.0.0.1:${local}`] : []), { windowsHide: true })
  const mark = 'TLK' + randomBytes(9).toString('hex'), wait: { ok: (r: { code: number; out: Buffer }) => void; no: (e: Error) => void }[] = []
  let err = '', parts: Buffer[] = [], up = false, over = false
  const end = () => { if (over) return; over = true; doors.delete(door); clearTimeout(slow); c.stdin.destroy(); c.kill() }
  const fall = (e?: Error) => { const was = over; end(); if (was && !e) { /* bilerek kapatıldı */ } const why = e ?? new Error(explain(p, err) || 'Sunucu bağlantısı kapandı'); if (!up) no(/forwarding failed/i.test(err) ? new Taken(why.message) : why); for (const w of wait.splice(0)) w.no(why); if (up && !was) gone() }
  const slow = setTimeout(() => fall(new Error(`Sunucuya bağlanılamadı: ${p.host} cevap vermedi`)), 25000)
  c.on('error', (e) => fall(e)); c.on('exit', () => setTimeout(() => fall(), 100)); c.stdin.on('error', () => {}); c.stderr.on('data', (d) => (err = (err + d).slice(-1500)))
  const tail = Buffer.from(`\n${mark}\n`)
  c.stdout.on('data', (d: Buffer) => {
    parts.push(d); if (!d.includes(10)) return
    let b = Buffer.concat(parts); for (let i; (i = b.indexOf(tail)) >= 0; b = b.subarray(i + tail.length)) {
      const all = Buffer.from(b.subarray(0, i).toString('latin1').split('\n').at(-1)!, 'base64'), n = all.lastIndexOf(10); wait.shift()?.ok({ code: +all.subarray(n + 1).toString() || 0, out: all.subarray(0, n) })
    }
    parts = b.length ? [b] : []
  })
  const run: Line['run'] = (script, ms = 30000) => new Promise((yes, nope) => {
    if (over) return nope(new Error('Sunucu bağlantısı kapandı'))
    const t = setTimeout(() => fall(new Error('Sunucu zamanında cevap vermedi')), ms)
    wait.push({ ok: (r) => { clearTimeout(t); yes(r) }, no: (e) => { clearTimeout(t); nope(e) } })
    c.stdin.write(`{ (\n${script}\n) </dev/null; printf '\\n%s' "$?"; } 2>/dev/null | base64 | tr -d '\\n'; printf '\\n${mark}\\n'\n`)
  })
  run(`printf %s "$HOME"`).then((r) => { up = true; clearTimeout(slow); if (door) doors.add(door); ok({ run, port: door, home: r.out.toString(), end }) }, () => {})
})
const rest = (k: string) => { clearTimeout(idle.get(k)); if (held.get(k)?.size) return; idle.set(k, setTimeout(() => { if (held.get(k)?.size) return; const l = lines.get(k); lines.delete(k); void l?.then((x) => x.end(), () => {}) }, 180000)) }
const open = (p: Place, want = 0): Promise<Line> => {
  const k = keyOf(p), made = (async () => {
    // Bağlantı koparsa çalışan sohbetler araçlarını aynı kapıdan geri bulsun diye önce eski kapı istenir.
    const gone = (port: number) => { if (lines.get(k) === made) lines.delete(k); if (held.get(k)?.size) setTimeout(() => { if (held.get(k)?.size && !lines.has(k)) void open(p, port).catch(() => {}) }, 4000) }
    if (local) for (let i = 0; i < 3; i++) { const door = (i === 0 && want) || randomInt(20000, 60000); try { return await dial(p, door, () => gone(door)) } catch (e) { if (!(e instanceof Taken)) throw e } }
    // Sunucu yönlendirmeye izin vermiyorsa dosyalar yine çalışır, yalnız program araçları olmaz.
    return dial(p, 0, () => gone(0))
  })()
  lines.set(k, made); made.catch(() => { if (lines.get(k) === made) lines.delete(k) }); return made
}
const line = (p: Place) => { const k = keyOf(p); rest(k); return lines.get(k) ?? open(p) }
export const closeAll = () => { for (const l of lines.values()) void l.then((x) => x.end(), () => {}); lines.clear(); held.clear(); for (const t of idle.values()) clearTimeout(t) }

export interface Reach { url: string; headers: Record<string, string>; /** Claude'un okuyacağı ayar dosyası; anahtar komut satırında görünmez. */ file: string; free: () => void }
/** Uzaktaki sohbet için program araçlarına giden yol; sunucu izin vermiyorsa null. */
export const reach = async (p: Place, who: string, headers: Record<string, string>): Promise<Reach | null> => {
  const l = await line(p); if (!l.port || !l.home.startsWith('/')) return null
  const url = `http://127.0.0.1:${l.port}/mcp`, file = `${l.home.replace(/\/$/, '')}/.tlk-studio/${createHash('sha1').update(who).digest('hex').slice(0, 12)}.json`
  const r = await l.run(`umask 077; mkdir -p ${quote(posix.dirname(file))} && printf %s ${quote(JSON.stringify({ mcpServers: { tlkstudio: { type: 'http', url, headers } } }))} > ${quote(file)}`); if (r.code) return null
  const k = keyOf(p), me = randomBytes(6).toString('hex'); held.set(k, (held.get(k) ?? new Set()).add(me)); clearTimeout(idle.get(k))
  return { url, headers, file, free: () => { held.get(k)?.delete(me); void lines.get(k)?.then((x) => x.run(`rm -f ${quote(file)}`)).catch(() => {}); rest(k) } }
}

// --- dosyalar
const OUT = 'Bu dosya çalışma klasörünün dışında'
const safe = (raw: string) => {
  const p = posix.normalize(raw || '.').replace(/(.)\/+$/, '$1'), l = p.split('/')
  if (/[\0\r\n]/.test(p) || l.includes('..')) throw new Error(OUT)
  if (l.some((x) => SECRET.test(x) || x === '.git' || x === '.atolye')) throw new Error('Anahtar ya da şifre taşıyabilecek dosyalar gösterilmez')
  return p
}
/** Klasöre girer, yolu denetler: dışarı çıkan yol da kısayolla dışarı götüren klasör de reddedilir. Sonuç $p. */
const enter = (p: Place, f: string) => `${cdLine(p.path)} || exit 41
b=$(pwd -P); p=${quote(f)}
case "$p" in "$b") p=.;; "$b"/*) p="\${p#"$b"/}";; /*) exit 42;; esac
d=$(dirname -- "$p"); r=$(cd -P -- "./$d" && pwd -P) || exit 44
w="$b"; [ "$d" = . ] || w="\${b%/}/$d"; [ "$r" = "$w" ] || exit 42
[ -L "./$p" ] && exit 42`
const say = (p: Place, code: number) => new Error(({ 41: `Sunucuda bu klasör yok: ${p.path}`, 42: OUT, 43: 'Bu bir klasör değil', 44: 'Bu dosya artık yok', 45: 'Dosya burada açılamayacak kadar büyük (sınır 24 MB)', 46: 'Dosya bu arada değişmiş, kaydedilmedi. Yeniden aç.', 47: 'Dosya sunucuya yazılamadı', 48: OLD_GIT } as Record<number, string>)[code] ?? 'Sunucu bu işi yapamadı')
const ask = async (p: Place, script: string, ms?: number) => { const r = await (await line(p)).run(script, ms); if (r.code) throw say(p, r.code); return r.out }
const cut = (b: Buffer) => b.toString('utf8').split('\0').filter(Boolean)
const byName = (x: FileRow, y: FileRow) => +y.dir - +x.dir || x.name.localeCompare(y.name, 'tr', { numeric: true })
export const list = async (p: Place, dir: string): Promise<FileRow[]> => {
  const [at, ...l] = cut(await ask(p, `${enter(p, safe(dir))}
cd -- "./$p" || exit 43
printf '%s\\0' "$p"
for e in * .[!.]* ..?*; do [ -L "$e" ] && continue; if [ -d "$e" ]; then printf 'd%s\\0' "$e"; elif [ -e "$e" ]; then printf 'f%s\\0' "$e"; fi; done; exit 0`))
  return l.map((x) => ({ name: x.slice(1), path: at === '.' ? x.slice(1) : `${at}/${x.slice(1)}`, dir: x[0] === 'd' })).filter((e) => e.name !== '.atolye' && !HEAVY.has(e.name) && !SECRET.test(e.name)).sort(byName).slice(0, 2000)
}
/** Sürüm, içeriğin sağlamasıdır: sunucunun saati ve dosya zamanı güvenilir olmayabilir. */
export const read = async (p: Place, f: string, since?: number): Promise<{ path: string; mtime: number; body?: Buffer }> => {
  const b = await ask(p, `${enter(p, safe(f))}
[ -f "./$p" ] || exit 44
[ "$(wc -c < "./$p")" -le 24000000 ] || exit 45
set -- $(cksum < "./$p"); printf '%s\\0%s\\0' "$p" "$1"; [ "$1" = ${quote(String(since ?? ''))} ] && exit 0; cat "./$p"`, 90000)
  const i = b.indexOf(0), j = b.indexOf(0, i + 1), mtime = +b.subarray(i + 1, j).toString(); return { path: b.subarray(0, i).toString(), mtime, ...(mtime === since ? {} : { body: b.subarray(j + 1) }) }
}
export const write = async (p: Place, f: string, body: Buffer, mtime: number) => +(await ask(p, `${enter(p, safe(f))}
[ -f "./$p" ] || exit 44
set -- $(cksum < "./$p"); [ "$1" = ${quote(String(mtime))} ] || exit 46
t="./$p.tlk-$$"; cp -p "./$p" "$t" || exit 47
{ printf %s ${quote(body.toString('base64'))} | base64 -d > "$t" && [ "$(wc -c < "$t")" -eq ${body.length} ] && mv -f "$t" "./$p"; } || { rm -f "$t"; exit 47; }
set -- $(cksum < "./$p"); printf %s "$1"`, 90000)).toString()
/** Verilenlerden gerçekten dosya olanlar; olmayan sessizce atlanır. */
export const real = async (p: Place, l: string[]): Promise<string[]> => {
  const ok = l.flatMap((x) => { try { return [safe(x)] } catch { return [] } }); if (!ok.length) return []
  return cut(await ask(p, ok.map((x) => `( ${enter(p, x)}\n[ -f "./$p" ] && printf '%s\\0' "$p" )`).join('\n') + '\nexit 0'))
}
/** Çalışma klasörünün sunucudaki tam yolu. */
export const where = async (p: Place) => (await ask(p, `${cdLine(p.path)} || exit 41; printf %s "$(pwd -P)"`)).toString()
const seen = new Map<string, { at: number; rows: FileRow[] }>()
export const match = async (p: Place, q: string): Promise<FileRow[]> => {
  const k = keyOf(p) + p.path; let s = seen.get(k)
  if (!s || Date.now() - s.at > 20000) {
    const skip = `\\( -name '.?*' ${[...HEAVY].map((x) => `-o -name ${quote(x)}`).join(' ')} \\) -prune -o`
    const [d, f] = (await ask(p, `${cdLine(p.path)} || exit 41\nfind . ${skip} -type d -print | head -n 6000; printf '\\0'; find . ${skip} -type f -print | head -n 20000; exit 0`)).toString('utf8').split('\0')
    const rows = (t: string, dir: boolean) => t.split('\n').filter((x) => x.startsWith('./')).map((x) => ({ name: x.split('/').at(-1)!, path: x.slice(2), dir })).filter((x) => !SECRET.test(x.name))
    s = { at: Date.now(), rows: [...rows(d, true), ...rows(f ?? '', false)] }; seen.set(k, s)
  }
  const w = fold(q); return s.rows.filter((e) => fold(w.includes('/') ? e.path : e.name).includes(w)).sort((x, y) => x.path.length - y.path.length).slice(0, 8)
}
/** Sunucudaki git; projenin kendi ayarındaki komutlar burada da kapatılır. */
const git = async (p: Place, script: string, top = '') => {
  const off = offOf((await ask(p, `${cdLine(p.path)} || exit 41\n${top}\n[ "$(${Object.entries(PROBE).map(([k, v]) => `${k}=${v}`).join(' ')} git config tlk.deneme)" = evet ] || { command -v git >/dev/null && exit 48; exit 0; }\ngit config --show-scope --null --get-regexp ${quote(KEYS)}; [ $? -le 1 ] || exit 48; exit 0`)), {}, '/dev/null')
  return (await ask(p, `${cdLine(p.path)} || exit 41\n${top}\n${Object.entries(off).map(([k, v]) => `export ${k}=${quote(v)}`).join('\n')}\n${script}\nexit 0`)).toString('utf8')
}
export const status = (p: Place) => git(p, 'git -c core.quotepath=false status --porcelain --no-renames --ignore-submodules=dirty -z -uall -- .')
export const diff = (p: Place, f: string) => { const q = quote(f); return git(p, `if git ls-files --error-unmatch -- ${q} >/dev/null; then git -c core.quotepath=false diff --no-ext-diff --no-textconv --submodule=short --ignore-submodules=dirty HEAD -- ${q}; elif [ -f ${quote('./' + f)} ] && [ ! -L ${quote('./' + f)} ]; then head -c 2000000 ${quote('./' + f)} | LC_ALL=C sed 's/^/+/'; fi`, 't=$(git rev-parse --show-toplevel) || exit 0; cd "$t" || exit 0') }
