import { afterAll, expect, test, vi } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
const base = mkdtempSync(join(tmpdir(), 'atolye-mod-')), conf = { vault: base, provider: 'claude', permission: 'edits', models: {}, instructions: '', guard: 0, plugins: [] as string[] } as any
process.env.ATOLYE_DATA = base
vi.mock('electron', () => ({ net: {}, shell: { trashItem: async (f: string) => rmSync(f, { recursive: true, force: true }), openPath: async () => '' }, dialog: {}, nativeTheme: {}, safeStorage: { isEncryptionAvailable: () => false }, app: { getPath: () => base, getAppPath: () => process.cwd(), getVersion: () => '1.0.0' }, BrowserWindow: { getAllWindows: () => [] } }))
vi.mock('../src/main/settings', () => ({ getSettings: () => conf, setSettings: (p: object) => Object.assign(conf, p) }))
const m = await import('../src/main/plugins'), n = await import('../src/main/modnet'), k = await import('../src/renderer/src/modkit'), ctl = await import('../src/main/control')
afterAll(() => { try { ctl.close(); rmSync(base, { recursive: true, force: true }) } catch { /* Windows kilidi */ } })
const b64 = (s: string) => Buffer.from(s).toString('base64'), pkg = (files: Record<string, string>) => JSON.stringify({ tlkmod: 1, files })
const home = join(base, 'eklentiler'), make = (x: object) => m.put((x as any).id, m.plan({ name: 'Deneme', ...x } as any))

test('paket dışarı yazamaz, beklenmeyen dosya taşıyamaz', () => {
  // Ortak geçici klasörde başka programın aynı adlı dosyası olabilir; bizim dokunmadığımıza bakılır.
  const outside = () => { try { return readFileSync(join(tmpdir(), 'a.js'), 'utf8') } catch { return null } }, was = outside()
  for (const f of ['../a.js', 'a/../../b.js', '/etc/a.js', 'C:/a.js', 'a\\..\\b.js', 'calis.exe', 'a.ps1', '.gizli.js', 'a/b/c/d/e/f.js']) expect(() => m.unpack(pkg({ [f]: b64('x') })), f).toThrow()
  expect(() => m.unpack('{"tlkmod":2,"files":{}}')).toThrow(); expect(outside()).toBe(was)
  const d = m.unpack(pkg({ 'plugin.json': b64('{"id":"iyi-mod","name":"İyi"}'), 'resim/a.png': b64('x') })); expect(m.read(d).name).toBe('İyi'); rmSync(d, { recursive: true })
})
test('biçim dışarı çağrı yapamaz, gömülü resim ve yazı tipi serbest', () => {
  for (const c of ['@import "x"', 'a{background:url(https://x.com/a.png)}', 'a{background:u\\72l(//x)}', 'a{background:image-set("x" 1x)}', 'a{background:url(/**/"//x")}', 'a{src:url(data:text/html,x)}']) expect(() => m.cssOk(c), c).toThrow()
  for (const c of ['a{background:url(data:image/png;base64,AA)}', '@font-face{font-family:X;src:url("data:font/woff2;base64,AA")}', 'a{src:url(data:application/font-woff;base64,AA)}']) expect(m.cssOk(c)).toBe(c)
})
test('yazılan mod geri alınır, paylaşılır, yeniden kurulur', () => {
  make({ id: 'sayac', js: '1', pages: [{ id: 'yan', name: 'Yan', place: 'side', html: '<p>1' }, { id: 'pen', place: 'float', w: 5000, html: '<p>2' }] })
  const p = m.list()[0]; expect(p.pages.map((x) => [x.id, x.place, x.w])).toEqual([['yan', 'side', undefined], ['pen', 'float', 1600]]); expect(p.pending).toBeUndefined()
  make({ id: 'sayac', html: '<p>yeni' }); expect(existsSync(join(home, 'sayac', 'yan.html'))).toBe(false); expect(m.list()[0]).toMatchObject({ old: true, version: '2.0.0' })
  expect(m.back('sayac').script).toBe(true); expect(m.back('sayac').version).toBe('2.0.0')
  const d = m.unpack(m.pack('sayac')); expect(m.install(d).id).toBe('sayac'); rmSync(d, { recursive: true })
  for (const x of [{ id: '../kotu', js: '1' }, { id: 'kum', js: '1' }, { id: 'aa' }, { id: 'aa', js: '1', permissions: ['her-sey'] }, { id: 'aa', js: '1', commands: [{ id: 'x', name: 'x', key: 'ctrl+w' }] }, { id: 'aa', pages: [{ id: '../x', html: 'x' }] }, { id: 'aa', pages: [{ id: 'x', place: 'ust', html: 'x' }] }, { id: 'aa', js: '1', permissions: ['internet'] }, { id: 'aa', js: '1', sites: ['api.ornek.com'] }, { id: 'aa', js: '1', permissions: ['internet'], sites: ['127.0.0.1'] }]) expect(() => m.plan({ name: 'x', ...x } as any), JSON.stringify(x)).toThrow()
})
test('dosyası değişen mod yeni izinle çalışmaz', () => {
  make({ id: 'degisen', js: '1', permissions: ['internet'], sites: ['api.ornek.com'] }); conf.plugins = ['degisen']; expect(m.page('degisen', '__mod')).toBeTruthy()
  const f = join(home, 'degisen', 'plugin.json'), j = JSON.parse(readFileSync(f, 'utf8')); writeFileSync(f, JSON.stringify({ ...j, permissions: ['internet', 'komut'], sites: ['api.ornek.com', 'baska.com'] }))
  const p = m.list().find((x) => x.id === 'degisen')!; expect(p.pending).toEqual(['komut', 'site:baska.com']); expect(m.page('degisen', '__mod')).toBeNull(); expect(m.about(p)).toContain('baska.com')
  m.grant(p); expect(m.list().find((x) => x.id === 'degisen')!.pending).toBeUndefined()
  for (const x of ['../degisen.izin', '..\\degisen.izin', 'plugin.exe']) expect(m.page('degisen', x)).toBeNull()
})
test('mod kurmak tam yetkide de sorulur, salt okunurda olmaz', async () => {
  const a = { kimlik: 'yeni', ad: 'Yeni', aciklama: 'x', izinler: ['internet', 'komut'], siteler: ['*.ornek.com'], sayfalar: [{ kimlik: 'p', yer: 'yuzen', html: '<b>gizli kod</b>' }] }, w = (perm: any) => ({ path: 'Y.chat', perm, key: '' })
  for (const y of ['full', 'edits', 'ask']) { const q = await ctl.gateOf('mod_yaz', a, w(y)); expect(q).toContain('*.ornek.com'); expect(q).toContain('komut çalıştırmak ister'); expect(q).toContain('gizli kod'); expect(q).toContain('yüzen pencerede') }
  await expect(ctl.gateOf('mod_yaz', a, w('read'))).rejects.toThrow('salt okunur')
})
test('internet yalnız bildirilen sitelere ve açık adreslere çıkar', async () => {
  for (const x of ['127.0.0.1', '10.1.1.1', '192.168.1.1', '172.20.0.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '64:ff9b::7f00:1', '2002:7f00:1::', 'yok']) expect(n.openIp(x), x).toBe(false)
  for (const x of ['1.1.1.1', '2606:4700:4700::1111']) expect(n.openIp(x), x).toBe(true)
  for (const x of ['localhost', 'yazici.local', '1.2.3.4', '*.com', 'a b.com', 'x.com/y', 'http://x.com']) expect(n.siteOk(x), x).toBe(false)
  const s = ['api.ornek.com', '*.genis.org']; expect(n.target('https://a.genis.org/x', s).hostname).toBe('a.genis.org')
  for (const x of ['http://api.ornek.com', 'https://ornek.com', 'https://api.ornek.com.kotu.com', 'https://kotugenis.org', 'https://a@api.ornek.com', 'https://api.ornek.com:8443', 'file:///c:/x', 'x']) expect(() => n.target(x, s), x).toThrow()
  await new Promise<void>((ok) => n.guarded('localhost', { all: false } as any, (e) => { expect(String(e)).toContain('yerel ağ'); ok() }))
})
test('işlev, olay ve hız denetimi', () => {
  k.allowed('data.get', []); k.allowed('run', ['komut']); for (const [a, p] of [['run', []], ['net.fetch', ['komut']], ['chats.send', ['chats.read']], ['notes.write', ['notes.read']], ['constructor', []], ['yok', ['komut']]] as [string, string[]][]) expect(() => k.allowed(a, p)).toThrow()
  expect(['command', 'button', 'start', 'theme', 'chat', 'tab', 'note'].filter((x) => k.hears(x, []))).toEqual(['command', 'button', 'start', 'theme']); expect(k.hears('note', ['files.list'])).toBe(true)
  expect([1, 2, 3, 4, 5].map(() => k.spend('a', 'toast', 1000))).toEqual([true, true, true, true, false]); expect(k.spend('a', 'toast', 12000)).toBe(true); expect(k.spend('b', 'toast', 1000)).toBe(true)
})
test('tuşlar: AltGr ile yazı yazmak komut çalıştırmaz', () => {
  const e = (o: object) => k.modCombo({ key: 'h', code: 'KeyH', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...o })
  expect(e({ ctrlKey: true, altKey: true })).toBe('ctrl+alt+h'); expect(e({ ctrlKey: true, altKey: true, shiftKey: true, key: 'µ', code: 'KeyM' })).toBe('ctrl+alt+shift+m'); expect(e({ ctrlKey: true, altKey: true, getModifierState: () => true })).toBe('')
  for (const x of ['ctrl+w', 'h', 'alt+f4', 'ctrl+alt+enter', 'ctrl+alt+h;x']) expect(m.keyOk(x), x).toBe(false); expect(m.keyOk('alt+shift+f5')).toBe(true)
})
test('biçim: seçici ve bildirim kuralları', () => {
  expect(k.aim(':root[data-theme="light"] .side, body, .app .tab, html')).toBe(':root[data-theme="light"] :scope .side, :scope, :scope .tab, :scope')
  expect(k.onRoot(':scope > .side')).toBe(false); expect(k.onRoot('.a, :scope:not(.x)')).toBe(true)
  expect(k.sift('color: red; z-index: 9999; display: none; background: url("data:image/png;a")')).toEqual({ calm: 'color:red;background:url("data:image/png;a")', bold: 'z-index:40;display:none' })
  expect(k.sift('opacity: 0; display: none; flex-direction: row-reverse', true)).toEqual({ calm: '', bold: 'flex-direction:row-reverse' }); expect(k.sift('z-index: calc(9 * 999)').bold).toBe('')
})
test('hazır modlar açılır', () => { const l = m.ready(); expect(l.map((p) => p.id)).toEqual(expect.arrayContaining(['retro-ekran', 'hizli-not', 'kum'])); for (const p of l) expect(p.css || p.script || p.pages.length || p.skin, p.id).toBeTruthy() })

test('yarıda kalan kurulum çalışan sürümü bozmaz, her kurulum yeni kimlik alır', async () => {
  make({ id: 'saglam', css: '.tab{color:red}' }); const a = m.read(join(home, 'saglam')); await new Promise((r) => setTimeout(r, 20))
  expect(() => m.put('saglam', { 'plugin.json': '{bozuk' })).toThrow(); expect(m.read(join(home, 'saglam')).rev).toBe(a.rev)
  expect(make({ id: 'saglam', css: '.tab{color:blue}' }).rev).not.toBe(a.rev); expect(m.back('saglam').css).toContain('red')
})
test('okunmayan renkler programınkine döner', () => {
  const s = (dark: object) => m.shape({ id: 'renkli', skin: { dark } }).skin!.dark
  expect(s({ '--ink': '#222', '--card': '#212226', '--red': '#f00' })).toEqual({ '--red': '#f00' })
  expect(s({ '--ink': '#ffffff00' })).toEqual({}); expect(s({ '--bg': '#101830', '--card': '#182244' })).toEqual({ '--bg': '#101830', '--card': '#182244' })
})
