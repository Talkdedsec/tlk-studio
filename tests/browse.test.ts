import { createServer } from 'http'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { risky } from '../src/main/browse'
const veri = vi.hoisted(() => { const f = process.getBuiltinModule('fs'), p = process.getBuiltinModule('path'); return f.mkdtempSync(p.join(process.getBuiltinModule('os').tmpdir(), 'atolye-web-')) })
const dosya = mkdtempSync(join(tmpdir(), 'atolye-yukle-'))
const set: Record<string, unknown> = { webMine: true }
vi.mock('electron', () => ({ app: { getPath: () => veri }, shell: {}, safeStorage: {}, dialog: {}, nativeTheme: {}, net: {}, nativeImage: {}, BrowserWindow: { getAllWindows: () => [] }, webContents: { fromId: () => undefined } }))
vi.mock('../src/main/settings', () => ({ getSettings: () => set }))
const b = await import('../src/main/browse'), live = process.env.ATOLYE_TARAYICI
test('izin: site başına bir kez, kullanıcının tarayıcısında her yetkide sorulur', async () => {
  const w = (perm: any, path = perm + '.chat') => ({ path, perm })
  expect(b.asks(w('edits'), 'ic', 'http://localhost:3000/', true)).toBe(false); expect(b.asks(w('edits'), 'ic', 'https://a.com/', false)).toBe(false); expect(b.asks(w('edits'), 'ic', 'https://a.com/', true)).toContain('a.com')
  expect(b.asks(w('ask'), 'ic', 'http://localhost:3000/', true)).toContain('localhost'); expect(b.asks(w('full'), 'ic', 'https://a.com/', true)).toBe(false); expect(() => b.asks(w('read'), 'ic', 'http://localhost/', true)).toThrow('salt okunur')
  expect(b.asks(w('full'), 'benim', 'https://a.com/', true)).toBe(false); expect(b.asks(w('edits'), 'benim', 'https://a.com/', false)).toContain('açık hesaplarınla'); b.grant(w('edits'), 'benim', 'https://a.com/x'); expect(b.asks(w('edits'), 'benim', 'https://a.com/y', true)).toBe(false); expect(b.asks(w('edits'), 'benim', 'https://b.com/', false)).toContain('b.com'); expect(b.asks(w('edits', 'baska.chat'), 'benim', 'https://a.com/', false)).toContain('a.com')
  b.moved('edits.chat', 'K/edits.chat'); expect(b.asks(w('edits', 'K/edits.chat'), 'benim', 'https://a.com/', true)).toBe(false)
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

test('yüklenecek dosya denetlenir', async () => {
  const f = await import('../src/main/files'), ok = join(dosya, 'video.mp4'); writeFileSync(ok, 'x'.repeat(2000)); expect(await f.upload('a.chat', ok)).toMatchObject({ name: 'video.mp4', size: 2000 })
  for (const d of ['.ssh', '.claude', '.git', 'User Data/Default']) mkdirSync(join(dosya, d), { recursive: true })
  for (const x of ['.env', 'anahtar.pem', '.ssh/not.txt', '.claude/x.json', '.git/config', 'User Data/Default/Cookies']) { writeFileSync(join(dosya, x), 'x'); await expect(f.upload('a.chat', join(dosya, x)), x).rejects.toThrow('şifre') }
  writeFileSync(join(veri, 'settings.json'), '{}'); await expect(f.upload('a.chat', join(veri, 'settings.json'))).rejects.toThrow('şifre')
  for (const x of [dosya, join(dosya, 'yok.mp4'), '\\\\sunucu\\x.mp4', '//sunucu/x.mp4', '']) await expect(f.upload('a.chat', x), x).rejects.toThrow()
})
test('Claude eklentisi kurulu profil bulunur', () => {
  expect(b.withClaude([['X', dosya, 'x']])).toBe(false); mkdirSync(join(dosya, 'Profile 2', 'Extensions', 'fcoeoabgfenejglbffodgkkbkcdhcgfn'), { recursive: true }); expect(b.withClaude([['X', dosya, 'x']])).toBe(true)
})
// Paylaşım sitesi gibi: dosya kutusu sayfada görünmez, düğmeye basınca açılır; yükleme bitince açıklama ve Paylaş gelir.
const share = `<!doctype html><meta charset=utf-8><title>Paylaşım</title><button id=ac>Oluştur</button><div id=k role=dialog hidden><button id=sec>Bilgisayardan seç</button><input id=g type=file accept="image/*,video/mp4" style="display:none"><p id=d></p><div id=son hidden><div contenteditable=true role=textbox aria-label="Açıklama yaz"></div><button id=p>Paylaş</button></div></div>
<script>ac.onclick=()=>k.hidden=false;sec.onclick=()=>g.click();g.onchange=async()=>{const f=g.files[0];d.textContent='Yükleniyor';const r=await fetch('/al',{method:'POST',body:f});const n=await r.text();setTimeout(()=>{d.textContent='Yüklendi '+f.name+' '+n;son.hidden=false},1500)};p.onclick=()=>{d.textContent='Paylaşıldı: '+document.querySelector('[role=textbox]').innerText}</script>`
const site = createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); if (q.method !== 'POST') return void r.end(share); let n = 0; q.on('data', (x) => (n += x.length)); q.on('end', () => r.end(String(n))) })
beforeAll(async () => { await new Promise<void>((ok) => site.listen(0, '127.0.0.1', ok)) }); afterAll(() => { site.close() })
test.skipIf(!live)('gerçek tarayıcıda video yükler, bekler, açıklama yazıp paylaşır', async () => {
  const w = { path: 'v.chat', perm: 'edits' as const }, u = `http://127.0.0.1:${(site.address() as any).port}/`, no = (t: string, x: string) => +new RegExp(`\\[(\\d+)\\][^\\n]*${x}`).exec(t)![1], v = join(dosya, 'büyük video.mp4'); writeFileSync(v, Buffer.alloc(12_000_000, 7))
  b.grant(w, 'benim', u); let t = await b.act.ac({ adres: u, nerede: 'benim' }, w); t = await b.act.tikla({ no: no(t, 'Oluştur') }, w)
  // Önce tıklarsa: dosya penceresi açılmaz, ajana ne yapacağı söylenir.
  t = await b.act.tikla({ no: no(t, 'Bilgisayardan') }, w); expect(t).toContain('Site dosya istiyor'); t = await b.act.yukle({ dosyalar: [v] }, w); expect(t).toContain('Dosya siteye verildi')
  t = await b.act.bekle({ metin: 'yüklendi', saniye: 20 }, w); expect(t).toContain('Beklenen oldu'); expect(t).toContain('Yüklendi büyük video.mp4 12000000')
  await b.act.yaz({ no: no(t, 'Açıklama'), metin: 'İlk video 🎬 #deneme' }, w); t = await b.act.tikla({ no: no(t, 'Paylaş”') }, w); expect(t).toContain('Paylaşıldı: İlk video 🎬 #deneme')
  // Düğmenin numarasıyla ve numarasız da olur; uymayan tür kutuya konmaz.
  t = await b.act.ac({ adres: u, nerede: 'benim' }, w); t = await b.act.tikla({ no: no(t, 'Oluştur') }, w); await b.act.yukle({ no: no(t, 'Bilgisayardan'), dosyalar: [v] }, w); expect(await b.act.bekle({ metin: 'Yüklendi', saniye: 20 }, w)).toContain('Beklenen oldu')
  await b.act.ac({ adres: u, nerede: 'benim' }, w); await b.act.yukle({ dosyalar: [v] }, w); expect(await b.act.bekle({ saniye: 3 }, w)).toContain('Beklendi'); writeFileSync(join(dosya, 'a.pdf'), 'x'); await b.act.ac({ adres: u, nerede: 'benim' }, w); await expect(b.act.yukle({ dosyalar: [join(dosya, 'a.pdf')] }, w)).rejects.toThrow('bulunamadı'); await b.act.kapat({}, w)
}, 60000)
test('yükleme her seferinde tam yoluyla sorulur', () => { expect(risky('Share')).toBe(true); expect(risky('Paylaş')).toBe(true); expect(risky('PAYLAŞ')).toBe(true) })
