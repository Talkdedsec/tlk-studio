/** Kodla çizilen arka planlar: resim dosyası yoktur, her kare o anda hesaplanır. Konu sağda durur; sol taraf menü ve yazı için boş kalır. */
import type { Tone } from './dots'
/** `d` mürekkebin sıklığıdır (0 boş, 1 dolu); boyu w×h, süre saniye. */
type Draw = (d: Float32Array, w: number, h: number, t: number) => void
const { sin, cos, sqrt, abs, floor, max, min, exp, log, atan2, PI, hypot } = Math
const P = new Uint8Array(512); { let s = 7; for (let i = 0; i < 256; i++) P[i] = i; for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1), x = P[i]; P[i] = P[j]; P[j] = x } P.copyWithin(256, 0, 256) }
const noise = (x: number, y: number) => { const i = floor(x), j = floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), X = i & 255, Y = j & 255, A = P[X] + Y, B = P[X + 1] + Y, p = P[A & 511], q = P[B & 511], r = P[(A + 1) & 511], s = P[(B + 1) & 511]; return (p + (q - p) * a + (r - p) * b + (p - q - r + s) * a * b) / 255 }
const fbm = (x: number, y: number) => noise(x, y) * 0.57 + noise(x * 2.1 + 9, y * 2.1 + 4) * 0.29 + noise(x * 4.3 + 3, y * 4.3 + 7) * 0.14
/** Kıvrımı daha yumuşak, iri yapılı pürüz. */
const soft = (x: number, y: number) => noise(x, y) * 0.7 + noise(x * 0.8 + y * 1.5 + 9, y * 0.8 - x * 1.5 + 40) * 0.3
const step = (a: number, b: number, x: number) => { const k = max(0, min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k) }
/** Her nokta için: x 0'dan en/boy oranına, y 0'dan 1'e. */
const each = (f: (x: number, y: number, a: number, t: number) => number): Draw => (d, w, h, t) => { const a = w / h; for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++) d[i++] = f((k + 0.5) / h, (j + 0.5) / h, a, t) }
/** Boru biçimli cisimler: yüzeyden nokta serpilir, öndeki arkadakini örter, ışık sol üstten gelir. */
const tube = (path: (u: number, t: number) => [number, number, number], r: number, o: { at: [number, number]; size: number; turn: (t: number) => [number, number]; along: number; round: number; skip?: (u: number) => boolean }) => (d: Float32Array, w: number, h: number, t: number, z = new Float32Array(w * h).fill(-9)) => {
  const [ax, ay] = o.turn(t), cx = cos(ax), sx = sin(ax), cy = cos(ay), sy = sin(ay), k = o.size * h, ox = o.at[0] * w, oy = o.at[1] * h
  for (let i = 0; i < o.along; i++) {
    const u = i / o.along; if (o.skip?.(u)) continue; const p = path(u, t), q = path(u + 0.0005, t); let tx = q[0] - p[0], ty = q[1] - p[1], tz = q[2] - p[2]; const l = hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l
    let nx = -ty, ny = tx, nz = 0, m = hypot(nx, ny); if (m < 0.15) { nx = 0; ny = -tz; nz = ty; m = hypot(ny, nz) || 1 } nx /= m; ny /= m; nz /= m; const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx
    for (let j = 0; j < o.round; j++) {
      const v = (j / o.round) * 2 * PI, c = cos(v), s = sin(v), Nx = nx * c + bx * s, Ny = ny * c + by * s, Nz = nz * c + bz * s, spin = (x: number, y: number, e: number): [number, number, number] => { const y1 = y * cx - e * sx, z1 = y * sx + e * cx; return [x * cy + z1 * sy, y1, z1 * cy - x * sy] }
      const [X, Y, Z] = spin(p[0] + Nx * r, p[1] + Ny * r, p[2] + Nz * r), [lx, ly, lz] = spin(Nx, Ny, Nz); if (lz < -0.05) continue
      const f = 3.4 / (3.4 - Z), sxp = ox + X * k * f, syp = oy + Y * k * f, light = max(0, -lx * 0.5 - ly * 0.6 + lz * 0.62), ink = max(0.05, min(1, 1.05 - light * 1.05))
      for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) { const g = floor(sxp) + a, e = floor(syp) + b; if (g < 0 || e < 0 || g >= w || e >= h) continue; const n = e * w + g; if (Z > z[n]) { z[n] = Z; d[n] = ink } }
    }
  }
}
export const DRAWN: Record<string, Draw> = {
  /** Dönen, halkalı gezegen. */
  'nokta-gezegen': each((x, y, a, t) => {
    const X = (x - a * 0.72) / 0.34, Y = (y - 0.47) / 0.34, c = 0.93, s = -0.36, rx = X * c + Y * s, ry = -X * s + Y * c, r2 = X * X + Y * Y, e = ry / 0.27, rho = sqrt(rx * rx + e * e), ring = rho > 1.32 && rho < 2.15 ? (0.35 + 0.65 * noise(rho * 15, 3)) * step(1.32, 1.38, rho) * (1 - step(2.05, 2.15, rho)) * (abs(rho - 1.8) < 0.035 ? 0.1 : 1) : 0
    if (r2 < 1 && !(ring > 0 && ry > 0)) { const z = sqrt(1 - r2), l = max(0, -X * 0.55 - Y * 0.45 + z * 0.62), lon = atan2(rx, z) + t * 0.07, band = fbm(lon * 1.6 + 20, ry * 8 + noise(lon * 3 + 40, ry * 4) * 1.4), shade = ry < 0 ? 0 : 0.35 * step(0.02, 0.12, ry) * (1 - step(0.2, 0.34, ry)); return min(1, 0.98 - l * 0.95 + (band - 0.5) * 0.75 + shade) }
    return ring * (ry < 0 && r2 < 1.02 ? 0 : rx > 0.35 && ry < 0 ? 0.45 : 0.85)
  }),
  /** İki kollu sarmal gökada. */
  'nokta-gokada': each((x, y, a, t) => {
    const X = x - a * 0.7, Y = (y - 0.5) * 1.75 + X * 0.42, r = hypot(X, Y) * 1.45, th = atan2(Y, X), dust = fbm(X * 9 + 30, Y * 9 + 30), arm = 0.5 + 0.5 * cos(2 * (th - 2.6 * log(r + 0.08)) - t * 0.16), glow = 0.95 * exp(-r * r * 42), v = (arm * arm * (0.35 + dust * 1.1) * 1.2 * step(0.05, 0.3, r) + 0.14) * exp(-r * 2.3) * step(1.35, 0.5, r) + glow
    const i = floor(x * 70), j = floor(y * 70), n = P[(P[i & 255] + j) & 511], star = n > 250 ? step(0.35, 0.1, hypot(x * 70 - i - 0.5, y * 70 - j - 0.5)) * (0.5 + 0.5 * sin(t * 1.3 + n * i)) * step(0.25, 0.8, x / a) : 0; return min(1, v + star)
  }),
  /** Dönen düğüm. */
  'nokta-dugum': tube((u) => { const q = u * 2 * PI, r = 0.62 + 0.27 * cos(3 * q); return [r * cos(2 * q), r * sin(2 * q), 0.36 * sin(3 * q)] }, 0.155, { at: [0.73, 0.5], size: 0.46, turn: (t) => [0.5 + 0.25 * sin(t * 0.13), t * 0.22], along: 620, round: 62 }),
  /** Çift sarmal. */
  'nokta-sarmal': (d, w, h, t) => {
    const lean = (x: number, y: number, z: number): [number, number, number] => [x * 0.88 - y * 0.48, x * 0.48 + y * 0.88, z], at = (k: number, u: number) => { const q = u * 15 + k * PI + t * 0.35; return lean(0.4 * cos(q), (u - 0.5) * 3.9, 0.4 * sin(q)) }, o = { at: [0.72, 0.5] as [number, number], size: 0.4, turn: (): [number, number] => [0, 0] }, z = new Float32Array(w * h).fill(-9)
    for (const k of [0, 1]) tube((u) => at(k, u), 0.085, { ...o, along: 900, round: 30 })(d, w, h, t, z)
    const N = 30; tube((u) => { const i = min(N - 1, floor(u * N)), f = u * N - i, a = at(0, (i + 0.5) / N), b = at(1, (i + 0.5) / N); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f] }, 0.028, { ...o, along: N * 34, round: 12, skip: (u) => (u * N) % 1 > 0.97 })(d, w, h, t, z)
  },
  /** Akan sıradağ çizgileri. */
  'nokta-arazi': (d, w, h, t) => {
    const n = 26, go = t * 0.5, top = new Float32Array(w).fill(h)
    for (let l = 0; l <= n; l++) { const z = (l + 1 - (go % 1)) / (n + 1), row = l + floor(go), y0 = h * (1.04 - 0.6 * z ** 0.75), thick = max(1, h * 0.007 * (1.7 - z)); if (z < 0) continue; for (let x = 0; x < w; x++) { const u = x / w, X = (u - 0.72) * (1 + z * 2.2), peak = step(0.2, 0.62, u) * (1 - 0.3 * step(0.86, 1.05, u)), H = max(0, noise(X * 2.3 + 60, row * 0.21) * 0.75 + noise(X * 5.6 + 20, row * 0.33) * 0.25 - 0.26) * 0.72 * h * peak * (0.4 + z * 0.75), y = y0 - H; if (y < top[x]) { const e = min(top[x], y + thick); for (let q = max(0, floor(y)); q < e; q++) d[q * w + x] = (0.4 + 0.6 * (1 - z)) * peak; top[x] = y } } }
  },
  /** Yavaşça değişen eş yükselti eğrileri. */
  'nokta-harita': each((x, y, a, t) => { const X = x - a * 0.74, Y = y - 0.48, n = 1.15 * exp(-(X * X * 3.4 + Y * Y * 5)) + 0.75 * exp(-((X + 0.42) ** 2 * 11 + (Y - 0.3) ** 2 * 13)) + (soft(x * 1.9 + t * 0.02 + 11, y * 1.9 + 5) - 0.5) * 0.62, k = n * 13, f = abs(k - floor(k) - 0.5), fat = floor(k) % 4 === 0 ? 0.24 : 0.12; return step(fat, fat * 0.4, f) * step(0.02, 0.3, n) * step(0.12, 0.5, x / a) }),
  /** Üst üste kayan kâğıt katları. */
  'nokta-kivrim': each((x, y, a, t) => { const u = x / a, k = 3.3 * (y * 0.95 + (u - 0.6) * 1.5) + 1.15 * sin(x * 2.3 + t * 0.13 + 1.6 * sin(y * 1.3 + t * 0.05)) + 0.5 * sin(x * 4.1 - y * 2.2 - t * 0.09), l = floor(k), f = k - l; return k < 0.15 ? 0 : min(1, (0.08 + 0.92 * (1 - f) ** 2.1) * step(0.15, 0.2, k) * min(1, 0.45 + l * 0.2)) }),
  /** Birleşip ayrılan damlalar. */
  'nokta-lav': each((x, y, a, t) => {
    let f = 0, gx = 0, gy = 0; for (let i = 0; i < 7; i++) { const bx = a * (0.72 + 0.17 * sin(t * (0.07 + i * 0.011) + i * 2.4)), by = 0.5 + 0.4 * sin(t * (0.09 + i * 0.013) + i * 1.7), R = 0.085 + 0.025 * ((i * 5) % 4), X = x - bx, Y = y - by, q = X * X + Y * Y + 1e-4, v = (R * R) / q; f += v; gx += (v * X) / q; gy += (v * Y) / q }
    if (f < 1) return 0; const g = hypot(gx, gy) || 1, e = min(1, 1 / sqrt(f)), z = sqrt(max(0, 1 - e * e)), l = (-(gx / g) * 0.55 - (gy / g) * 0.65) * e + z * 0.62; return min(1, max(0.04, 1 - l * 1.05))
  }),
  /** İçine doğru akan huni. */
  'nokta-huni': each((x, y, a, t) => { const X = x - a * 0.72, Y = (y - 0.46) * 1.35, r = hypot(X, Y) + 1e-3, th = atan2(Y, X), l = log(r), s = 0.5 + 0.5 * sin(9 * l + 3 * th + t * 0.45), m = 0.5 + 0.5 * sin(9 * l - 5 * th + t * 0.3); return min(1, (step(0.35, 0.8, s) * 0.75 + step(0.6, 0.95, m) * 0.3) * step(0.95, 0.25, r) + step(0.1, 0.03, r)) }),
  /** Suya düşen damlaların halkaları. */
  'nokta-halka': (d, w, h, t) => {
    const a = w / h, D = [0, 1, 2, 3].map((i) => { const T = t * 0.11 + i * 0.25, n = floor(T), k = T - n; return { x: a * (0.52 + 0.42 * (P[(n * 7 + i * 91) & 255] / 255)), y: (P[(n * 13 + i * 57 + 9) & 255] / 255 - 0.5) * 1.5, R: k * 1.35, g: (1 - k) * step(0, 0.05, k) * 1.5 } })
    each((x, y) => { const Y = (y - 0.52) * 2.3; let v = 0; for (const q of D) { const r = hypot(x - q.x, Y - q.y); if (r > q.R + 0.12) continue; const e = r - q.R; v += sin(e * 44) * exp(-e * e * (e > 0 ? 160 : 9)) * q.g } return max(0, v) ** 0.8 * step(0.12, 0.5, x / a) })(d, w, h, t)
  },
}
/** Hesap yarı sıklıkta yapılır, küçük resimde tam sıklıkta; aradaki noktaların tonu komşularından bulunur, kenarlar basamaklanmaz. */
export const drawn = (id: string, w: number, h: number, t: number, old?: Tone): Tone => {
  const k = w > 260 ? 2 : 1, W = Math.ceil(w / k) + k - 1, H = Math.ceil(h / k) + k - 1, v = old && old.w === w && old.h === h ? old.v : new Uint8Array(w * h), d = new Float32Array(W * H); DRAWN[id](d, W, H, t)
  for (let i = 0; i < d.length; i++) d[i] = 255 * (1 - max(0, min(1, d[i])))
  if (k === 1) for (let i = 0; i < v.length; i++) v[i] = d[i]
  else for (let y = 0, i = 0; y < h; y++) { const a = (y >> 1) * W, b = y & 1 ? a + W : a; for (let x = 0; x < w; x++) { const n = x >> 1, m = x & 1 ? n + 1 : n; v[i++] = (d[a + n] + d[a + m] + d[b + n] + d[b + m]) / 4 } }
  return { w, h, v }
}
