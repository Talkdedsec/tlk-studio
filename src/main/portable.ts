import { app } from 'electron'
import { accessSync, constants, existsSync } from 'fs'
import { dirname, isAbsolute, join, relative, sep } from 'path'
/** Taşınabilir sürümün kendi klasörü: programın yanında portable.txt durur. Değilse boş. */
export const PORTABLE = app?.isPackaged && process.platform === 'win32' && existsSync(join(dirname(app.getPath('exe')), 'portable.txt')) ? dirname(app.getPath('exe')) : ''
/** Klasöre yazılamıyorsa (salt okunur disk) veri kullanıcı klasöründe kalır. */
export const BESIDE = PORTABLE && (() => { try { accessSync(PORTABLE, constants.W_OK); return true } catch { return false } })() ? PORTABLE : ''
/** Programın klasöründeki yol göreli saklanır; USB'nin sürücü harfi değişince de bulunur. */
export const pack = (p: string, root = BESIDE) => { if (!root) return p; const r = relative(root, p); return r && !isAbsolute(r) && r !== '..' && !r.startsWith('..' + sep) ? './' + r.replaceAll('\\', '/') : p }
export const unpack = (p: string, root = BESIDE) => (root && p.startsWith('./') ? join(root, p.slice(2)) : p)
