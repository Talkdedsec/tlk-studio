import { createServer, type Server, type ServerResponse } from 'http'
import { randomBytes } from 'crypto'
import { getSettings } from './settings'
import { keyOf } from './servers'

/** Yalnız eski “chat/completions” biçimini konuşan adresleri Codex'in beklediği “responses” biçimine çevirir. Yalnız bu bilgisayardan ve anahtarla ulaşılır. */
const secret = randomBytes(18).toString('hex')
/** Anthropic model listesini kendi başlığıyla ister; ötekiler Bearer bekler. */
export const auth = (url: string, k?: string): Record<string, string> => (k ? { authorization: `Bearer ${k}`, ...(/^https:\/\/api\.anthropic\.com\//.test(url) ? { 'x-api-key': k, 'anthropic-version': '2023-06-01' } : {}) } : {})
let srv: Promise<string> | undefined, box: Server | undefined
const text = (c: any): any => (typeof c === 'string' ? c : (c ?? []).some((x: any) => x.type === 'input_image') ? c.map((x: any) => (x.type === 'input_image' ? { type: 'image_url', image_url: { url: x.image_url } } : { type: 'text', text: x.text ?? '' })) : (c ?? []).map((x: any) => x.text ?? '').join(''))
export const toChat = (b: any) => {
  const messages: any[] = b.instructions ? [{ role: 'system', content: b.instructions }] : []
  for (const i of Array.isArray(b.input) ? b.input : [{ type: 'message', role: 'user', content: String(b.input ?? '') }]) {
    if (i.type === 'message' || (!i.type && i.role)) messages.push({ role: i.role === 'developer' ? 'system' : i.role, content: text(i.content) })
    else if (i.type === 'function_call' || i.type === 'custom_tool_call') {
      const call = { id: i.call_id, type: 'function', function: { name: i.name, arguments: i.type === 'custom_tool_call' ? JSON.stringify({ input: i.input }) : i.arguments || '{}' } }, last = messages.at(-1)
      if (last?.role === 'assistant' && last !== undefined) (last.tool_calls ??= []).push(call); else messages.push({ role: 'assistant', content: null, tool_calls: [call] })
    } else if (i.type === 'function_call_output' || i.type === 'custom_tool_call_output') messages.push({ role: 'tool', tool_call_id: i.call_id, content: typeof i.output === 'string' ? i.output : text(i.output) || JSON.stringify(i.output) })
  }
  const custom = new Set<string>(), tools = (b.tools ?? []).flatMap((t: any) => (t.type === 'function' ? [{ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }] : t.type === 'custom' ? (custom.add(t.name), [{ type: 'function', function: { name: t.name, description: t.description, parameters: { type: 'object', properties: { input: { type: 'string' } }, required: ['input'] } } }]) : []))
  return { custom, body: { model: b.model, messages, stream: true, stream_options: { include_usage: true }, ...(tools.length ? { tools } : {}) } }
}
const answer = async (r: Response, res: ServerResponse, custom: Set<string>) => {
  res.writeHead(200, { 'content-type': 'text/event-stream' })
  let n = 0; const put = (type: string, o: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, sequence_number: n++, ...o })}\n\n`)
  const rid = 'resp_' + randomBytes(8).toString('hex'), mid = 'msg_' + randomBytes(8).toString('hex'), out: any[] = [], calls: { id: string; name: string; args: string }[] = []
  let said = '', usage: any, at = -1, cut = ''
  put('response.created', { response: { id: rid, status: 'in_progress', output: [] } })
  const take = (d: any) => {
    if (d.error) throw new Error(d.error.message ?? 'Adres hata verdi'); if (d.usage) usage = d.usage
    const why = d.choices?.[0]?.finish_reason; if (why === 'length' || why === 'content_filter') cut = why === 'length' ? 'max_output_tokens' : 'content_filter'; const x = d.choices?.[0]?.delta; if (!x) return
    if (x.content) { if (at < 0) { at = out.length; out.push(null); put('response.output_item.added', { output_index: at, item: { id: mid, type: 'message', role: 'assistant', status: 'in_progress', content: [] } }); put('response.content_part.added', { item_id: mid, output_index: at, content_index: 0, part: { type: 'output_text', text: '', annotations: [] } }) } said += x.content; put('response.output_text.delta', { item_id: mid, output_index: at, content_index: 0, delta: x.content }) }
    for (const t of x.tool_calls ?? []) { const c = (calls[t.index ?? 0] ??= { id: '', name: '', args: '' }); if (t.id) c.id = t.id; if (t.function?.name) c.name += t.function.name; if (t.function?.arguments) c.args += t.function.arguments }
  }
  try {
    let b = ''; const dec = new TextDecoder()
    for await (const chunk of r.body as any) { b += dec.decode(chunk, { stream: true }); for (let i; (i = b.indexOf('\n')) >= 0; ) { const l = b.slice(0, i).trim(); b = b.slice(i + 1); if (l.startsWith('data:') && !l.includes('[DONE]')) take(JSON.parse(l.slice(5))) } }
    if (at >= 0) { const item = { id: mid, type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: said, annotations: [] }] }; out[at] = item; put('response.output_text.done', { item_id: mid, output_index: at, content_index: 0, text: said }); put('response.output_item.done', { output_index: at, item }) }
    for (const c of calls.filter(Boolean)) {
      const id = 'fc_' + randomBytes(8).toString('hex'), call_id = c.id || id; let input = c.args; if (custom.has(c.name)) try { input = JSON.parse(c.args).input } catch { /* düz metin geldiyse olduğu gibi */ }
      const item = custom.has(c.name) ? { id, type: 'custom_tool_call', call_id, name: c.name, input, status: 'completed' } : { id, type: 'function_call', call_id, name: c.name, arguments: c.args || '{}', status: 'completed' }
      put('response.output_item.added', { output_index: out.length, item }); put('response.output_item.done', { output_index: out.length, item }); out.push(item)
    }
    put(cut ? 'response.incomplete' : 'response.completed', { response: { id: rid, status: cut ? 'incomplete' : 'completed', ...(cut ? { incomplete_details: { reason: cut } } : {}), output: out, usage: { input_tokens: usage?.prompt_tokens ?? 0, input_tokens_details: { cached_tokens: usage?.prompt_tokens_details?.cached_tokens ?? 0 }, output_tokens: usage?.completion_tokens ?? 0, output_tokens_details: { reasoning_tokens: 0 }, total_tokens: usage?.total_tokens ?? 0 } } })
  } catch (e) { put('response.failed', { response: { id: rid, status: 'failed', error: { code: 'server_error', message: (e as Error).message } } }) }
  res.end()
}
/** Bu yapay zekâ için çeviricinin adresi. */
export const bridge = (id: string) => (srv ??= new Promise<string>((ok, no) => {
  const s = (box = createServer((q, res) => {
    const fail = (c: number, m: string) => { res.writeHead(c, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { message: m } })) }
    const [, key, cid, ...rest] = (q.url ?? '').split('?')[0].split('/'), c = key === secret && getSettings().customs?.find((x) => x.id === cid && x.kind === 'api')
    if (!c || q.headers.origin) return fail(403, 'İzin yok'); if (q.method !== 'POST' || rest.join('/') !== 'responses') return fail(404, 'Yok')
    const parts: Buffer[] = []; let size = 0; q.on('data', (d: Buffer) => { size += d.length; if (size > 6e7) q.destroy(); else parts.push(d) })
    q.on('end', () => void (async () => {
      const gone = new AbortController(); res.on('close', () => gone.abort())
      try {
        const { body, custom } = toChat(JSON.parse(Buffer.concat(parts).toString('utf8'))), k = keyOf(c.id)
        const go = (b: object) => fetch(c.url!.replace(/\/$/, '') + '/chat/completions', { method: 'POST', signal: gone.signal, headers: { 'content-type': 'application/json', ...auth(c.url!, k) }, body: JSON.stringify(b) })
        let r = await go(body), why = r.ok ? '' : await r.text()
        // Bazı adresler sayaç isteğini tanımaz; onsuz yeniden denenir.
        if ([400, 422].includes(r.status) && why.includes('stream_options')) { const { stream_options: _, ...rest } = body; r = await go(rest); why = r.ok ? '' : await r.text() }
        if (!r.ok) return fail(r.status, why.slice(0, 600)); await answer(r, res, custom)
      } catch (e) { if (!res.headersSent) fail(502, `Adrese ulaşılamadı: ${(e as Error).message}`); else res.end() }
    })())
  }))
  s.on('error', no); s.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${(s.address() as any).port}/${secret}`))
})).then((u) => `${u}/${id}`)
export const closeBridge = () => { box?.close(); box?.closeAllConnections?.(); srv = undefined }
/** Adresi dener: hangi biçimi konuşuyor, anahtar geçiyor mu? İçi boş istek gönderilir, model çalışmaz. */
export const probe = async (url: string, key?: string): Promise<{ ok: boolean; chat: boolean; models: number; names?: string[]; why?: string }> => {
  const u = url.replace(/\/$/, ''), headers = { 'content-type': 'application/json', ...auth(u + '/', key) }, hit = (p: string, o: RequestInit = {}) => fetch(u + p, { headers, signal: AbortSignal.timeout(9000), ...o })
  try {
    const m = await hit('/models').catch((e) => e as Error); if (m instanceof Error) return { ok: false, chat: false, models: 0, why: 'Adrese ulaşılamadı. Program açık mı, adres doğru mu?' }
    if (m.status === 401 || m.status === 403) return { ok: false, chat: false, models: 0, why: 'Anahtar kabul edilmedi' }
    const data = m.ok ? (await m.json().catch(() => ({}))).data : 0, names: string[] = Array.isArray(data) ? data.map((x: any) => String(x?.id ?? '')).filter(Boolean).slice(0, 600) : [], models = names.length, there = (s: number) => s !== 404 && s !== 405 && s !== 501
    const [r, c] = (await Promise.all(['/responses', '/chat/completions'].map((p) => hit(p, { method: 'POST', body: '{}' }).then((x) => { void x.body?.cancel(); return x.status }, () => 404)))) as number[]
    if ([r, c].includes(401)) return { ok: false, chat: false, models, why: 'Anahtar kabul edilmedi' }
    if (!there(r) && !there(c)) return { ok: false, chat: false, models, why: 'Bu adres sohbet isteği kabul etmiyor. Sonu genelde /v1 olur.' }
    return { ok: true, chat: !there(r), models, names }
  } catch (e) { return { ok: false, chat: false, models: 0, why: (e as Error).message } }
}
