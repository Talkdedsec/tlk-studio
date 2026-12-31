import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { expect, test, vi } from 'vitest'
vi.mock('electron', () => ({ app: { getPath: () => tmpdir() } }))
vi.mock('../src/main/vault', () => ({}))
vi.mock('../src/main/bus', () => ({ emit: () => {} }))
const { due, hashOf, runScript, scriptOf } = await import('../src/main/fresh')
const cwd = mkdtempSync(join(tmpdir(), 'yenile-'))
test('yenileme betiği karttan okunur, kod değişince özet değişir', () => { const s = scriptOf('<p>x</p><script type="text/yenile" data-dk="1">console.log(1)</script>')!; expect(s).toEqual({ code: 'console.log(1)', every: 5 }); expect(scriptOf('<script>1</script>')).toBeNull(); expect(hashOf('a')).not.toBe(hashOf('a ')) })
test('betik eski veriyi alır, yenisini verir; hatası ve sonsuz döngüsü yakalanır', async () => {
  expect(await runScript("let t='';for await(const d of process.stdin)t+=d;console.log(JSON.stringify({n:JSON.parse(t).n+1}))", cwd, { n: 4 }, process.execPath)).toEqual({ n: 5 })
  await expect(runScript('throw new Error("olmadı")', cwd, null, process.execPath)).rejects.toThrow('olmadı'); await expect(runScript('console.log("düz yazı")', cwd, null, process.execPath)).rejects.toThrow('JSON'); await expect(runScript('for(;;);', cwd, null, process.execPath, 700)).rejects.toThrow('bitmedi')
}, 20000)
test('süresi gelen kartlar seçilir', () => expect(due({ a: { hash: '', every: 5, last: 0 }, b: { hash: '', every: 0 }, c: { hash: '', every: 60, last: 9e6 } }, 1e7)).toEqual(['a']))
