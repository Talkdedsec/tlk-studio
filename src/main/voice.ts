import { app, net } from 'electron'
import { spawn, execFile, type ChildProcess } from 'child_process'
import { once } from 'events'
import { createHash, randomBytes } from 'crypto'
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'fs'
import { createServer } from 'net'
import { join } from 'path'
import { finished } from 'stream/promises'
import type { VoiceState } from '@shared/types'
import { EN } from '@shared/lang'
import { emit } from './bus'
import { freshPath } from './fullpath'
import { getSettings } from './settings'
import { which } from './which'

/** Sesle yazma: ses bilgisayardan çıkmaz. Model ve çalıştırıcı ilk kullanımda, sağlaması denetlenerek indirilir. */
const RUN = 'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/'
interface Part { url: string; sha: string; size: number }
export const PARTS: Record<'model' | 'cpu' | 'gpu', Part> = {
  model: { url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin', sha: '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2', size: 574041195 },
  cpu: { url: RUN + 'whisper-bin-x64.zip', sha: 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b', size: 9168428 },
  gpu: { url: RUN + 'whisper-bin-win-cuda-12.4.0-x64.zip', sha: '34f872ce724ca1ff0a4afca481853e5ee74250f8cb22153e499f953562846039', size: 735571214 }
}
const root = () => join(app.getPath('userData'), 'ses')
const sys = (f: string) => join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', f)
const kind = () => (process.platform !== 'win32' ? 'cpu' as const : existsSync(sys('nvcuda.dll')) ? 'gpu' as const : 'cpu' as const)
const model = () => join(root(), 'model.bin')
const WIN = process.platform === 'win32'
/** Mac ve Linux'ta çalıştırıcı Homebrew'dan gelir (whisper-cpp); model yine buradan iner. */
export const TOOL = 'brew install whisper-cpp'
const exe = () => (WIN ? join(root(), kind(), 'Release', 'whisper-server.exe') : which('whisper-server') ?? '')
const ready = () => existsSync(model()) && existsSync(exe())
let got: number | null = null, stop: AbortController | null = null
const need = () => [...(existsSync(model()) ? [] : ['model' as const]), ...(!WIN || existsSync(exe()) ? [] : [kind()])]
export const state = (): VoiceState => ({ able: WIN || !!exe(), ...(WIN ? {} : { tool: TOOL }), ready: ready(), gpu: kind() === 'gpu', size: need().reduce((n, k) => n + PARTS[k].size, 0), got })
const tell = () => emit({ type: 'voice', state: state() })

const fetchTo = async (p: Part, to: string, base: number, signal: AbortSignal) => {
  const r = await net.fetch(p.url, { signal }); if (!r.ok || !r.body) throw new Error(`İndirilemedi (${r.status})`)
  const h = createHash('sha256'), out = createWriteStream(to), rd = r.body.getReader(); let n = 0, last = 0
  try {
    for (;;) {
      const { done, value } = await rd.read(); if (done) break
      n += value.length; if (n > p.size) throw new Error('İndirilen dosya beklenenden büyük, silindi')
      h.update(value); if (!out.write(value)) await once(out, 'drain')
      if (Date.now() - last > 250) { last = Date.now(); got = base + n; tell() }
    }
    out.end(); await finished(out)
  } catch (e) { void rd.cancel().catch(() => {}); out.destroy(); throw e }
  if (n !== p.size || h.digest('hex') !== p.sha) throw new Error('İndirilen dosya bozuk çıktı, silindi. Yeniden dene.')
}
export const install = async () => {
  if (!WIN && !exe()) await freshPath()
  if (!WIN && !exe()) throw new Error(`Önce terminalde şunu çalıştır: ${TOOL}`)
  if (stop) return state()
  const ctl = stop = new AbortController(); let base = 0; got = 0; tell(); mkdirSync(root(), { recursive: true })
  const tmp = join(root(), 'inen.tmp')
  try {
    for (const k of need()) {
      await fetchTo(PARTS[k], tmp, base, ctl.signal); base += PARTS[k].size
      if (k === 'model') renameSync(tmp, model())
      else {
        const d = join(root(), k), t = d + '.tmp'; rmSync(t, { recursive: true, force: true }); mkdirSync(t)
        await new Promise<void>((ok, no) => execFile(sys('tar.exe'), ['-xf', tmp, '-C', t], { windowsHide: true }, (e) => (e ? no(new Error('Paket açılamadı')) : ok())))
        rmSync(d, { recursive: true, force: true }); renameSync(t, d)
      }
    }
  } catch (e) { if (ctl.signal.aborted) return { ...state(), got: null }; throw e } finally { rmSync(tmp, { force: true }); stop = null; got = null; tell() }
  return state()
}
export const cancel = () => { stop?.abort() }
export const remove = async () => { removing = true; try { cancel(); close(); await new Promise((r) => setTimeout(r, 400)); rmSync(root(), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } finally { removing = false } tell(); return state() }

let run: { p: ChildProcess; url: string; gpu: boolean } | null = null, up: Promise<string> | null = null, idle: NodeJS.Timeout | undefined, gen = 0, stops = 0, removing = false, turn: Promise<unknown> = Promise.resolve()
/** Ekran kartını oyun gibi bir program doldurduysa çeviri takılır; bu ana kadar işlemcide çalışılır. */
let cpuTill = 0
const pidFile = () => join(root(), 'pid')
/** Program çökerse açıkta kalan çalıştırıcı bir sonraki kullanımda kapanır; ada da bakılır ki başka programa dokunulmasın. */
const orphan = () => new Promise<void>((ok) => { let id = ''; try { id = readFileSync(pidFile(), 'utf8') } catch { return ok() } rmSync(pidFile(), { force: true }); if (!/^\d+$/.test(id)) return ok(); if (!WIN) return void execFile('ps', ['-p', id, '-o', 'comm='], (_e, o) => { if (/whisper-server/.test(String(o))) try { process.kill(+id) } catch { /* kapanmış */ } ok() }); execFile(sys('taskkill.exe'), ['/F', '/FI', `PID eq ${id}`, '/FI', 'IMAGENAME eq whisper-server.exe'], { windowsHide: true }, () => ok()) })
const free = () => new Promise<number>((ok, no) => { const s = createServer().once('error', no).listen(0, '127.0.0.1', () => { const a = s.address(); s.close(() => ok((a as { port: number }).port)) }) })
/** Kullanıcı kapatınca ya da kaldırınca yarım iş yeniden başlatılmaz. */
export const close = () => { stops++; kill() }
const kill = () => { gen++; clearTimeout(idle); const r = run; run = null; up = null; if (r) { r.p.kill(); rmSync(pidFile(), { force: true }) } }
const begin = async () => {
  const mine = gen; await orphan(); const port = await free(), path = '/' + randomBytes(16).toString('hex'), gpu = kind() === 'gpu' && Date.now() >= cpuTill
  if (mine !== gen) throw new Error('Sesle yazma kapatıldı')
  const p = spawn(exe(), ['-m', model(), '--host', '127.0.0.1', '--port', String(port), '--request-path', path, '-nt', ...(gpu ? ['-bs', '5'] : [...(kind() === 'gpu' ? ['-ng'] : []), '-bs', '1', '-bo', '1', '-t', '8'])], { cwd: WIN ? join(root(), kind(), 'Release') : root(), windowsHide: true, stdio: 'ignore' })
  const r = run = { p, url: `http://127.0.0.1:${port}${path}`, gpu }; let dead = false
  const end = () => { dead = true; if (run === r) { run = null; up = null } }; p.once('exit', end); p.once('error', end)
  if (p.pid) writeFileSync(pidFile(), String(p.pid))
  for (let i = 0; i < 300; i++) { if (dead) throw new Error('Sesle yazma başlatılamadı'); try { await fetch(r.url + '/'); return r.url } catch { await new Promise((x) => setTimeout(x, 100)) } }
  kill(); throw new Error('Sesle yazma başlatılamadı')
}
/** Mikrofon açılırken çağrılır; söz bitene kadar model hazır olur. */
export const warm = async () => { if (!ready() || removing) throw new Error('Sesle yazma kurulu değil'); clearTimeout(idle); idle = setTimeout(kill, 300000); if (up) return up; const mine: Promise<string> = up = begin().catch((e) => { if (up === mine) up = null; throw e }); return mine }

const WORDS = 'TLK Studio, GitHub, commit, pull request, React, useEffect, TypeScript, API, env, Docker, container, log, dashboard, Claude, Codex, Gemini, migration, backend, frontend, JSON, status.'
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** Sessizlikte model ipucu listesini ya da altyazı imzasını uydurabilir; bunlar yazılmaz. */
export const tidy = (s: string) => { const t = s.replace(/\s+/g, ' ').trim(), p = plain(t); return !p || (p.split(' ').length > 2 && plain(WORDS).includes(p)) || /^(altyazı|izlediğiniz için teşekkür|abone olmayı|thanks for watching|subtitles by|transcribed by)/.test(p) || /^[[(].*[\])]$/.test(t) ? '' : t }
/** Sesler sırayla çevrilir: biri için yeniden başlayan çalıştırıcı ötekinin işini kesmez. */
export const hear = (wav: ArrayBuffer): Promise<string> => { const n = stops, r = turn.then(() => { if (n !== stops) throw new Error('Sesle yazma kapatıldı'); return write(wav) }); turn = r.catch(() => {}); return r }
const write = async (wav: ArrayBuffer): Promise<string> => {
  if (!(wav instanceof ArrayBuffer) || wav.byteLength < 45 || wav.byteLength > 32000 * 900 + 44) throw new Error('Kayıt okunamadı')
  const f = new FormData(), s = getSettings(), sec = (wav.byteLength - 44) / 32000
  f.set('file', new Blob([wav], { type: 'audio/wav' }), 'ses.wav'); f.set('language', s.voice ?? (EN ? 'en' : 'tr')); f.set('response_format', 'json'); f.set('temperature', '0'); if (sec > 4) f.set('prompt', WORDS) // kısa sözü ipucu listesi bozuyor
  const go = async (ms: number) => { const url = await warm(); clearTimeout(idle); const r = await fetch(url + '/inference', { method: 'POST', body: f, signal: AbortSignal.timeout(ms) }), j = await r.json() as { text?: string }; if (!r.ok || typeof j.text !== 'string') throw 0; return tidy(j.text) }
  // İşlemcide kısa söz için modele kısa pencere verilir; tam pencere aynı sonucu kat kat yavaş verir.
  const calm = () => { if (sec < 25) f.set('audio_ctx', String(Math.max(400, Math.ceil(sec * 50) + 100))); return go(600000) }
  const was = stops
  try {
    const cpu = kind() !== 'gpu' || Date.now() < cpuTill; if (run && run.gpu === cpu) kill()
    if (cpu) return await calm()
    try { return await go(8000 + sec * 1000) } catch { if (was !== stops || !ready()) throw 0; kill(); cpuTill = Date.now() + 600000; return await calm() }
  } catch { throw new Error('Ses yazıya çevrilemedi. Yeniden dene.') } finally { clearTimeout(idle); if (run) idle = setTimeout(kill, 300000) }
}
