import { execFile } from 'child_process'
import { tool } from './which'
/** Projenin kendi git ayarı, dosyalar listelenirken komut çalıştırabilir (fsmonitor, filter). Hazır indirilen bir projede bu istenmez; Git LFS dışındakiler kapatılır. */
export const safeEnv = (cwd: string) => new Promise<Record<string, string>>((ok) => {
  execFile(tool('git'), ['config', '--show-scope', '--null', '--get-regexp', '^filter\\..*\\.(clean|smudge|process|required)$'], { cwd, timeout: 8000, windowsHide: true }, (_e, out) => {
    ok(offOf(String(out ?? '')))
  })
})
/** Ayar listesinden, projenin kendi komutlarını kapatan ortam değişkenleri. */
export const offOf = (out: string): Record<string, string> => {
    const l = out.split('\0'), off: [string, string][] = [['core.fsmonitor', 'false']]
    for (let i = 0; i + 1 < l.length; i += 2) { const [k, v = ''] = l[i + 1].split(/\n([\s\S]*)/); if ((l[i] === 'local' || l[i] === 'worktree') && !/^(git-lfs [\w -]*(%f)?|true|false)$/.test(v.trim())) off.push([k, '']) }
    for (const [k] of [...off]) { const m = /^(filter\..*)\.(clean|smudge|process)$/.exec(k); if (m) off.push([m[1] + '.required', 'false']) }
    return Object.fromEntries([['GIT_CONFIG_COUNT', String(off.length)], ...off.flatMap(([k, v], i) => [[`GIT_CONFIG_KEY_${i}`, k], [`GIT_CONFIG_VALUE_${i}`, v]])])
}
