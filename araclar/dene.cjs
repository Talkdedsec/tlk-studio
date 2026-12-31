// Paketlenmiş programı boş bir çalışma klasörüyle açar: ekran geliyor mu, dosya yazılıyor mu, terminal çalışıyor mu? Kullanım: node araclar/dene.cjs PROGRAM [goruntu.png]
const { spawn } = require('child_process'), { mkdtempSync, mkdirSync, readFileSync, existsSync, writeFileSync } = require('fs'), { tmpdir } = require('os'), { join, resolve } = require('path')
const [, , exe, shot = 'dene.png'] = process.argv, base = mkdtempSync(join(tmpdir(), 'tlk-dene-')), kasa = join(base, 'kasa'), veri = join(base, 'veri'), port = 9471
mkdirSync(kasa); mkdirSync(veri)
const env = { ...process.env, ATOLYE_DATA: veri, ATOLYE_VAULT: kasa, ATOLYE_GIZLI: '1' }; delete env.ELECTRON_RUN_AS_NODE
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), kid = spawn(resolve(exe), [`--remote-debugging-port=${port}`], { env, stdio: ['ignore', 'pipe', 'pipe'] })
let out = '', code; const add = (d) => (out = (out + d).slice(-6000)); kid.stdout.on('data', add); kid.stderr.on('data', add); kid.on('exit', (c, s) => (code = c ?? s)); kid.on('error', (e) => (code = e.message))
const end = (why) => { console.log(why ? `KALDI: ${why}\n${out}` : 'GEÇTİ'); const log = join(veri, 'hata.log'); if (existsSync(log)) console.log('hata.log:\n' + readFileSync(log, 'utf8').slice(-3000)); kid.kill(); setTimeout(() => process.exit(why ? 1 : 0), 1500) }
const go = async () => {
  let t; for (let i = 0; i < 120 && !t; i++) { if (code !== undefined) throw new Error(`program kapandı (${code})`); await wait(500); t = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === 'page'), () => null) }
  if (!t) throw new Error('pencere açılmadı')
  const ws = new WebSocket(t.webSocketDebuggerUrl), w = new Map(); let n = 0; await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no }); ws.onmessage = (m) => { const d = JSON.parse(m.data); w.get(d.id)?.(d.result ?? {}) }
  const cmd = (method, params = {}) => new Promise((ok) => { w.set(++n, ok); ws.send(JSON.stringify({ id: n, method, params })) })
  const ev = async (expression) => { const r = await cmd('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result?.value }
  const until = async (what, s, ms = 30000) => { for (const e = Date.now() + ms; Date.now() < e; await wait(300)) if (await ev(s).catch(() => 0)) return console.log('tamam:', what); throw new Error(what) }
  await until('ekran geldi', `document.querySelectorAll('button').length > 3 && document.body.innerText.length > 60`)
  const p = await ev(`api.vault.create('', 'Deneme', '.term', '{}')`); if (!existsSync(join(kasa, p))) throw new Error('dosya yazılmadı'); console.log('tamam: dosya yazıldı')
  await ev(`(window.cikti = '', api.on((e) => { if (e.type === 'term') cikti += e.data }), api.term.open(${JSON.stringify(p)}, ${JSON.stringify(p)}, 80, 24), 1)`); await wait(2500)
  await ev(`(api.term.write(${JSON.stringify(p)}, 'echo tlk-$((40+2))\\r'), 1)`); await until('terminal çalıştı', `cikti.includes('tlk-42')`)
  await ev(`api.usage.memory()`); console.log('bellek:', JSON.stringify(await ev(`api.usage.memory()`)).slice(0, 200)); console.log('yapay zekâlar:', JSON.stringify((await ev(`api.agents.providers()`)).map((x) => [x.id, x.found])))
  const r = await cmd('Page.captureScreenshot', { format: 'png' }); if (r.data) writeFileSync(shot, Buffer.from(r.data, 'base64'))
  if (code !== undefined) throw new Error(`program kapandı (${code})`)
}
setTimeout(() => end('süre doldu'), 110000).unref(); go().then(() => end(), (e) => end(e.message))
