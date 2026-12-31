import { execFile } from 'child_process'
import type { Issue, Outgoing } from '@shared/types'
import { find } from './agents/base'
import { freshPath } from './fullpath'
import { isRemote } from './place'
import * as board from './board'
import * as chats from './chats'
import * as copies from './copies'
import * as vault from './vault'
// GitHub işleri kullanıcının kendi "gh" programı ve oradaki girişiyle yürür; TLK Studio anahtar görmez ve saklamaz.
const HELP = 'https://cli.github.com'
class Miss extends Error {}
const run = (bin: string, args: string[], cwd: string, input?: string) => new Promise<string>((ok, no) => {
  const c = execFile(bin, args, { cwd, timeout: 120000, maxBuffer: 32e6, windowsHide: true, env: { ...process.env, GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', NO_COLOR: '1', GIT_TERMINAL_PROMPT: '0' } }, (e, out, err) => {
    if (!e) return ok(String(out)); const t = String(err).trim()
    if (/none of the git remotes|no git remotes|not a git repository/i.test(t)) return no(new Error('Bu klasör bir GitHub deposuna bağlı değil'))
    if (/gh auth login|not logged in|authentication|HTTP 401/i.test(t)) return no(new Miss('GitHub girişi yok. Terminalde “gh auth login” yaz, sonra yeniden dene'))
    no(new Error(t.split('\n').find((x) => x.trim())?.slice(0, 300) || e.message))
  })
  c.stdin?.on('error', () => {}); c.stdin?.end(input)
})
const gh = async (args: string[], cwd: string, input?: string) => {
  if (isRemote(cwd)) throw new Error('GitHub işleri uzak klasörde çalışmıyor')
  let b = find('gh'); if (!b) { await freshPath(); b = find('gh') }
  if (!b) throw new Miss(`Bunun için GitHub’ın kendi programı gerekli: ${HELP}`)
  return run(b, args, cwd, input)
}
const repoOf = async (cwd: string) => { if (isRemote(cwd)) throw new Error('GitHub işleri uzak klasörde çalışmıyor'); const r = JSON.parse(await gh(['repo', 'view', await copies.repoAt(cwd), '--json', 'nameWithOwner,defaultBranchRef'], cwd)); return { name: String(r.nameWithOwner), base: String(r.defaultBranchRef?.name || 'main') } }
/** Panonun klasöründeki deponun açık kayıtları. */
export const issues = async (p: string): Promise<{ repo: string; list: Issue[] }> => {
  const cwd = vault.workdir(p), r = await repoOf(cwd), out = await gh(['issue', 'list', '--repo', r.name, '--state', 'open', '--limit', '60', '--json', 'number,title,body,url,labels'], cwd)
  return { repo: r.name, list: (JSON.parse(out) as any[]).map((x) => ({ no: x.number, title: String(x.title), text: String(x.body ?? '').slice(0, 20000), url: String(x.url), labels: (x.labels ?? []).map((l: any) => String(l.name)).slice(0, 6) })) }
}
const copyOf = async (chat: string) => { const s = await chats.open(chat); if (!s.doc.copy) throw new Error('GitHub’a göndermek için sohbet ayrı kopyada çalışmalı'); if (chats.busy(chat)) throw new Error('Önce sohbetin bitmesini bekle'); return s.doc.copy }
/** Göndermeden önce kullanıcının göreceği her şey. Hiçbir şey göndermez. */
export const preview = async (chat: string): Promise<Outgoing> => {
  const c = await copyOf(chat), r = await repoOf(c.dir), { files, others, risky, mark } = await copies.outgoing(c, r.base, r.name)
  return { repo: r.name, base: r.base, branch: c.branch, pr: c.pr, files, others, risky, mark }
}
const going = new Set<string>()
/** Kopyadaki işi kendi dalıyla gönderir, istek açar. mark: kullanıcının gördüğü hal; sonradan değiştiyse gönderilmez. */
export const send = async (chat: string, title: string, body: string, mark: string): Promise<{ url: string }> => {
  if (going.has(chat)) throw new Error('Gönderiliyor'); going.add(chat)
  try {
    const c = await copyOf(chat), name = String(title ?? '').trim().slice(0, 200); if (!name) throw new Error('Bir başlık yaz')
    const r = await repoOf(c.dir), o = await copies.outgoing(c, r.base, r.name)
    if (!o.files.length) throw new Error('Gönderilecek değişiklik yok')
    if (o.mark !== mark) throw new Error('Dosyalar sen bakarken değişti. Yeniden bakıp gönder')
    if (o.risky.length) throw new Error(`Gizli bilgi içerebilecek dosyalar var, gönderilmedi: ${o.risky.slice(0, 3).join(', ')}`)
    await copies.push(c, o, name)
    let url = c.pr
    if (!url) { const out = await gh(['pr', 'create', '--repo', r.name, '--head', c.branch, '--base', r.base, '--title', name, '--body-file', '-'], c.dir, String(body ?? '')); url = /https:\/\/\S+\/pull\/\d+/.exec(out)?.[0]; if (!url) throw new Error('GitHub, açılan isteğin adresini vermedi') }
    await chats.mark(chat, { pr: url }); board.pr(chat, url); return { url }
  } finally { going.delete(chat) }
}
