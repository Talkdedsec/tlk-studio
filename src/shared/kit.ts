import { swap } from './enhtml'
/** `<body class="atolye">` yazan kartların ortak görünümü. `:where` ile yazılır; kartın kendi biçimi her zaman üstün gelir. */
export const KIT = `<style>
:where(:root:has(>body.atolye)){color-scheme:var(--tema,dark);scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--ink,#fff) 22%,transparent) transparent}
:where(body.atolye),:where(body.atolye) :where(*){box-sizing:border-box}
:where(body.atolye){margin:0;padding:18px 20px 20px;background:transparent;color:var(--ink,#f3f3f1);font:14px/1.5 'Segoe UI Variable Text','Segoe UI',sans-serif;min-height:100vh;display:flex;flex-direction:column;gap:13px}
:where(body.atolye) :where(h1){margin:0;font-size:21px;font-weight:680;letter-spacing:-.02em;outline:0}
:where(body.atolye) :where(h2){margin:0;font-size:14px;font-weight:650}
:where(body.atolye) :where(header){display:flex;align-items:center;justify-content:space-between;gap:10px}
:where(body.atolye) :where(small,.soluk){color:var(--dim,#9da0a6);font-size:12px}
:where(body.atolye) :where(.hap){border-radius:20px;padding:4px 12px;font-size:12px;background:color-mix(in srgb,var(--ink,#fff) 8%,transparent);white-space:nowrap}
:where(body.atolye) :where(.kutu){border-radius:14px;padding:14px 16px;background:color-mix(in srgb,var(--ink,#fff) 5%,transparent);border:1px solid color-mix(in srgb,var(--ink,#fff) 8%,transparent)}
:where(body.atolye) :where(.yan){display:flex;gap:10px}:where(body.atolye) :where(.yan)>:where(*){flex:1}
:where(body.atolye) :where(.sayi){font-size:36px;line-height:1.1;font-weight:740;letter-spacing:-.035em;font-variant-numeric:tabular-nums}
:where(body.atolye) :where(button){font:inherit;font-weight:600;color:inherit;border:0;border-radius:9px;padding:6px 13px;cursor:pointer;background:color-mix(in srgb,var(--ink,#fff) 9%,transparent)}
:where(body.atolye) :where(button.ana){background:var(--acc,#b6ff00);color:var(--on,#111)}
:where(body.atolye) :where(input:not([type=checkbox],[type=range])){font:inherit;color:inherit;width:100%;background:none;border:0;outline:0;padding:4px 0}
:where(body.atolye) :where(input[type=checkbox],input[type=range]){accent-color:var(--acc,#b6ff00)}
:where(body.atolye) :where(.cubuklar){display:flex;align-items:flex-end;gap:5px;height:104px}
:where(body.atolye) :where(.cubuklar)>:where(i){flex:1;min-height:4px;border-radius:4px 4px 2px 2px;background:color-mix(in srgb,var(--acc,#b6ff00) 30%,var(--up,#2a2d32))}
:where(body.atolye) :where(.cubuklar)>:where(i.on){background:color-mix(in srgb,var(--acc,#b6ff00) 68%,var(--up,#2a2d32))}
:where(body.atolye) :where(.cubuklar)>:where(i.on:last-child){background:var(--acc,#b6ff00)}
:where(body.atolye) :where(.ilerle){height:7px;border-radius:7px;overflow:hidden;background:color-mix(in srgb,var(--ink,#fff) 10%,transparent)}
:where(body.atolye) :where(.ilerle)>:where(i){display:block;height:100%;border-radius:7px;background:var(--acc,#b6ff00)}
:where(body.atolye) :where(.satir){display:flex;align-items:center;gap:11px;padding:9px 0;border-bottom:1px solid color-mix(in srgb,var(--ink,#fff) 7%,transparent)}
</style>`

const page = (title: string, body: string, js: string) => `<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><title>${title}</title></head>
<body class="atolye">
${body}
<script>
const $ = (s) => document.querySelector(s)
const el = (t, o = {}, ...c) => { const e = Object.assign(document.createElement(t), o); e.append(...c); return e }
let d
const sakla = () => atolye('veri.yaz', d).catch((e) => { ($('#hata') || document.body.appendChild(el('small', { id: 'hata', style: 'color:#f07a6a' }))).textContent = 'Kaydedilemedi: ' + e.message })
const yaz = () => { ciz(); sakla() }
const oku = () => atolye('veri.al').then((v) => { d = { ...structuredClone(ILK), ...v }; ciz() })
${js}
oku()
// Aynı kart başka yerde değiştiyse ya da gün döndüyse, üzerine gelince tazelenir.
document.documentElement.addEventListener('pointerenter', () => { if (!document.hasFocus()) oku() })
</script></body></html>
`
/** Yazmadan eklenebilen hazır kartlar. Verileri kartın yanında saklanır; dosya düzenlenebilir ya da sohbete değiştirtilebilir. */
export const CARDS: { name: string; html: string }[] = [
  { name: 'Yapılacaklar', html: page('Yapılacaklar', `<style>.satir.ok span{text-decoration:line-through;opacity:.5}.satir span{flex:1;overflow-wrap:anywhere}.satir button{opacity:0;padding:0 7px;background:none}.satir:hover button,.satir button:focus-visible{opacity:.7}.satir input{width:17px;height:17px;margin:0;flex:none}</style>
<header><h1>Yapılacaklar</h1><span class="hap" id="say"></span></header>
<div class="kutu"><div id="liste"></div><input id="yeni" placeholder="Yeni iş ekle…" aria-label="Yeni iş" autocomplete="off"></div>
<div class="ilerle"><i id="p"></i></div>`, `const ILK = { isler: [] }
const ciz = () => {
  const n = d.isler.filter((x) => x.ok).length
  $('#say').textContent = n + ' / ' + d.isler.length; $('#p').style.width = (d.isler.length ? n / d.isler.length * 100 : 0) + '%'
  $('#liste').replaceChildren(...d.isler.map((x, i) => el('label', { className: 'satir' + (x.ok ? ' ok' : '') },
    el('input', { type: 'checkbox', checked: x.ok, onchange: () => { x.ok = !x.ok; yaz() } }), el('span', { textContent: x.ad }),
    el('button', { textContent: '×', title: 'Sil', type: 'button', onclick: (e) => { e.preventDefault(); d.isler.splice(i, 1); yaz() } }))))
}
$('#yeni').onkeydown = (e) => { if (e.key !== 'Enter' || e.isComposing) return; const ad = $('#yeni').value.trim(); if (!ad || !d) return; d.isler.push({ ad, ok: false }); $('#yeni').value = ''; yaz() }`) },
  { name: 'Günlük sayaç', html: page('Günlük sayaç', `<header><h1 id="ad" contenteditable="plaintext-only" spellcheck="false" title="Adı değiştirmek için tıkla"></h1><span class="hap">son 14 gün</span></header>
<div class="kutu"><div class="yan"><div><div class="sayi" id="top"></div><small id="fark"></small></div><div style="text-align:right"><div class="sayi" id="bug" style="font-size:24px;margin-top:9px"></div><small>bugün</small></div></div><div class="cubuklar" id="c" style="margin-top:18px"></div></div>
<div class="yan"><button id="az">− Azalt</button><button class="ana" id="cok">+ Bir ekle</button></div>`, `const ILK = { ad: 'Günlük sayaç', gunler: {} }
const gun = (n) => { const t = new Date(); t.setDate(t.getDate() - n); return t.toLocaleDateString('sv') }
const ciz = () => {
  const s = Array.from({ length: 14 }, (_, i) => d.gunler[gun(13 - i)] || 0), t = (a) => a.reduce((x, y) => x + y, 0), bu = t(s.slice(7)), ge = t(s.slice(0, 7)), m = Math.max(1, ...s)
  if (document.activeElement !== $('#ad')) $('#ad').textContent = d.ad
  $('#top').textContent = bu.toLocaleString('tr'); $('#bug').textContent = s[13].toLocaleString('tr')
  $('#fark').textContent = ge ? 'geçen haftaya göre ' + (bu >= ge ? '+' : '−') + '%' + Math.abs(Math.round((bu / ge - 1) * 100)) : 'bu hafta'
  $('#c').replaceChildren(...s.map((x, i) => el('i', { className: i > 6 ? 'on' : '', style: 'height:' + x / m * 100 + '%', title: gun(13 - i) + ': ' + x })))
}
const ekle = (n) => { if (!d) return; const k = gun(0); d.gunler[k] = Math.max(0, (d.gunler[k] || 0) + n); yaz() }
$('#az').onclick = () => ekle(-1); $('#cok').onclick = () => ekle(1)
$('#ad').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur() } }
$('#ad').onblur = (e) => { if (!d) return; d.ad = e.target.textContent.trim() || ILK.ad; yaz() }`) },
  { name: 'İlerleme', html: page('İlerleme', `<style>.is{padding:9px 0}.is>div:first-child{display:flex;gap:10px;margin-bottom:5px}.is span{flex:1;font-weight:600}.is button{padding:0 7px;background:none;opacity:0}.is:hover button,.is button:focus-visible{opacity:.7}.is input{width:100%;margin:0;display:block}</style>
<header><h1>İlerleme</h1><span class="hap" id="ort"></span></header>
<div class="kutu"><div id="liste"></div><input id="yeni" placeholder="Yeni başlık ekle…" aria-label="Yeni başlık" autocomplete="off"></div>`, `const ILK = { isler: [] }
const ort = () => { $('#ort').textContent = '%' + (d.isler.length ? Math.round(d.isler.reduce((a, x) => a + x.y, 0) / d.isler.length) : 0) }
const ciz = () => { ort(); $('#liste').replaceChildren(...d.isler.map((x, i) => { const y = el('small', { textContent: '%' + x.y })
  return el('div', { className: 'is' }, el('div', {}, el('span', { textContent: x.ad }), el('button', { textContent: '×', title: 'Sil', onclick: () => { d.isler.splice(i, 1); yaz() } }), y),
    el('input', { type: 'range', min: 0, max: 100, step: 5, value: x.y, ariaLabel: x.ad, oninput: (e) => { x.y = +e.target.value; y.textContent = '%' + x.y; ort() }, onchange: sakla })) })) }
$('#yeni').onkeydown = (e) => { if (e.key !== 'Enter' || e.isComposing) return; const ad = $('#yeni').value.trim(); if (!ad || !d) return; d.isler.push({ ad, y: 0 }); $('#yeni').value = ''; yaz() }`) }
].map((c) => ({ name: swap(c.name), html: swap(c.html) }))
