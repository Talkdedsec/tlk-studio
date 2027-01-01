import { app } from 'electron'
import { join } from 'path'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import type { Settings } from '@shared/types'
import { BESIDE, pack, unpack } from './portable'
const file = () => join(app.getPath('userData'), 'settings.json')
// Önceki adla açılmış çalışma klasörü varsa o kullanılır; aynı adlı başka bir klasöre dokunulmaz.
const home = () => { if (BESIDE) return join(BESIDE, 'Vault'); const d = app.getPath('documents'), old = join(d, 'Atölye'); return existsSync(join(old, '.atolye')) ? old : join(d, 'TLK Studio') }
let cur: Settings | null = null
export const getSettings = (): Settings => {
  if (cur) return cur
  const base: Settings = {
    vault: process.env.ATOLYE_VAULT || home(), theme: 'dark', accent: '#B6FF00', scale: 1, grid: 'dots', dim: 0.35,
    provider: 'claude', permission: 'edits', models: {}, instructions: '', notify: true, sidebar: 250, tabs: [], views: {}
  }
  try { cur = { ...base, ...JSON.parse(readFileSync(file(), 'utf8')) } } catch { cur = base }
  cur!.vault = unpack(cur!.vault)
  if (process.env.ATOLYE_VAULT) cur!.vault = process.env.ATOLYE_VAULT
  return cur!
}
export const setSettings = (p: Partial<Settings>) => {
  cur = { ...getSettings(), ...p }
  mkdirSync(app.getPath('userData'), { recursive: true })
  writeFileSync(file() + '.tmp', JSON.stringify({ ...cur, vault: pack(cur.vault) }, null, 2))
  renameSync(file() + '.tmp', file())
  return cur
}
