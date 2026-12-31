import { createServer } from 'http'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { risky } from '../src/main/browse'
const set: Record<string, unknown> = { webMine: true }
vi.mock('electron', () => ({ BrowserWindow: { getAllWindows: () => [] }, webContents: { fromId: () => undefined } }))
vi.mock('../src/main/settings', () => ({ getSettings: () => set }))
const b = await import('../src/main/browse'), live = process.env.ATOLYE_TARAYICI
test('izin: site başına bir kez, kullanıcının tarayıcısında her yetkide sorulur', async () => {
  const w = (perm: any, path = perm + '.chat') => ({ path, perm })
  expect(b.asks(w('edits'), 'ic', 'http://localhost:3000/', true)).toBe(false); expect(b.asks(w('edits'), 'ic', 'https://a.com/', false)).toBe(false); expect(b.asks(w('edits'), 'ic', 'https://a.com/', true)).toContain('a.com')
  expect(b.asks(w('ask'), 'ic', 'http://localhost:3000/', true)).toContain('localhost'); expect(b.asks(w('full'), 'ic', 'https://a.com/', true)).toBe(false); expect(() => b.asks(w('read'), 'ic', 'http://localhost/', true)).toThrow('salt okunur')
  expect(b.asks(w('full'), 'benim', 'https://a.com/', false)).toContain('açık hesaplarınla'); b.grant(w('full'), 'benim', 'https://a.com/x'); expect(b.asks(w('full'), 'benim', 'https://a.com/y', true)).toBe(false); expect(b.asks(w('full'), 'benim', 'https://b.com/', false)).toContain('b.com'); expect(b.asks(w('full', 'baska.chat'), 'benim', 'https://a.com/', false)).toContain('a.com')
  b.moved('full.chat', 'K/full.chat'); expect(b.asks(w('full', 'K/full.chat'), 'benim', 'https://a.com/', true)).toBe(false)
  await expect(b.gate('web_ac', { adres: 'file:///c:/x' }, w('full'))).rejects.toThrow('http'); await expect(b.gate('web_tikla', { no: 1 }, w('full'))).rejects.toThrow('web_ac')
  set.webMine = false; await expect(b.gate('web_ac', { adres: 'https://a.com', nerede: 'benim' }, w('full'))).rejects.toThrow('izni vermedi'); set.webMine = true
  expect(b.isLocal('http://localhost.kotu.com/')).toBe(false); expect(b.isLocal('http://127.0.0.1:5173')).toBe(true)
})
// Gerçek tarayıcı ister: ATOLYE_TARAYICI=<uzaktan hata ayıklaması açık profil klasörü>
const page = `<!doctype html><meta charset=utf-8><title>Sepet</title><h1>Ürün <a href="/iki" target="_blank">listesi</a></h1><script>console.error('kırmızı hata');fetch('/yok')</script>
<form onsubmit="event.preventDefault();s.textContent='Merhaba '+ad.value+' '+renk.value+' '+gun.value+' '+(kabul.checked?'onaylı':'')"><label>Adın <input id=ad value=eski></label><select id=renk aria-label=Renk><option>Mavi<option>Yeşil</select><input type=date id=gun aria-label=Gün><label><input type=checkbox id=kabul>Kabul</label><button>Kaydet</button></form><p id=s></p><input type=password aria-label=Şifre><div style="position:relative"><button>Altta</button><div style="position:absolute;inset:0;background:red">örtü</div></div><div style="height:2000px"></div><button onclick="alert('selam');this.textContent='bitti'">Dipte</button><div style="display:none">gizli yazı</div>`
const srv = createServer((q, r) => { r.statusCode = q.url === '/yok' ? 404 : 200; r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(q.url === '/iki' ? '<title>İki</title>ikinci sayfa' : q.url === '/yok' ? '' : page) })
beforeAll(async () => { await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok)) }); afterAll(() => { b.hangUp(); srv.close() })
test.skipIf(!live)('gerçek tarayıcıda okur, yazar, seçer, tıklar, geri döner', async () => {
  const w = { path: 'c.chat', perm: 'edits' as const }, u = `http://127.0.0.1:${(srv.address() as any).port}/`, no = (t: string, x: string) => +new RegExp(`\\[(\\d+)\\][^\\n]*${x}`).exec(t)![1]
  const g = await b.gate('web_ac', { adres: u, nerede: 'benim' }, w); expect(g && g.why).toContain('127.0.0.1'); if (g) g.ok()
  let t = await b.act.ac({ adres: u, nerede: 'benim' }, w); expect(t).toContain('Başlık: Sepet'); expect(t).not.toContain('gizli yazı'); expect(t).not.toContain('meta charset'); expect(t).toContain('{Mavi | Yeşil}')
  await b.act.yaz({ no: no(t, 'Adın'), metin: 'Ayşe Ğü' }, w); await b.act.yaz({ no: no(t, 'Renk|seçim'), metin: 'Yeşil' }, w); await b.act.yaz({ no: no(t, 'Gün'), metin: '2026-12-30' }, w); await b.act.tikla({ no: no(t, 'Kabul') }, w)
  t = await b.act.oku({}, w); t = await b.act.tikla({ no: no(t, 'Kaydet') }, w); expect(t).toContain('Merhaba Ayşe Ğü Yeşil 2026-12-30 onaylı')
  await expect(b.act.tikla({ no: no(t, 'Altta') }, w)).rejects.toThrow('üstünde'); t = await b.act.tikla({ no: no(t, 'Dipte') }, w); expect(t).toContain('“bitti”')
  const e = await b.act.hatalar({}, w); expect(e).toContain('kırmızı hata'); expect(e).toContain('404'); expect(e).toContain('selam')
  expect((await b.act.resim({}, w)).resim.length).toBeGreaterThan(2000)
  t = await b.act.tikla({ no: no(t, 'listesi') }, w); expect(t).toContain('ikinci sayfa'); t = await b.act.geri({}, w); expect(t).toContain('Sepet'); await b.act.kapat({}, w)
}, 60000)

test('büyük harfli ve Türkçe onay düğmeleri de tanınır', () => {
  for (const x of ['SİL', 'SİPARİŞİ VER', 'Satın al', 'ÖDE', 'Ödemeyi tamamla', 'Hesabı sil', 'BUY NOW', 'Delete']) expect(risky(x), x).toBe(true)
  for (const x of ['Ara', 'Devamını oku', 'Menü', 'Silgi rehberi']) expect(risky(x), x).toBe(false)
})
