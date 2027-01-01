<div align="center">

<img src="docs/img/logo.png" width="112" alt="TLK Studio logosu: siyah gözlü, halkalı yeşil yıldız">

# TLK Studio

**Claude, Codex ve Gemini’yi tek tuvalde yan yana çalıştır.**<br>
Aynı anda birden çok yapay zekâyla çalışanlar için ücretsiz çalışma alanı. Windows için; Mac ve Linux sürümleri yeni.

[**İndir**](https://github.com/Talkdedsec/tlk-studio/releases/latest) · [**Site**](https://talkdedsec.github.io/tlk-studio/) · [**Kılavuz**](https://talkdedsec.github.io/tlk-studio/guide.html) · [Önce bilmen gerekenler](#önce-bilmen-gerekenler) · [English](README.md)

<img src="docs/img/canvas.tr.webp" width="920" alt="Bir TLK Studio tuvali: Claude ve Codex ile birbirine bağlı iki sohbet, iki sohbet daha, sürüm listesi ve ilerleme kartı">

</div>

> [!NOTE]
> İlk sürüm ve site henüz yayında değil; İndir, Site ve Kılavuz bağlantıları şimdilik açılmaz. O zamana kadar [kaynaktan derleyebilirsin](#kaynaktan-derleme).

## Neden TLK Studio

- **Hepsini bir arada gör.** Her sohbet bir karttır. Notlarının, web sayfalarının, terminallerinin ve çizimlerinin yanına koy; uzaklaşınca bütün projeyi gör.
- **Sırayla çalıştır.** Bir sohbetten ötekine ok çiz, **Başlat**’a bas. Biri yazar, öteki denetler; denetleyen onaylayınca ya da sınır dolunca durur.
- **Elindeki hesapları kullan.** TLK Studio, bilgisayarındaki resmî Claude Code, Codex ve Antigravity (Gemini) programlarını çalıştırır. Bir şey satmaz, kendi hesabı yoktur.
- **Ne yapabileceklerine sen karar ver.** Her sohbetin yetkisini seçersin: Salt okunur, Önce sor, Düzenleyebilir ya da Sınırsız. Neyin değiştiğini görür, dosya dosya geri alırsın.
- **İşin sıradan dosyalarda kalır.** Sohbetler, notlar ve tuvaller seçtiğin klasördedir. Notlar düz Markdown’dır, tuvaller açık JSON Canvas biçimini kullanır.

<img src="docs/img/canvas.gif" width="800" alt="Bütün tuvalden tek bir sohbete yakınlaşma ve geri uzaklaşma">

## İçinde ne var

| Bölüm | Ne yapar |
|---|---|
| **Tuval** | Sohbet, not, web sayfası, terminal, çizim, resim ve canlı klasör kartları. Çerçeveler, oklar, hazır masalar |
| **Proje dosyaları tuvalde** | Klasörü ya da kod dosyasını sohbetin yanına koy, orada düzenle, değiştikçe gör. Sağ tıkla dosyanın konumunu göster, düzenleyicide aç, adını değiştir ya da kopyala |
| **Akışlar** | Oklar cevabı sonrakine taşır. Denetleyen adım, hata olunca izlenecek ayrı yol, iş dağıtan şef, zamanlama; tur, süre ve token sınırı |
| **Görev panosu** | İşleri kart olarak yaz, bir yapay zekânın üstüne bırak. GitHub’daki açık sorun kayıtları göreve döner; biten işi gördükten sonra birleştirme isteği (pull request) olarak gönderirsin |
| **Yarış** | Aynı işi iki ila dört yapay zekâya ayrı kopyalarda yaptır. Dosya dosya karşılaştır, birini al |
| **Gün özeti** | Bugün hangi yapay zekâ ne yaptı, ne kadar hak harcadı, ne yarım kaldı |
| **Odak** | Birkaç sohbet tek ekranda. Hepsine aynı anda aynı şeyi sor |
| **Sohbetler** | Dallanma, geri dönme, zamanlanmış ileti, resim ve dosya, birden çok klasör, ayrı Git kopyası |
| **İstediğini yaptır** | Sohbete bir oyun, araç ya da programın kendisinde bir değişiklik söyle: panel, düğme, komut, başka bir görünüm. Yapar, orada kullanırsın. Modlar tek dosya olarak paylaşılır |
| **Başka programdan geçiş** | Claude Code, Claude Desktop, Codex, Cursor, VS Code ve başkalarındaki becerileri, MCP bağlantılarını ve API’leri getir. Neyin eksik olduğunu bir yapay zekâya incelet |
| **İstediğin model** | Anahtarını yazıp OpenAI, Anthropic, Gemini, OpenRouter, DeepSeek, Mistral ya da OpenAI uyumlu başka bir adres ekle. Ollama ve LM Studio anahtar istemez. Codex programı üzerinden çalışır |
| **Yerleşik tarayıcı** | Yapay zekâ sayfayı açar, okur, tıklar. Yetkisi Sınırsız değilse satın almadan, göndermeden ve silmeden önce sorar |
| **Kendi tarayıcın** | Video paylaşmak gibi, hesabınla yapılan işler için. Yapay zekâ dosyayı yükler, açıklamayı yazar. Her dosya ve son düğme için sorar; yetkisi Sınırsız değilse her site için de. Sen açana kadar kapalıdır |
| **Programı tanıyan sohbetler** | Ne istediğini söyle, aracı sohbet seçer. Kart ekler, tuvali düzenler, başka sohbet başlatır, terminali okur, sekme açar, iki dosyayı yan yana koyar, paneli ya da ayar sayfasını gösterir. Programı içeriden kullanır; faren ve klavyen sende kalır. Birkaç adımı tek seferde yapabilir, böylece daha az gidip gelir ve daha az token harcar. Verdiğin yetkiyi aşmaz |
| **Alt sohbetler** | Yapay zekâ büyük işi parçalara böler, kurulu yapay zekâlardan herhangi biriyle en çok altı alt sohbeti aynı anda çalıştırır, cevaplarını toplar. Birine kendininkinden geniş yetki verecekse önce sana sorar |
| **Her yerden aç** | TLK Studio açıkken <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Boşluk</kbd>, hangi programda olursan ol küçük Yardımcı penceresini getirir. <kbd>Esc</kbd> gizler |
| **Başka programlar** | Yalnız Windows’ta. Yapay zekâ, açık programlarındaki düğmelere basar, yazı alanlarını doldurur; fareni ve klavyeni oynatmaz. Her program için sorar. Sen açana kadar kapalıdır |
| **Ses** | Yazmak yerine konuş ya da Yardımcı’yla ellerini kullanmadan konuş: söylediğini yapar, cevabı sesli okur. Ses bilgisayarında tanınır, dışarı çıkmaz |
| **Telefon** | Aynı ağdaki telefonundan sohbetleri oku, soruları cevapla |
| **Gerisi** | Her şeyde arama, temalar, değiştirilebilir kısayollar, kalan hakkın, Türkçe ve İngilizce |

<img src="docs/img/mods.tr.webp" width="820" alt="Tek iletiyle yapılan günlük hedefler paneli, onu yapan sohbetin yanında">

<img src="docs/img/race.tr.webp" width="820" alt="Yarış: iki yapay zekânın aynı iş için ürettiği sonuçlar, dosya dosya yan yana">

<img src="docs/img/focus.tr.webp" width="820" alt="Odak: Claude, Codex ve Gemini ile üç sohbet yan yana">

## Kurulum

Windows 11 ya da güncel bir Mac veya Linux, bir de en az bir yapay zekâ programı gerekir. TLK Studio ilk açılışta yapay zekâ programını kurup giriş ekranını açabilir. Kendin kurmak istersen:

```powershell
winget install Anthropic.ClaudeCode
```

```powershell
winget install OpenAI.Codex
```

```powershell
winget install Google.AntigravityCLI
```

Mac ve Linux’ta her program tek satırla kurulur:

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

```bash
curl -fsSL https://chatgpt.com/codex/install.sh | sh
```

```bash
curl -fsSL https://antigravity.google/cli/install.sh | bash
```

1. Kurduğun her programı terminalde (`claude`, `codex`, `agy`) çalıştırıp bir kez giriş yap.
2. [Son sürümden](https://github.com/Talkdedsec/tlk-studio/releases/latest) Windows’ta `TLK-Studio-Setup` (yönetici izni istemez), Mac’te `.dmg`, Linux’ta `.deb` ya da `.AppImage` dosyasını indirip aç.
   Windows’ta kurmadan da kullanabilirsin: `TLK-Studio-Portable` dosyasını istediğin yere çıkar, `TLK Studio.exe`’yi aç. Ayarlar ve sohbetler o klasörde kalır. Kendi kendine güncellenmez.
3. İşlerin için bir klasör ve bir yapay zekâ seç, hazır masalardan biriyle başla.

GitHub Copilot CLI ve OpenCode kuruluysa listede çıkar. [Agent Client Protocol](https://agentclientprotocol.com) kullanan başka bir yapay zekâyı da ekleyebilirsin.

> [!NOTE]
> Kurulum dosyaları imzalı değil, bu yüzden Windows SmartScreen ya da macOS uyarı gösterebilir. Mac’te Sistem Ayarları, Gizlilik ve Güvenlik bölümünden izin ver. İstersen [kendin derleyebilirsin](#kaynaktan-derleme).

## Örnek: yazar ve denetçi

1. Boş tuvalde **Yazar ve denetçi** masasını seç.
2. İşi ilk sohbete yaz, örneğin *“Telefon çevrim dışı kalınca kayıtlar kayboluyor. Düzelt ve bir test ekle.”*
3. Çerçevedeki **Başlat**’a bas. Yazarın cevabı denetçiye gider; denetçi onaylar ya da notlarıyla geri yollar.
4. Döngü, sınırı değiştirmezsen üç turda durur. **Durdur** ile istediğin an bitirirsin.

| Kısayol | Ne yapar |
|---|---|
| <kbd>Ctrl</kbd>+<kbd>K</kbd> | Her şeyde ara |
| <kbd>Ctrl</kbd>+<kbd>N</kbd> | Yeni sohbet |
| <kbd>Ctrl</kbd>+<kbd>J</kbd> | Seni bekleyen sohbete git |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>D</kbd> | Sesle yazmayı başlat ya da bitir |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd> | Yardımcı’yla sesle konuş, kapat |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>E</kbd> | Dosyaları göster |
| <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Boşluk</kbd> | Küçük Yardımcı penceresini her programdan aç |

Bunları ve öteki ana kısayolları Ayarlar’dan değiştirebilirsin.

## Önce bilmen gerekenler

- **Yapay zekâlar gerçek dosyalarda çalışır.** *Sınırsız* ayarlı sohbet komutları sormadan çalıştırabilir. *Önce sor* ile başla, projeni Git’te tut.
- **Yapay zekâlar ayrı ürünlerdir.** İletilerin, kendi programları üzerinden Anthropic, OpenAI ya da Google’a gider; onların koşulları ve senin üyeliğin geçerlidir.
- **Modlar bilgisayarında çalışır.** Her mod kurulmadan önce ne istediğini gösterir, yalnız bildirdiği sitelere bağlanır, her yeni komutu sorar. Yalnız güvendiğin kişinin dosyasını kur. <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd> hepsini kapatır.
- **Başka programları kullanmanın sınırları vardır.** Yalnız Windows’ta ve yalnız izin veren programlarda çalışır; bazıları düğmelerini hiç bildirmez. Bilinen şifre kasaları hiç açılmaz ve okunmaz. Terminal ve tarayıcı pencerelerine yalnız bakılabilir, yönetici olarak çalışan programlar kullanılamaz. Şifre ve kart bilgilerini sen yazarsın. Yapay zekânın pencerede okudukları, iletilerin gibi onun şirketine gider.
- **Telefon sayfası şifreli değildir.** Sen açana kadar kapalıdır, yalnız ev ağın içindir. Telefondan Sınırsız seçilemez.
- **Sesle yazma için bir kez dosya iner.** Yalnız sen açarsan, en çok 1,3 GB kadar. Mac ve Linux’ta önce bir kez `brew install whisper-cpp` çalıştır. NVIDIA kartla kısa bir cümle yarım saniye kadar sürer, kart yoksa daha uzun.
- **Uzak klasörlerde bazı özellikler yoktur.** Başka bir makinedeki (SSH) klasörde çalışan sohbetlerde geri alma ve ayrı kopya yoktur. Sunucu bağlantı noktası yönlendirmeye izin veriyorsa programın araçlarını kullanabilirler, her değişikliği önce sana sorarlar.
- **Değişiklik listesi ve ayrı kopya için Git 2.31 ya da daha yenisi gerekir.**
- **GitHub işleri `gh` ister.** [GitHub CLI](https://cli.github.com) kurup bir kez giriş yap. Bir dosyada anahtar varmış gibi görünüyorsa gönderim durur, yine de listeye kendin de bak.
- **Sürüm daha 0.1.** En çok denenen Windows 11’dir. Mac ve Linux sürümleri Apple ve Intel işlemcili Mac’lerde, ayrıca Ubuntu’da otomatik kurulup deneniyor (sohbet, akış ve gerçek bir SSH sunucusu dâhil) ama henüz günlük işte kullanan olmadı. Telefon sayfası ve gerçek mikrofonla konuşma az denendi.

Kullanım takibi yoktur. Yapay zekâlar ve açtığın sayfalar dışında program, günde bir kez yeni sürüm için GitHub’a bakar (kapatabilirsin). Yeni sürümü yalnız sen düğmeye basınca indirir, dosyayı denetler ve kurar. İstersen ses dosyalarını indirir. Ayrıntısı [SECURITY.md](SECURITY.md) içinde.

## Kaynaktan derleme

[Node.js](https://nodejs.org) 22.12 ya da yenisi gerekir. Linux’ta ayrıca Python 3, make ve bir C++ derleyicisi gerekir (`sudo apt install python3 make g++`).

```powershell
git clone https://github.com/Talkdedsec/tlk-studio.git
```

```powershell
cd tlk-studio
```

```powershell
npm ci
```

```powershell
npm run dist
```

Kurulum dosyası `dist` içinde çıkar. Mac’te `npm run dist:mac`, Linux’ta `npm run dist:linux` kullan. `npm run dev` programı kaynaktan açar, `npm test` testleri çalıştırır. Arayüz Türkçe yazılır, çevirisi `src/shared/en.json` içindedir; eksik çeviri olursa test başarısız olur.

## Lisans ve bağlantılar

[MIT](LICENSE). Kullanılan paketlerin lisansları [THIRD-PARTY.txt](THIRD-PARTY.txt) içinde.

Claude, Codex, Gemini, Copilot ve OpenCode adları ve logoları sahiplerine aittir. TLK Studio bağımsız bir projedir, onlarla bağlantısı yoktur.

Yapan: Talkdedsec · [talkdedsec.com](https://talkdedsec.com) · [github.com/Talkdedsec](https://github.com/Talkdedsec)
