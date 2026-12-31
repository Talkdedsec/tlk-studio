/** Piksel çizimler: hepsi kodla üretilir, dışarıdan dosya kullanılmaz. */
const ROWS: Record<string, string> = {
  A: 'ehhvhhh', B: 'uhhuhhu', C: 'ehggghe', D: 'uhhhhhu', E: 'vgguggv', F: 'vgguggg', G: 'ehgnhhe', H: 'hhhvhhh', I: 'e44444e', J: '72222ic', K: 'hikokih', L: 'ggggggv', M: 'hrllhhh', N: 'hhpljhh', O: 'ehhhhhe', P: 'uhhuggg', Q: 'ehhhlid', R: 'uhhukih', S: 'fgge11u', T: 'v444444', U: 'hhhhhhe', V: 'hhhhha4', W: 'hhhllla', X: 'hha4ahh', Y: 'hhha444', Z: 'v1248gv',
  0: 'ehjlphe', 1: '4c4444e', 2: 'eh1248v', 3: 'v2421he', 4: '26aiv22', 5: 'vgu11he', 6: '68guhhe', 7: 'v124888', 8: 'ehhehhe', 9: 'ehhf12c',
  '.': '00000cc', ',': '0000c48', ':': '0cc0cc0', '/': '01248g0', '-': '000v000', '+': '044v440', '%': 'op248j3', '!': '4444404', '?': 'eh12404', '·': '000cc00', '’': 'c480000', ' ': '0000000'
}
/** Harfin gövdesi, üst işareti ve alt işareti. */
const MARK: Record<string, [string, number, number]> = { Ç: ['C', 0, 4], Ş: ['S', 0, 4], Ğ: ['G', 14, 0], İ: ['I', 4, 0], Ö: ['O', 10, 0], Ü: ['U', 10, 0] }
const NARROW = new Set(['.', ',', ':', '!', '’', '·', ' '])
export const TEXT_H = 10
/** Yazıyı kare kare SVG yoluna çevirir; 7 satır gövde, üstte 2 ve altta 1 satır işaret payı vardır. */
export const textPath = (s: string) => {
  let x = 0, d = ''
  const row = (bits: number, y: number, off: number, w: number) => { for (let i = 0; i < w;) { if (!((bits >> (4 - i - off)) & 1)) { i++; continue } let n = 1; while (i + n < w && (bits >> (4 - i - n - off)) & 1) n++; d += `M${x + i} ${y}h${n}v1h-${n}z`; i += n } }
  for (const c of s.toLocaleUpperCase('tr-TR')) { const [b, up, down] = MARK[c] ?? [c, 0, 0], g = ROWS[b] ?? ROWS['?'], off = NARROW.has(b) ? 1 : 0, w = off ? 3 : 5; if (up) row(up, 0, off, w); [...g].forEach((k, i) => row(parseInt(k, 32), i + 2, off, w)); if (down) row(down, 9, off, w); x += w + 1 }
  return { d, w: Math.max(1, x - 1) }
}

/** 12×12 simgeler. "#" çizgi, "o" soluk dolgu. */
export const ICONS: Record<string, string[]> = {
  chat: ['............', '.##########.', '#oooooooooo#', '#o##o##o##o#', '#o##o##o##o#', '#oooooooooo#', '#oooooooooo#', '.####oo####.', '....#o#.....', '....##......', '....#.......', '............'],
  canvas: ['............', '#####.#####.', '#ooo#.#ooo#.', '#ooo#.#ooo#.', '#ooo#.#####.', '#ooo#.......', '#ooo#.#####.', '#####.#ooo#.', '......#ooo#.', '#####.#ooo#.', '#####.#####.', '............'],
  md: ['.########...', '.#oooooo##..', '.#oooooo###.', '.#ooooooooo#', '.#o#####ooo#', '.#ooooooooo#', '.#o#######o#', '.#ooooooooo#', '.#o#####ooo#', '.#ooooooooo#', '.###########', '............'],
  focus: ['###......###', '#..........#', '#..........#', '....####....', '...#oooo#...', '...#o##o#...', '...#o##o#...', '...#oooo#...', '....####....', '#..........#', '#..........#', '###......###'],
  term: ['############', '#oooooooooo#', '#o##ooooooo#', '#oo##oooooo#', '#ooo##ooooo#', '#oo##oooooo#', '#o##ooooooo#', '#oooo#####o#', '#oooooooooo#', '############', '............', '............'],
  html: ['############', '#o#o#oooooo#', '############', '#oooooooooo#', '#oooooooo#o#', '#ooooo##o#o#', '#oo##o##o#o#', '#oo##o##o#o#', '#oooooooooo#', '############', '............', '............'],
  sketch: ['.........##.', '........#oo#', '.......#ooo#', '......#ooo#.', '.....#ooo#..', '....#ooo#...', '...#ooo#....', '..#ooo#.....', '..##o#......', '..####......', '..##........', '.#.#.#.#.#.#'],
  pano: ['............', '###.####.###', '#o#.#oo#.#o#', '#o#.#oo#.#o#', '###.#oo#.###', '#o#.####.#o#', '#o#.#oo#.#o#', '#o#.#oo#.###', '###.####....', '#o#.........', '###.........', '............'],
  yaris: ['............', '####....####', '#oo######oo#', '#oo#.##.#oo#', '#oo#....#oo#', '#oo#....#oo#', '#oo#....#oo#', '#oo#....#oo#', '#oo#.##.#oo#', '#oo######oo#', '####....####', '............'],
  gun: ['..#......#..', '############', '#oooooooooo#', '############', '#oooooooooo#', '#o##o##o##o#', '#oooooooooo#', '#o##o##oooo#', '#oooooooooo#', '############', '............', '............'],
  dir: ['............', '.####.......', '#oooo#......', '#ooooo#####.', '#oooooooooo#', '############', '#oooooooooo#', '#oooooooooo#', '#oooooooooo#', '.##########.', '............', '............'],
  img: ['############', '#oooooooooo#', '#ooooooo##o#', '#ooooooo##o#', '#oo#oooooo#.', '#o###oo#oo##', '#######.####', '############', '############', '.##########.', '............', '............'],
  home: ['.....##.....', '....#oo#....', '...#oooo#...', '..#oooooo#..', '.#oooooooo#.', '############', '.#oooooooo#.', '.#oo####oo#.', '.#oo#..#oo#.', '.#oo#..#oo#.', '.####..####.', '............'],
  web: ['...######...', '..#oo#oo##..', '.#oo#ooo#o#.', '#ooo#oooo#o#', '############', '#ooo#oooo#o#', '#ooo#oooo#o#', '############', '.#oo#ooo#o#.', '..#oo#oo##..', '...######...', '............']
}
/** Aynı türden pikselleri satır satır tek yola toplar. */
export const gridPath = (g: string[], k: string) => g.map((r, y) => { let d = ''; for (let x = 0; x < r.length;) { if (r[x] !== k) { x++; continue } let n = 1; while (r[x + n] === k) n++; d += `M${x} ${y}h${n}v1h-${n}z`; x += n } return d }).join('')

/** Kaba ızgarayı iki kat ince ızgaraya çevirir; köşe ve eğriler kendi komşularına göre yumuşar. */
export const finer = (g: string[]) => { const h = g.length, w = g[0].length, at = (x: number, y: number) => g[y]?.[x] ?? '.', out: string[] = []; for (let y = 0; y < h; y++) { let a = '', b = ''; for (let x = 0; x < w; x++) { const p = at(x, y), u = at(x, y - 1), r = at(x + 1, y), l = at(x - 1, y), d = at(x, y + 1); a += l === u && l !== d && u !== r ? u : p; a += u === r && u !== l && r !== d ? r : p; b += d === l && d !== r && l !== u ? l : p; b += r === d && r !== u && d !== l ? d : p } out.push(a, b) } return out }
/** Yazıyı ızgaraya döker; n kez inceltir, kalın istenirse gövdeyi genişletir. */
export const textGrid = (s: string, n = 1, bold = false) => {
  const rows: string[][] = Array.from({ length: TEXT_H }, () => []); const { d, w } = textPath(s); rows.forEach((_, i) => { rows[i] = Array(w + (bold ? 1 : 0)).fill('.') }); for (const m of d.matchAll(/M(\d+) (\d+)h(\d+)/g)) for (let i = 0; i < +m[3]; i++) rows[+m[2]][+m[1] + i] = '#'
  let g = rows.map((r) => r.join('')); for (let i = 0; i < n; i++) { g = finer(g); if (bold && !i) g = g.map((r) => [...r].map((c, x) => (c === '#' || r[x - 1] === '#' ? '#' : '.')).join('')) } return g
}
