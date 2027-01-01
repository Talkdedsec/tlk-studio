import { afterAll, expect, test, vi } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'fs'
import { request } from 'http'
import { tmpdir } from 'os'
import { join } from 'path'
const base = mkdtempSync(join(tmpdir(), 'atolye-kart-')), dir = join(base, 'kasa'); mkdirSync(join(dir, '.atolye', 'trash'), { recursive: true }); process.env.ATOLYE_DATA = base
const conf = { vault: dir, provider: 'claude', permission: 'edits', models: {}, instructions: '', guard: 0 } as any
vi.mock('electron', () => ({ net: {}, shell: {}, dialog: {}, nativeTheme: {}, safeStorage: { isEncryptionAvailable: () => false }, session: {}, BrowserWindow: { getAllWindows: () => [] }, app: { getPath: () => base, getVersion: () => '0', on() {} } }))
vi.mock('../src/main/settings', () => ({ getSettings: () => conf, setSettings: (p: object) => Object.assign(conf, p) }))
vi.mock('../src/main/agents', () => ({ known: () => true, providers: () => [{ id: 'claude', found: true }], models: async () => [], maker: () => () => ({ send: async () => {}, stop() {}, decide() {}, dispose() {} }) }))
const ctl = await import('../src/main/control'), srv = await import('../src/main/servers'), v = await import('../src/main/vault'), c = await import('../src/main/chats'), { CARD_GUIDE, chatGuide } = await import('../src/main/helper'), { PASS, passOf, trim } = await import('../src/renderer/src/pass')
afterAll(() => { ctl.close(); try { rmSync(base, { recursive: true, force: true }) } catch { /* Windows kilidi */ } })
const chat = (n: string) => v.create('', n, '.chat', JSON.stringify(c.newDoc({})))
const toolOf = async (path: string) => { await ctl.boot(); const t = (srv.forCodex({ path }) as any).mcp_servers.tlkstudio, u = new URL(t.url)
  return async (name: string, a: object) => { const r = (await new Promise<any>((ok) => { const q = request({ host: u.hostname, port: u.port, path: '/mcp', method: 'POST', headers: { host: u.host, ...t.http_headers } }, (s) => { let b = ''; s.on('data', (d) => (b += d)); s.on('end', () => ok(JSON.parse(b))) }); q.end(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: a } })) })).result; if (r.isError) throw new Error(r.content[0].text); try { return JSON.parse(r.content[0].text) } catch { return r.content[0].text } } }

test('tuvaldeki sohbetin kartı yanına, istenen boyutta konur; değişince yeri ve boyutu kalır', async () => {
  const me = chat('Çizer'), use = await toolOf(me), cv = v.create('', 'Masa', '.canvas', JSON.stringify({ nodes: [{ id: 'ben', type: 'file', file: me, x: 100, y: 50, width: 420, height: 560 }], edges: [] }))
  const r = await use('not_yaz', { yol: 'Saat.html', metin: '<body class="atolye">1', tuval: 'burasi', w: 640, h: 9999 }); expect(r).toEqual({ yol: 'Saat.html', tuval: cv })
  const at = () => v.canvasAt(cv).nodes.find((n) => n.file === 'Saat.html'); expect(at()).toMatchObject({ x: 544, y: 50, width: 640, height: 1600 })
  await use('not_yaz', { yol: 'Saat.html', metin: '<body class="atolye">2', tuval: 'burasi' }); await use('not_duzelt', { yol: 'Saat.html', eski: '>2', yeni: '>3' })
  expect(at()).toMatchObject({ x: 544, y: 50, width: 640, height: 1600 }); expect(v.canvasAt(cv).nodes).toHaveLength(2); expect(readFileSync(join(dir, 'Saat.html'), 'utf8')).toContain('>3')
  // Kartın kendi verisi dosyayı değiştirmez; açık kart yeniden yüklenmez.
  const was = readFileSync(join(dir, 'Saat.html'), 'utf8'); v.cardSet('Saat.html', { skor: 3 }); expect(v.cardGet('Saat.html')).toEqual({ skor: 3 }); expect(readFileSync(join(dir, 'Saat.html'), 'utf8')).toBe(was)
})
test('tuvalde olmayan sohbet kart yapınca kendisiyle birlikte tuval kurulur, ikinci kart aynı tuvale gider', async () => {
  const me = chat('Yalnız'), use = await toolOf(me); conf.active = me
  const a = await use('not_yaz', { yol: 'Hesap.html', metin: '<b>1</b>', tuval: 'burasi' }); expect(a.tuval).toBe('Yalnız tuvali.canvas')
  const ns = v.canvasAt(a.tuval).nodes; expect(ns.map((n) => n.file)).toEqual([me, 'Hesap.html']); expect(ns[1].x).toBeGreaterThanOrEqual(ns[0].x + ns[0].width); expect(ns[1]).toMatchObject({ width: 420, height: 360 })
  expect((await use('not_yaz', { yol: 'İkinci.html', metin: '<b>2</b>', tuval: 'burasi' })).tuval).toBe(a.tuval); expect(v.canvasAt(a.tuval).nodes).toHaveLength(3)
  await expect(use('tuval_oku', {}).then(() => 'oldu')).resolves.toBe('oldu')
})
test('özel sekmenin sohbeti rehberi alır, kendi dosyasını değiştirir, tuval açmaz', async () => {
  v.create('', 'Boş sekme', '.html', '<!-- atolye:bos -->'); const p = await c.tab('Boş sekme.html'), doc = JSON.parse(readFileSync(join(dir, p), 'utf8'))
  expect(doc.instructions).toContain(CARD_GUIDE); expect(doc.instructions).toContain('hep bu dosyayı'); expect(chatGuide(p)).toContain('konu: "kart"'); expect(await c.tab('Boş sekme.html')).toBe(p)
})
test('kartın içinden yalnız zararsız kısayollar geçer', () => {
  const keys: Record<string, string> = { palette: 'ctrl+k', full: 'f11', next: 'ctrl+tab', prev: 'ctrl+shift+tab', jump: 'ctrl+j', close: 'ctrl+w', theme: 'ctrl+alt+k' }
  const combo = (e: KeyboardEvent) => [e.ctrlKey || e.metaKey ? 'ctrl' : '', e.altKey ? 'alt' : '', e.shiftKey ? 'shift' : '', e.key.toLowerCase()].filter(Boolean).join('+'), go = (k: unknown) => passOf(k, combo, (id) => keys[id])
  expect(go({ key: 'k', ctrlKey: true })).toBe('palette'); expect(go({ key: 'Tab', ctrlKey: true, shiftKey: true })).toBe('prev'); expect(go({ key: 'F11' })).toBe('full')
  for (const k of [{ key: 'w', ctrlKey: true }, { key: 'k', ctrlKey: true, altKey: true }, { key: 'Delete' }, { key: 5 }, {}, null, 'ctrl+k']) expect(go(k)).toBeUndefined()
  expect(PASS).not.toContain('close')
})
test('içi kullanılan kart ekrandan çıkınca sökülmez', () => {
  const had = new Set(['a', 'oyun', 'b', 'c', 'd']); trim(had, new Set(['d']), ['oyun'], 2); expect([...had]).toEqual(['oyun', 'd'])
  const all = new Set(['a', 'b', 'c']); trim(all, new Set(['a', 'b', 'c']), [], 1); expect(all.size).toBe(3)
})
