import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
const h = vi.hoisted(() => ({ home: '', settings: {} as any }))
vi.mock('os', async (o) => { const real = (await o()) as any; const homedir = () => h.home; return { ...real, homedir, default: { ...real, homedir } } })
const { tmpdir } = await import('os')
h.home = mkdtempSync(join(tmpdir(), 'tlk-getir-'))
const lock = (s: string) => Buffer.from('K:' + Buffer.from(s).toString('base64'))
vi.mock('electron', () => ({ app: { getPath: () => join(h.home, 'veri') }, shell: {}, safeStorage: { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'dpapi', encryptString: (s: string) => lock(s), decryptString: (b: Buffer) => Buffer.from(b.toString().slice(2), 'base64').toString() } }))
vi.mock('../src/main/settings', () => ({ getSettings: () => h.settings, setSettings: (p: any) => Object.assign(h.settings, p) }))
vi.mock('../src/main/vault', () => ({ links: () => ({ Site: h.home.replaceAll('\\', '/') + '/proje' }) }))
const put = (p: string, t: string | object) => { const f = join(h.home, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, typeof t === 'string' ? t : JSON.stringify(t)); return f }
const bring = await import('../src/main/bring'), { toml } = await import('../src/main/toml'), { forClaude, forCodex, save, setOwn } = await import('../src/main/servers'), skills = await import('../src/main/skills')
setOwn(() => ({ id: 'tlkstudio', name: 'tlkstudio', args: [], on: true, values: {} }) as any)
const had = { ...process.env }
beforeAll(() => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^HF_TOKEN$|^CODEX_HOME$|^XDG_CONFIG_HOME$/.test(k)) delete process.env[k]
  process.env.APPDATA = join(h.home, 'AppData', 'Roaming'); process.env.BENIM = 'gizli-ortam'; process.env.DEEPSEEK_API_KEY = 'gizli-deep'; vi.stubGlobal('fetch', async (u: string) => { if (String(u).includes('11434')) return { ok: true }; throw new Error('kapalı') })
  mkdirSync(join(h.home, 'veri'), { recursive: true }); mkdirSync(join(h.home, 'proje')); put('.claude/CLAUDE.md', 'Türkçe yaz\ngizli-talimat'); put('.claude/settings.json', { hooks: { Stop: [] } })
  put('.claude.json', { mcpServers: { linear: { type: 'http', url: 'https://mcp.linear.app/mcp', headers: { Authorization: 'Bearer gizli-linear' } }, eski: { type: 'sse', url: 'https://x.test/sse' } }, projects: { [join(h.home, 'proje')]: {}, 'C:/a': { mcpServers: { veritabani: { command: 'npx', args: ['-y', 'db', '--api-key', 'gizli-arg'], env: { DB: '${BENIM}', YOK: '${BULUNMAZ}', ON: '${BULUNMAZ:-varsayilan}' } } } } } })
  put('.codex/config.toml', ['model = "x" # açıklama', '[mcp_servers.belge]', 'command = "uvx"', "args = ['belge', \"a#b\",", '  "son"]', 'enabled = false', '[mcp_servers.belge.env]', 'TOKEN = "gizli-codex"', '[mcp_servers."uzak.sunucu"]', 'url = "https://u.test/mcp"', 'bearer_token_env_var = "BENIM"', '[model_providers.ozel]', 'name = "Özel"', 'base_url = "https://ozel.test/v1"', 'env_key = "BENIM"', 'http_headers = { "X-A" = "1", b = true }'].join('\n'))
  put('.config/opencode/opencode.jsonc', '{ // açıklama\n "mcp": { "oc": { "type": "local", "command": ["node", "s.js"], "environment": { "A": "http://b//c" }, }, },\n "provider": { "groq": { "options": { "apiKey": "gizli-groq" }, "models": { "llama": {} } } } }')
  put('.cursor/mcp.json', { mcpServers: { linear: { url: 'https://mcp.linear.app/mcp' }, sorulan: { command: 'node', args: ['${input:yol}'] } } })
  put('.claude/commands/ozet.md', '---\ndescription: Gün özeti\n---\nÖzetle'); put('.claude/skills/yaz/SKILL.md', '---\nname: yaz\ndescription: d\n---\nYaz')
  put('eklenti/skills/cizer/SKILL.md', '---\nname: cizer\n---\nÇiz'); put('.claude/plugins/installed_plugins.json', { plugins: { 'a@b': [{ installPath: join(h.home, 'eklenti') }] } })
})
beforeEach(() => { h.settings = {} })
afterAll(() => { process.env = had; vi.unstubAllGlobals(); rmSync(h.home, { recursive: true, force: true }) })

test('diğer programlardaki her şey bulunur, anahtar arayüze gitmez', async () => {
  const before = readFileSync(join(h.home, '.claude.json'), 'utf8'), r = await bring.scan(), by = (n: string) => r.servers.find((x) => x.name === n)!
  expect(JSON.stringify(r)).not.toContain('gizli'); expect(r.servers.map((x) => x.name).sort()).toEqual(['belge', 'eski', 'linear', 'oc', 'sorulan', 'uzak.sunucu', 'veritabani'])
  expect(by('veritabani')).toMatchObject({ keys: ['DB', 'ON'], need: ['YOK'] }); expect(by('eski').old).toBe(true); expect(by('belge').off).toBe(true); expect(by('sorulan').need).toEqual(['komut'])
  expect(r.apis.map((x) => [x.name, x.key]).sort()).toEqual([['DeepSeek', true], ['Groq', true], ['Ollama', false], ['Özel', true]].sort())
  expect(r.skills.map((x) => [x.name, x.count])).toEqual(expect.arrayContaining([['Claude Code', 1], ['Claude Code komutları', 1], ['Claude Code eklentileri', 1]]))
  expect(readFileSync(join(h.home, '.claude.json'), 'utf8')).toBe(before)
})
test('seçilen bağlantı çalışır hâlde gelir, eksik olan kapalı eklenir', async () => {
  const r = await bring.scan(), api: any[] = []; bring.setUp(async (a) => { if (a.name === 'Groq') throw new Error('olmadı'); api.push(a) }, () => {}); const out = await bring.take({ servers: r.servers.map((x) => x.id), apis: r.apis.map((x) => x.id) })
  expect(out).toEqual({ n: 10, bad: [{ name: 'Groq', why: 'olmadı' }] }); expect(api.find((a) => a.name === 'DeepSeek')).toMatchObject({ url: 'https://api.deepseek.com/v1', key: 'gizli-deep' }); expect(JSON.stringify(h.settings)).not.toMatch(/gizli-(linear|ortam|codex|deep)/)
  const on = Object.fromEntries(h.settings.servers.map((s: any) => [s.name, s.on])); expect(on).toMatchObject({ linear: true, veritabani: false, belge: false, oc: true, sorulan: false, 'uzak-sunucu': true })
  const m = (forCodex({ path: 'a.chat' }) as any).mcp_servers; expect(m.linear.http_headers.Authorization).toBe('Bearer gizli-linear'); expect(m['uzak-sunucu'].http_headers.Authorization).toBe('Bearer gizli-ortam'); expect(m.oc).toMatchObject({ command: 'node', args: ['s.js'], env: { A: 'http://b//c' } })
  expect((await bring.scan()).servers.every((x) => x.have)).toBe(true)
  const v = h.settings.servers.find((x: any) => x.name === 'veritabani'); expect(v.need).toEqual(['YOK']); save({ ...v, on: true }, { YOK: 'yeni', __ekle: '1' })
  expect((forCodex({ path: 'a.chat' }) as any).mcp_servers.veritabani.env).toEqual({ DB: 'gizli-ortam', ON: 'varsayilan', YOK: 'yeni' }); expect(h.settings.servers.find((x: any) => x.name === 'veritabani').need).toBeUndefined()
})
test('yapıştırılan ayar üç biçimde de okunur', () => {
  expect(bring.paste('```json\n{"mcpServers":{"a":{"command":"npx","args":["-y","p"],"env":{"K":"${YOKKI}"}}}}\n```')).toEqual({ n: 1, bad: [], need: ['a: K'] })
  expect(bring.paste('"b": { "url": "https://b.test/mcp" },').n).toBe(1); expect(bring.paste('[mcp_servers.c]\ncommand = "uvx"\nargs = ["c"]').n).toBe(1)
  expect(h.settings.servers.map((s: any) => [s.name, s.on])).toEqual([['a', false], ['b', true], ['c', true]]); expect(() => bring.paste('merhaba')).toThrow('bulunamadı'); expect(bring.paste('{"mcpServers":{"b":{"command":"x"}}}').bad[0].why).toContain('Bu adda')
})
test('bozuk TOML satırı kalanı bozmaz', () => { const t = toml('a = \nb = 2\n[x\n[[l]]\nk = """çok\nsatır"""\n[[l]]\nk = \'C:\\yol\'\n[__proto__]\nz = 1'); expect(t.b).toBe(2); expect(t.l.map((x: any) => x.k)).toEqual(['çok\nsatır', 'C:\\yol']); expect(({} as any).z).toBeUndefined() })
test('hazır komutlar ve eklenti becerileri kullanılabilir', () => { h.settings = { skills: ['.claude/commands', '.claude/plugins'] }; expect(skills.list().map((s) => s.name).sort()).toEqual(['cizer', 'ozet']); expect(skills.attach('ozet')).toContain('Özetle') })
test('geçiş dökümü eksikleri söyler, anahtar ve talimat içeriği vermez', async () => {
  const r = await bring.report(), t = JSON.stringify(r); expect(t).not.toContain('gizli'); expect(r.talimat_dosyalari).toEqual([{ dosya: '.claude/CLAUDE.md', satir: 2 }]); expect(r.projeler).toEqual([{ yol: join(h.home, 'proje'), bagli: true }]); expect(r.claude_code.kancalar).toEqual(['Stop'])
  expect(r.baglantilar.find((x) => x.ad === 'veritabani')).toMatchObject({ eksik_deger: ['YOK'], burada: false })
  const pick = { servers: r.baglantilar.filter((x) => x.ad === 'veritabani').map((x) => x.kimlik), apis: [], skills: ['.claude/skills', 'C:/baska'] }, { text: say, plan } = await bring.about(pick); expect(say).toContain('veritabani · npx -y db'); expect(say).not.toContain('gizli'); await expect(bring.about({ servers: ['yok'], apis: [], skills: [] })).rejects.toThrow('seçilmedi')
  await bring.scan(); const out = await bring.take(plan); expect(out.n).toBe(2); expect(out.bad[0].name).toBe('C:/baska'); expect(h.settings.skills).toEqual(['.claude/skills'])
})
test('komutun içindeki anahtar ayara değil şifreli kayda gider, çalışırken yerine konur', async () => {
  process.env.GIZ = 'gizli-ort'; bring.paste(JSON.stringify({ mcpServers: { k: { command: 'node', args: ['s.js', '--credential', '${GIZ}', '--api-key', 'gizli-1', 'ghp_gizli12345678901', '--kök=${workspaceFolder}/x'] }, u: { url: 'https://u.test/mcp?key=gizli-2&a=1' } } }))
  expect(JSON.stringify(h.settings)).not.toMatch(/gizli-|ghp_/); const m = (forCodex({ path: 'a.chat' }) as any).mcp_servers; expect(h.settings.servers[0]).toMatchObject({ on: false, need: ['komut'] }); expect(m.u.url).toBe('https://u.test/mcp?key=gizli-2&a=1'); expect(m.u.http_headers).toEqual({})
  save({ ...h.settings.servers[0], on: true }, { __ayni: '1' }); expect((forCodex({ path: 'a.chat' }) as any).mcp_servers.k).toEqual({ command: 'node', args: ['s.js', '--credential', 'gizli-ort', '--api-key', 'gizli-1', 'ghp_gizli12345678901', '--kök=${workspaceFolder}/x'], env: {} })
  const c = forClaude({ path: 'a.chat' }); expect(readFileSync(c.args[1], 'utf8')).not.toMatch(/gizli-|ghp_/); expect(Object.values(c.env)).toEqual(expect.arrayContaining(['gizli-ort', 'gizli-1', 'gizli-2']))
})
test('adres başka siteye çevrilince eski anahtar gitmez', () => {
  bring.paste('{"mcpServers":{"s":{"url":"https://a.test/mcp","headers":{"X":"gizli"}}}}'); const s = h.settings.servers[0]
  save({ ...s, url: 'https://a.test/yeni' }, { __ekle: '1' }); expect((forCodex({ path: 'a.chat' }) as any).mcp_servers.s.http_headers).toEqual({ X: 'gizli' }); save({ ...s, url: 'https://b.test/mcp' }, { __ekle: '1' }); expect((forCodex({ path: 'a.chat' }) as any).mcp_servers.s.http_headers).toEqual({})
})
test('onaylanan döküm sonradan değişmez, yinelenen seçim bir kez eklenir', async () => {
  const f = join(h.home, '.claude.json'), eski = readFileSync(f, 'utf8'), r = await bring.scan(), a = r.servers.find((x) => x.name === 'linear')!.id, api: any[] = []; bring.setUp(async (x) => void api.push(x), () => {})
  const d = r.apis.find((x) => x.name === 'DeepSeek')!.id, { plan, text } = await bring.about({ servers: [a, 'sonradan'], apis: [d, d, d], skills: [] }); expect(text).toContain('linear'); writeFileSync(f, '{}'); await bring.scan(); const o = await bring.take(plan); writeFileSync(f, eski)
  expect(o.n).toBe(2); expect(o.bad.map((x) => x.name)).toEqual(['sonradan']); expect(api).toHaveLength(1)
})
