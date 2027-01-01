// TLK Studio'nun Windows'ta başka programları okuyup kullanan parçası. Satır satır JSON alır, JSON verir.
// Programın kendi düğme ve alanlarını doğrudan kullanır. Fare, klavye ve öndeki pencere hiç değişmez.
using System;
using System.Collections;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Automation;
using D = System.Collections.Generic.Dictionary<string, object>;

static class Masa {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [DllImport("user32")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32")] static extern bool EnumChildWindows(IntPtr h, EnumProc f, IntPtr l);
  [DllImport("user32")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32")] static extern bool IsHungAppWindow(IntPtr h);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32")] static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32", EntryPoint = "GetWindowLongW")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32")] static extern bool PrintWindow(IntPtr h, IntPtr dc, uint f);
  [DllImport("user32")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("oleacc")] static extern int AccessibleObjectFromWindow(IntPtr h, uint id, ref Guid g, [MarshalAs(UnmanagedType.IDispatch)] out object o);
  [DllImport("user32")] static extern IntPtr GetParent(IntPtr h);
  [DllImport("user32")] static extern int GetDlgCtrlID(IntPtr h);
  [DllImport("user32")] static extern bool ShowWindowAsync(IntPtr h, int c);
  [DllImport("user32")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32")] static extern bool SetProcessDpiAwarenessContext(IntPtr c);
  [DllImport("user32", CharSet = CharSet.Unicode, EntryPoint = "SendMessageTimeoutW")] static extern IntPtr Msg(IntPtr h, uint m, IntPtr w, string l, uint f, uint ms, out IntPtr r);
  [DllImport("user32", CharSet = CharSet.Unicode, EntryPoint = "SendMessageTimeoutW")] static extern IntPtr Msg(IntPtr h, uint m, IntPtr w, IntPtr l, uint f, uint ms, out IntPtr r);
  [DllImport("user32", CharSet = CharSet.Unicode, EntryPoint = "SendMessageTimeoutW")] static extern IntPtr Msg(IntPtr h, uint m, IntPtr w, StringBuilder l, uint f, uint ms, out IntPtr r);
  [DllImport("kernel32")] static extern IntPtr OpenProcess(uint a, bool i, uint pid);
  [DllImport("kernel32")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr h, uint f, StringBuilder s, ref int n);
  [DllImport("advapi32")] static extern bool OpenProcessToken(IntPtr p, uint a, out IntPtr t);
  [DllImport("dwmapi")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);

  static uint own; static bool hidden; static volatile bool stop; static string busy = ""; static StreamWriter o;
  static readonly JavaScriptSerializer js = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
  static readonly Queue<D> todo = new Queue<D>();
  class Seen { public string id; public Dictionary<int, AutomationElement> els = new Dictionary<int, AutomationElement>(); }
  /** Numaralar pencere ve sohbet başına tutulur; bir sohbetin bakışı ötekinin numaralarını değiştirmez. */
  static readonly Dictionary<string, Seen> seen = new Dictionary<string, Seen>();
  static string Key(IntPtr h, D q) { return h.ToInt64() + "|" + S(q, "sahip"); }
  class Plain : Exception { public Plain(string t) : base(t) { } }
  static Exception Err(string t) { return new Plain(t); }

  [STAThread] static void Main(string[] a) {
    try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { }
    own = a.Length > 0 ? uint.Parse(a[0]) : 0; hidden = a.Contains("--gizli");
    o = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true };
    var r = new Thread(() => {
      var i = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false)); string l;
      while ((l = i.ReadLine()) != null) { D q; try { q = js.Deserialize<D>(l); } catch { continue; } if (S(q, "is") == "dur") { Halt(S(q, "hedef")); continue; } lock (todo) { todo.Enqueue(q); Monitor.Pulse(todo); } }
      lock (todo) { todo.Clear(); stop = true; } Thread.Sleep(300); Environment.Exit(0);
    }) { IsBackground = true }; r.Start();
    for (;;) {
      D q; lock (todo) { while (todo.Count == 0) Monitor.Wait(todo); q = todo.Dequeue(); busy = S(q, "id"); stop = false; }
      D back;
      try { back = Do(q); }
      catch (Plain e) { back = new D { { "hata", e.Message } }; }
      catch (ElementNotAvailableException) { back = new D { { "hata", "Öğe artık yok; pencereye yeniden bak" } }; }
      catch (Exception e) { back = new D { { "hata", "Pencere cevap vermedi: " + (hidden ? e.ToString() : e.Message) } }; }
      lock (todo) busy = ""; Say(q, back);
    }
  }
  static void Say(D q, D back) { back["id"] = q["id"]; var l = new JavaScriptSerializer { MaxJsonLength = int.MaxValue }.Serialize(back); lock (o) o.WriteLine(l); }
  /** Yalnız istenen iş durur: sıradaysa hiç başlamaz, sürüyorsa kesilir. */
  static void Halt(string id) {
    D cut = null; lock (todo) { if (busy == id) stop = true; else for (var n = todo.Count; n > 0; n--) { var x = todo.Dequeue(); if (S(x, "id") == id) cut = x; else todo.Enqueue(x); } }
    if (cut != null) Say(cut, new D { { "hata", "Durduruldu" } });
  }
  static string S(D q, string k) { object v; return q.TryGetValue(k, out v) && v != null ? Convert.ToString(v, System.Globalization.CultureInfo.InvariantCulture) : ""; }
  static bool Has(D q, string k) { return S(q, k) != ""; }
  static int I(D q, string k) { return (int)Math.Round(double.Parse(S(q, k), System.Globalization.CultureInfo.InvariantCulture)); }
  static bool T(D q, string k) { return S(q, k) == "True"; }
  static void Alive() { if (stop) throw Err("Durduruldu"); }

  static D Do(D q) {
    switch (S(q, "is")) {
      case "pencereler": return new D { { "liste", Windows() } };
      case "uygulamalar": return Apps();
      case "baslat": Process.Start(new ProcessStartInfo("explorer.exe", "shell:AppsFolder\\" + S(q, "kimlik")) { UseShellExecute = false }); return new D();
    }
    var h = new IntPtr(long.Parse(S(q, "pencere"))); if (!IsWindow(h)) throw Err("Pencere kapanmış; açık pencerelere yeniden bak");
    if (Pid(h) == own) throw Err("TLK Studio’nun kendi penceresi bu araçlarla kullanılmaz");
    if (S(q, "is") == "kim") return About(h);
    Same(h, q);
    switch (S(q, "is")) {
      case "bak": return Read(h, q);
      case "resim": return Shot(h);
      case "oge": return Aim(h, q);
      case "tikla": return Stay(h, () => Click(h, q));
      case "yaz": return Stay(h, () => Type(h, q));
      case "kaydir": return Stay(h, () => Scroll(h, q));
      case "pencere": return S(q, "ne") == "kapat" ? Move(h, "kapat") : Stay(h, () => Move(h, S(q, "ne")));
    }
    throw Err("Bilinmeyen iş");
  }

  // --- pencereler
  static uint Pid(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return p; }
  /** Mağaza uygulamalarının penceresi ortak bir çerçevededir; asıl program içindeki pencereden bulunur. */
  static uint Real(IntPtr h) { var p = Pid(h); if (Class(h) != "ApplicationFrameWindow") return p; var r = p; EnumChildWindows(h, (c, l) => { var x = Pid(c); if (x != p) { r = x; return false; } return true; }, IntPtr.Zero); return r; }
  static string Class(IntPtr h) { var s = new StringBuilder(256); GetClassName(h, s, 256); return s.ToString(); }
  static string Title(IntPtr h) { var s = new StringBuilder(400); GetWindowText(h, s, 400); return s.ToString(); }
  static string Exe(uint pid) { var p = OpenProcess(0x1000, false, pid); if (p == IntPtr.Zero) return ""; try { var n = 1024; var s = new StringBuilder(n); return QueryFullProcessImageName(p, 0, s, ref n) ? s.ToString() : ""; } finally { CloseHandle(p); } }
  static readonly Dictionary<string, string> names = new Dictionary<string, string>();
  static string Name(string exe) { string n; if (names.TryGetValue(exe, out n)) return n; n = Path.GetFileNameWithoutExtension(exe); try { var d = FileVersionInfo.GetVersionInfo(exe).FileDescription; if (!string.IsNullOrWhiteSpace(d)) n = d.Trim(); } catch { } return names[exe] = n; }
  static readonly bool admin = new System.Security.Principal.WindowsPrincipal(System.Security.Principal.WindowsIdentity.GetCurrent()).IsInRole(System.Security.Principal.WindowsBuiltInRole.Administrator);
  static bool Above(uint pid) { if (admin) return false; var p = OpenProcess(0x1000, false, pid); if (p == IntPtr.Zero) return true; IntPtr t; var ok = OpenProcessToken(p, 8, out t); if (ok) CloseHandle(t); CloseHandle(p); return !ok; }
  static D About(IntPtr h) {
    var pid = Real(h); var exe = Exe(pid); var kind = Path.GetFileNameWithoutExtension(exe).ToLowerInvariant();
    // Küçültülmüş mağaza uygulamasının asıl programı bulunamaz; çerçevenin adı yerine başlığı gösterilir.
    return new D { { "pencere", h.ToInt64().ToString() }, { "baslik", Title(h) }, { "exe", kind }, { "uygulama", exe == "" ? "?" : kind == "applicationframehost" ? Cut(Title(h), 80) : Name(exe) }, { "sinif", Class(h) }, { "kucuk", IsIconic(h) }, { "onde", GetForegroundWindow() == h }, { "yonetici", Above(pid) } };
  }
  static bool Shown(IntPtr h) {
    if (!IsWindowVisible(h) || Pid(h) == own) return false; int c; if (DwmGetWindowAttribute(h, 14, out c, 4) == 0 && c != 0) return false;
    if ((GetWindowLong(h, -20) & 0x80) != 0) return false; var k = Class(h); if (k == "Progman" || k == "WorkerW" || k == "Shell_TrayWnd" || k == "Windows.UI.Core.CoreWindow") return false; return Title(h) != "";
  }
  static List<D> Windows() { var l = new List<D>(); EnumWindows((h, x) => { if (Shown(h)) l.Add(About(h)); return true; }, IntPtr.Zero); return l; }
  static D Apps() {
    var l = new List<D>(); dynamic sh = Activator.CreateInstance(System.Type.GetTypeFromProgID("Shell.Application"));
    foreach (var i in sh.NameSpace("shell:AppsFolder").Items()) l.Add(new D { { "ad", (string)i.Name }, { "kimlik", (string)i.Path } });
    return new D { { "liste", l } };
  }
  static D Move(IntPtr h, string ne) {
    if (ne == "kapat") PostMessage(h, 0x10, IntPtr.Zero, IntPtr.Zero); else ShowWindowAsync(h, ne == "kucult" ? 7 : ne == "buyut" ? 3 : 4);
    Thread.Sleep(300); return new D { { "acik", IsWindow(h) && IsWindowVisible(h) } };
  }

  // --- okuma
  static readonly Dictionary<ControlType, string> KINDS = new Dictionary<ControlType, string> {
    { ControlType.Button, "düğme" }, { ControlType.Edit, "yazı alanı" }, { ControlType.Document, "belge" }, { ControlType.CheckBox, "kutu" }, { ControlType.RadioButton, "seçenek" }, { ControlType.ComboBox, "açılır liste" }, { ControlType.ListItem, "satır" }, { ControlType.TreeItem, "dal" }, { ControlType.DataItem, "satır" }, { ControlType.TabItem, "sekme" }, { ControlType.MenuItem, "menü" }, { ControlType.Hyperlink, "bağlantı" }, { ControlType.Slider, "kaydırıcı" }, { ControlType.SplitButton, "düğme" }, { ControlType.Spinner, "sayı" }, { ControlType.HeaderItem, "başlık" } };
  static CacheRequest Cache() {
    var c = new CacheRequest { TreeScope = TreeScope.Element, TreeFilter = Automation.ControlViewCondition, AutomationElementMode = AutomationElementMode.Full };
    foreach (var p in new[] { AutomationElement.NameProperty, AutomationElement.ControlTypeProperty, AutomationElement.IsOffscreenProperty, AutomationElement.IsEnabledProperty, AutomationElement.IsPasswordProperty, AutomationElement.NativeWindowHandleProperty, AutomationElement.HasKeyboardFocusProperty, AutomationElement.HelpTextProperty, AutomationElement.BoundingRectangleProperty, AutomationElement.IsInvokePatternAvailableProperty, AutomationElement.IsKeyboardFocusableProperty, ValuePattern.ValueProperty, TogglePattern.ToggleStateProperty, SelectionItemPattern.IsSelectedProperty, ExpandCollapsePattern.ExpandCollapseStateProperty }) c.Add(p);
    return c;
  }
  /** Pencerenin açtığı menü ve kutular ayrı penceredir; aynı programınsa birlikte okunur. */
  static List<IntPtr> Family(IntPtr h) {
    var l = new List<IntPtr>(); var pid = Pid(h);
    EnumWindows((x, z) => { if (x != h && Pid(x) == pid && IsWindowVisible(x) && (Class(x) == "#32768" || GetWindow(x, 4) == h)) l.Add(x); return true; }, IntPtr.Zero); l.Add(h); return l;
  }
  /** Şifre kutusu gibi alanlar değerini vermez, hata atar. */
  static object Safe(AutomationElement e, AutomationProperty p) { try { return e.GetCachedPropertyValue(p, true); } catch (InvalidOperationException) { return null; } }
  static string Cut(string s, int n) { s = (s ?? "").Replace("\r", " ").Replace("\n", " ").Trim(); return s.Length > n ? s.Substring(0, n) + "…" : s; }
  static D Read(IntPtr h, D ask) {
    if (IsHungAppWindow(h)) throw Err("Program şu an cevap vermiyor");
    var s = new Seen { id = S(ask, "id") };
    var o = new StringBuilder(); var end = DateTime.UtcNow.AddSeconds(8); int n = 0, count = 0; var more = false;
    using (Cache().Activate()) foreach (var w in Family(h)) {
      if (w != h) o.AppendLine("— açılan pencere ya da menü: " + Cut(Title(w), 80));
      var q = new Stack<KeyValuePair<AutomationElement, int>>(); q.Push(new KeyValuePair<AutomationElement, int>(AutomationElement.FromHandle(w), 0)); string last = "";
      while (q.Count > 0) {
        Alive(); if (count > 1500 || n >= 350 || o.Length > 24000 || DateTime.UtcNow > end) { more = true; break; }
        var x = q.Pop(); var e = x.Key; count++; var c = e.Cached; var name = Cut(c.Name, 160); if (name == "") name = Cut(c.HelpText, 100); string kind; var known = KINDS.TryGetValue(c.ControlType, out kind);
        var off = c.IsOffscreen && !hidden; var press = known || (c.ControlType != ControlType.Window && c.ControlType != ControlType.Pane && (bool)e.GetCachedPropertyValue(AutomationElement.IsInvokePatternAvailableProperty)) || (c.IsKeyboardFocusable && c.ControlType == ControlType.Custom && name != "");
        if (x.Value > 0 && !off) {
          if (press) {
            s.els[++n] = e; o.Append(' ', Math.Min(x.Value, 8)).Append('[').Append(n).Append("] ").Append(kind ?? "öğe").Append(name == "" ? "" : " “" + name + "”"); last = name;
            var v = Safe(e, ValuePattern.ValueProperty) as string;
            if (c.IsPassword) o.Append(" (şifre)"); else if (c.ControlType == ControlType.Edit || c.ControlType == ControlType.Document) { var t = v ?? Body(e); if (t == null) { var eh = new IntPtr(c.NativeWindowHandle); if (eh != IntPtr.Zero && Class(eh).ToLowerInvariant().Contains("edit")) t = Text(eh); } if (!string.IsNullOrWhiteSpace(t) && t != name) o.Append(" içinde: ").Append(Cut(t, 3000)); } else if (!string.IsNullOrEmpty(v) && v != name) o.Append(" = ").Append(Cut(v, 120));
            var g = Safe(e, TogglePattern.ToggleStateProperty); if (g is ToggleState) o.Append((ToggleState)g == ToggleState.On ? " (açık)" : " (kapalı)");
            var sel = Safe(e, SelectionItemPattern.IsSelectedProperty); if (sel is bool && (bool)sel) o.Append(" (seçili)");
            if (!c.IsEnabled) o.Append(" (basılamaz)"); if (c.HasKeyboardFocus) o.Append(" (imleç burada)"); o.AppendLine();
          } else if (name != "" && name != last && (c.ControlType == ControlType.Text || c.ControlType == ControlType.Header || c.ControlType == ControlType.StatusBar || c.ControlType == ControlType.Group || c.ControlType == ControlType.Image)) { o.Append(' ', Math.Min(x.Value, 8)).AppendLine(name); last = name; }
        }
        if (off && c.ControlType != ControlType.Window && c.ControlType != ControlType.Pane && c.ControlType != ControlType.Group && c.ControlType != ControlType.Custom) continue;
        AutomationElementCollection kids; try { kids = e.FindAll(TreeScope.Children, Automation.ControlViewCondition); } catch { continue; }
        for (var i = Math.Min(kids.Count, 400) - 1; i >= 0; i--) q.Push(new KeyValuePair<AutomationElement, int>(kids[i], x.Value + 1));
      }
    }
    // Yarıda kesilen okuma eski numaraları bozmaz; kapanmış pencerelerinki atılır.
    Alive(); foreach (var k in seen.Keys.Where(x => !IsWindow(new IntPtr(long.Parse(x.Split('|')[0])))).ToList()) seen.Remove(k); seen[Key(h, ask)] = s;
    var a = About(h); a["metin"] = o.ToString(); a["eksik"] = more; a["sayi"] = n; return a;
  }
  static string Body(AutomationElement e) { object p; try { return e.TryGetCurrentPattern(TextPattern.Pattern, out p) ? ((TextPattern)p).DocumentRange.GetText(3000) : null; } catch { return null; } }
  static D Shot(IntPtr h) {
    if (IsIconic(h)) throw Err("Pencere küçültülmüş; önce pc_pencere ile geri getir");
    RECT r; GetWindowRect(h, out r); int w = r.R - r.L, y = r.B - r.T; if (w < 1 || y < 1) throw Err("Pencerenin görüntüsü yok");
    using (var b = new Bitmap(w, y, PixelFormat.Format24bppRgb)) {
      using (var g = Graphics.FromImage(b)) { var dc = g.GetHdc(); try { PrintWindow(h, dc, 2); } finally { g.ReleaseHdc(dc); } }
      var k = Math.Min(1.0, 1400.0 / Math.Max(w, y));
      using (var c = new Bitmap(b, Math.Max(1, (int)(w * k)), Math.Max(1, (int)(y * k)))) using (var m = new MemoryStream()) {
        var p = new EncoderParameters(1); p.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 72L);
        c.Save(m, ImageCodecInfo.GetImageEncoders().First(x => x.MimeType == "image/jpeg"), p); var a = About(h); a["resim"] = Convert.ToBase64String(m.ToArray()); a["en"] = c.Width; a["boy"] = c.Height; return a;
      }
    }
  }

  // --- hedef
  static AutomationElement El(IntPtr h, D q) { Seen s; AutomationElement e; if (!seen.TryGetValue(Key(h, q), out s) || s.id != S(q, "liste") || !s.els.TryGetValue(I(q, "no"), out e)) throw Err("Bu numara yok; önce pencereye bak"); return e; }
  /** Basılmadan önce: öğenin adı ve türü; izin sorusu buna göre sorulur. */
  static D Aim(IntPtr h, D q) {
    var e = El(h, q);
    var c = e.Current; string k; KINDS.TryGetValue(c.ControlType, out k); var n = Cut(c.Name, int.MaxValue); if (n == "") n = Cut(c.HelpText, int.MaxValue); return new D { { "ad", n }, { "tur", k ?? "" }, { "sifre", c.IsPassword }, { "kimlik", string.Join(".", e.GetRuntimeId()) } };
  }
  static Exception Moved() { return Err("Pencere değişti, yeniden bak"); }
  static D Gate(D q) { object g; q.TryGetValue("gor", out g); var d = g as D; if (d == null) throw Moved(); return d; }
  /** Pencere hâlâ izin kapısında görülen programın mı. */
  static void Same(IntPtr h, D q) { if (S(Gate(q), "exe") != Path.GetFileNameWithoutExtension(Exe(Real(h))).ToLowerInvariant()) throw Moved(); }
  /** Basmadan ve yazmadan hemen önce: numaradaki öğe izin kapısında görülenle aynı mı. */
  static void Still(IntPtr h, D q) { Alive(); Same(h, q); var g = Gate(q); var a = Aim(h, q); foreach (var k in new[] { "ad", "tur", "kimlik" }) if (!g.ContainsKey(k) || S(g, k) != S(a, k)) throw Moved(); }

  // --- iş: yalnız programın kendi düğme ve alanlarıyla; fareye ve klavyeye dokunulmaz
  /** Basış kutu açarsa çağrı kutu kapanana kadar dönmez; beklemeden sürülür. */
  static bool Quick(Action f) { Exception bad = null; var t = new Thread(() => { try { f(); } catch (Exception e) { bad = e; } }) { IsBackground = true }; t.Start(); t.Join(2500); return bad == null; }
  /** Bazı programlar düğmesine basılınca kendini öne getirir; kullanıcının önündeki pencere hemen geri verilir. */
  static D Stay(IntPtr h, Func<D> f) {
    var was = GetForegroundWindow(); var mine = was == IntPtr.Zero || Pid(was) == Pid(h); var on = !mine; var t = new Thread(() => { while (on) { var now = GetForegroundWindow(); if (now != was && now != IntPtr.Zero && Pid(now) == Pid(h)) SetForegroundWindow(was); Thread.Sleep(8); } }) { IsBackground = true }; t.Start();
    try { var d = f(); if (!mine) Thread.Sleep(350); return d; } finally { on = false; }
  }
  /** Windows'un kendi düğmeleri: basıldı haberi doğrudan verilir, pencere öne gelmez. */
  static bool Push(AutomationElement e) {
    var b = new IntPtr(e.Current.NativeWindowHandle); if (b == IntPtr.Zero || e.Current.ControlType != ControlType.Button || !Class(b).ToLowerInvariant().Contains("button")) return false;
    var k = GetWindowLong(b, -16) & 0xF; var up = GetParent(b); if ((k != 0 && k != 1 && k != 0xB) || up == IntPtr.Zero) return false; return PostMessage(up, 0x111, new IntPtr(GetDlgCtrlID(b) & 0xFFFF), b);
  }
  /** İşaret kutuları da aynı yolla; kendi kendine işaretlenen türde işaret önce konur, kendini çizen türde kutunun kendi işi çağrılır. */
  static bool Tick(AutomationElement e, TogglePattern x) {
    var b = new IntPtr(e.Current.NativeWindowHandle); if (b == IntPtr.Zero || e.Current.ControlType != ControlType.CheckBox || !Class(b).ToLowerInvariant().Contains("button")) return false;
    var k = GetWindowLong(b, -16) & 0xF; var up = GetParent(b); if ((k != 2 && k != 3 && k != 5 && k != 0xB) || up == IntPtr.Zero) return false; var was = x.Current.ToggleState; IntPtr r;
    if (k == 3) Msg(b, 0xF1, new IntPtr(was == ToggleState.On ? 0 : 1), IntPtr.Zero, 2, 3000, out r);
    if (k == 0xB) { var g = new Guid("00020400-0000-0000-C000-000000000046"); object o; if (AccessibleObjectFromWindow(b, 0xFFFFFFFC, ref g, out o) != 0 || o == null || !Quick(() => ((dynamic)o).accDoDefaultAction(0))) return false; }
    else if (!PostMessage(up, 0x111, new IntPtr(GetDlgCtrlID(b) & 0xFFFF), b)) return false;
    for (var i = 0; i < 20; i++) { Thread.Sleep(30); if (x.Current.ToggleState != was) break; } return true; // Gönderildi: durum değişmese de ikinci kez basılmaz.
  }
  static bool Soft(AutomationElement e) {
    object p;
    if (e.TryGetCurrentPattern(TogglePattern.Pattern, out p)) { var x = (TogglePattern)p; if (Tick(e, x)) return true; return Quick(x.Toggle); }
    if (Push(e)) return true;
    if (e.Current.ControlType != ControlType.Edit && e.Current.ControlType != ControlType.Document && e.TryGetCurrentPattern(InvokePattern.Pattern, out p)) { var x = (InvokePattern)p; return Quick(x.Invoke); }
    if (e.TryGetCurrentPattern(SelectionItemPattern.Pattern, out p)) { var x = (SelectionItemPattern)p; return Quick(x.Select); }
    if (e.TryGetCurrentPattern(ExpandCollapsePattern.Pattern, out p)) { var x = (ExpandCollapsePattern)p; return Quick(() => { if (x.Current.ExpandCollapseState == ExpandCollapseState.Collapsed) x.Expand(); else x.Collapse(); }); }
    return false;
  }
  static D Click(IntPtr h, D q) {
    var e = El(h, q); if (!e.Current.IsEnabled) throw Err("Bu öğeye şu an basılamıyor"); Still(h, q);
    if (!Soft(e)) throw Err("Bu öğeye fare kullanmadan basılamıyor; bu adımı kullanıcı yapsın"); return new D();
  }
  static D Type(IntPtr h, D q) {
    var t = S(q, "metin").Replace("\r\n", "\n"); var e = El(h, q); object p; if (e.Current.IsPassword) throw Err("Şifre alanını kullanıcı doldurur"); Still(h, q);
    // Windows'un kendi yazı kutuları önce: değer vermek pencereyi öne getirebiliyor. Metin kutunun kendi "yerine koy" iletisiyle girer; geri al çalışır, program değişikliği duyar.
    Alive(); var h2 = new IntPtr(e.Current.NativeWindowHandle); if (h2 != IntPtr.Zero && Class(h2).ToLowerInvariant().Contains("edit") && (GetWindowLong(h2, -16) & 0x800) == 0) {
      IntPtr r; var was = Text(h2); Msg(h2, 0xB1, new IntPtr(T(q, "ekle") ? int.MaxValue : 0), new IntPtr(T(q, "ekle") ? int.MaxValue : -1), 2, 3000, out r); Msg(h2, 0xC2, new IntPtr(1), t.Replace("\n", "\r\n"), 2, 5000, out r);
      Thread.Sleep(120); if (Flat(Text(h2)) == Flat((T(q, "ekle") ? was : "") + t)) return new D();
    }
    if (e.TryGetCurrentPattern(ValuePattern.Pattern, out p) && !((ValuePattern)p).Current.IsReadOnly) { var v = (ValuePattern)p; var full = (T(q, "ekle") ? v.Current.Value : "") + t; if (Quick(() => v.SetValue(full.Replace("\n", "\r\n")))) { Thread.Sleep(120); if (Flat(v.Current.Value) == Flat(full)) return new D(); } }
    throw Err("Bu alana klavye kullanmadan yazılamıyor; bu adımı kullanıcı yapsın");
  }
  static string Text(IntPtr h) { IntPtr n; Msg(h, 0xE, IntPtr.Zero, IntPtr.Zero, 2, 3000, out n); var s = new StringBuilder(n.ToInt32() + 2); Msg(h, 0xD, new IntPtr(s.Capacity), s, 2, 5000, out n); return s.ToString(); }
  static string Flat(string s) { return (s ?? "").Replace("\r\n", "\n").Replace("\r", "\n").TrimEnd('\n'); }
  static D Scroll(IntPtr h, D q) {
    var up = S(q, "yon") == "yukari"; var n = Has(q, "adim") ? Math.Max(1, Math.Min(20, I(q, "adim"))) : 1; object p; AutomationElement e = Has(q, "no") ? El(h, q) : null;
    for (var i = 0; e != null && i < 8; i++) { if (e.TryGetCurrentPattern(ScrollPattern.Pattern, out p)) break; e = TreeWalker.ControlViewWalker.GetParent(e); }
    if (e == null) e = AutomationElement.FromHandle(h).FindFirst(TreeScope.Subtree, new PropertyCondition(ScrollPattern.VerticallyScrollableProperty, true));
    if (e == null || !e.TryGetCurrentPattern(ScrollPattern.Pattern, out p) || !((ScrollPattern)p).Current.VerticallyScrollable) throw Err("Bu pencere fare kullanmadan kaydırılamıyor");
    for (var i = 0; i < n; i++) { Alive(); ((ScrollPattern)p).ScrollVertical(up ? ScrollAmount.LargeDecrement : ScrollAmount.LargeIncrement); } return new D();
  }
}
