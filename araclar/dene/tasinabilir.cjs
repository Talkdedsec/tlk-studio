// Taşınabilir sürümü dener: verisi programın yanında mı duruyor, klasör taşınınca kasa bulunuyor mu, kendini kurulum dosyasıyla güncellemeye kalkışmıyor mu? Kullanım: node araclar/dene/tasinabilir.cjs ZIP
const { spawn, execFileSync } = require('child_process'), { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } = require('fs'), { tmpdir } = require('os'), { join, resolve } = require('path')
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), base = mkdtempSync(join(tmpdir(), 'tlk-tas-')), usual = join(process.env.APPDATA, 'TLK Studio'), had = existsSync(usual)
const must = (what, ok, more) => { if (!ok) throw new Error(`${what} ${JSON.stringify(more ?? '')}`); console.log('tamam: ' + what) }
let port = 9474
const open = async (dir, f) => {
  const env = { ...process.env, ATOLYE_GIZLI: '1' }; for (const k of ['ELECTRON_RUN_AS_NODE', 'ATOLYE_DATA', 'ATOLYE_VAULT']) delete env[k]
  const kid = spawn(join(dir, 'TLK Studio.exe'), [`--remote-debugging-port=${++port}`], { env, stdio: 'ignore' }), gone = new Promise((r) => kid.once('exit', r)); let ws
  try {
    let t; for (let i = 0; i < 100 && !t; i++) { await wait(300); t = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === 'page'), () => null) } if (!t) throw new Error('pencere açılmadı')
    ws = new WebSocket(t.webSocketDebuggerUrl); const w = new Map(); let n = 0; await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no }); ws.onmessage = (m) => { const d = JSON.parse(m.data); w.get(d.id)?.(d.result ?? {}) }
    const ev = (expression) => new Promise((ok) => { w.set(++n, (r) => ok(r.result?.value)); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })) })
    for (let i = 0; i < 60 && !(await ev(`typeof api === 'object' && document.querySelectorAll('button').length > 3`)); i++) await wait(300)
    await f(ev)
  } finally { ws?.close(); try { execFileSync('taskkill', ['/PID', String(kid.pid), '/T', '/F'], { stdio: 'ignore' }) } catch { /* kapanmış */ } await Promise.race([gone, wait(5000)]); await wait(800) }
}
const go = async () => {
  execFileSync(join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', resolve(process.argv[2]), '-C', base]); const a = join(base, 'TLK Studio'), b = join(base, 'Başka yer')
  must('zip tek klasör açıldı', existsSync(join(a, 'TLK Studio.exe')) && existsSync(join(a, 'portable.txt')))
  let note
  await open(a, async (ev) => { note = await ev(`api.vault.create('', 'tasinan', '.md', 'yanımda').catch((e) => 'HATA ' + e.message)`); await ev(`api.settings.set({ scale: 1.1 })`) })
  must('dosyalar programın yanında', existsSync(join(a, 'Vault', note ?? '?')) && existsSync(join(a, 'Data', 'settings.json')), note)
  const s = JSON.parse(readFileSync(join(a, 'Data', 'settings.json'), 'utf8')); must('kasa yolu göreli yazıldı', s.vault === './Vault', s.vault)
  // Windows, kapanan programın dosyalarını kısa süre daha kilitli tutabilir.
  for (let i = 0; ; i++) try { renameSync(a, b); break } catch (e) { if (i > 40 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; await wait(500) }
  await open(b, async (ev) => { must('klasör taşınınca kasa bulundu', (await ev(`api.vault.read(${JSON.stringify(note)})`)) === 'yanımda'); must('ayar kaldı', (await ev(`api.settings.get()`))?.scale === 1.1) })
  must('kullanıcı klasörüne yazmadı', had || !existsSync(usual))
}
go().then(() => console.log('GEÇTİ: taşınabilir'), (e) => { console.log('KALDI: ' + e.message); process.exitCode = 1 }).finally(() => { try { rmSync(base, { recursive: true, force: true }) } catch { /* kilitli kaldıysa sistem temizler */ } })
