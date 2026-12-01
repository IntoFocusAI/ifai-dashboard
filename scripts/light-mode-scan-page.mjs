// Runs inside the page (passed to page.evaluate). Reads every visible text element under a root and
// works out its contrast ratio against the background it actually sits on, and lists the large
// panels whose own background is dark. Used by scripts/light-mode-scan.mjs.
// Plain function, no imports: Playwright serializes it into the page.

export function contrastScan({ rootSelectors, panelMinWidth = 200, panelMinHeight = 80 }) {
  const root = rootSelectors.map((s) => document.querySelector(s)).find(Boolean);
  if (!root) return { root: null, texts: 0, failing: [], darkPanels: [] };

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const cache = new Map();
  /** Any CSS color string (rgb, oklch, color-mix, hex) to [r, g, b, a] with a in 0..1. */
  const rgba = (str) => {
    if (!str || str === "transparent" || str === "none") return [0, 0, 0, 0];
    if (cache.has(str)) return cache.get(str);
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "rgba(0,0,0,0)";
    ctx.fillStyle = str;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    const out = [d[0], d[1], d[2], d[3] / 255];
    cache.set(str, out);
    return out;
  };
  const over = (top, bottom) => {
    const a = top[3];
    return [0, 1, 2].map((i) => top[i] * a + bottom[i] * (1 - a)).concat(1);
  };
  const lum = ([r, g, b]) => {
    const f = (v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {
    const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (l1 + 0.05) / (l2 + 0.05);
  };
  const hex = (c) => `#${c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

  /** Average of the color stops of a gradient background (approximate). */
  const gradientColor = (img) => {
    const stops = img.match(/(rgba?\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|color\([^)]*\)|#[0-9a-f]{3,8}\b)/gi);
    if (!stops?.length) return null;
    const cs = stops.map(rgba);
    const n = cs.length;
    return [0, 1, 2, 3].map((i) => cs.reduce((s, c) => s + c[i], 0) / n);
  };

  /** One element's own background layer, or null when it paints none. */
  const ownLayer = (el) => {
    const st = getComputedStyle(el);
    let layer = null;
    const bg = rgba(st.backgroundColor);
    if (bg[3] > 0) layer = bg;
    if (st.backgroundImage && st.backgroundImage !== "none" && /gradient/.test(st.backgroundImage)) {
      const g = gradientColor(st.backgroundImage);
      if (g && g[3] > 0) layer = layer ? over(g, layer) : g;
    }
    if (layer && st.opacity !== "1") layer = [...layer.slice(0, 3), layer[3] * Number(st.opacity)];
    return layer;
  };

  /** The background an element sits on: its own and its ancestors' layers, composited down to opaque. */
  const backgroundOf = (start) => {
    const layers = [];
    for (let el = start; el && el.nodeType === 1; el = el.parentElement || (el.getRootNode()?.host ?? null)) {
      const layer = ownLayer(el);
      if (layer) {
        layers.push(layer);
        if (layer[3] >= 0.999) break;
      }
    }
    return layers.reduceRight((acc, layer) => over(layer, acc), [255, 255, 255, 1]);
  };

  const svgShapeBelow = (el) => {
    const r = el.getBoundingClientRect();
    const stack = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    for (const cand of stack) {
      if (cand === el || el.contains(cand) || cand.contains(el)) continue;
      if (!(cand instanceof SVGGeometryElement)) continue;
      const st = getComputedStyle(cand);
      const fill = rgba(st.fill);
      const a = fill[3] * Number(st.fillOpacity || 1) * Number(st.opacity || 1);
      if (a > 0.05) return { el: cand, layer: [...fill.slice(0, 3), a] };
    }
    return null;
  };

  const opacityChain = (el) => {
    let o = 1;
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) o *= Number(getComputedStyle(e).opacity || 1);
    return o;
  };

  const keyOf = (el) => {
    const parts = [];
    for (let e = el, i = 0; e && e !== root.parentElement && i < 3; e = e.parentElement, i++) {
      const cls = [...(e.classList ?? [])].filter((c) => !/^(active|is-|hover|open)/.test(c)).slice(0, 2).join(".");
      parts.unshift(`${e.tagName.toLowerCase()}${cls ? "." + cls : ""}`);
    }
    return parts.join(" > ");
  };

  const seen = new Set();
  const failing = [];
  let texts = 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent.trim()) continue;
    const el = node.parentElement;
    if (!el || seen.has(el)) continue;
    seen.add(el);
    if (el.closest("script,style,noscript,title")) continue;
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) continue;
    if (el.closest("[aria-hidden='true'].sr-only, .sr-only, .visually-hidden")) continue;
    const st = getComputedStyle(el);
    if (/text/.test(st.webkitBackgroundClip || st.backgroundClip || "")) continue;
    const isSvg = el instanceof SVGElement;
    let fg = rgba(isSvg ? st.fill : st.color);
    if (isSvg) fg = [...fg.slice(0, 3), fg[3] * Number(st.fillOpacity || 1)];
    if (fg[3] === 0) continue;
    texts++;
    let bg;
    if (isSvg) {
      const below = svgShapeBelow(el);
      bg = below ? over(below.layer, backgroundOf(below.el.ownerSVGElement ?? below.el)) : backgroundOf(el.ownerSVGElement ?? el);
    } else {
      bg = backgroundOf(el);
    }
    const alpha = fg[3] * opacityChain(el);
    const shown = over([...fg.slice(0, 3), alpha], bg);
    const size = parseFloat(st.fontSize);
    const weight = Number(st.fontWeight) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const r = ratio(shown, bg);
    if (r < (large ? 3 : 4.5)) {
      failing.push({
        key: keyOf(el),
        text: node.textContent.trim().replace(/\s+/g, " ").slice(0, 50),
        ratio: Math.round(r * 100) / 100,
        fg: hex(shown),
        bg: hex(bg),
        size,
        large,
      });
    }
  }

  const darkPanels = [];
  for (const el of root.querySelectorAll("*")) {
    if (el instanceof SVGElement && !(el instanceof SVGSVGElement)) continue;
    const layer = ownLayer(el);
    if (!layer || layer[3] < 0.3) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < panelMinWidth || rect.height < panelMinHeight) continue;
    if (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true })) continue;
    const bg = backgroundOf(el);
    const l = lum(bg);
    if (l < 0.2) darkPanels.push({ key: keyOf(el), bg: hex(bg), lum: Math.round(l * 1000) / 1000, w: Math.round(rect.width), h: Math.round(rect.height) });
  }
  return { root: rootSelectors.find((s) => document.querySelector(s)), texts, failing, darkPanels };
}
