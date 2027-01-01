import { app } from 'electron'
import { execFile } from 'child_process'
import { existsSync, mkdirSync } from 'fs'
import { join } from 'path'
import { tool } from './which'
// İndirilmiş bir proje kendi git ayarıyla komut çalıştırabilir: fsmonitor, kanca, süzgeç, Git LFS eklentisi, içindeki başka depolar.
// Programın kendiliğinden çalıştırdığı git komutlarında bunların hepsi kapalıdır; olağan Git LFS çalışır.
export const OLD_GIT = 'Bunun için Git 2.31 ya da daha yeni bir sürüm gerekiyor'
/** Kapatma ayarları ortamdan verilir; bunu bilmeyen eski git onları sessizce yok sayar, o yüzden önce denenir. */
export const PROBE = { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'tlk.deneme', GIT_CONFIG_VALUE_0: 'evet' }
export const KEYS = '^(filter|lfs|credential|core|hook|remote)\\.'
const read = (cwd: string, args: string[], env = {}) => new Promise<{ out: Buffer; code: unknown }>((ok) => execFile(tool('git'), ['config', ...args], { cwd, timeout: 8000, maxBuffer: 8e6, windowsHide: true, encoding: 'buffer', env: { ...process.env, ...env } }, (e, out) => ok({ out: out ?? Buffer.alloc(0), code: e ? e.code ?? 'durdu' : 0 })))
let fresh = false
const noHooks = () => { const d = join(app.getPath('userData'), 'bos-kanca'); mkdirSync(d, { recursive: true }); return d }
/** own: kullanıcının kendi istediği kayıt ve gönderim, projenin kancaları çalışır. net: kullanıcının istediği bağlantı. plain: çalışma dosyalarına bakmayan komut, süzgeç ayarını okumaya gerek yok. */
interface Kind { own?: boolean; net?: boolean; plain?: boolean }
export const safeEnv = async (cwd: string, kind: Kind = {}): Promise<Record<string, string>> => {
  if (!fresh) { const r = await read(cwd, ['tlk.deneme'], PROBE); if (r.code !== 'ENOENT' && String(r.out).trim() !== 'evet') throw new Error(OLD_GIT); fresh = r.code !== 'ENOENT' }
  const r = await read(cwd, ['--show-scope', '--null', '--get-regexp', kind.plain ? '^(hook|remote)\\.' : KEYS])
  // 1: eşleşen ayar yok. Başka bir hatada ne kapatılacağı bilinmez, komut çalıştırılmaz.
  if (r.code !== 0 && r.code !== 1 && r.code !== 'ENOENT') throw new Error(UNREAD)
  return offOf(r.out, kind, noHooks())
}
const UNREAD = 'Projenin Git ayarı okunamadı'
/** Yalnız Git LFS'nin kendi yazdığı komutlar; "git-lfs pull" gibi başkası bağlantı kurup komut çalıştırabilir. */
const LFS: Record<string, RegExp> = { clean: /^git-lfs clean -- %f$/, smudge: /^git-lfs smudge( --skip)? -- %f$/, process: /^git-lfs filter-process( --skip)?$/, required: /^(true|false)$/ }
/** Ayar listesinden, projenin kendi komutlarını kapatan ortam değişkenleri. */
export const offOf = (raw: Buffer, kind: Kind, hooks: string): Record<string, string> => {
  // Adı doğru okunamayan süzgeç kapatılamaz.
  const out = raw.toString('utf8'); if (!Buffer.from(out).equals(raw)) throw new Error(UNREAD)
  const l = out.split('\0'), off: [string, string][] = [['core.fsmonitor', 'false'], ['submodule.recurse', 'false'], ['diff.submodule', 'short'], ['log.showSignature', 'false'], ['log.diffMerges', 'separate'], ...(kind.own ? [] : [['core.hooksPath', hooks] as [string, string]])], all: { mine: boolean; k: string; v: string }[] = []
  for (let i = 0; i + 1 < l.length; i += 2) { const n = l[i + 1].indexOf('\n'), k = n < 0 ? l[i + 1] : l[i + 1].slice(0, n); all.push({ mine: l[i] === 'local' || l[i] === 'worktree', k, v: n < 0 ? '' : l[i + 1].slice(n + 1).trim() }) }
  const has = (r: RegExp) => all.some((x) => x.mine && r.test(x.k))
  // Git LFS de projenin ayarındaki başka programları çalıştırabilir; öyle bir ayar varsa LFS'nin kendisi de kapanır.
  const lfs = !has(/^lfs\.(extension\.|customtransfer\.|([\s\S]*\.)?standalonetransferagent$)/i)
  for (const { mine, k, v } of all) {
    const f = /^(filter\.[\s\S]*)\.(clean|smudge|process|required)$/.exec(k), h = /^(hook\.[\s\S]*)\.[^.]*$/.exec(k)
    if (f && ((mine && !LFS[f[2]].test(v)) || (!lfs && /git-lfs/.test(v)))) off.push([k, ''], [f[1] + '.required', 'false'])
    if (h && mine && !kind.own) off.push([h[1] + '.enabled', 'false'])
    if (mine && !kind.own && /^remote\.[\s\S]*\.uploadpack$/.test(k)) off.push([k, 'git-upload-pack'])
  }
  // LFS eksik dosyayı indirirken projenin parola ya da bağlantı komutunu değil, kullanıcının kendi ayarını kullanır.
  if (!kind.own) {
    const yours = (r: RegExp) => all.filter((x) => !x.mine && r.test(x.k)), helper = /^credential\.([\s\S]*\.)?helper$/i
    if (has(helper)) off.push(['credential.helper', ''], ...yours(helper).map((x): [string, string] => [x.k, x.v]))
    if (has(/^core\.sshcommand$/i)) off.push(['core.sshCommand', yours(/^core\.sshcommand$/i).at(-1)?.v || 'ssh'])
    if (has(/^core\.askpass$/i)) off.push(['core.askPass', yours(/^core\.askpass$/i).at(-1)?.v ?? ''])
  }
  return {
    ...Object.fromEntries([['GIT_CONFIG_COUNT', String(off.length)], ...off.flatMap(([k, v], i) => [[`GIT_CONFIG_KEY_${i}`, k], [`GIT_CONFIG_VALUE_${i}`, v]])]),
    // Eksik nesneyi kendiliğinden indirmek projenin bağlantı komutunu çalıştırırdı; yalnız istenen indirme ve gönderme bağlanır.
    ...(kind.own ? {} : kind.net ? { GIT_ALLOW_PROTOCOL: 'file:git:http:https:ssh' } : { GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: 'yok' })
  }
}
/** Her şeyi hazırlık alanına ekler. İçteki depolara girilmez: git orada o deponun kendi süzgeçlerini çalıştırırdı. Atlananlar döner. */
export const addAll = async (run: (args: string[]) => Promise<string>, dir: string, more: string[] = []) => {
  const links = (await run(['ls-files', '-s', '-z'])).split('\0').flatMap((x) => { const p = /^160000 \S+ \d\t([\s\S]+)$/.exec(x)?.[1]; return p && existsSync(join(dir, p, '.git')) ? [p] : [] })
  await run(['add', '-A', ...more, ...(links.length ? ['--', '.', ...links.map((p) => `:(exclude,top,literal)${p}`)] : [])]); return links
}
