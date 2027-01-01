/** Nokta baskı resimleri; ton dosyaları resources/walls içinde; Gezegen ve sonrası dosyasızdır, draw.ts çizer. */
export const NAMES: Record<string, string> = { 'nokta-bulut': 'Bulut', 'nokta-dag': 'Dağ', 'nokta-dalga': 'Dalga', 'nokta-kumul': 'Kumul', 'nokta-orman': 'Sisli orman', 'nokta-kus': 'Kuş sürüsü', 'nokta-balina': 'Balina', 'nokta-agac': 'Yalnız ağaç', 'nokta-ay': 'Ay', 'nokta-heykel': 'Heykel', 'nokta-el': 'Eller', 'nokta-damla': 'Damla', 'nokta-cicek': 'Gelincik', 'nokta-gezegen': 'Gezegen', 'nokta-gokada': 'Gökada', 'nokta-dugum': 'Düğüm', 'nokta-sarmal': 'Sarmal', 'nokta-arazi': 'Akan arazi', 'nokta-harita': 'Eş yükselti', 'nokta-kivrim': 'Kıvrım', 'nokta-lav': 'Lav', 'nokta-huni': 'Huni', 'nokta-halka': 'Su halkaları' }
/** Programla gelen resimlerin dosya adları; ayarlarda kayıtlı eski adlar değişmez. */
const FILES: Record<string, string> = { 'nokta-agac': 'tree', 'nokta-ay': 'moon', 'nokta-balina': 'whale', 'nokta-bulut': 'cloud', 'nokta-cicek': 'poppy', 'nokta-dag': 'mountain', 'nokta-dalga': 'wave', 'nokta-damla': 'drop', 'nokta-el': 'hands', 'nokta-heykel': 'statue', 'nokta-kumul': 'dunes', 'nokta-kus': 'birds', 'nokta-orman': 'misty-forest', 'kuzey': 'north', 'orman': 'forest', 'sera': 'greenhouse', 'vadi': 'valley' }
export const wallFile = (name: string) => { const m = /^hazir-([a-z-]+)\.(webp|jpg)$/.exec(name), f = m && Object.hasOwn(FILES, m[1]) ? FILES[m[1]] : ''; return f && `${f}.${m![2]}` }
export const AUTO = 'nokta-oto'
/** Günün saatine göre değişen resim. */
export const byHour = (h = new Date().getHours()) => (h < 6 ? 'nokta-ay' : h < 9 ? 'nokta-orman' : h < 12 ? 'nokta-dag' : h < 15 ? 'nokta-bulut' : h < 18 ? 'nokta-kumul' : h < 21 ? 'nokta-dalga' : 'nokta-agac')
/** Seçilmemişse gün içinde değişir; boş yazı düz zemindir. Eski renkli manzarayı seçmiş olanlar buluta geçer. */
export const sceneOf = (w?: string) => (w === undefined || w === AUTO ? byHour() : w.startsWith('piksel-') ? 'nokta-bulut' : w)
/** Mürekkepler: [ad, açık tema, koyu tema]. */
export const INKS: Record<string, [string, string, string]> = { mavi: ['Mavi', '#2c70c8', '#6a98e0'], yesil: ['Yeşil', '#3c8a3a', '#82c46c'], mor: ['Mor', '#7256c4', '#a48be8'], kirmizi: ['Kırmızı', '#c8453a', '#e8837a'], turuncu: ['Turuncu', '#c0701c', '#e8a860'], gri: ['Gri', '#5c626e', '#9aa2b0'] }
export const PAPER = { light: '#ffffff', dark: '#121419' }
/** Mürekkebi zemine karıştırıp ekran belleğindeki sıraya (ABGR) çevirir. */
export const inkOf = (tone: string | undefined, dark: boolean, power = 1) => { const n = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), a = n((INKS[tone ?? 'mavi'] ?? INKS.mavi)[dark ? 2 : 1]), b = n(dark ? PAPER.dark : PAPER.light), [r, g, l] = a.map((v, i) => Math.round(b[i] + (v - b[i]) * power)); return ((255 << 24) | (l << 16) | (g << 8) | r) >>> 0 }
