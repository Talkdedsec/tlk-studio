# Security

## Reporting

Please do not open a public issue for a vulnerability. Use **Security → Report a vulnerability** on this repository.

## What to know

- TLK Studio installs without admin rights. It writes to its own data folder (`%APPDATA%\TLK Studio`, `~/Library/Application Support/TLK Studio` or `~/.config/TLK Studio`) and to the workspace folder you choose.
- It starts the agent programs installed on your computer and does not read their sign-in files. Keys you type for your own endpoints or connections are encrypted with the system's own key store (DPAPI, Keychain or the Linux keyring); without one they are not saved.
- *Unrestricted* lets an agent run commands without asking. The app shows this in the chat. Permissions are recorded outside the workspace: if someone sends you a chat file marked as Unrestricted, it opens as *Ask first*.
- Agents reach the app's own tools through a local address on this computer, with a random key for each chat. Terminal commands, linking folders and touching what a chat did not make itself ask you first, unless you chose Unrestricted.
- For a remote folder the app opens a port on the server, reachable only from that server, that leads back to its tools. The chat's key is kept there in a file only your user can read and is deleted when the chat closes. Whatever the chat's permission, each change to this computer asks first. Your other connections and keys are never sent to the server.
- In the built-in browser an agent does not fill in password, card or ID fields, and buttons such as buy, send and delete ask first. This recognises common cases, not all of them.
- The phone page is off by default. When on, it is served over plain HTTP on your local network. Pairing uses a one-time code, a phone cannot choose Unrestricted, and you can remove a phone at any time. Do not open its port to the internet.
- HTML cards and plugins run in a closed frame without access to Node or your files.
- Voice files are downloaded from Hugging Face and GitHub when you ask for them, and their checksums are compared with the ones built into the app.

---

# Güvenlik

Açığı herkese açık bir issue olarak yazma; bu deponun **Security → Report a vulnerability** bölümünü kullan.

- TLK Studio yönetici izni olmadan kurulur. Yalnız kendi veri klasörüne (`%APPDATA%\TLK Studio`, `~/Library/Application Support/TLK Studio` ya da `~/.config/TLK Studio`) ve seçtiğin çalışma klasörüne yazar.
- Bilgisayarında kurulu yapay zekâ programlarını başlatır, giriş dosyalarını okumaz. Kendi adreslerin ve bağlantıların için yazdığın anahtarlar sistemin kendi anahtar deposuyla (DPAPI, Anahtar Zinciri ya da Linux anahtarlığı) şifrelenir; depo yoksa kaydedilmez.
- *Sınırsız*, yapay zekânın komutları sormadan çalıştırmasına izin verir; sohbette görünür. Yetkiler çalışma klasörünün dışında kayıtlıdır: biri sana Sınırsız ayarlı bir sohbet dosyası yollarsa *Önce sor* olarak açılır.
- Yapay zekâlar programın araçlarına bu bilgisayardaki yerel bir adresten, her sohbete ayrı rastgele anahtarla ulaşır. Terminal komutu, klasör bağlama ve sohbetin kendi yapmadığı şeye dokunma, Sınırsız seçmediysen önce sorulur.
- Uzak klasörde program, sunucuda yalnız o sunucudan erişilen ve kendi araçlarına dönen bir kapı açar. Sohbetin anahtarı orada yalnız senin kullanıcının okuyabildiği bir dosyada durur, sohbet kapanınca silinir. Yetkisi ne olursa olsun bu bilgisayardaki her değişiklik önce sorulur. Öteki bağlantıların ve anahtarların sunucuya gitmez.
- İçteki tarayıcıda yapay zekâ şifre, kart ve kimlik alanlarını doldurmaz; satın al, gönder, sil gibi düğmeler sorulur. Bu, sık görülen durumları tanır, hepsini değil.
- Telefon sayfası baştan kapalıdır. Açılınca yerel ağda şifresiz HTTP ile çalışır. Eşleşme tek kullanımlık kodladır, telefondan Sınırsız seçilemez, telefonu istediğin an kaldırabilirsin. Kapısını internete açma.
- HTML kartları ve eklentiler, Node'a ve dosyalarına erişimi olmayan kapalı bir çerçevede çalışır.
- Ses dosyaları sen isteyince Hugging Face ve GitHub'dan iner, sağlamaları programdaki değerlerle karşılaştırılır.
