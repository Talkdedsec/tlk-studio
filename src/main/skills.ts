import { app, shell } from 'electron'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'fs'
import { homedir } from 'os'
import { basename, dirname, join } from 'path'
import type { Skill } from '@shared/types'
import { getSettings } from './settings'
// Beceri: bir iletiyle birlikte giden hazır talimat. Başka programların klasörleri açılana kadar okunmaz, hiç değiştirilmez.
const mine = () => { const d = join(app.getPath('userData'), 'beceriler'); mkdirSync(d, { recursive: true }); return d }
/** Beceri klasörleri ile tek dosyalık hazır komut klasörleri (md: her .md dosyası bir beceri). */
const KNOWN: [string, string][] = [['Claude Code', '.claude/skills'], ['Claude Code komutları', '.claude/commands'], ['Claude Code eklentileri', '.claude/plugins'], ['Codex komutları', '.codex/prompts'], ['Ortak beceriler', '.agents/skills'], ['Codex', '.codex/skills'], ['OpenCode', '.config/opencode/skills'], ['Copilot', '.copilot/skills'], ['Gemini', '.gemini/skills']]
const slug = (n: string) => n.trim().toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 50)
const FLAT = ['.claude/commands', '.codex/prompts'], flat = (dir: string) => dir === mine() || FLAT.some((x) => dir === join(homedir(), x))
/** Claude Code eklentileri becerilerini kendi klasörlerinde taşır; yerlerini kayıt dosyası söyler. */
const addons = (): string[] => { try { return [...new Set(Object.values(JSON.parse(readFileSync(join(homedir(), '.claude', 'plugins', 'installed_plugins.json'), 'utf8')).plugins as Record<string, { installPath?: string }[]>).flatMap((l) => l.map((x) => x.installPath && join(x.installPath, 'skills'))).filter((x): x is string => !!x))] } catch { return [] } }
const scan = (dir: string): { file: string; name: string; description: string }[] => {
  if (dir === join(homedir(), '.claude/plugins')) return addons().flatMap((d) => scan(d))
  try {
    return readdirSync(dir).slice(0, 500).flatMap((n) => {
      const f = join(dir, n), file = n.endsWith('.md') && flat(dir) ? f : join(f, 'SKILL.md')
      if (!existsSync(file) || statSync(file).size > 400e3) return []
      const t = readFileSync(file, 'utf8'), h = /^---\r?\n([\s\S]*?)\r?\n---/.exec(t)?.[1] ?? '', v = (k: string) => new RegExp(`^${k}:\\s*(.*)$`, 'm').exec(h)?.[1].trim().replace(/^["']|["']$/g, '') ?? ''
      return [{ file, name: slug(v('name') || basename(n, '.md')), description: v('description').slice(0, 200) }]
    })
  } catch { return [] }
}
const dirs = () => [...KNOWN.map(([name, d]) => ({ id: d, name, dir: join(homedir(), d) })), ...(getSettings().skills ?? []).filter((x) => !KNOWN.some(([, d]) => d === x)).map((d) => ({ id: d, name: basename(d), dir: d }))]
const all = () => { const on = getSettings().skills ?? [], seen = new Set<string>(); return [{ name: 'TLK Studio', dir: mine() }, ...dirs().filter((d) => on.includes(d.id))].flatMap((d) => scan(d.dir).map((s) => ({ ...s, source: d.name }))).filter((s) => !seen.has(s.name) && seen.add(s.name)) }
export const list = (): Skill[] => all().map((s) => ({ id: s.name, name: s.name, description: s.description, source: s.source }))
export const sources = () => dirs().filter((d) => existsSync(d.dir)).map((d) => ({ id: d.id, name: d.name, count: scan(d.dir).length }))
const get = (id: string) => { const s = all().find((x) => x.name === id); if (!s) throw new Error(`${id} becerisi bulunamadı`); return s }
export const has = (n: string) => existsSync(join(mine(), slug(n) + '.md')) || all().some((s) => s.name === slug(n))
export const read = (id: string) => readFileSync(get(id).file, 'utf8')
export const attach = (id: string) => { const s = get(id); return `<beceri ad="${s.name}"${s.source === 'TLK Studio' ? '' : ` klasor="${dirname(s.file)}"`}>\n${readFileSync(s.file, 'utf8').replace(/^---[\s\S]*?\n---\r?\n/, '').trim()}\n</beceri>` }
export const save = (name: string, text: string) => { const n = slug(name); if (!n || !text.trim()) throw new Error('Ad ve talimat gerekli'); const body = /^---/.test(text) ? text : `---\nname: ${n}\ndescription: ${text.trim().split('\n')[0].slice(0, 120)}\n---\n\n${text.trim()}\n`; writeFileSync(join(mine(), n + '.md'), body) }
export const remove = async (id: string) => { const s = get(id); if (s.source !== 'TLK Studio') throw new Error('Bu beceri başka bir programın; buradan silinmez'); await shell.trashItem(s.file.endsWith('SKILL.md') ? dirname(s.file) : s.file) }
export const bringIn = (files: string[]) => { let n = 0; for (const f of files) { const name = slug(basename(f) === 'SKILL.md' ? basename(dirname(f)) : basename(f, '.md')), to = join(mine(), name + '.md'); if (name && !existsSync(to)) { copyFileSync(f, to); n++ } } return n }
