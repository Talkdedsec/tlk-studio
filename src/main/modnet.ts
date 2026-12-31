import { lookup } from 'dns'
import { request } from 'https'
import { BlockList, isIP, type LookupFunction } from 'net'
import { brotliDecompress, gunzip, inflate } from 'zlib'
import { promisify } from 'util'
/** Modların internet isteği: yalnız bildirilen siteler, yalnız HTTPS, yalnız açık internet. Çerez ve oturum taşımaz. */
const HOST = /^(\*\.)?([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*$/
export const siteOk = (s: unknown): s is string => typeof s === 'string' && s.length < 254 && HOST.test(s) && !/\.(local|localhost|internal|lan|home|arpa|test|onion)$/.test(s)
/** *.ornek.com alt adresleri de kapsar, ornek.com yalnız kendisini. */
export const within = (host: string, sites: string[]) => sites.some((s) => (s.startsWith('*.') ? host.endsWith(s.slice(1)) || host === s.slice(2) : host === s))
const shut = new BlockList()
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]] as [string, number][]) shut.addSubnet(a, n, 'ipv4')
const open6 = new BlockList(); open6.addSubnet('2000::', 3, 'ipv6')
for (const [a, n] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as [string, number][]) shut.addSubnet(a, n, 'ipv6')
/** Yerel ağ, bu bilgisayar ve ayrılmış adresler kapalıdır. */
export const openIp = (ip: string) => { const v = isIP(ip); return v === 4 ? !shut.check(ip, 'ipv4') : v === 6 ? open6.check(ip, 'ipv6') && !shut.check(ip, 'ipv6') : false }
/** Bağlanılacak adres çözüldükten sonra denetlenir; denetlenen adresle bağlanılan adres aynıdır. */
export const guarded: LookupFunction = (host, o, back) => lookup(host, { ...o, all: true }, (e, l) => {
  if (e) return back(e, '', 4); const list = l as { address: string; family: number }[]
  if (!list.length || list.some((x) => !openIp(x.address))) return back(Object.assign(new Error('Bu adres yerel ağa çıkıyor, modlara kapalı'), { code: 'EACCES' }), '', 4)
  if (o.all) (back as unknown as (e: null, l: object[]) => void)(null, list); else back(null, list[0].address, list[0].family)
})
export interface Ask { method?: string; headers?: Record<string, string>; body?: string }
const MAX = 5e6, BAN = /^(host|cookie2?|connection|content-length|transfer-encoding|upgrade|te|trailer|expect|keep-alive|accept-encoding|proxy-.*|sec-.*)$/i
export const target = (url: string, sites: string[]) => { let u: URL; try { u = new URL(url) } catch { throw new Error('Adres geçersiz') } if (u.protocol !== 'https:' || u.port || u.username || u.password) throw new Error('Yalnız https adresleri açılır'); if (!within(u.hostname, sites)) throw new Error(`Mod bu siteyi bildirmemiş: ${u.hostname}`); return u }
const open = { gzip: promisify(gunzip), br: promisify(brotliDecompress), deflate: promisify(inflate) } as Record<string, (b: Buffer, o: object) => Promise<Buffer>>
const once = (u: URL, method: string, headers: Record<string, string>, body: string | undefined, stop: AbortSignal) => new Promise<{ status: number; to?: string; raw: Buffer; zip: string }>((ok, no) => {
  const q = request(u, { method, headers: { ...headers, 'accept-encoding': 'gzip, br', ...(body === undefined ? {} : { 'content-length': String(Buffer.byteLength(body)) }) }, lookup: guarded, signal: stop, agent: false }, (r) => {
    const l: Buffer[] = []; let n = 0; r.on('data', (d: Buffer) => { if ((n += d.length) > MAX) { r.destroy(new Error('Cevap çok büyük')) } else l.push(d) }); r.on('error', no)
    r.on('end', () => ok({ status: r.statusCode ?? 0, to: r.headers.location, raw: Buffer.concat(l), zip: String(r.headers['content-encoding'] ?? '') }))
  }); q.on('error', no); q.end(body)
})
export const fetchFor = async (sites: string[], url: string, o: Ask = {}): Promise<{ status: number; text: string }> => {
  let u = target(String(url), sites), method = String(o?.method ?? 'GET').toUpperCase(), body = o?.body === undefined || o.body === null ? undefined : String(o.body)
  if (!['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) throw new Error('Bu istek türü desteklenmiyor'); if (body && body.length > 1e6) throw new Error('Gönderilen veri çok büyük')
  if (method === 'GET' || method === 'HEAD') body = undefined
  let headers = Object.fromEntries(Object.entries(o?.headers ?? {}).slice(0, 40).filter(([k, v]) => /^[\w-]{1,80}$/.test(k) && !BAN.test(k) && !/[\r\n\0]/.test(String(v))).map(([k, v]) => [k.toLowerCase(), String(v).slice(0, 8000)]))
  const stop = AbortSignal.timeout(20e3)
  try {
    for (let i = 0; i < 6; i++) {
      const r = await once(u, method, headers, body, stop)
      if (r.status >= 300 && r.status < 400 && r.to) {
        const next = target(new URL(r.to, u).toString(), sites)
        if (next.host !== u.host) { const { authorization: _a, ...rest } = headers; headers = Object.fromEntries(Object.entries(rest).filter(([k]) => !/key|token|secret|auth/.test(k))) }
        if (r.status === 303 || ((r.status === 301 || r.status === 302) && method === 'POST')) { method = 'GET'; body = undefined; delete headers['content-type'] }
        u = next; continue
      }
      const raw = r.raw.length && open[r.zip] ? await open[r.zip](r.raw, { maxOutputLength: MAX }) : r.raw
      return { status: r.status, text: raw.toString('utf8') }
    }
  } catch (e) { if (stop.aborted) throw new Error('Site 20 saniyede cevap vermedi'); throw e }
  throw new Error('Site çok fazla yönlendirdi')
}
