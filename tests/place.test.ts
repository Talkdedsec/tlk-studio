import { expect, test } from 'vitest'
import { execFileSync } from 'child_process'
import { place, remoteLine, sshArgs } from '../src/main/place'
test('uzak adres ayrılır, seçenek gibi görünen sunucu reddedilir', () => {
  expect(place('ssh://ben@sunucu:2222/srv/proje')).toEqual({ host: 'ben@sunucu', port: '2222', path: '/srv/proje' })
  expect(place('ssh://sunucu/~/proje').path).toBe('~/proje')
  for (const x of ['ssh://-oProxyCommand=calc/x', 'ssh://a@-oX/x', 'ssh://sunucu', 'ssh://a b/x', 'ssh://s/x\ny']) expect(() => place(x), x).toThrow()
  expect(sshArgs(place('ssh://s/x'), 'y')).toContain('--')
})
test('uzak satır tırnak ve komut karakterlerini kaçırır', () => {
  const l = remoteLine({ path: "/tmp/a'; echo KOTU; '" }, ['claude', "x'$(echo KOTU)"])
  // Gerçek kabukta çözümle: argümanlar aynen dönmeli, ek komut çalışmamalı.
  const out = execFileSync(process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash', ['-c', `cd(){ printf '%s|' "$@"; }; f(){ :; }; ${l.replace('exec "${SHELL:-sh}" -lc', "printf '%s'")}`], { encoding: 'utf8' })
  expect(out.startsWith("/tmp/a'; echo KOTU; '|")).toBe(true); expect(out).not.toMatch(/^KOTU$/m)
})
