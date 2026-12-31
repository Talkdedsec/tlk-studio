const root = document.documentElement, titles = { en: "TLK Studio guide", tr: "TLK Studio kılavuzu" };
const speak = (l) => { root.lang = l; document.title = titles[l]; };
let kept = null; try { kept = localStorage.getItem("lang"); } catch {}
speak((kept ?? navigator.language.slice(0, 2)) === "tr" ? "tr" : "en");
addEventListener("DOMContentLoaded", () => {
  document.getElementById("lang").addEventListener("click", () => {
    // Keep the reader at the same section: the two languages differ in length.
    const at = [...document.querySelectorAll("section")].findLast((s) => s.getBoundingClientRect().top < 200);
    speak(root.lang === "tr" ? "en" : "tr"); at?.scrollIntoView({ behavior: "instant" });
    try { localStorage.setItem("lang", root.lang); } catch {}
  });
  const toc = document.getElementById("toc"), narrow = matchMedia("(max-width: 860px)"), fit = () => (toc.open = !narrow.matches);
  fit(); narrow.addEventListener("change", fit);
  const links = new Map([...toc.querySelectorAll("a")].map((a) => [a.hash.slice(1), a])), seen = new Set(), order = [...links.keys()];
  const eye = new IntersectionObserver((l) => {
    for (const e of l) seen[e.isIntersecting ? "add" : "delete"](e.target.id);
    const now = order.find((x) => seen.has(x)); if (!now) return;
    for (const [k, a] of links) if (k === now) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
  }, { rootMargin: "-90px 0px -55% 0px" });
  for (const s of document.querySelectorAll("section")) eye.observe(s);
});
