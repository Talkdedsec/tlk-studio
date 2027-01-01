import { readFileSync } from 'fs'
import type { Provider, RaceDoc } from '@shared/types'
import { raceOf as parse } from '@shared/board'
import { baseOf, dirOf, id } from '@shared/canvas'
import { emit } from './bus'
import { getSettings } from './settings'
import { providers } from './agents'
import * as chats from './chats'
import * as copies from './copies'
import * as vault from './vault'
// Yan yana yarış (.yaris): aynı iş, her yapay zekâya klasörün ayrı bir kopyasında yaptırılır; kullanıcı birini seçer.
export const EXT = '.yaris'
const is = (p: unknown) => { const s = String(p ?? ''); if (!s.endsWith(EXT)) throw new Error('Yol .yaris ile bitmeli'); return s }
export const get = (p: string) => parse(readFileSync(vault.abs(is(p)), 'utf8'))
const save = (p: string, d: RaceDoc) => { vault.writeNow(p, JSON.stringify(d, null, 1)); emit({ type: 'file', path: p }) }
/** Başlamadan önce klasörün uygunluğu; kaydedilmemiş dosyalar kopyalara girmez, kullanıcı bunu bilmeli. */
export const check = async (p: string) => copies.look(vault.workdir(is(p)))
const going = new Set<string>()
export const start = async (p: string, text: string, who: Provider[], o: { level?: number } = {}) => {
  const d = get(p), job = String(text ?? '').trim(); if (going.has(p) || d.runs.length) throw new Error('Bu yarış zaten başladı')
  if (!job) throw new Error('Ne yapılacağını yaz'); if (who.length < 2 || who.length > 4) throw new Error('En az iki, en çok dört yapay zekâ seç')
  const have = providers(); for (const w of who) if (!have.some((x) => x.id === w && x.found)) throw new Error('Bu yapay zekâ bilgisayarda kurulu değil')
  going.add(p); const made: string[] = [], key = id()
  try {
    const l = await check(p); if (!l.ok) throw new Error(l.why)
    for (const w of who) {
      const doc = chats.newDoc({ provider: w, model: getSettings().models[w], ...o }), chat = vault.create(dirOf(p), `${baseOf(p)} · ${have.find((x) => x.id === w)!.name}`, '.chat', JSON.stringify(doc, null, 1))
      made.push(chat); await chats.copy(chat, 'start'); await chats.mark(chat, { race: key })
    }
    save(p, { v: 1, id: key, text: job, runs: made.map((chat, i) => ({ chat, provider: who[i] })) }); emit({ type: 'vault' })
  } catch (e) {
    // Yarısı açılmış yarış bırakılmaz.
    for (const c of made) { if ((await chats.open(c)).doc.copy) await chats.copy(c, 'drop').catch(() => {}); chats.closing(c); await vault.remove(c).catch(() => {}) }
    throw e
  } finally { going.delete(p) }
  for (const c of made) void chats.send(c, job, 'yaris').catch(() => {})
}
export const stop = async (p: string) => { for (const r of get(p).runs) await chats.stop(r.chat).catch(() => {}) }
/** Seçilen sonuç ana klasöre gelir, bütün kopyalar kaldırılır. Sohbetler kalır. pick boşsa hiçbiri alınmaz. */
export const pick = async (p: string, chat?: string): Promise<{ files: number; left: string[] }> => {
  const d = get(p); if (going.has(p)) throw new Error('Bekle, iş sürüyor'); if (d.shut) throw new Error('Bu yarış bitti')
  if (chat && !d.runs.some((r) => r.chat === chat)) throw new Error('Bu sohbet yarışta değil')
  // Dosyaya başka bir sohbet yazılmışsa onun kopyasına dokunulmaz.
  const ours = async (c: string) => { const k = (await chats.open(c)).doc.copy; return !!k && !!d.id && k.race === d.id }
  if (d.runs.some((r) => chats.busy(r.chat))) throw new Error('Önce hepsinin bitmesini bekle ya da hepsini durdur')
  going.add(p)
  try {
    let files = 0
    if (chat && d.pick !== chat) { if (d.pick) throw new Error('Bu yarışta seçim yapıldı'); if (!(await ours(chat))) throw new Error('Bu sohbet yarışta değil'); files = (await chats.copy(chat, 'bring')).files; save(p, { ...d, pick: chat }) }
    const left: string[] = []
    for (const r of d.runs) try { if (await ours(r.chat)) await chats.copy(r.chat, 'drop') } catch { left.push(baseOf(r.chat)) }
    save(p, { ...get(p), ...(left.length ? {} : { shut: true }) }); return { files, left }
  } finally { going.delete(p) }
}
