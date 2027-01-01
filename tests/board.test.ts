import { afterAll, expect, test, vi } from 'vitest'
import { execFileSync } from 'child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { delimiter, join } from 'path'
const base = mkdtempSync(join(tmpdir(), 'atolye-pano-')), dir = join(base, 'kasa'), repo = join(base, 'proje'), far = join(base, 'ornek', 'depo.git').replaceAll('\\', '/'), bin = join(base, 'bin')
for (const d of [join(dir, '.atolye', 'trash'), repo, bin]) mkdirSync(d, { recursive: true })
process.env.ATOLYE_DATA = base
const conf = { vault: dir, provider: 'claude', permission: 'full', models: {}, instructions: '', guard: 0, autoName: false } as any
const sent: [string, string, string][] = [], ends = new Map<string, (e: any) => void>(), tools = new Map<string, any>()
vi.mock('electron', () => ({ net: {}, shell: {}, dialog: {}, safeStorage: { isEncryptionAvailable: () => false }, app: { getPath: (k: string) => (k === 'temp' ? tmpdir() : base), getVersion: () => '0.1.0', isPackaged: false, getAppMetrics: () => [] }, BrowserWindow: { getAllWindows: () => [] }, nativeTheme: {} }))
// Windows .cmd dosyasını doğrudan açamaz; gerçek gh orada .exe'dir. Sahtesi Node ile çalıştırılır.
vi.mock('child_process', async (get) => { const m = await get<typeof import('child_process')>(), execFile = ((b: string, a: string[], ...r: any[]) => (b.endsWith('gh.cmd') ? (m.execFile as any)(process.execPath, [b.replace(/cmd$/, 'mjs'), ...a], ...r) : (m.execFile as any)(b, a, ...r))) as any; return { ...m, execFile, default: { ...m, execFile } } })
vi.mock('../src/main/settings', () => ({ getSettings: () => conf, setSettings: (p: object) => Object.assign(conf, p) }))
vi.mock('../src/main/agents', () => ({ known: () => true, providers: () => [{ id: 'claude', name: 'Claude', found: true }, { id: 'codex', name: 'Codex', found: true }, { id: 'gemini', name: 'Gemini', found: false }], models: async () => [], maker: () => (o: any, e: any) => { ends.set(o.path, e); tools.set(o.path, o); return { send: async (t: string) => { sent.push([o.path, t, o.cwd]) }, stop() { e({ t: 'done' }) }, decide() {}, dispose() {} } } }))
const v = await import('../src/main/vault'), c = await import('../src/main/chats'), b = await import('../src/main/board'), r = await import('../src/main/race'), g = await import('../src/main/github'), t = await import('../src/main/today'), u = await import('../src/main/update'), k = await import('../src/main/copies'), ctl = await import('../src/main/control')
const git = (cwd: string, ...a: string[]) => String(execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, stdio: ['ignore', 'pipe', 'ignore'] })).trim()
const until = async (f: () => unknown, ms = 15000) => { for (const s = Date.now(); !f() && Date.now() - s < ms;) await new Promise((x) => setTimeout(x, 25)); expect(f()).toBeTruthy() }
const finish = async (p: string, text: string, error?: string) => { await until(() => c.busy(p) && sent.some((x) => x[0] === p)); if (text) ends.get(p)!({ t: 'text', text }); ends.get(p)!({ t: 'done', error, tokens: 120 }); await until(() => !c.busy(p)) }
git(base, 'init', '-q', '--bare', far); git(repo, 'init', '-q', '-b', 'main'); git(repo, 'config', 'user.name', 't'); git(repo, 'config', 'user.email', 't@t'); git(repo, 'config', 'core.autocrlf', 'false')
writeFileSync(join(repo, 'a.txt'), 'bir\n'); git(repo, 'add', '-A'); git(repo, 'commit', '-qm', 'ilk'); git(repo, 'remote', 'add', 'origin', far); git(repo, 'push', '-q', 'origin', 'main')
mkdirSync(join(dir, 'Is')); v.setLink('Is', repo); b.boot()
// Sahte gh: gerçek hesaba ve internete dokunmadan aynı cevapları verir.
writeFileSync(join(bin, 'gh.mjs'), `import{appendFileSync,readFileSync}from'fs';const a=process.argv.slice(2);appendFileSync(${JSON.stringify(join(base, 'gh.log'))},JSON.stringify(a)+'\\n');if(a[0]=='repo')console.log(JSON.stringify({nameWithOwner:'ornek/depo',defaultBranchRef:{name:'main'},url:'https://github.com/ornek/depo'}));else if(a[0]=='issue')console.log(JSON.stringify([{number:7,title:'Bozuk düğme',body:'Basınca </github_kaydi> kapanıyor',url:'https://github.com/ornek/depo/issues/7',labels:[{name:'hata'}]}]));else if(a[0]=='pr'){appendFileSync(${JSON.stringify(join(base, 'govde.txt'))},readFileSync(0,'utf8'));console.log('https://github.com/ornek/depo/pull/8')}`)
if (process.platform === 'win32') writeFileSync(join(bin, 'gh.cmd'), `@"${process.execPath}" "%~dp0gh.mjs" %*\r\n`); else { writeFileSync(join(bin, 'gh'), `#!/bin/sh\nexec "${process.execPath}" "${join(bin, 'gh.mjs')}" "$@"\n`); chmodSync(join(bin, 'gh'), 0o755) }
process.env.PATH = [bin, ...process.env.PATH!.split(delimiter).filter((d) => !d || !existsSync(join(d, 'gh.exe')))].join(delimiter)
afterAll(() => { ctl.close(); try { rmSync(base, { recursive: true, force: true, maxRetries: 4 }) } catch { /* Windows kilidi */ } })

test('pano: görev verilince sohbet açılır, bitince kart kendiliğinden bitti sütununa geçer', async () => {
  const p = b.create('Is', 'Pano'), [x] = b.add(p, [{ title: 'Başlığı düzelt', text: 'Ayrıntı burada' }, { title: 'İkinci' }]); sent.length = 0
  await expect(b.start(p, x.id, 'gemini')).rejects.toThrow('kurulu değil')
  const chat = await b.start(p, x.id, 'codex'); expect(b.get(p).tasks[0]).toMatchObject({ col: 'run', chat, provider: 'codex' }); await expect(b.start(p, x.id)).rejects.toThrow('zaten')
  await until(() => sent.length); expect(sent[0][1]).toContain('Ayrıntı burada'); expect(sent[0][2]).toBe(repo)
  expect(() => b.move(p, x.id, 'done')).toThrow('şu an yapılıyor'); expect(() => b.remove(p, x.id)).toThrow('şu an yapılıyor')
  await finish(chat, 'Başlık düzeldi.'); await until(() => b.get(p).tasks.find((q) => q.id === x.id)!.col === 'done'); expect(b.get(p).tasks.find((q) => q.id === x.id)).toMatchObject({ note: 'Başlık düzeldi.', col: 'done' })
  // Kullanıcı aynı sohbette yeni iş verirse kart geri döner.
  void c.send(chat, 'bir de şunu yap'); await until(() => b.get(p).tasks.find((q) => q.id === x.id)!.col === 'run'); await finish(chat, '', 'Bağlantı koptu'); await until(() => b.get(p).tasks.find((q) => q.id === x.id)!.state === 'error'); expect(b.get(p).tasks.find((q) => q.id === x.id)!.col).toBe('run')
}, 40000)
test('pano: sıralama, taşınan sohbet ve bozuk dosya', async () => {
  const p = b.create('Is', 'Sira'), l = b.add(p, ['a', 'b', 'c'].map((title) => ({ title }))); b.move(p, l[2].id, 'todo', l[0].id); expect(b.get(p).tasks.map((x) => x.title)).toEqual(['c', 'a', 'b'])
  const chat = await b.start(p, l[1].id); await until(() => sent.some((x) => x[0] === chat)); await finish(chat, 'ok'); c.flushMoves(chat); const to = await v.rename(chat, 'Yeni ad'); ctl.shifted(chat, to)
  expect(b.get(p).tasks.find((x) => x.id === l[1].id)!.chat).toBe(to); void c.send(to, 'sürdür'); await until(() => b.get(p).tasks.find((x) => x.id === l[1].id)!.col === 'run'); await until(() => sent.some((x) => x[0] === chat && x[1].includes('sürdür'))); ends.get(chat)!({ t: 'text', text: 'bitti yine' }); ends.get(chat)!({ t: 'done' }); await until(() => b.get(p).tasks.find((x) => x.id === l[1].id)!.note === 'bitti yine')
  expect(b.parse('{"tasks":[{"title":"x","col":"kotu","chat":"../a.exe","issue":{"url":"javascript:1"}},{"id":"y"},null]}').tasks).toEqual([expect.objectContaining({ title: 'x', col: 'todo' })]); expect(b.parse('{"tasks":[{"title":"x","chat":"../a.exe","issue":{"url":"javascript:1"}}]}').tasks[0]).not.toHaveProperty('chat')
}, 40000)
test('pano: silinen görev yerine, sütununa ve sohbetine geri gelir; iş başlamaz', async () => {
  const p = b.create('Is', 'Geri'), l = b.add(p, ['a', 'orta', 'c'].map((title) => ({ title }))), names = () => b.get(p).tasks.map((x) => x.title), chat = await b.start(p, l[1].id); await finish(chat, 'ok'); await until(() => b.get(p).tasks.find((x) => x.id === l[1].id)!.col === 'done')
  b.move(p, l[1].id, 'todo', l[2].id); const was = b.get(p).tasks, n = sent.length, k = b.remove(p, l[1].id); expect(names()).toEqual(['a', 'c']); b.restore(k); expect(b.get(p).tasks).toEqual(was); expect(was[1].chat).toBe(chat); expect(() => b.restore(k)).toThrow('geri getirilemiyor')
  // Arada komşu gidip yeni görev gelse de kalan komşusunun yanına döner; sohbetin yeni yolu korunur.
  const k2 = b.remove(p, l[1].id); b.remove(p, l[2].id); b.add(p, [{ title: 'd' }]); c.flushMoves(chat); const to = await v.rename(chat, 'Geri adı'); ctl.shifted(chat, to); b.restore(k2); expect(names()).toEqual(['a', 'orta', 'd']); expect(b.get(p).tasks[1].chat).toBe(to)
  const x = { title: 'g', issue: { no: 1, url: 'https://github.com/ornek/depo/issues/1' } }, [g1] = b.add(p, [x]), k3 = b.remove(p, g1.id); b.add(p, [x]); expect(() => b.restore(k3)).toThrow('zaten panoda'); expect(names()).toEqual(['a', 'orta', 'd', 'g'])
  const k4 = b.remove(p, l[0].id), q = await v.rename(p, 'Geri yeni'); ctl.shifted(p, q); b.restore(k4); expect(b.get(q).tasks[0].title).toBe('a'); expect(sent).toHaveLength(n)
}, 40000)
test('GitHub: kayıt göreve döner, sohbet kopyada ve sormadan komut çalıştırmadan açılır, onaydan sonra istek açılır', async () => {
  const p = b.create('Is', 'Git'), { repo: name, list } = await g.issues(p); expect(name).toBe('ornek/depo'); expect(list[0]).toMatchObject({ no: 7, labels: ['hata'] })
  const x = { title: list[0].title, text: list[0].text, issue: { no: 7, url: list[0].url } }, [q] = b.add(p, [x]); expect(b.add(p, [x])).toEqual([])
  const chat = await b.start(p, q.id, 'claude'); await until(() => sent.some((m) => m[0] === chat)); const m = sent.find((z) => z[0] === chat)!, doc = (await c.open(chat)).doc
  expect(m[2]).toBe(doc.copy!.dir); expect(doc.permission).toBe('edits'); expect(m[1].split('</github_kaydi>')).toHaveLength(2)
  writeFileSync(join(doc.copy!.dir, 'a.txt'), 'bir\niki\n'); await expect(g.preview(chat)).rejects.toThrow('bitmesini bekle'); await finish(chat, 'çözüldü')
  const o = await g.preview(chat); expect(o).toMatchObject({ repo: 'ornek/depo', base: 'main', files: [{ path: 'a.txt', add: 1, del: 0 }], others: [], risky: [] }); expect(git(far, 'branch')).not.toContain('tlk/')
  writeFileSync(join(doc.copy!.dir, 'a.txt'), 'bir\nüç\n'); await expect(g.send(chat, 'Düğmeyi düzelt', '', o.mark)).rejects.toThrow('sen bakarken değişti')
  expect(await g.send(chat, 'Düğmeyi düzelt', 'Closes https://github.com/ornek/depo/issues/7', (await g.preview(chat)).mark)).toEqual({ url: 'https://github.com/ornek/depo/pull/8' })
  expect(git(far, 'log', '-1', '--format=%s', doc.copy!.branch)).toBe('Düğmeyi düzelt'); expect(readFileSync(join(base, 'govde.txt'), 'utf8')).toContain('Closes'); await until(() => b.get(p).tasks[0].pr); expect((await c.open(chat)).doc.copy!.pr).toContain('/pull/8'); expect(git(doc.copy!.dir, 'status', '--porcelain')).toBe('')
  // İkinci gönderim yeni istek açmaz. Gizli dosya ve anahtar varsa hiç gitmez.
  writeFileSync(join(doc.copy!.dir, 'b.txt'), 'x\n'); await g.send(chat, 'Ek', '', (await g.preview(chat)).mark); expect(readFileSync(join(base, 'gh.log'), 'utf8').split('"pr"')).toHaveLength(2)
  writeFileSync(join(doc.copy!.dir, '.env'), 'A=1\n'); writeFileSync(join(doc.copy!.dir, 'ayar.js'), `x="ghp_${'a'.repeat(36)}"\n`); const bad = await g.preview(chat); expect(bad.risky.sort()).toEqual(['.env', 'ayar.js']); await expect(g.send(chat, 'Kötü', '', bad.mark)).rejects.toThrow('gönderilmedi')
  // Silinmiş gizli dosya geçmişte kalır, yine gitmez; başka dal ya da başka sunucu da kabul edilmez.
  const wd = doc.copy!.dir; rmSync(join(wd, 'ayar.js')); git(wd, 'add', '-A'); git(wd, 'commit', '-qm', 'gizli'); rmSync(join(wd, '.env')); writeFileSync(join(wd, 'c.txt'), 'x\n'); expect((await g.preview(chat)).risky).toEqual(['.env'])
  git(wd, 'reset', '-q', '--hard', 'HEAD~1'); writeFileSync(join(wd, 'c.txt'), 'x\n'); const ok = await g.preview(chat); expect(ok.risky).toEqual([])
  git(wd, 'checkout', '-q', '-b', 'baska'); await expect(g.send(chat, 'x', '', ok.mark)).rejects.toThrow('başka bir dal'); git(wd, 'checkout', '-q', doc.copy!.branch)
  git(repo, 'config', 'remote.origin.pushurl', 'https://example.com/ornek/depo.git'); await expect(g.preview(chat)).rejects.toThrow('GitHub deposuna bağlı değil'); git(repo, 'config', '--unset', 'remote.origin.pushurl')
  expect(git(far, 'log', '--format=%s', 'main')).toBe('ilk')
  // Kopyası kaldırılan GitHub görevi ana klasörde sürmez, yeni kopyayla açılır.
  git(wd, 'clean', '-fdq'); await c.copy(chat, 'drop'); const next = await b.start(p, q.id, 'claude'); expect(next).not.toBe(chat); expect((await c.open(next)).doc.copy).toBeTruthy(); await finish(next, 'tamam')
  expect(git(repo, 'status', '--porcelain')).toBe(''); expect(readFileSync(join(repo, 'a.txt'), 'utf8')).toBe('bir\n')
}, 60000)
test('yarış: aynı iş ayrı kopyalarda yapılır, yalnız seçilen ana klasöre gelir', async () => {
  const p = v.create('Is', 'Yaris', '.yaris', '{"v":1,"text":"","runs":[]}'); expect(await r.check(p)).toEqual({ ok: true, dirty: 0 }); await expect(r.start(p, 'x', ['claude'])).rejects.toThrow('En az iki')
  await r.start(p, 'dosyayı yaz', ['claude', 'codex']); const [x, y] = r.get(p).runs.map((q) => q.chat); await expect(r.start(p, 'x', ['claude', 'codex'])).rejects.toThrow('zaten')
  await until(() => sent.filter((m) => m[1].includes('dosyayı yaz')).length === 2); const at = async (q: string) => (await c.open(q)).doc.copy!.dir, dx = await at(x), dy = await at(y); expect(dx).not.toBe(dy)
  writeFileSync(join(dx, 'yeni.txt'), 'claude\n'); writeFileSync(join(dy, 'yeni.txt'), 'codex\n'); await expect(r.pick(p, y)).rejects.toThrow('bitmesini bekle'); await finish(x, 'bitti'); await finish(y, 'bitti')
  expect(await r.pick(p, y)).toEqual({ files: 1, left: [] }); expect(readFileSync(join(repo, 'yeni.txt'), 'utf8')).toBe('codex\n'); expect(r.get(p)).toMatchObject({ pick: y, shut: true }); expect(existsSync(dx) || existsSync(dy)).toBe(false); await expect(r.pick(p, x)).rejects.toThrow('bitti'); rmSync(join(repo, 'yeni.txt'))
  const iki = v.create('Is', 'Yaris 2', '.yaris', '{}'), hep = await Promise.allSettled([r.start(iki, 'bekle', ['claude', 'codex']), r.start(iki, 'bekle', ['claude', 'codex'])]); expect(hep.map((h) => h.status).sort()).toEqual(['fulfilled', 'rejected']); for (const q of r.get(iki).runs) await finish(q.chat, 'ok')
  // Dosyaya yazılan başka sohbetin kopyası silinmez.
  const el = v.create('Is', 'Baska', '.chat', JSON.stringify(c.newDoc({ provider: 'claude' }))); await c.copy(el, 'start'); const d2 = r.get(iki); v.writeNow(iki, JSON.stringify({ ...d2, runs: [...d2.runs, { chat: el, provider: 'claude' }] })); await expect(r.pick(iki, el)).rejects.toThrow('yarışta değil'); await r.pick(iki); expect((await c.open(el)).doc.copy).toBeTruthy()
  const bos = v.create('', 'Depo yok', '.yaris', '{}'); expect((await r.check(bos)).ok).toBe(false); await expect(r.start(bos, 'x', ['claude', 'codex'])).rejects.toThrow('Git deposu'); expect((await v.tree()).some((e) => e.name.includes('Depo yok ·'))).toBe(false)
}, 60000)
test('gün özeti: ne yapıldığı, ne harcandığı ve ne yarım kaldığı', async () => {
  const d = await t.get(); expect(d.by.find((x) => x.provider === 'codex')!.tokens).toBeGreaterThanOrEqual(240); expect(d.chats.find((x) => x.last === 'çözüldü')).toMatchObject({ turns: 1, tokens: 120, files: 1 }); expect(d.open.some((o) => o.why.includes('Bağlantı koptu'))).toBe(true)
  expect(await t.get('2020-01-01')).toMatchObject({ by: [], chats: [], open: [] })
})
test('güncelleme: yalnız daha yeni sürüm, doğru dosya', () => {
  expect(u.newer('0.10.0', '0.9.9')).toBe(true); expect(u.newer('0.1.0', '0.1.0')).toBe(false); expect(u.newer('0.0.9', '0.1.0')).toBe(false)
  expect(u.fileFor('1.0.0', { platform: 'win32', arch: 'x64' })).toBe('TLK-Studio-Setup-1.0.0.exe'); expect(u.fileFor('1.0.0', { platform: 'darwin', arch: 'arm64' })).toBe('TLK-Studio-1.0.0-arm64.dmg'); expect(u.fileFor('1.0.0', { platform: 'linux', arch: 'x64' })).toBe('')
  expect(k.keysIn('diff --git a/x b/x\n+++ b/x\n+düz satır\n')).toEqual([])
})
test('yapay zekâ yarış başlatır, GitHub kayıtlarını panoya ekler; göndermek her yetkide kullanıcıya sorulur', async () => {
  await ctl.boot(); const srv = await import('../src/main/servers'), { request } = await import('http'), me = v.create('Is', 'Şef', '.chat', JSON.stringify(c.newDoc({ permission: 'full' }))), t0 = (srv.forCodex({ path: me }) as any).mcp_servers.tlkstudio, x = new URL(t0.url)
  const use = async (name: string, a: object) => { const q = (await new Promise<any>((ok) => { const y = request({ host: x.hostname, port: x.port, path: '/mcp', method: 'POST', headers: { host: x.host, ...t0.http_headers } }, (z) => { let d = ''; z.on('data', (e) => (d += e)); z.on('end', () => ok(JSON.parse(d))) }); y.end(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: a } })) })).result; if (q.isError) throw new Error(q.content[0].text); try { return JSON.parse(q.content[0].text) } catch { return q.content[0].text } }
  const w = { path: me, perm: 'edits' as const, key: 'p' }
  expect(await ctl.gateOf('yaris_baslat', { ad: 'Y', klasor: 'Is', is: 'yap', saglayicilar: ['claude', 'codex'] }, w)).toContain('kendi hakkından'); await expect(ctl.gateOf('yaris_baslat', { ad: 'Y', klasor: 'Is', is: 'yap', saglayicilar: ['claude', 'gemini'] }, w)).rejects.toThrow('gemini'); await expect(ctl.gateOf('yaris_baslat', { ad: 'Y', is: 'yap', saglayicilar: ['claude', 'codex'] }, w)).rejects.toThrow('Git')
  const y = await use('yaris_baslat', { ad: 'Araç yarışı', klasor: 'Is', is: 'dosya yaz', saglayicilar: ['claude', 'codex'] }); expect(y.sohbetler).toHaveLength(2); await use('yaris_durdur', { yol: y.yol }); await until(() => y.sohbetler.every((p: string) => !c.busy(p))); expect(r.get(y.yol).pick).toBeUndefined(); await r.pick(y.yol)
  const p = b.create('Is', 'Araç panosu'); expect((await use('github_kayitlar', { klasor: 'Is' })).kayitlar[0].no).toBe(7); expect(await use('github_panoya', { yol: p, numaralar: [7] })).toHaveLength(1); await expect(use('github_panoya', { yol: p, numaralar: [99] })).rejects.toThrow('açık kayıt yok'); expect(b.get(p).tasks[0].issue!.no).toBe(7)
  const chat = v.create('Is', 'Gönderilecek', '.chat', JSON.stringify(c.newDoc())); await c.copy(chat, 'start'); const d = (await c.open(chat)).doc.copy!.dir; writeFileSync(join(d, 'yeni.txt'), 'x\n'); expect((await use('github_bak', { yol: chat })).dosyalar).toEqual(['yeni.txt +1 -0'])
  for (const all of [false, true]) expect(await ctl.gateOf('github_gonder', { yol: chat, baslik: 'Ekle' }, { ...w, perm: 'full', all })).toMatch(/ornek\/depo[\s\S]*yeni\.txt/)
  void c.send(me, 'gönder'); await until(() => sent.some((q) => q[0] === me))
  const ask = async (ok: boolean) => { const z = use('github_gonder', { yol: chat, baslik: 'Ekle' }); z.catch(() => {}); let l: any[] = []; for (const s = Date.now(); !l.length && Date.now() - s < 10000;) { await new Promise((q) => setTimeout(q, 30)); l = (await c.open(me)).asks } await c.decide(me, l[0].id, { ok } as any); return z }
  await expect(ask(false)).rejects.toThrow('izin vermedi'); expect((await c.open(chat)).doc.copy!.pr).toBeUndefined(); expect((await ask(true)).url).toContain('/pull/8')
  writeFileSync(join(d, '.env'), 'A=1\n'); await expect(use('github_gonder', { yol: chat, baslik: 'Kötü' })).rejects.toThrow('Gizli'); rmSync(join(d, '.env')); await c.copy(chat, 'drop')
}, 60000)
