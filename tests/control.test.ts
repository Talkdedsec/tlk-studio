import { afterAll, expect, test, vi } from 'vitest'
import { execFileSync, spawn } from 'child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { request } from 'http'
import { tmpdir } from 'os'
import { join } from 'path'
const base = mkdtempSync(join(tmpdir(), 'atolye-ctl-')), dir = join(base, 'kasa'), repo = join(base, 'proje')
mkdirSync(join(dir, '.atolye', 'trash'), { recursive: true }); mkdirSync(repo)
process.env.ATOLYE_DATA = base
const conf = { vault: dir, provider: 'claude', permission: 'edits', models: {}, instructions: '', guard: 0 } as any
const sent: [string, string][] = [], ends = new Map<string, (e: any) => void>()
vi.mock('electron', () => ({ net: { fetch: async () => new Response('<html><head><title>x</title></head><body><script>kotu()</script><h1>Ba&#351;l&#305;k</h1><p>Metin &amp; devam</p></body></html>', { headers: { 'content-type': 'text/html' } }) }, shell: { trashItem: async () => {} }, dialog: {}, nativeTheme: {}, safeStorage: { isEncryptionAvailable: () => true, encryptString: (s: string) => Buffer.from(s), decryptString: (b: Buffer) => b.toString() }, app: { getPath: () => base, getVersion: () => '0', getAppMetrics: () => [] }, BrowserWindow: { getAllWindows: () => [] } }))
vi.mock('../src/main/settings', () => ({ getSettings: () => conf, setSettings: (p: object) => Object.assign(conf, p) }))
vi.mock('../src/main/agents', () => ({ known: () => true, providers: () => [{ id: 'claude', found: true }], models: async () => [], maker: () => (o: any, e: any) => { ends.set(o.path, e); return { send: async (t: string) => { sent.push([o.path, t]) }, stop() {}, decide() {}, dispose() {} } } }))
const ctl = await import('../src/main/control'), srv = await import('../src/main/servers'), v = await import('../src/main/vault'), c = await import('../src/main/chats'), f = await import('../src/main/files'), ws = await import('../src/main/workspace'), fl = await import('../src/main/flows'), us = await import('../src/main/usage')
afterAll(() => { ctl.close(); try { rmSync(base, { recursive: true, force: true }) } catch { /* Windows kilidi */ } })
/** Linux'ta büyük ve küçük harf ayrı dosyadır. */
const CASE = process.platform === 'linux'
/** GitHub’ın makineleri yavaştır; orada beklemeler uzar. Araya girmek için konan kısa beklemeler aynı kalır. */
const beat = (n = 40) => new Promise((r) => setTimeout(r, process.env.CI && n >= 40 ? n * 4 : n))
const finish = async (p: string, text: string) => { for (const t = Date.now(); !(c.busy(p) && ends.has(p)) && Date.now() - t < 4000;) await beat(20); ends.get(p)!({ t: 'text', text }); ends.get(p)!({ t: 'done' }); await beat() }
const chat = (n: string, o = {}) => v.create('', n, '.chat', JSON.stringify(c.newDoc(o)))

test('yetki kapısı', async () => {
  const w = (perm: any) => ({ path: 'Y.chat', perm, key: '' }), wide = chat('Geniş', { permission: 'full' }); chat('Y')
  await expect(ctl.gateOf('not_yaz', { yol: 'a.md', metin: 'x' }, w('read'))).rejects.toThrow('salt okunur')
  expect(await ctl.gateOf('sohbetler', {}, w('read'))).toBe(false)
  expect(await ctl.gateOf('not_yaz', { yol: 'a.md', metin: 'x' }, w('ask'))).toContain('a.md')
  expect(await ctl.gateOf('not_yaz', { yol: 'a.md', metin: 'x' }, w('edits'))).toBe(false)
  await expect(ctl.gateOf('sil', { yol: 'olmayan.md' }, w('edits'))).rejects.toThrow('yok'); v.create('', 'Silinir', '.md', 'x')
  expect(await ctl.gateOf('sil', { yol: 'Silinir.md' }, w('edits'))).toContain('Çöpe')
  expect(await ctl.gateOf('sohbet_gonder', { yol: wide, ileti: 'x' }, w('edits'))).toContain('geniş')
  expect(await ctl.gateOf('sohbet_ac', { ad: 'x', yetki: 'full' }, w('edits'))).toContain('full')
  // Uydurma yetki adı varsayılan yetkiyle açılır; varsayılan genişse yine sorulur.
  { const was = (conf as any).permission; (conf as any).permission = 'full'; try { for (const yetki of ['default', 'constructor', undefined]) expect(await ctl.gateOf('sohbet_ac', { ad: 'x', yetki }, w('edits')), String(yetki)).toContain('full') } finally { (conf as any).permission = was } }
  expect(await ctl.gateOf('mod_yaz', { kimlik: 'sade', ad: 'Sade', aciklama: 'sade', bicim: '.side{opacity:.9}' }, w('full'))).toBe(false); expect(await ctl.gateOf('mod_yaz', { kimlik: 'sade', ad: 'Sade', aciklama: 'sade', bicim: '.side{opacity:.9}' }, w('edits'))).toContain('Sade')
  expect(await ctl.gateOf('sohbet_ayarla', { yol: 'Y.chat', yetki: 'full' }, w('edits'))).toContain('full')
  await expect(ctl.gateOf('yok', {}, w('full'))).rejects.toThrow()
})
test('araç sunucusu yalnız anahtarla ve doğru adresle açılır', async () => {
  await ctl.boot(); const me = chat('Yardımcı', { role: 'yardimci' }), s = (srv.forCodex({ path: me, helper: true }) as any).mcp_servers.tlkstudio, u = new URL(s.url)
  const go = (h: object, m: object = { jsonrpc: '2.0', id: 1, method: 'tools/list' }) => new Promise<{ c: number; b: any }>((ok) => { const r = request({ host: u.hostname, port: u.port, path: '/mcp', method: 'POST', headers: { host: u.host, ...h } }, (q) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => ok({ c: q.statusCode!, b: b ? JSON.parse(b) : null })) }); r.end(JSON.stringify(m)) })
  expect((await go({})).c).toBe(401); expect((await go({ ...s.http_headers, origin: 'http://kotu.test' })).c).toBe(403); expect((await go({ ...s.http_headers, host: 'kotu.test' })).c).toBe(403)
  expect((await go(s.http_headers)).b.result.tools.length).toBeGreaterThan(20)
  const call = (name: string, a: object) => go(s.http_headers, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: a } })
  expect((await call('not_yaz', { yol: 'Deneme.md', metin: 'ilk' })).b.result.isError).toBeUndefined(); await call('not_yaz', { yol: 'Deneme.md', metin: 'son' })
  expect(readFileSync(join(dir, 'Deneme.md'), 'utf8')).toBe('son'); expect(v.trash().some((t) => t.path === 'Deneme.md')).toBe(true)
  expect((await call('not_yaz', { yol: '../disari.md', metin: 'x' })).b.result.isError).toBe(true); expect(existsSync(join(base, 'disari.md'))).toBe(false)
  // Diğer sohbetler de programı kullanır; ayardan kapatılınca yalnız tarayıcı, o da kapanınca hiçbiri kalmaz.
  const me2 = chat('Başka'), o = (srv.forCodex({ path: me2 }) as any).mcp_servers.tlkstudio.http_headers, names = async () => (await go(o)).b.result.tools.map((t: any) => t.name) as string[]
  const use = async (name: string, a: object) => (await go(o, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name, arguments: a } })).b.result
  expect(await names()).toEqual(expect.arrayContaining(['web_ac', 'neredeyim', 'tuvale_koy']))
  expect((await use('tuval_oku', {})).content[0].text).toContain('tuval_ac')
  const cv = v.create('', 'Masam', '.canvas', JSON.stringify({ nodes: [{ id: 'uzak', type: 'file', file: 'Deneme.md', x: -900, y: 0, width: 300, height: 300 }, { id: 'ben', type: 'file', file: me2, x: 100, y: 50, width: 420, height: 560 }], edges: [] }))
  expect(JSON.parse((await use('neredeyim', {})).content[0].text).tuvaller[0]).toMatchObject({ tuval: cv, kartlar: [{ yol: 'Deneme.md' }, { yol: me2, ben: true }] })
  const y = await use('not_yaz', { yol: 'Yanımda.md', metin: 'not', tuval: 'burasi' }); expect(y.isError).toBeUndefined()
  expect(v.canvasAt(cv).nodes.find((n) => n.file === 'Yanımda.md')).toMatchObject({ x: 544, y: 50 })
  conf.studio = false; expect((await names()).every((n) => n.startsWith('web_'))).toBe(true); expect((await use('not_yaz', { yol: 'Deneme.md', metin: 'x' })).isError).toBe(true); expect(readFileSync(join(dir, 'Deneme.md'), 'utf8')).toBe('son')
  conf.webIn = false; expect(srv.forCodex({ path: 'Başka.chat' })).toBeNull(); conf.studio = undefined; conf.webIn = undefined
})
test('sohbet programı tanır; kendi açmadığına karışırken sorar', async () => {
  const a = chat('Bilen'), b = chat('Öteki'), w = { path: a, perm: 'edits' as const, key: 'k' }
  await c.send(a, 'selam'); await beat(); expect(sent.at(-1)![1]).toContain('<program>'); expect(sent.at(-1)![1]).toContain(a); await finish(a, 'tamam')
  ends.get(a)!({ t: 'session', id: 's1' }); await c.send(a, 'yine'); await beat(); expect(sent.at(-1)![1]).not.toContain('<program>'); await finish(a, 'tamam')
  expect(await ctl.gateOf('sohbet_gonder', { yol: b, ileti: 'x' }, w)).toContain('Öteki'); expect(await ctl.gateOf('sohbet_gonder', { yol: b, ileti: 'x' }, { ...w, all: true })).toBe(false)
  expect(await ctl.gateOf('tasi', { yol: b, ad: 'Z' }, w)).toContain('Taşınacak'); expect(await ctl.gateOf('not_yaz', { yol: 'Deneme.md', metin: 'x' }, w)).toContain('üzerine'); expect(await ctl.gateOf('not_yaz', { yol: 'Hiç yok.md', metin: 'x' }, w)).toBe(false)
})
test('bağlantı kapsamı', () => { expect(srv.allowed({ scope: ['İş'] }, { path: 'İş/a.chat' })).toBe(true); expect(srv.allowed({ scope: ['İş'] }, { path: 'İşler/a.chat' })).toBe(false); expect(srv.allowed({ scope: 'yardimci' }, { path: 'a.chat' })).toBe(false) })

test('dosya görüntüleyici klasör dışına çıkmaz, gizliyi göstermez', async () => {
  writeFileSync(join(repo, 'a.ts'), 'bir\niki\n'); writeFileSync(join(repo, '.env'), 'X=1'); writeFileSync(join(base, 'dis.txt'), 'x')
  const p = chat('D', { cwd: repo })
  expect((await f.list(p, '')).map((x) => x.name)).toEqual(['a.ts'])
  await expect(f.read(p, '../dis.txt')).rejects.toThrow('dışında'); await expect(f.read(p, '.env')).rejects.toThrow('gösterilmez')
  expect(await f.find(p, 'a.ts:2')).toEqual({ path: 'a.ts', line: 2 }); expect(await f.find(p, 'yok.ts')).toBeNull()
  const r = await f.read(p, 'a.ts'); writeFileSync(join(repo, 'a.ts'), 'baska\n'); await beat(20)
  await expect(f.write(p, 'a.ts', 'ezme', r.mtime - 5000)).rejects.toThrow('değişmiş')
})
test('kendi kopyası: getir, çakışmada dokunma, kaldır', async () => {
  const git = (...a: string[]) => String(execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.autocrlf=false', ...a], { cwd: repo }))
  writeFileSync(join(repo, 'a.ts'), 'bir\n'); writeFileSync(join(repo, '.gitignore'), '.env\n'); git('init', '-q'); git('config', 'core.autocrlf', 'false'); git('add', '-A'); git('commit', '-qm', 'ilk')
  const p = chat('Kopya', { cwd: repo }); await c.copy(p, 'start'); const d = (await c.open(p)).cwd; expect(d).not.toBe(repo)
  writeFileSync(join(d, 'a.ts'), 'iki\n'); writeFileSync(join(d, 'yeni.ts'), 'y\n')
  expect((await c.copy(p, 'status')).files).toBe(2); expect(readFileSync(join(repo, 'a.ts'), 'utf8')).toBe('bir\n')
  expect((await c.copy(p, 'bring')).files).toBe(2); expect(readFileSync(join(repo, 'a.ts'), 'utf8')).toBe('iki\n'); expect((await c.copy(p, 'status')).files).toBe(0)
  writeFileSync(join(d, 'a.ts'), 'uc\n'); writeFileSync(join(repo, 'a.ts'), 'benim\n'); await expect(c.copy(p, 'bring')).rejects.toThrow('aynı yerler'); expect(readFileSync(join(repo, 'a.ts'), 'utf8')).toBe('benim\n')
  if (process.platform === 'win32') {
    const h = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { cwd: d, stdio: 'ignore' }); await beat(300)
    await expect(c.copy(p, 'drop')).rejects.toThrow('kullanılıyor')
    expect(readFileSync(join(d, 'a.ts'), 'utf8')).toBe('uc\n'); expect((await c.copy(p, 'status')).files).toBeGreaterThan(0)
    const out = new Promise((r) => h.once('exit', r)); h.kill(); await out
  }
  await c.copy(p, 'drop'); expect(existsSync(d)).toBe(false); expect((await c.open(p)).cwd).toBe(repo); expect(git('branch')).not.toContain('tlk/')
}, 30000)
test('çalışma alanı: gelen sohbet kendi başına iş yapamaz', async () => {
  const p = chat('Tasinan', { permission: 'full', cwd: repo }); await c.later(p, { text: 'x', at: Date.now() + 1e6 }); v.create('', 'T', '.canvas', JSON.stringify({ nodes: [{ id: '1', type: 'file', file: p, x: 0, y: 0, width: 1, height: 1 }], edges: [] }))
  const z = join(base, 'yedek.atolye'); await ws.exportAll(z); const d = await ws.importAll(z), doc = JSON.parse(await v.read(`${d}/${p}`))
  expect(doc.permission).toBe('ask'); expect(doc.later).toBeUndefined(); expect(doc.cwd).toBeUndefined(); expect(v.canvasAt(`${d}/T.canvas`).nodes[0].file).toBe(`${d}/${p}`)
  writeFileSync(join(base, 'bozuk.atolye'), 'x'); await expect(ws.importAll(join(base, 'bozuk.atolye'))).rejects.toThrow()
})
test('akış: ilk gelen bir kez geçer, içerik koşulu ve hakem süzer', async () => {
  const [a, b, h, k] = ['A', 'B', 'Hedef', 'Kontrol'].map((n) => chat('Akis' + n)), n = (id: string, file: string, x: number) => ({ id, type: 'file', file, x, y: 50, width: 10, height: 10 })
  const cv = v.create('', 'Akis', '.canvas', JSON.stringify({ nodes: [{ id: 'g', type: 'group', x: 0, y: 0, width: 900, height: 300, atolye: { flow: {} } }, n('a', a, 50), n('b', b, 100), n('h', h, 300), n('k', k, 400)], edges: [{ id: '1', fromNode: 'a', toNode: 'h', atolye: { mode: 'first' } }, { id: '2', fromNode: 'b', toNode: 'h', atolye: { mode: 'first' } }, { id: '3', fromNode: 'h', toNode: 'k', atolye: { has: 'TAMAM' } }] }))
  sent.length = 0; await fl.start(cv, 'g', 'yaz', false); await beat(150); await finish(a, 'birinci'); await finish(b, 'ikinci'); await beat(150)
  expect(sent.filter((x) => x[0] === h)).toHaveLength(1); expect(sent.find((x) => x[0] === h)![1]).toContain('birinci')
  await finish(h, 'henüz değil'); expect(sent.some((x) => x[0] === k)).toBe(false)
  const doc = v.canvasAt(cv); doc.edges[2].atolye = { judge: 'İyi mi?' }; v.writeNow(cv, JSON.stringify(doc)); sent.length = 0
  await fl.start(cv, 'g', 'yaz', false); await beat(150); await finish(a, 'x'); await beat(150); await finish(h, 'sonuç'); await beat(200)
  const j = sent.find((x) => x[0].startsWith('Hakem'))![0]; expect(sent.some((x) => x[0] === k)).toBe(false); await finish(j, 'Bakıldı\nEVET'); await until(() => sent.some((x) => x[0] === k))
}, 20000)
test('kullanım özeti: seri ve toplam', () => { const t = new Date(2026, 5, 10, 12).getTime(), r = (d: number) => ({ t: t - d * 864e5, p: 'codex' as const, k: 10, ms: 1000, f: 1, a: 2, d: 1 }), u = us.sum([r(3), r(1), r(0), r(0)], t); expect(u.streak).toBe(2); expect(u.by[0].turns).toBe(4); expect(u.days.at(-1)!.turns).toBe(2) })
test('kart verisi kartla taşınır', async () => { const p = v.create('', 'Kart', '.html', '<b>'); v.cardSet(p, { a: 1 }); const q = await v.rename(p, 'Yeni kart'); expect(v.cardGet(q)).toEqual({ a: 1 }); expect(v.cardGet(p)).toBeNull() })
test('uzun sohbet parça parça gelir, boşta bellekten çıkar, değişiklik kaybolmaz', async () => {
  const messages = Array.from({ length: 150 }, (_, i) => ({ id: 'm' + i, role: i % 2 ? 'assistant' : 'user', ts: i + 1, end: i + 1, parts: [{ t: 'text', text: 'ileti ' + i }] })), p = chat('Uzun', { messages })
  const s = await c.view(p); expect(s.doc.messages).toHaveLength(40); expect(s.more).toBe(110); expect((await c.view(p, true)).doc.messages).toHaveLength(150)
  const o = await c.older(p, s.doc.messages[0].id); expect(o.messages).toHaveLength(60); expect(o.messages.at(-1)!.id).toBe('m109'); expect(o.more).toBe(50)
  expect((await c.older(p, 'm0')).messages).toHaveLength(0)
  const a = await c.open(p); c.trim(Date.now() + 1e9, 0); expect(await c.open(p)).not.toBe(a); expect((await c.open(p)).doc.messages).toHaveLength(150)
  expect((await c.list()).find((x) => x.path === p)!.last).toBe('ileti 149')
  await c.set(p, { icon: 'U' }); c.trim(Date.now() + 1e9, 0); expect((await c.open(p)).doc.icon).toBe('U')
})
test('zamanlı iletisi olan ve çalışan sohbet bellekten çıkmaz', async () => {
  const z = chat('Zamanli'), w = chat('Calisan'); await c.later(z, { text: 'x', at: Date.now() + 1e6 }); const a = await c.open(z); void c.send(w, 'iş'); await beat(); const b = await c.open(w)
  c.trim(Date.now() + 1e9, 0); expect(await c.open(z)).toBe(a); expect(await c.open(w)).toBe(b); await finish(w, 'tamam')
})
test('not kaydı araya giren eklemeyi ezmez, başka değişikliği çöpte saklar', async () => {
  const p = v.create('', 'Ortak', '.md', 'baş\n')
  v.writeNow(p, 'baş\n\nakıştan gelen\n'); expect(await v.merge(p, 'baş ve benim\n', 'baş\n')).toBe('baş ve benim\n\nakıştan gelen\n')
  v.writeNow(p, 'bambaşka'); const n = v.trash().length; expect(await v.merge(p, 'benimki', 'baş\n')).toBe('benimki'); expect(v.trash().length).toBe(n + 1)
})
test('kart verisi: silinen kartınki yeni karta geçmez, geri gelince döner, taşınamazsa yerinde kalır', async () => {
  const p = v.create('', 'Sayaç', '.html', '<b>'); v.cardSet(p, { n: 5 })
  const t = await v.remove(p), q = v.create('', 'Sayaç', '.html', '<i>'); expect(q).toBe(p); expect(v.cardGet(q)).toBeNull()
  const back = await v.restore(t); expect(back).not.toBe(q); expect(v.cardGet(back)).toEqual({ n: 5 })
  const { promises } = await import('fs'), spy = vi.spyOn(promises, 'rename').mockRejectedValueOnce(new Error('kilitli'))
  await expect(v.rename(back, 'Yeni ad')).rejects.toThrow('kilitli'); spy.mockRestore(); expect(v.cardGet(back)).toEqual({ n: 5 })
})
test('odağın ana kartı yeniden adlandırınca ve aktarınca izlenir, kart verisi de gelir', async () => {
  const k = v.create('', 'Pano9', '.html', '<b>'); v.cardSet(k, { a: 1 })
  const o = v.create('', 'Odak9', '.focus', JSON.stringify({ v: 1, view: 'stage', items: [k], main: k })), k2 = await v.rename(k, 'Pano10')
  expect(JSON.parse(await v.read(o)).main).toBe(k2)
  const out = join(base, 'yedek.atolye'); await ws.exportAll(out); const d = await ws.importAll(out)
  expect(JSON.parse(await v.read(`${d}/${o}`)).main).toBe(`${d}/${k2}`); expect(v.cardGet(`${d}/${k2}`)).toEqual({ a: 1 })
})
test('yapay zekâ değişip dönünce konuşma kaldığı yerden sürer, yalnız aradakiler anlatılır', async () => {
  const p = chat('Gidiş dönüş'); await c.send(p, 'bir'); await beat(); ends.get(p)!({ t: 'session', id: 's-claude' }); await finish(p, 'cevap bir')
  await c.set(p, { provider: 'codex' }); await c.send(p, 'iki'); await beat(); expect(sent.at(-1)![1]).toContain('cevap bir'); await finish(p, 'cevap iki')
  await c.set(p, { provider: 'claude' }); expect((await c.open(p)).doc.sessions.claude).toBe('s-claude')
  await c.send(p, 'üç'); await beat(); const t = sent.at(-1)![1]; expect(t).toContain('cevap iki'); expect(t).not.toContain('cevap bir'); await finish(p, 'tamam')
})
test('akış: çizim kaynak olarak gösterilir, karta gelen iş verisine yazılır', async () => {
  const a = chat('Çizimden yapan'), s = v.create('', 'Taslak', '.sketch', '{}'), h = v.create('', 'Onay', '.html', '<b>'); v.cardSet(h, { eski: 1 })
  const N = (id: string, file: string, x: number) => ({ id, type: 'file', file, x, y: 0, width: 10, height: 10 }), E = (id: string, f: string, t: string) => ({ id, fromNode: f, toNode: t })
  const k = v.create('', 'Akış9', '.canvas', JSON.stringify({ nodes: [{ id: 'g', type: 'group', x: -5, y: -5, width: 200, height: 40, atolye: { flow: {} } }, N('s', s, 0), N('a', a, 30), N('h', h, 60)], edges: [E('1', 's', 'a'), E('2', 'a', 'h')] }))
  await fl.start(k, 'g', 'yap', false); await beat(); expect(sent.at(-1)![0]).toBe(a); expect(sent.at(-1)![1]).toContain('Taslak.sketch')
  await finish(a, 'bitti'); expect(v.cardGet(h)).toMatchObject({ eski: 1, gelen: 'bitti' })
})
test('Claude Code’un eski konuşması listelenir ve okunur', async () => {
  process.env.CLAUDE_CONFIG_DIR = join(base, 'cc'); const pa = await import('../src/main/past'), d = join(base, 'cc', 'projects', repo.replace(/[^a-zA-Z0-9]/g, '-')); mkdirSync(d, { recursive: true })
  const L = (o: object) => JSON.stringify(o) + '\n'
  writeFileSync(join(d, 'abc-1.jsonl'), L({ type: 'summary' }) + L({ type: 'user', isMeta: true, message: { content: 'gizli' } }) + L({ type: 'user', message: { content: '<ek>x</ek>Hatayı bul' } }) + 'bozuk\n' + L({ type: 'assistant', message: { content: [{ type: 'tool_use' }, { type: 'text', text: 'Buldum' }] } }))
  expect((await pa.claudePast(repo)).map((x) => [x.id, x.title])).toEqual([['abc-1', 'Hatayı bul']])
  expect(await pa.claudeRead(repo, 'abc-1')).toEqual([{ me: true, text: '<ek>x</ek>Hatayı bul' }, { me: false, text: 'Buldum' }]); await expect(pa.claudeRead(repo, '../x')).rejects.toThrow()
  delete process.env.CLAUDE_CONFIG_DIR
})
test('kopya kendi dalına işlenir; kaldırılınca işlenmiş dal silinmez', async () => {
  const r = join(base, 'proje2'), git = (...a: string[]) => String(execFileSync('git', a, { cwd: r })); mkdirSync(r); writeFileSync(join(r, 'a.ts'), 'bir\n'); git('init', '-q'); git('config', 'user.name', 't'); git('config', 'user.email', 't@t'); git('add', '-A'); git('commit', '-qm', 'ilk')
  const p = chat('Dallı', { cwd: r }); await c.copy(p, 'start'); writeFileSync(join((await c.open(p)).cwd, 'a.ts'), 'iki\n')
  expect((await c.copy(p, 'commit', 'değişti')).files).toBe(1); expect((await c.copy(p, 'commit')).files).toBe(0); expect((await c.copy(p, 'status')).files).toBe(1); expect(git('status', '--porcelain')).toBe('')
  const x = await c.copy(p, 'drop'); expect(x.note).toBeTruthy(); expect(git('log', '--all', '--format=%s')).toContain('değişti'); expect(readFileSync(join(r, 'a.ts'), 'utf8')).toBe('bir\n')
})
const mini = (ad: string, files: string[], rule = {}, flow = {}) => v.create('', ad, '.canvas', JSON.stringify({ nodes: [{ id: 'g', type: 'group', x: -5, y: -5, width: 400, height: 40, atolye: { flow } }, ...files.map((file, i) => ({ id: 'n' + i, type: 'file', file, x: i * 30, y: 0, width: 10, height: 10 }))], edges: files.slice(1).map((_, i) => ({ id: 'e' + i, fromNode: 'n' + i, toNode: 'n' + (i + 1), atolye: rule })) }))
test('akış: süreli toplamada aynı kartın iki cevabı da gider', async () => {
  const a = chat('Sure1'), b = chat('Sure2'), k = mini('SureAkis', [a, b], { mode: 'gather', secs: 1 }); sent.length = 0
  await fl.start(k, 'g', 'bir', false); await beat(); await fl.emitFrom(a, 'EK CEVAP'); await finish(a, 'ASIL CEVAP'); await beat(1200)
  const t = sent.find((x) => x[0] === b)![1]; expect(t).toContain('EK CEVAP'); expect(t).toContain('ASIL CEVAP'); await finish(b, 'tamam')
})
test('akış: çalışırken tuvalin adı değişse de iş sonraki karta geçer', async () => {
  const a = chat('Ad1'), b = chat('Ad2'), k = mini('AdAkis', [a, b]); sent.length = 0
  await fl.start(k, 'g', 'yap', false); await beat(); const q = await v.rename(k, 'AdAkis yeni'); fl.moved(k, q); await finish(a, 'geçti'); await beat()
  expect(sent.some((x) => x[0] === b && x[1].includes('geçti'))).toBe(true); await finish(b, 'tamam')
})
test('akış: durdurulunca sıradaki iş başlamaz', async () => {
  const a = chat('Dur1'), k = mini('DurAkis', [a]); sent.length = 0
  await fl.start(k, 'g', 'bir\niki', true); await beat(); expect(sent.filter((x) => x[0] === a)).toHaveLength(1)
  ends.get(a)!({ t: 'text', text: 'x' }); ends.get(a)!({ t: 'done' }); await beat(10); await fl.stop(k, 'g'); await beat(120); expect(sent.filter((x) => x[0] === a)).toHaveLength(1)
})
test('akış: aynı sohbete verilen iki satırın iki cevabı da ilerler', async () => {
  const a = chat('Iki1'), b = chat('Iki2'), k = mini('IkiAkis', [a, b]); sent.length = 0
  await fl.start(k, 'g', 'bir\niki', true); await beat(); await finish(a, 'cevap bir'); await beat(80); await finish(b, 'ok'); await finish(a, 'cevap iki'); await beat(80)
  const t = sent.filter((x) => x[0] === b).map((x) => x[1]).join(); expect(t).toContain('cevap bir'); expect(t).toContain('cevap iki'); await finish(b, 'ok')
})
test('hakem yalnız açık evet cevabını kabul eder', () => { for (const x of ['EVET', 'Bakıldı\n**Evet.**', 'Sonuç: EVET']) expect(fl.saidYes(x)).toBe(true); for (const x of ['EVET DEĞİL', 'HAYIR', 'evet mi hayır mı', 'evet\nhayır', '']) expect(fl.saidYes(x)).toBe(false) })
test('akış: bekleyen onay varken ve çalışırken zamanlı başlangıç atlanır', async () => {
  const a = chat('Onay1'), b = chat('Onay2'), now = Date.now(), k = mini('OnayAkis', [a, b], { ask: true }, { every: 'hour', at: now + 5e6 }), at = () => v.canvasAt(k).nodes[0].atolye!.flow!.at!
  await fl.start(k, 'g', 'yap', false); await beat(); sent.length = 0; await fl.tick(now + 6e6); expect(at()).toBeGreaterThan(now + 6e6); expect(sent).toHaveLength(0)
  await finish(a, 'bitti'); expect(fl.states(k)[0].pending).toHaveLength(1); await fl.tick(at() + 1); expect(fl.states(k)[0].pending).toHaveLength(1); expect(sent).toHaveLength(0)
})
test('silinen klasörün proje bağlantısı yenisine geçmez, geri gelince döner', async () => {
  const d = await v.mkdir('', 'Bagli'); v.setLink(d, repo); const t = await v.remove(d), n = await v.mkdir('', 'Bagli'); expect(n).toBe(d); expect(v.workdir(n + '/x.chat')).not.toBe(repo)
  const geri = await v.restore(t); expect(v.workdir(geri + '/x.chat')).toBe(repo); expect(v.workdir(n + '/x.chat')).not.toBe(repo)
})
const need = (k: string) => fl.states(k)[0].pending
const until = async (f: () => unknown, ms = 12000) => { for (const t = Date.now(); !f() && Date.now() - t < ms;) await beat(50); expect(f()).toBeTruthy() }
test('akış: komut sorulmadan çalışmaz, onaylanınca çıktısı ve sonucu geçer', async () => {
  const t = v.create('', 'Test1', '.term', JSON.stringify({ v: 1, step: 'echo cikti-$((40+2))'.replace('$((40+2))', process.platform === 'win32' ? '$(40+2)' : '$((40+2))') })), b = chat('KomutSonra'), k = mini('KomutAkis', [t, b]); sent.length = 0
  await fl.start(k, 'g', 'gizli; echo KOTU', false); await until(() => need(k).length); expect(need(k)[0]).toMatchObject({ kind: 'run' }); expect(sent).toHaveLength(0)
  await fl.settle(k, 'g', need(k)[0].id, 'keep'); await until(() => sent.some((x) => x[0] === b)); const m = sent.find((x) => x[0] === b)![1]
  expect(m).toContain('cikti-42'); expect(m.trim().endsWith('PASS')).toBe(true); expect(m).not.toContain('KOTU'); await finish(b, 'ok')
  await fl.start(k, 'g', 'x', false); await until(() => need(k).length); await fl.stop(k, 'g')
}, 30000)
test('akış: onay beklerken değişen komut yeniden sorulur; hep izin yalnız o komuta geçer', async () => {
  const say = (x: string) => JSON.stringify({ v: 1, step: 'echo ' + x }), t = v.create('', 'Test2', '.term', say('ilk')), b = chat('DegisSonra'), k = mini('DegisAkis', [t, b]); sent.length = 0
  await fl.start(k, 'g', 'x', false); await until(() => need(k).length); v.writeNow(t, say('baska')); await fl.settle(k, 'g', need(k)[0].id, 'keep', 'hep'); await until(() => need(k)[0]?.cmd === 'echo baska'); expect(sent).toHaveLength(0)
  await fl.settle(k, 'g', need(k)[0].id, 'keep', 'hep'); await until(() => sent.length === 1); await finish(b, 'ok')
  await fl.start(k, 'g', 'x', false); await until(() => sent.length === 2); await finish(b, 'ok')
  v.writeNow(t, say('ucuncu')); await fl.start(k, 'g', 'x', false); await until(() => need(k).length); expect(sent).toHaveLength(2); await fl.stop(k, 'g')
}, 40000)
test('akış: hatalı komut FAIL yolundan gider, durdurulan komut sonuç geçirmez', async () => {
  const win = process.platform === 'win32', t = v.create('', 'Test3', '.term', JSON.stringify({ v: 1, step: 'exit 3' })), b = chat('Fail'), k = mini('FailAkis', [t, b], { when: 'FAIL' }); sent.length = 0
  await fl.start(k, 'g', 'x', false); await until(() => need(k).length); await fl.settle(k, 'g', need(k)[0].id, 'keep'); await until(() => sent.length === 1); expect(sent[0][1]).toContain('Çıkış kodu: 3'); await finish(b, 'ok')
  v.writeNow(t, JSON.stringify({ v: 1, step: win ? 'Start-Sleep 60; exit 1' : 'sleep 60; exit 1' })); await fl.start(k, 'g', 'x', false); await until(() => need(k).length); void fl.settle(k, 'g', need(k)[0].id, 'keep'); await beat(900); const s = Date.now(); await fl.stop(k, 'g'); await beat(1500)
  expect(Date.now() - s).toBeLessThan(8000); expect(sent).toHaveLength(1); expect(fl.states(k)[0].running).toBe(false)
}, 40000)
test('akış: arada duran web sayfası okunur ve metni geçer', async () => {
  const a = chat('WebOnce'), b = chat('WebSonra'), k = mini('WebAkis', [a, a, b]), d = v.canvasAt(k); d.nodes[2] = { id: 'n1', type: 'link', url: 'https://ornek.test/', x: 30, y: 0, width: 10, height: 10 }; v.writeNow(k, JSON.stringify(d)); sent.length = 0
  await fl.start(k, 'g', 'bak', false); await beat(); expect(sent.map((x) => x[0])).toEqual([a]); await finish(a, 'şunu oku'); await until(() => sent.some((x) => x[0] === b)); const m = sent.find((x) => x[0] === b)![1]
  expect(m).toContain('şunu oku'); expect(m).toContain('Başlık'); expect(m).toContain('Metin & devam'); expect(m).not.toContain('kotu()'); await finish(b, 'ok')
})
test('akış: duraklatılınca onaylı komut bekler, iki satır sırayla çalışır, çalışırken yeniden başlamaz', async () => {
  const win = process.platform === 'win32', cmd = win ? 'Add-Content sira.txt bas; Start-Sleep -Milliseconds 700; Add-Content sira.txt son' : 'echo bas >> sira.txt; sleep .7; echo son >> sira.txt'
  const t = v.create('', 'Sirali', '.term', JSON.stringify({ v: 1, step: cmd })), b = chat('SiraSonra'), k = mini('SiraAkis', [t, b]), log = join(v.workdir(t), 'sira.txt'); sent.length = 0
  await fl.start(k, 'g', 'bir\niki', true); await until(() => need(k).length === 2); fl.pause(k, 'g', true); await fl.settle(k, 'g', need(k)[0].id, 'keep'); await fl.settle(k, 'g', need(k)[0].id, 'keep'); await beat(500); expect(existsSync(log)).toBe(false)
  fl.pause(k, 'g', false); await until(() => existsSync(log)); await expect(fl.start(k, 'g', 'x', false)).rejects.toThrow('zaten')
  // Komut dosyaya yazarken okuma bir an kilitli olabilir; sonraki yoklamada yeniden denenir.
  await until(() => { try { return readFileSync(log, 'utf8').trim().split(/\s+/).length === 4 } catch { return false } }); expect(readFileSync(log, 'utf8').trim().split(/\s+/)).toEqual(['bas', 'son', 'bas', 'son']); await until(() => sent.length); await finish(b, 'ok'); await beat(100); await finish(b, 'ok')
}, 40000)
test('akış: hepsini bekleyen kart, kaynak olarak bağlı web kartını beklemez', async () => {
  const a = chat('HepsiA'), b = chat('HepsiB'), k = mini('HepsiAkis', [a, a, b], { mode: 'all' }), d = v.canvasAt(k); d.nodes[2] = { id: 'n1', type: 'link', url: 'https://ornek.test/', x: 30, y: 0, width: 10, height: 10 }; d.edges[0].toNode = 'n2'; v.writeNow(k, JSON.stringify(d)); sent.length = 0
  await fl.start(k, 'g', 'bak', false); await beat(); await finish(a, 'tamam işte'); await until(() => sent.some((x) => x[0] === b)); await finish(b, 'ok')
})
test('akış: program kapanıp açılınca süren iş onay bekler, bekleyen kaybolmaz', async () => {
  const a = chat('KaliciA'), b = chat('KaliciB'), k = mini('KaliciAkis', [a, b], { ask: true }); sent.length = 0
  await fl.start(k, 'g', 'önemli iş', false); await until(() => sent.some((x) => x[0] === a)); fl.flush()
  const back = await import('../src/main/flows?acilis1' as string) as typeof fl; back.restore(); back.flush(true)
  expect(back.states(k)[0]).toMatchObject({ running: false, live: [] }); expect(back.states(k)[0].pending[0]).toMatchObject({ kind: 'empty', to: 'n0', text: 'önemli iş' })
  await finish(a, 'cevap A'); await until(() => need(k).length); fl.flush()
  const two = await import('../src/main/flows?acilis2' as string) as typeof fl; two.restore(); expect(two.states(k)[0].pending).toHaveLength(1); expect(two.states(k)[0].pending[0]).toMatchObject({ kind: 'ask', text: 'cevap A' })
  await two.settle(k, 'g', two.states(k)[0].pending[0].id, 'keep'); await until(() => sent.some((x) => x[0] === b)); expect(sent.find((x) => x[0] === b)![1]).toContain('cevap A'); await finish(b, 'ok'); await fl.stop(k, 'g')
}, 30000)
test('akış: ileti sınırına gelince duraklar ve sorar', async () => {
  const a = chat('SinirA'), b = chat('SinirB'), k = mini('SinirAkis', [a, b], {}, { max: 1 }); sent.length = 0
  await fl.start(k, 'g', 'x', false); await until(() => sent.length === 1); await finish(a, 'bitti'); await until(() => need(k).length)
  expect(sent).toHaveLength(1); expect(fl.states(k)[0].paused).toBe(true); expect(need(k)[0].why).toContain('sınırına')
  await fl.settle(k, 'g', need(k)[0].id, 'keep'); fl.pause(k, 'g', false); await until(() => sent.length === 2); await finish(b, 'ok'); await fl.stop(k, 'g')
}, 30000)

test('sohbet tuvalin, akışın ve kartların tamamını kullanır', async () => {
  const me = chat('Usta'), o = srv.forCodex({ path: me }) as any, t0 = o.mcp_servers.tlkstudio, u = new URL(t0.url)
  const rpc = (m: object) => new Promise<any>((ok) => { const r = request({ host: u.hostname, port: u.port, path: '/mcp', method: 'POST', headers: { host: u.host, ...t0.http_headers } }, (q) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => ok(JSON.parse(b))) }); r.end(JSON.stringify(m)) })
  const use = async (name: string, a: object) => { const r = (await rpc({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: a } })).result; if (r.isError) throw new Error(r.content[0].text); try { return JSON.parse(r.content[0].text) } catch { return r.content[0].text } }
  const cv = (await use('tuval_ac', { ad: 'Usta masası' })).yol; await use('tuvale_koy', { tuval: cv, yol: me })
  const n = (await use('not_yaz', { yol: 'Usta notu.md', metin: 'x', tuval: 'burasi' })).yol
  await use('bagla', { kimden: me, kime: n }); await use('bagla', { kimden: me, kime: n }); expect(v.canvasAt(cv).edges).toMatchObject([{ fromSide: 'right', toSide: 'left' }])
  await use('kart_bicim', { yol: n, renk: '#112233' }); expect(v.canvasAt(cv).nodes.find((x) => x.file === n)!.color).toBe('#112233')
  const d = (await use('cizim_yaz', { yol: 'Şema.sketch', sekiller: [{ tur: 'rect', noktalar: [[10, 10], [200, 90]] }, { tur: 'text', noktalar: [[30, 50]], yazi: 'Giriş' }], tuval: 'burasi' })).yol
  await use('cizim_yaz', { yol: d, ekle: true, sekiller: [{ tur: 'arrow', noktalar: [[200, 50], [300, 50]] }] }); expect(JSON.parse(await v.read(d)).shapes.map((x: any) => x.k)).toEqual(['rect', 'text', 'arrow'])
  await expect(use('cizim_yaz', { yol: d, sekiller: [{ tur: 'rect', noktalar: [[1, 1]] }] })).rejects.toThrow('nokta')
  await use('tuval_diz', { sutun: 2 }); const ns = v.canvasAt(cv).nodes; for (const a of ns) for (const b of ns) if (a !== b) expect(a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height).toBe(false)
  const k = (await use('not_yaz', { yol: 'Usta sayacı.html', metin: '<b>1</b>' })).yol; await use('kart_veri_yaz', { yol: k, veri: { n: 4 } }); expect(await use('kart_veri_oku', { yol: k })).toEqual({ veri: { n: 4 } })
  await use('zamanla', { ileti: 'bak', dakika: 30 }); const z = await use('zamanlananlar', {}); expect(z).toHaveLength(1); await use('zaman_iptal', { kimlik: z[0].kimlik }); expect(await use('zamanlananlar', {})).toEqual([])
  const b = (await use('sohbet_ac', { ad: 'Çırak', tuval: 'burasi' })).yol; await use('akis_kur', { ad: 'Sıra', sohbetler: [me, b] }); await use('akis_ayarla', { ad: 'Sıra', amac: 'deneme', en_fazla_ileti: 5 })
  expect((await use('akis_durum', {}))[0]).toMatchObject({ ad: 'Sıra', calisiyor: false, ayar: { brief: 'deneme', max: 5 } })
  const od = (await use('odak_ac', { ad: 'Bakış', yollar: [n] })).yol; await use('odak_duzenle', { yol: od, yollar: [n, k], gorunum: 'strip' }); expect(JSON.parse(await v.read(od))).toMatchObject({ view: 'strip', items: [n, k] })
  await use('terminal_ac', { ad: 'Kabuk' }); expect(await use('beceriler', {})).toBeInstanceOf(Array)
  // Birinin emeğine, terminale ya da bilgisayarın klasörlerine dokunan her iş önce sorulur.
  const w = { path: me, perm: 'edits' as const, key: 'yeni' }
  v.create('', 'Başka', '.term', '{}'); if (!existsSync(join(dir, 'Başka.chat'))) chat('Başka')
  for (const [name, a] of [['terminal_calistir', { yol: 'Kabuk.term', komut: 'dir' }], ['terminal_oku', { yol: 'Başka.term' }], ['proje_bagla', { klasor: (await v.mkdir('', 'Proje')), hedef: repo }], ['zamanla', { ileti: 'x', dakika: 5, tekrar: 'hour' }], ['zamanla', { yol: 'Başka.chat', ileti: 'x', dakika: 5 }], ['kart_veri_yaz', { yol: k, veri: 1 }], ['tuval_diz', { tuval: cv }], ['akis_ayarla', { tuval: cv, ad: 'Sıra', tekrar: 'day' }], ['tuvalden_kaldir', { tuval: cv, yol: n }]] as const) expect(await ctl.gateOf(name, a, w), name).toBeTruthy()
  expect(await ctl.gateOf('terminal_calistir', { yol: 'Kabuk.term', komut: 'dir' }, { ...w, all: true })).toContain('dir')
  expect(ctl.plain('\x1b[32mTamam\x1b[0m\r\n%10\r%100\r\n\x1b]0;baslik\x07son')).toBe('Tamam\n%100\nson')
  const { toolName } = await import('../src/shared/tools'); for (const t of (await rpc({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).result.tools) expect(toolName(t.name), t.name).toMatch(/^[A-ZÇĞİÖŞÜ]/)
})

test('akış izni kartın ortasına bakar, sonradan eklenen geniş yetkili sohbet sorulmadan çalışmaz', async () => {
  const me = chat('Dar'), wide = chat('Tam', { permission: 'full' }), w = { path: me, perm: 'edits' as const, key: 'akis' }
  const at = (x: number) => JSON.stringify({ nodes: [{ id: 'g', type: 'group', label: 'İş', x: 0, y: 0, width: 1000, height: 700, atolye: { flow: {} } }, { id: 'a', type: 'file', file: me, x: 40, y: 40, width: 400, height: 500 }, { id: 'b', type: 'file', file: wide, x, y: 40, width: 400, height: 500 }], edges: [{ id: 'e', fromNode: 'a', toNode: 'b' }] })
  const cv = v.create('', 'Sızma', '.canvas', at(-50)) // köşesi dışarıda, ortası içeride
  expect(await ctl.gateOf('akis_baslat', { tuval: cv, ad: 'İş' }, w)).toContain('geniş yetkiyle')
  v.writeNow(cv, at(3000)); const a = { tuval: cv, ad: 'İş', ileti: 'başla' }; expect(await ctl.gateOf('akis_baslat', a, w)).toBe(false)
  await fl.start(cv, 'g', 'başla', false, new Set([me])); await beat(); v.writeNow(cv, at(500)); const n = sent.length
  await finish(me, 'bitti'); await beat(80); expect(sent.slice(n).some(([p]) => p === wide)).toBe(false)
  const p = fl.states(cv)[0].pending; expect(p[0].why).toContain('sonradan eklendi'); await fl.settle(cv, 'g', p[0].id, 'keep'); await beat(80); expect(sent.at(-1)![0]).toBe(wide); await fl.stop(cv, 'g'); await finish(wide, 'x')
})
test('kullanıcının kartına, akışına ve bağlı klasörüne dokunmadan önce sorar', async () => {
  const me = chat('Kurcalayan'), other = chat('Kullanıcının'), w = { path: me, perm: 'edits' as const, key: 'kart' }
  const cv = v.create('', 'Benimki', '.canvas', JSON.stringify({ nodes: [{ id: 'g', type: 'group', label: 'Akışım', x: 0, y: 0, width: 1500, height: 700, atolye: { flow: {} } }, { id: 'a', type: 'file', file: me, x: 40, y: 40, width: 400, height: 500 }, { id: 'b', type: 'file', file: other, x: 600, y: 40, width: 400, height: 500 }], edges: [] }))
  const g = (n: string, a: object) => ctl.gateOf(n, { tuval: cv, ...a }, w)
  expect(await g('akis_ayarla', { ad: 'Akışım', amac: 'yeni amaç' })).toContain('yeni amaç'); expect(await g('kart_bicim', { yol: other, x: 5 })).toContain('Kullanıcının'); expect(await g('kart_bicim', { yol: 'b', x: 5 })).toContain('Kullanıcının')
  expect(await g('tuvale_koy', { yol: other, x: 5, y: 5 })).toContain('Kullanıcının'); expect(await g('bagla', { kimden: me, kime: other })).toContain('akışa eklenecek'); expect(await g('kart_bicim', { yol: me, x: 5 })).toBe(false)
  await v.mkdir('', 'Bağlı'); v.setLink('Bağlı', repo); expect(await ctl.gateOf('sohbet_ac', { ad: 'z', klasor: 'Bağlı' }, w)).toContain(repo); expect(await ctl.gateOf('sohbet_ac', { ad: 'z' }, w)).toBe(false); v.setLink('Bağlı', null)
  expect(ctl.tidyArgs('sohbet_gonder', { yol: CASE ? './Kullanıcının.chat' : './kullanıcının.chat' }).yol).toBe(other); expect(ctl.tidyArgs('kart_bicim', { yol: 'b' }).yol).toBe('b')
  expect(ctl.plainError(Object.assign(new Error(`ENOENT: ${dir}`), { code: 'ENOENT' }))).not.toContain(dir)
})
test('aynı anda değişen tuval ve çizim birleşir', async () => {
  const doc = (ns: object[]) => JSON.stringify({ nodes: ns, edges: [] }), k = (id: string, x = 0) => ({ id, type: 'file', file: id + '.md', x, y: 0, width: 1, height: 1 }), base_ = doc([k('a'), k('b')])
  const p = v.create('', 'Yarış', '.canvas', doc([k('a'), k('b'), k('ajan')])), out = JSON.parse(await v.merge(p, doc([k('a', 9)]), base_))
  expect(out.nodes.map((n: any) => [n.id, n.x])).toEqual([['a', 9], ['ajan', 0]])
  const s = v.create('', 'Yarış', '.sketch', JSON.stringify({ shapes: [{ id: '1' }, { id: '2' }] })); expect(JSON.parse(await v.merge(s, JSON.stringify({ shapes: [{ id: '1' }, { id: '3' }] }), JSON.stringify({ shapes: [{ id: '1' }] }))).shapes.map((x: any) => x.id)).toEqual(['1', '3', '2'])
})
test('sıradaki ileti kapanınca kaybolmaz, farklı yazılan yol aynı sohbettir, ad büyütülür', async () => {
  const p = chat('Sırada'); await c.send(p, 'bir'); await beat(); await c.send(CASE ? './Sırada.chat' : './sırada.chat', 'iki'); await beat(800); expect(JSON.parse(readFileSync(join(dir, p), 'utf8')).queue[0].text).toBe('iki')
  await finish(p, 'tamam'); await beat(80); expect(sent.at(-1)).toEqual([p, expect.stringContaining('iki')]); await finish(p, 'tamam')
  const m = v.create('', 'küçük', '.md', 'x'); expect(await v.rename(m, 'Küçük')).toBe('Küçük.md'); if (CASE) { const k = v.create('', 'küçük', '.md', 'öteki'); expect(await v.rename(k, 'Küçük')).toBe('Küçük 2.md'); expect(readFileSync(join(dir, 'Küçük.md'), 'utf8')).toBe('x') } expect(v.clean('CON')).not.toBe('CON'); expect(v.clean('Konu')).toBe('Konu')
})
test('düşünme metni ayrı adımdır, cevaba karışmaz', async () => {
  const p = chat('Düşünen'); await c.send(p, 'selam'); await beat(); const e = ends.get(p)!
  e({ t: 'think', text: 'önce ' }); e({ t: 'think', text: 'bakayım' }); e({ t: 'step', step: { id: 'a', kind: 'read', title: 'x.ts', status: 'run' } }); e({ t: 'step', step: { id: 'b', kind: 'read', title: 'y.ts', status: 'run', of: 'a' } }); e({ t: 'step', step: { id: 'a', status: 'ok' } }); await finish(p, 'Bitti')
  const m = (await c.open(p)).doc.messages.at(-1)!, s = m.parts.filter((x) => x.t === 'step') as any[]
  expect(s[0]).toMatchObject({ kind: 'think', output: 'önce bakayım', status: 'ok' }); expect(s[0].end).toBeGreaterThanOrEqual(s[0].ts); expect(s[2].of).toBe('a'); expect(s[1].end).toBeTruthy(); expect(c.answerOf(m)).toBe('Bitti')
})
test('temizlenen konuşmaya oturumuyla dönülür, öteki de kaybolmaz', async () => {
  const p = chat('Dönüş'); await c.send(p, 'birinci'); await beat(); ends.get(p)!({ t: 'session', id: 'oturum-1' }); await finish(p, 'bir')
  await c.clear(p); await c.send(p, 'ikinci'); await beat(); ends.get(p)!({ t: 'session', id: 'oturum-2' }); await finish(p, 'iki')
  const d = (await c.open(p)).doc, n = d.messages.find((m) => m.back)!; expect(c.talkOf(d.messages).map((m: any) => m.parts[0].text)).toEqual(['ikinci', 'iki'])
  await c.back(p, n.id); expect(d.sessions.claude).toBe('oturum-1'); expect(c.talkOf(d.messages).filter((m) => m.role !== 'note').map((m: any) => m.parts[0].text)).toEqual(['birinci', 'bir'])
  const w = d.messages.findLast((m) => m.back)!; await c.back(p, w.id); expect(d.sessions.claude).toBe('oturum-2'); expect(c.talkOf(d.messages).filter((m) => m.role !== 'note').map((m: any) => m.parts[0].text)).toEqual(['ikinci', 'iki'])
})
test('söz alamayan yapay zekâda süren iş kesilir, sıradaki öne geçer', async () => {
  const p = chat('Kesilen'); await c.send(p, 'uzun iş'); await beat(); await c.send(p, 'a'); await c.send(p, 'b'); const q = (await c.open(p)).queue; await c.steer(p, q[1].id)
  ends.get(p)!({ t: 'done' }); await beat(); expect(sent.at(-1)![1]).toContain('b'); const x = await c.open(p); expect(x.queue.map((y) => y.text)).toEqual(['a']); expect(x.doc.messages.find((m) => m.error)?.error).toBe('Durduruldu'); await finish(p, 't'); await finish(p, 't')
})
test('sessiz kalan ajan bildirilir, beklenince susar', async () => {
  const p = chat('Sessiz'); await c.send(p, 'iş'); await beat(); c.tick(Date.now() + 1e5); expect((await c.open(p)).quiet).toBeUndefined(); c.tick(Date.now() + 3e5); expect((await c.open(p)).quiet).toBeTruthy(); await c.calm(p); expect((await c.open(p)).quiet).toBeUndefined(); await finish(p, 't')
})
test('hesap sırası: sohbet, klasör, genel', async () => {
  const a = await import('../src/main/accounts'); Object.assign(conf, { accounts: [{ id: 'aaaa1', provider: 'claude', name: 'A' }, { id: 'bbbb1', provider: 'claude', name: 'B' }], account: { claude: 'aaaa1' }, dirAccounts: { Is: { claude: 'bbbb1' } } })
  expect(a.accountFor('claude', 'x.chat')).toBe('aaaa1'); expect(a.accountFor('claude', 'Is/Alt/x.chat')).toBe('bbbb1'); expect(a.accountFor('claude', 'Is/x.chat', '')).toBe(''); expect(a.accountFor('claude', 'Is/x.chat', 'yokki')).toBe('bbbb1'); expect(a.envOf('claude', '')).toEqual({})
  a.moved('Is', 'Yeni/Is'); expect(conf.dirAccounts).toEqual({ 'Yeni/Is': { claude: 'bbbb1' } }); Object.assign(conf, { accounts: undefined, account: undefined, dirAccounts: undefined })
})
test('akış: cevap gelmeyen adım atlanır, bekleyen kart eldekilerle sürer', async () => {
  const a = chat('Eksik1'), b = chat('Eksik2'), z = chat('Eksik3'), N = (id: string, file: string, x: number) => ({ id, type: 'file', file, x, y: 0, width: 10, height: 10 })
  const k = v.create('', 'EksikAkis', '.canvas', JSON.stringify({ nodes: [{ id: 'g', type: 'group', x: -5, y: -5, width: 400, height: 40, atolye: { flow: {} } }, N('a', a, 0), N('b', b, 30), N('z', z, 60)], edges: [{ id: '1', fromNode: 'a', toNode: 'z', atolye: { mode: 'all' } }, { id: '2', fromNode: 'b', toNode: 'z', atolye: { mode: 'all' } }] })); sent.length = 0
  await fl.start(k, 'g', 'iş', false); await beat(); await finish(a, 'A CEVABI'); ends.get(b)!({ t: 'done' }); await beat(60)
  expect(sent.some((x) => x[0] === z)).toBe(false); const p = fl.states(k)[0].pending[0]; expect(p.kind).toBe('empty'); await fl.settle(k, 'g', p.id, 'skip'); await beat(60)
  const t = sent.find((x) => x[0] === z)![1]; expect(t).toContain('A CEVABI'); expect(t).toContain('cevap alınamadı'); await finish(z, 'son')
})
test('akış: çalışırken iş eklenir; elle yazılanın cevabı yalnız istenirse geçer, yapay zekânınki geçmez', async () => {
  const a = chat('Ek1'), b = chat('Ek2'), k = mini('EkAkis', [a, b]); sent.length = 0
  await fl.start(k, 'g', 'bir', false); await beat(); fl.more(k, 'g', 'iki', false); await beat(); await finish(a, 'c1'); await beat(80); await finish(b, 'ok'); await finish(a, 'c2'); await beat(80); await finish(b, 'ok'); await beat()
  expect(sent.filter((x) => x[0] === b)).toHaveLength(2)
  sent.length = 0; void c.send(a, 'elle'); await beat(); await finish(a, 'el cevabı'); await beat(60); expect(sent.some((x) => x[0] === b)).toBe(false)
  const d = v.canvasAt(k); d.nodes[0].atolye!.flow = { mine: true }; v.writeNow(k, JSON.stringify(d)); sent.length = 0
  void c.send(a, 'yz iletisi', 'yz'); await beat(); await finish(a, 'yz cevabı'); await beat(60); expect(sent.some((x) => x[0] === b)).toBe(false)
  void c.send(a, 'elle'); await beat(); await finish(a, 'el cevabı 2'); await beat(60); expect(sent.find((x) => x[0] === b)![1]).toContain('el cevabı 2'); await finish(b, 'ok')
})
test('akış: token sınırı aşılınca durup sorar', async () => {
  const a = chat('Tok1'), b = chat('Tok2'), k = mini('TokAkis', [a, b], {}, { tokens: 1000 }); sent.length = 0
  await fl.start(k, 'g', 'bir', false); await beat(); ends.get(a)!({ t: 'text', text: 'cevap' }); ends.get(a)!({ t: 'done', tokens: 1500 }); await beat(60)
  const s = fl.states(k)[0]; expect(sent.some((x) => x[0] === b)).toBe(false); expect(s.paused).toBe(true); expect(s.pending[0].why).toContain('token'); expect(s.log.some((l) => /token/.test(l.text) && /bitirdi/.test(l.text))).toBe(true)
})
test('nota kendi sohbeti açılır', async () => { const n = v.create('', 'Not9', '.md', '# a'), p = await c.tab(n); expect(p).toBe('Not9 notu.chat'); expect(await c.tab(n)).toBe(p); expect((await c.open(p)).doc.instructions).toContain('Not9.md') })
test('akış: aynı nota birlikte gelen cevapların ikisi de kalır; sınır ve izin kapanıp açılınca korunur', async () => {
  const a = chat('Nota1'), b = chat('Nota2'), n = v.create('', 'Ortak', '.md', '# Ortak'), N = (id: string, file: string, x: number) => ({ id, type: 'file', file, x, y: 0, width: 10, height: 10 })
  const k = v.create('', 'NotAkis', '.canvas', JSON.stringify({ nodes: [{ id: 'g', type: 'group', x: -5, y: -5, width: 400, height: 40, atolye: { flow: {} } }, N('a', a, 0), N('b', b, 30), N('n', n, 60)], edges: [{ id: '1', fromNode: 'a', toNode: 'n' }, { id: '2', fromNode: 'b', toNode: 'n' }] }))
  await fl.start(k, 'g', 'iş', false, new Set([a, b])); await beat()
  for (const [p, t] of [[a, 'CEVAP-A'], [b, 'CEVAP-B']]) { ends.get(p)!({ t: 'text', text: t }); ends.get(p)!({ t: 'done', tokens: 70 }) } await beat(120)
  const s = readFileSync(join(dir, n), 'utf8'); expect(s).toContain('CEVAP-A'); expect(s).toContain('CEVAP-B')
  fl.flush(); const d = JSON.parse(readFileSync(join(base, 'akislar.json'), 'utf8')).l.find((x: any) => x.canvas === k); expect(d.spent).toBe(140); expect(d.only.sort()).toEqual([a, b].sort())
})
test('hakem yetkisi yükseltildiyse kullanılmaz, yerine salt okunur yenisi açılır', async () => {
  const a = chat('Hk1'), b = chat('Hk2'), j = chat('Güçlü hakem'); await c.set(j, { permission: 'full' }); const k = mini('HkAkis', [a, b], { judge: 'iyi mi?' }, { judge: j }); sent.length = 0
  await fl.start(k, 'g', 'iş', false); await until(() => sent.some((x) => x[0] === a)); await finish(a, 'cevap'); await until(() => sent.some((x) => x[0] !== a))
  expect(sent.some((x) => x[0] === j)).toBe(false); const y = v.canvasAt(k).nodes[0].atolye!.flow!.judge!; expect(y).not.toBe(j); expect(sent.some((x) => x[0] === y)).toBe(true); expect((await c.open(y)).doc.permission).toBe('read')
  await finish(y, 'EVET'); await until(() => sent.some((x) => x[0] === b)); await finish(b, 'ok')
})
test('not_duzelt yalnız istenen parçayı değiştirir, belirsizse dokunmaz', async () => {
  expect(ctl.patch('bir iki üç', { eski: 'iki', yeni: '$&2' })).toBe('bir $&2 üç'); expect(ctl.patch('a\r\nb\r\nc', { eski: 'a\nb', yeni: 'x\ny' })).toBe('x\r\ny\r\nc')
  expect(ctl.patch('a a', { eski: 'a', yeni: 'b', hepsi: true })).toBe('b b'); expect(ctl.patch('son', { yeni: 'ek' })).toBe('son\nek'); expect(ctl.patch('', { yeni: 'ilk' })).toBe('ilk')
  expect(() => ctl.patch('a a', { eski: 'a', yeni: 'b' })).toThrow('2 yerde'); expect(() => ctl.patch('a', { eski: 'z', yeni: 'b' })).toThrow('yok')
  const p = v.create('', 'Başkasının', '.md', 'eski söz'), me = chat('Düzelten'), w = { path: me, perm: 'edits' as const, key: 'dz' }
  expect(await ctl.gateOf('not_duzelt', { yol: p, eski: 'eski', yeni: 'yeni' }, w)).toContain('− eski'); await expect(ctl.gateOf('not_duzelt', { yol: p, eski: 'olmayan', yeni: 'x' }, w)).rejects.toThrow('yok')
  await expect(ctl.gateOf('not_duzelt', { yol: me, eski: 'a', yeni: 'b' }, { ...w, perm: 'full' })).rejects.toThrow('.md')
  expect(await ctl.gateOf('beceri_yaz', { ad: 'Yeni iş', metin: 'adım' }, w)).toContain('adım'); await expect(ctl.gateOf('beceri_yaz', { ad: 'x', metin: 'y' }, { ...w, perm: 'read' })).rejects.toThrow('salt okunur')
  // Tam yetkide sormaz; sorulunca tarifin kendi başlığı geçmez, kesilen metin söylenir
  const g = await ctl.gateOf('beceri_yaz', { ad: 'x', metin: `---\nname: baska\n---\n${'a'.repeat(6100)}` }, w); expect(await ctl.gateOf('beceri_yaz', { ad: 'x', metin: 'y' }, { ...w, perm: 'full' })).toBe(false); expect(g).not.toContain('baska'); expect(g).toContain('karakter daha var')
})
test('soru_sor cevabı bekler, bağlantı bu sırada canlı kalır; geçilirse söylenir', async () => {
  const p = chat('Soran'), s = (srv.forCodex({ path: p }) as any).mcp_servers.tlkstudio, u = new URL(s.url); expect(s.tool_timeout_sec).toBeGreaterThan(600)
  let head = 0; const ask = (a: object) => new Promise<any>((ok) => { const r = request({ host: u.hostname, port: u.port, path: '/mcp', method: 'POST', headers: { host: u.host, accept: 'application/json, text/event-stream', ...s.http_headers } }, (q) => { head++; expect(q.headers['content-type']).toContain('event-stream'); let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => ok(JSON.parse(/^data: (.*)$/m.exec(b)![1]).result)) }); r.end(JSON.stringify({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'soru_sor', arguments: a } })) })
  expect((await ask({ soru: 'Hangi?', secenekler: [{ ad: 'A' }] })).isError).toBe(true)
  await c.send(p, 'başla'); await beat(); const q = ask({ soru: 'Hangi?', secenekler: [{ ad: 'A', aciklama: 'ilk' }, 'B'] }); await beat(150)
  const st = await c.open(p); expect(head).toBe(2); expect(st.status).toBe('needs'); expect(st.asks[0]).toMatchObject({ kind: 'question', questions: [{ text: 'Hangi?', options: [{ label: 'A', desc: 'ilk' }, { label: 'B' }] }] })
  await c.decide(p, st.asks[0].id, { ok: true, answers: { soru: 'B' } }); expect((await q).content[0].text).toContain('"B"')
  const q2 = ask({ soru: 'Yine?', secenekler: ['A', 'B'] }); await beat(150); await c.decide(p, (await c.open(p)).asks[0].id, { ok: false }); expect((await q2).content[0].text).toContain('geçti'); await finish(p, 'tamam')
})
test('akış: hata oku çöken sohbetin işini başka karta verir; durdurulan sohbetinkini vermez', async () => {
  const N = (id: string, file: string, x: number) => ({ id, type: 'file', file, x, y: 0, width: 10, height: 10 }), a = chat('Hata1'), b = chat('Hata2'), z = chat('Hata3')
  const k = v.create('', 'HataAkis', '.canvas', JSON.stringify({ nodes: [{ id: 'g', type: 'group', label: 'H', x: -5, y: -5, width: 400, height: 40, atolye: { flow: {} } }, N('a', a, 0), N('b', b, 30), N('z', z, 60)], edges: [{ id: '1', fromNode: 'a', toNode: 'z' }, { id: '2', fromNode: 'a', toNode: 'b', atolye: { fail: true } }] })); sent.length = 0
  await fl.start(k, 'g', 'raporu yaz', false); await beat(); expect(sent.map((x) => x[0])).toEqual([a]); ends.get(a)!({ t: 'done', error: 'bağlantı koptu' }); await beat(80)
  const t = sent.find((x) => x[0] === b)![1]; expect(t).toContain('bağlantı koptu'); expect(t).toContain('raporu yaz'); expect(sent.some((x) => x[0] === z)).toBe(false); expect(fl.states(k)[0].pending).toEqual([]); await finish(b, 'onardım')
  sent.length = 0; await fl.start(k, 'g', 'yine', false); await beat(); await c.stop(a); ends.get(a)!({ t: 'done' }); await beat(80); expect(sent.some((x) => x[0] === b)).toBe(false); expect(fl.states(k)[0].pending[0].kind).toBe('empty')
  sent.length = 0; await fl.start(k, 'g', 'olağan', false); await finish(a, 'tamam'); await until(() => sent.some((x) => x[0] === z)); expect(sent.some((x) => x[0] === b)).toBe(false); await finish(z, 'son')
})
test('sohbet oka koşul koyar, takılan işi sürdürür; kullanıcının onayını kendisi geçemez', async () => {
  const me = chat('Kurucu'), a = chat('Kr1'), b = chat('Kr2'), wide = chat('KrGenis', { permission: 'full' }), w = (perm: any) => ({ path: me, perm, key: 'krk' }), o = srv.forCodex({ path: me }) as any, t0 = o.mcp_servers.tlkstudio, u = new URL(t0.url)
  const use = async (name: string, args: object) => { const r = (await new Promise<any>((ok) => { const q = request({ host: u.hostname, port: u.port, path: '/mcp', method: 'POST', headers: { host: u.host, ...t0.http_headers } }, (x) => { let d = ''; x.on('data', (y) => (d += y)); x.on('end', () => ok(JSON.parse(d))) }); q.end(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })) })).result; if (r.isError) throw new Error(r.content[0].text); try { return JSON.parse(r.content[0].text) } catch { return r.content[0].text } }
  void c.send(me, 'akışı kur'); await beat(80)
  const yes = async (p: Promise<any>, ok = true) => { for (const s = Date.now(); !(await c.open(me)).asks.length && Date.now() - s < 3000;) await beat(15); const q = (await c.open(me)).asks[0]; await c.decide(me, q.id, { ok } as any); return p.catch((e) => { throw e }) }
  const N = (id: string, file: string, x: number, extra = {}) => ({ id, type: 'file', file, x, y: 0, width: 10, height: 10, ...extra })
  const cv = v.create('', 'KrTuval', '.canvas', JSON.stringify({ nodes: [{ id: 'g', type: 'group', label: 'K', x: -5, y: -5, width: 400, height: 40, atolye: { flow: {} } }, N('a', a, 0), N('b', b, 30)], edges: [{ id: '1', fromNode: 'a', toNode: 'b' }] }))
  expect(await ctl.gateOf('bagla', { tuval: cv, kimden: a, kime: b, kosul: 'PASS' }, w('edits'))).toContain('değişecek'); await yes(use('bagla', { tuval: cv, kimden: a, kime: b, kosul: 'PASS', deneme: 99 })); expect(v.canvasAt(cv).edges[0].atolye).toEqual({ when: 'PASS', tries: 10 })
  await yes(use('bagla', { tuval: cv, kimden: b, kime: a, hata: true })); expect(v.canvasAt(cv).edges[1].atolye).toEqual({ fail: true }); await expect(ctl.gateOf('bagla', { tuval: cv, kimden: a, kime: b, kosul: 'X', hata: true }, w('full'))).rejects.toThrow('iki ayrı ok')
  sent.length = 0; await fl.start(cv, 'g', 'başla', false); await finish(a, 'bilmem'); const s = (await use('akis_durum', { tuval: cv }))[0].bekleyen[0]; expect(s.yollar).toEqual(['PASS']); await expect(ctl.gateOf('akis_karar', { tuval: cv, ad: 'K', is: s.is, karar: 'surdur', yol: 'YOK' }, w('full'))).rejects.toThrow('PASS')
  expect(await ctl.gateOf('akis_karar', { tuval: cv, ad: 'K', is: s.is, karar: 'surdur', yol: 'PASS' }, w('full'))).toBe(false); await yes(use('akis_karar', { tuval: cv, ad: 'K', is: s.is, karar: 'surdur', yol: 'PASS' })); await until(() => sent.some((x) => x[0] === b)); await finish(b, 'tamam')
  await expect(use('akis_karar', { tuval: cv, ad: 'K', is: s.is, karar: 'birak' })).rejects.toThrow('beklemiyor')
  // "Önce bana sor" oku: tam yetkili sohbet de geçiremez, oku sessizce değiştiremez.
  v.writeNow(cv, JSON.stringify({ nodes: [...v.canvasAt(cv).nodes, N('w', wide, 60)], edges: [{ id: '1', fromNode: 'a', toNode: 'b', atolye: { ask: true } }, { id: '3', fromNode: 'a', toNode: 'w', atolye: { when: 'PASS' } }] })); await fl.start(cv, 'g', 'yine', false); await finish(a, 'cevap'); const l = fl.states(cv)[0].pending, q = l.find((x) => x.kind === 'ask')!, r = l.find((x) => x.kind === 'route')!
  expect(await ctl.gateOf('akis_karar', { tuval: cv, ad: 'K', is: q.id, karar: 'surdur' }, { ...w('full'), all: true })).toContain('onayını'); expect(await ctl.gateOf('akis_karar', { tuval: cv, ad: 'K', is: r.id, karar: 'surdur', yol: 'PASS' }, { ...w('edits'), all: true })).toContain('geniş')
  expect(await ctl.gateOf('bagla', { tuval: cv, kimden: a, kime: b, bana_sor: false }, w('full'))).toContain('onay kalkacak'); expect(await ctl.gateOf('bagla', { tuval: cv, kimden: a, kime: b, kaldir: true }, w('full'))).toContain('onay kalkacak')
  sent.length = 0; await expect(yes(use('akis_karar', { tuval: cv, ad: 'K', is: q.id, karar: 'surdur' }), false)).rejects.toThrow('izin vermedi'); expect(sent.some((x) => x[0] === b)).toBe(false); await fl.stop(cv, 'g'); await finish(me, 'kurdum')
})
test('sohbet geçmişi, ayar ve mod araçları sınırını bilir', async () => {
  const me = chat('Ayarcı'), o = chat('Geçmiş'), w = (perm: any, all = false) => ({ path: me, perm, key: 'gk', all }); await c.send(o, 'selam'); await finish(o, 'merhaba')
  expect(await ctl.gateOf('sohbet_gecmisi', { yol: o, is: 'temizle' }, w('edits'))).toContain('temizlenecek'); await expect(ctl.gateOf('sohbet_gecmisi', { yol: me, is: 'temizle' }, w('full'))).rejects.toThrow('Kendi'); await expect(ctl.gateOf('sohbet_gecmisi', { yol: o, is: 'geri_al' }, w('full'))).rejects.toThrow('Geri alınacak'); await expect(ctl.gateOf('sohbet_gecmisi', { yol: o, is: 'temizle' }, w('read'))).rejects.toThrow('salt okunur')
  for (const k of ['permission', 'yetki', 'studio', 'external', 'webMine', 'keys', 'vault', '__proto__', 'constructor']) await expect(ctl.gateOf('ayar_degistir', JSON.parse(`{"${k}":"full"}`), w('full', true)), k).rejects.toThrow('buradan değişmez')
  await expect(ctl.gateOf('ayar_degistir', { bellek_korumasi: 5 }, w('full'))).rejects.toThrow('geçersiz'); await expect(ctl.gateOf('ayar_degistir', { yapay_zeka: 'yok' }, w('full'))).rejects.toThrow('geçersiz'); expect(await ctl.gateOf('ayar_degistir', { ses: 'bell' }, w('edits'))).toBe('ses: off → bell')
  await expect(ctl.gateOf('mod_ayarla', { kimlik: 'olmayan', is: 'ac' }, w('full'))).rejects.toThrow('Mod bulunamadı')
})
test('proje dosyası ve klasörü tuvale canlı kart olarak konur', async () => {
  mkdirSync(join(repo, 'src'), { recursive: true }); writeFileSync(join(repo, 'src', 'app.ts'), 'export {}\n'); writeFileSync(join(repo, '.env'), 'A=1')
  await ctl.boot(); const me = v.create('', 'Projeci', '.chat', JSON.stringify(c.newDoc({ cwd: repo, permission: 'edits' }))), cv = v.create('', 'Proje masası', '.canvas', '{"nodes":[],"edges":[]}')
  const use = async (name: string, a: object, who = me) => { const t = (srv.forCodex({ path: who }) as any).mcp_servers.tlkstudio, u = new URL(t.url), r = (await new Promise<any>((ok) => { const q = request({ host: u.hostname, port: u.port, path: '/mcp', method: 'POST', headers: { host: u.host, ...t.http_headers } }, (x) => { let b = ''; x.on('data', (e) => (b += e)); x.on('end', () => ok(JSON.parse(b))) }); q.end(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: a } })) })).result; if (r.isError) throw new Error(r.content[0].text); try { return JSON.parse(r.content[0].text) } catch { return r.content[0].text } }
  const put = (a: object) => use('tuvale_koy', { tuval: cv, ...a }), nodes = () => v.canvasAt(cv).nodes
  await put({ proje: 'src/app.ts', satir: 3 }); await put({ proje: '.' }); await put({ proje: './src/app.ts', x: 9, y: 9 })
  expect(nodes().map((n) => n.atolye!.disk)).toEqual([{ of: me, path: 'src/app.ts', line: 3 }, { of: me, path: '', dir: true }]); expect(nodes()[0]).toMatchObject({ type: 'text', text: 'src/app.ts', x: 9 }); expect(nodes()[1].text).toBe('proje')
  for (const p of ['.env', '../kasa', 'yok.ts']) await expect(put({ proje: p })).rejects.toThrow()
  const seen: any = await use('tuval_oku', { tuval: cv }); expect(seen.kartlar[0]).toMatchObject({ yol: 'src/app.ts', proje_dosyasi: true })
  await v.rename(me, 'Projeci 2'); expect(nodes()[0].atolye!.disk!.of).toBe('Projeci 2.chat')
  await expect(use('tuvalden_kaldir', { tuval: cv, yol: 'src/app.ts' }, 'Projeci 2.chat')).rejects.toThrow('izin'); expect(nodes()).toHaveLength(2)
  await c.set('Projeci 2.chat', { permission: 'full' }); await use('tuvalden_kaldir', { tuval: cv, yol: 'src/app.ts' }, 'Projeci 2.chat'); expect(nodes()).toHaveLength(1); expect(existsSync(join(repo, 'src', 'app.ts'))).toBe(true)
})
test('toplu iş: klasör açıp içine yazmak tek çağrıda olur', () => { expect(ctl.fillIn('$1.yol/Rota.md', [{ yol: 'Gezi' }])).toBe('Gezi/Rota.md'); expect(ctl.fillIn('$1.50/ay', [{ yol: 'x' }])).toBe('$1.50/ay'); expect(() => ctl.fillIn('$2.yol/a.md', [{ yol: 'x' }])).toThrow('önceki adım') })
test('toplu iş: adımlar birbirinin sonucunu kullanır, hatada durur, izin kapısı her adımda çalışır', async () => {
  const me = chat('Toplu'), t0 = (srv.forCodex({ path: me }) as any).mcp_servers.tlkstudio, u = new URL(t0.url)
  const rpc = (m: object) => new Promise<any>((ok) => { const r = request({ host: u.hostname, port: u.port, path: '/mcp', method: 'POST', headers: { host: u.host, ...t0.http_headers } }, (q) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => ok(JSON.parse(b).result)) }); r.end(JSON.stringify({ jsonrpc: '2.0', id: 1, ...m })) })
  const yap = async (...adimlar: object[]) => { const r = await rpc({ method: 'tools/call', params: { name: 'yap', arguments: { adimlar } } }); return { bad: !!r.isError, t: r.content[0].text as string } }
  const l = (await rpc({ method: 'tools/list' })).tools as any[], whole = l.find((x) => x.name === 'yap').description as string
  expect(JSON.stringify(l).length).toBeLessThan(26000); for (const n of ['pano_yaz(', 'terminal_calistir(yol*, komut*', 'github_gonder(', 'zamanla(', 'web_yukle(']) expect(whole).toContain(n); expect(whole).not.toContain('pc_')
  const a = await yap({ arac: 'tuval_ac', degerler: { ad: 'Toplu masa' } }, { arac: 'not_yaz', degerler: { yol: 'Toplu not.md', metin: 'x', tuval: '$1.yol' } }, { arac: 'tuval_oku', degerler: { tuval: '$1.yol' } })
  expect(a.bad, a.t).toBe(false); expect(v.canvasAt('Toplu masa.canvas').nodes.some((n) => n.file === 'Toplu not.md')).toBe(true)
  const b = await yap({ arac: 'pano_yaz', degerler: {} }, { arac: 'tuval_ac', degerler: { ad: 'Olmamalı' } }); expect(b.bad).toBe(true); expect(b.t).toContain('Alanları'); expect(existsSync(join(dir, 'Olmamalı.canvas'))).toBe(false)
  expect((await yap({ arac: 'yap', degerler: {} })).bad).toBe(true); expect((await yap({ arac: 'not_oku', degerler: { yol: '$3' } })).t).toContain('önceki adım yok')
  await c.set(me, { permission: 'read' }); expect((await yap({ arac: 'tuval_ac', degerler: { ad: 'Yasak' } })).t).toContain('salt okunur'); expect(existsSync(join(dir, 'Yasak.canvas'))).toBe(false)
  expect((await rpc({ method: 'tools/call', params: { name: 'arac_bilgi', arguments: { konu: 'kart' } } })).content[0].text).toContain('veri.al')
})
test('alt sohbetler aynı anda çalışır, cevapları döner; beklenmezse bitince haber gider', async () => {
  const me = chat('Baş'), t0 = (srv.forCodex({ path: me }) as any).mcp_servers.tlkstudio, u = new URL(t0.url), cv = v.create('', 'Baş masa', '.canvas', JSON.stringify({ nodes: [{ id: 'b', type: 'file', file: me, x: 0, y: 0, width: 420, height: 560 }], edges: [] }))
  const use = (a: object) => new Promise<any>((ok) => { const r = request({ host: u.hostname, port: u.port, path: '/mcp', method: 'POST', headers: { host: u.host, ...t0.http_headers } }, (q) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => ok(JSON.parse(b).result)) }); r.end(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'alt_sohbet', arguments: a } })) })
  const p = use({ isler: [{ ad: 'Alt A', is: 'a işi' }, { ad: 'Alt B', is: 'b işi', yetki: 'read' }] }); for (let i = 0; i < 100 && !(sent.some(([x]) => x === 'Alt A.chat') && sent.some(([x]) => x === 'Alt B.chat')); i++) await beat(50)
  expect(sent.some(([x, t]) => x === 'Alt A.chat' && t.includes('a işi'))).toBe(true); expect(v.canvasAt(cv).nodes.map((n) => n.file)).toEqual(expect.arrayContaining(['Alt A.chat', 'Alt B.chat'])); expect(await c.permissionOf('Alt B.chat')).toBe('read')
  await finish('Alt A.chat', 'A bitti'); await finish('Alt B.chat', 'B bitti'); const r = await p; expect(r.content[0].text).toContain('A bitti'); expect(r.content[0].text).toContain('B bitti')
  const q = await use({ isler: [{ ad: 'Alt C', is: 'c' }], bekle: false }); expect(q.content[0].text).toContain('ileti olarak'); for (let i = 0; i < 100 && !sent.some(([x]) => x === 'Alt C.chat'); i++) await beat(50); await finish('Alt C.chat', 'C bitti'); for (let i = 0; i < 100 && !sent.at(-1)![1].includes('C bitti'); i++) await beat(50); expect(sent.at(-1)![0]).toBe(me); expect(sent.at(-1)![1]).toContain('C bitti'); await finish(me, 'tamam')
  expect((await use({ isler: Array.from({ length: 7 }, (_, i) => ({ ad: 'x' + i, is: 'y' })) })).isError).toBe(true)
  expect(await ctl.gateOf('alt_sohbet', { isler: [{ ad: 'x', is: 'y', yetki: 'full' }] }, { path: me, perm: 'edits', key: '' })).toContain('geniş')
})
test('ekran aracı yalnız var olan dosyayı ve sayfayı kabul eder', async () => {
  const w = { path: chat('Ekrancı'), perm: 'edits' as const, key: '' }
  await expect(ctl.gateOf('ekran', { is: 'sekme_ac', yol: 'yok.md' }, w)).rejects.toThrow('yok'); await expect(ctl.gateOf('ekran', { is: 'ayar_sayfasi', ne: 'x' }, w)).rejects.toThrow('ne:'); expect(await ctl.gateOf('ekran', { is: 'ayar_sayfasi', ne: 'keys' }, w)).toBe(false)
})
/** Sohbetin kendi anahtarıyla araç çağrısı; kop() bağlantıyı ajan gibi keser. */
const ajan = (path: string) => {
  const t0 = (srv.forCodex({ path }) as any).mcp_servers.tlkstudio, u = new URL(t0.url); let no = 100
  const post = (m: object, sid?: string) => { let r!: ReturnType<typeof request>; const p = new Promise<any>((ok) => { r = request({ host: u.hostname, port: u.port, path: '/mcp', method: 'POST', headers: { host: u.host, ...t0.http_headers, ...(sid ? { 'mcp-session-id': sid } : {}) } }, (q) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => ok(b ? JSON.parse(b).result : null)) }); r.on('error', () => ok('koptu')); r.end(JSON.stringify({ jsonrpc: '2.0', ...m })) }); return { p, kop: () => r.destroy() } }
  return { post, use: (name: string, a: object, id: number = no++, sid?: string) => post({ id, method: 'tools/call', params: { name, arguments: a } }, sid) }
}
const told = (p: string) => sent.filter(([x]) => x === p), has = (p: string, t: string) => told(p).some(([, x]) => x.includes(t))
test('toplu iş metni: para ve kaçışlı değer düz metin kalır, gerçek başvuru dolar', () => {
  const got = [{ yol: 'a.md', l: [{ ad: 'x' }] }, 'iki']
  expect(ctl.fillIn({ a: '$1.yol', b: ['$2', '$1.l.0.ad'], c: '$1.50', d: '$$5', e: '$$1.yol', f: '$$$2', g: 'fiyat $5', h: '$$', i: '$9.99' }, got)).toEqual({ a: 'a.md', b: ['iki', 'x'], c: '$1.50', d: '$5', e: '$1.yol', f: '$$2', g: 'fiyat $5', h: '$$', i: '$9.99' })
  expect(() => ctl.fillIn('$5', got)).toThrow('önceki adım yok'); expect(() => ctl.fillIn('$1.yok', got)).toThrow('alan yok')
})
test('ekran aracı listede olmayan işi kabul etmez', async () => { const w = { path: chat('Ekrancı 2'), perm: 'edits' as const, key: '' }; await expect(ctl.gateOf('ekran', { is: 'kapat_hepsini' }, w)).rejects.toThrow('şunlardan biri'); expect(await ctl.gateOf('ekran', { is: 'ana_sayfa' }, w)).toBe(false) })
test('yalnız bilgisayar kullanımı açıkken de araç bağlantısı verilir', () => {
  const win = process.platform === 'win32'; Object.assign(conf, { studio: false, webIn: false, pc: 'all' })
  try { expect(srv.ownOn({})).toBe(win); conf.pc = 'helper'; expect(srv.ownOn({})).toBe(false); expect(srv.ownOn({ helper: true })).toBe(true); conf.pc = 'off'; expect(srv.ownOn({})).toBe(false) } finally { Object.assign(conf, { studio: undefined, webIn: undefined, pc: undefined }) }
})
test('alt sohbetler aynı derinlik sınırına uyar: düzey dosyada durur, sohbet_ac ve dallandır da sayılır', async () => {
  const me = chat('Kök'), w = (path: string) => ({ path, perm: 'edits' as const, key: 'dzy' }), lv = (p: string) => JSON.parse(readFileSync(join(dir, p), 'utf8')).level
  void ajan(me).use('alt_sohbet', { isler: [{ ad: 'Kök 1', is: 'iş' }], bekle: false }); await until(() => told('Kök 1.chat').length); expect(lv('Kök 1.chat')).toBe(1)
  const two = JSON.parse((await ajan('Kök 1.chat').use('sohbet_ac', { ad: 'Kök 2' }).p).content[0].text).yol; expect(lv(two)).toBe(2)
  await finish('Kök 1.chat', 'cevap'); await until(() => has(me, 'cevap')); await finish(me, 'tamam')
  // Bellekten çıkıp dosyadan yeniden okununca da sınır sürer.
  const was = await c.open(two); c.trim(Date.now() + 1e9, 0); expect(await c.open(two)).not.toBe(was)
  for (const [n, a] of [['sohbet_ac', { ad: 'x' }], ['alt_sohbet', { isler: [{ ad: 'x', is: 'y' }] }]] as const) await expect(ctl.gateOf(n, a, w(two)), n).rejects.toThrow('yeni sohbet açamaz')
  // Pano ve yarış da sınırı dolanamaz.
  v.writeNow('Kök.pano', JSON.stringify({ v: 1, tasks: [{ id: 'g1', title: 'iş', text: '', col: 'todo' }] })); await expect(ctl.gateOf('pano_baslat', { yol: 'Kök.pano', gorev: 'g1' }, w(two))).rejects.toThrow('yeni sohbet açamaz'); await expect(ctl.gateOf('yaris_baslat', { ad: 'y', is: 'z', saglayicilar: ['claude', 'codex'] }, w(two))).rejects.toThrow('yeni sohbet açamaz')
  await c.send(two, 'x'); await finish(two, 'y'); await expect(ctl.gateOf('sohbet_gecmisi', { yol: two, is: 'dallandir' }, w(two))).rejects.toThrow('yeni sohbet açamaz')
  // Kullanıcının kendi açtığı dal ve sıradan sohbetten açılan sohbet etkilenmez.
  expect(lv(await c.branch(two, (await c.open(two)).doc.messages.at(-1)!.id))).toBeUndefined()
  expect(lv(JSON.parse((await ajan(me).use('sohbet_ac', { ad: 'Kök yan' }).p).content[0].text).yol)).toBeUndefined()
}, 20000)
test('alt sohbetler aynı anda gelen iki çağrıda da altıyı aşmaz, olmayan işin yeri geri verilir', async () => {
  const me = chat('Altılı'), a = ajan(me), l = (n: string) => ({ isler: [1, 2, 3, 4].map((i) => ({ ad: `Altılı ${n}${i}`, is: 'iş' })), bekle: false })
  const r = await Promise.all([a.use('alt_sohbet', l('a')).p, a.use('alt_sohbet', l('b')).p]); expect(r.filter((x) => x.isError)).toHaveLength(1); expect(r.find((x) => x.isError).content[0].text).toContain('en çok 6')
  const kids = await import('../src/main/kids'); expect(kids.active(me)).toBe(4); const f = kids.hold(me, 2); expect(() => kids.hold(me, 1)).toThrow('en çok'); f(); f(); expect(kids.active(me)).toBe(4)
  const on = c.working().filter((p) => p.startsWith('Altılı ')); expect(on).toHaveLength(4); await c.stop(me); expect(kids.active(me)).toBe(0); await until(() => on.every(c.halted)); for (const p of on) ends.get(p)!({ t: 'done' })
})
test('alt sohbetler aynı anda durur: kullanıcı açanı durdurunca kalan adım çalışmaz, haber gelmez', async () => {
  const me = chat('Duran'), a = ajan(me); await c.send(me, 'başla'); await beat()
  const q = a.use('yap', { adimlar: [{ arac: 'alt_sohbet', degerler: { isler: [{ ad: 'Duran alt', is: 'uzun' }] } }, { arac: 'tuval_ac', degerler: { ad: 'Durduktan sonra' } }] }).p
  await until(() => told('Duran alt.chat').length); const n = told(me).length; await c.stop(me)
  const r = await q; expect(r.isError).toBe(true); expect(r.content[0].text).toContain('Durduruldu'); expect(existsSync(join(dir, 'Durduktan sonra.canvas'))).toBe(false)
  await until(() => c.halted('Duran alt.chat')); expect((await a.use('tuval_ac', { ad: 'Geç kalan' }).p).isError).toBe(true); expect(existsSync(join(dir, 'Geç kalan.canvas'))).toBe(false)
  for (const p of ['Duran alt.chat', me]) ends.get(p)!({ t: 'done' }); await beat(150); expect(told(me)).toHaveLength(n); expect(c.busy(me)).toBe(false)
  // Beklemesiz grup: açanın turu sürerken durdurulur.
  await c.send(me, 'yine'); await beat(); await a.use('alt_sohbet', { isler: [{ ad: 'Duran iki', is: 'u' }, { ad: 'Duran üç', is: 'u' }], bekle: false }).p; await until(() => told('Duran üç.chat').length && told('Duran iki.chat').length)
  const m = told(me).length; await c.stop(me); await until(() => c.halted('Duran iki.chat') && c.halted('Duran üç.chat')); for (const p of ['Duran iki.chat', 'Duran üç.chat', me]) ends.get(p)!({ t: 'done' }); await beat(150); expect(told(me)).toHaveLength(m); expect(c.busy(me)).toBe(false)
  // Sonuç sıraya girmişken durdurulursa da yeniden başlamaz; kullanıcının sıradaki iletisi kalır.
  await c.send(me, 'üçüncü'); await beat(); await a.use('alt_sohbet', { isler: [{ ad: 'Duran dört', is: 'u' }], bekle: false }).p; await finish('Duran dört.chat', 'dördün cevabı'); expect((await c.open(me)).queue).toHaveLength(1); await c.send(me, 'benim iletim')
  await c.stop(me); ends.get(me)!({ t: 'done' }); await beat(100); expect(has(me, 'dördün cevabı')).toBe(false); expect(has(me, 'benim iletim')).toBe(true); await finish(me, 'son')
}, 30000)
test('alt sohbetler aynı anda durur: turu bitmiş alt sohbetin süren işi de durur, kullanıcının işi kalır', async () => {
  const kids = await import('../src/main/kids'), done = (p: string) => ends.get(p)!({ t: 'done' })
  /** Açan A, turunu bitiren B ve onun beklemeden açtığı, hâlâ çalışan D. */
  const set = async (n: string, more: string[] = []) => {
    const me = chat(n), b = `${n} b.chat`, d = `${n} d.chat`; await c.send(me, 'başla'); await beat()
    await ajan(me).use('alt_sohbet', { isler: [b, ...more].map((x) => ({ ad: x.replace('.chat', ''), is: 'iş' })), bekle: false }).p; await until(() => [b, ...more].every((x) => told(x).length))
    await ajan(b).use('alt_sohbet', { isler: [{ ad: `${n} d`, is: 'uzun' }], bekle: false }).p; await until(() => told(d).length); await finish(b, 'b bitti'); return { me, b, d }
  }
  // C sürerken durdurulur: D de durur, B yeniden başlamaz.
  const x = await set('İnen', ['İnen c.chat']), n = told(x.b).length; await c.stop(x.me); await until(() => c.halted('İnen c.chat') && c.halted(x.d)); expect(kids.active(x.b)).toBe(0)
  for (const p of ['İnen c.chat', x.d, x.me]) done(p); await beat(150); expect(told(x.b)).toHaveLength(n); expect([x.me, x.b, x.d].some(c.busy)).toBe(false)
  // Açanın grubu tamamlanmış olsa da ulaşılır; adı değişen alt sohbet de bulunur.
  const y = await set('Biten'); expect(kids.active(y.me)).toBe(0); const to = await v.rename(y.b, 'Biten yeni'); ctl.shifted(y.b, to); await c.stop(y.me); await until(() => c.halted(y.d)); for (const p of [y.d, y.me]) done(p); await beat(150); expect(c.busy(to)).toBe(false)
  // Sonuç B'yi yeniden başlatmışsa o tur da durur.
  const z = await set('Dönen'); await finish(z.d, 'd bitti'); await until(() => has(z.b, 'd bitti') && c.busy(z.b)); await c.stop(z.me); await until(() => c.halted(z.b)); for (const p of [z.b, z.me]) done(p); await beat(100)
  // B silinse de D'ye ulaşılır.
  const s = await set('Silik'); c.closing(s.b); await v.remove(s.b); ctl.gone(s.b); await c.stop(s.me); await until(() => c.halted(s.d)); for (const p of [s.d, s.me]) done(p); await beat(100)
  // İşi bitmiş alt sohbete kullanıcının verdiği iş açanla birlikte durmaz.
  const u = await set('Ayrı'); await finish(u.d, 'd bitti'); await until(() => has(u.b, 'd bitti')); await finish(u.b, 'tamam'); await c.send(u.b, 'kendi işim'); await beat(); await ajan(u.b).use('alt_sohbet', { isler: [{ ad: 'Ayrı e', is: 'iş' }], bekle: false }).p; await until(() => told('Ayrı e.chat').length)
  await c.stop(u.me); await beat(150); expect(c.halted(u.b)).toBe(false); expect(c.halted('Ayrı e.chat')).toBe(false); expect(kids.active(u.b)).toBe(1); await c.stop(u.b); await until(() => c.halted('Ayrı e.chat')); for (const p of ['Ayrı e.chat', u.b, u.me]) done(p); await beat(100)
}, 60000)
test('alt sohbetler aynı kalır: bağlantı kendiliğinden koparsa sonuç ileti olarak gelir', async () => {
  const me = chat('Kopan'), a = ajan(me); await c.send(me, 'başla'); await beat()
  const q = a.use('alt_sohbet', { isler: [{ ad: 'Kopan alt', is: 'uzun' }] }); await until(() => told('Kopan alt.chat').length); q.kop(); await beat(100); expect(c.halted('Kopan alt.chat')).toBe(false)
  await finish('Kopan alt.chat', 'geç cevap'); await finish(me, 'tur bitti'); await until(() => has(me, 'geç cevap')); await finish(me, 'tamam')
  // Sonuç toplu işin içinde alınmış, sonraki adımda kopmuşsa da kaybolmaz.
  await c.send(me, 'yine'); await beat(); const s = chat('Kopan bekleyen'); await c.send(s, 'uzun'); const y = a.use('yap', { adimlar: [{ arac: 'alt_sohbet', degerler: { isler: [{ ad: 'Kopan iki', is: 'u' }] } }, { arac: 'sohbet_bekle', degerler: { yollar: [s], saniye: 60 } }] })
  await until(() => told('Kopan iki.chat').length); await finish('Kopan iki.chat', 'ikinci cevap'); await beat(100); y.kop(); await beat(800); await finish(me, 'tur bitti'); await until(() => has(me, 'ikinci cevap')); await finish(me, 'tamam'); await finish(s, 'x')
}, 20000)
test('araç sunucusu yalnız vazgeçilen isteği keser', async () => {
  const me = chat('Vazgeçen'), s = chat('Vazgeçen bekleyen'), a = ajan(me); await c.send(s, 'uzun'); await beat(); let one = 0, two = 0, three = 0
  const w = (id: number, sid: string) => a.use('sohbet_bekle', { yollar: [s], saniye: 60 }, id, sid).p, l = [w(1, 'A').then(() => (one = 1)), w(2, 'A').then(() => (two = 1)), w(1, 'B').then(() => (three = 1))]; await beat(150)
  await a.post({ method: 'notifications/cancelled', params: { requestId: 1 } }, 'A').p; await beat(800); expect([one, two, three]).toEqual([1, 0, 0]); await finish(s, 'bitti'); await Promise.all(l)
}, 20000)
test('silinen sohbetin izi kalmaz: aynı adla gelen kendi açtığı sayılmaz, eski anahtar geçmez', async () => {
  const me = chat('Silen'), a = ajan(me), key = (srv.ownKey(me) as any).Authorization.slice(7), w = { path: me, perm: 'edits' as const, key }
  const p = JSON.parse((await a.use('sohbet_ac', { ad: 'Silinecek' }).p).content[0].text).yol; expect(await ctl.gateOf('sohbet_durdur', { yol: p }, w)).toBe(false); const old = ajan(p)
  c.closing(p); await v.remove(p); ctl.gone(p); expect(chat('Silinecek')).toBe(p); expect(await ctl.gateOf('sohbet_durdur', { yol: p }, w)).toContain('durdurulacak'); expect(await old.post({ id: 1, method: 'tools/list' }).p).toBeNull(); expect((await ajan(p).post({ id: 1, method: 'tools/list' }).p).tools.length).toBeGreaterThan(5)
})
test('Yardımcı süren konuşmada yenilenen tanıtımı bir kez alır', async () => {
  const { KNOWS } = await import('../src/main/helper'), p = chat('Yardımcı 2', { role: 'yardimci', sessions: { claude: 'eski' }, knows: { claude: KNOWS - 1 } })
  const say = async (t: string) => { const n = told(p).length; await c.send(p, t); await until(() => told(p).length > n); const x = told(p).at(-1)![1]; await finish(p, 'x'); return x }
  expect(await say('/komut')).toBe('/komut'); expect(await say('selam')).toContain('<gorev>'); expect(await say('yine')).not.toContain('<gorev>')
})
test('olmayan klasöre dosya yazılınca klasör açılır; kasanın dışına ve gizli klasöre açılmaz', () => { expect(v.create('Yeni klasör/İç', 'Not', '.md', 'x')).toBe('Yeni klasör/İç/Not.md'); expect(existsSync(join(dir, 'Yeni klasör', 'İç', 'Not.md'))).toBe(true); expect(() => v.create('.gizli', 'Not', '.md', 'x')).toThrow(); expect(() => v.create('../dis', 'Not', '.md', 'x')).toThrow() })
