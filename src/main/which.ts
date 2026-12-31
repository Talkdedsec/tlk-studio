import { existsSync } from 'fs'
import { delimiter, join } from 'path'
export const which = (n: string) => { for (const d of (process.env.PATH ?? '').split(delimiter)) if (d && existsSync(join(d, n))) return join(d, n) }
