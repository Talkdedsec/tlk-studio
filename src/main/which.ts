import { existsSync } from 'fs'
import { delimiter, isAbsolute, join } from 'path'
export const which = (n: string) => { for (const d of (process.env.PATH ?? '').split(delimiter)) if (d && isAbsolute(d) && existsSync(join(d, n))) return join(d, n) }
/** Windows, adı verilen programı önce çalışılan klasörde arar; projeye konmuş sahte bir git.exe açılmasın diye hep PATH'teki tam yol kullanılır. */
export const tool = (n: string) => { if (process.platform !== 'win32') return n; return which(`${n}.exe`) ?? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', `${n}.exe`) }
