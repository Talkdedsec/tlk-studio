import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { Api, AppEvent } from '@shared/types'
/** Ajanın gözü olan görünmez pencere: yalnız okuyan istekler geçer, kalanı sessizce boş döner. */
const bak = process.argv.find((x) => x.startsWith('--tlk-bak=:'))?.slice(11)
const READS = new Set(['settings.get', 'vault.tree', 'vault.read', 'vault.trash', 'chat.open', 'chat.older', 'chat.list', 'agents.providers', 'flow.get', 'files.pictures', 'files.match', 'files.read', 'files.list', 'files.where', 'files.changes', 'skills.list', 'usage.get', 'usage.day', 'card.get', 'card.fresh', 'plugins.list'])
const c = (n: string) => (...a: unknown[]) => (bak === undefined || READS.has(n) ? ipcRenderer.invoke(n, ...a) : Promise.resolve(undefined))
const group = (g: string, names: string[]) => Object.fromEntries(names.map((n) => [n, c(`${g}.${n}`)]))
const api = {
  settings: group('settings', ['get', 'set']),
  vault: group('vault', ['tree', 'read', 'write', 'create', 'mkdir', 'rename', 'move', 'remove', 'restore', 'trash', 'link', 'savePicture', 'importFile', 'pickFolder', 'pickVault', 'pickWallpaper', 'reveal', 'launch', 'abs', 'search']),
  chat: group('chat', ['open', 'older', 'send', 'stop', 'unqueue', 'steer', 'past', 'resume', 'decide', 'set', 'clear', 'back', 'calm', 'laterNow', 'branch', 'undo', 'diff', 'list', 'later', 'unlater', 'again', 'copy', 'copyDiff', 'assistant', 'compact', 'tab']),
  agents: group('agents', ['providers', 'models']),
  term: { ...group('term', ['open', 'kill', 'start']), write: (i: string, d: string) => { if (bak === undefined) ipcRenderer.send('term.write', i, d) }, resize: (i: string, x: number, y: number) => { if (bak === undefined) ipcRenderer.send('term.resize', i, x, y) } },
  flow: group('flow', ['get', 'start', 'stop', 'pause', 'settle', 'allowed', 'clock']),
  accounts: group('accounts', ['add', 'use', 'remove', 'status', 'logout', 'folder']),
  servers: group('servers', ['save', 'remove']), bring: group('bring', ['scan', 'take', 'paste']),
  files: group('files', ['list', 'read', 'write', 'find', 'changes', 'diff', 'editor', 'match', 'pictures', 'info', 'where', 'show', 'launch', 'make', 'rename', 'move', 'twin', 'trash', 'bring']),
  skills: group('skills', ['list', 'sources', 'read', 'save', 'remove', 'toggle', 'import', 'folder']),
  board: group('board', ['add', 'edit', 'move', 'remove', 'restore', 'copies', 'start']), race: group('race', ['check', 'start', 'stop', 'pick']), github: group('github', ['issues', 'preview', 'send']),
  usage: group('usage', ['get', 'day', 'limits', 'load', 'memory', 'rest']),
  customs: group('customs', ['save', 'remove', 'test']),
  card: group('card', ['get', 'set', 'send', 'ask', 'emit', 'fresh', 'allow', 'forbid', 'refresh']),
  workspace: group('workspace', ['export', 'import', 'state', 'cancel']),
  web: group('web', ['shot', 'device', 'greet', 'mine']),
  external: c('external'),
  picture: c('picture'), pdf: c('pdf'), update: group('update', ['check', 'install', 'cancel']), copy: c('copy'), copied: c('copied'),
  plugins: group('plugins', ['list', 'install', 'toggle', 'remove', 'sample', 'ready', 'stuck', 'add', 'share', 'open', 'back', 'get', 'set', 'ask', 'fetch', 'run']),
  remote: group('remote', ['get', 'toggle', 'renew', 'unpair']),
  openWindow: c('openWindow'), quick: c('quick'),
  restart: c('restart'),
  voice: group('voice', ['state', 'install', 'cancel', 'remove', 'warm', 'hear']),
  openExternal: c('openExternal'),
  pathOf: (f: File) => webUtils.getPathForFile(f),
  on: (cb: (e: AppEvent) => void) => { const h = (_: unknown, e: AppEvent) => cb(e); ipcRenderer.on('event', h); return () => ipcRenderer.off('event', h) }
} as unknown as Api
// Mod ve kart çerçeveleri programa ulaşamaz. CSP'nin kapsamadığı WebRTC de kapanır; yoksa internet izni olmayan bir mod dışarı veri yollayabilirdi.
if (!process.isMainFrame) contextBridge.executeInMainWorld({ func: () => { for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection']) delete (window as unknown as Record<string, unknown>)[k] } })
else {
contextBridge.exposeInMainWorld('api', api); if (bak !== undefined) contextBridge.exposeInMainWorld('bakis', decodeURIComponent(bak))
// Dil, sayfanın yazıları yüklenmeden önce bilinmeli.
contextBridge.exposeInMainWorld('dil', process.argv.includes('--tlk-dil=en') ? 'en' : 'tr')
}
