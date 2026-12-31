import { app } from 'electron'
import { execFile } from 'child_process'
import { mkdirSync } from 'fs'
import { join } from 'path'
import type { Provider } from '@shared/types'
import { id } from '@shared/canvas'
import { getSettings, setSettings } from './settings'
// Her hesap, ajan programının kendi giriş klasörüdür. TLK Studio içindekini okumaz; yalnız programa hangi klasörü kullanacağını söyler.
const VAR: Partial<Record<Provider, string>> = { claude: 'CLAUDE_CONFIG_DIR', codex: 'CODEX_HOME' }
const LOGIN: Partial<Record<Provider, string>> = { claude: 'claude auth login', codex: 'codex login', gemini: 'agy login', copilot: 'copilot login', opencode: 'opencode auth login' }
const LOGOUT: Partial<Record<Provider, string[]>> = { claude: ['auth', 'logout'], codex: ['logout'], gemini: ['logout'] }
const safe = (a: string) => { if (!/^[a-z0-9]{4,40}$/.test(a)) throw new Error('Hesap bulunamadı'); return a }
export const current = (p: Provider) => { const s = getSettings(), a = s.account?.[p]; return a && s.accounts?.some((x) => x.id === a && x.provider === p) ? a : undefined }
export const envOf = (p: Provider, account = current(p)): Record<string, string> => (account && VAR[p] ? { [VAR[p]!]: join(app.getPath('userData'), 'hesaplar', safe(account)) } : {})
export const add = (p: Provider, name: string) => {
  if (!VAR[p]) throw new Error('Bu yapay zekâ tek hesapla çalışır')
  const a = { id: id(), provider: p, name: name.trim().slice(0, 40) || 'Hesap' }
  mkdirSync(join(app.getPath('userData'), 'hesaplar', a.id), { recursive: true })
  setSettings({ accounts: [...(getSettings().accounts ?? []), a] }); return a.id
}
/** Sohbetin hesabı: kendi seçimi, yoksa en yakın klasörün seçimi, yoksa genel seçim. '' ana hesaptır. */
export const accountFor = (p: Provider, path: string, own?: string): string => {
  const s = getSettings(), ok = (a?: string) => a === '' || (!!a && !!s.accounts?.some((x) => x.id === a && x.provider === p)); if (ok(own)) return own!
  for (let d = path.split('/').slice(0, -1); d.length; d = d.slice(0, -1)) { const a = s.dirAccounts?.[d.join('/')]?.[p]; if (ok(a)) return a! }
  return current(p) ?? ''
}
export const moved = (from: string, to: string) => { const d = getSettings().dirAccounts; if (d && Object.keys(d).some((k) => k === from || k.startsWith(from + '/'))) setSettings({ dirAccounts: Object.fromEntries(Object.entries(d).map(([k, v]) => [k === from || k.startsWith(from + '/') ? to + k.slice(from.length) : k, v])) }) }
const ask = (bin: string, args: string[], env: Record<string, string>) => new Promise<{ ok: boolean; out: string }>((ok) => execFile(bin, args, { env: { ...process.env, ...env }, windowsHide: true, timeout: 15000, shell: /\.(cmd|bat)$/i.test(bin) }, (e, a, b) => ok({ ok: !e, out: `${a}${b}` })))
/** Giriş durumunu programın kendisine sorar; giriş dosyaları okunmaz. */
export const status = async (p: Provider, bin: string | undefined, account = ''): Promise<{ in: boolean; plan?: string } | null> => {
  if (!bin || (p !== 'claude' && p !== 'codex')) return null
  const r = await ask(/\s/.test(bin) && /\.(cmd|bat)$/i.test(bin) ? `"${bin}"` : bin, p === 'claude' ? ['auth', 'status'] : ['login', 'status'], envOf(p, account))
  if (p === 'claude') { try { const d = JSON.parse(r.out); return { in: !!d.loggedIn, plan: d.subscriptionType ? String(d.subscriptionType).slice(0, 20) : undefined } } catch { return null } }
  return /not logged in/i.test(r.out) ? { in: false } : /logged in/i.test(r.out) ? { in: true, plan: /ChatGPT/.test(r.out) ? 'ChatGPT' : /api key/i.test(r.out) ? 'API anahtarı' : undefined } : null
}
export const logout = async (p: Provider, bin: string | undefined, account = '') => { const a = LOGOUT[p]; if (!a || !bin) throw new Error('Çıkışı programın kendi ekranından yapabilirsin'); const r = await ask(/\s/.test(bin) && /\.(cmd|bat)$/i.test(bin) ? `"${bin}"` : bin, a, envOf(p, account)); if (!r.ok) throw new Error(r.out.trim().split('\n')[0].slice(0, 200) || 'Çıkış yapılamadı') }
export const login = (account: string) => { const main = /^ana-(\w+)$/.exec(account)?.[1] as Provider | undefined; if (main && LOGIN[main]) return { env: {}, run: LOGIN[main]! }
  const a = getSettings().accounts?.find((x) => x.id === account); if (!a) throw new Error('Hesap bulunamadı'); return { env: envOf(a.provider, a.id), run: LOGIN[a.provider]! } }
