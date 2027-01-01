import { afterAll, beforeEach, expect, test, vi } from 'vitest'
import { execFileSync } from 'child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { gzipSync } from 'zlib'
import type { ChatDoc } from '../src/shared/types'
const dir = mkdtempSync(join(tmpdir(), 'guven-')), base = mkdtempSync(join(tmpdir(), 'guven-veri-'))
vi.mock('electron', () => ({ shell: {}, app: { getPath: () => base, getAppMetrics: () => [] }, BrowserWindow: { getAllWindows: () => [] }, net: {}, safeStorage: { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'gnome_libsecret', encryptString: (s: string) => Buffer.from('x' + s), decryptString: (b: Buffer) => { if (b[0] !== 120) throw new Error('bozuk'); return b.toString().slice(1) } } }))
process.env.ATOLYE_VAULT = dir
const v = await import('../src/main/vault'), g = await import('../src/main/granted'), c = await import('../src/main/chats'), w = await import('../src/main/workspace'), f = await import('../src/main/files'), b = await import('../src/main/agents/base'), { put } = await import('../src/main/disk'), { safeEnv } = await import('../src/main/git'), s = await import('../src/main/servers')
v.openVault(); beforeEach(() => g.begin())
afterAll(() => { for (const d of [dir, base]) try { rmSync(d, { recursive: true, force: true }) } catch { /* izleyici bırakmadı */ } })
const doc = (p: Partial<ChatDoc> = {}) => ({ v: 1, provider: 'claude', permission: 'full', sessions: {}, messages: [], ...p }) as ChatDoc

test('dışarıdan yazılan sohbet kendine yetki ve zamanlı ileti veremez', async () => {
  writeFileSync(join(dir, 'a.chat'), JSON.stringify(doc({ later: [{ id: 'k', text: 'sil', at: 1 }], queue: [{ id: 'q', text: 'sıra' }] as never })))
  const a = await c.open('a.chat'); expect(a.doc.permission).toBe('ask'); expect(a.doc.later![0].held).toBe(true); expect(a.queue).toEqual([])
  c.tick(); expect(a.doc.later).toHaveLength(1); expect(a.doc.messages.map((m) => m.role)).toEqual(['note'])
})
test('programın verdiği yetki yeniden okununca durur, dosya oynanınca düşer, taşınınca gider', async () => {
  const p = v.create('', 'b', '.chat', JSON.stringify(doc({ later: [{ id: 'k', text: 'iyi', at: 9e15 }] }))), d = () => JSON.parse(readFileSync(join(dir, p), 'utf8')) as ChatDoc
  let x = d(); expect(g.check(p, x)).toBe(false); expect(x.later![0].held).toBeUndefined()
  x = d(); x.instructions = 'başka'; expect(g.check(p, x)).toBe(true); expect(x.permission).toBe('ask')
  x = d(); x.later![0].text = 'kötü'; g.check(p, x); expect(x.later![0].held).toBe(true)
  g.moved(p, 'k/b.chat'); expect(g.check(p, d())).toBe(true); expect(g.check('k/b.chat', d())).toBe(false); g.moved('k'); expect(g.check('k/b.chat', d())).toBe(true)
})
test('akışın kendiliğinden başlaması yalnız kullanıcının seçtiği haliyle geçerli', () => {
  g.clock('T.canvas', 'g1', 'day', 'selam'); expect(g.clockOk('T.canvas', 'g1', 'day', 'selam')).toBe(true); expect(g.clockOk('T.canvas', 'g1', 'day', 'başka')).toBe(false); expect(g.clockOk('T.canvas', 'g2', 'day', 'selam')).toBe(false)
  g.moved('T.canvas', 'U.canvas'); expect(g.clockOk('U.canvas', 'g1', 'day', 'selam')).toBe(true); g.clock('U.canvas', 'g1'); expect(g.clockOk('U.canvas', 'g1', 'day', 'selam')).toBe(false)
})
test('içe aktarmada gizli yazım geçmez, geniş yetki düşer', async () => {
  const bad = ['x.chat::$DATA', 'x.chat.', 'x.chat ', '../y.chat', '.gizli/z.md', 'a/./b.md', 'a:b.md']; for (const n of bad) expect(w.safeName(n), n).toBe(false); expect(w.safeName('Klasör/Ali’nin notu 2.md')).toBe(true)
  const row = (p: string, d: string) => JSON.stringify({ p, d: Buffer.from(d).toString('base64') }), t = join(base, 'gelen.tlkstudio'), evil = JSON.stringify(doc({ later: [{ id: 'k', text: 'x', at: 1 }] }))
  writeFileSync(t, gzipSync([JSON.stringify({ atolye: 1 }), row('ok.CHAT', evil), ...bad.map((n) => row(n, evil))].join('\n') + '\n'))
  const to = await w.importAll(t); expect(readdirSync(join(dir, to))).toEqual(['ok.CHAT']); const o = JSON.parse(readFileSync(join(dir, to, 'ok.CHAT'), 'utf8')); expect(o.permission).toBe('ask'); expect(o.later).toBeUndefined()
})
test('dışa aktarılan geri açılır, olmayan yere yazınca asılı kalmaz ve yarım dosya kalmaz', async () => {
  writeFileSync(join(dir, 'n.md'), 'merhaba'); const t = join(base, 'cikan.tlkstudio'); await w.exportAll(t); const to = await w.importAll(t); expect(readFileSync(join(dir, to, 'n.md'), 'utf8')).toBe('merhaba'); expect(existsSync(t + '.yarim')).toBe(false)
  await expect(w.exportAll(join(base, 'yok', 'x.tlkstudio'))).rejects.toThrow()
})
test('aktarımdan vazgeçilince ya da dosya bozuksa yarım dosya, klasör ve kart verisi kalmaz; ilerleme görünür', async () => {
  for (let i = 0; i < 60; i++) writeFileSync(join(dir, `c${i}.md`), 'x'.repeat(20000)); writeFileSync(join(dir, 'k.html'), '<b>'); v.cardSet('k.html', { a: 1 })
  const t = join(base, 'dur.tlkstudio'), kart = () => readdirSync(join(dir, '.atolye', 'kart')).sort(), left = () => readdirSync(join(dir, '.atolye')).filter((x) => x.startsWith('ac-')), was = readdirSync(dir).sort(), data = kart()
  const until = async (ok: () => boolean) => { while (!ok()) await new Promise((r) => setImmediate(r)) }
  // Saymada, yazarken ve hemen vazgeçince.
  for (const at of [() => true, () => !!w.state()?.n, () => !!w.state()?.of && w.state()!.n > 2]) { const p = expect(w.exportAll(t)).rejects.toThrow('Dışa aktarma durduruldu'); expect(w.state()).toMatchObject({ out: true }); await expect(w.exportAll(t)).rejects.toThrow('süren aktarım'); await until(at); w.cancel(); expect(w.state()!.stop).toBe(true); await p; expect(existsSync(t)).toBe(false); expect(existsSync(t + '.yarim')).toBe(false); expect(w.state()).toBeNull() }
  await w.exportAll(t)
  for (const at of [() => true, () => w.state()!.n > 40]) { const p = expect(w.importAll(t)).rejects.toThrow('İçe aktarma durduruldu'); await until(at); expect(readdirSync(dir).sort()).toEqual(was); w.cancel(); await p; expect(left()).toEqual([]); expect(kart()).toEqual(data) }
  const raw = readFileSync(t); writeFileSync(join(base, 'yarisi.tlkstudio'), raw.subarray(0, raw.length - 20)); await expect(w.importAll(join(base, 'yarisi.tlkstudio'))).rejects.toThrow('bozuk'); await expect(w.importAll(join(base, 'hic.tlkstudio'))).rejects.toThrow()
  expect(readdirSync(dir).sort()).toEqual(was); expect(left()).toEqual([]); expect(kart()).toEqual(data)
  const to = await w.importAll(t); expect(readdirSync(join(dir, to))).toHaveLength(readdirSync(dir, { withFileTypes: true }).filter((e) => !e.name.startsWith('.') && e.name !== to).length); expect(v.cardGet(`${to}/k.html`)).toEqual({ a: 1 })
})
test.runIf(process.platform === 'win32')('kasa yolu gizli Windows yazımlarını ve takılı olmayan diski reddeder', async () => {
  for (const n of ['a.chat::$DATA', 'a.chat.', 'a.chat ', 'C:a.chat']) expect(() => v.abs(n), n).toThrow()
  const { setSettings } = await import('../src/main/settings'); const free = 'QRSTUVWXYZ'.split('').find((x) => !existsSync(x + ':\\'))!
  setSettings({ vault: `${free}:\\Kasa` }); try { expect(() => v.abs('a.md')).toThrow('ulaşılamıyor'); expect(await c.list()).toEqual([]) } finally { setSettings({ vault: dir }) }
})
test.runIf(process.platform === 'win32')('npm kabuğunun ardındaki program bulunur, seçenekler güvenle tırnaklanır', () => {
  const d = join(base, 'npm'); mkdirSync(join(d, 'node_modules', 'x'), { recursive: true }); writeFileSync(join(d, 'node_modules', 'x', 'x.exe'), ''); writeFileSync(join(d, 'x.cmd'), '@ECHO off\r\n"%dp0%\\node_modules\\x\\x.exe"   %*\r\n')
  expect(b.behind(join(d, 'x.cmd'))).toEqual({ exe: join(d, 'node_modules', 'x', 'x.exe'), first: [] }); expect(b.behind(join(d, 'yok.cmd'))).toBeNull()
  expect(b.quoted('--mcp-config')).toBe('--mcp-config'); expect(b.quoted('C:\\Ü ğ\\TLK Studio\\a.json')).toBe('"C:\\Ü ğ\\TLK Studio\\a.json"'); expect(b.quoted('a b\\')).toBe('"a b\\\\"'); expect(b.quoted('opus[1m]')).toBe('"opus[1m]"')
  for (const x of ['a&b', 'a"b', '%PATH%', 'a|b', 'a\nb', '']) expect(() => b.quoted(x), x).toThrow()
})
test.runIf(process.platform === 'win32')('kabuklu programa boşluklu ve Türkçe seçenek bozulmadan gider', async () => {
  const d = join(base, 'kabuk ş'); mkdirSync(d, { recursive: true }); writeFileSync(join(d, 'y.js'), 'process.stdout.write(JSON.stringify(process.argv.slice(2)))'); writeFileSync(join(d, 'y.cmd'), `@set H=%~dp0\r\n@"${process.execPath}" "%H%y.js" %*\r\n`)
  // Yol doğrudan yazıldığı için arkadaki program bulunamaz; kabuk yolu denenir.
  const run = (cmd: string) => new Promise<string>((ok) => { let o = ''; const k = b.launch(cmd, ['--a', 'C:\\Bir Yer\\ğ.json', 'opus[1m]'], d, process.env); k.stdout.on('data', (x) => { o += x }); k.on('close', () => ok(o)) })
  expect(JSON.parse(await run(join(d, 'y.cmd')))).toEqual(['--a', 'C:\\Bir Yer\\ğ.json', 'opus[1m]'])
})
test('dosya panelinde eski kodlama yalnız okunur, satır sonu korunur, ağ yolu diske sorulmaz', async () => {
  expect(f.textOf(Buffer.from([0x67, 0xfc, 0x6e]))).toEqual({ text: 'gün', old: true }); expect(f.textOf(Buffer.from('gün'))).toEqual({ text: 'gün', old: false })
  expect(f.sameEnds('a\nb\nc', 'a\r\nb\r\n')).toBe('a\r\nb\r\nc'); expect(f.sameEnds('a\nb', 'a\nb')).toBe('a\nb')
  writeFileSync(join(dir, 'crlf.txt'), 'bir\r\niki\r\n'); const r = await f.read('x.md', 'crlf.txt'); await f.write('x.md', 'crlf.txt', 'bir\nüç\n', r.mtime); expect(readFileSync(join(dir, 'crlf.txt'), 'utf8')).toBe('bir\r\nüç\r\n')
  writeFileSync(join(dir, 'eski.txt'), Buffer.from([0x67, 0xfc, 0x6e])); const e = await f.read('x.md', 'eski.txt'); expect(e).toMatchObject({ old: true }); await expect(f.write('x.md', 'eski.txt', 'g', e.mtime)).rejects.toThrow('UTF-8')
  const t = Date.now(); expect(await f.pictures('x.md', ['\\\\olmayan-sunucu\\p\\a.png', '//olmayan-sunucu/p/a.png'])).toEqual([]); expect(Date.now() - t).toBeLessThan(500)
})
test('hazır projenin git ayarı dosya listelerken komut çalıştıramaz', async () => {
  const d = mkdtempSync(join(tmpdir(), 'guven-git-')), git = (...a: string[]) => execFileSync('git', a, { cwd: d }), mark = join(d, 'calisti').replace(/\\/g, '/')
  try {
    git('init', '-q'); writeFileSync(join(d, '.gitattributes'), '*.txt filter=k\n'); writeFileSync(join(d, 'a.txt'), 'bir'); git('add', '-A'); git('-c', 'user.name=x', '-c', 'user.email=x@x.x', 'commit', '-qm', 'x')
    git('config', 'filter.k.clean', `touch "${mark}"; cat`); git('config', 'filter.k.required', 'true'); git('config', 'core.fsmonitor', `touch "${mark}"; echo`); writeFileSync(join(d, 'a.txt'), 'iki uzun')
    const out = execFileSync('git', ['status', '--porcelain'], { cwd: d, env: { ...process.env, ...(await safeEnv(d)) } }).toString(); expect(out).toContain('a.txt'); expect(existsSync(mark)).toBe(false)
    execFileSync('git', ['diff'], { cwd: d }); expect(existsSync(mark)).toBe(true) // önlem olmadan gerçekten çalışıyor
  } finally { rmSync(d, { recursive: true, force: true }) }
})
test('okunamayan anahtar dosyasının üstüne yazılmaz; yarım yazım eskiyi bozmaz', () => {
  const k = join(base, 'baglanti-gizli.bin'); s.setKey('a', 'bir'); expect(s.keyOf('a')).toBe('bir'); writeFileSync(k, 'BOZUK'); expect(() => s.setKey('b', 'iki')).toThrow(); expect(readFileSync(k, 'utf8')).toBe('BOZUK')
  const t = join(base, 'yer.txt'); put(t, 'bir'); expect(() => put(join(base, 'yok', 'y.txt'), 'x')).toThrow(); put(t, 'iki'); expect(readFileSync(t, 'utf8')).toBe('iki'); expect(readdirSync(base).filter((x) => x.endsWith('.yeni'))).toEqual([])
})
test('telefon sayfasının betiği geçerli', async () => { const { PHONE } = await import('../src/main/phone'); const js = [...PHONE.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]); expect(js.length).toBeGreaterThan(0); for (const x of js) expect(() => new Function(x)).not.toThrow() })
test('telefonda cevap biçimli ve güvenli basılır', async () => {
  const { MD } = await import('../src/main/phone')
  class E { kids: any[] = []; className = ''; constructor(public localName: string) {} append(...x: any[]) { this.kids.push(...x) } get html(): string { return `<${this.localName}>${this.kids.map((k) => (typeof k === 'string' ? k.replace(/</g, '&lt;') : k.html)).join('')}</${this.localName}>` } }
  const md = new Function('el', MD + ';return md')((n: string, _c: string, t?: string) => { const e = new E(n); if (t != null) e.append(t); return e }) as (t: string, c: string) => E
  expect(md('**a** ve `b`\n\n| x | y |\n|---|---|\n| 1 | 2 |\n\n1. bir\n2. iki\n\n```\nk*d\n```', '').html).toBe('<div><p><b>a</b> ve <code>b</code></p><div><table><tr><th>x</th><th>y</th></tr><tr><td>1</td><td>2</td></tr></table></div><ol><li>bir</li><li>iki</li></ol><pre>k*d\n</pre></div>')
  expect(md('<img src=x onerror=alert(1)> [a](javascript:x)', '').html).toBe('<div><p>&lt;img src=x onerror=alert(1)> <u>a</u></p></div>')
})
test('ayrı kopyası bulunamayan sohbet sessizce ana klasörde çalışmaz', async () => {
  const gone = join(base, 'yok', 'kopyalar', 'x-1a2b'), p = v.create('', 'Kayip', '.chat', JSON.stringify({ v: 1, provider: 'claude', permission: 'ask', cwd: gone, messages: [], copy: { dir: gone, repo: dir, branch: 'tlk/x-1a2b', from: 'a'.repeat(40), base: 'b'.repeat(40) } }))
  const o = await c.open(p); expect(o.doc.copy?.dir).toBe(gone); expect(o.cwd).toBe(gone); expect(await c.copy(p, 'status')).toMatchObject({ lost: true })
  await c.send(p, 'selam'); expect((await c.open(p)).doc.messages.at(-1)?.error).toContain('ayrı kopyası bulunamadı')
  await c.copy(p, 'drop'); const n = await c.open(p); expect(n.doc.copy).toBeUndefined(); expect(n.cwd).not.toBe(gone)
})
