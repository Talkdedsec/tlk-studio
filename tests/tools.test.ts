import { expect, test } from 'vitest'
import { vi } from 'vitest'
vi.mock('electron', () => ({ app: { getPath: () => '.', getVersion: () => '0' }, safeStorage: {} }))
import { readable } from '../src/shared/tools'
test('teknik araç adları okunur görünür, komutlar olduğu gibi kalır', () => {
  expect(readable('mcp__tlkstudio__not_yaz')).toBe('Not yazma'); expect(readable('tlkstudio: neredeyim')).toBe('Bulunduğu yere baktı'); expect(readable('select:mcp__tlkstudio__not_yaz')).toBe('Araçlarını hazırladı')
  expect(readable('MCP Tool tuvale_koy')).toBe('Tuvale koyma'); expect(readable('File /C:/a/mcp/tlkstudio/kasa.json')).toBe('Araçlarını hazırladı')
  expect(readable('mcp__github__list_issues')).toBe('github: list issues'); expect(readable('npm run test: all')).toBe('npm run test: all')
})
test('yalnız kendi sunucumuzun aracı ikinci kez sorulmaz', async () => {
  const { ownTool } = await import('../src/main/agents/acp')
  expect(ownTool({ title: 'MCP Tool kasa', rawInput: { ServerName: 'tlkstudio', ToolName: 'kasa' } })).toBe(true)
  expect(ownTool({ title: 'MCP Tool kasa', rawInput: { ServerName: 'baska', ToolName: 'kasa', Arguments: { ServerName: 'tlkstudio' } } })).toBe(false)
  expect(ownTool({ title: 'rm -rf x', rawInput: { ServerName: 'tlkstudio', command: 'rm' } })).toBe(false); expect(ownTool({})).toBe(false)
})

test('Gemini her yazmada sorduran kural ve izin kartındaki değişiklik', async () => {
  const { askRule, wants } = await import('../src/main/agents/acp')
  const { execSync } = await import('child_process'), g = askRule().tlkstudio.PreToolUse[0]
  expect(JSON.parse(execSync(g.hooks[0].command, { shell: process.platform === 'win32' ? 'cmd.exe' : '/bin/sh' }).toString()).decision).toBe('force_ask')
  for (const t of ['write_file', 'edit_file']) expect(new RegExp(g.matcher).test(t)).toBe(true)
  expect(wants({ content: [{ type: 'diff', path: 'a.txt', oldText: 'eski', newText: 'yeni' }] })).toBe('a.txt\n− eski\n+ yeni'); expect(wants({ rawInput: { CommandLine: 'dir' } })).toBe('dir')
})
