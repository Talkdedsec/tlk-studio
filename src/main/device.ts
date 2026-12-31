/** Tarayıcı kartında telefon ve tablet görünümü. */
import { BrowserWindow, webContents } from 'electron'
import type { Device } from '@shared/types'
const on = new Set<number>()
export const device = async (id: number, d: Device | null, ours: (w: BrowserWindow | null) => boolean) => {
  const w = webContents.fromId(id); if (!w || w.getType() !== 'webview' || !ours(BrowserWindow.fromWebContents(w.hostWebContents!))) throw new Error('Sayfa bulunamadı')
  const b = w.debugger, send = (m: string, p: object = {}) => b.sendCommand(m, p)
  if (!d) { if (!on.delete(id)) return; if (b.isAttached()) { for (const [m, p] of [['Emulation.clearDeviceMetricsOverride', {}], ['Emulation.setTouchEmulationEnabled', { enabled: false }], ['Emulation.setUserAgentOverride', { userAgent: '' }]] as const) await send(m, p).catch(() => {}); b.detach() } return w.reload() }
  const n = (v: number, a: number, z: number) => { if (!Number.isFinite(v) || v < a || v > z) throw new Error('Geçersiz ekran boyutu'); return v }
  if (!b.isAttached()) { b.attach('1.3'); w.once('destroyed', () => on.delete(id)) }
  await send('Emulation.setDeviceMetricsOverride', { width: n(d.w, 200, 2000), height: n(d.h, 200, 2000), deviceScaleFactor: n(d.dpr, 1, 4), mobile: true, scale: n(d.scale, 0.05, 2), screenWidth: d.w, screenHeight: d.h, screenOrientation: d.w > d.h ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } })
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }) // setEmitTouchEventsForMouse kullanılmaz: bütün pencerenin tıklamalarını yutuyor.
  await send('Emulation.setUserAgentOverride', { userAgent: d.ios ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' : `Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome.split('.')[0]}.0.0.0 Mobile Safari/537.36` })
  if (!on.has(id) || d.fresh) { on.add(id); w.reload() }
}
