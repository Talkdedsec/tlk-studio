import { auth } from '../bridge'
import type { Builtin, Custom, ModelInfo, Provider, ProviderInfo } from '@shared/types'
import { type Agent, type AgentOpts, type Emit, custom, find, which } from './base'
import { keyOf } from '../servers'
import { claude, claudeModels } from './claude'
import { codex, codexModels } from './codex'
import { acp, acpModels } from './acp'
import { root } from '../vault'
import { getSettings } from '../settings'

const make: Record<Builtin, (o: AgentOpts, e: Emit) => Agent> = { claude, codex, gemini: acp('gemini'), copilot: acp('copilot'), opencode: acp('opencode') }
export const maker = (p: Provider) => { const c = custom(p); return c ? (c.kind === 'api' ? codex : acp(p)) : make[p as Builtin] }
export const known = (p: string) => p in make || !!custom(p as Provider)
const NAMES: Record<Builtin, string> = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini', copilot: 'Copilot', opencode: 'OpenCode' }
const WIN: Record<Builtin, string> = { claude: 'winget install Anthropic.ClaudeCode', codex: 'winget install OpenAI.Codex', gemini: 'winget install Google.AntigravityCLI', copilot: 'winget install GitHub.Copilot', opencode: 'npm install -g opencode-ai' }
/** Mac ve Linux: her firmanın kendi kurulum satırı. */
const UNIX: Record<Builtin, string> = { claude: 'curl -fsSL https://claude.ai/install.sh | bash', codex: 'curl -fsSL https://chatgpt.com/codex/install.sh | sh', gemini: 'curl -fsSL https://antigravity.google/cli/install.sh | bash', copilot: 'curl -fsSL https://gh.io/copilot-install | bash', opencode: 'curl -fsSL https://opencode.ai/install | bash' }
const HINT = process.platform === 'win32' ? WIN : UNIX
export const providers = (): ProviderInfo[] => [...(Object.keys(NAMES) as Builtin[]).map((id) => ({ id, name: NAMES[id], found: !!which(id), path: which(id), hint: HINT[id] })), ...(getSettings().customs ?? []).map((c) => ({ id: c.id, name: c.name, found: !!which(c.id), path: c.url ?? which(c.id), hint: c.command ?? '' }))]
const FRESH = "$env:Path += ';' + [Environment]::GetEnvironmentVariable('Path','User') + ';' + [Environment]::GetEnvironmentVariable('Path','Machine')"
/** Kurulum penceresinde çalışacak satır: kurar, yeni Path'i okur, giriş ekranını açar. Yalnız hazır listedekiler; kullanıcının eklediği program buradan çalıştırılmaz.
 *  npm ile kurulanda .cmd adı kullanılır: temiz Windows, PowerShell'in .ps1 dosyalarını çalıştırmasına izin vermez. */
export const setup = (p: string, login: string, win = process.platform === 'win32') => {
  const l = win ? WIN : UNIX, h = Object.hasOwn(l, p) ? l[p as Builtin] : undefined; if (!h) throw new Error('Bu program buradan kurulamaz')
  if (!win) return { env: {}, run: `${h} && export PATH="$HOME/.local/bin:$HOME/.opencode/bin:/opt/homebrew/bin:/usr/local/bin:$PATH" && ${login}` }
  const npm = h.startsWith('npm '), need = npm ? `if (!(Get-Command npm.cmd -ErrorAction SilentlyContinue)) { winget install OpenJS.NodeJS.LTS; ${FRESH} }; ` : ''
  return { env: {}, run: `${need}${npm ? h.replace('npm ', 'npm.cmd ') : h}; ${FRESH}; ${npm ? login.replace(/^(\w+)/, '$1.cmd') : login}` }
}
/** Giriş satırındaki programı bulunan tam yoluyla açar (aynı .ps1 engeli için). */
export const fullRun = <T extends { run: string }>(l: T): T => { const [b, ...rest] = l.run.split(' '), f = process.platform === 'win32' ? find(b) : undefined; return f ? { ...l, run: [`& '${f.replace(/'/g, "''")}'`, ...rest].join(' ') } : l }
const E = ['low', 'medium', 'high', 'xhigh', 'max']
export const models = async (p: Provider): Promise<ModelInfo[]> => {
  if (p === 'claude') { const l = which(p) ? await claudeModels().catch(() => []) : []; if (l.length) return l; return [{ id: 'opus', name: 'Opus', efforts: E }, { id: 'sonnet', name: 'Sonnet', efforts: E }, { id: 'haiku', name: 'Haiku' }, { id: 'fable', name: 'Fable', efforts: E }] }
  if (!which(p)) return []
  const c = custom(p); if (c?.kind === 'api') return apiModels(c)
  return p === 'codex' ? codexModels() : acpModels(p, root())
}
/** Hazır adresin model listesi; liste vermeyen adreste yalnız yazılan model görünür. */
const apiModels = async (c: Custom): Promise<ModelInfo[]> => {
  const own = c.model ? [{ id: c.model, name: c.model }] : []
  try { const k = keyOf(c.id), r = await fetch(c.url!.replace(/\/$/, '') + '/models', { headers: auth(c.url!, k), signal: AbortSignal.timeout(6000) }), d = (await r.json()).data as { id: string }[]; return [...own, ...d.filter((x) => x.id !== c.model).slice(0, 400).map((x) => ({ id: x.id, name: x.id }))] } catch { return own }
}
