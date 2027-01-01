import { BrowserWindow, nativeImage, session } from 'electron'
import { extOf, isPicture } from '@shared/canvas'
import { EN } from '@shared/lang'
import * as vault from './vault'
import type { Img } from './browse'
// Ajanın gözü: kart, tuval, çizim ya da not kullanıcının ekranına dokunmadan, görünmeyen bir pencerede çizilip resmi alınır.
// Bu pencere yalnız okur (preload `bakis`): dosya yazmaz, terminal açmaz, ileti göndermez, web sayfası yüklemez.
let page: { preload: string; load: (w: BrowserWindow, path: string) => Promise<void>; /** Karta programın eklediği satır sayısı. */ skip: number } | null = null
export const setPage = (p: typeof page) => { page = p }
const wait = (n: number) => new Promise((r) => setTimeout(r, n)), mine = new Set<BrowserWindow>()
export const owns = (f: Electron.WebFrameMain) => [...mine].some((w) => !w.isDestroyed() && w.webContents.mainFrame === f)
const jpg = (im: Electron.NativeImage) => (im.getSize().width > 1400 ? im.resize({ width: 1400 }) : im).toJPEG(72).toString('base64')
const clamp = (v: unknown, a: number, z: number, d: number) => (Number.isFinite(+(v as number)) && +(v as number) > 0 ? Math.round(Math.min(z, Math.max(a, +(v as number)))) : d)
const nets = new Map<number, { no: number }>(); let guarded = false
const shutNet = (n: number, c: { no: number }) => {
  nets.set(n, c); if (guarded) return; guarded = true
  const own = process.env.ELECTRON_RENDERER_URL
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (d, ok) => { const x = d.webContentsId === undefined ? undefined : nets.get(d.webContentsId); if (!x || (own && d.url.startsWith(own))) return ok({}); x.no++; ok({ cancel: true }) })
}
let line: Promise<unknown> = Promise.resolve()
/** Aynı anda tek pencere açılır; istekler sırayla çizilir. */
export const look = (path: string, a: { kart?: string; bas?: string[]; tus?: string[]; w?: number; h?: number }) => { const r = line.then(() => shoot(path, a)); line = r.catch(() => {}); return r }
const shoot = async (path: string, a: { kart?: string; bas?: string[]; tus?: string[]; w?: number; h?: number }): Promise<Img> => {
  if (isPicture(path) && !/\.svg$/i.test(path)) { const im = nativeImage.createFromPath(vault.abs(path)); if (!im.isEmpty()) return { resim: jpg(im), metin: `${path} · ${im.getSize().width}×${im.getSize().height}` } }
  if (!page) throw new Error('Program henüz hazır değil')
  const wide = extOf(path) === 'canvas', width = clamp(a.w, 280, 1920, wide ? 1500 : 900), height = clamp(a.h, 200, 1600, wide ? 950 : 760)
  const w = new BrowserWindow({ width, height, useContentSize: true, show: false, frame: false, skipTaskbar: true, focusable: false, backgroundColor: '#161616', webPreferences: { preload: page.preload, contextIsolation: true, sandbox: true, nodeIntegration: false, nodeIntegrationInSubFrames: true, webviewTag: false, offscreen: true, backgroundThrottling: false, additionalArguments: [`--tlk-dil=${EN ? 'en' : 'tr'}`, `--tlk-bak=:${encodeURIComponent(a.kart ?? '')}`] } })
  // Kart bu pencerede internete ve yerel servislere çıkamaz: bakmak için açılan kopya dışarıda iş yapmasın.
  const net = { no: 0 }; shutNet(w.webContents.id, net)
  mine.add(w); w.webContents.setAudioMuted(true); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', (e) => e.preventDefault())
  const logs: string[] = []; let im = nativeImage.createEmpty()
  w.webContents.setFrameRate(10); w.webContents.on('paint', (_e, _r, i) => { im = i })
  w.webContents.on('console-message', (e) => { if (/^(kart|about:srcdoc)/.test(e.sourceId) && /error|warning/.test(e.level) && logs.length < 20) logs.push(`${e.message.slice(0, 300)}${e.lineNumber > page!.skip ? ` (satır ${e.lineNumber - page!.skip})` : ''}`) })
  try {
    let t: NodeJS.Timeout | undefined
    await Promise.race([page.load(w, path), new Promise((_, no) => { t = setTimeout(() => no(new Error('Resim zamanında hazırlanamadı')), 15000) })]).finally(() => clearTimeout(t))
    // Görüntü durulana kadar bakılır: üst üste iki kare aynıysa ya da altı saniye dolduysa alınır.
    const calm = async () => { let was = ''
      for (let i = 0; i < 14; i++) {
        w.webContents.invalidate(); await wait(220)
        const now = im.isEmpty() ? '' : im.resize({ width: 160 }).toBitmap().toString('base64'), ok = await Promise.race([wait(2000), w.webContents.executeJavaScript("!!document.querySelector('.app')").catch(() => false)])
        if (ok && now && now === was) break; was = now
      }
    }
    await wait(700); await calm()
    // Kartın düğmeleri bu görünmez kopyada denenir: kartın kayıtlı verisi değişmez, ileti gitmez.
    const did: string[] = []
    if (a.bas?.length) {
      const f = w.webContents.mainFrame.framesInSubtree.find((x) => x.url.startsWith('kart:')); if (!f) throw new Error('Kart açılmadı')
      for (const t of a.bas.slice(0, 10)) { const n = await Promise.race([wait(3000).then(() => 0), f.executeJavaScript(`(()=>{const q=${JSON.stringify(String(t))}.trim().toLocaleLowerCase('tr'),l=[...document.querySelectorAll('button,a,summary,label,input[type=button],input[type=submit],input[type=checkbox],[role=button],[onclick]')],n=(e)=>(e.innerText||e.value||e.getAttribute('aria-label')||e.title||e.id||'').trim().toLocaleLowerCase('tr'),e=l.find((x)=>n(x)===q)||l.find((x)=>n(x).includes(q));if(!e)return 0;e.click();return 1})()`)]); did.push(`${t}: ${n ? 'basıldı' : 'böyle bir düğme yok'}`); await wait(350) }
      await calm()
    }
    if (a.tus?.length) {
      const f = w.webContents.mainFrame.framesInSubtree.find((x) => x.url.startsWith('kart:')); if (!f) throw new Error('Kart açılmadı')
      const l = a.tus.slice(0, 60).map(String)
      for (const t of l) { await Promise.race([wait(2000), f.executeJavaScript(`(()=>{const k=${JSON.stringify(t === 'Space' ? ' ' : t)},c=k===' '?'Space':/^[a-z]$/i.test(k)?'Key'+k.toUpperCase():/^\\d$/.test(k)?'Digit'+k:k,e=document.activeElement||document.body,s=(t)=>e.dispatchEvent(new KeyboardEvent(t,{key:k,code:c,bubbles:true,cancelable:true}));s('keydown');setTimeout(()=>s('keyup'),70);return 1})()`)]); await wait(110) }
      did.push(`Basılan tuşlar: ${l.join(' ')}`); await calm()
    }
    if (im.isEmpty()) throw new Error('Resim alınamadı')
    return { resim: jpg(im), metin: `${path} · ${width}×${height}${did.length ? `\n${did.join('\n')}` : ''}${net.no ? `\n${net.no} internet isteği bu görüntü için engellendi; kart gerçekte bunları gönderir.` : ''}${logs.length ? `\nKartın hataları:\n${logs.join('\n')}` : ''}` }
  } finally { nets.delete(w.webContents.id); mine.delete(w); w.destroy() }
}
