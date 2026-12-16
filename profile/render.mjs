// Draws every profile card twice (light + dark) as animated SVGs into
// profile/cards/, then writes README.md (and a local preview.html).
// Edit profile/config.json only — everything else is generated.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as siNamespace from "simple-icons";
import subsetFont from "subset-font";

const here = path.dirname(fileURLToPath(import.meta.url)); // profile/
const root = path.resolve(here, "..");
const cardsDir = path.join(here, "cards");
const config = JSON.parse(fs.readFileSync(path.join(here, "config.json"), "utf8"));
const LOOP = 12; // seconds per animation loop

/* ---------------- data (real fetched, or labelled sample) ---------------- */
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function isoDate(d) { return d.toISOString().slice(0, 10); }
function sampleCalendar() {
  const rng = mulberry32(20261215);
  const today = new Date();
  const days = [];
  for (let i = 370; i >= 0; i--) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i));
    const dow = d.getUTCDay();
    let count;
    if (i >= 100 && i <= 111) count = 4 + Math.floor(rng() * 9); // a nice 12-day streak
    else if (dow === 0 || dow === 6) count = rng() < 0.55 ? 0 : 1 + Math.floor(rng() * 3);
    else count = rng() < 0.18 ? 0 : 1 + Math.floor(rng() * 9);
    if (i === 250) count = 0;
    days.push({ date: isoDate(d), count });
  }
  return days;
}
function loadData() {
  const p = path.join(here, "data", "github.json");
  if (fs.existsSync(p)) {
    try { return { data: JSON.parse(fs.readFileSync(p, "utf8")), sample: false }; } catch (_) {}
  }
  const calendar = sampleCalendar();
  const contributions = calendar.reduce((s, d) => s + d.count, 0);
  return {
    sample: true,
    data: {
      stats: { commits: 342, contributions, pullRequests: 28, issues: 41, stars: 17, repositories: 13 },
      languages: [
        { name: "Python", pct: 28, color: "#3572A6" },
        { name: "TypeScript", pct: 24, color: "#3178c6" },
        { name: "JavaScript", pct: 18, color: "#f1e05a" },
        { name: "Rust", pct: 12, color: "#dea584" },
        { name: "HTML", pct: 8, color: "#e34c26" },
        { name: "C++", pct: 6, color: "#f34b7d" },
        { name: "CSS", pct: 4, color: "#563d7c" }
      ],
      calendar
    }
  };
}

/* ---------------- palettes ---------------- */
const THEMES = {
  blue: {
    light: { card: "#EFF7FD", border: "#C9E4F6", text: "#0B2E47", secondary: "#5F7E96", inset: "#FFFFFF",
      shades: ["#EFF7FD", "#BFE3F8", "#7CC3EF", "#2E9BE0", "#0284C7", "#075985"],
      avatar: ["#EFF7FD", "#CFEAFB", "#9AD3F5", "#55AEEA", "#1D8BD8", "#0B6FB8", "#075985"] },
    dark: { card: "#0A1520", border: "#1D3A52", text: "#EAF6FF", secondary: "#8FB0C9", inset: "#0F1F30",
      shades: ["#12232F", "#174A68", "#1668A0", "#128CD8", "#38BDF8", "#7DD3FC"],
      avatar: ["#0A1520", "#123048", "#17567F", "#1473B4", "#1E9BE0", "#4FC3F7", "#A5E3FF"] }
  },
  red: {
    light: { card: "#FBF3EC", border: "#EAD3CC", text: "#1E0B0C", secondary: "#7A5E5A", inset: "#FFFFFF",
      shades: ["#F1E2DD", "#F5D5CB", "#F7C6BF", "#F08A80", "#E1141A", "#9A0B10"],
      avatar: ["#FBF3EC", "#F5DDD6", "#F3B8B2", "#EE8A84", "#E1141A", "#BE0E15", "#9A0B10"] },
    dark: { card: "#140A0B", border: "#2E1A1C", text: "#FBF3EC", secondary: "#A98F8B", inset: "#1E1113",
      shades: ["#24100F", "#5A0D12", "#9A1218", "#E1141A", "#FF5A5E", "#FF8A8F"],
      avatar: ["#140A0B", "#33100F", "#6E0D13", "#B30F17", "#E1141A", "#FF5A5E", "#FF9A9F"] }
  }
};

/* ---------------- 5x7 pixel font ---------------- */
const GLYPHS = {
  A:["01110","10001","10001","11111","10001","10001","10001"], B:["11110","10001","10001","11110","10001","10001","11110"],
  C:["01110","10001","10000","10000","10000","10001","01110"], D:["11100","10010","10001","10001","10001","10010","11100"],
  E:["11111","10000","10000","11110","10000","10000","11111"], F:["11111","10000","10000","11110","10000","10000","10000"],
  G:["01110","10001","10000","10111","10001","10001","01111"], H:["10001","10001","10001","11111","10001","10001","10001"],
  I:["01110","00100","00100","00100","00100","00100","01110"], J:["00111","00010","00010","00010","00010","10010","01100"],
  K:["10001","10010","10100","11000","10100","10010","10001"], L:["10000","10000","10000","10000","10000","10000","11111"],
  M:["10001","11011","10101","10101","10001","10001","10001"], N:["10001","11001","10101","10011","10001","10001","10001"],
  O:["01110","10001","10001","10001","10001","10001","01110"], P:["11110","10001","10001","11110","10000","10000","10000"],
  Q:["01110","10001","10001","10001","10101","10010","01101"], R:["11110","10001","10001","11110","10100","10010","10001"],
  S:["01110","10001","10000","01110","00001","10001","01110"], T:["11111","00100","00100","00100","00100","00100","00100"],
  U:["10001","10001","10001","10001","10001","10001","01110"], V:["10001","10001","10001","10001","10001","01010","00100"],
  W:["10001","10001","10001","10101","10101","11011","10001"], X:["10001","01010","00100","00100","00100","01010","10001"],
  Y:["10001","10001","01010","00100","00100","00100","00100"], Z:["11111","00001","00010","00100","01000","10000","11111"],
  "0":["01110","10001","10011","10101","11001","10001","01110"], "1":["00100","01100","00100","00100","00100","00100","01110"],
  "2":["01110","10001","00001","00010","00100","01000","11111"], "3":["11110","00001","00001","01110","00001","00001","11110"],
  "4":["00010","00110","01010","10010","11111","00010","00010"], "5":["11111","10000","11110","00001","00001","10001","01110"],
  "6":["01110","10000","10000","11110","10001","10001","01110"], "7":["11111","00001","00010","00100","01000","01000","01000"],
  "8":["01110","10001","10001","01110","10001","10001","01110"], "9":["01110","10001","10001","01111","00001","00001","01110"],
  " ":["00000","00000","00000","00000","00000","00000","00000"], ".":["00000","00000","00000","00000","00000","01100","01100"],
  "-":["00000","00000","00000","01110","00000","00000","00000"], "+":["00000","00100","00100","01110","00100","00100","00000"]
};

/* ---------------- helpers ---------------- */
const N = n => Math.round(n * 100) / 100;
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const A = (name, delay) => `animation:${name} ${LOOP}s linear ${Number(delay).toFixed(2)}s infinite both`;
function fmt(n) {
  if (n >= 1000) { const v = (n / 1000).toFixed(1).replace(/\.0$/, ""); return v + "k"; }
  return String(n);
}
function hash7(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0").slice(0, 7);
}
function wrap(text, maxChars) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > maxChars && cur) { lines.push(cur); cur = w; }
    else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}
function lumOfHex(hex) {
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/* ---------------- fonts (subset JetBrains Mono per card) ---------------- */
const fontRegular = fs.readFileSync(path.join(here, "font", "JetBrainsMono-Regular.ttf"));
const fontBold = fs.readFileSync(path.join(here, "font", "JetBrainsMono-Bold.ttf"));
const fontCache = new Map();
async function fontCSS(text) {
  const base = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,;:!?@#%&*()[]{}<>|+-=_/\\'\"`~$^";
  const chars = [...new Set(base + text)].join("");
  if (fontCache.has(chars)) return fontCache.get(chars);
  const [r, b] = await Promise.all([
    subsetFont(fontRegular, chars, { targetFormat: "woff2" }),
    subsetFont(fontBold, chars, { targetFormat: "woff2" })
  ]);
  const css =
    `@font-face{font-family:'JB';src:url(data:font/woff2;base64,${r.toString("base64")}) format('woff2');font-weight:400}` +
    `@font-face{font-family:'JB';src:url(data:font/woff2;base64,${b.toString("base64")}) format('woff2');font-weight:700}`;
  fontCache.set(chars, css);
  return css;
}
const COMMON_CSS = `
text{font-family:'JB',ui-monospace,monospace}
@keyframes pop{0%{opacity:0;transform:scale(.35)}6%{opacity:1;transform:scale(1.12)}10%{transform:scale(1)}86%{opacity:1;transform:scale(1)}95%,100%{opacity:0;transform:scale(.35)}}
@keyframes fadeUp{0%{opacity:0;transform:translateY(12px)}7%{opacity:1;transform:translateY(0)}88%{opacity:1}96%,100%{opacity:0}}
@keyframes dropIn{0%{opacity:0;transform:translateY(-30px)}9%{opacity:1;transform:translateY(0)}88%{opacity:1}96%,100%{opacity:0}}
@keyframes growY{0%{transform:scaleY(0)}8%{transform:scaleY(1)}88%{transform:scaleY(1)}96%,100%{transform:scaleY(0)}}
@keyframes sweepX{0%{transform:translateX(-170px);opacity:0}10%{opacity:.55}34%{transform:translateX(880px);opacity:0}100%{transform:translateX(880px);opacity:0}}
.sq{transform-box:fill-box;transform-origin:center}
.grow{transform-box:fill-box;transform-origin:top center}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
`;
async function finishCard(w, h, label, texts, body) {
  const css = await fontCSS(texts.join(""));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title><defs><style>${css}\n${COMMON_CSS}</style></defs>${body}</svg>\n`;
}
function cardBg(w, h, th) {
  return `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="14" fill="${th.card}" stroke="${th.border}" stroke-width="2"/>`;
}
function T(ctx, x, y, str, o = {}) {
  ctx.texts.push(str);
  const { size = 20, fill = "#fff", weight = 400, anchor = "start", delay = 0, ls = null, anim = "fadeUp" } = o;
  const lsAttr = ls ? ` letter-spacing="${ls}"` : "";
  return `<text x="${N(x)}" y="${N(y)}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${lsAttr} style="${A(anim, delay)}">${esc(str)}</text>`;
}
function sampleTag(ctx, th, x, y) {
  return T(ctx, x, y, "SAMPLE DATA", { size: 14, fill: th.shades[3], weight: 700, anchor: "end", ls: 2, delay: 0.2 });
}

/* ---------------- avatar pixel levels (40x40) ---------------- */
async function avatarLevels() {
  const modes = config.avatarMode || "photo";
  try {
    const file = path.join(root, config.avatar || "profile/avatar.png");
    const { data, info } = await sharp(file)
      .resize(40, 40, { fit: "cover", position: "centre" })
      .raw().toBuffer({ resolveWithObject: true });
    const ch = info.channels;
    const levels = [];
    for (let i = 0; i < 1600; i++) {
      const idx = i * ch;
      let lum = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
      if (ch === 4 && data[idx + 3] < 200) lum = modes === "direct" ? 0 : 255;
      const v = modes === "direct" ? Math.pow(lum / 255, 1.4) : 1 - Math.pow(lum / 255, 1.4);
      levels.push(Math.max(0, Math.min(6, Math.round(v * 6))));
    }
    return levels;
  } catch (_) {
    const rng = mulberry32(7);
    return Array.from({ length: 1600 }, () => { const r = rng(); return r < 0.1 ? 6 : r < 0.3 ? 0 : Math.floor(rng() * 4); });
  }
}

/* ---------------- card builders ---------------- */
function buildHeader(th, themeName, levels) {
  const ctx = { texts: [] };
  const W = 1280, H = 420;
  let s = cardBg(W, H, th);
  // avatar grid (left)
  const pitch = 9.2, sq = 7.4, grid = 40 * pitch;
  const ax = 34, ay = (H - grid) / 2;
  for (let r = 0; r < 40; r++) {
    for (let c = 0; c < 40; c++) {
      const lvl = levels[r * 40 + c];
      s += `<rect class="sq" x="${N(ax + c * pitch)}" y="${N(ay + r * pitch)}" width="${sq}" height="${sq}" rx="2" fill="${th.avatar[lvl]}" style="${A("pop", (c + r) * 0.012)}"/>`;
    }
  }
  s += `<rect x="428" y="40" width="2" height="${H - 80}" fill="${th.border}"/>`;
  // name grid (right)
  const name = String(config.shortName || config.username).toUpperCase().slice(0, 12);
  const cols = name.length * 6 - 1;
  const nPitch = 17, nSq = 13.5;
  const gridW = cols * nPitch, gridH = 7 * nPitch;
  const nx = Math.round(470 + (776 - gridW) / 2), ny = 84;
  const rng = mulberry32(4242);
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < cols; c++) {
      const roll = rng();
      const lvl = roll < 0.55 ? 0 : roll < 0.75 ? 1 : roll < 0.87 ? 2 : roll < 0.95 ? 3 : 4;
      s += `<rect x="${N(nx + c * nPitch)}" y="${N(ny + r * nPitch)}" width="${nSq}" height="${nSq}" rx="3" fill="${th.shades[lvl]}"/>`;
    }
  }
  for (let li = 0; li < name.length; li++) {
    const glyph = GLYPHS[name[li]] || GLYPHS[" "];
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (glyph[r][c] !== "1") continue;
        const col = li * 6 + c;
        const lvl = ((col + r) % 9 === 0) ? 4 : 5;
        s += `<rect class="sq" x="${N(nx + col * nPitch)}" y="${N(ny + r * nPitch)}" width="${nSq}" height="${nSq}" rx="3" fill="${th.shades[lvl]}" style="${A("pop", col * 0.065 + r * 0.02)}"/>`;
      }
    }
  }
  s += `<defs><linearGradient id="sw" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#ffffff" stop-opacity="0"/><stop offset="0.5" stop-color="#ffffff" stop-opacity="0.5"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient><clipPath id="nc"><rect x="${nx}" y="${ny}" width="${gridW}" height="${gridH}"/></clipPath></defs>`;
  s += `<rect x="${nx}" y="${ny}" width="120" height="${gridH}" fill="url(#sw)" clip-path="url(#nc)" style="${A("sweepX", 3.4)}"/>`;
  // role + location
  const roleLines = wrap(config.role || "", 36);
  let ry = ny + gridH + 62;
  roleLines.forEach((line, i) => {
    s += T(ctx, nx, ry + i * 36, line, { size: 27, fill: th.text, weight: 700, delay: 1.1 + i * 0.18 });
  });
  const locY = ry + roleLines.length * 36 + 8;
  s += `<rect class="sq" x="${nx + 1}" y="${N(locY - 14)}" width="11" height="11" rx="2" fill="${th.shades[4]}" style="${A("pop", 1.7)}"/>`;
  const loc = `${config.location || ""} · GitHub since ${config.joined || ""} · @${config.username}`;
  s += T(ctx, nx + 24, locY, loc.trim().replace(/^·\s*/, ""), { size: 20, fill: th.secondary, delay: 1.8 });
  return { w: W, h: H, label: `${config.shortName} - ${config.role || ""}`, texts: ctx.texts, body: s };
}

function buildAbout(th) {
  const ctx = { texts: [] };
  const rows = (config.about || []).slice(0, 5);
  const W = 1280, H = 64 + rows.length * 44 + 48;
  let s = cardBg(W, H, th);
  s += T(ctx, 28, 44, "$ git log --graph --oneline --all", { size: 21, fill: th.secondary, delay: 0 });
  const firstCy = 94, lastCy = 94 + (rows.length - 1) * 44;
  if (rows.length > 1) {
    s += `<rect class="grow" x="52.5" y="${firstCy}" width="3" height="${lastCy - firstCy}" fill="${th.shades[4]}" style="${A("growY", 0.25)}"/>`;
  }
  rows.forEach((row, i) => {
    const cy = firstCy + i * 44, y = cy + 7, d = 0.35 + i * 0.5;
    s += `<g style="${A("fadeUp", d)}">`;
    s += `<circle class="sq" cx="54" cy="${cy}" r="7" fill="${i === 0 ? th.shades[5] : th.shades[4]}" style="${A("pop", d)}"/>`;
    const h = hash7(row.msg);
    ctx.texts.push(h, row.msg, row.date, " (HEAD -> main)");
    s += `<text x="78" y="${y}" font-size="21" fill="${th.text}"><tspan fill="${th.shades[3]}" font-weight="700">${h}</tspan>`;
    if (i === 0) s += `<tspan fill="${th.shades[5]}" font-weight="700"> (HEAD -&gt; main)</tspan>`;
    s += `<tspan>  ${esc(row.msg)}</tspan></text>`;
    s += `<text x="1252" y="${y}" font-size="19" fill="${th.secondary}" text-anchor="end">${esc(row.date)}</text>`;
    s += `</g>`;
  });
  return { w: W, h: H, label: "About - git log", texts: ctx.texts, body: s };
}

function iconColor(icon, th, themeName) {
  const hex = "#" + icon.hex;
  const lum = lumOfHex(hex);
  if (themeName === "dark" && lum < 0.3) return th.text;
  if (themeName === "light" && lum > 0.82) return th.shades[5];
  return hex;
}
const ICONS = new Map();
for (const [k, v] of Object.entries(siNamespace)) {
  if (k.startsWith("si")) ICONS.set(k.slice(2).toLowerCase(), v);
}
function getSimpleIcon(slug) {
  if (!slug) return null;
  return ICONS.get(String(slug).replace(/[^a-z0-9]/gi, "").toLowerCase()) || null;
}
function simpleIconSvg(slug, x, y, size, th, themeName) {
  const icon = getSimpleIcon(slug);
  if (!icon) return null;
  const scale = size / 24;
  return `<g transform="translate(${N(x)} ${N(y)}) scale(${N(scale)})" fill="${iconColor(icon, th, themeName)}"><path d="${icon.path}"/></g>`;
}

function buildStack(th, themeName) {
  const ctx = { texts: [] };
  const items = config.stack || [];
  const perRow = 8;
  const rows = Math.max(1, Math.ceil(items.length / perRow));
  const W = 1280, tileW = 142.5, tileH = 112, gap = 12;
  const H = 64 + rows * (tileH + gap) + 16;
  let s = cardBg(W, H, th);
  s += T(ctx, 28, 44, "STACK", { size: 18, fill: th.secondary, weight: 700, ls: 3, delay: 0 });
  items.forEach((item, i) => {
    const col = i % perRow, row = Math.floor(i / perRow);
    const x = 28 + col * (tileW + gap), y = 64 + row * (tileH + gap);
    const d = (row * perRow + col) * 0.09;
    s += `<g style="${A("fadeUp", d)}">`;
    s += `<rect x="${N(x)}" y="${y}" width="${tileW}" height="${tileH}" rx="12" fill="${th.inset}" stroke="${th.border}" stroke-width="1.5"/>`;
    const iconSvg = simpleIconSvg(item.icon, x + tileW / 2 - 20, y + 16, 40, th, themeName);
    if (iconSvg) s += iconSvg;
    else {
      const initials = item.name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "?";
      ctx.texts.push(initials);
      s += `<text x="${N(x + tileW / 2)}" y="${y + 48}" font-size="24" font-weight="700" fill="${th.shades[4]}" text-anchor="middle">${esc(initials)}</text>`;
    }
    ctx.texts.push(item.name);
    s += `<text x="${N(x + tileW / 2)}" y="${y + 90}" font-size="20" fill="${th.text}" text-anchor="middle">${esc(item.name)}</text>`;
    s += `</g>`;
  });
  return { w: W, h: H, label: "Stack - tools I use", texts: ctx.texts, body: s };
}

function buildStats(th, data, sample) {
  const ctx = { texts: [] };
  const W = 630, H = 336;
  let s = cardBg(W, H, th);
  s += T(ctx, 28, 44, "GITHUB STATS", { size: 18, fill: th.secondary, weight: 700, ls: 3, delay: 0 });
  if (sample) s += sampleTag(ctx, th, W - 28, 44);
  const st = data.stats || {};
  const metrics = [
    { label: "Commits", value: st.commits ?? 0 },
    { label: "PRs", value: st.pullRequests ?? 0 },
    { label: "Issues", value: st.issues ?? 0 },
    { label: "Stars", value: st.stars ?? 0 },
    { label: "Repos", value: st.repositories ?? 0 }
  ];
  const maxV = Math.max(1, ...metrics.map(m => m.value));
  const blocksFor = v => v <= 0 ? 1 : Math.max(1, Math.min(7, Math.round(7 * Math.log10(v + 1) / Math.log10(maxV + 1))));
  const baselineY = 264, bw = 52, bh = 19, gapY = 4;
  const colW = (W - 56) / metrics.length;
  metrics.forEach((m, i) => {
    const cx = 28 + colW * (i + 0.5);
    const blocks = blocksFor(m.value);
    for (let l = 0; l < blocks; l++) {
      const y = baselineY - (l + 1) * bh - l * gapY;
      const lvl = Math.min(5, 2 + l);
      s += `<rect x="${N(cx - bw / 2)}" y="${y}" width="${bw}" height="${bh}" rx="4" fill="${th.shades[lvl]}" style="${A("dropIn", i * 0.16 + (blocks - 1 - l) * 0.09)}"/>`;
    }
    const topY = baselineY - blocks * bh - (blocks - 1) * gapY;
    s += T(ctx, cx, topY - 16, fmt(m.value), { size: 29, fill: th.text, weight: 700, anchor: "middle", delay: i * 0.16 + blocks * 0.09 });
    s += T(ctx, cx, baselineY + 36, m.label, { size: 19, fill: th.secondary, anchor: "middle", delay: i * 0.16 + 0.2 });
  });
  s += `<rect x="28" y="${baselineY}" width="${W - 56}" height="3" fill="${th.border}"/>`;
  return { w: W, h: H, label: "GitHub stats", texts: ctx.texts, body: s };
}

function buildLanguages(th, data, sample) {
  const ctx = { texts: [] };
  const W = 630, H = 336;
  let s = cardBg(W, H, th);
  s += T(ctx, 28, 44, "LANGUAGES", { size: 18, fill: th.secondary, weight: 700, ls: 3, delay: 0 });
  if (sample) s += sampleTag(ctx, th, W - 28, 44);
  let langs = (data.languages || []).map(l => ({ name: l.name, pct: l.pct || 0, color: l.color || "#888888" }));
  langs.sort((a, b) => b.pct - a.pct);
  const top = langs.slice(0, 6);
  const shownPct = top.reduce((sum, l) => sum + l.pct, 0);
  if (100 - shownPct >= 1 && langs.length > 6) top.push({ name: "Other", pct: 100 - shownPct, color: "#9e9e9e" });
  // largest-remainder distribution of 100 squares
  const raw = top.map(l => (l.pct / 100) * 100);
  const counts = raw.map(v => Math.floor(v));
  let rem = 100 - counts.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => ({ i, frac: v - Math.floor(v) })).sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < order.length && rem > 0; k++, rem--) counts[order[k].i]++;
  const cellLang = [];
  top.forEach((l, li) => { for (let k = 0; k < counts[li]; k++) cellLang.push(li); });
  const sq = 20, pitch = 26, gx = 28, gy = 66;
  for (let idx = 0; idx < 100; idx++) {
    const li = cellLang[idx] ?? (top.length - 1);
    const c = idx % 10, r = Math.floor(idx / 10);
    const fill = top.length ? top[li].color : th.shades[0];
    s += `<rect class="sq" x="${gx + c * pitch}" y="${gy + r * pitch}" width="${sq}" height="${sq}" rx="5" fill="${fill}" style="${A("pop", idx * 0.022)}"/>`;
  }
  const lx = 322;
  top.forEach((l, i) => {
    const y = 74 + i * 36;
    s += `<g style="${A("fadeUp", 0.3 + i * 0.15)}">`;
    s += `<rect x="${lx}" y="${y - 15}" width="16" height="16" rx="4" fill="${l.color}"/>`;
    ctx.texts.push(l.name, `${l.pct >= 10 ? Math.round(l.pct) : Math.round(l.pct * 10) / 10}%`);
    s += `<text x="${lx + 26}" y="${y}" font-size="20" fill="${th.text}">${esc(l.name)}</text>`;
    s += `<text x="${W - 28}" y="${y}" font-size="20" fill="${th.secondary}" text-anchor="end">${l.pct >= 10 ? Math.round(l.pct) : Math.round(l.pct * 10) / 10}%</text>`;
    s += `</g>`;
  });
  return { w: W, h: H, label: "Languages by code size", texts: ctx.texts, body: s };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function parseISODate(s) { const [y, m, d] = s.split("-").map(Number); return { y, m, d, utc: Date.UTC(y, m - 1, d) }; }
function fmtDateRange(start, end) {
  const a = parseISODate(start), b = parseISODate(end);
  return `${a.d} ${MONTHS[a.m - 1]} ${a.y} - ${b.d} ${MONTHS[b.m - 1]} ${b.y}`;
}
function computeStreaks(days) {
  const runs = [];
  let cur = null;
  for (const day of days) {
    if (day.count > 0) {
      if (cur && parseISODate(day.date).utc - parseISODate(cur.end).utc === 86400000) cur.end = day.date, cur.len++;
      else { cur = { start: day.date, end: day.date, len: 1 }; runs.push(cur); }
    } else cur = null;
  }
  const longest = runs.reduce((best, r) => (r.len > (best ? best.len : 0) ? r : best), null);
  let current = { len: 0, start: null, end: null };
  if (runs.length && days.length) {
    const last = runs[runs.length - 1];
    const lastDay = parseISODate(days[days.length - 1].date).utc;
    if (lastDay - parseISODate(last.end).utc <= 86400000) current = last;
  }
  // indices (in padded array terms handled by caller via dates) of longest run
  const longestDates = new Set();
  if (longest) {
    const startUtc = parseISODate(longest.start).utc;
    for (let i = 0; i < longest.len; i++) longestDates.add(isoDate(new Date(startUtc + i * 86400000)));
  }
  return { longest, current, longestDates };
}
function levelForCount(c) { return c <= 0 ? 0 : c < 3 ? 1 : c < 6 ? 2 : c < 10 ? 3 : c < 20 ? 4 : 5; }

function buildStreak(th, data, sample) {
  const ctx = { texts: [] };
  const W = 1280, H = 344;
  let s = cardBg(W, H, th);
  s += T(ctx, 28, 42, "CONTRIBUTION STREAK", { size: 18, fill: th.secondary, weight: 700, ls: 3, delay: 0 });
  if (sample) s += sampleTag(ctx, th, W - 28, 42);
  const today = isoDate(new Date());
  let days = (data.calendar || []).filter(d => d.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  days = days.slice(-371);
  if (!days.length) days = sampleCalendar();
  const pad = (7 - (days.length % 7)) % 7;
  const cells = [];
  for (let i = 0; i < pad; i++) cells.push(null);
  cells.push(...days);
  const cols = Math.ceil(cells.length / 7);
  const sq = 12, pitch = 15, gx = 28, gy = 84;
  const { longest, current, longestDates } = computeStreaks(days);
  // month labels
  let lastMonth = -1;
  for (let c = 0; c < cols; c++) {
    const first = cells[c * 7];
    if (first) {
      const m = parseISODate(first.date).m;
      if (m !== lastMonth) {
        lastMonth = m;
        s += T(ctx, gx + c * pitch, gy - 12, MONTHS[m - 1], { size: 14, fill: th.secondary, delay: 0 });
      }
    }
  }
  let hiIdx = 0;
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (!cell) continue;
    const c = Math.floor(i / 7), r = i % 7;
    const x = gx + c * pitch, y = gy + r * pitch;
    s += `<rect x="${N(x)}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${th.shades[levelForCount(cell.count)]}"/>`;
    if (longestDates.has(cell.date)) {
      s += `<rect class="sq" x="${N(x)}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${th.shades[5]}" stroke="${th.card}" stroke-width="1" style="${A("pop", 1.2 + hiIdx * 0.09)}"/>`;
      hiIdx++;
    }
  }
  // legend
  const ly = gy + 7 * pitch + 28;
  s += T(ctx, gx, ly, "Less", { size: 15, fill: th.secondary, delay: 0.2 });
  for (let lvl = 0; lvl <= 5; lvl++) {
    s += `<rect class="sq" x="${gx + 44 + lvl * 16}" y="${ly - 12}" width="12" height="12" rx="3" fill="${th.shades[lvl]}" style="${A("pop", 0.2 + lvl * 0.08)}"/>`;
  }
  s += T(ctx, gx + 44 + 6 * 16, ly, "More", { size: 15, fill: th.secondary, delay: 0.7 });
  // right panel
  const px = 872;
  s += `<rect x="848" y="64" width="2" height="${H - 116}" fill="${th.border}"/>`;
  const total = data.stats && typeof data.stats.contributions === "number" && data.stats.contributions > 0
    ? data.stats.contributions : days.reduce((sum, d) => sum + d.count, 0);
  const blocks = [
    { label: "TOTAL CONTRIBUTIONS", value: fmt(total), sub: "last 365 days" },
    { label: "CURRENT STREAK", value: `${current.len} day${current.len === 1 ? "" : "s"}`, sub: current.len ? fmtDateRange(current.start, current.end) : "-" },
    { label: "LONGEST STREAK", value: longest ? `${longest.len} day${longest.len === 1 ? "" : "s"}` : "0 days", sub: longest ? fmtDateRange(longest.start, longest.end) : "-" }
  ];
  blocks.forEach((b, i) => {
    const y = 94 + i * 84;
    s += T(ctx, px, y, b.label, { size: 15, fill: th.secondary, weight: 700, ls: 2, delay: 0.3 + i * 0.25 });
    s += T(ctx, px, y + 40, b.value, { size: 38, fill: th.text, weight: 700, delay: 0.45 + i * 0.25 });
    s += T(ctx, px, y + 64, b.sub, { size: 17, fill: th.secondary, delay: 0.6 + i * 0.25 });
  });
  return { w: W, h: H, label: "Contribution streak, last year", texts: ctx.texts, body: s };
}

function buildProjectsTitle(th) {
  const ctx = { texts: [] };
  const W = 1280, H = 76;
  let s = cardBg(W, H, th);
  s += `<rect class="sq" x="28" y="27" width="14" height="14" rx="3" fill="${th.shades[4]}" style="${A("pop", 0)}"/>`;
  s += T(ctx, 58, 52, "PROJECTS", { size: 26, fill: th.text, weight: 700, ls: 6, delay: 0.1 });
  s += T(ctx, W - 28, 52, `${(config.projects || []).length} projects · @${config.username}`, { size: 19, fill: th.secondary, anchor: "end", delay: 0.25 });
  return { w: W, h: H, label: "Projects", texts: ctx.texts, body: s };
}

function buildProject(p, th, idx) {
  const ctx = { texts: [] };
  const W = 630, H = 216;
  let s = cardBg(W, H, th);
  s += `<g style="${A("fadeUp", idx * 0.15)}">`;
  s += T(ctx, 28, 50, p.name, { size: 28, fill: th.text, weight: 700, delay: 0.05 });
  const lines = wrap(p.description || "", 44).slice(0, 3);
  lines.forEach((line, i) => {
    s += T(ctx, 28, 92 + i * 30, line, { size: 20, fill: th.secondary, delay: 0.2 + i * 0.1 });
  });
  s += `<circle cx="36" cy="180" r="7" fill="${p.color || th.shades[3]}"/>`;
  ctx.texts.push(p.language || "");
  s += `<text x="52" y="187" font-size="19" fill="${th.secondary}">${esc(p.language || "")}</text>`;
  const tags = p.tags || [];
  const pillW = t => N(t.length * 10.5 + 22);
  let tx = W - 28 - tags.reduce((sum, t) => sum + pillW(t) + 10, -10);
  tags.forEach((t, j) => {
    const w = pillW(t);
    ctx.texts.push(t);
    s += `<g style="${A("fadeUp", 0.35 + j * 0.1)}"><rect x="${N(tx)}" y="164" width="${w}" height="30" rx="15" fill="${th.inset}" stroke="${th.border}" stroke-width="1.5"/><text x="${N(tx + w / 2)}" y="185" font-size="16" fill="${th.secondary}" text-anchor="middle">${esc(t)}</text></g>`;
    tx += w + 10;
  });
  s += `</g>`;
  return { w: W, h: H, label: `Project ${p.name}`, texts: ctx.texts, body: s };
}

function linkIcon(link, th, themeName) {
  const accent = th.shades[5];
  if (link.icon === "github") return simpleIconSvg("github", 26, 39, 40, th, themeName) || "";
  if (link.icon === "web") {
    return `<g fill="none" stroke="${accent}" stroke-width="3"><circle cx="46" cy="59" r="20"/><ellipse cx="46" cy="59" rx="9" ry="20"/><line x1="26" y1="59" x2="66" y2="59"/></g>`;
  }
  if (link.icon === "app") {
    return `<g fill="none" stroke="${accent}" stroke-width="3"><rect x="26" y="39" width="40" height="40" rx="6"/><line x1="26" y1="51" x2="66" y2="51"/><circle cx="34" cy="45" r="2" fill="${accent}" stroke="none"/><circle cx="41" cy="45" r="2" fill="${accent}" stroke="none"/></g>`;
  }
  if (link.icon === "download") {
    return `<g fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M46 36 V62"/><path d="M34 52 L46 64 L58 52"/><path d="M28 68 V78 Q28 82 32 82 H60 Q64 82 64 78 V68"/></g>`;
  }
  return simpleIconSvg(link.icon, 26, 39, 40, th, themeName) || "";
}
function buildLink(link, th, themeName) {
  const ctx = { texts: [] };
  const W = 300, H = 118;
  let s = `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14" fill="${th.inset}" stroke="${th.border}" stroke-width="2"/>`;
  s += linkIcon(link, th, themeName);
  s += T(ctx, 84, 69, link.label, { size: 25, fill: th.text, weight: 700, delay: 0.1 });
  return { w: W, h: H, label: `${link.label} link`, texts: ctx.texts, body: s };
}

function buildFooter(th) {
  const ctx = { texts: [] };
  const W = 1280, H = 132;
  let s = cardBg(W, H, th);
  ctx.texts.push("$ git push origin main", "Everything up-to-date", `@${config.username}`);
  s += `<text x="28" y="44" font-size="23" fill="${th.text}"><tspan fill="${th.shades[3]}" font-weight="700">$</tspan><tspan> git push origin main</tspan></text>`;
  const n = 42, pitch = 29, sq = 20;
  for (let i = 0; i < n; i++) {
    const lvl = 1 + Math.floor((i / (n - 1)) * 4);
    s += `<rect class="sq" x="${N(28 + i * pitch)}" y="64" width="${sq}" height="${sq}" rx="5" fill="${th.shades[lvl]}" style="${A("pop", 0.3 + i * 0.07)}"/>`;
  }
  s += T(ctx, 28, 112, "Everything up-to-date", { size: 22, fill: th.shades[5], weight: 700, delay: 3.6 });
  s += T(ctx, W - 28, 112, `@${config.username}`, { size: 19, fill: th.secondary, anchor: "end", delay: 3.8 });
  return { w: W, h: H, label: "git push origin main - everything up to date", texts: ctx.texts, body: s };
}

/* ---------------- main ---------------- */
async function main() {
  const { data, sample } = loadData();
  const levels = await avatarLevels();
  const palette = THEMES[config.theme] && THEMES[config.theme] ? THEMES[config.theme] : THEMES.blue;
  fs.mkdirSync(cardsDir, { recursive: true });

  const jobs = []; // {file(no ext), build(themeName, theme) -> card}
  jobs.push({ name: "header", build: (tn, th) => buildHeader(th, tn, levels) });
  jobs.push({ name: "about", build: (tn, th) => buildAbout(th) });
  jobs.push({ name: "stack", build: (tn, th) => buildStack(th, tn) });
  jobs.push({ name: "stats", build: (tn, th) => buildStats(th, data, sample) });
  jobs.push({ name: "languages", build: (tn, th) => buildLanguages(th, data, sample) });
  jobs.push({ name: "streak", build: (tn, th) => buildStreak(th, data, sample) });
  jobs.push({ name: "projects-title", build: (tn, th) => buildProjectsTitle(th) });
  (config.projects || []).forEach((p, i) => jobs.push({ name: `project-${i + 1}`, build: (tn, th) => buildProject(p, th, i) }));
  (config.links || []).forEach((l, i) => jobs.push({ name: `link-${i + 1}`, build: (tn, th) => buildLink(l, th, tn) }));
  jobs.push({ name: "footer", build: (tn, th) => buildFooter(th) });

  const dims = {};
  for (const job of jobs) {
    for (const tn of ["light", "dark"]) {
      const card = job.build(tn, palette[tn]);
      const svg = await finishCard(card.w, card.h, card.label, card.texts, card.body);
      fs.writeFileSync(path.join(cardsDir, `${job.name}-${tn}.svg`), svg);
      dims[`${job.name}-${tn}`] = { w: card.w, h: card.h };
    }
  }

  const pic = (name, alt, width) => `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img alt="${esc(alt)}" src="profile/cards/${name}-light.svg" width="${width}"></picture>`;
  let readme = `<!-- Generated by profile/render.mjs - edit profile/config.json only. Numbers refresh daily via GitHub Actions. -->\n\n`;
  readme += pic("header", `${config.shortName} header card`, "100%") + "\n\n";
  readme += pic("about", "About - git log style commits", "100%") + "\n\n";
  readme += pic("stack", "Stack - tools I use", "100%") + "\n\n";
  readme += pic("stats", "GitHub stats", "49%") + pic("languages", "Languages by code size", "49%") + "\n\n";
  readme += pic("streak", "Contribution streak, last year", "100%") + "\n\n";
  readme += pic("projects-title", "Projects", "100%") + "\n\n";
  const projs = config.projects || [];
  for (let i = 0; i < projs.length; i += 2) {
    let line = `<a href="${esc(projs[i].url)}">${pic(`project-${i + 1}`, `Project ${projs[i].name}`, "49%")}</a>`;
    if (projs[i + 1]) line += `<a href="${esc(projs[i + 1].url)}">${pic(`project-${i + 2}`, `Project ${projs[i + 1].name}`, "49%")}</a>`;
    readme += line + "\n\n";
  }
  readme += `<p>`;
  (config.links || []).forEach((l, i) => {
    readme += `<a href="${esc(l.url)}">${pic(`link-${i + 1}`, `${l.label} link`, "23%")}</a>`;
  });
  readme += `</p>\n\n`;
  readme += pic("footer", "git push origin main - everything up to date", "100%") + "\n";
  fs.writeFileSync(path.join(root, "README.md"), readme);

  // local preview page (git-ignored)
  const order = ["header", "about", "stack", "stats", "languages", "streak", "projects-title",
    ...projs.map((_, i) => `project-${i + 1}`), ...(config.links || []).map((_, i) => `link-${i + 1}`), "footer"];
  const section = tn => order.map(name => {
    const d = dims[`${name}-${tn}`];
    const w = name.startsWith("link-") ? 243 : 1012;
    return `<img src="cards/${name}-${tn}.svg" width="${w}" style="display:block;margin:0 auto 14px" alt="${name}">`;
  }).join("\n");
  const preview = `<!doctype html><html><head><meta charset="utf-8"><title>Profile cards preview</title><style>body{margin:0;font-family:system-ui} .light{background:#fff;padding:24px 0} .dark{background:#0d1117;padding:24px 0} h2{width:1012px;margin:0 auto 16px;color:#888;font-size:15px;letter-spacing:2px}</style></head><body><div class="light"><h2>LIGHT</h2>${section("light")}</div><div class="dark"><h2>DARK</h2>${section("dark")}</div></body></html>`;
  fs.writeFileSync(path.join(here, "preview.html"), preview);

  console.log(`Rendered ${jobs.length * 2} cards (${sample ? "SAMPLE data" : "real data"}) + README.md + preview.html`);
}

main().catch(err => { console.error("Render failed:", err); process.exit(1); });
