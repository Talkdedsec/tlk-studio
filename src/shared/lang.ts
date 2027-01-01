import en from './en.json'
/** Program dili. Ana süreçte lang.ts, arayüzde ön yükleme bu sayfa açılmadan önce belirler. Değişince program yeniden başlar. */
export const EN = (globalThis as { dil?: string }).dil === 'en'
export const LOC = EN ? 'en-US' : 'tr-TR'
/** Ondalık ayırıcı: Türkçede virgül. */
export const dec = (s: string) => (EN ? s : s.replace('.', ','))
export const pct = (n: number | string) => (EN ? `${n}%` : `%${n}`)
/** Çeviri. Kaynakta elle yazılmaz: tools/translate.cjs sözlükteki yazıları derlerken buna bağlar.
 *  {0} sırayla değerler; {0|file|files} sayıya göre tekil ya da çoğul. */
export const say = (table: Record<string, string>, k: string, a: unknown[]) => {
  const t = table[k] ?? k
  return a.length ? t.replace(/\{(\d+)(?:\|([^|}]*)\|([^}]*))?\}/g, (_, i, one, many) => (one === undefined ? String(a[+i]) : Number(a[+i]) === 1 ? one : many)) : t
}
export const L = (k: string, ...a: unknown[]) => say(EN ? (en as Record<string, string>) : {}, k, a)
/** Tek dosyaya özel çeviri. */
export const T = (k: string, e: string, ...a: unknown[]) => say(EN ? { [k]: e } : {}, k, a)
/** Sayfaya metin olarak gönderilen işlevin içindeki yazılar da program diline döner. */
export const inEnglish = (f: Function, on = EN) => (on ? f.toString().replace(/(["'`])([^"'`\n$]*[ğüşıöçĞÜŞİÖÇ][^"'`\n$]*)\1/g, (m, _q, s: string) => (s in en ? JSON.stringify((en as Record<string, string>)[s]) : m)) : f.toString())
