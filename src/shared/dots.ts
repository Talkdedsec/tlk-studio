/** Tek renk nokta baskısı: gölge yalnız noktaların sıklığıyla verilir (8×8 sıralı eşik). */
const B = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21]
export interface Tone { w: number; h: number; v: Uint8Array }
const hash = (x: number, y: number) => { const n = Math.imul(x * 374761393 + y * 668265263, 1274126177); return ((n ^ (n >>> 15)) >>> 0) / 4294967296 }
const soft = (x: number, y: number) => { const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), l = hash(a, b) + (hash(a + 1, b) - hash(a, b)) * s; return l + (hash(a, b + 1) + (hash(a + 1, b + 1) - hash(a, b + 1)) * s - l) * t }
/**
 * Resmi kareye "kapla" düzeninde yerleştirip noktalar. `out` 1 = mürekkep.
 * Boş zemin iki temada da boş kalır; `at` kırpılan yükseklikte neyin görüneceğidir (0 üst, 1 alt).
 * `t` ilerledikçe ton ağır ağır dalgalanır ve seyrek satırlar kayar; -1 durağandır.
 */
export const print = (src: Tone, cols: number, rows: number, out: Uint8Array, at = 0.5, t = -1) => {
  const k = Math.min(src.w / cols, src.h / rows), ox = (src.w - cols * k) / 2, oy = (src.h - rows * k) * at
  for (let y = 0; y < rows; y++) {
    const sy = Math.min(src.h - 1, Math.floor(oy + (y + 0.5) * k)) * src.w, lane = t >= 0 && y % 8 === 3 && hash(y, 7) > 0.65, row = lane ? Math.floor(t * (0.3 + hash(y, 3) * 0.5)) : 0
    for (let x = 0; x < cols; x++) {
      const g = src.v[sy + Math.min(src.w - 1, Math.floor(ox + (x + 0.5) * k))] / 255
      let d = Math.max(0, (1 - g) * 1.07 - 0.07)
      if (t >= 0) d += (soft(x / 34 + t / 60, y / 26 - t / 110) - 0.5) * 0.16 * Math.min(1, d * 5)
      let on = d * 64 > B[(y & 7) * 8 + (x & 7)] + 0.5
      if (lane && !on && d < 0.3 && ((x + row) & 3) === 0 && hash((x + row) >> 4, y) > 0.9) on = true
      out[y * cols + x] = on ? 1 : 0
    }
  }
}
