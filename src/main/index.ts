import { LANG } from './lang'
import { app, BrowserWindow, clipboard, dialog, ipcMain, nativeImage, nativeTheme, screen, Notification, powerSaveBlocker, protocol, Tray, Menu, globalShortcut, webContents, net, session, shell, type IpcMainInvokeEvent } from 'electron'
import { appendFileSync, copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'fs'
import { basename, extname, join } from 'path'
import { fileURLToPath, pathToFileURL } from 'url'
import { baseOf, id as newId, isPicture, titleFor } from '@shared/canvas'
import type { AppEvent, Custom, Provider, Server, Settings, Device, QuickJob } from '@shared/types'
import { emit, onLocal } from './bus'
import { getSettings, setSettings } from './settings'
import { models, fullRun, providers, setup } from './agents'
import { freshPath } from './fullpath'
import { closeCodex } from './agents/codex'
import { tryAcp } from './agents/acp'
import { which } from './agents/base'
import { closeBridge, probe } from './bridge'
import * as vault from './vault'
import * as chats from './chats'
import * as flows from './flows'
import * as terms from './terminals'
import * as steps from './steps'
import * as accounts from './accounts'
import * as bring from './bring'
import * as servers from './servers'
import { KIT } from '@shared/kit'
import { wallFile } from '@shared/wallnames'
import { BUILT, swap } from '@shared/enhtml'
import * as fresh from './fresh'
import * as granted from './granted'
import { device } from './device'
import * as plugins from './plugins'
import { fetchFor } from './modnet'
import * as remote from './remote'
import * as control from './control'
import * as browse from './browse'
import * as look from './look'
import * as files_ from './files'
import * as skills from './skills'
import * as board from './board'
import * as github from './github'
import * as race from './race'
import * as today from './today'
import * as update from './update'
import * as usage from './usage'
import * as voice from './voice'
import { limits } from './limits'
import { alive } from './agents/base'
import * as workspace from './workspace'
import { isRemote, place } from './place'
import * as far from './far'

const here = fileURLToPath(new URL('.', import.meta.url))
protocol.registerSchemesAsPrivileged([
  { scheme: 'atolye', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
  { scheme: 'eklenti', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  { scheme: 'onizle', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  { scheme: 'kart', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
])
if (getSettings().gpu === false) app.disableHardwareAcceleration()
const only = app.requestSingleInstanceLock()
if (!only) app.quit()

let win: BrowserWindow | null = null
const wins = new Set<BrowserWindow>()
const isOurs = (f: Electron.WebFrameMain | null) => !!f && ([...wins].some((w) => !w.isDestroyed() && w.webContents.mainFrame === f) || look.owns(f))
const web = (u: string) => { try { const p = new URL(u).protocol; return p === 'http:' || p === 'https:' } catch { return false } }
const openExternal = async (u: string) => { if (web(u) || /^mailto:/i.test(u)) await shell.openExternal(u) }

/** Çökme kaydı: yalnız zaman ve neden yazılır. */
const note = (t: string) => { try { appendFileSync(join(app.getPath('userData'), 'hata.log'), `${new Date().toISOString()} ${t}\n`) } catch { /* disk dolu olabilir */ } }
/** Windows büyük simgeyi kendi küçültür; Mac ve Linux olduğu boyda çizer. */
const trayIcon = () => { const f = join(here, '../../resources/icon.png'); return process.platform === 'win32' ? f : nativeImage.createFromPath(f).resize({ width: process.platform === 'darwin' ? 18 : 24, quality: 'best' }) }
const placeFile = () => join(app.getPath('userData'), 'pencere.json')
/** Pencerenin son yeri; bağlı bir ekranda görünmüyorsa kullanılmaz. */
const lastPlace = (): (Electron.Rectangle & { max?: boolean }) | null => {
  try { const b = JSON.parse(readFileSync(placeFile(), 'utf8')); return [b.x, b.y, b.width, b.height].every(Number.isFinite) && screen.getAllDisplays().some(({ workArea: d }) => b.x + b.width > d.x + 120 && b.x < d.x + d.width - 120 && b.y >= d.y - 10 && b.y < d.y + d.height - 80) ? b : null } catch { return null }
}
/** Görev çubuğunda küçük nokta: turuncu cevap bekliyor, yeşil bakılmamış iş bitti. */
const dotOf = (r: number, g: number, b: number) => { const n = 16, p = Buffer.alloc(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = Math.max(0, Math.min(1, 7 - Math.hypot(x - 7.5, y - 7.5))); p.set([b * a, g * a, r * a, 255 * a].map(Math.round), (y * n + x) * 4) } return nativeImage.createFromBitmap(p, { width: n, height: n }) }
let fresh_ = 0
const dot = async (done = false) => {
  if (!win || win.isDestroyed()) return
  if (done && !win.isFocused()) fresh_++; const need = (await chats.list()).filter((c) => c.status === 'needs').length + flows.waiting()
  if (!win || win.isDestroyed()) return
  // Mac ve Linux'ta nokta yerine sayı: bekleyen ya da bakılmamış iş.
  if (process.platform !== 'win32') return void app.setBadgeCount(need || fresh_)
  win.setOverlayIcon(need ? dotOf(240, 160, 40) : fresh_ ? dotOf(120, 210, 40) : null, need ? `${need} iş seni bekliyor` : fresh_ ? `${fresh_} iş bitti` : '')
}
const createWindow = (path?: string) => {
  const last = path || process.env.ATOLYE_GIZLI ? null : lastPlace()
  const w = new BrowserWindow({
    width: path ? 1000 : 1440, height: path ? 760 : 900, ...(last ? { x: last.x, y: last.y, width: last.width, height: last.height } : {}), minWidth: 820, minHeight: 520, show: false, backgroundColor: '#161616', icon: join(here, '../../resources/icon.png'),
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#9a9a9a', height: 38 }, trafficLightPosition: { x: 13, y: 12 },
    webPreferences: { preload: join(here, '../preload/index.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, nodeIntegrationInSubFrames: true, webviewTag: true, spellcheck: false, additionalArguments: [`--tlk-dil=${LANG}`] }
  })
  wins.add(w); if (!path) win = w
  // Deneme betikleri pencereyi ekran dışında, öne geçirmeden açar.
  w.once('ready-to-show', () => { if (!process.env.ATOLYE_GIZLI) { if (last?.max) w.maximize(); return w.show() } w.setSkipTaskbar(true); w.setPosition(-9000, 0); w.showInactive() })
  if (!path) { w.on('close', () => { if (!process.env.ATOLYE_GIZLI) try { writeFileSync(placeFile(), JSON.stringify({ ...w.getNormalBounds(), max: w.isMaximized() })) } catch { /* yer yoksa sonraki açılış ortadan */ } }); w.on('focus', () => { fresh_ = 0; void dot() }) }
  w.on('closed', () => { wins.delete(w); if (win === w) { win = null; for (const o of [...wins]) o.close(); const q = quick; if (q) setTimeout(() => { if (!q.isDestroyed()) q.destroy() }, 3000) } })
  w.webContents.setWindowOpenHandler(({ url }) => { void openExternal(url); return { action: 'deny' } })
  w.webContents.on('will-navigate', (e, url) => { if (url !== w.webContents.getURL()) { e.preventDefault(); void openExternal(url) } })
  w.webContents.on('will-attach-webview', (e, prefs, params) => {
    delete prefs.preload; prefs.nodeIntegration = false; prefs.contextIsolation = true; prefs.sandbox = true; prefs.webSecurity = true
    if (!web(params.src) && params.src !== 'about:blank') e.preventDefault()
  })
  w.webContents.on('did-attach-webview', (_e, wc) => {
    // Sayfanın içinde sağ tık: gezinme, bağlantı ve kopyalama.
    wc.on('context-menu', (_x, p) => {
      const nav = wc.navigationHistory, link = web(p.linkURL) ? p.linkURL : '', line = { type: 'separator' as const }
      Menu.buildFromTemplate([
        ...(link ? [{ label: 'Bağlantıyı tarayıcında aç', click: () => void openExternal(link) }, { label: 'Bağlantıyı kopyala', click: () => clipboard.writeText(link) }, line] : []),
        ...(p.isEditable ? [{ label: 'Kes', enabled: p.editFlags.canCut, click: () => wc.cut() }] : []), ...(p.isEditable || p.selectionText.trim() ? [{ label: 'Kopyala', enabled: p.editFlags.canCopy, click: () => wc.copy() }] : []), ...(p.isEditable ? [{ label: 'Yapıştır', enabled: p.editFlags.canPaste, click: () => wc.paste() }, line] : []),
        ...(p.mediaType === 'image' ? [{ label: 'Resmi kopyala', click: () => wc.copyImageAt(p.x, p.y) }, line] : []),
        { label: 'Geri', enabled: nav.canGoBack(), click: () => nav.goBack() }, { label: 'İleri', enabled: nav.canGoForward(), click: () => nav.goForward() }, { label: 'Yenile', click: () => wc.reload() }, line,
        { label: 'Sayfayı tarayıcında aç', enabled: web(wc.getURL()), click: () => void openExternal(wc.getURL()) }, { label: 'Adresi kopyala', click: () => clipboard.writeText(wc.getURL()) }
      ]).popup({ window: w })
    })
    // Ajanın sayfası yeni pencere isterse kullanıcının tarayıcısı açılmaz, aynı sayfada sürer.
    wc.setWindowOpenHandler(({ url }) => { if (browse.owns(wc.id)) { if (web(url)) void wc.loadURL(url).catch(() => {}) } else void openExternal(url); return { action: 'deny' } })
    wc.on('will-navigate', (e, url) => { if (!web(url)) e.preventDefault() })
  })
  // Ekran süreci çökerse program boş pencerede kalmaz: neden kaydedilir, ekran yeniden yüklenir. Sohbetler ana süreçte sürer.
  let fell = 0
  w.webContents.on('render-process-gone', (_e, d) => {
    if (d.reason === 'clean-exit' || quitting || w.isDestroyed()) return
    note(`ekran ${d.reason} ${d.exitCode}`)
    if (Date.now() - fell > 15000) { fell = Date.now(); return w.webContents.reload() }
    if (!dialog.showMessageBoxSync(w, { type: 'error', buttons: ['Yeniden dene', 'Kapat'], title: 'TLK Studio', message: 'Program ekranı art arda kapandı.', detail: 'Dosyaların ve konuşmaların yerinde duruyor.' })) w.webContents.reload(); else w.destroy()
  })
  // Ekran on beş saniye yanıt vermezse sorulur; kendiliğinden düzelirse soru çıkmaz.
  let hung: NodeJS.Timeout | undefined
  w.on('responsive', () => { clearTimeout(hung); hung = undefined })
  w.on('unresponsive', () => { hung ??= setTimeout(() => { hung = undefined; if (w.isDestroyed()) return; note('ekran cevap vermiyor'); void dialog.showMessageBox(w, { type: 'warning', buttons: ['Bekle', 'Ekranı yenile'], defaultId: 0, cancelId: 0, title: 'TLK Studio', message: 'Ekran cevap vermiyor.', detail: 'Yenilersen çalışan sohbetler sürer; son yazdıkların kaydedilmemiş olabilir.' }).then((r) => { if (r.response === 1 && !w.isDestroyed()) { stuck = true; w.webContents.forcefullyCrashRenderer() } }) }, 15e3) })
  if (!path) w.on('close', (e) => {
    if (getSettings().tray && !leave && !quitting) { e.preventDefault(); return w.hide() }
    const n = chats.working().length
    if (n && !quitting) {
      const r = dialog.showMessageBoxSync(w, { type: 'question', buttons: ['Çalışmaya devam et', 'Yine de kapat'], defaultId: 0, cancelId: 0, title: 'TLK Studio', message: `${n} yapay zekâ hâlâ çalışıyor.`, detail: 'Kapatırsan yaptıkları iş yarıda kalır. Konuşmalar saklanır.' })
      if (r === 0) { e.preventDefault(); leave = false }
    }
  })
  const hash = path ? '#' + encodeURIComponent(path) : ''
  if (process.env.ELECTRON_RENDERER_URL) void w.loadURL(process.env.ELECTRON_RENDERER_URL + hash); else void w.loadFile(join(here, '../renderer/index.html'), { hash: hash.slice(1) })
}

/** Her yerden kısayolla açılan küçük Yardımcı penceresi. İlk basışta kurulur, sonra gizlenip gösterilir. */
let quick: BrowserWindow | null = null
const quickOpen = () => {
  if (!win || win.isDestroyed()) return
  const at = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea, put = (w: BrowserWindow) => { if (process.env.ATOLYE_GIZLI) { w.setPosition(-9000, 0); return w.showInactive() } const b = w.getBounds(); w.setPosition(Math.round(at.x + at.width - b.width - 20), Math.round(at.y + at.height - b.height - 20)); w.show(); w.focus() }
  if (quick && !quick.isDestroyed()) return quick.isVisible() && quick.isFocused() ? quick.hide() : put(quick)
  const w = new BrowserWindow({ width: 440, height: 620, minWidth: 340, minHeight: 320, show: false, frame: false, alwaysOnTop: true, skipTaskbar: true, maximizable: false, fullscreenable: false, title: 'TLK Studio', backgroundColor: nativeTheme.shouldUseDarkColors ? '#161616' : '#f4f4f2', icon: join(here, '../../resources/icon.png'), webPreferences: { preload: join(here, '../preload/index.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, nodeIntegrationInSubFrames: true, spellcheck: false, additionalArguments: [`--tlk-dil=${LANG}`] } })
  quick = w; wins.add(w); w.on('closed', () => { wins.delete(w); if (quick === w) quick = null })
  w.once('ready-to-show', () => put(w))
  // Ekranı çökerse boş pencere kalmaz; sonraki basışta yeniden kurulur.
  w.webContents.on('render-process-gone', (_e, d) => { if (d.reason === 'clean-exit' || w.isDestroyed()) return; note(`küçük pencere ${d.reason} ${d.exitCode}`); w.destroy() })
  w.webContents.setWindowOpenHandler(({ url }) => { void openExternal(url); return { action: 'deny' } }); w.webContents.on('will-navigate', (e, url) => { if (url !== w.webContents.getURL()) { e.preventDefault(); void openExternal(url) } })
  if (process.env.ELECTRON_RENDERER_URL) void w.loadURL(process.env.ELECTRON_RENDERER_URL + '#yardimci:'); else void w.loadFile(join(here, '../renderer/index.html'), { hash: 'yardimci:' })
}
/** Küçük pencereden gelen iş ana pencereye verilmeden önce denetlenir; tanınmayan alan geçmez. */
const jobOf = (j: any): QuickJob => {
  const path = (p: unknown) => { if (typeof p !== 'string' || !p) throw new Error('Yol gerekli'); vault.abs(p); return p }
  if (j?.is === 'sekme') { const term = String(j.path).startsWith('sohbet:'), p = path(term ? j.path.slice(7) : j.path); return { is: 'sekme', path: term ? 'sohbet:' + p : p, right: !!j.right, ...(typeof j.text === 'string' && j.text ? { text: j.text.slice(0, 2e5) } : {}) } }
  if (j?.is === 'goster' || j?.is === 'gecmis' || j?.is === 'gonder') return { is: j.is, path: path(j.path) }
  if (j?.is === 'dosya' && typeof j.path === 'string') return { is: 'dosya', of: path(j.of), path: j.path.slice(0, 2000), ...(Number.isInteger(j.line) && j.line > 0 ? { line: j.line } : {}) }
  if (j?.is === 'ayar' && /^[a-z]{1,20}$/.test(j.page)) return { is: 'ayar', page: j.page }
  if (j?.is === 'kur' && /^[\w-]{1,80}$/.test(j.id)) return { is: 'kur', id: j.id }
  throw new Error('Bu iş ana pencereye verilemedi')
}
export const QUICK = 'Control+Alt+Space'
/** Kısayolu başka program almışsa ayarlarda söylenir. */
let quickOk = true
const quickKey = () => { globalShortcut.unregisterAll(); const k = getSettings().quickKey ?? QUICK; quickOk = k === 'off' || !!process.env.ATOLYE_GIZLI; if (!quickOk) try { quickOk = globalShortcut.register(k, quickOpen) } catch { quickOk = false } }

let quitting = false
/** Donan ekran yenilendi: modlar bir kez kapalı açılır. */
let stuck = false
/** Ek, belge türü satırının ardına girer; önüne girerse tarayıcı sayfayı eski usul çizer. */
const within = (t: string, add: string) => { const d = /^\s*<!doctype[^>]*>/i.exec(t)?.[0] ?? ''; return d + add + t.slice(d.length) }
const CARD_CSP = "default-src 'none'; script-src 'unsafe-inline' kart:; style-src 'unsafe-inline' kart:; img-src kart: data: blob: https:; font-src kart: data:; media-src kart: data: blob:; connect-src https: http://localhost:* http://127.0.0.1:*; form-action 'none'; base-uri 'none'"
/** Modun koyduğu kart internete çıkamaz; ağ yalnız modun kendi izniyle açılır. */
const MOD_CSP = CARD_CSP.replace(' https:;', ';').replace(/connect-src [^;]*/, "connect-src 'none'")
/** Mod sayfası hiçbir biçim yazmasa da programın renkleriyle açılır. */
const MOD_BASE = '<style>:where(html){background:var(--panel,#1b1c20);color:var(--ink,#f3f3f1);font:14px/1.5 system-ui;scrollbar-width:thin}</style>'
const served = /\.(html?|css|js|mjs|json|png|jpe?g|gif|webp|avif|svg|woff2?|ttf|mp3|wav|mp4|webm)$/i
const files = () => {
  // atolye://kasa/<yol> resimler ve duvar kağıdı; kart://kasa/<yol> kapalı kutudaki HTML kartlar.
  protocol.handle('atolye', async (r) => {
    const u = new URL(r.url), p = decodeURIComponent(u.pathname.slice(1))
    try {
      const ready = u.host === 'duvar' && wallFile(p); if (ready) return new Response(new Uint8Array(readFileSync(join(app.getAppPath(), 'resources', 'walls', ready))), { headers: { 'Content-Type': p.endsWith('.webp') ? 'image/webp' : 'image/jpeg', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'max-age=86400' } })
      if (u.host === 'duvar') { const f = await net.fetch(pathToFileURL(join(app.getPath('userData'), 'wallpapers', basename(p))).toString()), h = new Headers(f.headers); h.set('Access-Control-Allow-Origin', '*'); return new Response(f.body, { status: f.status, headers: h }) }
      if (u.host === 'sohbet') { const [of, f] = u.pathname.slice(1).split('/').map(decodeURIComponent); return await net.fetch(pathToFileURL(await files_.picture(of, f)).toString()) }
      if (!isPicture(p)) return new Response('', { status: 403 })
      return net.fetch(pathToFileURL(vault.abs(p)).toString())
    } catch { return new Response('', { status: 404 }) }
  })
  protocol.handle('eklenti', async (r) => {
    const u = new URL(r.url), way = decodeURIComponent(u.pathname.slice(1)), f = plugins.page(u.host, way); if (!f) return new Response('', { status: 404 })
    if (way === '__mod') return new Response('<!doctype html><meta charset="utf-8">' + plugins.BRIDGE + '<script src="mod.js"></script>', { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline' eklenti:; form-action 'none'; base-uri 'none'" } })
    const q = await net.fetch(pathToFileURL(f).toString()), h = new Headers(q.headers)
    h.set('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline' eklenti:; style-src 'unsafe-inline' eklenti:; img-src eklenti: data: blob:; font-src eklenti: data:; media-src eklenti: data: blob:; form-action 'none'; base-uri 'none'"); h.delete('content-length')
    return new Response(f.endsWith('.html') ? within(BUILT.includes(u.host) ? swap(await q.text()) : await q.text(), plugins.BRIDGE + KIT + MOD_BASE) : q.body, { headers: h })
  })
  // onizle://dosya/<sohbet>/<yol>: bağlı klasördeki sayfa, kapalı kutuda ve internete çıkmadan.
  protocol.handle('onizle', async (r) => {
    const [of, ...p] = new URL(r.url).pathname.slice(1).split('/').map(decodeURIComponent)
    try { const f = await net.fetch(pathToFileURL(await files_.real(of, p.join('/'))).toString()), h = new Headers(f.headers); h.set('Content-Security-Policy', "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' onizle:; style-src 'unsafe-inline' onizle:; img-src onizle: data: blob:; media-src onizle:; font-src onizle: data:; form-action 'none'; base-uri 'none'"); h.set('Access-Control-Allow-Origin', '*'); const t = { html: 'text/html', htm: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain' }[p.at(-1)!.split('.').at(-1)!.toLowerCase()]; if (t) h.set('Content-Type', `${t}; charset=utf-8`); return new Response(f.body, { status: f.status, headers: h }) } catch { return new Response('Dosya bulunamadı', { status: 404 }) }
  })
  look.setPage({ skip: (plugins.BRIDGE + KIT).split('\n').length - 1, preload: join(here, '../preload/index.cjs'), load: (w, path) => (process.env.ELECTRON_RENDERER_URL ? w.loadURL(process.env.ELECTRON_RENDERER_URL + '#' + encodeURIComponent(path)) : w.loadFile(join(here, '../renderer/index.html'), { hash: encodeURIComponent(path) })) })
  protocol.handle('kart', async (r) => {
    const p = decodeURIComponent(new URL(r.url).pathname.slice(1))
    try {
      if (!served.test(p) || p.split('/').some((x) => x.startsWith('.')) || /secrets?\.|credentials/i.test(p)) return new Response('', { status: 403 })
      const f = await net.fetch(pathToFileURL(vault.abs(p)).toString()), h = new Headers(f.headers), page = /\.html?$/i.test(p); if (page) h.delete('content-length')
      const text = page ? await f.text() : ''
      h.set('Content-Security-Policy', text.includes('<!-- atolye:mod -->') ? MOD_CSP : CARD_CSP); if (page) h.set('Content-Type', 'text/html; charset=utf-8'); return new Response(page ? within(text, plugins.BRIDGE + KIT) : f.body, { status: f.status, headers: h })
    } catch { return new Response('', { status: 404 }) }
  })
}

/** Açılış izni akış komutlarının izninden ayrı tutulur. */
const OPEN = 'Açılışta: '
/** Açılış komutu yalnız kullanıcı onayladıysa çalışır; dosyaya başkasının yazdığı komut yalnız gösterilir. */
const begin = (p: string, of: string): { run?: string; wait?: string } => { let c = ''; try { c = String(JSON.parse(readFileSync(vault.abs(p), 'utf8')).start ?? '').trim() } catch { /* boş dosya */ } return !c ? {} : steps.trusted(OPEN + vault.workdir(of), c) ? { run: c } : { wait: c } }
const handle = (name: string, f: (...a: any[]) => unknown) => ipcMain.handle(name, (e: IpcMainInvokeEvent, ...a) => { if (!isOurs(e.senderFrame)) throw new Error('İzin yok'); return f(...a) })
/** Bir pencerede yapılan değişikliği diğer pencerelere bildirir. */
const others = (e: IpcMainInvokeEvent, ev: AppEvent) => { for (const w of wins) if (!w.isDestroyed() && w.webContents !== e.sender) w.webContents.send('event', ev) }
const told = <T>(f: (...a: any[]) => T) => async (...a: any[]) => { await f(...a); const settings = getSettings(); emit({ type: 'settings', settings }); return settings }
const pickFolder = async (title: string) => (await dialog.showOpenDialog(win!, { title, properties: ['openDirectory', 'createDirectory'] })).filePaths[0] ?? null

const relocate = async (from: string, f: () => Promise<string>) => { chats.flushMoves(from); const to = await f(); if (to !== from) control.shifted(from, to); return to }
/** Adı verilmemiş sohbet, ilk isteğin özünü ad olarak alır. */
const christen = async (path: string) => {
  if (getSettings().autoName === false || !/^(Yeni sohbet|New chat)( \d+)?$/.test(baseOf(path))) return
  const name = titleFor((await chats.open(path)).doc.messages); if (name) await relocate(path, () => vault.rename(path, name))
}
chats.whenDone((path, _a, error) => { if (!error) void christen(path).catch(() => {}) })
/** Sohbeti kendi programının ekranında, kaldığı yerden sürdürür. */
const resume = async (i: string, c: number, r: number) => {
  const s = await chats.session(i.slice(7)), cmd = { claude: 'claude --resume', codex: 'codex resume' }[s.provider as 'claude']
  if (!cmd || !s.sid || !/^[\w-]{8,80}$/.test(s.sid)) throw new Error('Bu sohbetin terminalde sürdürülecek oturumu yok');
  return terms.open(i, s.cwd, c, r, { env: accounts.envOf(s.provider, s.acct), run: `${cmd} ${s.sid}` })
}
const wire = () => {
  handle('settings.get', getSettings)
  ipcMain.handle('settings.set', (e, p) => { if (!isOurs(e.senderFrame)) throw new Error('İzin yok'); const { vault: _v, accounts: _a, account: _c, dirAccounts: _d, servers: _s, plugins: _p, customs: _x, external: _e, skills: _k, ...rest } = p; const s = setSettings(rest); nativeTheme.themeSource = s.theme; apply(p); others(e, { type: 'settings', settings: s }); return s })
  handle('vault.tree', () => vault.tree())
  handle('vault.read', vault.read)
  ipcMain.handle('vault.write', async (e, p: string, t: string, base?: string) => { if (!isOurs(e.senderFrame)) throw new Error('İzin yok'); if (p.endsWith('.chat')) throw new Error('Sohbet dosyası buradan değiştirilemez'); const out = base === undefined ? t : await vault.merge(p, t, base); vault.writeNow(p, out); others(e, { type: 'file', path: p }); if (p.endsWith('.md')) emit({ type: 'note', path: p }); return out })
  handle('vault.create', (d: string, n: string, e: string, t: string) => vault.create(d, n, e, e === '.chat' ? JSON.stringify(chats.newDoc(t ? JSON.parse(t) : {}), null, 1) : t))
  handle('vault.mkdir', vault.mkdir)
  handle('vault.rename', (p: string, n: string) => relocate(p, () => vault.rename(p, n)))
  handle('vault.move', (p: string, d: string) => relocate(p, () => vault.move(p, d)))
  handle('vault.remove', async (p: string) => { chats.closing(p); browse.shut(p); const t = await vault.remove(p); control.gone(p); return t })
  handle('vault.restore', vault.restore)
  handle('vault.trash', vault.trash)
  handle('vault.link', async (d: string, un?: boolean, far?: string) => { const go = (t: string | null) => { vault.setLink(d, t); chats.relinked(); return t }; if (far) { if (!isRemote(far)) throw new Error('Uzak klasör ssh:// ile başlamalı'); place(far); return go(far) } if (un) return go(null); const t = await pickFolder('Proje klasörünü seç'); return t ? go(t) : t })
  handle('vault.savePicture', vault.savePicture)
  handle('vault.importFile', (d: string, f: string) => { if (!isPicture(f) || !statSync(f).isFile()) throw new Error('Yalnızca resim eklenebilir'); const p = vault.free(d, basename(f, extname(f)), extname(f).toLowerCase()); copyFileSync(f, vault.abs(p)); return p })
  handle('vault.pickFolder', () => pickFolder('Klasör seç'))
  handle('vault.pickVault', async () => { const t = await pickFolder('Kasa klasörünü seç'); if (!t) return null; if (chats.working().length) throw new Error('Önce çalışan yapay zekâları durdur'); if (workspace.state()) throw new Error('Önce süren aktarımın bitmesini bekle'); try { mkdirSync(join(t, '.atolye', 'trash'), { recursive: true }); readdirSync(t) } catch { throw new Error('Bu klasör kullanılamıyor: yazma izni yok. Başka bir klasör seç.') } chats.closeAll(); setSettings({ vault: t, tabs: [], active: undefined, split: undefined, views: {}, cards: [] }); app.relaunch(); quitting = true; app.quit(); return t })
  handle('vault.pickWallpaper', async () => {
    const f = (await dialog.showOpenDialog(win!, { title: 'Arka plan seç', properties: ['openFile'], filters: [{ name: 'Resim veya video', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'mp4', 'webm'] }] })).filePaths[0]
    if (!f) return null
    const d = join(app.getPath('userData'), 'wallpapers'); mkdirSync(d, { recursive: true })
    const n = newId() + extname(f).toLowerCase(); copyFileSync(f, join(d, n)); return n
  })
  handle('vault.reveal', vault.reveal); handle('vault.abs', (p: string) => vault.abs(p))
  handle('vault.launch', async (p: string) => { const f = vault.abs(p); if (files_.RUNS.test(f)) { vault.reveal(p); throw new Error('Bu tür dosya açılınca çalışır. Güvenlik için başlatılmadı, klasörde gösterildi.') } const e = await shell.openPath(f); if (e) throw new Error(e) })
  handle('vault.search', vault.search)
  handle('chat.open', chats.view)
  handle('chat.older', chats.older)
  handle('chat.send', (p: string, t: string, k?: string[]) => chats.send(p, t, undefined, k))
  handle('chat.copy', chats.copy)
  handle('chat.assistant', chats.helper)
  handle('chat.compact', chats.compact)
  handle('chat.tab', chats.tab)
  handle('chat.stop', chats.stop)
  handle('chat.unqueue', chats.unqueue)
  handle('chat.steer', chats.steer)
  handle('chat.past', chats.past)
  handle('chat.resume', chats.resume)
  handle('chat.decide', chats.decide)
  handle('chat.set', chats.set)
  handle('chat.clear', chats.clear)
  handle('chat.back', chats.back)
  handle('chat.calm', chats.calm)
  handle('chat.laterNow', chats.laterNow)
  handle('chat.branch', chats.branch)
  handle('chat.undo', chats.revert)
  handle('chat.diff', chats.diff)
  handle('chat.list', chats.list)
  handle('chat.later', chats.later)
  handle('chat.again', chats.again)
  handle('chat.copyDiff', chats.copyDiff)
  handle('chat.unlater', chats.unlater)
  handle('agents.providers', async () => { if (providers().some((p) => !p.found)) await freshPath(); return providers() })
  handle('agents.models', (p: Provider) => models(p))
  handle('term.open', async (i: string, of: string, c: number, r: number) => (i.startsWith('sohbet:') ? resume(i, c, r) : i.startsWith('giris:') ? terms.open(i, app.getPath('home'), c, r, fullRun(accounts.login(i.slice(6)))) : i.startsWith('kur:') ? terms.open(i, app.getPath('home'), c, r, setup(i.slice(4), accounts.login('ana-' + i.slice(4)).run)) : terms.open(i, i.endsWith('.term') ? vault.termDir(of, await vault.read(i).then((t) => JSON.parse(t).dir, () => undefined).catch(() => undefined)) : vault.workdir(of), c, r, i.endsWith('.term') ? begin(i, of) : {})))
  handle('term.start', async (p: string, cmd: string) => { if (!p.endsWith('.term')) throw new Error('Terminal kartı değil'); let d = {}; try { d = JSON.parse(await vault.read(p)) } catch { /* boş dosya */ } if (cmd.trim()) steps.trust(OPEN + vault.workdir(p), cmd.trim()); vault.writeNow(p, JSON.stringify({ ...d, v: 1, start: cmd.trim() || undefined })) })
  handle('accounts.add', async (p: Provider, n: string) => { const a = accounts.add(p, n); emit({ type: 'settings', settings: getSettings() }); return a })
  const binFor = (p: Provider) => (['claude', 'codex', 'gemini'].includes(p) ? which(p) : undefined)
  handle('accounts.status', (p: Provider, a?: string) => accounts.status(p, binFor(p), a ?? ''))
  handle('accounts.logout', async (p: Provider, a?: string) => { await accounts.logout(p, binFor(p), a ?? ''); chats.renew() })
  handle('accounts.folder', told((d: string, p: Provider, a?: string) => { const all = { ...getSettings().dirAccounts }, mine = { ...all[vault.canon(d)] }; if (a === undefined) delete mine[p]; else mine[p] = a; if (Object.keys(mine).length) all[vault.canon(d)] = mine; else delete all[vault.canon(d)]; setSettings({ dirAccounts: all }); chats.renew() }))
  handle('accounts.use', told((p: Provider, a?: string) => { setSettings({ account: { ...getSettings().account, [p]: a } }); chats.renew() }))
  handle('accounts.remove', told((a: string) => { const s = getSettings(), x = s.accounts?.find((q) => q.id === a); setSettings({ accounts: s.accounts?.filter((q) => q.id !== a), account: x && s.account?.[x.provider] === a ? { ...s.account, [x.provider]: undefined } : s.account }); chats.renew() }))
  handle('servers.save', told((x: Server, v: Record<string, string>) => { servers.save(x, v); chats.renew() }))
  handle('servers.remove', told((x: string) => { servers.remove(x); chats.renew() }))
  handle('plugins.list', plugins.list)
  const bringMod = async (from: string) => { const d = plugins.copy(from); try { return await askMod(d) } finally { rmSync(d, { recursive: true, force: true }) } }
  const askMod = async (d: string) => {
    const p = plugins.read(d), r = await dialog.showMessageBox(win!, { type: 'question', buttons: ['Kur', 'Vazgeç'], defaultId: 1, cancelId: 1, title: 'Mod kur', message: plugins.list().some((q) => q.id === p.id) ? `${p.name} ${p.version}: var olan mod değişecek` : `${p.name} ${p.version}`, detail: `${plugins.about(p)}\n\nYalnız güvendiğin kişinin modunu kur.` })
    if (r.response) return null; const x = plugins.install(d); emit({ type: 'mods' }); return x
  }
  handle('plugins.install', async () => { const d = await pickFolder('Mod klasörünü seç'); return d ? bringMod(d) : null })
  handle('plugins.toggle', told(async (x: string, on: boolean) => {
    const p = plugins.list().find((q) => q.id === x); if (on && !p) throw new Error('Mod bulunamadı')
    if (on && p!.pending) { const r = await dialog.showMessageBox(win!, { type: 'question', buttons: ['İzin ver ve aç', 'Vazgeç'], defaultId: 1, cancelId: 1, title: 'Mod izinleri', message: `${p!.name} yeni izin istiyor`, detail: plugins.about(p!) }); if (r.response) return; plugins.grant(p!); emit({ type: 'mods' }) }
    const l = (getSettings().plugins ?? []).filter((q) => q !== x); setSettings({ plugins: on ? [...l, x] : l }) }))
  handle('plugins.remove', told(plugins.remove))
  handle('plugins.stuck', () => { const was = stuck; stuck = false; return was })
  handle('plugins.ready', plugins.ready); handle('plugins.add', (x: string) => { const p = plugins.add(x); emit({ type: 'mods' }); return p })
  const onMod = (x: string) => { const p = plugins.list().find((q) => q.id === x); if (!p || !(getSettings().plugins ?? []).includes(x)) throw new Error('Bu mod kapalı ya da kaldırılmış.'); if (p.pending) throw new Error('Modun yeni izinlerini Ayarlar > Modlar bölümünden onayla'); return p }
  handle('plugins.get', (x: string) => { onMod(x); return plugins.get(x) }); handle('plugins.set', (x: string, v: unknown) => { onMod(x); plugins.set(x, v) }); handle('plugins.back', (x: string) => { const p = plugins.back(x); emit({ type: 'mods' }); return p })
  handle('plugins.ask', (x: string, t: string) => { const p = onMod(x); if (!p.permissions.includes('ai.ask')) throw new Error('İzin yok: ai.ask'); return chats.answer(`mod:${x}`, p.name.replace(/[\\/:*?"<>|]/g, ' ').trim() || x, t) })
  handle('plugins.fetch', (x: string, url: string, o?: object) => { const p = onMod(x); if (!p.permissions.includes('internet')) throw new Error('İzin yok: net.fetch'); return fetchFor(p.sites, url, o) })
  // Komut izni yalnız sorma hakkı verir: her farklı komut tam metniyle, programın değil sistemin penceresinde sorulur.
  const cmdOk = new Set<string>(), cmdNo = new Map<string, number>(); let asking = false
  handle('plugins.run', async (x: string, raw: string) => {
    const p = onMod(x), cmd = String(raw ?? '').trim(), k = `${x}\n${p.rev}\n${getSettings().vault}\n${cmd}`; if (!p.permissions.includes('komut')) throw new Error('İzin yok: run')
    if (!cmd || cmd.length > 1500 || /[\p{Cc}\p{Cf}\u2028\u2029]/u.test(cmd)) throw new Error('Komut tek satır ve en çok 1500 karakter olmalı')
    if (!cmdOk.has(k)) {
      if ((cmdNo.get(x) ?? 0) >= 3) throw new Error('Bu modun komutları program yeniden açılana kadar reddediliyor'); if (asking) throw new Error('Önceki komut sorusu cevap bekliyor')
      asking = true; try {
        const r = await dialog.showMessageBox(win!, { type: 'warning', buttons: ['Bir kez çalıştır', 'Çalıştır, bu oturumda bir daha sorma', 'Reddet'], defaultId: 2, cancelId: 2, noLink: true, title: 'Mod komut çalıştırmak istiyor', message: `${p.name} şu komutu çalıştırmak istiyor`, detail: `${cmd}\n\nKlasör: ${getSettings().vault}` })
        if (r.response === 2) { cmdNo.set(x, (cmdNo.get(x) ?? 0) + 1); throw new Error('Kullanıcı izin vermedi') } if (onMod(x).rev !== p.rev) throw new Error('Mod bu sırada değişti, komut çalıştırılmadı'); if (r.response === 1) cmdOk.add(k)
      } finally { asking = false }
    }
    const r = await steps.run(getSettings().vault, cmd, '', 120e3).done; if (r.late) throw new Error('Komut iki dakikada bitmedi, durduruldu'); return { code: r.code, text: r.out }
  })
  handle('plugins.share', async (x: string) => { const t = plugins.pack(x), f = (await dialog.showSaveDialog(win!, { title: 'Modu kaydet', defaultPath: `${x}.tlkmod`, filters: [{ name: 'TLK Studio modu', extensions: ['tlkmod'] }] })).filePath; if (!f) return null; writeFileSync(f, t); return f })
  handle('plugins.open', async () => {
    const f = (await dialog.showOpenDialog(win!, { title: 'Mod dosyası seç', properties: ['openFile'], filters: [{ name: 'TLK Studio modu', extensions: ['tlkmod'] }] })).filePaths[0]; if (!f) return null
    if (statSync(f).size > 45e6) throw new Error('Mod çok büyük'); const d = plugins.unpack(readFileSync(f, 'utf8')); try { return await bringMod(d) } finally { rmSync(d, { recursive: true, force: true }) }
  })
  handle('usage.memory', () => usage.memory(alive)); handle('usage.rest', chats.quit)
  handle('plugins.sample', plugins.sample)
  handle('remote.get', remote.state)
  handle('remote.toggle', remote.toggle)
  handle('remote.renew', remote.renew); handle('remote.unpair', remote.unpair)
  handle('quick', (a: string, j?: unknown) => { if (a === 'state') return quickOk; if (a === 'open') { quickOpen(); return quickOk } const job = a === 'main' && j ? jobOf(j) : null; quick?.hide(); if (a === 'main') show(); if (job) win?.webContents.send('event', { type: 'is', job } satisfies AppEvent); return quickOk })
  handle('openWindow', (p: string) => { if (!/^https?:/.test(p) && !p.startsWith('eklenti:') && p !== 'gun:') vault.abs(p); createWindow(p) })
  handle('restart', () => { if (chats.working().length) throw new Error('Önce çalışan yapay zekâları durdur'); app.relaunch(); app.quit() })
  handle('voice.state', voice.state); handle('voice.install', voice.install); handle('voice.cancel', voice.cancel); handle('voice.remove', voice.remove); handle('voice.warm', async () => { await voice.warm() }); handle('voice.hear', voice.hear)
  handle('term.kill', terms.kill)
  ipcMain.on('term.write', (e, i, d) => isOurs(e.senderFrame) && terms.write(i, d))
  ipcMain.on('term.resize', (e, i, c, r) => isOurs(e.senderFrame) && terms.resize(i, c, r))
  handle('flow.get', flows.states)
  handle('flow.start', async (c: string, g: string, t: string, l: boolean, how?: string) => { if (how === 'add') return flows.more(c, g, t, l); if (how === 'again') await flows.stop(c, g); return flows.start(c, g, t, l) })
  handle('flow.clock', granted.clock)
  handle('flow.stop', flows.stop)
  handle('flow.pause', flows.pause)
  handle('flow.settle', flows.settle)
  handle('flow.allowed', steps.list)
  handle('openExternal', openExternal)
  for (const [k, f] of Object.entries({ list: files_.list, read: files_.read, write: files_.write, find: files_.find, changes: files_.changes, diff: files_.diff, editor: files_.editor, match: files_.match, pictures: files_.pictures, info: files_.info, where: files_.where, show: files_.show, launch: files_.launch, make: files_.make, rename: files_.rename, move: files_.move, twin: files_.twin, trash: files_.trash, bring: files_.bring })) handle('files.' + k, f as (...a: any[]) => unknown)
  handle('skills.list', skills.list); handle('skills.sources', skills.sources); handle('skills.read', skills.read); handle('skills.save', skills.save); handle('skills.remove', skills.remove)
  handle('skills.toggle', told((d: string, on: boolean) => { if (on && !skills.sources().some((s) => s.id === d)) throw new Error('Klasör bulunamadı'); const l = (getSettings().skills ?? []).filter((x) => x !== d); setSettings({ skills: on ? [...l, d] : l }) }))
  handle('skills.import', async () => skills.bringIn((await dialog.showOpenDialog(win!, { title: 'Beceri dosyalarını seç', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Beceri', extensions: ['md'] }] })).filePaths))
  handle('skills.folder', async () => { const d = await pickFolder('Beceri klasörü seç'); if (d) { setSettings({ skills: [...new Set([...(getSettings().skills ?? []), d])] }); emit({ type: 'settings', settings: getSettings() }) } return d })
  handle('usage.get', usage.get)
  handle('usage.limits', limits)
  handle('usage.load', () => usage.load(chats.working()))
  handle('customs.test', async (c: Omit<Custom, 'id'> & { id?: Provider }, key?: string) => {
    if (c.kind === 'api') { if (!web(c.url ?? '')) throw new Error('http adresi gerekli'); return probe(c.url!.trim(), key || (c.id && servers.sameSite(getSettings().customs?.find((x) => x.id === c.id)?.url, c.url) && servers.keyOf(c.id)) || undefined) }
    return tryAcp(c.command?.trim() ?? '', c.args ?? [])
  })
  /** Model yazılmadıysa servisin sohbet edebilen ilk modeli; sohbetin model listesinden değiştirilir. */
  const first = (l: string[] = []) => l.find((x) => !/embed|whisper|tts|dall|image|moderation|audio|realtime|transcri|rerank|ocr|video|veo|sora/i.test(x))
  const putCustom = async (c: Omit<Custom, 'id'> & { id?: Provider }, key?: string) => {
    const name = String(c.name ?? '').trim().slice(0, 40), cid = c.id ?? (`ozel-${newId()}` as Provider), all = getSettings().customs ?? []
    if (!name) throw new Error('Bir ad ver'); if (c.kind === 'api' ? !web(c.url ?? '') : !c.command?.trim()) throw new Error(c.kind === 'api' ? 'http adresi gerekli' : 'Komut gerekli')
    if (key) servers.setKey(cid, key); else if (c.id && !servers.sameSite(all.find((x) => x.id === cid)?.url, c.url)) servers.setKey(cid, null)
    // Biçim denenerek bulunur; adres o an kapalıysa eldeki bilgi korunur.
    const tried = c.kind === 'api' ? await probe(c.url!.trim(), servers.keyOf(cid)) : undefined, was = all.find((x) => x.id === cid), chat = tried?.ok ? tried.chat : was?.url === c.url?.trim() ? was?.chat : undefined
    setSettings({ customs: [...all.filter((x) => x.id !== cid), { id: cid, name, kind: c.kind === 'api' ? 'api' : 'acp', command: c.command?.trim(), args: c.args ?? [], url: c.url?.trim(), model: c.model?.trim() || was?.model || first(tried?.names), key: !!servers.keyOf(cid), ...(chat ? { chat: true } : {}) }] }); chats.renew()
  }
  handle('customs.save', told(putCustom))
  handle('customs.remove', told((c: Provider) => { servers.setKey(c, null); const s = getSettings(); setSettings({ customs: s.customs?.filter((x) => x.id !== c), provider: s.provider === c ? 'claude' : s.provider }); chats.renew() }))
  const got = <T extends object>(r: T) => { chats.renew(); const settings = getSettings(); emit({ type: 'settings', settings }); return { ...r, settings } }
  handle('bring.scan', bring.scan)
  bring.setUp((a) => putCustom({ name: a.name, kind: 'api', url: a.url, model: a.model }, a.key), () => got({}))
  handle('bring.take', async (p: { servers: string[]; apis: string[] }) => got(await bring.take(p)))
  handle('bring.paste', (t: string) => got(bring.paste(String(t).slice(0, 2e5))))
  handle('card.get', vault.cardGet); handle('card.set', vault.cardSet); handle('card.emit', flows.emitFrom); handle('card.fresh', fresh.info); handle('card.allow', fresh.allow); handle('card.forbid', fresh.forbid); handle('card.refresh', fresh.refresh); fresh.watch()
  handle('card.ask', async (p: string, t: string) => { await vault.read(p); if (!p.endsWith('.html')) throw new Error('Yol .html ile bitmeli'); if (!(getSettings().cards ?? []).includes(p)) throw new Error('İzin verilmedi'); return chats.answer(p, baseOf(p), t) })
  handle('card.send', async (p: string, t: string) => { const h = await chats.helper(); void chats.send(h, `[${baseOf(p)} kartından] ${t}`); return h })
  handle('workspace.export', async () => { const f = (await dialog.showSaveDialog(win!, { title: 'Çalışma alanını kaydet', defaultPath: `TLK-Studio-${new Date().toISOString().slice(0, 10)}.tlkstudio`, filters: [{ name: 'TLK Studio çalışma alanı', extensions: ['tlkstudio'] }] })).filePath; if (!f) return null; await workspace.exportAll(f); return f })
  handle('workspace.import', async () => { const f = (await dialog.showOpenDialog(win!, { title: 'Çalışma alanı seç', properties: ['openFile'], filters: [{ name: 'TLK Studio çalışma alanı', extensions: ['tlkstudio', 'atolye'] }] })).filePaths[0]; return f ? workspace.importAll(f) : null }); handle('workspace.state', workspace.state); handle('workspace.cancel', workspace.cancel)
  handle('copy', (t: string) => clipboard.writeText(String(t))); handle('copied', () => clipboard.readText())
  ipcMain.handle('picture', async (e, b: Electron.Rectangle, name: string) => {
    if (!isOurs(e.senderFrame)) throw new Error('İzin yok')
    const im = await e.sender.capturePage({ x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) })
    const f = (await dialog.showSaveDialog(win!, { title: 'Resmi kaydet', defaultPath: `${String(name).replace(/[\\/:*?"<>|]/g, ' ').slice(0, 80)}.png`, filters: [{ name: 'PNG', extensions: ['png'] }] })).filePath
    if (!f) return null; writeFileSync(f, im.toPNG()); return f
  })
  /** Yazıyı, betik çalışmayan görünmez bir pencerede kâğıda döker. */
  handle('pdf', async (name: string, html: string) => {
    const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false, partition: 'pdf' } }), tmp = join(app.getPath('temp'), `tlkstudio-${newId()}.html`)
    try {
      writeFileSync(tmp, `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>body{font:11pt/1.55 'Segoe UI',sans-serif;color:#1b1c1a}h1{font-size:20pt}h2{font-size:15pt}h1,h2,h3{break-after:avoid}pre{background:#f3f3f1;padding:9pt;border-radius:5pt;white-space:pre-wrap;overflow-wrap:anywhere}code{font:9.5pt Consolas,monospace}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4pt 7pt;text-align:left}hr{border:0;border-top:1px solid #ddd;margin:14pt 0}blockquote{margin:0;padding-left:10pt;border-left:2pt solid #ccc;color:#555}</style>${html}`)
      await w.loadFile(tmp); const b = await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { top: 0.7, bottom: 0.7, left: 0.75, right: 0.75 } })
      const out = process.env.ATOLYE_GIZLI ? join(app.getPath('userData'), 'deneme.pdf') : (await dialog.showSaveDialog(win!, { title: 'PDF kaydet', defaultPath: `${String(name).replace(/[\\/:*?"<>|]/g, ' ').slice(0, 80)}.pdf`, filters: [{ name: 'PDF', extensions: ['pdf'] }] })).filePath
      if (!out) return null; writeFileSync(out, b); return out
    } finally { w.destroy(); rmSync(tmp, { force: true }) }
  })
  /** Yalnız düğmeye basınca ya da kullanıcı açtıysa günde bir sorar; bilgisayar hakkında bilgi göndermez. */
  handle('update.check', update.check); handle('update.install', update.install); handle('update.cancel', update.cancel)
  handle('board.add', board.add); handle('board.edit', board.edit); handle('board.move', board.move); handle('board.remove', board.remove); handle('board.restore', board.restore); handle('board.copies', board.copies)
  handle('board.start', (p: string, i: string, w?: Provider) => board.start(p, i, w))
  handle('race.check', race.check); handle('race.start', race.start); handle('race.stop', race.stop); handle('race.pick', race.pick)
  handle('github.issues', github.issues); handle('github.preview', github.preview); handle('github.send', github.send)
  handle('usage.day', today.get)
  handle('web.shot', async (i: number, b: Electron.Rectangle) => { const w = webContents.fromId(i); if (!w || w.getType() !== 'webview' || !wins.has(BrowserWindow.fromWebContents(w.hostWebContents!)!)) throw new Error('Sayfa bulunamadı'); const r = { x: Math.max(0, Math.round(b.x)), y: Math.max(0, Math.round(b.y)), width: Math.max(1, Math.round(b.width)), height: Math.max(1, Math.round(b.height)) }, im = await w.capturePage(r); return vault.savePicture('', `sayfa-${Date.now()}.png`, new Uint8Array(im.toPNG()).buffer) })
  handle('web.device', (i: number, d: Device | null) => device(i, d, (w) => !!w && wins.has(w)))
  handle('web.greet', (of: string, i: number) => browse.greet(of, i, (w) => !!w && wins.has(w))); handle('web.mine', browse.mine)
  handle('external', control.external)
}
/** Açılış, tepsi ve uyanık kalma ayarlarını uygular. */
let tray: Tray | null = null, block = -1
const awake = () => { const a = getSettings().awake ?? 'off', on = a === 'on' || (a === 'work' && chats.working().length > 0); if (on && block < 0) block = powerSaveBlocker.start('prevent-app-suspension'); if (!on && block >= 0) { powerSaveBlocker.stop(block); block = -1 } }
/** Ana pencereyi odağı almadan görünür yapar; zaten görünüyorsa dokunmaz. */
const peek = () => { if (!win || win.isDestroyed() || (win.isVisible() && !win.isMinimized())) return; const max = win.isMaximized(); win.showInactive(); if (process.env.ATOLYE_GIZLI) return; if (win.isMinimized()) win.restore(); if (max && !win.isMaximized()) win.maximize() }
const show = () => { if (!win) return createWindow(); if (process.env.ATOLYE_GIZLI) return peek(); if (win.isMinimized()) win.restore(); win.show(); win.focus() }
const apply = (p: Partial<Settings>) => {
  if ('quickKey' in p) quickKey()
  if ('webIn' in p || 'webMine' in p || 'studio' in p || 'pc' in p) { chats.renew(); if (p.webMine === false) browse.hangUp() }
  if ('autostart' in p && app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!p.autostart })
  if ('tray' in p) { if (p.tray && !tray) { tray = new Tray(trayIcon()); tray.setToolTip('TLK Studio'); tray.on('click', show); tray.setContextMenu(Menu.buildFromTemplate([{ label: 'TLK Studio’yu göster', click: show }, { label: 'Çıkış', click: () => { quitting = false; leave = true; win?.close() } }])) } else if (!p.tray) { tray?.destroy(); tray = null } }
  if ('awake' in p) awake()
}
let leave = false
const seen = new Set<string>(), ran = new Set<string>()
/** Windows bildirimi. Gizli denemede kullanıcının ekranına bir şey düşmez. */
const tell = (title: string, body: string, path: string, silent: boolean) => { if (process.env.ATOLYE_GIZLI) return; const n = new Notification({ title, body, silent, icon: join(here, '../../resources/icon.png') }); n.on('click', () => { show(); emit({ type: 'goto', path }) }); n.show() }
const waits = () => onLocal((e) => {
  // Yapay zekâ ekranda bir şey açtıysa pencere tepside ya da küçültülmüş kalmaz. Kapatma işleri pencereyi getirmez.
  if ((e.type === 'ekran' && !['sekme_kapat', 'tek_ekran'].includes(e.is) && e.what !== 'kapat') || (e.type === 'goto' && !e.near)) peek()
  if (e.type === 'flow' || (e.type === 'chat' && e.patch.meta?.status)) void dot(e.type === 'chat' && e.patch.meta?.status === 'done')
  if (e.type === 'flow') { const k = e.state.key, was = ran.has(k); if (e.state.running) ran.add(k); else if (was && !e.state.pending.length && !e.state.paused) { ran.delete(k); if (!BrowserWindow.getFocusedWindow() && getSettings().notify && getSettings().events?.flow !== false && e.state.log[0]?.text !== 'Durduruldu') { tell('Akış bitti', baseOf(e.state.canvas), e.state.canvas, true) } } }
  if (e.type === 'chat' && e.patch.meta?.status) awake()
  const p = e.type === 'flow' ? e.state.pending[0] : undefined
  if (e.type !== 'flow' || !p || seen.has(p.id) || BrowserWindow.getFocusedWindow() || !getSettings().notify) return
  seen.add(p.id); tell('Akış seni bekliyor', p.why, e.state.canvas, false)
})
const notices = () => onLocal((e) => {
  if (e.type !== 'chat' || !e.patch.meta?.status || BrowserWindow.getFocusedWindow() || !getSettings().notify || getSettings().events?.[e.patch.meta.status as 'needs'] === false) return
  const full = e.patch.meta.status === 'error' && e.patch.meta.limited
  if (full && getSettings().events?.limit === false) return
  if (e.patch.meta.status === 'done' && flows.owns(e.patch.path)) return
  const body = full ? 'Kullanım hakkı doldu, sürdürme seçeneklerine bak' : { needs: 'Senden cevap bekliyor', done: 'İşini bitirdi', error: 'Durdu, bakman gerekiyor' }[e.patch.meta.status as 'needs']
  if (!body) return
  tell(baseOf(e.patch.path), body, e.patch.path, true)
  if (e.patch.meta.status === 'needs') win?.flashFrame(true)
})

if (only) {
  // Paketsiz çalışma ayrı kimlik alır: Windows aynı kimlikle “Electron” kısayolu açıp bildirimlerde o adı gösteriyordu.
  app.setAppUserModelId(app.isPackaged ? 'com.talkdedsec.tlkstudio' : process.execPath)
  // İçteki tarayıcı sitelere sıradan bir tarayıcı gibi görünür; altyapının ve programın adı gitmez.
  app.userAgentFallback = app.userAgentFallback.replace(/ (?!Mozilla|AppleWebKit|Chrome|Safari)[^\s()/]+\/\S+(?= )/g, '')
  // Paketli programda altyapının hazır menüsü ve kısayolları (yenileme, geliştirici araçları) yok.
  // Mac'te kopyala, yapıştır ve çık kısayolları menüden gelir; menü kaldırılırsa çalışmazlar.
  if (process.platform === 'darwin') Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { label: 'Pencere', submenu: [{ role: 'minimize' }, { role: 'zoom' }, { role: 'front' }] }]))
  else if (app.isPackaged) Menu.setApplicationMenu(null)
  // Beklenmeyen hata: teknik pencere yerine kendi iletimiz, ayrıntı kayda geçer.
  let told = 0
  process.on('uncaughtException', (e) => { note(`hata ${e?.stack ?? e}`); if (Date.now() - told < 60000 || process.env.ATOLYE_GIZLI) return; told = Date.now(); void dialog.showMessageBox({ type: 'warning', title: 'TLK Studio', message: 'Beklenmeyen bir sorun oldu', detail: `Program çalışmayı sürdürüyor. Bir şey takılırsa kapatıp yeniden aç.\n\n${String(e?.message ?? e).slice(0, 300)}`, buttons: ['Tamam'] }) })
  // Kapanırken yeniden açılmak istenirse istek kaybolmaz: çıkış bitince program yeniden başlar.
  let again = false
  app.on('second-instance', () => { if (win && !quitting) return show(); if (!again) { again = true; app.relaunch() } })
  /** İzin kaydı ilk kez tutulurken eldeki kasanın ayarları olduğu gibi kabul edilir. */
  const adopt = async () => { granted.begin(); for (const [p, d] of await chats.docsAt()) granted.note(p, d); for (const c of await vault.canvases()) try { for (const g of vault.canvasAt(c).nodes) if (g.atolye?.flow?.every) granted.clock(c, g.id, g.atolye.flow.every, g.atolye.flow.input) } catch { /* bozuk tuval */ } }
  void app.whenReady().then(async () => {
    nativeTheme.themeSource = getSettings().theme
    if (process.platform !== 'win32') await freshPath()
    session.defaultSession.setPermissionRequestHandler((w, p, cb, d) => cb(((p === 'pointerLock' || p === 'fullscreen') && d.requestingUrl.startsWith('kart:')) || (p === 'fullscreen' || (p === 'media' && 'mediaTypes' in d && d.mediaTypes?.join() === 'audio')) && d.isMainFrame && [...wins].some((x) => !x.isDestroyed() && x.webContents === w)))
    session.fromPartition('persist:web').setPermissionRequestHandler((_w, p, cb) => cb(p === 'fullscreen'))
    // Kasa takılı olmayan bir diskteyse program kapanmaz: yeniden denenir ya da başka klasör seçilir.
    for (;;) try { mkdirSync(getSettings().vault, { recursive: true }); vault.openVault(); await vault.seed(); break } catch (e) {
      note(`Kasa açılamadı ${e}`); if (process.env.ATOLYE_GIZLI) throw e
      const r = dialog.showMessageBoxSync({ type: 'warning', title: 'TLK Studio', message: 'Kasa klasörü açılamadı.', detail: `${getSettings().vault}\n\nHarici diskteyse diski takıp yeniden dene. Dosyaların silinmedi.`, buttons: ['Yeniden dene', 'Başka klasör seç…', 'Kapat'], defaultId: 0, cancelId: 2 })
      if (r === 2) return app.exit(0)
      if (r === 1) { const t = dialog.showOpenDialogSync({ title: 'Kasa klasörünü seç', properties: ['openDirectory', 'createDirectory'] })?.[0]; if (t) setSettings({ vault: t, tabs: [], active: undefined, split: undefined, views: {}, cards: [] }) }
    }
    if (granted.first()) await adopt()
    files(); wire(); waits(); notices(); createWindow(); remote.boot(); apply(getSettings()); quickKey(); control.setApplied((p) => apply(p)); await control.boot()
    await chats.list(); if (!usage.seeded()) usage.seed(await chats.docs()); setInterval(chats.trim, 30000); setInterval(() => usage.sample(), 1000); setInterval(() => browse.tidy(chats.working()), 60000); chats.tick(); setInterval(() => chats.tick(), 5000); flows.restore(); board.boot(); update.tidy(); void dot(); void flows.tick(); setInterval(() => void flows.tick().catch((e) => console.error('akış zamanı', e)), 20000)
  }).catch((e) => { dialog.showErrorBox('TLK Studio açılamadı', String(e?.message ?? e)); app.exit(1) })
  app.on('activate', () => { if (win) show() })
  app.on('window-all-closed', () => app.quit())
  app.on('child-process-gone', (_e, d) => { if (d.reason !== 'clean-exit' && d.reason !== 'killed') note(`${d.type} ${d.reason} ${d.exitCode}`) })
  app.on('before-quit', () => { quitting = true })
  app.on('will-quit', () => { if (app.isReady()) globalShortcut.unregisterAll(); workspace.drop(); remote.close(); control.close(); flows.flush(true); chats.closeAll(); far.closeAll(); terms.killAll(); closeCodex(); closeBridge(); voice.cancel(); voice.close() })
}
