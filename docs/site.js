const $ = (s) => [...document.querySelectorAll(s)], still = matchMedia("(prefers-reduced-motion: reduce)");

/* Language */
const lang = document.getElementById("lang"), tour = document.getElementById("tour"), play = document.getElementById("play");
const texts = $("[data-tr]").map((e) => [e, e.textContent, e.dataset.tr]);
const pictures = $("img[data-tr-src]").map((e) => [e, e.getAttribute("src"), e.alt]);
const film = [[tour.getAttribute("src"), tour.getAttribute("poster")], [tour.dataset.trSrc, tour.dataset.trPoster]];
const titles = [document.title, "TLK Studio: bütün yapay zekâlar tek tuvalde"];
let turkish = false;
function language(tr) {
  const changed = tr !== turkish;
  turkish = tr;
  document.documentElement.lang = tr ? "tr" : "en";
  document.title = titles[+tr];
  for (const [e, en, t] of texts) e.textContent = tr ? t : en;
  for (const [e, src, alt] of pictures) [e.src, e.alt] = tr ? [e.dataset.trSrc, e.dataset.trAlt] : [src, alt];
  if (changed) { [tour.src, tour.poster] = film[+tr]; if (!play.classList.contains("off")) tour.play().catch(() => {}); }
  lang.textContent = tr ? "English" : "Türkçe";
  lang.lang = tr ? "en" : "tr";
}
const stored = (() => { try { return localStorage.getItem("lang"); } catch { return null; } })();
lang.addEventListener("click", () => { language(!turkish); try { localStorage.setItem("lang", turkish ? "tr" : "en"); } catch {} });
language((stored ?? navigator.language.slice(0, 2)) === "tr");

/* Film */
tour.addEventListener("play", () => play.classList.remove("off"));
tour.addEventListener("pause", () => play.classList.add("off"));
play.addEventListener("click", () => (tour.paused ? tour.play() : tour.pause()));
if (!still.matches) tour.play().catch(() => {});

/* Copy */
for (const b of $(".cmd button")) b.addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(b.previousElementSibling.textContent); b.textContent = turkish ? "Kopyalandı" : "Copied"; }
  catch { getSelection().selectAllChildren(b.previousElementSibling); if (document.execCommand("copy")) b.textContent = turkish ? "Kopyalandı" : "Copied"; }
  setTimeout(() => (b.textContent = turkish ? b.dataset.tr : "Copy"), 1600);
});

/* Dot-printed scenes: one ink, shade comes only from how close the dots are. */
const B = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
const hash = (x, y) => { const n = Math.imul(x * 374761393 + y * 668265263, 1274126177); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
const soft = (x, y) => { const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), l = hash(a, b) + (hash(a + 1, b) - hash(a, b)) * s; return l + (hash(a, b + 1) + (hash(a + 1, b + 1) - hash(a, b + 1)) * s - l) * t; };
const tones = new Map();
const tone = (name) => {
  if (!tones.has(name)) tones.set(name, new Promise((ok, no) => {
    const i = new Image(); i.onerror = no; i.src = SCENES[name];
    i.onload = () => { const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(i, 0, 0); let d; try { d = g.getImageData(0, 0, c.width, c.height).data; } catch (e) { return no(e); } const v = new Uint8Array(c.width * c.height); for (let k = 0; k < v.length; k++) v[k] = d[k * 4]; ok({ w: c.width, h: c.height, v }); };
  }));
  return tones.get(name);
};
const scenes = $(".scene").map((c) => ({ c, g: c.getContext("2d"), ink: c.dataset.ink.split(","), dim: +(c.dataset.dim ?? 1), cell: +c.dataset.cell, clear: c.hasAttribute("data-dim") ? [document.querySelector(".lede"), document.querySelector(".hero .note")] : null, src: null, seen: false, from: 0 }));
const paint = (s, now) => {
  if (!s.src) return;
  const w = Math.ceil(s.c.clientWidth / s.cell), h = Math.ceil(s.c.clientHeight / s.cell);
  if (!w || !h) return;
  if (s.c.width !== w || s.c.height !== h) { s.c.width = w; s.c.height = h; }
  const out = s.g.createImageData(w, h), px = new Uint32Array(out.data.buffer), [r, g, b] = s.ink, color = (Math.round(255 * s.dim) << 24 | b << 16 | g << 8 | r) >>> 0;
  const { src } = s, k = Math.min(src.w / w, src.h / h), ox = (src.w - w * k) * 0.72, oy = (src.h - h * k) / 2, t = now / 125;
  // Dots thin out behind the words, so the text stays readable.
  let hole = null;
  if (s.clear) { const o = s.c.getBoundingClientRect(), a = s.clear[0].getBoundingClientRect(), z = s.clear[1].getBoundingClientRect(); hole = [(a.left + a.width / 2 - o.left) / s.cell, ((a.top + z.bottom) / 2 - o.top) / s.cell, (a.width / 2 + 30) / s.cell, ((z.bottom - a.top) / 2 + 24) / s.cell]; }
  // A new scene grows out of the dots in under a second.
  const grow = still.matches ? 1 : Math.min(1, (now - s.from) / 800);
  for (let y = 0; y < h; y++) { const row = Math.min(src.h - 1, Math.floor(oy + (y + 0.5) * k)) * src.w;
    for (let x = 0; x < w; x++) {
      let d = Math.max(0, (1 - src.v[row + Math.min(src.w - 1, Math.floor(ox + (x + 0.5) * k))] / 255) * 1.07 - 0.07);
      if (d && !still.matches) d += (soft(x / 34 + t / 60, y / 26 - t / 110) - 0.5) * 0.18 * Math.min(1, d * 5);
      if (d && hole) { const e = ((x - hole[0]) / hole[2]) ** 4 + ((y - hole[1]) / hole[3]) ** 4; d *= e < 0.9 ? 0 : Math.min(1, (e - 0.9) / 3.5); }
      if (d * grow * 64 > B[(y & 7) * 8 + (x & 7)] + 0.5) px[y * w + x] = color;
    } }
  s.g.putImageData(out, 0, 0);
};
const show = (s, name) => { s.want = name; return tone(name).then((x) => { if (s.want !== name) return; s.src = x; s.from = performance.now(); paint(s, still.matches ? 0 : s.from); }, () => {}); };
const watch = new IntersectionObserver((l) => { for (const e of l) { const s = scenes.find((x) => x.c === e.target); s.seen = e.isIntersecting; if (s.seen && !s.want) show(s, s.c.dataset.scene); } }, { rootMargin: "200px" });
scenes.forEach((s) => watch.observe(s.c));
let last = 0;
const loop = (now) => { if (now - last > 110) { last = now; for (const s of scenes) if (s.seen) paint(s, now); } requestAnimationFrame(loop); };
if (still.matches) addEventListener("resize", () => scenes.forEach((s) => paint(s, 0))); else requestAnimationFrame(loop);
for (const b of $("[data-pick]")) b.addEventListener("click", () => {
  for (const x of $("[data-pick]")) x.setAttribute("aria-pressed", x === b);
  for (const s of scenes) if (s.c.hasAttribute("data-follow")) show(s, b.dataset.pick);
});
