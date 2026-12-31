import { app, net } from 'electron'
import { execFile, spawn } from 'child_process'
import { createHash } from 'crypto'
import { accessSync, constants, createReadStream, createWriteStream, existsSync, mkdirSync, promises as fs, rmSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { once } from 'events'
import type { NewVersion } from '@shared/types'
import { emit } from './bus'
import * as chats from './chats'
import { PORTABLE } from './portable'
// Kendi kendine güncelleme: dosya yalnız projenin GitHub sayfasından iner, GitHub'ın bildirdiği sağlamayla karşılaştırılır.
const HOME = 'https://github.com/Talkdedsec/tlk-studio/'
/** Deneme betiği kendi örnek sürüm sayfasını verir; yalnız gizli deneme açılışında ve bu bilgisayardaki adresle geçer. */
const TRY = process.env.ATOLYE_GIZLI && /^http:\/\/127\.0\.0\.1:\d+\//.test(process.env.ATOLYE_SURUM ?? '') ? process.env.ATOLYE_SURUM : undefined
const FEED = TRY || 'https://api.github.com/repos/Talkdedsec/tlk-studio/releases/latest'
interface Asset { name: string; url: string; size: number; sha: string }
export const newer = (a: string, b: string) => { const x = a.split(/[.-]/).map(Number), y = b.split(/[.-]/).map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false }
/** Bu bilgisayara uyan dosyanın adı; elle kurulması gereken yerde boş. */
export const fileFor = (v: string, o: { platform: string; arch: string; appimage?: string }) => (o.platform === 'win32' ? `TLK-Studio-Setup-${v}.exe` : o.platform === 'darwin' ? `TLK-Studio-${v}-${o.arch}.dmg` : o.appimage && o.arch === 'x64' ? `TLK-Studio-${v}-x86_64.AppImage` : '')
const bundle = () => { const b = app.getPath('exe').split('/Contents/MacOS/')[0]; return b.endsWith('.app') ? b : '' }
const writable = (d: string) => { try { accessSync(d, constants.W_OK); return true } catch { return false } }
/** Program kendi yerine yazabiliyor mu? */
const place = () => (!app.isPackaged || PORTABLE ? false : process.platform === 'win32' ? true : process.platform === 'darwin' ? !!bundle() && !bundle().includes('/AppTranslocation/') && writable(dirname(bundle())) : !!process.env.APPIMAGE && writable(dirname(process.env.APPIMAGE)))
let ready: { v: string; a: Asset } | null = null
export const check = async (): Promise<NewVersion> => {
  const now = app.getVersion(), r = await net.fetch(FEED, { headers: { accept: 'application/vnd.github+json' } }); ready = null
  if (r.status === 404) return { now, none: true }
  if (!r.ok) throw new Error(`Sürüm bilgisi alınamadı (${r.status})`)
  const j = await r.json() as { tag_name?: string; html_url?: string; assets?: any[] }, last = String(j.tag_name ?? '').replace(/^v/, ''), url = String(j.html_url ?? '').startsWith(HOME) ? j.html_url : undefined
  if (!/^\d+\.\d+\.\d+$/.test(last) || !newer(last, now)) return { now, last: now }
  const name = fileFor(last, { platform: process.platform, arch: process.arch, appimage: process.env.APPIMAGE }), x = j.assets?.find((q) => q.name === name), from = TRY ? new URL(TRY).origin + '/' : `${HOME}releases/download/`
  const a: Asset | null = x && String(x.browser_download_url).startsWith(from) && /^sha256:[0-9a-f]{64}$/.test(x.digest ?? '') && x.size > 0 ? { name, url: x.browser_download_url, size: x.size, sha: x.digest.slice(7) } : null
  if (a && place()) ready = { v: last, a }
  return { now, last, url, ...(ready ? { size: a!.size } : {}) }
}
const dir = () => join(app.getPath('userData'), 'guncelleme')
/** Kurulan ya da yarım kalan dosyalar sonraki açılışta silinir. */
export const tidy = () => rmSync(dir(), { recursive: true, force: true })
const shaOf = async (f: string) => { const h = createHash('sha256'); for await (const b of createReadStream(f)) h.update(b as Buffer); return h.digest('hex') }
let stopper: AbortController | null = null
export const cancel = () => stopper?.abort()
const bring = async (a: Asset) => {
  mkdirSync(dir(), { recursive: true }); const to = join(dir(), a.name); if (existsSync(to) && (await shaOf(to)) === a.sha) return to
  stopper = new AbortController(); const tmp = to + '.iniyor', out = createWriteStream(tmp); let bad: Error | undefined; const stop = stopper; out.on('error', (e) => { bad = e; stop.abort() })
  try {
    const r = await net.fetch(a.url, { signal: stopper.signal }); if (!r.ok || !r.body) throw new Error(`İndirilemedi (${r.status})`)
    const rd = r.body.getReader(), h = createHash('sha256'); let n = 0, told = 0
    for (;;) { const { done, value } = await rd.read(); if (bad) throw bad; if (done) break; n += value.length; if (n > a.size) throw new Error('İnen dosya beklenenden büyük'); h.update(value); if (!out.write(value)) await once(out, 'drain'); if (Date.now() - told > 250) { told = Date.now(); emit({ type: 'update', got: n, size: a.size }) } }
    out.end(); await once(out, 'finish'); if (h.digest('hex') !== a.sha) throw new Error('İnen dosya sağlam değil, kurulmadı. Yeniden dene')
    await fs.rename(tmp, to); return to
  } catch (e) { out.destroy(); rmSync(tmp, { force: true }); if (bad) throw bad; if (stopper.signal.aborted) throw new Error('İndirme durduruldu'); throw e } finally { stopper = null }
}
const run = (c: string, a: string[]) => new Promise<string>((ok, no) => execFile(c, a, { timeout: 180000 }, (e, o, x) => (e ? no(new Error(String(x).trim().split('\n')[0] || e.message)) : ok(String(o)))))
const quote = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`
const away = (c: string, a: string[]) => new Promise<void>((ok, no) => { const p = spawn(c, a, { detached: true, stdio: 'ignore' }); p.once('error', no); p.once('spawn', () => { p.unref(); ok() }) })
let going = false
/** İndirir, denetler, kurar ve programı yeniden açar. */
export const install = async () => {
  if (going) throw new Error('Güncelleme sürüyor'); if (!ready) throw new Error('Önce güncellemeleri denetle')
  const idle = () => { if (chats.working().length) throw new Error('Önce çalışan sohbetlerin bitmesini bekle ya da onları durdur') }; idle(); going = true
  try {
    const { a } = ready, f = await bring(a); idle(); emit({ type: 'update', got: a.size, size: a.size })
    if (process.platform === 'win32') {
      // Kullanıcının kendi klasöründeki kurulum sessiz yenilenir; herkes için kurulmuşsa Windows izin sorar, kurulum penceresi görünür.
      const mine = app.getPath('exe').toLowerCase().startsWith(join(app.getPath('home'), 'AppData').toLowerCase()) || !!TRY
      await away(f, ['--updated', ...(mine ? ['/S'] : []), '--force-run'])
    } else if (process.platform === 'darwin') {
      const to = bundle(), next = join(dirname(to), `.tlk-studio-yeni.app`), old = join(dirname(to), `.tlk-studio-eski.app`), at = join(dir(), 'dmg'); mkdirSync(at, { recursive: true })
      await run('/usr/bin/hdiutil', ['attach', '-nobrowse', '-readonly', '-mountpoint', at, f])
      try { rmSync(next, { recursive: true, force: true }); await run('/usr/bin/ditto', [join(at, 'TLK Studio.app'), next]); await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', next]) } finally { await run('/usr/bin/hdiutil', ['detach', '-force', at]).catch(() => {}) }
      const sh = join(dir(), 'degistir.sh'); writeFileSync(sh, `while kill -0 ${process.pid} 2>/dev/null; do sleep 0.3; done\nrm -rf ${quote(old)}\nmv ${quote(to)} ${quote(old)} && { mv ${quote(next)} ${quote(to)} && rm -rf ${quote(old)} || mv ${quote(old)} ${quote(to)}; }\nopen ${quote(to)}\n`)
      await away('/bin/sh', [sh])
    } else {
      const to = process.env.APPIMAGE!, next = `${to}.yeni`; await fs.copyFile(f, next); await fs.chmod(next, 0o755); await fs.rename(next, to)
      // Program kendi geçici bağlama klasöründen çalışır; kapanınca o klasör gider. Bu yüzden yeni dosyayı dışarıdaki kabuk açar.
      const args = process.argv.slice(1).filter((x) => !x.startsWith('--type')).map(quote).join(' ')
      const sh = join(dir(), 'ac.sh'); writeFileSync(sh, `while kill -0 ${process.pid} 2>/dev/null; do sleep 0.3; done\nsleep 0.5\nunset APPIMAGE APPDIR ARGV0 OWD LD_LIBRARY_PATH\nexec ${quote(to)} ${args}\n`)
      await away('/bin/sh', [sh])
    }
    app.quit()
  } finally { going = false }
}
