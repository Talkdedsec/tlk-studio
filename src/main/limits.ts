import { claudeLimits } from './agents/claude'
import { codexLimits } from './agents/codex'
import { providers } from './agents'
import * as accounts from './accounts'
/** Yapay zekâların bildirdiği kalan kullanım hakkı. */
export const limits = async () => [...(providers().find((p) => p.id === 'codex')?.found ? await codexLimits().catch(() => []) : []), ...claudeLimits(accounts.current('claude'))]
