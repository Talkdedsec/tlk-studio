import { readable } from '@shared/tools'
import { app } from 'electron'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'http'
import { createHash, randomBytes, timingSafeEqual } from 'crypto'
import { networkInterfaces } from 'os'
import { existsSync, readFileSync } from 'fs'
import { put } from './disk'
import { join } from 'path'
import QRCode from 'qrcode'
import type { RemoteState } from '@shared/types'
import { baseOf, dirOf, id } from '@shared/canvas'
import { emit, onLocal } from './bus'
import { PHONE } from './phone'
import * as chats from './chats'
import { providers, models } from './agents'
import { limits } from './limits'
import * as usage from './usage'
import * as vault from './vault'

const PORT = 4646, MAX = 8, OLD = 30 * 864e5, PAIR = 10 * 60e3
interface Device { id: string; name: string; hash: string; since: number; seen: number }
const file = () => join(app.getPath('userData'), 'telefon.json')
let saved: { on: boolean; devices: Device[] } = { on: false, devices: [] }
const store = () => put(file(), JSON.stringify(saved, null, 1))
const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))
let server: Server | null = null, host = '', error = '', code = '', codeAt = 0, qr = '', bad = 0
const open = new Map<ServerResponse, string>()

/** İnternete çıkılan yerel ağ adresi; sanal ağlar en sona kalır. */
const address = () => {
  if (process.env.ATOLYE_REMOTE_HOST) return process.env.ATOLYE_REMOTE_HOST
  const all = Object.entries(networkInterfaces()).flatMap(([n, a]) => (a ?? []).filter((x) => x.family === 'IPv4' && !x.internal && !x.address.startsWith('169.254.')).map((x) => ({ n, ip: x.address })))
  const rank = (x: { n: string; ip: string }) => (/vethernet|wsl|docker|virtual|vmware|vpn|tailscale|zerotier|tun|tap/i.test(x.n) ? 9 : 0) + (x.ip.startsWith('192.168.') ? 0 : x.ip.startsWith('172.') ? 1 : 2)
  return all.filter((x) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.ip)).sort((a, b) => rank(a) - rank(b))[0]?.ip ?? ''
}
const fresh = async () => { code = randomBytes(18).toString('base64url'); codeAt = Date.now(); bad = 0; qr = await QRCode.toDataURL(link(), { margin: 1, width: 240 }) }
const link = () => `http://${host}:${PORT}/#${code}`
export const state = async (): Promise<RemoteState> => {
  if (server && (!code || Date.now() - codeAt > PAIR)) await fresh()
  return { on: saved.on, ...(server ? { url: `http://${host}:${PORT}`, link: link(), qr } : {}), error: error || undefined, devices: saved.devices.map(({ hash: _h, ...d }) => d) }
}
const tell = () => void state().then((s) => emit({ type: 'remote', state: s }))

const send = (r: ServerResponse, status: number, body: unknown, type = 'application/json') => { r.writeHead(status, { 'content-type': type + '; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', ...(type === 'text/html' ? { 'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; manifest-src 'self'; base-uri 'none'; form-action 'none'" } : {}) }); r.end(typeof body === 'string' ? body : JSON.stringify(body)) }
const body = (q: IncomingMessage) => new Promise<any>((ok, no) => { let s = ''; q.setEncoding('utf8'); q.on('data', (d) => { s += d; if (s.length > 2e5) { no(new Error('Çok uzun')); q.destroy() } }); q.on('end', () => { try { ok(JSON.parse(s || '{}')) } catch { no(new Error('Geçersiz istek')) } }) })
const slim = async (p: string) => { const c = await chats.open(p); return { path: c.path, name: baseOf(p), status: c.status, asks: c.asks, queue: c.queue, provider: c.doc.provider, model: c.doc.model, effort: c.doc.effort, permission: c.doc.permission, messages: c.doc.messages.slice(-40).map((m) => ({ id: m.id, role: m.role, ts: m.ts, end: m.end, error: m.error, steps: m.parts.filter((x) => x.t === 'step').length, now: m.end ? undefined : readable(m.parts.findLast((x) => x.t === 'step')?.title ?? ''), text: m.role === 'assistant' && m.end ? chats.answerOf(m) : m.parts.filter((x) => x.t === 'text').map((x) => x.text).join('\n\n') })) } }
const chatPath = (p: unknown) => { if (typeof p !== 'string' || !p.endsWith('.chat')) throw new Error('Sohbet bulunamadı'); if (!existsSync(vault.abs(p))) throw new Error('Bu sohbet bilgisayarda silinmiş ya da taşınmış'); return p }

const picture = async (q: IncomingMessage, r: ServerResponse, u: URL) => {
  const p = chatPath(u.searchParams.get('path')), name = u.searchParams.get('name') ?? '', limit = 20 * 1024 * 1024
  const large = () => { q.resume(); send(r, 413, { error: 'Dosya 20 MB sınırını aşıyor' }) }
  if (Number(q.headers['content-length']) > limit) return large()
  const ext = /^[^/\\:\x00-\x1f]+\.(png|jpe?g|webp|gif)$/i.exec(name)?.[1].toLowerCase()
  if (!name || /[/\\:\x00-\x1f]/.test(name)) return send(r, 415, { error: 'Dosyanın adı uygun değil' })
  if (/\.(exe|com|bat|cmd|ps1|psm1|vbs|vbe|js|jse|wsf|hta|scr|msi|msp|lnk|url|reg|dll|cpl|jar|pif)$/i.test(name) || vault.SECRET.test(name)) return send(r, 415, { error: 'Çalıştırılabilen ya da şifre taşıyabilecek dosyalar alınmaz' })
  const root = vault.root(), chunks: Buffer[] = []
  await chats.open(p)
  let size = 0
  for await (const chunk of q.iterator({ destroyOnReturn: false })) {
    if ((size += chunk.length) > limit) return large()
    chunks.push(chunk)
  }
  const data = Buffer.concat(chunks); if (!ext) return send(r, 200, { path: await vault.receive(name, data) })
  const head = data.toString('latin1', 0, 12)
  const valid = ext === 'png' ? head.startsWith('\x89PNG\r\n\x1a\n') : ext === 'gif' ? /^GIF8[79]a/.test(head) : ext === 'webp' ? head.startsWith('RIFF') && head.endsWith('WEBP') && size >= 12 : head.startsWith('\xff\xd8\xff')
  if (!valid) return send(r, 415, { error: 'Resim içeriği uzantıyla uyuşmuyor' })
  if (root !== vault.root()) throw new Error('Kasa değişti')
  const path = await vault.savePicture(dirOf(p.replaceAll('\\', '/')), name, Uint8Array.from(data).buffer)
  send(r, 200, { path: join(root, path) })
}

const serve = async (q: IncomingMessage, r: ServerResponse) => {
  // Yalnız kendi adresimizle gelen istek: başka sitelerin bu sunucuya uzanması engellenir.
  if (q.headers.host !== `${host}:${PORT}` || (q.headers.origin && q.headers.origin !== `http://${host}:${PORT}`)) return send(r, 403, {})
  const u = new URL(q.url ?? '/', `http://${host}`), post = q.method === 'POST'
  if (!post && u.pathname === '/') return send(r, 200, PHONE, 'text/html')
  if (!post && u.pathname === '/manifest.json') return send(r, 200, { name: 'TLK Studio', short_name: 'TLK Studio', display: 'standalone', start_url: '/', background_color: '#161616', theme_color: '#161616' })
  if (post && u.pathname === '/api/pair') {
    const b = await body(q)
    if (!code || Date.now() - codeAt > PAIR || bad >= 5 || !same(sha(String(b.code)), sha(code))) { bad++; return send(r, 403, { error: 'Kod geçersiz. Bilgisayardaki yeni karekodu okut.' }) }
    code = ''
    const token = randomBytes(32).toString('base64url'), d: Device = { id: id(), name: String(b.name ?? 'Telefon').replace(/[^\p{L}\p{N} ]/gu, '').slice(0, 30) || 'Telefon', hash: sha(token), since: Date.now(), seen: Date.now() }
    saved.devices = [...saved.devices, d].sort((a, b) => b.seen - a.seen).slice(0, MAX); store(); tell(); return send(r, 200, { token })
  }
  const h = sha(/^Bearer (.+)$/.exec(q.headers.authorization ?? '')?.[1] ?? ''), d = saved.devices.find((x) => same(x.hash, h))
  if (!d || d.seen < Date.now() - OLD) return send(r, 401, {})
  if (Date.now() - d.seen > 60e3) { d.seen = Date.now(); store() }
  if (!post) {
    if (u.pathname === '/api/chats') return send(r, 200, { today: usage.get().days.at(-1), dirs: ['', ...(await vault.tree()).filter((e) => e.dir).map((e) => e.path)], chats: (await chats.list()).map((c) => ({ ...c, name: baseOf(c.path) })) })
    if (u.pathname === '/api/search') return send(r, 200, { hits: (await vault.search(String(u.searchParams.get('q') ?? '').slice(0, 200), true)).slice(0, 40).map((h) => ({ path: h.path, name: baseOf(h.path), text: h.text })) })
    if (u.pathname === '/api/limits') return send(r, 200, { limits: await limits() })
    if (u.pathname === '/api/options') {
      const { doc } = await chats.open(chatPath(u.searchParams.get('path')))
      return send(r, 200, { providers: providers().map(({ id, name }) => ({ id, name })), ...await models(doc.provider).then((list) => ({ models: list.map(({ id, name, efforts }) => ({ id, name, efforts })) }), (e) => ({ models: [], error: String(e?.message ?? e) })) })
    }
    if (u.pathname === '/api/chat') return send(r, 200, await slim(chatPath(u.searchParams.get('path'))))
    if (u.pathname === '/api/events') { r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); r.write(':\n\n'); open.set(r, d.id); r.on('close', () => open.delete(r)); return }
    return send(r, 404, {})
  }
  if (u.pathname === '/api/file') return picture(q, r, u)
  const b = await body(q)
  if (u.pathname === '/api/new') { const dir = String(b.dir ?? ''); vault.abs(dir); const doc = chats.newDoc(); if (doc.permission === 'full' || doc.permission === 'auto') doc.permission = 'ask'; const p = vault.create(dir, 'Telefondan', '.chat', JSON.stringify(doc, null, 1)); return send(r, 200, { path: p }) }
  const p = chatPath(b.path)
  if (u.pathname === '/api/set') {
    if (b.permission === 'full') return send(r, 403, { error: 'Telefondan Sınırsız yetki verilemez' })
    const keys = Object.keys(b).filter((k) => k !== 'path')
    if (keys.length !== 1) throw new Error('Tek bir ayar seç')
    const { provider, model, effort, permission } = b
    if (keys[0] === 'provider' && providers().some((x) => x.id === provider)) await chats.set(p, { provider })
    else if (keys[0] === 'permission' && ['ask', 'read', 'edits'].includes(permission)) await chats.set(p, { permission })
    else if (keys[0] === 'effort') {
      const { doc } = await chats.open(p)
      if (!(await models(doc.provider)).find((x) => x.id === doc.model)?.efforts?.includes(effort)) throw new Error('Bu modelde o düzey yok')
      await chats.set(p, { effort })
    } else if (keys[0] === 'model') {
      const { doc } = await chats.open(p), current = doc.provider
      if (!(await models(current)).some((x) => x.id === model) || current !== doc.provider) throw new Error('Geçersiz model')
      await chats.set(p, { model })
    } else throw new Error('Geçersiz ayar')
  } else if (u.pathname === '/api/clear') await chats.clear(p)
  else if (u.pathname === '/api/send') { await chats.open(p); void chats.send(p, String(b.text ?? '').slice(0, 1e5)).catch((e) => console.error('telefon iletisi', e)) }
  else if (u.pathname === '/api/unqueue') await chats.unqueue(p, String(b.id))
  else if (u.pathname === '/api/steer') await chats.steer(p, String(b.id))
  else if (u.pathname === '/api/stop') await chats.stop(p)
  else if (u.pathname === '/api/decide') await chats.decide(p, String(b.ask), { ok: b.ok === true, answers: b.answers && typeof b.answers === 'object' ? b.answers : undefined })
  else return send(r, 404, {})
  send(r, 200, { ok: true })
}
const down = () => { for (const r of open.keys()) r.end(); open.clear(); server?.close(); server?.closeAllConnections(); server = null; code = '' }
const up = () => new Promise<void>((ok) => {
  down(); error = ''; host = address()
  if (!host) { error = 'Yerel ağ adresi bulunamadı. Bilgisayarı Wi-Fi ya da kabloyla ağa bağla.'; return ok() }
  const s = createServer((q, r) => void serve(q, r).catch((e) => { if (!r.headersSent) send(r, 400, { error: String(e?.message ?? e) }) }))
  s.on('error', (e: NodeJS.ErrnoException) => { error = e.code === 'EADDRINUSE' ? `${PORT} numaralı bağlantı noktasını başka bir program kullanıyor.` : e.message; server = null; ok() })
  s.listen(PORT, host, () => { server = s; ok() })
})
export const toggle = async (on: boolean) => { saved.on = on; store(); if (on) await up(); else { down(); error = '' } return state() }
/** Eski karekod hemen geçersiz olur. */
export const renew = async () => { if (server) await fresh(); return state() }
export const unpair = async (did: string) => { saved.devices = saved.devices.filter((x) => x.id !== did); store(); for (const [r, x] of open) if (x === did) r.end(); return state() }
export const boot = () => {
  try { saved = { ...saved, ...JSON.parse(readFileSync(file(), 'utf8')) } } catch { /* ilk açılış */ }
  if (saved.on) void up()
  // Bilgisayar ağ değiştirirse adres ve karekod onu izler.
  setInterval(() => { if (saved.on && address() !== host) void up().then(tell) }, 5000).unref()
  let t: NodeJS.Timeout | undefined; const hit = new Set<string>()
  onLocal((e) => { if (e.type === 'moved') for (const r of open.keys()) r.write(`data: ${JSON.stringify({ from: e.from, to: e.to })}\n\n`) })
  onLocal((e) => { if (e.type !== 'chat' || !open.size) return; hit.add(e.patch.path); t ??= setTimeout(() => { t = undefined; for (const r of open.keys()) for (const p of hit) r.write(`data: ${JSON.stringify(p)}\n\n`); hit.clear() }, 250) })
}
export const close = down
