/** Kendini yenileyen kart: kartın içindeki betik, kullanıcı kodu görüp onayladıysa çalışır ve kartın verisini tazeler. */
import { app } from 'electron'
import { spawn } from 'child_process'
import { createHash } from 'crypto'
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import type { FreshInfo } from '@shared/types'
import { emit } from './bus'
import * as vault from './vault'

interface Entry { hash: string; every: number; last?: number; err?: string }
const file = () => join(app.getPath('userData'), 'izinli-yenileme.json')
const all = (): Record<string, Entry> => { try { return JSON.parse(readFileSync(file(), 'utf8')) } catch { return {} } }
const put = (p: string, e?: Entry) => { const a = all(); if (e) a[p] = e; else delete a[p]; writeFileSync(file() + '.yeni', JSON.stringify(a, null, 1)); renameSync(file() + '.yeni', file()) }
/** Karttaki `<script type="text/yenile" data-dk="30">` bloğu. */
export const scriptOf = (html: string) => { const m = /<script\b([^>]*\btype=["']text\/yenile["'][^>]*)>([\s\S]*?)<\/script>/i.exec(html); if (!m?.[2].trim()) return null; const dk = +(/data-dk=["']?(\d+)/i.exec(m[1])?.[1] ?? 0); return { code: m[2].trim(), every: dk ? Math.max(5, Math.min(10080, dk)) : 0 } }
export const hashOf = (code: string) => createHash('sha256').update(code).digest('hex')
const read = (p: string) => { if (!p.endsWith('.html')) return null; const f = vault.abs(p); return existsSync(f) && statSync(f).size < 4e6 ? scriptOf(readFileSync(f, 'utf8')) : null }
export const info = (p: string): FreshInfo | null => { const s = read(p); if (!s) return null; const e = all()[p], hash = hashOf(s.code), ok = e?.hash === hash; return { code: s.code, hash, ok, every: ok ? e.every : s.every, last: e?.last, err: ok ? e.err : undefined, busy: busy.has(p) } }
/** Onay, kullanıcının gördüğü metne verilir; metin bu arada değiştiyse geçmez. */
export const allow = (p: string, hash: string, every: number) => { const s = read(p); if (!s || hashOf(s.code) !== hash) throw new Error('Kartın betiği bu arada değişti, yeniden bak'); if (![0, 5, 15, 30, 60, 360, 1440].includes(every) && every !== s.every) throw new Error('Geçersiz aralık'); put(p, { ...all()[p], hash, every, err: undefined }) }
export const forbid = (p: string) => put(p)
const busy = new Set<string>()
/** Metni ayrı süreçte çalıştırır; girdi eski veri, çıktı yeni veri (JSON). */
export const runScript = (code: string, cwd: string, old: unknown, bin = process.execPath, limit = 12e4) => new Promise<unknown>((ok, no) => {
  const c = spawn(bin, ['--input-type=module', '-e', code], { cwd, windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }), out: Buffer[] = []; let n = 0, err = '', why = ''
  const stop = (m: string) => { why ||= m; c.kill() }, t = setTimeout(() => stop('Betik 2 dakikada bitmedi'), limit)
  c.stdout.on('data', (d: Buffer) => { n += d.length; if (n > 4e6) stop('Betiğin çıktısı çok büyük'); else out.push(d) }); c.stderr.on('data', (d) => (err = (err + d).slice(-600)))
  c.on('error', (e) => { clearTimeout(t); no(e) }); c.on('close', (k) => { clearTimeout(t); if (why) return no(new Error(why)); if (k) return no(new Error(err.trim().split('\n').filter((l) => /Error/.test(l)).pop() ?? `Betik ${k} koduyla kapandı`)); try { ok(JSON.parse(Buffer.concat(out).toString('utf8'))) } catch { no(new Error('Betik geçerli JSON yazmadı')) } })
  c.stdin.on('error', () => {}); c.stdin.end(JSON.stringify(old ?? null))
})
export const refresh = async (p: string) => {
  const s = read(p), e = all()[p]; if (!s) throw new Error('Kartta yenileme betiği yok'); if (e?.hash !== hashOf(s.code)) throw new Error('Bu betiğe henüz izin verilmedi'); if (busy.has(p)) return
  busy.add(p); let err: string | undefined
  try { const v = await runScript(s.code, dirname(vault.abs(p)), vault.cardGet(p)); if (existsSync(vault.abs(p))) vault.cardSet(p, v) } catch (x) { err = (x as Error).message } finally { busy.delete(p) }
  const now = all()[p]; if (now?.hash === e.hash) put(p, { ...now, last: Date.now(), err }); emit({ type: 'file', path: p }); if (err) throw new Error(err)
}
/** Kartın yeri ya da adı değişince yenileme izni onunla gider. */
export const moved = (from: string, to: string) => { const a = all(); for (const [p, e] of Object.entries(a)) if (p === from || p.startsWith(from + '/')) { put(p); put(to + p.slice(from.length), e) } }
export const due = (a: Record<string, Entry>, now = Date.now()) => Object.entries(a).filter(([, e]) => e.every > 0 && now - (e.last ?? 0) >= e.every * 6e4).map(([p]) => p)
export const watch = () => { const go = async () => { for (const p of due(all())) try { if (read(p)) await refresh(p); else put(p) } catch { /* hata kartta görünür */ } }; let on = false; setInterval(() => { if (!on) { on = true; void go().finally(() => { on = false }) } }, 6e4).unref() }
