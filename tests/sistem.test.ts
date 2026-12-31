import { expect, test } from 'vitest'
import { kilo, under } from '../src/main/procs'
import { shellPaths } from '../src/main/fullpath'
import { profiles } from '../src/main/browse'
import { setup } from '../src/main/agents'
import { keyText } from '../src/renderer/src/os'
test('süreç ağacı ve bellek Mac, Linux çıktısından okunur', () => {
  expect(under('  1 0\n 10 1\n 11 10\n 12 11\n 20 1\n', 10)).toEqual([12, 11]); expect(under('5 6\n6 5\n', 5)).toEqual([6])
  expect(kilo('  10     1  2048\n bozuk\n')).toBe('10 1 2097152')
})
test('kabuğun yolu, başka yazılar karışsa da bulunur', () => {
  expect(shellPaths('Hoş geldin!\n__TLK__/opt/homebrew/bin:/usr/bin:goreli__TLK__\n')).toEqual(['/opt/homebrew/bin', '/usr/bin']); expect(shellPaths('')).toEqual([])
})
test('tarayıcı ve kurulum her sistemde kendi yerinden', () => {
  const at = (os: NodeJS.Platform) => profiles(os, '/ev', 'L')[0][1].replace(/\\/g, '/')
  expect([at('win32'), at('darwin'), at('linux')]).toEqual(['L/Google/Chrome/User Data', '/ev/Library/Application Support/Google/Chrome', '/ev/.config/google-chrome'])
  expect(setup('claude', 'claude auth login', false).run).toMatch(/^curl -fsSL https:\/\/claude\.ai\/install\.sh \| bash && export PATH=.* && claude auth login$/); expect(() => setup('constructor', 'x', false)).toThrow()
  expect(keyText('Geri al (Ctrl+Shift+Z)', true)).toBe('Geri al (⌘+⇧+Z)'); expect(keyText('Ctrl+K', false)).toBe('Ctrl+K')
})
