// TLK Studio'nun kurulum ekranı. Asıl kurulum dosyası bunun içindedir ve arkada sessiz çalışır.
// Windows'un kendi .NET derleyicisiyle derlenir (C# 5); ek program gerekmez.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Microsoft.Win32;

namespace TlkKurulum
{
    public static class Is
    {
        public const string Ad = "TLK Studio";
        public static readonly string Surum = Regex.Replace(Assembly.GetExecutingAssembly().GetName().Version.ToString(), @"\.\d+$", "");
        public static Stream Kaynak(string n) { return Assembly.GetExecutingAssembly().GetManifestResourceStream(n); }
        public static long Boy() { using (var r = new StreamReader(Kaynak("boy"))) return long.Parse(r.ReadToEnd().Trim(), CultureInfo.InvariantCulture); }

        [STAThread]
        public static int Main()
        {
            // Klasör adı tırnaksız ve en sonda gelir (/D=C:\Bir yer); bu yüzden komut satırı ham okunur.
            string ham = Regex.Replace(Environment.CommandLine, "^\\s*(\"[^\"]*\"|\\S+)\\s*", "");
            if (Regex.IsMatch(ham, @"(^|\s)(/S|--updated)(\s|$)", RegexOptions.IgnoreCase))
            {
                try { return Calistir("/S /currentuser " + ham, null); } catch { return 2; }
            }
            var d = Regex.Match(ham, @"(?:^|\s)/D=(.+)$");
            var app = new Application();
            return app.Run(new Pencere(d.Success ? d.Groups[1].Value.Trim() : null));
        }

        /// <summary>İçteki kurulumu geçici klasöre açar, çalıştırır, siler. Çıkış kodunu verir.</summary>
        public static int Calistir(string arg, Action<double> ilerle)
        {
            string yer = Path.Combine(Path.GetTempPath(), "tlk-kurulum-" + Guid.NewGuid().ToString("N")), exe = Path.Combine(yer, "kurulum.exe");
            Directory.CreateDirectory(yer);
            try
            {
                using (var k = Kaynak("kur")) using (var f = File.Create(exe))
                {
                    var b = new byte[1 << 20]; int n; long ok = 0;
                    while ((n = k.Read(b, 0, b.Length)) > 0) { f.Write(b, 0, n); ok += n; if (ilerle != null) ilerle(.08 * ok / k.Length); }
                }
                long toplam = 2 * Boy() + new FileInfo(exe).Length;
                using (var p = Process.Start(new ProcessStartInfo(exe, arg) { UseShellExecute = false, WorkingDirectory = yer }))
                {
                    IntPtr h = p.Handle; IO io;
                    while (!p.WaitForExit(120)) if (ilerle != null && GetProcessIoCounters(h, out io)) ilerle(.08 + .9 * Math.Min(1, (double)io.Yazilan / toplam));
                    return p.ExitCode;
                }
            }
            finally { for (int i = 0; i < 10 && Directory.Exists(yer); i++) try { Directory.Delete(yer, true); } catch { Thread.Sleep(300); } }
        }

        [StructLayout(LayoutKind.Sequential)] public struct IO { public ulong OkumaSayi, YazmaSayi, OtekiSayi, Okunan, Yazilan, Oteki; }
        [DllImport("kernel32.dll")] static extern bool GetProcessIoCounters(IntPtr p, out IO c);
        [DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr w, int a, ref int v, int s);

        /// <summary>Daha önce kurulmuşsa yeri ve sürümü.</summary>
        public static bool Kurulu(out string yer, out string surum)
        {
            yer = surum = null;
            try
            {
                using (var u = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall"))
                    foreach (var n in u == null ? new string[0] : u.GetSubKeyNames())
                        using (var k = u.OpenSubKey(n))
                        {
                            if (k == null || !((k.GetValue("DisplayName") as string) ?? "").StartsWith(Ad)) continue;
                            using (var i = Registry.CurrentUser.OpenSubKey(@"Software\" + n)) yer = i == null ? null : i.GetValue("InstallLocation") as string;
                            surum = k.GetValue("DisplayVersion") as string;
                            if (!string.IsNullOrEmpty(yer) && File.Exists(Path.Combine(yer, Ad + ".exe"))) return true;
                        }
            }
            catch { }
            yer = surum = null; return false;
        }

        public static bool Acik(string yer)
        {
            string on = yer.TrimEnd('\\') + "\\";
            foreach (var p in Process.GetProcessesByName(Ad)) using (p) try { if (p.MainModule.FileName.StartsWith(on, StringComparison.OrdinalIgnoreCase)) return true; } catch { }
            return false;
        }

        /// <summary>Klasöre yazılabiliyor mu ve yer yetiyor mu? Sorun yoksa null, varsa metnin adı.</summary>
        public static string Engel(string yer)
        {
            try
            {
                if (!Path.IsPathRooted(yer) || yer.IndexOfAny(Path.GetInvalidPathChars()) >= 0 || yer.StartsWith(@"\\")) return "yerYok";
                var ust = new DirectoryInfo(yer); bool vardi = ust.Exists;
                while (ust != null && !ust.Exists) ust = ust.Parent;
                if (ust == null) return "yerYok";
                string t = Path.Combine(ust.FullName, ".tlk-" + Guid.NewGuid().ToString("N"));
                // Alt klasör açma izni ile dosya yazma izni ayrıdır; ikisi de denenir.
                Directory.CreateDirectory(t); try { File.WriteAllText(Path.Combine(t, "x"), ""); } finally { Directory.Delete(t, true); }
                // Dolu ve başkasına ait klasöre kurulmaz: kaldırırken içindekiler de gider.
                if (vardi && !File.Exists(Path.Combine(yer, Ad + ".exe")) && Directory.EnumerateFileSystemEntries(yer).Any()) return "dolu";
                long boy = Boy(); string a = Path.GetPathRoot(Path.GetFullPath(yer)), g = Path.GetPathRoot(Path.GetTempPath()); long gerek = boy + (100L << 20), gecici = boy + (400L << 20);
                if (string.Equals(a, g, StringComparison.OrdinalIgnoreCase)) return new DriveInfo(a).AvailableFreeSpace < gerek + gecici ? "az" : null;
                return new DriveInfo(a).AvailableFreeSpace < gerek || new DriveInfo(g).AvailableFreeSpace < gecici ? "az" : null;
            }
            catch (UnauthorizedAccessException) { return "izin"; }
            catch { return "yerYok"; }
        }
    }

    /// <summary>Nokta baskı resim. Kurulum ilerledikçe noktalar soldan sağa yeşile döner.</summary>
    public class Baski : FrameworkElement
    {
        const double A = 5; readonly Geometry g; readonly RectangleGeometry kes = new RectangleGeometry(new Rect(0, 0, 0, 0)); readonly double w, h;
        public static readonly DependencyProperty OranP = DependencyProperty.Register("Oran", typeof(double), typeof(Baski), new PropertyMetadata(0.0, (d, e) => ((Baski)d).Kay()));
        public double Oran { get { return (double)GetValue(OranP); } set { SetValue(OranP, value); } }
        void Kay() { kes.Rect = new Rect(0, 0, w * Math.Max(0, Math.Min(1, Oran)), h); }
        public Baski()
        {
            var b = new FormatConvertedBitmap(BitmapFrame.Create(Is.Kaynak("nokta"), BitmapCreateOptions.None, BitmapCacheOption.OnLoad), PixelFormats.Gray8, null, 0);
            int x = b.PixelWidth, y = b.PixelHeight; var p = new byte[x * y]; b.CopyPixels(p, x, 0); w = x * A; h = y * A;
            var s = new StreamGeometry { FillRule = FillRule.Nonzero };
            using (var c = s.Open()) for (int j = 0; j < y; j++) for (int i = 0; i < x; i++)
            {
                double koyu = Math.Pow(1 - p[j * x + i] / 255.0, .8) * Math.Min(1, i / (x * .34)), r = koyu * A * .46; if (r < .3) continue;
                double cx = i * A + A / 2, cy = j * A + A / 2;
                c.BeginFigure(new Point(cx - r, cy), true, true); c.ArcTo(new Point(cx + r, cy), new Size(r, r), 0, false, SweepDirection.Clockwise, false, false); c.ArcTo(new Point(cx - r, cy), new Size(r, r), 0, false, SweepDirection.Clockwise, false, false);
            }
            s.Freeze(); g = s; Width = w; Height = h; IsHitTestVisible = false;
        }
        protected override void OnRender(DrawingContext d)
        {
            d.DrawGeometry(Ekran.Renk("#4A4D47"), null, g); d.PushClip(kes); d.DrawGeometry(Ekran.Renk("#B6FF00"), null, g); d.Pop();
        }
    }

    public class Ekran : Grid
    {
        public static Brush Renk(string s) { var b = (Brush)new BrushConverter().ConvertFromString(s); b.Freeze(); return b; }
        static readonly Brush Zemin = Renk("#0E0F0D"), Yazi = Renk("#F2F3EE"), Soluk = Renk("#A9ACA2"), Yesil = Renk("#B6FF00"), Uyari = Renk("#FFC24B");
        static readonly Dictionary<string, string[]> M = new Dictionary<string, string[]> {
            { "alt", new[] { "Claude, Codex ve öteki yapay zekâlar\ntek tuvalde, yan yana.", "Claude, Codex and other AI tools\nside by side on one canvas." } },
            { "kur", new[] { "Kur", "Install" } }, { "guncelle", new[] { "Güncelle", "Update" } }, { "yeniden", new[] { "Yeniden kur", "Reinstall" } }, { "ac", new[] { "TLK Studio’yu aç", "Open TLK Studio" } }, { "tekrar", new[] { "Yeniden dene", "Try again" } }, { "kapatKur", new[] { "Kapat ve kur", "Close it and install" } },
            { "yer", new[] { "Kurulacak klasör", "Install folder" } }, { "degistir", new[] { "Değiştir", "Change" } }, { "masa", new[] { "Masaüstüne kısayol ekle", "Add a desktop shortcut" } },
            { "surum", new[] { "Sürüm {0}, ücretsiz", "Version {0}, free" } }, { "var", new[] { "Kurulu sürüm {0}, yeni sürüm {1}", "Installed {0}, new version {1}" } }, { "ayni", new[] { "Sürüm {0} zaten kurulu", "Version {0} is already installed" } }, { "eski", new[] { "Kurulu sürüm {0} bundan yeni ({1})", "Installed {0} is newer than this one ({1})" } },
            { "kuruluyor", new[] { "Kuruluyor", "Installing" } }, { "bekle", new[] { "Yaklaşık bir dakika sürer. Ayarların ve dosyaların yerinde kalır.", "This takes about a minute. Your settings and files stay in place." } },
            { "hazir", new[] { "Hazır", "Ready" } }, { "ilk", new[] { "İlk açılışta kullandığın yapay zekâları seç.\nKurulu olmayanı programın içinden kurabilirsin.", "On first launch, pick the AI tools you use.\nYou can install missing ones from inside the program." } }, { "bitir", new[] { "Kapat", "Close" } }, { "vazgec", new[] { "Vazgeç", "Cancel" } },
            { "olmadi", new[] { "Kurulamadı", "Could not install" } }, { "neden", new[] { "Kurulum yarıda kaldı (kod {0}). TLK Studio açıksa kapat, sonra yeniden dene.", "Setup stopped early (code {0}). Close TLK Studio if it is open, then try again." } },
            { "acik", new[] { "TLK Studio şu an açık. Devam edersen kapanır, çalışan sohbetler durur.", "TLK Studio is open. If you continue it will close and running chats will stop." } },
            { "izin", new[] { "Bu klasöre yazma iznin yok. Başka bir klasör seç.", "You cannot write to this folder. Choose another one." } }, { "az", new[] { "Diskte yer yetmiyor. Yaklaşık 1,2 GB boş yer gerekiyor.", "Not enough disk space. About 1.2 GB must be free." } }, { "yerYok", new[] { "Bu klasör kullanılamıyor. Bilgisayarındaki başka bir klasörü seç.", "This folder cannot be used. Choose another one on this computer." } }, { "dolu", new[] { "Bu klasörde başka dosyalar var. Boş bir klasör seç.", "This folder contains other files. Choose an empty one." } },
            { "kucult", new[] { "Küçült", "Minimize" } }, { "kapat", new[] { "Kapat", "Close" } }, { "dil", new[] { "English", "Türkçe" } },
        };
        int dil = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "tr" ? 0 : 1;
        string T(string k, params object[] a) { return string.Format(M[k][dil], a); }

        public string Yer; string eskiYer, eskiSurum, durum = "kur", not; int kod; bool masa;
        readonly Baski baski = new Baski(); readonly TextBlock baslik, alt, bilgi, yerAd, yerYol, uyari, yuzde; readonly Button ana, ikinci, degis, dilDugme, kucuk, kapat; readonly CheckBox kutu; readonly StackPanel secim;
        public event Action Kapan, Kucul;
        public string Durum { get { return durum; } }

        public Ekran(string istenen)
        {
            Width = 780; Height = 480; Background = Zemin; ClipToBounds = true; TextElement.SetFontFamily(this, new FontFamily("Segoe UI Variable Text, Segoe UI")); TextElement.SetForeground(this, Yazi); UseLayoutRounding = true;
            bool kurulu = Is.Kurulu(out eskiYer, out eskiSurum);
            Yer = Duzelt(istenen ?? (kurulu ? eskiYer : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", Is.Ad)));
            masa = !kurulu || File.Exists(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Is.Ad + ".lnk"));

            baski.HorizontalAlignment = HorizontalAlignment.Right; baski.VerticalAlignment = VerticalAlignment.Bottom; Children.Add(baski);
            var sol = new Grid { Width = 372, HorizontalAlignment = HorizontalAlignment.Left, Margin = new Thickness(40, 40, 0, 36) }; Children.Add(sol);
            var ust = new StackPanel { VerticalAlignment = VerticalAlignment.Top }; sol.Children.Add(ust);
            var logo = new Image { Source = BitmapFrame.Create(Is.Kaynak("logo"), BitmapCreateOptions.None, BitmapCacheOption.OnLoad), Height = 60, HorizontalAlignment = HorizontalAlignment.Left }; RenderOptions.SetBitmapScalingMode(logo, BitmapScalingMode.HighQuality); ust.Children.Add(logo);
            baslik = Metin(38, Yazi, 18); baslik.FontWeight = FontWeights.SemiBold; baslik.FontFamily = new FontFamily("Segoe UI Variable Display, Segoe UI"); ust.Children.Add(baslik);
            alt = Metin(15.5, Soluk, 6); alt.LineHeight = 23; ust.Children.Add(alt);

            var dip = new StackPanel { VerticalAlignment = VerticalAlignment.Bottom }; sol.Children.Add(dip);
            secim = new StackPanel { Margin = new Thickness(0, 0, 0, 20) }; dip.Children.Add(secim);
            yerAd = Metin(12.5, Soluk, 0); secim.Children.Add(yerAd);
            var sira = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0, 2, 0, 10) }; secim.Children.Add(sira);
            degis = Dugme("degistir", false); degis.Click += delegate { Sec(); };
            yerYol = Metin(14, Yazi, 0); yerYol.TextWrapping = TextWrapping.NoWrap; yerYol.TextTrimming = TextTrimming.CharacterEllipsis; yerYol.VerticalAlignment = VerticalAlignment.Center; yerYol.MaxWidth = 250; yerYol.Margin = new Thickness(0, 0, 6, 0); sira.Children.Add(yerYol); degis.Foreground = Yesil; sira.Children.Add(degis);
            kutu = new CheckBox { IsChecked = masa, Template = (ControlTemplate)XamlReader.Parse(KutuX), Foreground = Yazi, FontSize = 14, Cursor = Cursors.Hand }; AutomationProperties.SetAutomationId(kutu, "masa"); secim.Children.Add(kutu);
            uyari = Metin(13.5, Uyari, 0); uyari.Margin = new Thickness(0, 0, 0, 16); AutomationProperties.SetAutomationId(uyari, "uyari"); AutomationProperties.SetLiveSetting(uyari, AutomationLiveSetting.Assertive); dip.Children.Add(uyari);
            yuzde = Metin(54, Yesil, 0); yuzde.FontWeight = FontWeights.SemiBold; yuzde.FontFamily = baslik.FontFamily; Typography.SetNumeralAlignment(yuzde, FontNumeralAlignment.Tabular); AutomationProperties.SetAutomationId(yuzde, "yuzde"); dip.Children.Add(yuzde);
            var alt2 = new StackPanel { Orientation = Orientation.Horizontal }; dip.Children.Add(alt2);
            ana = Dugme("ana", true); ana.IsDefault = true; ana.Click += delegate { Ilerle(); }; alt2.Children.Add(ana);
            ikinci = Dugme("ikinci", false); ikinci.Margin = new Thickness(10, 0, 0, 0); ikinci.Click += delegate { if (durum == "acik") Goster("kur", 0); else Kapat(); }; alt2.Children.Add(ikinci);
            bilgi = Metin(12.5, Soluk, 0); bilgi.VerticalAlignment = VerticalAlignment.Center; bilgi.Margin = new Thickness(16, 0, 0, 0); bilgi.MaxWidth = 200; alt2.Children.Add(bilgi);

            var kose = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Top, Margin = new Thickness(0, 8, 8, 0) }; Children.Add(kose);
            dilDugme = Dugme("dil", false); dilDugme.Click += delegate { dil = 1 - dil; Yenile(); }; kose.Children.Add(dilDugme);
            kucuk = Dugme("kucult", false); kucuk.Content = Cizgi("M0,5 H10"); kucuk.Click += delegate { if (Kucul != null) Kucul(); }; kose.Children.Add(kucuk);
            kapat = Dugme("kapat", false); kapat.Content = Cizgi("M0,0 L10,10 M10,0 L0,10"); kapat.Click += delegate { Kapat(); }; kose.Children.Add(kapat);
            Yenile();
        }

        static TextBlock Metin(double s, Brush b, double ust) { return new TextBlock { FontSize = s, Foreground = b, TextWrapping = TextWrapping.Wrap, Margin = new Thickness(0, ust, 0, 0) }; }
        static UIElement Cizgi(string d) { return new System.Windows.Shapes.Path { Data = Geometry.Parse(d), Stroke = Soluk, StrokeThickness = 1.3, Width = 10, Height = 10, Margin = new Thickness(1, 3, 1, 3) }; }
        const string NS = " xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml'";
        const string AnaX = "<ControlTemplate TargetType='Button'" + NS + "><Border x:Name='b' Background='#B6FF00' CornerRadius='8' Padding='26,11'><ContentPresenter HorizontalAlignment='Center'/></Border><ControlTemplate.Triggers><Trigger Property='IsMouseOver' Value='True'><Setter TargetName='b' Property='Background' Value='#C9FF45'/></Trigger><Trigger Property='IsPressed' Value='True'><Setter TargetName='b' Property='Background' Value='#9FE000'/></Trigger></ControlTemplate.Triggers></ControlTemplate>";
        const string DuzX = "<ControlTemplate TargetType='Button'" + NS + "><Border x:Name='b' Background='#01FFFFFF' CornerRadius='6' Padding='10,7'><ContentPresenter HorizontalAlignment='Center' VerticalAlignment='Center'/></Border><ControlTemplate.Triggers><Trigger Property='IsMouseOver' Value='True'><Setter TargetName='b' Property='Background' Value='#22FFFFFF'/></Trigger><Trigger Property='IsPressed' Value='True'><Setter TargetName='b' Property='Background' Value='#33FFFFFF'/></Trigger></ControlTemplate.Triggers></ControlTemplate>";
        const string KutuX = "<ControlTemplate TargetType='CheckBox'" + NS + "><StackPanel Orientation='Horizontal' Background='#01FFFFFF'><Border x:Name='k' Width='18' Height='18' CornerRadius='5' BorderThickness='1.5' BorderBrush='#7C8076' VerticalAlignment='Center'><Path x:Name='t' Data='M3,7.5 L6.3,10.8 L12,4.4' Stroke='#0E0F0D' StrokeThickness='2' Visibility='Collapsed'/></Border><ContentPresenter Margin='10,2,6,2' VerticalAlignment='Center'/></StackPanel><ControlTemplate.Triggers><Trigger Property='IsChecked' Value='True'><Setter TargetName='k' Property='Background' Value='#B6FF00'/><Setter TargetName='k' Property='BorderThickness' Value='0'/><Setter TargetName='t' Property='Margin' Value='1.5'/><Setter TargetName='t' Property='Visibility' Value='Visible'/></Trigger></ControlTemplate.Triggers></ControlTemplate>";
        const string OdakX = "<Style TargetType='Control'" + NS + "><Setter Property='Template'><Setter.Value><ControlTemplate><Border Margin='-3' CornerRadius='10' BorderThickness='2' BorderBrush='#F2F3EE'/></ControlTemplate></Setter.Value></Setter></Style>";
        static Button Dugme(string id, bool buyuk)
        {
            var b = new Button { Template = (ControlTemplate)XamlReader.Parse(buyuk ? AnaX : DuzX), Foreground = buyuk ? Zemin : Soluk, FontSize = buyuk ? 15.5 : 13, Cursor = Cursors.Hand, FocusVisualStyle = (Style)XamlReader.Parse(OdakX) };
            if (buyuk) b.FontWeight = FontWeights.SemiBold; AutomationProperties.SetAutomationId(b, id); return b;
        }

        static string Duzelt(string y) { y = (y ?? "").Trim().Trim('"'); if (y.Length > 3) y = y.TrimEnd('\\'); return y.IndexOf(Is.Ad, StringComparison.OrdinalIgnoreCase) >= 0 || y == "" ? y : Path.Combine(y, Is.Ad); }
        /// <summary>Uzun yolun ortası kısalır; son iki klasör hep görünür.</summary>
        static string Kisa(string y) { var p = y.Split('\\'); return y.Length < 38 || p.Length < 5 ? y : p[0] + "\\…\\" + p[p.Length - 2] + "\\" + p[p.Length - 1]; }
        void Sec()
        {
            using (var d = new System.Windows.Forms.FolderBrowserDialog { Description = T("yer"), ShowNewFolderButton = true })
            { if (d.ShowDialog() != System.Windows.Forms.DialogResult.OK) return; Yer = Duzelt(d.SelectedPath); not = Is.Engel(Yer); Goster("kur", 0); }
        }
        void Kapat() { if (durum != "kuruluyor" && Kapan != null) Kapan(); }
        static int Kiyas(string a, string b) { Version x, y; return Version.TryParse(a, out x) && Version.TryParse(b, out y) ? x.CompareTo(y) : 0; }

        void Ilerle()
        {
            if (durum == "bitti") { try { Process.Start(new ProcessStartInfo(Path.Combine(Yer, Is.Ad + ".exe")) { WorkingDirectory = Yer, UseShellExecute = true }); } catch { } Kapat(); return; }
            if (durum == "kuruluyor") return;
            not = Is.Engel(Yer); if (not != null) { Goster("kur", 0); return; }
            if (durum != "acik" && Is.Acik(Yer)) { Goster("acik", 0); return; }
            string arg = "/S /currentuser " + (kutu.IsChecked == true ? "" : "--no-desktop-shortcut ") + "/D=" + Yer; Goster("kuruluyor", 0);
            var t = new Thread(() =>
            {
                int k; try { k = Is.Calistir(arg, p => Dispatcher.BeginInvoke((Action)(() => { if (durum == "kuruluyor") Oran(p); }))); } catch { k = 2; }
                if (k == 0 && !File.Exists(Path.Combine(Yer, Is.Ad + ".exe"))) k = 3;
                Dispatcher.BeginInvoke((Action)(() => { kod = k; Goster(k == 0 ? "bitti" : "hata", k == 0 ? 1 : 0); }));
            }) { IsBackground = false }; t.Start();
        }

        double son; void Oran(double p)
        {
            p = Math.Max(son, p); son = p; yuzde.Text = (dil == 0 ? "%" : "") + Math.Floor(p * 100).ToString("0", CultureInfo.InvariantCulture) + (dil == 0 ? "" : "%");
            var a = new DoubleAnimation(p, TimeSpan.FromMilliseconds(420)) { EasingFunction = new QuadraticEase { EasingMode = EasingMode.EaseOut } };
            if (SystemParameters.ClientAreaAnimation) baski.BeginAnimation(Baski.OranP, a); else { baski.BeginAnimation(Baski.OranP, null); baski.Oran = p; }
        }
        /// <summary>Ekranın bir hâlini gösterir: kur, acik, kuruluyor, bitti, hata.</summary>
        public void Goster(string d, double p) { durum = d; if (d != "kuruluyor" || p == 0) son = 0; Oran(p); Yenile(); if (IsLoaded && ana.IsVisible) ana.Focus(); }
        static void Var(UIElement e, bool v) { e.Visibility = v ? Visibility.Visible : Visibility.Collapsed; }

        void Yenile()
        {
            bool bas = durum == "kur" || durum == "acik", surer = durum == "kuruluyor", bitti = durum == "bitti", hata = durum == "hata";
            Language = XmlLanguage.GetLanguage(dil == 0 ? "tr-TR" : "en-US");
            baslik.Text = surer ? T("kuruluyor") : bitti ? T("hazir") : hata ? T("olmadi") : Is.Ad;
            alt.Text = surer ? T("bekle") : bitti ? T("ilk") : hata ? T("neden", kod) : T("alt");
            int k = eskiSurum == null ? 0 : Kiyas(Is.Surum, eskiSurum);
            bilgi.Text = eskiSurum == null ? T("surum", Is.Surum) : k > 0 ? T("var", eskiSurum, Is.Surum) : k < 0 ? T("eski", eskiSurum, Is.Surum) : T("ayni", Is.Surum); Var(bilgi, durum == "kur");
            ana.Content = bitti ? T("ac") : hata ? T("tekrar") : durum == "acik" ? T("kapatKur") : eskiSurum == null ? T("kur") : k > 0 ? T("guncelle") : T("yeniden"); Var(ana, !surer);
            ikinci.Content = T(durum == "acik" ? "vazgec" : "bitir"); Var(ikinci, bitti || hata || durum == "acik");
            yerAd.Text = T("yer"); yerYol.Text = Kisa(Yer); yerYol.ToolTip = Yer; degis.Content = T("degistir"); kutu.Content = T("masa"); Var(secim, durum == "kur");
            string u = durum == "acik" ? "acik" : bas ? not : null; uyari.Text = u == null ? "" : T(u); Var(uyari, u != null);
            Var(yuzde, surer); if (surer) Oran(son); Var(kapat, !surer); dilDugme.Content = T("dil");
            AutomationProperties.SetName(kucuk, T("kucult")); AutomationProperties.SetName(kapat, T("kapat"));
        }
    }

    public class Pencere : Window
    {
        public Pencere(string yer)
        {
            var e = new Ekran(yer); Content = e; Title = Is.Ad + " Setup"; SizeToContent = SizeToContent.WidthAndHeight; WindowStyle = WindowStyle.None; ResizeMode = ResizeMode.CanMinimize; WindowStartupLocation = WindowStartupLocation.CenterScreen; Background = e.Background;
            try { Icon = BitmapFrame.Create(Is.Kaynak("logo"), BitmapCreateOptions.None, BitmapCacheOption.OnLoad); } catch { }
            e.Kapan += Close; e.Kucul += () => WindowState = WindowState.Minimized;
            MouseLeftButtonDown += (s, a) => { if (a.ButtonState == MouseButtonState.Pressed) DragMove(); };
            KeyDown += (s, a) => { if (a.Key == Key.Escape && e.Durum != "kuruluyor") Close(); };
            Closing += (s, a) => { if (e.Durum == "kuruluyor") a.Cancel = true; };
            SourceInitialized += (s, a) => { int v = 2; try { Is.DwmSetWindowAttribute(new WindowInteropHelper(this).Handle, 33, ref v, 4); } catch { } };
        }
    }
}
