// Procedural art: mountains, fog, field and a softly pixelated flower.
// Pure functions that return SVG strings, so they also work in tests.

const W = 390;
const H = 520;
const FY = 385; // y where the field starts

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ridge(y0, amp, f, s) {
  const pts = [];
  for (let x = 0; x <= W + 6; x += 6) {
    const v = Math.abs(Math.sin(x * f + s)) * 0.7 + Math.abs(Math.sin(x * f * 2.3 + s * 1.7)) * 0.3;
    pts.push([x, y0 + amp * v]);
  }
  return pts;
}

function area(pts, fill, bottom = H) {
  const d = pts.map((p) => `${p[0]} ${p[1].toFixed(1)}`).join(" L");
  return `<path d="M${d} L${W} ${bottom} L0 ${bottom}Z" fill="${fill}"/>`;
}

function pickPeaks(front, targets) {
  return targets.map((xt) => {
    const near = front.filter((p) => Math.abs(p[0] - xt) <= 34);
    return near.reduce((a, b) => (b[1] < a[1] ? b : a));
  });
}

export function landscape() {
  const back = ridge(FY * 0.39, FY * 0.18, 0.021, 0.4);
  const mid = ridge(FY * 0.545, FY * 0.21, 0.027, 1.3);
  const front = ridge(FY * 0.7, FY * 0.18, 0.034, 2.2);
  const fog = (y, h) =>
    `<rect class="fog" x="0" y="${Math.round(y)}" width="${W}" height="${Math.round(h)}" fill="url(#fg)"/>`;

  const top = [];
  for (let x = 0; x <= W + 6; x += 6) top.push([x, FY + 6 * Math.sin(x * 0.05)]);

  const rand = rng(7);
  let light = "";
  let dark = "";
  const n = Math.floor((W * (H - FY)) / 330);
  for (let i = 0; i < n; i++) {
    const x = rand() * W;
    const y = FY + 8 + rand() * (H - FY - 8);
    const len = 6 + rand() * (4 + (y - FY) * 0.07);
    const dx = (rand() - 0.5) * 6;
    const seg = `M${x.toFixed(0)} ${y.toFixed(0)}l${dx.toFixed(0)} ${(-len).toFixed(0)}`;
    if (i % 2) light += seg;
    else dark += seg;
  }

  const svg =
    `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMin slice" aria-hidden="true">` +
    `<defs>` +
    `<linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".55" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="fl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8FB08A"/><stop offset="1" stop-color="#3F6B47"/></linearGradient>` +
    `</defs>` +
    area(back, "#D3E2CE") + fog(FY * 0.42, FY * 0.28) +
    area(mid, "#B4CCAC") + fog(FY * 0.58, FY * 0.28) +
    area(front, "#86AA82") + fog(FY * 0.8, FY * 0.26) +
    area(top, "url(#fl)") +
    `<path d="${light}" stroke="#A9C8A2" stroke-opacity=".7" stroke-width="1.2" fill="none"/>` +
    `<path d="${dark}" stroke="#2F5F3F" stroke-opacity=".5" stroke-width="1.2" fill="none"/>` +
    fog(FY - 34, 70) +
    `<rect class="veil" width="${W}" height="${H}" fill="#F4F6F0"/>` +
    `</svg>`;

  return { svg, peaks: pickPeaks(front, [55, 140, 225, 315]), width: W, height: H };
}

// A regular flower on a 40x56 grid: small cells give a soft, slightly pixelated look.
export function flowerSvg(widthPx) {
  const GW = 40;
  const GH = 56;
  const cx = 20;
  const cy = 17;
  const petal = ["#CFC8AE", "#DDD7BF", "#E8E3CF", "#F1EDDD", "#F8F5EB", "#FDFBF5"];
  const cells = new Map();
  const put = (x, y, c) => {
    if (x >= 0 && x < GW && y >= 0 && y < GH) cells.set(y * GW + x, c);
  };

  for (let y = 28; y < GH; y++) {
    const sx = 20 + 1.5 * Math.sin((y - 30) / 9);
    put(Math.floor(sx), y, "#2F6B4A");
    put(Math.floor(sx) + 1, y, "#3F7A4B");
  }
  for (const [lx, ly, ang] of [[11, 44, -35], [29, 40, 35]]) {
    const a = (ang * Math.PI) / 180;
    for (let y = 0; y < GH; y++) {
      for (let x = 0; x < GW; x++) {
        const dx = x + 0.5 - lx;
        const dy = y + 0.5 - ly;
        const u = dx * Math.cos(a) + dy * Math.sin(a);
        const v = -dx * Math.sin(a) + dy * Math.cos(a);
        if ((u / 6.5) ** 2 + (v / 2.6) ** 2 <= 1) put(x, y, Math.abs(v) < 0.5 ? "#2F6B4A" : v > 0 ? "#4F9462" : "#3F7A4B");
      }
    }
  }
  for (let y = 0; y < GH; y++) {
    for (let x = 0; x < GW; x++) {
      const px = x + 0.5 - cx;
      const py = y + 0.5 - cy;
      let best = null;
      for (let i = 0; i < 10; i++) {
        const a = ((36 * i - 90) * Math.PI) / 180;
        const u = px * Math.cos(a) + py * Math.sin(a) - 7.6;
        const v = -px * Math.sin(a) + py * Math.cos(a);
        if ((u / 7.6) ** 2 + (v / 3.5) ** 2 <= 1) {
          const sp = (u + 7.6) / 15.2;
          const e = Math.abs(v) / 3.5;
          const sh = Math.max(0, Math.min(5, Math.floor((sp * 0.75 + (1 - e) * 0.25) * 6)));
          best = sp > 0.88 && e < 0.6 ? "#F4DDE0" : petal[sh];
        }
      }
      const r = Math.hypot(px, py);
      if (r < 4.6) best = "#C77D1A";
      if (r < 3.4) best = "#E3A72B";
      if (r < 1.6) best = "#FFC95A";
      if (best) put(x, y, best);
    }
  }

  const byColor = new Map();
  for (let y = 0; y < GH; y++) {
    let x = 0;
    while (x < GW) {
      const c = cells.get(y * GW + x);
      if (!c) { x++; continue; }
      let n = 1;
      while (cells.get(y * GW + x + n) === c) n++;
      if (!byColor.has(c)) byColor.set(c, "");
      byColor.set(c, byColor.get(c) + `M${x} ${y}h${n}v1h-${n}z`);
      x += n;
    }
  }
  let body = "";
  for (const [c, d] of byColor) body += `<path fill="${c}" d="${d}"/>`;
  const h = Math.round((widthPx * GH) / GW);
  return `<svg width="${widthPx}" height="${h}" viewBox="0 0 ${GW} ${GH}" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
}

// Nodes as peaks: the faster the node, the higher the peak.
export function peaksSvg(nodes, selected) {
  const PH = 230;
  const list = nodes.slice(0, 5);
  const defs = `<defs><linearGradient id="fgp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".6" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>`;
  if (!list.length) {
    return `<svg viewBox="0 0 ${W} ${PH}" role="img" aria-label="Пока нет вершин">${defs}<path d="M0 ${PH} L120 150 Q140 138 160 150 L260 ${PH}Z" fill="#D3E2CE"/><path d="M120 ${PH} L270 110 Q290 98 310 110 L390 ${PH}Z" fill="#B4CCAC"/><rect x="0" y="150" width="${W}" height="80" fill="url(#fgp)"/></svg>`;
  }
  const n = list.length;
  const items = list.map((node, i) => {
    const cx = n === 1 ? 195 : 55 + (i * 280) / (n - 1);
    const d = node.delay;
    const h = d ? Math.max(40, Math.min(165, 185 - d * 0.5)) : 34;
    return { node, cx, h, sel: node.name === selected };
  });
  const greens = ["#D3E2CE", "#B4CCAC", "#8FB08A", "#7FA37D"];
  let svg = `<svg viewBox="0 0 ${W} ${PH}" role="img" aria-label="Вершины по пингу: выше значит быстрее">${defs}`;
  [...items].sort((a, b) => b.h - a.h).forEach((it, i) => {
    const top = PH - it.h;
    const fill = it.sel ? "#2F6B4A" : greens[Math.min(i, 3)];
    svg += `<path d="M${it.cx - 88} ${PH} L${it.cx - 9} ${(top + 14).toFixed(1)} Q${it.cx} ${(top - 2).toFixed(1)} ${it.cx + 9} ${(top + 14).toFixed(1)} L${it.cx + 88} ${PH}Z" fill="${fill}"/>`;
  });
  svg += `<rect x="0" y="150" width="${W}" height="80" fill="url(#fgp)"/>`;
  for (const it of items) {
    const top = PH - it.h;
    const label = it.node.delay ? `${it.node.delay}` : "—";
    svg += `<text x="${it.cx}" y="${(top - (it.sel ? 34 : 8)).toFixed(1)}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="11" fill="#14181F">${label}</text>`;
    if (it.sel) {
      svg += `<path d="M${it.cx} ${(top - 2).toFixed(1)}V${(top - 30).toFixed(1)}" stroke="#14181F" stroke-width="1.5"/><path d="M${it.cx} ${(top - 30).toFixed(1)}l18 7l-18 7z" fill="#FF6A1A"/>`;
    }
  }
  return svg + `</svg>`;
}
