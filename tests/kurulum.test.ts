import { expect, test } from 'vitest'
import { explain } from '../src/main/place'
import { pathsOf } from '../src/main/fullpath'
const P = { host: 'ben@sunucu', path: '/srv/yok' }
test('uzak bağlantı hataları ne yapılacağını söyler', () => {
  expect(explain(P, 'ssh: connect to host sunucu port 22: Connection refused')).toMatch(/^Sunucuya bağlanılamadı: .*refused$/)
  expect(explain(P, 'ben@sunucu: Permission denied (publickey).')).toContain('anahtarıyla')
  expect(explain(P, 'No ED25519 host key is known\nHost key verification failed.')).toContain('ssh ben@sunucu')
  expect(explain(P, 'sh: line 1: cd: /srv/yok: No such file or directory')).toBe('Sunucuda bu klasör yok: /srv/yok')
  for (const e of ['bash: line 1: exec: claude: not found', 'bash: claude: command not found', 'zsh:1: command not found: claude']) expect(explain(P, e), e).toBe('Sunucuda claude kurulu değil')
  expect(explain(P, 'bilinmeyen hata')).toBe('bilinmeyen hata'); expect(explain({ path: 'C:/x' }, 'Connection refused')).toBe('Connection refused')
})
test('Windows yolu kayıt çıktısından okunur', () => {
  const out = '\r\nHKEY_CURRENT_USER\\Environment\r\n    Path    REG_EXPAND_SZ    %LocalAppData%\\WinGet\\Links;"C:\\A B";%YOK%\\x;\r\n\r\n'
  expect(pathsOf(out, { LOCALAPPDATA: 'C:\\L' })).toEqual(['C:\\L\\WinGet\\Links', 'C:\\A B', '%YOK%\\x']); expect(pathsOf('ERROR')).toEqual([])
})
test('kurulum satırı kabukta geçerli, yalnız hazır listeden', async () => {
  const { setup } = await import('../src/main/agents'), { execFileSync } = await import('child_process')
  expect(() => setup('constructor', 'x')).toThrow(); expect(() => setup('ozel-1', 'x')).toThrow()
  const win = process.platform === 'win32', all = ['claude', 'codex', 'gemini', 'copilot', 'opencode'] as const, run = setup('opencode', 'opencode auth login').run
  expect(run).toContain(win ? 'npm.cmd install -g opencode-ai' : 'https://opencode.ai/install | bash'); expect(run).toMatch(win ? /opencode\.cmd auth login$/ : /opencode auth login$/)
  if (!win) for (const p of all) execFileSync('/bin/bash', ['-n', '-c', setup(p, p + ' login').run])
  else for (const p of ['claude', 'opencode']) expect(execFileSync('powershell.exe', ['-NoProfile', '-Command', `$e=$null; [void][Management.Automation.Language.Parser]::ParseInput($env:SATIR,[ref]$null,[ref]$e); $e.Count`], { encoding: 'utf8', env: { ...process.env, SATIR: setup(p, p + ' login').run } }).trim()).toBe('0')
}, 60000)
