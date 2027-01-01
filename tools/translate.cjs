/** İki dil: kaynaktaki Türkçe yazılar derlenirken sözlüğe bağlanır, kodda elle sarma gerekmez.
 *  Kural: sözlükte (src/shared/en.json) olan her yazı L("…") olur; olmayan olduğu gibi kalır. */
const { parse } = require('@babel/parser'), traverse = require('@babel/traverse').default
/** JSX metninin ekranda görünen hali (satır başı/sonu boşlukları React kuralıyla atılır). */
const clean = (s) => { const l = s.split(/\r\n|\n|\r/); let last = -1; l.forEach((x, i) => { if (/[^ \t]/.test(x)) last = i }); let out = ''; l.forEach((x, i) => { let t = x.replace(/\t/g, ' '); if (i) t = t.replace(/^ +/, ''); if (i < l.length - 1) t = t.replace(/ +$/, ''); if (t) out += t + (i !== last && i < l.length - 1 ? ' ' : '') }); return out }
const keyOf = (n) => n.quasis.map((q, i) => q.value.cooked + (i < n.expressions.length ? `{${i}}` : '')).join('')
/** Yazıları gezer: hit(tür, anahtar, düğüm, üst düğüm). */
const scan = (code, hit) => {
  const ast = parse(code, { sourceType: 'module', plugins: ['typescript', 'jsx'] })
  traverse(ast, {
    TSType(p) { p.skip() },
    JSXText(p) { const t = clean(p.node.value), k = t.trim(); if (k) hit('jsx', k, p.node, p.parent, t) },
    StringLiteral(p) { const q = p.parent; if (/^(Import|Export)/.test(q.type) || (q.type === 'ObjectProperty' && p.key === 'key' && !q.computed) || q.type === 'TSEnumMember' || (q.type === 'CallExpression' && q.callee.type === 'Import')) return; hit(q.type === 'JSXAttribute' ? 'attr' : 'str', p.node.value, p.node, q) },
    TemplateLiteral(p) { if (p.parent.type !== 'TaggedTemplateExpression') hit('tpl', keyOf(p.node), p.node, p.parent) }
  })
}
module.exports = { scan, clean }
/** Kendi çevirisini elle yapan ya da başka yerde çalışan dosyalar. */
const SKIP = /[\\/](dil|enhtml|lang|settings|pagescript|phone|kit|helper|pixel|art)\.ts$/
const plugin = (root) => {
  const fs = require('fs'), path = require('path'), MagicString = require('magic-string').default ?? require('magic-string'), file = path.join(root, 'src/shared/en.json')
  let table = {}
  const js = JSON.stringify
  return {
    name: 'dil', enforce: 'pre',
    buildStart() { table = JSON.parse(fs.readFileSync(file, 'utf8')); this.addWatchFile?.(file) },
    transform(code, id) {
      const f = id.split('?')[0]; if (!/[\\/]src[\\/].*\.tsx?$/.test(f) || f.includes('node_modules') || SKIP.test(f)) return
      const m = new MagicString(code), base = path.basename(f); let n = 0
      // “Dosya.tsx|yazı” anahtarı yalnız o dosyada geçerlidir: aynı sözcüğün başka anlamı ya da başka yerde kod olduğu durumlar.
      const own = (k) => table[`${base}|${k}`], has = (k) => own(k) !== undefined || Object.hasOwn(table, k), call = (k) => (own(k) !== undefined ? `__T(${js(k)}, ${js(own(k))}` : `__L(${js(k)}`)
      scan(code, (kind, k, node, parent, full) => {
        if (!has(k)) return; n++
        if (kind === 'jsx') { const a = full.startsWith(' '), b = full.endsWith(' '); m.overwrite(node.start, node.end, `{${a ? "' ' + " : ''}${call(k)})${b ? " + ' '" : ''}}`) }
        else if (kind === 'attr') m.overwrite(node.start, node.end, `{${call(k)})}`)
        else if (kind === 'str') m.overwrite(node.start, node.end, `${call(k)})`)
        else {
          const e = node.expressions, q = node.quasis
          if (!e.length) return m.overwrite(node.start, node.end, `${call(k)})`)
          // Aradaki ifadeler yerinde kalır; içlerindeki yazılar ayrıca çevrilir.
          for (let i = 0; i <= e.length; i++) { const from = i ? e[i - 1].end : node.start, to = i < e.length ? e[i].start : node.end; void q; m.overwrite(from, to, i === 0 ? `${call(k)}, (` : i < e.length ? '), (' : '))') }
        }
      })
      if (!n) return
      m.append("\nimport { L as __L, T as __T } from '@shared/lang'\n"); return { code: m.toString(), map: m.generateMap({ hires: true }) }
    }
  }
}
Object.assign(module.exports, { plugin, SKIP })
