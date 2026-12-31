// Denemeler için sahte Claude: gerçek hesap ve hak kullanmaz. Son satır "DOSYA ad" ise izin isteyip dosya yazar, "NOT ad" ise programın aracını çağırır, "UZUN" ise durdurulana kadar bekler.
import { existsSync, readFileSync, writeFileSync } from 'fs'
const A = process.argv.slice(2), arg = (n) => (A.includes(n) ? A[A.indexOf(n) + 1] : undefined), out = (o) => process.stdout.write(JSON.stringify(o) + '\n'), wait = (ms) => new Promise((r) => setTimeout(r, ms))
if (A[0] === 'auth') { console.log(JSON.stringify({ loggedIn: true, subscriptionType: 'max' })); process.exit(0) }
if (A[0] === '--version') { console.log('0.0.0 (deneme)'); process.exit(0) }
const sid = arg('--resume') ?? 'deneme-' + Date.now(), asks = new Map(); let first = true, halt = null, n = 0
const say = (t) => out({ type: 'stream_event', event: { delta: { type: 'text_delta', text: t } } })
const end = (o = {}) => { out({ type: 'assistant', message: { content: [], usage: { input_tokens: 10, output_tokens: 5 } } }); out({ type: 'result', subtype: 'success', is_error: false, result: 'ok', usage: { output_tokens: 5 }, ...o }) }
const allowed = (tool_name, input) => new Promise((ok) => { const id = 'izin' + ++n; asks.set(id, ok); out({ type: 'control_request', request_id: id, request: { subtype: 'can_use_tool', tool_name, input } }) })
const tool = async (name, args) => {
  // Git Bash sunucusunda yol /c/... biçimindedir.
  let f = arg('--mcp-config'); if (!f) return 'araç ayarı yok'; if (process.platform === 'win32') f = f.replace(/^\/([a-z])\//, '$1:/')
  const s = JSON.parse(readFileSync(f, 'utf8')).mcpServers.tlkstudio, fill = (v) => v.replace(/\$\{(\w+)\}/g, (_, k) => process.env[k] ?? '')
  const r = await fetch(fill(s.url), { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...Object.fromEntries(Object.entries(s.headers).map(([k, v]) => [k, fill(v)])) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })
  const t = await r.text(), m = JSON.parse(t.split('\n').filter((x) => x.startsWith('data:')).at(-1)?.slice(5) ?? t); return m.result?.content?.[0]?.text ?? JSON.stringify(m.error ?? m)
}
const turn = async (text) => {
  if (first) { first = false; out({ type: 'system', subtype: 'init', session_id: sid }) }
  const last = text.trim().split('\n').at(-1).trim(), [what, ...rest] = last.split(' '), name = rest.join(' '); await wait(150)
  if (what === 'DOSYA') {
    const input = { file_path: name, content: 'sahte yapay zekâ yazdı\n' }
    if (!(await allowed('Write', input))) { say('İzin verilmedi.'); return end() }
    const id = 'adim' + ++n; out({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'Write', input }] } }); writeFileSync(name, input.content)
    out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'yazıldı' }] } }); say(`Yazdım: ${name} ${existsSync(name)}`); return end()
  }
  if (what === 'NOT') { say('Araç: ' + (await tool('not_yaz', { yol: name, metin: '# Araçtan geldi' }).catch((e) => 'HATA ' + e.message + ' ' + (e.cause?.message ?? '')))); return end() }
  if (what === 'UZUN') { say('Uzun iş başladı.'); await new Promise((r) => (halt = r)); return end({ subtype: 'error_during_execution' }) }
  say('Tamam. '); await wait(100); say(`${process.env.SSH_CONNECTION ? 'uzakta' : 'burada'} | ${last.slice(0, 200)}`); end()
}
let b = '', busy = Promise.resolve(); process.stdin.setEncoding('utf8')
process.stdin.on('data', (d) => { b += d; for (let i; (i = b.indexOf('\n')) >= 0; ) { const l = b.slice(0, i); b = b.slice(i + 1); if (!l.trim()) continue; const m = JSON.parse(l)
  if (m.type === 'control_request') { out({ type: 'control_response', response: { subtype: 'success', request_id: m.request_id, response: { models: [{ value: 'opus', displayName: 'Opus' }] } } }); if (m.request.subtype === 'interrupt') halt?.() }
  else if (m.type === 'control_response') { asks.get(m.response.request_id)?.(m.response.response?.behavior === 'allow'); asks.delete(m.response.request_id) }
  else if (m.type === 'user') { const c = m.message.content; busy = busy.then(() => turn(typeof c === 'string' ? c : c.map((x) => x.text ?? '').join('\n'))).catch((e) => end({ is_error: true, result: e.message })) } } })
process.stdin.on('end', () => process.exit(0))
