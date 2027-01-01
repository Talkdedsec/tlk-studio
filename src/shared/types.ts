import type { Cut } from './cut'
// Ana süreç ile arayüz arasındaki sözleşme. Değişirse preload, main ve arayüz birlikte güncellenir.
export type Builtin = 'claude' | 'codex' | 'gemini' | 'copilot' | 'opencode'
/** Kullanıcının eklediği yapay zekâlar `ozel-` ile başlar. */
export type Provider = Builtin | `ozel-${string}`
export interface Bring {
  skills: { id: string; name: string; count: number; have: boolean }[]
  servers: { id: string; name: string; from: string; line: string; /** Çalışması için gereken ama kurulu olmayan program. */ lack?: string; keys: string[]; /** Bulunamayan değerler; elle yazılmalı. */ need: string[]; off: boolean; /** Eski, artık desteklenmeyen bağlantı türü. */ old: boolean; have: boolean }[]
  apis: { id: string; name: string; from: string; url: string; key: boolean; local: boolean; have: boolean }[]
}
export interface Brought { n: number; bad: { name: string; why: string }[]; settings: Settings }
export interface Custom { id: Provider; name: string; kind: 'acp' | 'api'; command?: string; args?: string[]; url?: string; model?: string; key?: boolean; /** Adres yalnız chat/completions biçimini konuşuyor. */ chat?: boolean }
/** auto: yalnız Claude'da; hangi işin sorulacağına kendi denetimi karar verir. Diğerlerinde edits gibi çalışır. */
export type Permission = 'full' | 'auto' | 'edits' | 'ask' | 'read'
export type Side = 'top' | 'right' | 'bottom' | 'left'

export interface Step { t: 'step'; id: string; kind: 'read' | 'edit' | 'run' | 'search' | 'web' | 'think' | 'agent' | 'other'; title: string; input?: string; output?: string; status: 'run' | 'ok' | 'fail'; ts?: number; end?: number; /** Düzenlemede eklenen ve çıkan satır. */ add?: number; del?: number; /** Bu adımı yapan yardımcı ajanın adımı. */ of?: string }
export type Part = { t: 'text'; text: string } | Step
export interface FileChange { path: string; add: number; del: number; undone?: boolean }
export interface TurnUndo { before: string; after: string; files: FileChange[]; undone?: boolean; shared?: string[]; /** Değişikliğin yapıldığı klasör. */ cwd?: string }
export interface Message { id: string; role: 'user' | 'assistant' | 'note'; ts: number; end?: number; parts: Part[]; error?: string; tokens?: number; /** Kullanım hakkı dolduğu için durdu; resets: yenilenme zamanı. */ limit?: { resets?: number }; undo?: TurnUndo; provider?: Provider; skills?: string[]; /** Temizlenen konuşmanın oturumları; geri dönmek için. */ back?: Partial<Record<Provider, string>>; /** Hangi temizleme notuna geri dönüldü. */ ret?: string }

export interface Question { id: string; text: string; options: { label: string; desc?: string }[]; multi?: boolean }
export interface Ask { id: string; kind: 'tool' | 'question' | 'plan'; title: string; detail?: string; questions?: Question[] }
export type Decision = { ok: boolean; always?: boolean; answers?: Record<string, string>; /** Reddederken ajana söylenen düzeltme. */ note?: string }

export interface ChatDoc {
  v: 1
  provider: Provider
  model?: string
  effort?: string
  permission: Permission
  cwd?: string
  /** Ana klasöre ek olarak görebildiği klasörler; dirsNew: ajana henüz söylenmedi. */
  dirs?: string[]
  dirsNew?: boolean
  /** Hangi yapay zekâya programın tanıtımı verildi (sürüm no). */
  knows?: Partial<Record<string, number>>
  instructions?: string
  /** Soruları soran kart ya da mod; yalnız onun soru sohbetinde bulunur. */
  asker?: string
  /** Süren oturuma en son söylenen kalıcı talimatlar. */
  rules?: string
  icon?: string
  sessions: Partial<Record<Provider, string>>
  carry?: boolean
  acct?: string
  /** Bu sohbete özel hesap; '' ana hesap, boşsa klasörün ya da genel seçim. */
  useAcct?: string
  /** Her yapay zekânın gördüğü son ileti; geri dönülünce yalnız arada geçenler anlatılır. */
  marks?: Partial<Record<Provider, string>>
  later?: Later[]
  /** Kapanışta sırada bekleyen iletiler. */
  queue?: { id: string; text: string; skills?: string[] }[]
  /** Oturumun açıldığı klasör; değişirse oturum yeniden başlar. */
  at?: string
  role?: 'yardimci'
  /** Alt sohbetin derinliği; boşsa kullanıcının sohbeti. */
  level?: number
  summary?: string
  copy?: Copy
  messages: Message[]
}
/** Sohbetin kendi çalışma kopyası (git worktree). base: ana klasöre en son getirilen hal. */
export interface Copy { dir: string; repo: string; branch: string; base: string; from: string; cwd?: string; /** GitHub'a gönderildiyse isteğin adresi. */ pr?: string; /** Yarış için açıldıysa o yarışın kimliği. */ race?: string }
/** Programın kendi geçmişindeki, TLK Studio dışında başlamış olabilecek konuşma. */
export interface Past { provider: 'claude' | 'codex'; id: string; title: string; ts: number }
export interface Skill { id: string; name: string; description: string; source: string }
export interface FreshInfo { code: string; hash: string; ok: boolean; every: number; last?: number; err?: string; busy?: boolean }
export interface Device { w: number; h: number; dpr: number; scale: number; ios?: boolean; fresh?: boolean }
export interface Usage { days: { day: string; tokens: number; turns: number; ms: number }[]; by: { provider: Provider; tokens: number; turns: number; ms: number }[]; hours: number[]; streak: number; files: number; add: number; del: number; since?: number }
export interface Limit { name: string; used: number; resets?: number; mins?: number }
export interface FileRow { name: string; path: string; dir: boolean }
export interface Later { id: string; text: string; at: number; /** Dosya program dışında değiştiği için onay bekliyor. */ held?: boolean; every?: 'hour' | 'five' | 'day' | 'week'; skills?: string[]; /** Yarıda kalan hangi cevabı sürdürecek. */ of?: string }
export interface Account { id: string; provider: Provider; name: string }
export interface Server { /** Başka programdan gelirken bulunamayan değerlerin adları. */ need?: string[]; id: string; name: string; command?: string; args: string[]; url?: string; on: boolean; keys: string[]; scope?: 'all' | 'yardimci' | string[] }
export interface Plugin {
  /** Her kurulumda değişir; eski çerçeveler yeni izinleri devralmasın. */
  rev?: string; id: string; name: string; version: string; description: string; pages: ModPage[]; permissions: string[]; /** İnternet izniyle açabileceği siteler. */ sites: string[]; /** Kullanıcının henüz onaylamadığı izinler; varken mod çalışmaz. */ pending?: string[]; skin?: { dark: Record<string, string>; light: Record<string, string> }; /** Programın görünümüne eklenen biçim. */ css?: string; /** Arka planda çalışan betiği var mı? */ script?: boolean; commands: ModCommand[]; /** Üst çubuktaki düğmenin yazısı. */ button?: string; /** Önceki hâli saklı mı? */ old?: boolean }
/** Sayfanın durduğu yer: sekme, yan panel, ana sayfanın yeri, yüzen pencere. */
export interface ModPage { id: string; file: string; name: string; place: 'tab' | 'side' | 'home' | 'float'; w?: number; h?: number }
export interface ModCommand { id: string; name: string; key?: string }
export interface RemoteState { on: boolean; url?: string; link?: string; qr?: string; error?: string; devices: { id: string; name: string; since: number; seen: number }[] }
export type ChatStatus = 'idle' | 'working' | 'needs' | 'done' | 'error'
export interface ChatState { path: string; doc: ChatDoc; status: ChatStatus; asks: Ask[]; queue: { id: string; text: string; by?: string; skills?: string[] }[]; wait?: boolean; /** Bekleme nedeni ve sırası. */ load?: string; /** Son tur kullanım hakkı dolduğu için durdu. */ limited?: boolean; /** Pencereye gönderilmeyen daha eski ileti sayısı. */ more?: number; /** Ajan bu andan beri ses vermiyor. */ quiet?: number; context?: { used: number; size?: number }; cwd: string }
export type ChatPatch = { path: string; meta?: Partial<Omit<ChatState, 'path' | 'doc'>>; doc?: Partial<Omit<ChatDoc, 'messages'>>; messages?: Message[]; /** Süren cevabın yalnız değişen parçaları: [sıra, parça]. */ part?: { id: string; list: [number, Message['parts'][number]][] }; reset?: boolean }

export type EdgeMode = 'every' | 'free' | 'all' | 'first' | 'some' | 'gather'
export interface EdgeRule { mode?: EdgeMode; ask?: boolean; when?: string; /** Yalnız önceki adım hata verirse taşır. */ fail?: boolean; tries?: number; count?: number; secs?: number; delay?: number; has?: string; judge?: string }
export interface FlowConf { brief?: string; fresh?: boolean; every?: 'hour' | 'day' | 'week'; at?: number; input?: string; judge?: string; /** Bir çalışmada en çok kaç ileti gidebilir; aşılınca akış durup sorar. */ max?: number; /** En çok kaç dakika çalışabilir. */ mins?: number; /** Bir çalışmada en çok kaç token harcanabilir. */ tokens?: number; /** Kullanıcının elle yazdığı iletinin cevabı da oklardan geçer. */ mine?: boolean; /** Akışı yöneten sohbet. */ chief?: string }
/** Çalışma klasöründeki dosya ya da klasörü canlı gösteren kart. of: klasörü belirleyen sohbet ya da tuval; line: gidilecek satır; peek: kartı açan klasör kartı; open: açık alt klasörler. */
export interface DiskRef { of: string; path: string; dir?: boolean; line?: number; peek?: string; open?: string[] }
export interface CanvasNode { id: string; type: 'file' | 'group' | 'link' | 'text'; x: number; y: number; width: number; height: number; color?: string; file?: string; url?: string; label?: string; text?: string; atolye?: { zoom?: number; flow?: FlowConf; folder?: string; /** Klasördeki yeni dosyalar çerçeveye kendiliğinden gelir. */ live?: boolean; /** Çerçeveye bir kez gelmiş dosyalar; kaldırılan geri gelmez. */ seen?: string[]; opacity?: number; /** Üst üste gelen kartlarda sıra; büyük olan üstte. */ z?: number; /** Yanlışlıkla taşınmasın. */ lock?: boolean; disk?: DiskRef } }
export interface CanvasEdge { id: string; fromNode: string; toNode: string; fromSide?: Side; toSide?: Side; atolye?: EdgeRule }
export interface CanvasDoc { nodes: CanvasNode[]; edges: CanvasEdge[] }
export type FocusView = 'tiles' | 'free' | 'stage' | 'strip' | 'wall'
export interface FocusDoc { v: 1; view: FocusView; items: string[]; main?: string; /** Döşemede sütun ve satır payları. */ cols?: number[]; rows?: number[]; /** Serbest düzen. */ cut?: Cut }
/** Görev panosu. */
export interface Task { id: string; title: string; text?: string; col: 'todo' | 'run' | 'done'; ts: number; chat?: string; provider?: Provider; state?: 'needs' | 'error'; /** Son cevabın başı ya da hata. */ note?: string; issue?: { no: number; url: string }; pr?: string }
export interface BoardDoc { v: 1; /** Her görev klasörün ayrı kopyasında yapılsın. */ copy?: boolean; tasks: Task[] }
/** Yan yana yarış; pick: seçilen sohbet, shut: kopyalar kaldırıldı. */
export interface RaceDoc { v: 1; id?: string; text: string; runs: { chat: string; provider: Provider }[]; pick?: string; shut?: boolean }
export interface Issue { no: number; title: string; text: string; url: string; labels: string[] }
/** GitHub'a gidecekler. others: bu işten önce yapılmış ama gönderilmemiş kayıtlar; risky: gizli bilgi olabilecek dosyalar. */
export interface Outgoing { repo: string; base: string; branch: string; pr?: string; files: { path: string; add: number; del: number }[]; others: string[]; risky: string[]; mark: string }
export interface DaySum { day: string; by: { provider: Provider; tokens: number; turns: number; ms: number }[]; chats: { path: string; providers: Provider[]; turns: number; tokens: number; ms: number; files: number; add: number; del: number; ask: string; last: string; ts: number }[]; /** Yarım kalanlar. */ open: { path: string; title?: string; why: string }[] }
/** size: programın kendisi kurabiliyorsa inecek dosyanın boyu; yoksa yalnız sayfa açılır. */
export interface NewVersion { now: string; last?: string; url?: string; none?: boolean; size?: number }
export interface TermDoc { v: 1; cwd?: string; start?: string; /** Akışta sırası gelince çalışan sabit komut. */ step?: string }

export interface VaultEntry { path: string; name: string; dir: boolean; link?: string; mtime: number; children?: VaultEntry[] }
export interface TrashItem { id: string; path: string; ts: number; links?: Record<string, string> }

export interface FlowPending { id: string; kind: 'ask' | 'route' | 'empty' | 'tries' | 'burst' | 'run'; edge?: string; from: string; to?: string; text: string; why: string; /** Çalışmak için onay bekleyen komut ve klasörü. */ cmd?: string; cwd?: string; /** Program kapanınca yarıda kalan iş. */ cut?: boolean }
export interface FlowLog { ts: number; text: string }
export interface FlowState { key: string; canvas: string; group: string; running: boolean; paused: boolean; pending: FlowPending[]; log: FlowLog[]; live: string[]; /** Bu çalışmada giden ileti sayısı ve başlangıcı. */ sent?: number; since?: number; spent?: number }

export interface ProviderInfo { id: Provider; name: string; found: boolean; path?: string; hint: string }
export interface ModelInfo { id: string; name: string; efforts?: string[] }

/** got: süren indirmede inen bayt; size: kalan indirmenin toplamı. */
export interface VoiceState { able: boolean; ready: boolean; gpu: boolean; size: number; got: number | null; /** Mac ve Linux'ta önce çalıştırılacak kurulum satırı. */ tool?: string }
export interface Settings {
  /** Program dili; boşsa Windows'un dili. */
  lang?: 'tr' | 'en'
  /** Konuşma dili. */
  voice?: 'tr' | 'en' | 'auto'
  /** Sesle konuşurken cevap okunsun; boşsa okunur. */
  spoken?: boolean
  /** Yeni açılan Yardımcı'nın yapay zekâsı ve modeli. */
  helper?: { provider: Provider; model?: string }
  vault: string
  theme: 'dark' | 'light' | 'system'
  accent: string
  scale: number
  grid: 'dots' | 'lines' | 'none'
  wallpaper?: string
  dim: number
  /** Nokta baskı arka plan: mürekkep, nokta boyu, belirginlik ve kendi resmini noktalama. */
  tone?: string
  cell?: number
  power?: number
  dots?: boolean
  provider: Provider
  permission: Permission
  models: Partial<Record<Provider, string>>
  instructions: string
  notify: boolean
  sidebar: number
  accounts?: Account[]
  account?: Partial<Record<Provider, string>>
  /** Kasa klasörüne özel hesap: klasör → yapay zekâ → hesap ('' ana hesap). */
  dirAccounts?: Record<string, Partial<Record<Provider, string>>>
  servers?: Server[]
  plugins?: string[]
  skin?: string
  customs?: Custom[]
  external?: boolean
  /** Sohbetler içteki tarayıcıyı kullanabilir (boşsa açık) ve kullanıcının kendi tarayıcısını kullanabilir (boşsa kapalı). */
  webIn?: boolean
  webMine?: boolean
  /** Bilgisayardaki başka programları kim kullanabilir (boşsa hiçbiri). */
  pc?: 'off' | 'helper' | 'all'
  /** Küçük Yardımcı penceresini her yerden açan tuşlar; 'off' kapalı. */
  quickKey?: string
  /** Sohbetler programı yönetebilir: tuval, not, kart, başka sohbet (boşsa açık). */
  studio?: boolean
  /** Yeni sohbet adını ilk iletiden alsın (boşsa açık). */
  autoName?: boolean
  keys?: Record<string, string>
  tray?: boolean
  autostart?: boolean
  awake?: 'off' | 'work' | 'on'
  guard?: number
  /** İşlemci bu yüzdenin üstünde beş saniye kalırsa yeni turlar bekler; 0 kapalı. */
  guardCpu?: number
  /** Hak dolunca aynı yapay zekânın başka hesabına geç. */
  autoSwitch?: boolean
  sleep?: number
  skills?: string[]
  cards?: string[]
  sound?: 'off' | 'soft' | 'bell' | 'tick' | 'low'
  events?: { done?: boolean; needs?: boolean; error?: boolean; limit?: boolean; flow?: boolean }
  /** Kenar çubuğunda elle verilen sıra: klasör yolu → içindekiler. */
  order?: Record<string, string[]>
  /** 3: piksel karşılama ekranı görüldü. */
  toured?: boolean | 2 | 3
  /** Piksel manzara kıpırdamasın. */
  still?: boolean
  density?: 'tight' | 'normal'
  text?: number
  calm?: boolean
  map?: boolean
  /** Tarayıcı kartında son seçilen telefon. */
  phone?: string
  /** Dosya panelinde yazılanlar kendiliğinden kaydedilsin. */
  autoSave?: boolean
  /** Dosyaların açılacağı düzenleyici. */
  editor?: 'vscode' | 'cursor' | 'windsurf' | 'zed' | 'folder'
  /** Pildeyken hareketi ve arka planı durdur (boşsa açık). */
  saver?: boolean
  /** false: ekran kartı kullanılmaz; yeniden başlatınca geçerli olur. */
  gpu?: boolean
  /** Günde bir yeni sürüm denetle. */
  updates?: boolean
  tabs: string[]
  active?: string
  split?: string
  views: Record<string, { x: number; y: number; z: number }>
}

export interface SearchHit { kind: 'chat' | 'note' | 'file'; path: string; line?: number; text: string; /** Bulunan ileti. */ msg?: string }

export interface Api {
  settings: { get(): Promise<Settings>; set(p: Partial<Settings>): Promise<Settings> }
  vault: {
    tree(): Promise<VaultEntry[]>
    read(path: string): Promise<string>
    /** base: yazanın gördüğü son hal. Dosya bu arada değiştiyse eklenenler korunur; kaydedilen metin döner. */
    write(path: string, text: string, base?: string): Promise<string>
    create(dir: string, name: string, ext: string, text: string): Promise<string>
    mkdir(dir: string, name: string): Promise<string>
    rename(path: string, name: string): Promise<string>
    move(path: string, dir: string): Promise<string>
    remove(path: string): Promise<string>
    restore(id: string): Promise<string>
    trash(): Promise<TrashItem[]>
    link(dir: string, unlink?: boolean, remote?: string): Promise<string | null>
    savePicture(dir: string, name: string, data: ArrayBuffer): Promise<string>
    importFile(dir: string, abs: string): Promise<string>
    pickFolder(): Promise<string | null>
    pickVault(): Promise<string | null>
    pickWallpaper(): Promise<string | null>
    reveal(path: string): Promise<void>; launch(path: string): Promise<void>; abs(path: string): Promise<string>
    search(q: string): Promise<SearchHit[]>
  }
  chat: {
    open(path: string, all?: boolean): Promise<ChatState>
    older(path: string, before: string): Promise<{ messages: Message[]; more: number }>
    send(path: string, text: string, skills?: string[]): Promise<void>
    stop(path: string): Promise<void>
    unqueue(path: string, id: string): Promise<void>
    /** Sıradaki iletiyi beklemeden çalışan ajana söyler. */
    steer(path: string, id: string): Promise<void>
    past(path: string): Promise<Past[]>
    resume(path: string, p: Past): Promise<string>
    decide(path: string, ask: string, d: Decision): Promise<void>
    set(path: string, p: Partial<Pick<ChatDoc, 'provider' | 'model' | 'effort' | 'permission' | 'cwd' | 'dirs' | 'instructions' | 'icon' | 'useAcct'>>): Promise<void>
    clear(path: string): Promise<void>
    /** Temizlenmiş konuşmaya geri döner. */
    back(path: string, note: string): Promise<void>
    /** Sessiz kalan ajanı beklemeyi sürdürür. */
    calm(path: string): Promise<void>
    laterNow(path: string, id: string): Promise<void>
    branch(path: string, message: string): Promise<string>
    undo(path: string, message: string, file?: string): Promise<string>
    diff(path: string, message: string, file: string): Promise<string>
    copyDiff(path: string): Promise<{ path: string; add: number; del: number; text: string }[]>
    later(path: string, item: Omit<Later, 'id'>): Promise<void>
    unlater(path: string, id: string): Promise<void>
    /** Hak dolunca yarıda kalan turu sonra ya da başka yapay zekâ veya hesapla sürdürür. */
    again(path: string, message: string, how: { at?: number; provider?: Provider; account?: string | null }): Promise<void>
    copy(path: string, act: 'start' | 'status' | 'bring' | 'drop' | 'commit', text?: string): Promise<{ files: number; note?: string; /** Kopyanın klasörü bu bilgisayarda yok. */ lost?: boolean }>
    assistant(): Promise<string>
    /** Özel sekmeyi geliştiren sohbet; yoksa açılır. */
    tab(path: string): Promise<string>
    compact(path: string): Promise<void>
    list(): Promise<{ path: string; status: ChatStatus; ts: number; last: string }[]>
  }
  files: { list(of: string, dir: string): Promise<FileRow[]>; read(of: string, p: string, since?: number): Promise<{ path: string; text?: string; image?: string; mtime: number; big?: boolean; /** UTF-8 değil: yalnız okunur. */ old?: boolean; same?: boolean }>; write(of: string, p: string, text: string, mtime: number): Promise<number>; find(of: string, p: string): Promise<{ path: string; line?: number } | null>; changes(of: string): Promise<{ path: string; state: string }[]>; diff(of: string, p: string): Promise<string>; editor(of: string, p: string, line?: number): Promise<void>; match(of: string, q: string): Promise<FileRow[]>; pictures(of: string, list: string[]): Promise<string[]>; info(of: string, p: string): Promise<{ abs: string; dir: boolean; size: number; mtime: number; remote?: boolean; runs?: boolean }>; /** Diskteki tam yollar; uzaktaysa sunucu:yol. */ where(of: string, l: string[]): Promise<string[]>; show(of: string, p: string): Promise<void>; launch(of: string, p: string): Promise<void>; make(of: string, dir: string, name: string, folder?: boolean): Promise<string>; rename(of: string, p: string, name: string): Promise<string>; move(of: string, p: string, dir: string): Promise<string>; twin(of: string, p: string): Promise<string>; trash(of: string, p: string): Promise<void>; /** ok verilmezse dışarıdan gelen kopyalanmaz, yalnız adı döner. */ bring(of: string, dir: string, from: string[], ok?: boolean): Promise<{ path: string; dir: boolean; out: boolean }[]> }
  skills: { list(): Promise<Skill[]>; sources(): Promise<{ id: string; name: string; count: number }[]>; read(id: string): Promise<string>; save(name: string, text: string): Promise<void>; remove(id: string): Promise<void>; toggle(id: string, on: boolean): Promise<Settings>; import(): Promise<number>; folder(): Promise<string | null> }
  board: { add(path: string, l: { title: string; text?: string; issue?: Task['issue'] }[]): Promise<Task[]>; edit(path: string, id: string, x: { title?: string; text?: string }): Promise<void>; move(path: string, id: string, col: Task['col'], before?: string): Promise<void>; /** Dönen anahtarla görev geri getirilir. */ remove(path: string, id: string): Promise<string>; restore(key: string): Promise<void>; copies(path: string, on: boolean): Promise<void>; start(path: string, id: string, p?: Provider): Promise<string> }
  race: { check(path: string): Promise<{ ok: boolean; why?: string; dirty: number }>; start(path: string, text: string, who: Provider[]): Promise<void>; stop(path: string): Promise<void>; pick(path: string, chat?: string): Promise<{ files: number; left: string[] }> }
  github: { issues(path: string): Promise<{ repo: string; list: Issue[] }>; preview(chat: string): Promise<Outgoing>; send(chat: string, title: string, body: string, mark: string): Promise<{ url: string }> }
  usage: { get(): Promise<Usage>; day(d?: string): Promise<DaySum>; limits(): Promise<Limit[]>; load(): Promise<{ total: number; free: number; own: number; cpu: number; agents: string[] }>; /** Ajanların tuttuğu bellek; 'codex:' ortak süreçtir. */ memory(): Promise<{ path: string; bytes: number }[]>; rest(path: string): Promise<void> }
  customs: { save(c: Omit<Custom, 'id'> & { id?: Provider }, key?: string): Promise<Settings>; remove(id: Provider): Promise<Settings>; /** Bağlantıyı dener. */ test(c: Omit<Custom, 'id'> & { id?: Provider }, key?: string): Promise<{ ok: boolean; chat?: boolean; models?: number; names?: string[]; why?: string }> }
  card: { get(path: string): Promise<unknown>; set(path: string, data: unknown): Promise<void>; send(path: string, text: string): Promise<string>; /** Yapay zekâya sorar, cevabını verir. */ ask(path: string, text: string): Promise<string>; emit(path: string, text: string): Promise<boolean>; fresh(path: string): Promise<FreshInfo | null>; allow(path: string, hash: string, every: number): Promise<void>; forbid(path: string): Promise<void>; refresh(path: string): Promise<void> }
  workspace: { export(): Promise<string | null>; import(): Promise<string | null>; state(): Promise<WorkState | null>; cancel(): Promise<void> }
  /** Pencerenin verilen parçasını resim olarak kaydettirir. */
  copy(text: string): Promise<void>
  copied(): Promise<string>
  picture(box: { x: number; y: number; width: number; height: number }, name: string): Promise<string | null>
  web: { shot(id: number, box: { x: number; y: number; width: number; height: number }): Promise<string>; device(id: number, d: Device | null): Promise<void>; /** Ajanın sayfası ekranda hazır. */ greet(of: string, id: number): Promise<void>; /** Kullanıcının tarayıcısına bağlanmayı dener. */ mine(): Promise<{ name: string }> }
  external(on: boolean): Promise<{ command: string } | null>
  agents: { providers(): Promise<ProviderInfo[]>; models(p: Provider): Promise<ModelInfo[]> }
  accounts: { add(p: Provider, name: string): Promise<string>; use(p: Provider, id?: string): Promise<Settings>; remove(id: string): Promise<Settings>; /** Programın kendi bildirdiği giriş durumu; bildirmiyorsa null. */ status(p: Provider, id?: string): Promise<{ in: boolean; plan?: string } | null>; logout(p: Provider, id?: string): Promise<void>; /** Klasöre özel hesap; undefined seçimi kaldırır. */ folder(dir: string, p: Provider, id?: string): Promise<Settings> }
  servers: { save(s: Omit<Server, 'id' | 'keys'> & { id?: string }, values: Record<string, string>): Promise<Settings>; remove(id: string): Promise<Settings> }
  /** Diğer programlardaki beceri, bağlantı ve API'leri getirme. */
  bring: { scan(): Promise<Bring>; take(p: { servers: string[]; apis: string[] }): Promise<Brought>; paste(text: string): Promise<Brought & { need: string[] }> }
  plugins: { list(): Promise<Plugin[]>; /** Donan ekran yenilendiyse bir kez doğru döner. */ stuck(): Promise<boolean>; install(): Promise<Plugin | null>; toggle(id: string, on: boolean): Promise<Settings>; remove(id: string): Promise<Settings>; sample(): Promise<string>; /** Programla gelen hazır eklentiler. */ ready(): Promise<Plugin[]>; add(id: string): Promise<Plugin>; /** Modu tek dosya olarak kaydeder. */ share(id: string): Promise<string | null>; /** Dosyadan mod kurar. */ open(): Promise<Plugin | null>; back(id: string): Promise<Plugin>; get(id: string): Promise<unknown>; set(id: string, data: unknown): Promise<void>; ask(id: string, text: string): Promise<string>; fetch(id: string, url: string, o?: { method?: string; headers?: Record<string, string>; body?: string }): Promise<{ status: number; text: string }>; /** Komutu kullanıcıya sorup kasada çalıştırır. */ run(id: string, cmd: string): Promise<{ code: number | null; text: string }> }
  remote: { get(): Promise<RemoteState>; toggle(on: boolean): Promise<RemoteState>; renew(): Promise<RemoteState>; unpair(id: string): Promise<RemoteState> }
  openWindow(path: string): Promise<void>
  /** Küçük Yardımcı penceresi; kısayolun alınıp alınamadığını döner. */
  quick(act: 'open' | 'hide' | 'main' | 'state', /** 'main' ile: ana pencerede açılacak şey. */ job?: QuickJob): Promise<boolean>
  /** Programı yeniden başlatır (dil değişince). */
  restart(): Promise<void>
  /** Sesle yazma: 16 kHz tek kanal WAV verilir, metin döner. */
  voice: { state(): Promise<VoiceState>; install(): Promise<VoiceState>; cancel(): Promise<void>; remove(): Promise<VoiceState>; warm(): Promise<void>; hear(wav: ArrayBuffer): Promise<string> }
  term: { open(id: string, cwdOf: string, cols: number, rows: number): Promise<{ back: string; wait?: string }>; write(id: string, d: string): void; resize(id: string, c: number, r: number): void; kill(id: string): Promise<void>; /** Terminal açılınca çalışacak komut; kullanıcı yazdığı için izinli sayılır. */ start(path: string, cmd: string): Promise<void> }
  flow: {
    get(canvas: string): Promise<FlowState[]>
    start(canvas: string, group: string, text: string, lines: boolean, how?: 'add' | 'again'): Promise<void>
    stop(canvas: string, group: string): Promise<void>
    pause(canvas: string, group: string, on: boolean): Promise<void>
    /** Kendiliğinden başlama kullanıcı tarafından seçildi; kaydı olmayan zamanlama çalışmaz. */
    clock(canvas: string, group: string, every?: string, input?: string): Promise<void>
    settle(canvas: string, group: string, id: string, action: 'keep' | 'drop' | 'back' | 'skip', text?: string): Promise<void>
    allowed(clear?: boolean): Promise<{ cwd: string; cmd: string }[]>
  }
  pdf(name: string, html: string): Promise<string | null>
  /** Yayınlanmış son sürüm; henüz yayın yoksa none. */
  update: { check(): Promise<NewVersion>; install(): Promise<void>; cancel(): Promise<void> }
  openExternal(url: string): Promise<void>
  pathOf(f: File): string
  on(cb: (e: AppEvent) => void): () => void
}
/** Küçük Yardımcı penceresinin ana pencereye devrettiği iş. */
export type QuickJob =
  | { is: 'sekme'; path: string; right?: boolean; /** Yeni sohbetin henüz kaydedilmemiş taslağı. */ text?: string }
  | { is: 'goster' | 'gecmis' | 'gonder'; path: string }
  | { is: 'dosya'; of: string; path: string; line?: number }
  | { is: 'ayar'; page: string }
  | { is: 'kur'; id: Provider }
/** Süren dışa (out) ya da içe aktarma. n/of: dosya, got/size: bayt; of 0 iken dosyalar sayılıyor. */
export interface WorkState { out: boolean; n: number; of: number; got: number; size: number; stop?: boolean }
export type AppEvent =
  | { type: 'workspace'; state: WorkState | null }
  | { type: 'chat'; patch: ChatPatch }
  | { type: 'vault' }
  | { type: 'mods' }
  | { type: 'note'; path: string }
  /** Kullanıcının görmesi gereken sorun. */
  | { type: 'say'; text: string }
  | { type: 'file'; path: string }
  | { type: 'moved'; from: string; to: string }
  | { type: 'term'; id: string; data: string }
  | { type: 'termExit'; id: string; /** Dosyası silindi; ekranı da atılır. */ gone?: boolean }
  | { type: 'flow'; state: FlowState }
  | { type: 'ekran'; is: string; path?: string; what?: string }
  /** Yalnız ana pencereye gider. */
  | { type: 'is'; job: QuickJob }
  | { type: 'goto'; path: string; focus?: boolean; /** Yanına konduğu sohbet; ikisi birlikte gösterilir. */ near?: string }
  | { type: 'settings'; settings: Settings }
  /** Ajan içteki tarayıcıda sayfa açtı ya da kapattı. */
  | { type: 'web'; of: string; open: boolean }
  | { type: 'remote'; state: RemoteState }
  | { type: 'voice'; state: VoiceState }
  /** Güncelleme dosyasının inişi. */
  | { type: 'update'; got: number; size: number }
