// Paketlenmiş programı boş bir çalışma klasörüyle açar: ekran geliyor mu, dosya yazılıyor mu, terminal çalışıyor mu? Kullanım: node tools/check/app.cjs PROGRAM [image.png]
// Sohbet ve akış sahte Claude ile denenir. UZAK=ssh://kişi@sunucu:port/~/klasör verilirse (ssh-server.sh hazırlar) aynı işler o sunucuda da yapılır.
const { spawn } = require('child_process'), { chmodSync, mkdtempSync, mkdirSync, readFileSync, existsSync, writeFileSync } = require('fs'), { tmpdir } = require('os'), { delimiter, join, resolve } = require('path'), { execFileSync } = require('child_process')
const [, , exe, shot = 'check.png'] = process.argv, base = mkdtempSync(join(tmpdir(), 'tlk-dene-')), kasa = join(base, 'kasa'), veri = join(base, 'veri'), port = 9471
const bin = join(base, 'bin'), proje = join(base, 'proje'), UZAK = process.env.UZAK, J = JSON.stringify
for (const d of [kasa, veri, bin, proje]) mkdirSync(d)
const sahte = join(__dirname, 'fake-claude.mjs'); if (process.platform === 'win32') { writeFileSync(join(bin, 'claude.mjs'), readFileSync(sahte)); writeFileSync(join(bin, 'claude.cmd'), '@node "%~dp0\\claude.mjs" %*\r\n') } else { writeFileSync(join(bin, 'claude'), `#!/bin/sh\nexec '${process.execPath}' '${sahte}' "$@"\n`); chmodSync(join(bin, 'claude'), 0o755) }
const env = { ...process.env, ATOLYE_DATA: veri, ATOLYE_VAULT: kasa, ATOLYE_GIZLI: '1', ATOLYE_YOL: 'sabit', PATH: [bin, ...process.env.PATH.split(delimiter).filter((d) => !['claude', 'claude.exe', 'claude.cmd'].some((n) => existsSync(join(d, n))))].join(delimiter) }; for (const k of Object.keys(env)) if (k === 'ELECTRON_RUN_AS_NODE' || (k !== 'PATH' && k.toUpperCase() === 'PATH')) delete env[k]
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
  await ev(`(window.cikti = '', api.on((e) => { if (e.type === 'term') cikti += e.data }), api.term.open(${JSON.stringify(p)}, ${JSON.stringify(p)}, 80, 24), 1)`)
  // Kabuk istemini yazmadan gönderilen komut kaybolabilir; GitHub'ın Windows'unda ilk açılış uzun sürer.
  await until('terminal hazır', `/(PS .*>|[$#%]) *$/.test(cikti.replace(/\\x1b\\][^\\x07]*\\x07|\\x1b\\[[0-9;?]*[a-zA-Z]/g, '').trimEnd())`, 90000).catch(async (e) => { throw new Error(`${e.message}: ${J(await ev('cikti.slice(-400)'))}`) })
  await ev(`(api.term.write(${JSON.stringify(p)}, 'echo tlk-$((40+2))\\r'), 1)`); await until('terminal çalıştı', `cikti.includes('tlk-42')`).catch(async (e) => { throw new Error(`${e.message}: ${J(await ev('cikti.slice(-400)'))}`) })
  // Gruplar ayrı denenir: biri takılsa da ötekilerin sonucu görülür.
  const bad = [], part = async (name, f) => { try { await f(); console.log('GEÇTİ:', name) } catch (e) { bad.push(name); console.log('KALDI:', name, '-', e.message) } }
  const must = (what, ok, more = '') => { if (!ok) throw new Error(`${what} ${typeof more === 'string' ? more : J(more)}`.slice(0, 600)); console.log('tamam:', what) }
  const chat = async (dir, name, set = {}) => { const c = await ev(`api.vault.create(${J(dir)}, ${J(name)}, '.chat', '')`); await ev(`api.chat.open(${J(c)}).then(() => api.chat.set(${J(c)}, ${J({ provider: 'claude', permission: 'ask', ...set })}))`); return c }
  const state = (c) => ev(`api.chat.open(${J(c)}).then((s) => { const m = s.doc.messages.filter((x) => x.role === 'assistant').at(-1); return { status: s.status, ask: s.asks[0], id: m?.id, end: m?.end, error: m?.error, undo: !!m?.undo, text: (m?.parts ?? []).filter((p) => p.t === 'text').map((p) => p.text).join('') } })`)
  const send = (c, t) => ev(`(api.chat.send(${J(c)}, ${J(t)}).catch((e) => { window.gitmedi = String(e) }), 1)`)
  const reply = async (c, want, ms = 40000) => { let s; for (const e = Date.now() + ms; Date.now() < e; await wait(200)) { s = await state(c); if (s.end && s.status !== 'working' && (!want || want.test(s.text + (s.error ?? '')))) return s } throw new Error('cevap gelmedi ' + J(s) + ' ' + (await ev('window.gitmedi'))) }
  const agree = async (c, ms = 30000) => { let s; for (const e = Date.now() + ms; Date.now() < e; await wait(200)) { s = await state(c); if (s.ask) { await ev(`api.chat.decide(${J(c)}, ${J(s.ask.id)}, { ok: true })`); return s.ask } } throw new Error('izin sorulmadı ' + J(s)) }
  // Gerçek hesapla asla denenmez.
  const cl = (await ev(`api.agents.providers()`)).find((x) => x.id === 'claude'); if (!cl?.path?.startsWith(bin)) throw new Error('sahte Claude bulunamadı, deneme yapılmadı: ' + cl?.path)
  // Kartların biçimi gerçekten ölçülür: başka bir ekranın görünüm kuralı kartlara sızarsa burada yakalanır.
  await part('tuval', async () => {
    const c = await chat('', 'Tuval sohbeti'), n = await ev(`api.vault.create('', 'Tuval notu', '.md', '# Not')`); writeFileSync(join(kasa, 'Biçim.canvas'), J({ nodes: [{ id: 'a', type: 'file', file: c, x: 0, y: 0, width: 440, height: 560 }, { id: 'b', type: 'file', file: n, x: 480, y: 0, width: 320, height: 300 }], edges: [] }))
    await ev(`[...document.querySelectorAll('button')].find((b) => /^(Atla|Skip)$/.test(b.textContent.trim()))?.click()`)
    const row = `[...document.querySelectorAll('.side .row-f')].find((e) => e.querySelector('span')?.textContent.trim() === 'Biçim')`
    await until('tuval listede', '!!' + row); await ev(`${row}.click()`); await until('kartlar açıldı', `!!document.querySelector('[data-node=a] .composer textarea') && !!document.querySelector('[data-node=b] .head')`)
    const box = (x) => ev(`(() => { const e = document.querySelector(${J(x)}), r = e.getBoundingClientRect(), k = document.querySelector('[data-node=a]'), z = k.getBoundingClientRect().width / k.offsetWidth; return { x: r.x / z, y: r.y / z, w: r.width / z, h: r.height / z } })()`)
    const k = await box('[data-node=a]'), h = await box('[data-node=a]>.head'), y = await box('[data-node=a] .composer'), e = await box('[data-node=a]>.rs.right'), d = await box('[data-node=b]>.head')
    must('kart başlığı tek satır', h.h < 60 && h.w > 400 && d.h < 60 && d.w > 290, { h, d }); must('yazı kutusu kartın içinde', y.w > 300 && y.h > 40 && y.y + y.h <= k.y + k.h + 1, { k, y }); must('boyut tutamağı kenar boyunca', e.h > 400 && e.w < 20, e)
  })
  await part('sohbet', async () => {
    const c = await chat('', 'Deneme sohbeti'); await send(c, 'merhaba dünya'); let s = await reply(c); must('cevap geldi', /burada \| .*merhaba dünya/.test(s.text), s)
    const git = (...a) => execFileSync('git', ['-c', 'user.name=a', '-c', 'user.email=a@a', '-c', 'core.autocrlf=false', ...a], { cwd: proje }); writeFileSync(join(proje, 'a.txt'), 'bir\n'); git('init', '-q'); git('add', '.'); git('commit', '-qm', 'a')
    await ev(`api.chat.set(${J(c)}, { cwd: ${J(proje)} })`); await send(c, 'DOSYA yeni.txt'); must('yazmadan önce sordu', (await agree(c)).kind === 'tool'); s = await reply(c, /Yazdım/); must('dosya proje klasörüne yazıldı', existsSync(join(proje, 'yeni.txt')), s)
    must('geri alma hazır', s.undo, s); await ev(`api.chat.undo(${J(c)}, ${J(s.id)})`); must('geri alındı', !existsSync(join(proje, 'yeni.txt')) && existsSync(join(proje, 'a.txt')))
    await send(c, 'NOT Araç notu.md'); await agree(c); s = await reply(c, /Araç:/); must('sohbet programın aracını kullandı', existsSync(join(kasa, 'Araç notu.md')), s)
    await send(c, 'UZUN'); await until('uzun iş başladı', `api.chat.open(${J(c)}).then((s) => JSON.stringify(s.doc.messages.at(-1)).includes('Uzun iş'))`); await ev(`api.chat.stop(${J(c)})`); s = await reply(c); must('durdurulunca bitti', s.status !== 'working', s)
  })
  const flow = async (dir, tag, cmd) => {
    const a = await chat(dir, 'Yazan ' + tag), b = await chat(dir, 'Denetleyen ' + tag), t = await ev(`api.vault.create(${J(dir)}, ${J('Komut ' + tag)}, '.term', ${J(J({ step: cmd }))})`), box = (id, file, x) => ({ id, type: 'file', file, x, y: 60, width: 300, height: 300 })
    const k = await ev(`api.vault.create('', ${J('Akış ' + tag)}, '.canvas', ${J(J({ nodes: [{ id: 'g', type: 'group', x: 0, y: 0, width: 1200, height: 420, atolye: { flow: {} } }, box('a', a, 20), box('b', b, 400), box('t', t, 800)], edges: [{ id: '1', fromNode: 'a', toNode: 'b' }, { id: '2', fromNode: 'b', toNode: 't' }] }))})`)
    await ev(`(api.flow.start(${J(k)}, 'g', 'elden ele', false).catch((e) => { window.akis = String(e) }), 1)`); let f, asked = 0
    for (const e = Date.now() + 60000; Date.now() < e; await wait(250)) { f = (await ev(`api.flow.get(${J(k)})`))[0]; const q = f?.pending[0]; if (q) { must('komut önce soruldu', q.kind === 'run', q); asked++; await ev(`api.flow.settle(${J(k)}, 'g', ${J(q.id)}, 'keep')`) } if (asked && !f.running && !f.live.length && !f.pending.length) break }
    must('iş ilk sohbetten ikincisine geçti', /elden ele/.test((await state(b)).text), f ?? (await ev('window.akis'))); return { f, t }
  }
  await part('akış', async () => { const mark = join(base, 'akis.txt'); const { f } = await flow('', 'burada', `echo tamamlandi > "${mark}"`); must('komut adımı çalıştı', existsSync(mark), f) })
  if (UZAK) await part('gerçek sunucu', async () => {
    const d = await ev(`api.vault.mkdir('', 'Uzak')`); await ev(`api.vault.link(${J(d)}, false, ${J(UZAK)})`); const c = await chat(d, 'Uzak sohbet')
    const names = (await ev(`api.files.list(${J(c)}, '')`)).map((x) => x.name); must('klasör listelendi', names.includes('src') && names.includes('oku beni.txt'), names)
    const r = await ev(`api.files.read(${J(c)}, 'oku beni.txt')`); must('dosya okundu', /ğüşiöç/.test(r.text), r); await ev(`api.files.write(${J(c)}, 'oku beni.txt', ${J("programdan ' yazıldı $HOME\n")}, ${r.mtime})`); must('dosya yazıldı', (await ev(`api.files.read(${J(c)}, 'oku beni.txt')`)).text === "programdan ' yazıldı $HOME\n")
    const ch = await ev(`api.files.changes(${J(c)})`); must('değişenler göründü', J(ch).includes('oku beni.txt'), ch); const df = await ev(`api.files.diff(${J(c)}, 'oku beni.txt')`); must('fark göründü', J(df).includes('programdan'), df)
    await send(c, 'merhaba sunucu'); let s = await reply(c); must('sunucudaki yapay zekâ cevapladı', /uzakta \| .*merhaba sunucu/.test(s.text), s)
    await send(c, 'DOSYA uzakta.txt'); await agree(c); s = await reply(c, /Yazdım/); must('sunucuda dosya yazdı', J(await ev(`api.files.list(${J(c)}, '')`)).includes('uzakta.txt'), s)
    await send(c, 'NOT Uzak/Sunucudan.md'); const q = await agree(c); s = await reply(c, /Araç:/); must('sunucudan programın aracı kullanıldı, önce soruldu', existsSync(join(kasa, 'Uzak', 'Sunucudan.md')), { q, s })
    // Windows'un kendi ssh sunucusu terminal açılınca bağlantıyı kapatıyor; uzak terminal Mac ve Linux makinelerinde denenir.
    if (process.platform === 'win32') console.log('denenmedi: sunucuda terminal (Windows ssh sunucusu)')
    else { const t = await ev(`api.vault.create(${J(d)}, 'Uzak terminal', '.term', '{}')`); await ev(`(window.cikti = '', api.term.open(${J(t)}, ${J(t)}, 80, 24), 1)`); for (let i = 0; i < 10 && !(await ev(`cikti.includes('uzak-42 tlk uzak')`)); i++) { await wait(3000); await ev(`(api.term.write(${J(t)}, 'echo uzak-$((40+2)) $(basename "$PWD")\\r'), 1)`) } await wait(1000); must('sunucuda terminal açıldı', await ev(`cikti.includes('uzak-42 tlk uzak')`), await ev(`cikti.slice(-500)`)) }
    const { f } = await flow(d, 'uzakta', 'cat "$ATOLYE_GELEN" > akis.txt'); must('komut sunucuda çalıştı', /elden ele/.test((await ev(`api.files.read(${J(c)}, 'akis.txt')`)).text), f)
    const x = await ev(`api.vault.mkdir('', 'Kapalı')`); await ev(`api.vault.link(${J(x)}, false, ${J(UZAK.replace(/:\d+\//, ':1/'))})`); const y = await chat(x, 'Kapalı sohbet'), e = await ev(`api.files.list(${J(y)}, '').then(() => 'açıldı', (e) => String(e.message))`); must('kapalı sunucu anlaşılır söylendi', /bağlanılamadı|Could.?n.t|connect/i.test(e), e); console.log('  ', e)
  })
  const r = await cmd('Page.captureScreenshot', { format: 'png' }); if (r.data) writeFileSync(shot, Buffer.from(r.data, 'base64'))
  if (code !== undefined) throw new Error(`program kapandı (${code})`)
  if (bad.length) throw new Error(bad.join(', '))
}
setTimeout(() => end('süre doldu'), 240000).unref(); go().then(() => end(), (e) => end(e.message))
