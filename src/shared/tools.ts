/** Araçların ekranda görünen adları; sohbetlerde teknik ad gösterilmez. */
const NAMES: Record<string, string> = {
  neredeyim: 'Bulunduğu yere baktı', gor: 'Görüntüsüne baktı', soru_sor: 'Sana soru', not_duzelt: 'Notu düzeltme', sohbet_degisiklik: 'Değişikliklere baktı', resim_ekle: 'Resim ekleme', beceri_yaz: 'Beceri kaydetme', web_boyut: 'Ekran boyu', sohbetler: 'Sohbetlere baktı', sohbet_oku: 'Sohbeti okudu', sohbet_ac: 'Yeni sohbet', sohbet_gonder: 'Sohbete ileti', sohbet_bekle: 'Sohbeti bekledi', sohbet_durdur: 'Sohbeti durdurma', sohbet_ayarla: 'Sohbet ayarı', yapay_zekalar: 'Yapay zekâlara baktı',
  kasa: 'Dosyalara baktı', ara: 'Arama', not_oku: 'Notu okudu', not_yaz: 'Not yazma', klasor_ac: 'Yeni klasör', tasi: 'Taşıma', sil: 'Silme', tuval_ac: 'Yeni tuval', tuval_oku: 'Tuvale baktı', tuvale_koy: 'Tuvale koyma', tuvalden_kaldir: 'Tuvalden kaldırma', cerceve: 'Çerçeve', akis_kur: 'Akış kurma', akis_baslat: 'Akışı başlatma', akis_durdur: 'Akışı durdurma', odak_ac: 'Odak açma', goster: 'Ekranda gösterme', gorunum: 'Görünüm', kullanim: 'Kullanıma baktı', bagla: 'Kartları bağlama', kart_bicim: 'Kart biçimi', tuval_diz: 'Kartları dizme', akis_durum: 'Akışa baktı', akis_duraklat: 'Akışı duraklatma', akis_ayarla: 'Akış ayarı', odak_duzenle: 'Odağı değiştirme', cizim_yaz: 'Çizim', kart_veri_oku: 'Kart verisini okudu', kart_veri_yaz: 'Kart verisi yazma', terminal_ac: 'Yeni terminal', terminal_calistir: 'Terminalde komut', terminal_oku: 'Terminali okuma', zamanla: 'İleti zamanlama', zamanlananlar: 'Zamanlananlara baktı', zaman_iptal: 'Zamanı iptal', beceriler: 'Becerilere baktı', beceri_oku: 'Beceriyi okudu', cop: 'Çöpe baktı', geri_getir: 'Çöpten geri getirme', proje_bagla: 'Proje bağlama', kalan_hak: 'Kalan hakka baktı',
  pano_oku: 'Panoya baktı', pano_ac: 'Yeni pano', pano_yaz: 'Panoya yazma', pano_baslat: 'Görevi başlatma', yaris_oku: 'Yarışa baktı', gun_ozeti: 'Gün özetine baktı',
  web_ac: 'Sayfa açma', web_oku: 'Sayfayı okudu', web_tikla: 'Sayfada tıklama', web_yaz: 'Sayfada yazma', web_tus: 'Sayfada tuş', web_geri: 'Önceki sayfa', web_resim: 'Sayfanın resmi', web_hatalar: 'Sayfa hatalarına baktı', web_kapat: 'Sayfayı kapatma'
}
export const toolName = (n: string) => NAMES[n] ?? n.replace(/_/g, ' ')
/** Adım başlığındaki araç adını okunur hale getirir: mcp__tlkstudio__not_yaz, "tlkstudio: not_yaz", select:… */
export const readable = (t: string) => {
  if (/^select:|[\\/]mcp[\\/]tlkstudio[\\/][\w-]+\.json$/.test(t)) return 'Araçlarını hazırladı'
  const m = /^mcp__(.+?)__([\w-]+)$/.exec(t) ?? /^(tlkstudio|atolye): ([\w-]+)$/.exec(t); if (!m) { const g = /^MCP Tool ([\w-]+)$/.exec(t); return g ? toolName(g[1]) : t }
  return m[1] === 'tlkstudio' || m[1] === 'atolye' ? toolName(m[2]) : `${m[1]}: ${m[2].replace(/_/g, ' ')}`
}
