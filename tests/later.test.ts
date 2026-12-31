import { afterAll, expect, test, vi } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
const base = mkdtempSync(join(tmpdir(), 'atolye-later-')), dir = join(base, 'kasa'); mkdirSync(join(dir, '.atolye', 'trash'), { recursive: true })
const sent: string[] = [], made: string[] = []; let emitTo: ((e: any) => void) | undefined
const conf = { vault: dir, provider: 'claude', permission: 'ask', models: {}, instructions: '', studio: false } as any
vi.mock('electron', () => ({ shell: {}, app: { getPath: () => base, getAppMetrics: () => [] }, BrowserWindow: { getAllWindows: () => [] } }))
vi.mock('../src/main/settings', () => ({ getSettings: () => conf, setSettings: (p: object) => Object.assign(conf, p) }))
vi.mock('../src/main/agents', () => { const f = (o: any, e: any) => { made.push(o.permission); emitTo = e; return { send: async (t: string) => { sent.push(t) }, stop() {}, decide() {}, dispose() {} } }; return { known: (p: string) => ['claude', 'codex'].includes(p), maker: () => f } })
vi.mock('../src/main/skills', () => ({ attach: (k: string) => `<beceri ${k}>` }))
let slow = 0; vi.mock('../src/main/undo', () => ({ snapshot: async () => { if (slow) await new Promise((r) => setTimeout(r, slow)); return 'a'.repeat(40) }, compare: async () => undefined }))
const c = await import('../src/main/chats'), v = await import('../src/main/vault')
afterAll(() => rmSync(base, { recursive: true, force: true }))
const beat = () => new Promise((r) => setTimeout(r, 30))
test('zamanı gelen gider, meşgulken bekler, tekrarlanan ileri atlar', async () => {
  const p = v.create('', 'S', '.chat', '{}'), t = Date.now()
  await c.later(p, { text: 'bir', at: t + 1000 }); await c.later(p, { text: 'saatlik', at: t + 2000, every: 'hour' })
  c.tick(t); await beat(); expect(sent).toEqual([])
  c.tick(t + 5000); await beat(); expect(sent).toEqual(['bir'])
  c.tick(t + 5000); await beat(); expect(sent).toHaveLength(1)
  emitTo!({ t: 'done' }); await beat()
  c.tick(t + 10 * 36e5); await beat(); expect(sent).toEqual(['bir', 'saatlik'])
  const l = JSON.parse(readFileSync(join(dir, p), 'utf8')).later; expect(l).toHaveLength(1); expect(l[0].at).toBe(t + 2000 + 10 * 36e5)
  await expect(c.later(p, { text: 'x', at: t - 1e6 })).rejects.toThrow()
})
test('zamanlanan ileti dosya yolunu ve becerisini taşır', async () => {
  const p = v.create('', 'B', '.chat', '{}'), t = Date.now(); sent.length = 0
  await c.later(p, { text: 'bak @[S.chat]', at: t + 1000, skills: ['denet'] })
  expect(JSON.parse(readFileSync(join(dir, p), 'utf8')).later[0].skills).toEqual(['denet'])
  c.tick(t + 5000); await beat(); expect(sent[0]).toContain(`"${join(dir, 'S.chat').replace(/\\/g, '/')}"`); expect(sent[0]).not.toContain('@['); expect(sent[0]).toContain('<beceri denet>')
  emitTo!({ t: 'done' }); await beat()
})
test('kalıcı talimat değişince süren sohbet yenisini görür, değişmeyince yinelemez', async () => {
  const p = v.create('', 'T', '.chat', '{}'); sent.length = 0; conf.instructions = 'ESKİ KURAL'
  await c.send(p, 'bir'); await beat(); emitTo!({ t: 'session', id: 'o1' }); emitTo!({ t: 'done' }); await beat()
  await c.send(p, 'iki'); await beat(); emitTo!({ t: 'done' }); await beat()
  conf.instructions = 'YENİ KURAL'; await c.send(p, 'üç'); await beat(); emitTo!({ t: 'done' }); await beat()
  conf.instructions = ''; await c.send(p, 'dört'); await beat(); emitTo!({ t: 'done' }); await beat()
  expect(sent[0]).toContain('ESKİ KURAL'); expect(sent[1]).not.toContain('KURAL'); expect(sent[2]).toContain('YENİ KURAL'); expect(sent[3]).toContain('kaldırıldı')
})
test('hak dolunca kart çıkar, sonra sürdürme zamanlanır', async () => {
  const p = v.create('', 'L', '.chat', '{}'), at = Date.now() + 36e5; sent.length = 0
  await c.send(p, 'uzun iş'); await beat(); emitTo!({ t: 'limit', resets: at }); emitTo!({ t: 'done', error: 'usage limit reached' }); await beat()
  const m = (await c.open(p)).doc.messages.at(-1)!; expect(m.limit?.resets).toBe(at)
  await c.again(p, m.id, { at }); const l = (await c.open(p)).doc.later!; expect(l[0].text).toBe('uzun iş'); expect(l[0].at).toBeGreaterThan(at)
})
test('cevap biterken gelen ileti ikinci işi başlatmaz, sırayla gider', async () => {
  const p = v.create('', 'K', '.chat', '{}'); sent.length = 0
  await c.send(p, 'ilk'); await beat(); slow = 60; emitTo!({ t: 'text', text: 'cevap' }); emitTo!({ t: 'done' })
  await c.send(p, 'ikinci'); expect(sent).toHaveLength(1); expect(c.busy(p)).toBe(true)
  await expect(c.set(p, { provider: 'codex' })).rejects.toThrow()
  await new Promise((r) => setTimeout(r, 250)); slow = 0
  expect(sent).toHaveLength(2); expect((await c.open(p)).doc.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant'])
  emitTo!({ t: 'done' }); await beat(); expect(c.busy(p)).toBe(false)
})
test('hak dolunca yalnız açıksa öteki hesaba geçer, onunki de dolunca durur', async () => {
  const p = v.create('', 'H', '.chat', '{}'); Object.assign(conf, { accounts: [{ id: 'iki', name: 'İkinci', provider: 'claude' }], account: {} })
  const full = async () => { emitTo!({ t: 'limit' }); emitTo!({ t: 'done', error: 'usage limit' }); await beat() }
  sent.length = 0; await c.send(p, 'iş'); await beat(); await full(); expect(sent).toHaveLength(1); expect(conf.account.claude).toBeUndefined()
  // Az önce dolan ana hesap bir saat boyunca yeniden seçilmez.
  conf.autoSwitch = true; await c.send(p, 'iş2'); await beat(); await full(); expect(conf.account.claude).toBe('iki'); expect(sent).toHaveLength(3)
  await full(); expect(sent).toHaveLength(3); conf.autoSwitch = false
})
test('hak dolunca sıradaki iletiler harcanmaz, sürünce sırayla gider', async () => {
  const p = v.create('', 'Sira', '.chat', '{}'); sent.length = 0
  await c.send(p, 'bir'); await beat(); await c.send(p, 'iki'); emitTo!({ t: 'limit' }); emitTo!({ t: 'done', error: 'usage limit' }); await beat()
  expect(sent).toHaveLength(1); const s = await c.open(p); expect(s.queue).toHaveLength(1); expect(s.limited).toBe(true)
  await c.again(p, s.doc.messages.at(-1)!.id, {}); await beat(); emitTo!({ t: 'done' }); await beat(); expect(sent.at(-1)).toContain('iki'); emitTo!({ t: 'done' }); await beat()
})
test('durdurulan tur sonradan kendiliğinden başlamaz', async () => {
  const p = v.create('', 'Dur', '.chat', '{}'); sent.length = 0; slow = 4600
  const go = c.send(p, 'yavaş'); await beat(); await c.stop(p); slow = 0; await go; await beat(); expect(sent).toHaveLength(0); expect((await c.open(p)).status).not.toBe('working')
}, 12000)
test('çalışırken değişen yetki sonraki turda geçerli olur', async () => {
  const p = v.create('', 'Yetki', '.chat', '{}'); made.length = 0
  await c.send(p, 'bir'); await beat(); await c.set(p, { permission: 'read' }); emitTo!({ t: 'done' }); await beat(); await c.send(p, 'iki'); await beat(); expect(made.at(-1)).toBe('read'); expect(made).toHaveLength(2); emitTo!({ t: 'done' }); await beat()
})
