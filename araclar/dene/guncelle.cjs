// Kurulu programı kendi güncelleme düğmesinin yoluyla günceller: yerel bir sürüm sayfası, elde olan paket, bozuk paket ve kurulumdan sonra yeniden açılma. Kullanım: node araclar/dene/guncelle.cjs PROGRAM PAKET
// Yalnız GitHub'ın deneme makinelerinde çalışır; kurulu programı gerçekten değiştirir.
if (!process.env.GITHUB_ENV) { console.log('Bu deneme kurulu programı değiştirir; yalnız GitHub makinesinde çalışır.'); process.exit(1) }
const { spawn, execFileSync } = require('child_process'), { copyFileSync, createReadStream, existsSync, mkdtempSync, mkdirSync, readFileSync, statSync } = require('fs'), { createHash } = require('crypto'), { tmpdir } = require('os'), { join, dirname, resolve } = require('path'), http = require('http')
const [, , progArg, pack] = process.argv, V = '9.9.9', win = process.platform === 'win32', mac = process.platform === 'darwin', wait = (ms) => new Promise((r) => setTimeout(r, ms)), port = 9473
const name = win ? `TLK-Studio-Setup-${V}.exe` : mac ? `TLK-Studio-${V}-${process.arch}.dmg` : `TLK-Studio-${V}-x86_64.AppImage`, sha = createHash('sha256').update(readFileSync(pack)).digest('hex'), size = statSync(pack).size
const base = mkdtempSync(join(tmpdir(), 'tlk-gun-')); let prog = resolve(progArg), broken = true, code, out = ''
if (!win && !mac) { prog = join(base, 'TLK.AppImage'); copyFileSync(progArg, prog); execFileSync('chmod', ['+x', prog]) }
for (const d of ['kasa', 'veri']) mkdirSync(join(base, d))
const page = http.createServer((q, r) => { if (q.url === '/surum') return r.setHeader('content-type', 'application/json'), r.end(JSON.stringify({ tag_name: 'v' + V, html_url: 'https://github.com/Talkdedsec/tlk-studio/releases', assets: [{ name, size, digest: 'sha256:' + (broken ? '0'.repeat(64) : sha), browser_download_url: `http://127.0.0.1:${page.address().port}/${name}` }] })); createReadStream(pack).pipe(r) })
// Değişmesi gereken dosya: kurulum yenileyince dosyanın kimliği değişir.
const mark = win ? join(dirname(prog), 'resources', 'app.asar') : mac ? join(dirname(prog), '..', 'Resources', 'app.asar') : prog, stamp = () => { try { const s = statSync(mark, { bigint: true }); return `${s.ino}-${s.birthtimeNs}` } catch { return '' } }
const alive = () => { try { return win ? /TLK Studio\.exe/i.test(String(execFileSync('tasklist', ['/FI', 'IMAGENAME eq TLK Studio.exe']))) : String(execFileSync('pgrep', ['-f', mac ? 'TLK Studio.app/Contents/MacOS' : 'TLK.AppImage|tlk-studio'])).trim().split('\n').filter((p) => +p !== process.pid).length > 0 } catch { return false } }
const end = (why) => { console.log(why ? `KALDI: ${why}\n${out}` : 'GEÇTİ: güncelleme'); try { win ? execFileSync('taskkill', ['/F', '/IM', 'TLK Studio.exe']) : execFileSync('pkill', ['-f', mac ? 'TLK Studio.app' : 'TLK.AppImage|/tmp/.mount_TLK']) } catch { /* kapanmış */ } setTimeout(() => process.exit(why ? 1 : 0), 1000) }
const go = async () => {
  await new Promise((ok) => page.listen(0, '127.0.0.1', ok))
  const env = { ...process.env, ATOLYE_DATA: join(base, 'veri'), ATOLYE_VAULT: join(base, 'kasa'), ATOLYE_GIZLI: '1', ATOLYE_SURUM: `http://127.0.0.1:${page.address().port}/surum` }; delete env.ELECTRON_RUN_AS_NODE
  const kid = spawn(prog, [`--remote-debugging-port=${port}`], { env, stdio: ['ignore', 'pipe', 'pipe'] }), add = (d) => (out = (out + d).slice(-4000)); kid.stdout.on('data', add); kid.stderr.on('data', add); kid.on('exit', (c) => (code = c ?? -1))
  let t; for (let i = 0; i < 80 && !t; i++) { await wait(500); t = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === 'page'), () => null) }
  if (!t) throw new Error('pencere açılmadı')
  const ws = new WebSocket(t.webSocketDebuggerUrl), w = new Map(); let n = 0; await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no }); ws.onmessage = (m) => { const d = JSON.parse(m.data); w.get(d.id)?.(d.result ?? {}) }
  const ev = (expression) => new Promise((ok) => { w.set(++n, (r) => ok(r.result?.value)); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })) })
  for (let i = 0; i < 60 && !(await ev(`typeof api === 'object' && document.querySelectorAll('button').length > 3`)); i++) await wait(300)
  const first = stamp(), c = await ev('api.update.check().catch((e) => String(e))'); if (c?.last !== V || c.size !== size) throw new Error('yeni sürüm görülmedi ' + JSON.stringify(c)); console.log('tamam: yeni sürüm görüldü')
  const bad = await ev(`api.update.install().then(() => 'kuruldu', (e) => String(e.message))`); await wait(1500); if (!/sağlam değil|damaged/.test(bad) || stamp() !== first || code !== undefined) throw new Error('bozuk paket reddedilmedi: ' + bad); console.log('tamam: bozuk paket kurulmadı')
  broken = false; await ev('api.update.check()'); void ev(`(api.update.install().catch((e) => { document.title = 'HATA ' + e.message }), 1)`)
  for (let i = 0; i < 240 && code === undefined; i++) { await wait(500); if (i % 20 === 19) { const m = await Promise.race([ev('document.title'), wait(400)]); if (/^HATA/.test(m ?? '')) throw new Error(m) } }
  if (code === undefined) throw new Error('program kapanmadı'); console.log('tamam: program kapandı')
  for (let i = 0; i < 180 && !(stamp() && stamp() !== first); i++) await wait(500); if (!stamp() || stamp() === first) throw new Error('dosyalar yenilenmedi'); console.log('tamam: dosyalar yenilendi')
  for (let i = 0; i < 120 && !alive(); i++) await wait(500); await wait(4000); if (!alive()) throw new Error('program yeniden açılmadı'); console.log('tamam: program yeniden açıldı')
  if (!existsSync(prog)) throw new Error('program yerinde değil')
}
go().then(() => end(), (e) => end(e.message))
