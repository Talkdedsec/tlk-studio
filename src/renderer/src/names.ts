import type { Provider } from '@shared/types'
import { get } from './store'
const NAMES: Record<string, string> = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini', copilot: 'Copilot', opencode: 'OpenCode' }
const TO: Record<string, string> = { claude: 'Claude’a', codex: 'Codex’e', gemini: 'Gemini’ye', copilot: 'Copilot’a', opencode: 'OpenCode’a' }
export const nameOf = (p: Provider) => NAMES[p] ?? get().settings.customs?.find((c) => c.id === p)?.name ?? 'Kaldırılmış yapay zekâ'
export const askTo = (p: Provider) => (TO[p] ? `${TO[p]} yaz` : `İleti yaz (${nameOf(p)})`)
