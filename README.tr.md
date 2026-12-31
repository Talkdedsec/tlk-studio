<div align="center">

<img src="docs/img/logo.png" width="112" alt="TLK Studio logosu: siyah gözlü, halkalı yeşil yıldız">

# TLK Studio

**Claude, Codex ve Gemini'yi tek tuvalde yan yana çalıştır.**<br>
Aynı anda birden çok yapay zekâyla çalışanlar için ücretsiz çalışma alanı. Windows için; Mac ve Linux sürümleri yeni.

[**İndir**](https://github.com/Talkdedsec/tlk-studio/releases/latest) · [**Site**](https://talkdedsec.github.io/tlk-studio/) · [**Kılavuz**](https://talkdedsec.github.io/tlk-studio/guide.html) · [Önce bilmen gerekenler](#önce-bilmen-gerekenler) · [English](README.md)

<img src="docs/img/canvas.tr.webp" width="920" alt="Bir TLK Studio tuvali: Claude ve Codex ile birbirine bağlı iki sohbet, iki sohbet daha, sürüm listesi ve ilerleme kartı">

</div>

## Neden TLK Studio

- **Hepsini bir arada gör.** Her sohbet bir karttır. Notlarının, web sayfalarının, terminallerin ve çizimlerin yanına koy; uzaklaşınca bütün projeyi gör.
- **Sırayla çalıştır.** Bir sohbetten ötekine ok çiz, **Başlat**'a bas. Biri yazar, öteki denetler; denetleyen onaylayınca ya da sınır dolunca durur.
- **Elindeki hesapları kullan.** TLK Studio, bilgisayarındaki resmi Claude Code, Codex ve Antigravity (Gemini) programlarını çalıştırır. Bir şey satmaz, kendi hesabı yoktur.
- **Ne yapabileceklerine sen karar ver.** Her sohbet salt okunur, önce soran, düzenleyebilen ya da sınırsız olur. Neyin değiştiğini görür, dosya dosya geri alırsın.
- **İşin sıradan dosyalarda kalır.** Sohbetler, notlar ve tuvaller seçtiğin klasördedir. Notlar düz Markdown'dır, tuvaller açık JSON Canvas biçimini kullanır.

<img src="docs/img/canvas.gif" width="800" alt="Bütün tuvalden tek bir sohbete yakınlaşma ve geri uzaklaşma">

## İçinde ne var

| Bölüm | Ne yapar |
|---|---|
| **Tuval** | Sohbet, not, web sayfası, terminal, çizim, resim ve canlı klasör kartları. Çerçeveler, oklar, hazır masalar |
| **Akışlar** | Oklar cevabı sonrakine taşır. Denetleyen adım, iş dağıtan şef, zamanlama; tur, süre ve token sınırı |
| **Görev panosu** | İşleri kart olarak yaz, bir yapay zekânın üstüne bırak. GitHub'daki açık kayıtlar göreve döner; biten iş, sen gördükten sonra istek (pull request) olarak geri gider |
| **Yarış** | Aynı iş, iki ila dört yapay zekâya ayrı kopyalarda. Dosya dosya karşılaştır, birini al |
| **Gün özeti** | Bugün hangi yapay zekâ ne yaptı, ne harcadı, ne yarım kaldı |
| **Odak** | Birkaç sohbet tek ekranda. Hepsine aynı anda aynı şeyi sor |
| **Sohbetler** | Dallanma, geri dönme, zamanlı ileti, resim ve dosya, birden çok klasör, ayrı Git kopyası |
| **İçindeki tarayıcı** | Yapay zekâ sayfayı açar, okur, tıklar. Satın alma, gönderme ve silmeden önce sorar |
| **Programı tanıyan sohbetler** | Verdiğin yetki içinde kart ekler, tuvali düzenler, başka sohbet başlatır, terminali okur |
| **Ses** | Yazmak yerine konuş. Ses bilgisayarında tanınır, dışarı çıkmaz |
| **Telefon** | Aynı Wi-Fi'daki telefonundan sohbetleri oku, soruları cevapla |
| **Gerisi** | Her şeyde arama, eklentiler, temalar, değiştirilebilir kısayollar, kalan hakkın, Türkçe ve İngilizce |

<img src="docs/img/race.tr.webp" width="820" alt="Yarış: iki yapay zekânın aynı iş için sonucu, dosya dosya yan yana">

<img src="docs/img/focus.tr.webp" width="820" alt="Odak: Claude, Codex ve Gemini ile üç sohbet yan yana">

## Kurulum

Windows 11 ya da güncel bir Mac veya Linux, bir de en az bir yapay zekâ programı gerekir. TLK Studio ilk açılışta senin için kurup giriş ekranını açabilir. Kendin kurmak istersen:

```powershell
winget install Anthropic.ClaudeCode
```

```powershell
winget install OpenAI.Codex
```

```powershell
winget install Google.AntigravityCLI
```

Mac ve Linux'ta sahiplerinin tek satırlık kurulumu var:

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

```bash
curl -fsSL https://chatgpt.com/codex/install.sh | sh
```

```bash
curl -fsSL https://antigravity.google/cli/install.sh | bash
```

1. Terminalde `claude`, `codex` ya da `agy` çalıştırıp her birine bir kez giriş yap.
2. [Son sürümden](https://github.com/Talkdedsec/tlk-studio/releases/latest) Windows'ta `TLK-Studio-Setup` (yönetici izni istemez), Mac'te `.dmg`, Linux'ta `.deb` ya da `.AppImage` dosyasını indirip aç.
3. İşlerin için bir klasör ve bir yapay zekâ seç, hazır masalardan biriyle başla.

GitHub Copilot CLI ve OpenCode kuruluysa listede çıkar. [Agent Client Protocol](https://agentclientprotocol.com) kullanan başka bir yapay zekâyı da ekleyebilirsin.

> [!NOTE]
> Kurulum dosyaları imzalı değil, bu yüzden Windows SmartScreen ya da macOS uyarı gösterebilir. Mac'te Sistem Ayarları, Gizlilik ve Güvenlik bölümünden izin ver. İstersen [kendin derleyebilirsin](#kaynaktan-derleme).

## Örnek: yazar ve denetçi

1. Boş tuvalde **Yazar ve denetçi** masasını seç.
2. İşi ilk sohbete yaz, örneğin *“Telefon çevrimdışı kalınca kayıtlar kayboluyor. Düzelt ve bir test ekle.”*
3. Çerçevedeki **Başlat**'a bas. Yazarın cevabı denetçiye gider; denetçi onaylar ya da notlarıyla geri yollar.
4. Döngü, sınırı değiştirmezsen üç turda durur. **Durdur** her an bitirir.

| Kısayol | Ne yapar |
|---|---|
| <kbd>Ctrl</kbd>+<kbd>K</kbd> | Her şeyde ara |
| <kbd>Ctrl</kbd>+<kbd>N</kbd> | Yeni sohbet |
| <kbd>Ctrl</kbd>+<kbd>J</kbd> | Seni bekleyen sohbete git |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>D</kbd> | Sesle yazmayı başlat ya da bitir |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>E</kbd> | Dosyaları göster |

Bütün kısayolları Ayarlar'dan değiştirebilirsin.

## Önce bilmen gerekenler

- **Yapay zekâlar gerçek dosyalarda çalışır.** *Sınırsız* ayarlı sohbet komutları sormadan çalıştırabilir. *Önce sor* ile başla, projeni Git'te tut.
- **Yapay zekâlar ayrı ürünlerdir.** İletilerin, kendi programları üzerinden Anthropic, OpenAI ya da Google'a gider; onların koşulları ve senin üyeliğin geçerlidir.
- **Telefon sayfası şifreli değildir.** Sen açana kadar kapalıdır, yalnız ev ağın içindir. Telefondan Sınırsız seçilemez.
- **Ses bir kez indirme ister.** Yalnız açarsan, en çok yaklaşık 1,3 GB. Kısa bir cümle NVIDIA kartta yarım saniye kadar sürer, kart yoksa daha uzun.
- **Uzak klasörler biraz daha az iş yapar.** Başka bir makinedeki (SSH) klasörde çalışan sohbetlerde geri alma ve ayrı kopya yoktur. Sunucu bağlantı yönlendirmeye izin veriyorsa programın araçlarını kullanabilirler, her değişikliği önce sana sorarlar.
- **GitHub işleri `gh` ister.** [GitHub CLI](https://cli.github.com) kurup bir kez giriş yap. Bir dosyada anahtar varmış gibi görünüyorsa gönderim durur, yine de listeye kendin de bak.
- **Sürüm daha 0.1.** En çok denenen Windows 11'dir. Mac ve Linux sürümleri Apple işlemcili ve Intel Mac'lerde ve Ubuntu'da otomatik kurulup deneniyor (sohbet, akış ve gerçek bir SSH sunucusu dahil), ama henüz günlük işte kullanan olmadı. Telefon ve canlı mikrofon az denendi.

Kullanım takibi yoktur. Yapay zekâlar ve açtığın sayfalar dışında program, günde bir kez yeni sürüm için GitHub'a bakar (kapatabilirsin). Yeni sürümü yalnız sen düğmeye basınca, dosyayı denetleyip kurar. İstersen ses dosyalarını indirir. Ayrıntısı [SECURITY.md](SECURITY.md) içinde.

## Kaynaktan derleme

[Node.js](https://nodejs.org) 22.12 ya da yenisi gerekir.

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

Kurulum dosyası `dist` içinde çıkar. Mac'te `npm run dist:mac`, Linux'ta `npm run dist:linux` kullan. `npm run dev` programı kaynaktan açar, `npm test` testleri çalıştırır. Arayüz Türkçe yazılır, çevirisi `src/shared/en.json` içindedir; eksik çeviri olursa test kalır.

## Lisans ve bağlantılar

[MIT](LICENSE). Kullanılan paketlerin lisansları [THIRD-PARTY.txt](THIRD-PARTY.txt) içinde.

Claude, Codex, Gemini, Copilot ve OpenCode adları ve logoları sahiplerine aittir. TLK Studio bağımsız bir projedir, onlarla bağlantısı yoktur.

Yapan: Talkdedsec · [talkdedsec.com](https://talkdedsec.com) · [github.com/Talkdedsec](https://github.com/Talkdedsec)
