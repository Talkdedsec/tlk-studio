import { randomBytes } from 'crypto'
import { chmodSync, renameSync, rmSync, statSync, writeFileSync } from 'fs'
/** Yolu karşılaştırmaya hazırlar. Linux'ta Proje ile proje ayrı klasörlerdir, Windows ve Mac'te aynı. */
export const low = (p: string) => (process.platform === 'linux' ? p : p.toLowerCase())
/** Önce yan dosyaya yazar, sonra yerine koyar: disk dolarsa ya da program kapanırsa eski hali kalır. */
export const put = (f: string, data: string | Uint8Array) => {
  const t = `${f}.${randomBytes(4).toString('hex')}.yeni`
  try { writeFileSync(t, data) } catch (e) { rmSync(t, { force: true }); throw e }
  if (process.platform !== 'win32') try { chmodSync(t, statSync(f).mode) } catch { /* yeni dosya */ }
  try { renameSync(t, f) } catch { try { writeFileSync(f, data) } finally { rmSync(t, { force: true }) } } // dosya o an açıksa üstüne taşınamaz
}
