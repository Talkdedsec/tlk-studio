import { BrowserWindow } from 'electron'
import type { AppEvent } from '@shared/types'
type L = (e: AppEvent) => void
const local = new Set<L>()
export const onLocal = (l: L) => void local.add(l)
export const emit = (e: AppEvent) => {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed() && !w.webContents.isOffscreen()) w.webContents.send('event', e)
  for (const l of local) l(e)
}
