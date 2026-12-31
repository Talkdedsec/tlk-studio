import { createReadStream, existsSync, promises as fs } from 'fs'
import { createInterface } from 'readline'
import { homedir } from 'os'
import { join } from 'path'
import type { Past } from '@shared/types'
import { envOf } from './accounts'
// Claude Code konuşmalarını kendi klasöründe, çalışma klasörünün adıyla saklar. Yalnız okunur.
const dirOf = (cwd: string) => join(envOf('claude').CLAUDE_CONFIG_DIR ?? process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'))
const textOf = (m: any): string => { const c = m?.message?.content; return typeof c === 'string' ? c : Array.isArray(c) ? c.filter((x: any) => x.type === 'text').map((x: any) => x.text).join('\n') : '' }
export const clean = (s: string) => s.replace(/<([\w-]+)>[\s\S]*?<\/\1>/g, '').trim()
const each = async (f: string, on: (m: any) => boolean | void) => {
  const input = createReadStream(f, 'utf8'), rl = createInterface({ input, crlfDelay: Infinity })
  try { for await (const l of rl) { let m; try { m = JSON.parse(l) } catch { continue } if (on(m) === false) break } } finally { rl.close(); input.destroy() }
}
export const claudePast = async (cwd: string): Promise<Past[]> => {
  const d = dirOf(cwd); if (!existsSync(d)) return []
  const files = (await Promise.all((await fs.readdir(d)).filter((x) => /^[\w-]+\.jsonl$/.test(x)).map(async (x) => ({ id: x.slice(0, -6), f: join(d, x), ts: (await fs.stat(join(d, x))).mtimeMs })))).sort((a, b) => b.ts - a.ts).slice(0, 40)
  return (await Promise.all(files.map(async ({ id, f, ts }): Promise<Past | null> => {
    let title = '', n = 0
    await each(f, (m) => { if (++n > 200) return false; if (m.type === 'user' && !m.isSidechain && !m.isMeta) title = clean(textOf(m)).split('\n')[0].slice(0, 120); return title ? false : undefined })
    return title ? { provider: 'claude', id, title, ts } : null
  }))).filter((x) => x !== null)
}
export const claudeRead = async (cwd: string, id: string) => {
  if (!/^[\w-]+$/.test(id)) throw new Error('Konuşma bulunamadı')
  const out: { me: boolean; text: string }[] = []
  await each(join(dirOf(cwd), id + '.jsonl'), (m) => { if ((m.type !== 'user' && m.type !== 'assistant') || m.isSidechain || m.isMeta) return; const text = textOf(m).trim(); if (text) out.push({ me: m.type === 'user', text }) })
  return out
}
