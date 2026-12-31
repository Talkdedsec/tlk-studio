import { afterAll, expect, test, vi } from 'vitest'
import { createServer } from 'http'
const seen: any[] = []
const mock = createServer((q, r) => {
  let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => {
    if (q.headers.authorization !== 'Bearer anahtar') { r.writeHead(401); return r.end('{}') }
    if (q.url === '/v1/models') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end('{"data":[{"id":"m1"},{"id":"m2"}]}') }
    if (q.url !== '/v1/chat/completions') { r.writeHead(404); return r.end() }
    const j = JSON.parse(b); if (!j.model) { r.writeHead(400); return r.end('{}') }
    seen.push(j); r.writeHead(200, { 'content-type': 'text/event-stream' }); const d = (o: any) => r.write(`data: ${JSON.stringify(o)}\n\n`)
    if (j.messages.at(-1).role === 'tool') { d({ choices: [{ delta: { content: 'Bit' } }] }); d({ choices: [{ delta: { content: 'ti' } }] }) }
    else { d({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'oku', arguments: '{"a"' } }] } }] }); d({ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: ':1}' } }] } }] }) }
    d({ choices: [], usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 } }); r.end('data: [DONE]\n\n')
  })
})
await new Promise<void>((ok) => mock.listen(0, '127.0.0.1', () => ok()))
const url = `http://127.0.0.1:${(mock.address() as any).port}/v1`
vi.mock('../src/main/settings', () => ({ getSettings: () => ({ customs: [{ id: 'ozel-a', kind: 'api', url }] }) }))
vi.mock('../src/main/servers', () => ({ keyOf: () => 'anahtar' }))
const { bridge, closeBridge, probe, toChat } = await import('../src/main/bridge')
afterAll(() => { closeBridge(); mock.close() })
const ask = async (body: object, u?: string) => { const r = await fetch((u ?? (await bridge('ozel-a'))) + '/responses', { method: 'POST', body: JSON.stringify(body) }), t = await r.text(); return { status: r.status, ev: t.split('\n').filter((l) => l.startsWith('data: ')).map((l) => JSON.parse(l.slice(6))) } }
test('eski biçimli adres iki yönde çevrilir', async () => {
  const tools = [{ type: 'function', name: 'oku', description: 'd', parameters: {} }], a = await ask({ model: 'm1', instructions: 'kural', input: [{ type: 'message', role: 'user', content: [{ type: 'input_text', text: 'selam' }] }], tools })
  expect(seen[0].messages).toEqual([{ role: 'system', content: 'kural' }, { role: 'user', content: 'selam' }]); expect(seen[0].tools[0].function.name).toBe('oku')
  const call = a.ev.at(-1).response.output[0]; expect(call).toMatchObject({ type: 'function_call', call_id: 'c1', name: 'oku', arguments: '{"a":1}' })
  const b = await ask({ model: 'm1', input: [{ type: 'message', role: 'user', content: 'x' }, call, { type: 'function_call_output', call_id: 'c1', output: 'sonuç' }] })
  expect(seen[1].messages[1].tool_calls[0].id).toBe('c1'); expect(seen[1].messages[2]).toEqual({ role: 'tool', tool_call_id: 'c1', content: 'sonuç' }); expect(b.ev.filter((e) => e.type === 'response.output_text.delta').map((e) => e.delta).join('')).toBe('Bitti'); expect(b.ev.at(-1)).toMatchObject({ type: 'response.completed', response: { usage: { total_tokens: 7 } } })
})
test('anahtarsız ve bilinmeyen adla çeviriciye girilemez', async () => { const u = await bridge('ozel-a'); expect((await ask({}, u.replace(/\/[0-9a-f]{36}\//, '/yanlis/'))).status).toBe(403); expect((await ask({}, u.replace('ozel-a', 'ozel-b'))).status).toBe(403) })
test('adres denemesi biçimi ve anahtarı anlar', async () => {
  expect(await probe(url, 'anahtar')).toEqual({ ok: true, chat: true, models: 2, names: ['m1', 'm2'] }); expect((await probe(url, 'kotu')).why).toContain('Anahtar'); expect((await probe('http://127.0.0.1:9/v1')).ok).toBe(false)
  expect(toChat({ model: 'm', input: [{ type: 'custom_tool_call', call_id: 'k', name: 'yama', input: 'metin' }], tools: [{ type: 'custom', name: 'yama' }] }).body.messages[0].tool_calls[0].function.arguments).toBe('{"input":"metin"}')
})
