import { app, net } from 'electron'
import { spawn, type ChildProcess } from 'child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { join } from 'path'
import { id } from '@shared/canvas'
import { tool, which } from './which'
import { put } from './disk'
import { isRemote, place, quote, spawnRemote } from './place'
// Akışın komut ve web adımları. İzin verilen komutlar kasada değil program verisinde durur: tuvali ya da terminal dosyasını değiştiren bir ajan kendine izin açamaz.
const file = () => join(app.getPath('userData'), 'izinli-komutlar.json')
const allowed = (): string[] => { try { const l = JSON.parse(readFileSync(file(), 'utf8')); return Array.isArray(l) ? l : [] } catch { return [] } }
const keyOf = (cwd: string, cmd: string) => `${cwd}\n${cmd}`
export const trusted = (cwd: string, cmd: string) => allowed().includes(keyOf(cwd, cmd))
export const trust = (cwd: string, cmd: string) => { if (!trusted(cwd, cmd)) put(file(), JSON.stringify([...allowed(), keyOf(cwd, cmd)], null, 1)) }
/** Sorulmadan çalışan komutlar; clear hepsinin iznini geri alır. */
export const list = (clear?: boolean) => { if (clear) rmSync(file(), { force: true }); return allowed().map((x) => ({ cwd: x.slice(0, x.indexOf('\n')), cmd: x.slice(x.indexOf('\n') + 1) })) }

const MAX = 12000, LIMIT = 10 * 60e3
const end = (c: ChildProcess) => { if (!c.pid) return; if (process.platform === 'win32') spawn(tool('taskkill'), ['/pid', String(c.pid), '/T', '/F'], { windowsHide: true }); else try { process.kill(-c.pid, 'SIGKILL') } catch { c.kill('SIGKILL') } }
/** Sunucuda çalışan komut: önceki adımın metni ilk satırda gelir; bağlantı kapanınca (durdur, süre dolması) komut da kapanır. */
const FAR = (cmd: string) => `f=$(mktemp); IFS= read -r l; printf %s "$l" | base64 -d > "$f"; exec 3<&0; export ATOLYE_GELEN="$f" NO_COLOR=1; sh -c ${quote(cmd)} </dev/null 3<&- & k=$!; ( exec >/dev/null 2>&1; cat <&3; pkill -TERM -P $k; kill -TERM $k ) & w=$!; exec 3<&-; wait $k; c=$?; { kill $w; wait $w; } 2>/dev/null; rm -f "$f"; exit $c`
export interface Run { done: Promise<{ code: number | null; out: string; late: boolean }>; stop: () => void }
/** Sabit komutu çalıştırır. Önceki adımın metni komuta karışmaz; ATOLYE_GELEN değişkenindeki dosyada durur. */
export const run = (cwd: string, cmd: string, text: string, limit = LIMIT): Run => {
  const far = isRemote(cwd); if (!far && !existsSync(cwd)) throw new Error('Çalışma klasörü bulunamadı')
  const given = join(app.getPath('temp'), `tlkstudio-gelen-${id()}.txt`); if (!far) writeFileSync(given, text)
  const win = process.platform === 'win32', sh = win ? which('pwsh.exe') ?? which('powershell.exe') ?? 'powershell.exe' : '/bin/sh'
  const env = { ...process.env, ATOLYE_GELEN: given, NO_COLOR: '1' }
  const c = far ? spawnRemote(place(cwd), ['sh', '-c', FAR(cmd)]) : spawn(sh, win ? ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; ${cmd}\n; if ($null -ne $LASTEXITCODE) { exit $LASTEXITCODE } elseif (-not $?) { exit 1 }`] : ['-c', cmd], { cwd, env, windowsHide: true, detached: !win, stdio: ['ignore', 'pipe', 'pipe'] })
  if (far) { c.stdin!.on('error', () => {}); c.stdin!.write(Buffer.from(text).toString('base64') + '\n') }
  let out = '', late = false
  const add = (d: string) => { out = (out + d).slice(-MAX * 2) }
  c.stdout!.setEncoding('utf8').on('data', add); c.stderr!.setEncoding('utf8').on('data', add)
  // Komut bittiği halde arkada bıraktığı süreç çıktıyı açık tutarsa sonsuza kadar beklenmez.
  const cut = (ms: number) => setTimeout(() => { c.stdout!.destroy(); c.stderr!.destroy() }, ms)
  c.once('exit', () => cut(3000)); const stop = () => { if (far) c.stdin!.destroy(); setTimeout(() => end(c), far ? 1200 : 0); cut(far ? 2500 : 1500) }
  const t = setTimeout(() => { late = true; stop() }, limit)
  const done = new Promise<{ code: number | null; out: string; late: boolean }>((ok, no) => { c.once('error', no); c.once('close', (code) => ok({ code, out: out.replace(/\x1b\[[\d;?]*[A-Za-z]/g, '').trim().slice(-MAX), late })) }).finally(() => { clearTimeout(t); rmSync(given, { force: true }) })
  return { done, stop }
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
export const plain = (html: string) => html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript|svg|template|head)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr|\/section|\/article)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ')
  .replace(/&(#x?[\da-f]+|\w+);/gi, (m, e: string) => { if (e[0] !== '#') return ENT[e.toLowerCase()] ?? m; const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' ' }).replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
/** Sayfayı oturum bilgisi göndermeden okur; yalnız düz metnini döndürür. */
export const page = async (url: string, stop: AbortSignal) => {
  if (!/^https?:\/\//i.test(url)) throw new Error('Yalnız web adresi okunabilir')
  const r = await net.fetch(url, { signal: AbortSignal.any([stop, AbortSignal.timeout(30000)]), credentials: 'omit' })
  if (!r.ok) throw new Error(`Sayfa açılamadı (${r.status})`)
  const kind = r.headers.get('content-type') ?? ''; if (kind && !/text|json|xml/.test(kind)) throw new Error('Sayfanın içeriği metin değil')
  const read = r.body?.getReader(), parts: Uint8Array[] = []; let n = 0
  while (read && n < 3e6) { const { done, value } = await read.read(); if (done) break; parts.push(value); n += value.length }
  void read?.cancel().catch(() => {})
  const raw = Buffer.concat(parts).toString('utf8'); return (/html/.test(kind) || /^\s*</.test(raw) ? plain(raw) : raw.trim()).slice(0, MAX)
}
