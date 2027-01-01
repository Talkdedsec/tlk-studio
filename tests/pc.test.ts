import { execFileSync, spawn, type ChildProcess } from 'child_process'
import { afterAll, expect, test, vi } from 'vitest'
import { existsSync, mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
const base = mkdtempSync(join(tmpdir(), 'atolye-pc-')), conf: any = { pc: 'all' }
vi.mock('electron', () => ({ app: { getPath: () => tmpdir() }, shell: {}, safeStorage: {}, dialog: {}, nativeTheme: {}, net: {}, nativeImage: {}, BrowserWindow: { getAllWindows: () => [] }, webContents: { fromId: () => undefined } }))
vi.mock('../src/main/settings', () => ({ getSettings: () => conf }))
process.env.ATOLYE_GIZLI = '1'
const pc = await import('../src/main/pc'), WIN = process.platform === 'win32', w = { path: 'a.chat', perm: 'edits' as const }
const x = (exe: string, o = {}) => ({ pencere: '1', baslik: 'Başlık', exe, uygulama: exe, sinif: '', kucuk: false, onde: false, yonetici: false, ...o })
const hit = (ad: string, sifre = false) => ({ ad, tur: 'düğme', sifre })
test('hangi programa ne yapılabilir', () => {
  for (const e of ['keepassxc', '1password', 'consent', 'tlk studio', 'ledger live']) expect(() => pc.judge('pc_bak', {}, w, x(e)), e).toThrow('kullanılmaz')
  for (const e of ['windowsterminal', 'cmd', 'regedit', 'pwsh']) { expect(() => pc.judge('pc_yaz', {}, w, x(e), hit('')), e).toThrow('yalnız bakılabilir'); expect(pc.judge('pc_bak', {}, w, x(e)).why).toContain('bakacak') }
  expect(() => pc.judge('pc_tikla', {}, w, x('chrome'), hit('Tamam'))).toThrow('web_ac'); expect(() => pc.judge('pc_tikla', {}, w, x('app', { yonetici: true }), hit('Tamam'))).toThrow('yönetici')
  expect(() => pc.judge('pc_tikla', {}, { ...w, perm: 'read' }, x('app'), hit('Tamam'))).toThrow('salt okunur'); expect(pc.judge('pc_tikla', {}, { ...w, perm: 'full' as any }, x('app'), hit('Tamam')).why).toContain('kullanacak')
  expect(() => pc.judge('pc_yaz', {}, w, x('app'), hit('', true))).toThrow('kullanıcı yazar'); expect(() => pc.judge('pc_yaz', {}, w, x('app'), hit('Kart Numarası'))).toThrow('kullanıcı yazar')
  expect(pc.judge('pc_tikla', {}, w, x('app'), hit('Sil')).why).toContain('“Sil”'); expect(pc.judge('pc_tikla', {}, w, x('app'), hit('')).why).toContain('okunamayan'); expect(pc.judge('pc_tikla', {}, w, x('systemsettings'), hit('Aç')).why).toContain('“Aç”'); expect(pc.judge('pc_pencere', { ne: 'kapat' }, w, x('app')).why).toContain('kapatacak')
})
test('aksanlı adlar, Dosya Gezgini ve küçültülmüş mağaza uygulaması', () => {
  for (const n of ['Şifre', 'ŞİFRE', 'Yeni s\u0327ifre', 'Güvenlik kodu', 'GÜVENLİK KODU', 'Parola', 'T.C. Kimlik No']) expect(() => pc.judge('pc_yaz', {}, w, x('app'), hit(n)), n).toThrow('kullanıcı yazar')
  for (const n of ['Gönder', 'GÖNDER', 'Öde', 'Ödeme yap', 'Sipariş ver', 'Satın al', 'Paylaş', 'Bağış yap', 'Yayınla', 'KALDIR', 'Delete', 'Uninstall', 'Sell', 'Çöpü boşalt', 'Temizle']) expect(pc.judge('pc_tikla', {}, w, x('app'), hit(n)).why, n).toContain(`“${n}”`)
  for (const n of ['Ödev', 'Model', 'Kaydet']) expect(pc.judge('pc_tikla', {}, w, x('app'), hit(n)).why, n).not.toContain(`“${n}”`)
  for (const n of ['kur.bat', 'Setup.EXE', 'a.lnk ']) expect(() => pc.judge('pc_tikla', {}, w, x('explorer'), { ...hit(n), tur: 'satır' }), n).toThrow('çalışır')
  for (const tur of ['satır', 'dal']) expect(pc.judge('pc_tikla', {}, w, x('explorer'), { ...hit('kur'), tur }).why).toContain('şunu açacak: “kur”'); expect(pc.judge('pc_tikla', {}, w, x('explorer'), hit('Aç')).why).toContain('“Aç”')
  expect(() => pc.judge('pc_yaz', {}, w, x('explorer', { sinif: '#32770', baslik: 'Çalıştır' }), hit('Aç:'))).toThrow('komut verilmez')
  for (const n of ['pc_bak', 'pc_resim', 'pc_tikla']) expect(() => pc.judge(n, {}, w, x('applicationframehost'), hit('Tamam'))).toThrow('geri getir'); expect(pc.judge('pc_pencere', { ne: 'geri' }, w, x('applicationframehost')).why).toContain('geri getirecek')
  expect(pc.judge('pc_bak', {}, w, x('chrome')).app).toBe('bak'); expect(pc.judge('pc_bak', {}, { ...w, perm: 'read' }, x('app')).app).toBe('bak'); expect(pc.judge('pc_tikla', {}, w, x('app'), hit('Tamam')).app).toBe('kullan')
  // Pencereyi küçültme izni içini okumaya yetmez.
  expect(pc.judge('pc_pencere', { ne: 'kucult' }, w, x('chrome')).app).toBe('pencere'); expect(pc.judge('pc_pencere', { ne: 'kucult' }, w, x('app')).app).toBe('kullan')
})
test('program adından bulma ve açılamayan dosyalar', () => {
  const l = [{ ad: 'Not Defteri', kimlik: 'n' }, { ad: 'Komut İstemi', kimlik: 'c' }, { ad: 'Windows PowerShell', kimlik: 'p' }, { ad: 'Hesap Makinesi', kimlik: 'h' }, { ad: 'Yardım', kimlik: 'https://x.com' }, { ad: 'Kayıt Defteri Düzenleyicisi', kimlik: 'k' }, { ad: 'Görev Yöneticisi', kimlik: 'g' }, { ad: 'Çalıştır', kimlik: 'r' }, { ad: 'Enpass', kimlik: 'e' }, { ad: 'RoboForm', kimlik: 'b' }, { ad: 'Keeper Password Manager', kimlik: 'm' }]
  expect(pc.pick(l, 'not defteri').kimlik).toBe('n'); expect(pc.pick(l, 'hesap').kimlik).toBe('h'); for (const n of ['komut istemi', 'powershell', 'yardım', 'kayıt defteri', 'görev yöneticisi', 'gorev yon', 'çalıştır', 'enpass', 'roboform', 'keeper']) expect(() => pc.pick(l, n), n).toThrow('açılmaz'); expect(() => pc.pick(l, 'yok')).toThrow('bulunamadı')
  const t = join(base, 'a.txt'), b = join(base, 'a.bat'); writeFileSync(t, 'x'); writeFileSync(b, 'x'); expect(pc.paper(t)).toContain('a.txt'); expect(() => pc.paper(b)).toThrow('çalışır'); expect(() => pc.paper('\\\\sunucu\\a.txt')).toThrow(); expect(() => pc.paper('a.txt')).toThrow('tam yolu')
})
test('kapalıyken hiçbir araç çalışmaz', async () => { conf.pc = undefined; await expect(pc.gate('pc_pencereler', {}, w)).rejects.toThrow('kapattı'); conf.pc = 'helper'; expect(pc.pcOn({ path: 'a' })).toBe(false); expect(pc.pcOn({ path: 'a', all: true })).toBe(WIN); conf.pc = 'all' })
// Gerçek bir Windows penceresi: ekranın dışında, öne gelmeden açılır.
const CS = `using System;using System.Windows.Forms;class F:Form{protected override bool ShowWithoutActivation{get{return true;}}protected override CreateParams CreateParams{get{var c=base.CreateParams;c.ExStyle|=0x08000000;return c;}}
F(){Text="Deneme penceresi";StartPosition=FormStartPosition.Manual;Location=new System.Drawing.Point(-6000,100);Width=500;Height=520;ShowInTaskbar=false;
var ad=new TextBox{AccessibleName="Ad",Top=10,Width=200};var cok=new TextBox{AccessibleName="Uzun",Top=40,Width=300,Height=80,Multiline=true};var sif=new TextBox{AccessibleName="Gizli",Top=130,UseSystemPasswordChar=true};var k=new CheckBox{Text="Kabul",Top=160};var s=new Label{Text="bekliyor",Top=200,Width=400};
var b=new Button{Text="Selamla",Top=230};b.Click+=(o,e)=>s.Text="Merhaba "+ad.Text+(k.Checked?" onaylı":"");var m=new Button{Text="Kutu",Top=260};m.Click+=(o,e)=>{var d=new F2();d.ShowDialog(this);s.Text="kutu bitti";};
var l=new ListBox{Top=300,Height=60,AccessibleName="Liste"};for(int i=0;i<40;i++)l.Items.Add("Öğe "+i);Shown+=(o,e)=>Controls.AddRange(new Control[]{ad,cok,sif,k,s,b,m,l});}
class F2:Form{public F2(){Text="Soru";StartPosition=FormStartPosition.Manual;Location=new System.Drawing.Point(-5800,200);var t=new Button{Text="Tamam",DialogResult=DialogResult.OK};Controls.Add(t);}}
[STAThread]static void Main(){Application.Run(new F());}}`
let kid: ChildProcess | undefined
afterAll(() => { kid?.kill(); pc.quit() })
/** Aracı uygulamadaki gibi önce izin kapısından geçirir. */
const go = async (n: 'bak' | 'resim' | 'tikla' | 'yaz' | 'pencere', a: any, path = w.path): Promise<any> => { const me = { ...w, path }, g = await pc.gate('pc_' + n, a, me); if (g) g.ok(); return pc.tools[n](a, me) }
test.skipIf(!WIN)('gerçek pencerede fare ve klavye oynamadan okur, yazar, basar', async () => {
  if (!existsSync('resources/desktop.exe')) execFileSync(process.execPath, ['tools/desktop.cjs'])
  const src = join(base, 'p.cs'), exe = join(base, 'deneme.exe'); writeFileSync(src, '\ufeff' + CS); execFileSync(join(process.env.WINDIR!, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'), ['/nologo', '/target:winexe', `/out:${exe}`, src]); kid = spawn(exe)
  let id = ''; for (let i = 0; i < 40 && !id; i++) { await new Promise((r) => setTimeout(r, 200)); id = /pencere (\d+) · [^·]* · Deneme penceresi/.exec(await pc.tools.pencereler())?.[1] ?? '' } expect(id).toBeTruthy()
  const front = async () => (await pc.drive('pencereler')).liste.find((y: any) => y.onde)?.exe, log: string[] = [String(await front())]
  const g = await pc.gate('pc_bak', { pencere: id }, w); expect(g && g.why).toContain('kullanacak')
  let t = await go('bak', { pencere: id }); const no = (n: string) => +(new RegExp(`\\[(\\d+)\\] [^“\\n]*“${n}”`).exec(t)?.[1] ?? 0)
  expect(await pc.gate('pc_yaz', { pencere: id, no: no('Ad'), metin: 'x' }, w)).toBe(false)
  await expect(pc.gate('pc_yaz', { pencere: id, no: no('Gizli'), metin: 'x' }, w)).rejects.toThrow('kullanıcı yazar'); await expect(go('yaz', { pencere: id, no: no('Gizli'), metin: 'x' })).rejects.toThrow('kullanıcı yazar')
  t = await go('yaz', { pencere: id, no: no('Ad'), metin: 'Dünya “ışık” 👋' }); t = await go('yaz', { pencere: id, no: no('Ad'), metin: '!', ekle: true }); t = await go('yaz', { pencere: id, no: no('Uzun'), metin: 'bir\niki' }); expect(t).toMatch(/bir\s+iki/)
  log.push(String(await front())); t = await go('tikla', { pencere: id, no: no('Kabul') }); log.push(String(await front())); expect(t).toMatch(/“Kabul” \(açık\)/); t = await go('tikla', { pencere: id, no: no('Selamla') }); expect(t).toContain('Merhaba Dünya “ışık” 👋! onaylı'); log.push(String(await front()))
  t = await go('tikla', { pencere: id, no: no('Kutu') }); expect(t).toContain('açılan pencere ya da menü: Soru'); log.push(String(await front())); t = await go('tikla', { pencere: id, no: no('Tamam') }); expect(t).toContain('kutu bitti')
  const r = await go('resim', { pencere: id }); expect(Buffer.from(r.resim, 'base64').subarray(0, 2).toString('hex')).toBe('ffd8'); expect(r.resim.length).toBeGreaterThan(4000); if (process.env.PC_RESIM) writeFileSync(process.env.PC_RESIM, Buffer.from(r.resim, 'base64'))
  log.push(String(await front())); expect(log.slice(1), log.join(' ')).not.toContain('deneme'); await expect(go('tikla', { pencere: id, no: 999 })).rejects.toThrow('numara')
  // Onay beklenirken öğe değişirse ve kapıdan geçilmemişse hiçbir şey yapılmaz; C# tarafı şifre alanını kendisi de reddeder.
  const at = async (n: string) => { const o = await pc.drive('oge', { pencere: id, no: no(n), gor: { exe: 'deneme' } }, 30000, w); return { exe: 'deneme', ad: o.ad, tur: o.tur, kimlik: o.kimlik } }
  t = await go('bak', { pencere: id }); const ad = await at('Ad'), sel = await at('Selamla')
  await expect(pc.tools.tikla({ pencere: id, no: no('Selamla') }, w)).rejects.toThrow('izin kapısından')
  for (const gor of [undefined, ad, { ...sel, ad: 'Sil' }, { ...sel, tur: 'kutu' }, { ...sel, exe: 'baska' }, { ...sel, kimlik: '1' }]) await expect(pc.drive('tikla', { pencere: id, no: no('Selamla'), gor }, 30000, w)).rejects.toThrow('Pencere değişti, yeniden bak')
  await expect(pc.drive('yaz', { pencere: id, no: no('Uzun'), metin: 'olmaz', gor: ad }, 30000, w)).rejects.toThrow('Pencere değişti'); await expect(pc.drive('yaz', { pencere: id, no: no('Gizli'), metin: 'x', gor: await at('Gizli') }, 30000, w)).rejects.toThrow('Şifre alanını')
  // Durdurma yalnız kendi işini keser: B'nin okuması sürer, A'nın sıradaki basışı hiç yapılmaz.
  const press = () => ({ pencere: id, no: no('Selamla'), gor: sel }), offA = new AbortController(), A = { path: 'a.chat', off: offA.signal }, B = { path: 'b.chat', off: new AbortController().signal }
  const okB = pc.drive('uygulamalar', {}, 30000, B), badA = expect(pc.drive('tikla', press(), 30000, A)).rejects.toThrow('Durduruldu'); offA.abort(); await badA; expect((await okB).liste.length).toBeGreaterThan(0); await expect(pc.drive('tikla', press(), 30000, A)).rejects.toThrow('Durduruldu')
  const okB2 = pc.drive('uygulamalar', {}, 30000, B), badA2 = expect(pc.drive('tikla', press(), 30000, { path: 'a.chat' })).rejects.toThrow('Durduruldu'); pc.release('a.chat'); await badA2; expect((await okB2).liste.length).toBeGreaterThan(0); t = await go('bak', { pencere: id }); expect(t).toContain('kutu bitti')
  // Numaralar sohbete özeldir: B kutuyu açıp yeniden bakınca listesi kayar, A'nın numarası yine gördüğü düğmedir.
  const mine = no('Selamla'), aim = (n: number, path: string) => pc.drive('oge', { pencere: id, no: n, gor: { exe: 'deneme' } }, 30000, { path }); await go('bak', { pencere: id }, 'b.chat'); pc.release('a.chat')
  const tb = await go('tikla', { pencere: id, no: no('Kutu') }, 'b.chat'), ok = +/\[(\d+)\] [^“\n]*“Tamam”/.exec(tb)![1]; expect(tb).not.toContain(`[${mine}] düğme “Selamla”`); expect((await aim(mine, 'a.chat')).ad).toBe('Selamla'); expect((await aim(ok, 'b.chat')).ad).toBe('Tamam'); await expect(aim(1, 'c.chat')).rejects.toThrow('önce pencereye bak')
  await go('tikla', { pencere: id, no: ok }, 'b.chat'); pc.release('b.chat')
  // Sohbete ulaşmayan bakışın numaraları kullanılmaz.
  await pc.drive('bak', { pencere: id, gor: { exe: 'deneme' } }, 30000, { path: 'a.chat' }); await expect(aim(mine, 'a.chat')).rejects.toThrow('önce pencereye bak'); t = await go('bak', { pencere: id })
  // İzin sorusu açıkken adı değişen sohbetin izni ve sırası yeni ada geçer; silinirse izin yazılmaz, iş yapılmaz.
  const sor = (path: string) => pc.gate('pc_bak', { pencere: id }, { ...w, path }), d = { ...w, path: 'd.chat' }, da = { pencere: id, ne: 'geri' }, gd = await pc.gate('pc_pencere', da, d); expect(gd).toBeTruthy(); pc.moved('d.chat', 'e.chat'); if (gd) gd.ok()
  expect(await sor('d.chat')).toBeTruthy(); expect(await sor('e.chat')).toBe(false); await pc.tools.pencere(da, d); expect(pc.holder()).toBe('e.chat'); pc.release('e.chat'); expect(pc.holder()).toBe('')
  const f = { ...w, path: 'f.chat' }, fa = { pencere: id, ne: 'geri' }, gf = await pc.gate('pc_pencere', fa, f); pc.gone('f.chat'); if (gf) gf.ok(); expect(await sor('f.chat')).toBeTruthy(); await expect(pc.tools.pencere(fa, f)).rejects.toThrow('Durduruldu'); expect(pc.holder()).toBe('')
  // Adı değişen sohbetin numaraları sürer; eski adla açılan yenisine geçmez.
  await go('bak', { pencere: id }, 'g.chat'); pc.moved('g.chat', 'h.chat'); expect((await aim(mine, 'h.chat')).ad).toBe('Selamla'); await expect(aim(mine, 'g.chat')).rejects.toThrow('önce pencereye bak')
  // Zaman aşımı: bekleyen öteki iş asılı kalmaz, yeni süreç çalışır.
  const late = expect(pc.drive('uygulamalar', {}, 1)).rejects.toThrow('cevap vermedi'), rest = expect(pc.drive('pencereler')).rejects.toThrow('kapandı'); await Promise.all([late, rest]); expect((await pc.drive('pencereler')).liste.length).toBeGreaterThan(0)
  // Silinen sohbetin izni aynı adlı yenisine geçmez.
  expect(await pc.gate('pc_bak', { pencere: id }, { ...w })).toBe(false); pc.moved('a.chat', 'k/a.chat'); expect(await pc.gate('pc_bak', { pencere: id }, { ...w, path: 'k/a.chat' })).toBe(false); pc.gone('k'); expect(await pc.gate('pc_bak', { pencere: id }, { ...w, path: 'k/a.chat' })).toBeTruthy()
  // Yalnız bakma izni sonradan yazmaya yetmez.
  const r1 = await pc.gate('pc_bak', { pencere: id }, { ...w, perm: 'read' }); expect(r1 && r1.why).toContain('bakacak'); if (r1) r1.ok(); expect(await pc.gate('pc_bak', { pencere: id }, { ...w, perm: 'read' })).toBe(false); const r2 = await pc.gate('pc_pencere', { pencere: id, ne: 'kucult' }, { ...w }); expect(r2 && r2.why).toContain('tıklayacak ve yazacak')
  t = await go('pencere', { pencere: id, ne: 'kapat' }); expect(t).toBe('Kapandı')
}, 90000)
