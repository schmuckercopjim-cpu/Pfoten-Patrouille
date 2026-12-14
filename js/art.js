// Prozedurale Comic-Grafik (eigene Designs): dicke Konturen, leicht wackelige Linien.
// Jede Grafik hat einen Schlüssel. Liegt eine gleichnamige PNG in assets/art/ und ist sie
// in assets/art/overrides.json eingetragen, wird stattdessen diese Datei verwendet.

export const INK = '#1f1a29';
export const C = {
  ink: INK, paper: '#fff7e0', yellow: '#ffd42e', orange: '#ff8c26', red: '#e84538', blue: '#3b80e8',
  lightBlue: '#8ccbff', green: '#4dba4d', patrol: '#38945c', purple: '#8c59cc', pink: '#ff8cb3',
  grey: '#9ea3ad', white: '#ffffff',
};

// ---------------------------------------------------------------- Farben
function parse(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
export function shade(hex, amt) {
  let [r, g, b] = parse(hex);
  if (amt >= 0) { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
  else { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
export function alpha(hex, a) {
  const [r, g, b] = parse(hex);
  return `rgba(${r},${g},${b},${a})`;
}

// ---------------------------------------------------------------- Zufall & Pfade
export function seeded(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  const next = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return (s % 10000) / 10000; };
  next.range = (a, b) => a + (b - a) * next();
  return next;
}

function smoothClosed(pts) {
  const p = new Path2D();
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const m0 = mid(pts[pts.length - 1], pts[0]);
  p.moveTo(m0[0], m0[1]);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], m = mid(a, b);
    p.quadraticCurveTo(a[0], a[1], m[0], m[1]);
  }
  p.closePath();
  return p;
}

export function wobEllipse(x, y, w, h, seed = 1, amt = 1.2, n = 16) {
  const r = seeded(seed), pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, j = r.range(-amt, amt);
    pts.push([x + w / 2 + Math.cos(a) * (w / 2 + j), y + h / 2 + Math.sin(a) * (h / 2 + j)]);
  }
  return smoothClosed(pts);
}

export function wobRect(x, y, w, h, rad, seed = 1, amt = 1) {
  const r = seeded(seed);
  rad = Math.min(rad, w / 2, h / 2);
  const corners = [[x + w - rad, y + rad, -Math.PI / 2], [x + w - rad, y + h - rad, 0], [x + rad, y + h - rad, Math.PI / 2], [x + rad, y + rad, Math.PI]];
  const pts = [];
  for (const [cx, cy, st] of corners) for (let k = 0; k <= 2; k++) {
    const a = st + k * Math.PI / 4;
    pts.push([cx + Math.cos(a) * rad + r.range(-amt, amt), cy + Math.sin(a) * rad + r.range(-amt, amt)]);
  }
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    out.push(p);
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d > 24) {
      const steps = Math.floor(d / 20);
      for (let s = 1; s <= steps; s++) {
        const t = s / (steps + 1);
        out.push([p[0] + (q[0] - p[0]) * t + r.range(-amt, amt), p[1] + (q[1] - p[1]) * t + r.range(-amt, amt)]);
      }
    }
  }
  const path = new Path2D();
  path.moveTo(out[0][0], out[0][1]);
  for (const p of out.slice(1)) path.lineTo(p[0], p[1]);
  path.closePath();
  return path;
}

export function rr(x, y, w, h, r) {
  const p = new Path2D();
  r = Math.min(r, w / 2, h / 2);
  p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.arcTo(x + w, y, x + w, y + r, r);
  p.lineTo(x + w, y + h - r); p.arcTo(x + w, y + h, x + w - r, y + h, r);
  p.lineTo(x + r, y + h); p.arcTo(x, y + h, x, y + h - r, r);
  p.lineTo(x, y + r); p.arcTo(x, y, x + r, y, r); p.closePath();
  return p;
}
export function oval(x, y, w, h) {
  const p = new Path2D();
  p.ellipse(x + w / 2, y + h / 2, Math.abs(w / 2), Math.abs(h / 2), 0, 0, Math.PI * 2);
  return p;
}
export function star(cx, cy, ro, ri, n = 5, rot = -Math.PI / 2) {
  const p = new Path2D();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? ro : ri, a = rot + i * Math.PI / n;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (i === 0) p.moveTo(x, y); else p.lineTo(x, y);
  }
  p.closePath();
  return p;
}
export function poly(pts) {
  const p = new Path2D();
  pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
}

export function ink(g, path, fill, width = 4, stroke = INK) {
  if (fill) { g.fillStyle = fill; g.fill(path); }
  if (width > 0 && stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(path); }
}
export function line(g, x1, y1, x2, y2, width = 3, color = INK) {
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2);
  g.lineWidth = width; g.strokeStyle = color; g.stroke();
}
export function fillPath(g, path, color) { g.fillStyle = color; g.fill(path); }

export function paw(g, cx, cy, size, color) {
  g.fillStyle = color;
  g.fill(oval(cx - size * 0.32, cy - size * 0.05, size * 0.64, size * 0.5));
  for (const [dx, dy] of [[-0.38, -0.28], [-0.13, -0.45], [0.13, -0.45], [0.38, -0.28]]) {
    const r = size * 0.17;
    g.fill(oval(cx + dx * size - r, cy + dy * size - r, r * 2, r * 2));
  }
}

// ---------------------------------------------------------------- Textur-Cache
let SCALE = 2;
const cache = new Map();
const themeKeys = new Set();
const overrides = new Map();

export function setQuality(scale) {
  if (scale !== SCALE) { SCALE = scale; cache.clear(); }
}
export function purgeTheme() { for (const k of themeKeys) cache.delete(k); themeKeys.clear(); }

/** Optionale Ersatzgrafiken laden (assets/art/overrides.json = Liste von Schlüsseln). */
export async function loadOverrides() {
  try {
    const res = await fetch('assets/art/overrides.json');
    if (!res.ok) return;
    const keys = await res.json();
    await Promise.all(keys.map((k) => new Promise((ok) => {
      const img = new Image();
      img.onload = () => { overrides.set(k, img); ok(); };
      img.onerror = ok;
      img.src = `assets/art/${k}.png`;
    })));
  } catch { /* keine Ersatzgrafiken */ }
}

/** Liefert {img, w, h} (w/h in Punkten). */
export function tex(key, w, h, draw, opts = {}) {
  const hit = cache.get(key);
  if (hit) return hit;
  let t;
  const o = overrides.get(key);
  if (o) {
    t = { img: o, w, h };
  } else {
    const s = opts.scale ?? SCALE;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w * s));
    c.height = Math.max(1, Math.ceil(h * s));
    const g = c.getContext('2d');
    g.scale(s, s);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    draw(g, w, h);
    t = { img: c, w, h };
  }
  cache.set(key, t);
  if (opts.theme) themeKeys.add(key);
  return t;
}

export const FONT = '"Chalkboard SE", "Comic Sans MS", "Marker Felt", "Trebuchet MS", sans-serif';

// ---------------------------------------------------------------- Umgebungen
export function palette(id) {
  const P = {
    stadt: { skyTop: '#73bfff', skyBottom: '#d1f0ff', far: '#9eade6', mid: '#80c78c', groundTop: '#66c74d', groundFill: '#9e6b40', block: '#d9664d', platform: '#e6ad59', water: C.blue, style: 'city', crate: false },
    dach: { skyTop: '#fa8c73', skyBottom: '#ffdb8c', far: '#8f5c9e', mid: '#c77385', groundTop: '#c74d38', groundFill: '#8c4238', block: '#bd543d', platform: '#cc9e61', water: C.blue, style: 'roofs', crate: false },
    fabrik: { skyTop: '#334d5c', skyBottom: '#61858c', far: '#45616b', mid: '#547580', groundTop: '#b3b8bf', groundFill: '#737a85', block: '#cc944d', platform: '#f2bf33', water: '#4dbfd9', style: 'factory', crate: true },
    kanal: { skyTop: '#243d38', skyBottom: '#426657', far: '#38544a', mid: '#4d6b5c', groundTop: '#8c9980', groundFill: '#616b5c', block: '#806b5c', platform: '#997a4d', water: '#4dad7a', style: 'sewer', crate: false },
    gewitter: { skyTop: '#1a1a40', skyBottom: '#594780', far: '#332e5c', mid: '#474073', groundTop: '#9e99b3', groundFill: '#666180', block: '#85809e', platform: '#d9b359', water: C.blue, style: 'storm', crate: false },
  };
  return { id: P[id] ? id : 'stadt', ...(P[id] || P.stadt) };
}

// ================================================================ HELDEN
export const HERO_ANIMS = {
  idle: { n: 2, t: 0.45 }, run: { n: 6, t: 0.07 }, jump: { n: 1, t: 0.2 }, fall: { n: 1, t: 0.2 },
  attack: { n: 2, t: 0.09 }, hurt: { n: 1, t: 0.2 }, cheer: { n: 2, t: 0.22 }, climb: { n: 2, t: 0.18 },
  slide: { n: 1, t: 0.2 }, glide: { n: 1, t: 0.2 },
};

const LOOKS = {
  bello: { fur: '#cc8f52', furDark: '#7a4d29', belly: '#fae6bf', vest: C.patrol, legLen: 26, torsoH: 30, torsoW: 34, armLen: 25, headW: 44, headH: 38, attack: 'bite' },
  mieze: { fur: '#ff9e38', furDark: '#c7611a', belly: '#ffedd1', vest: '#994dbf', legLen: 26, torsoH: 28, torsoW: 30, armLen: 24, headW: 40, headH: 35, attack: 'claw' },
  piep: { fur: '#b3b8c7', furDark: '#73788c', belly: '#f2edf2', vest: '#f2664d', legLen: 9, torsoH: 13, torsoW: 18, armLen: 11, headW: 28, headH: 22, attack: 'squeak' },
};

export function heroCanvas(id) { return id === 'piep' ? [90, 64] : [130, 118]; }

function pose(anim, f, id) {
  const p = { legA: 0, legB: 0, armF: 0.15, armB: -0.15, bob: 0, lean: 0, squash: 1, eyes: 'open', mouth: 'smile', tail: 0, effect: null };
  switch (anim) {
    case 'idle': p.bob = f ? -1.5 : 0; p.tail = f ? 0.3 : -0.2; break;
    case 'run': {
      const ph = f / 6 * Math.PI * 2;
      p.legA = Math.sin(ph) * 0.75; p.legB = -p.legA; p.armF = -Math.sin(ph) * 0.8; p.armB = -p.armF;
      p.bob = -Math.abs(Math.cos(ph)) * 3; p.lean = 0.08; p.tail = Math.sin(ph * 2) * 0.4; break;
    }
    case 'jump': p.legA = 0.9; p.legB = -0.3; p.armF = 2.4; p.armB = 2.0; p.mouth = 'grin'; p.lean = 0.05; break;
    case 'fall': p.legA = 0.35; p.legB = -0.45; p.armF = 2.7; p.armB = 2.9; p.mouth = 'oh'; p.eyes = 'wide'; break;
    case 'attack':
      p.armF = f ? 1.55 : 0.6; p.armB = -0.5; p.legA = 0.5; p.legB = -0.4; p.lean = f ? 0.18 : -0.05;
      p.eyes = 'angry'; p.mouth = id === 'bello' ? 'open' : 'grit'; p.effect = f ? LOOKS[id].attack : null; break;
    case 'hurt': p.armF = 2.2; p.armB = 2.4; p.legA = 0.5; p.legB = 0.2; p.lean = -0.25; p.eyes = 'hurt'; p.mouth = 'open'; break;
    case 'cheer':
      p.armF = 2.9; p.armB = 2.7; p.bob = f ? -6 : 0; p.legA = f ? 0.3 : 0; p.legB = f ? -0.3 : 0;
      p.eyes = 'happy'; p.mouth = 'open'; p.tail = f ? 0.5 : -0.5; break;
    case 'climb':
      p.armF = f ? 2.0 : 2.8; p.armB = f ? 2.8 : 2.0; p.legA = f ? -0.2 : 0.6; p.legB = f ? 0.6 : -0.2; p.mouth = 'grit'; break;
    case 'slide': p.squash = 0.52; p.legA = 1.3; p.legB = 1.1; p.armF = 1.4; p.armB = 1.2; p.lean = 0.35; p.mouth = 'grin'; break;
    case 'glide': p.armF = 1.6; p.armB = 1.7; p.legA = 0.2; p.legB = -0.3; p.eyes = 'happy'; p.mouth = 'oh'; break;
  }
  return p;
}

// Optional: 3D-Porträts statt der 2D-Zeichnungen (wird von der 3D-Version gesetzt)
let providers = null;
export function setProviders(p) { providers = p; }

export function heroTex(id, anim, frame) {
  const [w, h] = heroCanvas(id);
  if (providers?.hero) { const t = providers.hero(id, anim, frame, HERO_ANIMS[anim].n, w, h); if (t) return t; }
  return tex(`hero_${id}_${anim}_${frame}`, w, h, (g) => drawHero(g, id, pose(anim, frame, id), w, h));
}
export function heroFrames(id, anim) {
  return Array.from({ length: HERO_ANIMS[anim].n }, (_, i) => heroTex(id, anim, i));
}

function drawHero(g, id, p, W, H) {
  const L = LOOKS[id];
  g.save();
  g.translate(W / 2 - (id === 'piep' ? 4 : 8), H - 3);
  g.scale(1, p.squash);
  g.translate(0, p.bob);
  g.rotate(p.lean);
  const hipY = -L.legLen, shoulderY = hipY - L.torsoH + 6;
  const headCY = hipY - L.torsoH - L.headH * 0.36, headCX = L.torsoW * 0.12;
  const lw = id === 'piep' ? 2.6 : 3.6;

  drawTail(g, id, L, hipY, p.tail, lw);
  drawLeg(g, L, -L.torsoW * 0.18, hipY, p.legB, true, lw);
  drawArm(g, L, -L.torsoW * 0.3, shoulderY, p.armB, true, lw);
  const tx = -L.torsoW / 2, ty = hipY - L.torsoH, tw = L.torsoW, th = L.torsoH + 6;
  ink(g, wobRect(tx, ty, tw, th, L.torsoW * 0.35, 11, 0.5), L.fur, lw);
  ink(g, rr(tx + 2, ty + 3, tw - 4, th - 4, L.torsoW * 0.3), L.vest, lw * 0.7);
  fillPath(g, oval(-L.torsoW * 0.18, ty + L.torsoH * 0.25, L.torsoW * 0.36, L.torsoH * 0.6), L.belly);
  ink(g, star(L.torsoW * 0.2, ty + L.torsoH * 0.32, L.torsoW * 0.16, L.torsoW * 0.07), C.yellow, lw * 0.5);
  drawLeg(g, L, L.torsoW * 0.15, hipY, p.legA, false, lw);
  drawHead(g, id, L, headCX, headCY, p, lw);
  drawArm(g, L, L.torsoW * 0.28, shoulderY, p.armF, false, lw);
  if (p.effect) drawEffect(g, p.effect, L.torsoW * 0.5 + 18, shoulderY, id === 'piep' ? 0.55 : 1);
  g.restore();
}

function drawLeg(g, L, x, hipY, angle, dark, lw) {
  g.save(); g.translate(x, hipY); g.rotate(-angle);
  const w = L.torsoW * 0.34;
  ink(g, rr(-w / 2, -2, w, L.legLen, w / 2), dark ? shade(L.fur, -0.18) : L.fur, lw);
  ink(g, oval(-w * 0.55, L.legLen - w * 0.55, w * 1.6, w * 0.8), dark ? shade(L.belly, -0.15) : L.belly, lw);
  g.restore();
}

function drawArm(g, L, x, y, angle, dark, lw) {
  g.save(); g.translate(x, y); g.rotate(-angle);
  const w = L.torsoW * 0.26;
  ink(g, rr(-w / 2, -w / 2, w, L.armLen, w / 2), dark ? shade(L.vest, -0.2) : L.vest, lw);
  ink(g, oval(-w * 0.65, L.armLen - w * 0.8, w * 1.3, w * 1.3), dark ? shade(L.fur, -0.18) : L.fur, lw);
  g.restore();
}

function drawTail(g, id, L, hipY, swing, lw) {
  const bx = -L.torsoW * 0.45, by = hipY - 4;
  g.beginPath(); g.moveTo(bx, by);
  let w;
  if (id === 'bello') { g.quadraticCurveTo(bx - 16, by, bx - 16, by - 16 - swing * 8); w = 9; }
  else if (id === 'mieze') { g.bezierCurveTo(bx - 26, by, bx - 4, by - 30, bx - 14 + swing * 6, by - 40); w = 8; }
  else { g.bezierCurveTo(bx - 12, by + 8, bx - 20, by - 14, bx - 26, by - 8 + swing * 6); w = 3; }
  g.strokeStyle = INK; g.lineWidth = w + lw * 1.4; g.stroke();
  g.strokeStyle = id === 'piep' ? C.pink : L.fur; g.lineWidth = w; g.stroke();
}

function drawHead(g, id, L, cx, cy, p, lw) {
  const w = L.headW, h = L.headH;
  if (id === 'bello') {
    ink(g, wobEllipse(cx - w * 0.55, cy - h * 0.35, w * 0.36, h * 0.85, 21), L.furDark, lw);
    ink(g, wobEllipse(cx - w / 2, cy - h / 2, w, h, 22), L.fur, lw);
    ink(g, wobEllipse(cx + w * 0.12, cy - h * 0.08, w * 0.55, h * 0.5, 23), L.belly, lw);
    fillPath(g, oval(cx + w * 0.52, cy - h * 0.1, w * 0.2, h * 0.16), INK);
    mouth(g, p.mouth, cx + w * 0.38, cy + h * 0.24, w * 0.22, lw);
    eye(g, p.eyes, cx + w * 0.08, cy - h * 0.14, w * 0.13, lw);
    const cap = new Path2D();
    cap.moveTo(cx - w * 0.42, cy - h * 0.32);
    cap.quadraticCurveTo(cx - w * 0.05, cy - h * 0.95, cx + w * 0.32, cy - h * 0.34);
    cap.closePath();
    ink(g, cap, L.vest, lw);
    ink(g, rr(cx + w * 0.1, cy - h * 0.4, w * 0.42, h * 0.12, 3), shade(L.vest, -0.25), lw * 0.8);
    ink(g, star(cx - w * 0.06, cy - h * 0.55, w * 0.08, w * 0.035), C.yellow, 1.5);
  } else if (id === 'mieze') {
    for (const dx of [-0.32, 0.22]) {
      const bx = cx + w * dx;
      ink(g, poly([[bx - w * 0.14, cy - h * 0.25], [bx + w * 0.02, cy - h * 0.78], [bx + w * 0.2, cy - h * 0.28]]), L.fur, lw);
      fillPath(g, poly([[bx - w * 0.04, cy - h * 0.32], [bx + w * 0.03, cy - h * 0.6], [bx + w * 0.11, cy - h * 0.33]]), C.pink);
    }
    ink(g, wobEllipse(cx - w / 2, cy - h / 2, w, h, 33), L.fur, lw);
    for (let i = 0; i < 3; i++) { const x = cx - w * 0.12 + i * w * 0.12; line(g, x, cy - h * 0.48, x + 1, cy - h * 0.3, 3, L.furDark); }
    ink(g, wobEllipse(cx + w * 0.1, cy + h * 0.02, w * 0.42, h * 0.34, 34), L.belly, lw * 0.7);
    ink(g, poly([[cx + w * 0.3, cy + h * 0.04], [cx + w * 0.42, cy + h * 0.04], [cx + w * 0.36, cy + h * 0.13]]), C.pink, 1.5);
    for (const k of [-1, 1]) line(g, cx + w * 0.42, cy + h * 0.16, cx + w * 0.68, cy + h * (0.12 + k * 0.08), 1.5);
    mouth(g, p.mouth, cx + w * 0.34, cy + h * 0.26, w * 0.16, lw);
    eye(g, p.eyes, cx + w * 0.12, cy - h * 0.08, w * 0.12, lw);
    eye(g, p.eyes, cx - w * 0.16, cy - h * 0.08, w * 0.1, lw);
  } else {
    ink(g, wobEllipse(cx - w * 0.62, cy - h * 0.95, w * 0.62, w * 0.62, 41), L.fur, lw);
    fillPath(g, oval(cx - w * 0.52, cy - h * 0.83, w * 0.42, w * 0.42), C.pink);
    ink(g, wobEllipse(cx - w / 2, cy - h / 2, w, h, 42), L.fur, lw);
    ink(g, wobEllipse(cx + w * 0.2, cy - h * 0.12, w * 0.45, h * 0.45, 43), L.fur, lw);
    ink(g, oval(cx + w * 0.56, cy - h * 0.05, w * 0.14, w * 0.14), C.pink, 1.5);
    ink(g, wobEllipse(cx - w * 0.15, cy - h * 1.0, w * 0.56, w * 0.56, 44), L.fur, lw);
    fillPath(g, oval(cx - w * 0.06, cy - h * 0.9, w * 0.38, w * 0.38), C.pink);
    for (const k of [-1, 1]) line(g, cx + w * 0.55, cy + h * 0.08, cx + w * 0.85, cy + h * (0.04 + k * 0.1), 1.2);
    eye(g, p.eyes, cx + w * 0.12, cy - h * 0.08, w * 0.13, lw * 0.8);
    mouth(g, p.mouth, cx + w * 0.38, cy + h * 0.26, w * 0.13, lw * 0.8);
  }
}

export function eye(g, kind, x, y, r, lw) {
  if (kind === 'closed') return line(g, x - r, y, x + r, y, lw * 0.8);
  if (kind === 'happy') {
    g.beginPath(); g.moveTo(x - r, y + r * 0.3); g.quadraticCurveTo(x, y - r * 1.1, x + r, y + r * 0.3);
    g.lineWidth = lw * 0.8; g.strokeStyle = INK; g.stroke(); return;
  }
  if (kind === 'hurt') {
    line(g, x - r * 0.8, y - r * 0.8, x + r * 0.8, y + r * 0.8, lw * 0.8);
    line(g, x + r * 0.8, y - r * 0.8, x - r * 0.8, y + r * 0.8, lw * 0.8); return;
  }
  const s = kind === 'wide' ? r * 1.25 : r;
  ink(g, oval(x - s, y - s * 1.15, s * 2, s * 2.3), '#fff', lw * 0.6);
  const pr = s * 0.55;
  fillPath(g, oval(x - pr + s * 0.3, y - pr, pr * 2, pr * 2.1), INK);
  fillPath(g, oval(x + s * 0.35, y - pr * 0.7, pr * 0.6, pr * 0.6), '#fff');
  if (kind === 'angry') line(g, x - s * 1.1, y - s * 1.6, x + s * 1.1, y - s * 0.95, lw);
}

export function mouth(g, kind, x, y, s, lw) {
  if (kind === 'smile' || kind === 'grin') {
    g.beginPath(); g.moveTo(x - s, y - s * 0.2); g.quadraticCurveTo(x, y + s * (kind === 'grin' ? 1.1 : 0.7), x + s, y - s * 0.2);
    g.lineWidth = lw * 0.7; g.strokeStyle = INK; g.stroke();
  } else if (kind === 'open') {
    ink(g, oval(x - s, y - s * 0.6, s * 2, s * 1.5), '#8c1a26', lw * 0.6);
    fillPath(g, oval(x - s * 0.5, y + s * 0.2, s, s * 0.6), C.pink);
  } else if (kind === 'grit') {
    ink(g, rr(x - s, y - s * 0.4, s * 2, s * 0.8, 2), '#fff', lw * 0.6);
    line(g, x - s, y, x + s, y, 1);
  } else {
    ink(g, oval(x - s * 0.4, y - s * 0.5, s * 0.8, s), INK, 1);
  }
}

function drawEffect(g, kind, x, y, k) {
  if (kind === 'bite') {
    for (const dy of [-10, 10]) {
      g.beginPath(); g.moveTo(x - 4 * k, y + dy * k); g.quadraticCurveTo(x + 12 * k, y + dy * 2.4 * k, x + 26 * k, y + dy * k);
      g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
    }
    ink(g, star(x + 30 * k, y, 10 * k, 4 * k), C.yellow, 2);
  } else if (kind === 'claw') {
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * 9 * k;
      g.beginPath(); g.moveTo(x - 6 * k, y - 22 * k + off); g.quadraticCurveTo(x + 30 * k, y + off, x + 6 * k, y + 22 * k + off);
      g.lineWidth = 3.5; g.strokeStyle = '#fff'; g.stroke();
      g.lineWidth = 1.5; g.strokeStyle = INK; g.stroke();
    }
  } else {
    for (let i = 1; i <= 3; i++) {
      g.beginPath(); g.arc(x - 10, y, i * 9 * k + 6, -0.7, 0.7);
      g.lineWidth = 3; g.strokeStyle = C.yellow; g.stroke();
    }
  }
}

// ---------------------------------------------------------------- Nebenfiguren (Einführung)
export function professorTex(angry) {
  return tex(`npc_professor_${angry}`, 110, 140, (g, W, H) => {
    g.translate(W / 2, H - 3);
    const coat = '#f5f5f5', fur = '#9e6b47';
    for (const dx of [-10, 10]) ink(g, rr(dx - 6, -30, 12, 30, 6), shade(INK, 0.25), 3);
    ink(g, wobRect(-26, -78, 52, 56, 14, 51), coat, 4);
    line(g, 0, -76, 0, -24, 2);
    ink(g, rr(8, -60, 12, 10, 2), C.lightBlue, 2);
    ink(g, wobEllipse(-22, -122, 48, 46, 52), fur, 4);
    ink(g, wobEllipse(6, -104, 30, 20, 53), shade(fur, 0.4), 3);
    ink(g, oval(31, -100, 8, 7), INK, 1);
    for (const [x, y] of [[-16, -126], [12, -128]]) ink(g, wobEllipse(x, y, 14, 14, 54), fur, 3);
    line(g, -22, -106, 26, -106, 4);
    for (const x of [-6, 14]) {
      ink(g, oval(x - 9, -116, 18, 18), alpha(C.lightBlue, 0.9), 3.5);
      fillPath(g, oval(x - 2, -110, 6, 7), INK);
    }
    if (angry) { line(g, -14, -124, 4, -118, 3.5); line(g, 24, -124, 10, -118, 3.5); }
    g.beginPath(); g.moveTo(12, -88); g.quadraticCurveTo(20, angry ? -94 : -80, 28, -88);
    g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
    ink(g, rr(18, -70, 30, 11, 5), coat, 3);
    ink(g, rr(44, -80, 7, 30, 3), C.grey, 3);
  });
}

export function chiefTex(happy) {
  return tex(`npc_chief_${happy}`, 130, 150, (g, W, H) => {
    g.translate(W / 2, H - 3);
    const skin = '#b39ecc', coat = '#4059b3';
    for (const dx of [-16, 16]) ink(g, rr(dx - 9, -32, 18, 32, 8), shade(skin, -0.15), 3.5);
    ink(g, wobEllipse(-40, -96, 80, 72, 61), coat, 4);
    ink(g, star(14, -72, 9, 4), C.yellow, 2);
    ink(g, wobEllipse(-30, -140, 64, 54, 62), skin, 4);
    ink(g, wobEllipse(-14, -118, 56, 36, 63), shade(skin, 0.2), 3.5);
    for (const x of [14, 30]) fillPath(g, oval(x - 3, -110, 6, 5), INK);
    eye(g, happy ? 'happy' : 'open', -6, -126, 6, 3);
    eye(g, happy ? 'happy' : 'open', 12, -128, 5.5, 3);
    mouth(g, happy ? 'grin' : 'oh', 20, -92, 9, 3);
    ink(g, rr(-30, -152, 56, 16, 6), coat, 3.5);
    ink(g, rr(-6, -142, 44, 7, 3), shade(INK, 0.2), 2);
    ink(g, star(-2, -145, 6, 2.5), C.yellow, 1.5);
  });
}

// ================================================================ GEGNER
export const ENEMY = {
  walker: { name: 'Spinnenbot', canvas: [64, 50], size: [46, 34] },
  jumper: { name: 'Hüpffrosch', canvas: [56, 62], size: [36, 40] },
  flyer: { name: 'Robo-Wespe', canvas: [60, 60], size: [40, 36] },
  shooter: { name: 'Kanonenbot', canvas: [64, 60], size: [46, 46] },
};

function angryEyes(g, pts, r) {
  pts.forEach(([x, y], i) => {
    ink(g, oval(x - r, y - r, r * 2, r * 2), '#fff', 2.5);
    fillPath(g, oval(x - r * 0.35, y - r * 0.4, r * 0.8, r * 0.9), INK);
    const d = i === 0 ? 1 : -1;
    line(g, x - r * 1.1 * d, y - r * 1.5, x + r * 0.9 * d, y - r * 0.9, 3);
  });
}

export function enemyTex(kind, frame, special = false) {
  const [w, h] = ENEMY[kind].canvas;
  if (providers?.enemy) { const t = providers.enemy(kind, frame, w, h); if (t) return t; }
  return tex(`enemy_${kind}_${frame}_${special}`, w, h, (g, W, H) => {
    g.translate(W / 2, H - 3);
    if (kind === 'walker') {
      const teal = '#40b3b3';
      [-14, 0, 14].forEach((x, i) => { const off = (i + frame) % 2 === 0 ? -3 : 3; line(g, x, -10, x + off, -1, 4); });
      const shell = new Path2D(); shell.moveTo(-26, -10); shell.bezierCurveTo(-26, -46, 26, -46, 26, -10); shell.closePath();
      ink(g, shell, teal, 4);
      line(g, 0, -37, 0, -12, 2.5);
      for (const [x, y] of [[-14, -22], [13, -26], [-6, -32]]) fillPath(g, oval(x - 2, y - 2, 4, 4), INK);
      line(g, -14, -30, -20, -38, 3);
      g.save(); g.translate(-20, -38); g.rotate(frame ? Math.PI / 2 : 0);
      ink(g, oval(-7, -4, 14, 8), C.yellow, 2.5); g.restore();
      ink(g, oval(16, -28, 18, 18), shade(teal, 0.35), 3);
      angryEyes(g, [[24, -21]], 4);
    } else if (kind === 'jumper') {
      const green = '#73cc4d', sq = frame ? 18 : 8;
      g.beginPath(); g.moveTo(0, -2);
      for (let i = 1; i <= 6; i++) g.lineTo(i % 2 === 0 ? -8 : 8, -2 - i * sq / 6);
      g.lineWidth = 3.5; g.strokeStyle = shade(C.grey, -0.3); g.stroke();
      const top = -2 - sq;
      ink(g, wobEllipse(-22, top - 30, 44, 32, 71), green, 4);
      ink(g, oval(-12, top - 14, 24, 12), shade(green, 0.4), 2);
      for (const x of [-10, 10]) { ink(g, oval(x - 8, top - 42, 16, 16), '#fff', 3); fillPath(g, oval(x - 3, top - 37, 6, 7), INK); }
      g.beginPath(); g.moveTo(-12, top - 20); g.quadraticCurveTo(0, top - 12, 12, top - 20); g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
    } else if (kind === 'flyer') {
      const bw = frame ? 14 : 44;
      ink(g, rr(-bw / 2, -58, bw, 7, 3), C.grey, 2.5);
      line(g, 0, -52, 0, -42, 3);
      ink(g, wobEllipse(-20, -44, 40, 38, 81), C.orange, 4);
      ink(g, oval(-9, -34, 18, 18), '#fff', 3);
      fillPath(g, oval(-3, -28, 8, 8), C.red);
      line(g, -12, -38, 10, -34, 3);
      for (const dx of [-14, 14]) line(g, dx, -10, dx * 1.2, -2, 3);
    } else {
      for (const x of [-14, 14]) ink(g, oval(x - 8, -16, 16, 16), shade(INK, 0.3), 3);
      ink(g, wobRect(-24, -48, 48, 36, 8, 91), C.purple, 4);
      ink(g, rr(14, -42, special ? 18 : 24, 14, 4), C.grey, 3.5);
      angryEyes(g, [[-10, -32], [4, -32]], 5);
      if (special) ink(g, star(34, -35, 12, 5, 6), C.yellow, 2);
    }
  });
}

export function projectileTex(kind) {
  if (kind === 'ball') return tex('obj_projectile', 26, 26, (g) => { ink(g, wobEllipse(4, 4, 18, 18, 3), C.yellow, 3); fillPath(g, oval(9, 9, 8, 8), C.orange); });
  if (kind === 'bolt') return tex('obj_bolt', 34, 34, (g) => ink(g, poly([[20, 2], [6, 19], [16, 19], [12, 32], [28, 13], [18, 13]]), C.yellow, 2.5));
  if (kind === 'bomb') return tex('obj_bomb', 34, 38, (g) => {
    ink(g, oval(3, 8, 28, 28), shade(INK, 0.3), 3); line(g, 17, 8, 22, 2, 3, C.orange);
    ink(g, star(23, 3, 5, 2), C.yellow, 1); fillPath(g, oval(9, 14, 8, 6), 'rgba(255,255,255,.6)');
  });
  return tex('obj_shockwave', 60, 34, (g, W, H) => {
    const p = new Path2D(); p.moveTo(2, H - 2); p.quadraticCurveTo(W / 2, -20, W - 2, H - 2); p.closePath();
    ink(g, p, alpha(C.orange, 0.9), 3);
  });
}

export function cheeseTex() {
  return tex('obj_cheese', 38, 30, (g, W, H) => {
    ink(g, poly([[3, H - 4], [W - 3, H - 4], [W - 3, 10], [8, 4]]), C.yellow, 3);
    for (const [x, y, r] of [[14, 16, 4], [25, 20, 3], [28, 12, 2.5]]) fillPath(g, oval(x - r, y - r, r * 2, r * 2), C.orange);
  });
}

// ---------------------------------------------------------------- Bosse
export function bossCanvas(kind) { return kind === 'roborumpel' ? [220, 230] : [240, 190]; }

export function bossTex(kind, p) {
  const [w, h] = bossCanvas(kind);
  if (providers?.boss) { const t = providers.boss(kind, p, w, h); if (t) return t; }
  return tex(`boss_${kind}_${p}`, w, h, (g, W, H) => {
    g.translate(W / 2, H - 4);
    if (kind === 'roborumpel') drawRobo(g, p); else drawBrumm(g, p);
  });
}

function drawRobo(g, p) {
  const red = p === 'hurt' ? '#ffffff' : '#db403a';
  if (p === 'charge') g.rotate(0.12);
  const step = p === 'move1' ? -6 : p === 'move2' ? 6 : 0;
  [-40, 40].forEach((x, i) => {
    const off = i === 0 ? step : -step;
    ink(g, rr(x - 18 + off, -48, 36, 48, 8), C.grey, 5);
    ink(g, rr(x - 26 + off, -14, 52, 14, 6), shade(INK, 0.25), 4);
  });
  ink(g, wobRect(-70, -150, 140, 108, 20, 101, 1.2), red, 6);
  ink(g, rr(-40, -128, 80, 50, 10), C.yellow, 4);
  for (let i = 0; i < 3; i++) line(g, -30 + i * 30, -120, -30 + i * 30, -86, 3);
  const armA = p === 'charge' ? -1.2 : 0.3;
  for (const x of [-70, 70]) {
    g.save(); g.translate(x, -136); g.rotate(x < 0 ? -armA : armA);
    ink(g, rr(-12, 0, 24, 62, 10), C.grey, 5);
    ink(g, oval(-18, 52, 36, 30), shade(red === '#ffffff' ? '#ffffff' : '#db403a', -0.2), 5);
    g.restore();
  }
  ink(g, wobRect(-48, -206, 96, 60, 14, 102), shade(C.grey, 0.2), 6);
  ink(g, rr(-38, -196, 76, 36, 8), shade(INK, 0.1), 3);
  const eyeC = p === 'stunned' ? C.yellow : C.red;
  if (p === 'stunned') {
    for (const x of [-18, 18]) {
      g.beginPath();
      for (let k = 0; k < 12; k++) { const a = k * 0.9, r = 2 + k * 0.9; const px = x + Math.cos(a) * r, py = -178 + Math.sin(a) * r; k ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.lineWidth = 3; g.strokeStyle = eyeC; g.stroke();
    }
  } else {
    for (const x of [-18, 18]) fillPath(g, rr(x - 11, -186, 22, 14, 4), eyeC);
    line(g, -32, -196, -6, -188, 4, eyeC); line(g, 32, -196, 6, -188, 4, eyeC);
  }
  const glow = p === 'stunned';
  if (glow) fillPath(g, oval(-30, -246, 60, 52), alpha(C.yellow, 0.45));
  ink(g, rr(-9, -214, 18, 10, 2), C.grey, 3);
  ink(g, oval(-15, -240, 30, 30), glow ? C.yellow : '#e6e6e6', 4);
}

function drawBrumm(g, p) {
  const yellow = p === 'hurt' ? '#ffffff' : C.yellow;
  if (p === 'charge') g.rotate(0.35);
  const open = p === 'move1' || p === 'charge';
  [[-26, 111], [6, 112]].forEach(([dx, seed]) => ink(g, wobEllipse(dx - 10, open ? -186 : -160, 56, open ? 70 : 44, seed), alpha(C.lightBlue, 0.7), 4));
  const body = wobEllipse(-96, -128, 170, 104, 113, 1.5);
  ink(g, body, yellow, 0);
  g.save(); g.clip(body); g.fillStyle = INK;
  for (const x of [-60, -20, 20]) g.fillRect(x, -140, 18, 130);
  g.restore();
  ink(g, body, null, 6);
  ink(g, poly([[-92, -84], [-118, -72], [-90, -64]]), C.grey, 4);
  ink(g, wobEllipse(52, -136, 66, 62, 114), shade(INK, 0.35), 5);
  if (p === 'stunned') {
    for (const x of [72, 96]) { line(g, x - 7, -114, x + 7, -100, 4, '#fff'); line(g, x + 7, -114, x - 7, -100, 4, '#fff'); }
    for (let k = 0; k < 3; k++) ink(g, star(60 + k * 22, -170 + (k % 2) * 10, 9, 4), C.yellow, 2);
  } else {
    ink(g, oval(86, -120, 22, 22), '#fff', 3); fillPath(g, oval(95, -113, 8, 9), INK);
    ink(g, oval(64, -118, 16, 16), '#fff', 3); fillPath(g, oval(70, -113, 6, 7), INK);
    line(g, 108, -104, 112, -84, 2, C.yellow);
  }
  ink(g, rr(58, -146, 58, 10, 3), INK, 3);
  ink(g, rr(66, -184, 42, 40, 4), INK, 3);
  ink(g, rr(66, -156, 42, 8, 0), C.red, 2);
  line(g, 100, -132, 126, -160, 3);
  for (const x of [-40, 0, 36]) line(g, x, -30, x + 8, -6, 4);
}

// ================================================================ WELT
export function tileTex(art, P) {
  return tex(`tile_${P.id}_${art}`, 48, 48, (g, W, H) => {
    if (art === 'groundFill' || art === 'groundTop') {
      g.fillStyle = P.groundFill; g.fillRect(0, 0, W, H);
      const r = seeded(art === 'groundTop' ? 9 : 5);
      g.fillStyle = shade(P.groundFill, -0.18);
      for (let i = 0; i < 5; i++) g.fill(oval(r.range(4, 40), r.range(art === 'groundTop' ? 22 : 4, 40), r.range(3, 7), r.range(2, 5)));
      if (art === 'groundTop') {
        const top = new Path2D(); top.moveTo(0, 0); top.lineTo(W, 0); top.lineTo(W, 14);
        let x = W;
        while (x > 0) { x -= 8; top.quadraticCurveTo(x + 4, r.range(17, 22), Math.max(0, x), 14); }
        top.closePath();
        fillPath(g, top, P.groundTop);
        g.fillStyle = shade(P.groundTop, 0.3); g.fillRect(0, 2, W, 3);
        line(g, -2, 1.5, W + 2, 1.5, 3.5);
      }
    } else if (art === 'block') {
      if (P.crate) {
        ink(g, rr(1.5, 1.5, W - 3, H - 3, 0), P.block, 3);
        line(g, 4, 4, W - 4, H - 4, 3); line(g, W - 4, 4, 4, H - 4, 3);
        line(g, 2, H / 2, W - 2, H / 2, 2, shade(P.block, -0.3));
      } else {
        g.fillStyle = P.block; g.fillRect(0, 0, W, H);
        const m = shade(P.block, -0.35);
        for (let row = 0; row < 3; row++) {
          const y = row * 16, off = row % 2 ? 12 : 0;
          line(g, 0, y, W, y, 2.5, m);
          for (let k = 0; k < 3; k++) line(g, off + k * 24, y, off + k * 24, y + 16, 2.5, m);
          g.fillStyle = shade(P.block, 0.2); g.fillRect(off + 3, y + 3, 8, 3);
        }
      }
    } else if (art === 'platform') {
      ink(g, wobRect(1, 2, W - 2, 16, 5, 13, 0.6), P.platform, 3);
      line(g, 8, 10, 30, 10, 1.5, shade(P.platform, -0.35));
      fillPath(g, oval(5, 7, 4, 4), INK); fillPath(g, oval(W - 9, 7, 4, 4), INK);
    } else if (art === 'ladder') {
      const wood = '#b37538';
      for (const x of [8, 36]) ink(g, rr(x, -2, 6, H + 4, 0), wood, 2.5);
      for (const y of [10, 34]) ink(g, rr(12, y, 26, 5, 0), shade(wood, 0.15), 2.5);
    } else if (art === 'waterTop' || art === 'waterBody') {
      g.fillStyle = alpha(P.water, 0.55);
      if (art === 'waterTop') {
        g.fillRect(0, 8, W, H - 8);
        g.beginPath(); g.moveTo(0, 9); g.quadraticCurveTo(12, 3, 24, 9); g.quadraticCurveTo(36, 15, 48, 9);
        g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.85)'; g.stroke();
      } else {
        g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(255,255,255,.25)'; g.fill(oval(10, 18, 6, 6)); g.fill(oval(30, 32, 4, 4));
      }
    } else if (art === 'spikes') {
      for (let i = 0; i < 3; i++) { const x = i * 16; ink(g, poly([[x + 1, H], [x + 8, H - 26], [x + 15, H]]), '#d9d9d9', 2.5); }
    } else if (art === 'door') {
      const wood = '#734d9e';
      ink(g, rr(2, 0, W - 4, H, 0), wood, 3);
      line(g, 16, 0, 16, H, 2, shade(wood, -0.35)); line(g, 32, 0, 32, H, 2, shade(wood, -0.35));
      ink(g, rr(14, 14, 20, 20, 4), C.yellow, 2.5);
      fillPath(g, oval(21, 18, 6, 6), INK); g.fillStyle = INK; g.fillRect(23, 22, 2, 8);
    } else if (art === 'barrier') {
      g.fillStyle = alpha(C.purple, 0.35); g.fillRect(0, 0, W, H);
      for (const x of [12, 24, 36]) line(g, x, 0, x, H, 3.5, C.yellow);
    }
  }, { theme: true });
}

export function coinTex() {
  return tex('obj_coin', 34, 34, (g, W, H) => { ink(g, wobEllipse(3, 3, W - 6, H - 6, 17, 0.5), C.yellow, 3); paw(g, W / 2, H / 2 + 3, 15, C.orange); });
}
export function starTex() {
  return tex('obj_star', 46, 46, (g, W, H) => {
    const cx = W / 2, cy = H / 2 + 1;
    ink(g, star(cx, cy, 20, 9), C.orange, 3.5);
    fillPath(g, star(cx, cy, 12, 5.5), C.yellow);
    for (const x of [-4, 4]) fillPath(g, oval(cx + x - 1.5, cy - 3, 3, 5), INK);
  });
}
export function starIcon(filled) {
  return tex(`ui_star_${filled}`, 40, 40, (g, W, H) => ink(g, star(W / 2, H / 2 + 1, 17, 7.5), filled ? C.yellow : 'rgba(255,255,255,.35)', 3));
}
export function keyTex() {
  return tex('obj_key', 44, 28, (g) => {
    ink(g, oval(3, 4, 20, 20), C.yellow, 3); fillPath(g, oval(10, 11, 6, 6), INK);
    ink(g, poly([[22, 11], [40, 11], [40, 22], [35, 22], [35, 17], [31, 17], [31, 21], [27, 21], [27, 17], [22, 17]]), C.yellow, 2.5);
  });
}
export function secretTex() {
  return tex('obj_secret', 46, 46, (g, W, H) => {
    const cx = W / 2, cy = H / 2;
    ink(g, star(cx, cy, 19, 15.2, 10, 0), C.purple, 3);
    ink(g, oval(cx - 12, cy - 12, 24, 24), C.yellow, 2.5);
    paw(g, cx, cy + 2, 14, C.purple);
  });
}
export function heartTex(full) {
  return tex(`ui_heart_${full}`, 40, 36, (g) => {
    const p = new Path2D();
    p.moveTo(20, 32); p.bezierCurveTo(10, 26, 3, 20, 4, 12); p.bezierCurveTo(5, 2, 17, 2, 20, 9);
    p.bezierCurveTo(23, 2, 35, 2, 36, 12); p.bezierCurveTo(37, 20, 30, 26, 20, 32); p.closePath();
    ink(g, p, full ? C.red : 'rgba(255,255,255,.3)', 3);
    if (full) fillPath(g, oval(9, 9, 7, 5), 'rgba(255,255,255,.6)');
  });
}
export function checkpointTex(active) {
  return tex(`obj_checkpoint_${active}`, 56, 100, (g, W, H) => {
    ink(g, rr(8, 6, 7, H - 8, 3), C.grey, 2.5);
    ink(g, oval(4, H - 10, 16, 8), shade(C.grey, -0.3), 2.5);
    const y0 = active ? 8 : 52;
    const f = new Path2D(); f.moveTo(15, y0); f.quadraticCurveTo(34, y0 - 6, 52, y0 + 14); f.quadraticCurveTo(34, y0 + 30, 15, y0 + 30); f.closePath();
    ink(g, f, active ? C.green : '#bfbfbf', 3);
    paw(g, 30, y0 + 16, 12, active ? '#fff' : '#8c8c8c');
  });
}
export function exitTex() {
  return tex('obj_exit', 90, 130, (g, W, H) => {
    ink(g, rr(10, 4, 9, H - 8, 4), C.yellow, 3);
    ink(g, wobRect(19, 8, 64, 44, 4, 4, 0.6), '#fff', 3);
    g.fillStyle = INK;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) if ((r + c) % 2 === 0) g.fillRect(21 + c * 12, 10 + r * 13.5, 12, 13.5);
    ink(g, rr(22, 66, 60, 30, 6), C.green, 3);
    g.font = `bold 17px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('ZIEL', 52, 82);
    ink(g, oval(2, H - 12, 26, 10), C.grey, 2.5);
  });
}
export function trampolineTex(squashed) {
  return tex(`obj_trampoline_${squashed}`, 52, 50, (g, W, H) => {
    const top = squashed ? 30 : 16;
    ink(g, rr(4, H - 10, W - 8, 8, 3), C.grey, 2.5);
    g.beginPath(); g.moveTo(W / 2, H - 10);
    for (let i = 1; i <= 5; i++) g.lineTo(i % 2 === 0 ? 14 : W - 14, H - 10 - i * (H - 10 - top - 6) / 5);
    g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
    ink(g, rr(2, top - 6, W - 4, 12, 6), C.pink, 3);
  });
}
export function movingPlatformTex(P) {
  return tex(`obj_mplatform_${P.id}`, 96, 24, (g, W) => {
    ink(g, wobRect(2, 2, W - 4, 18, 6, 23, 0.6), shade(P.platform, -0.1), 3);
    line(g, 8, 7, W - 8, 7, 2, 'rgba(255,255,255,.5)');
    for (const x of [10, 48, 86]) fillPath(g, oval(x - 2.5, 10, 5, 5), INK);
  }, { theme: true });
}

// ---------------------------------------------------------------- Hintergründe
export function skyTex(P) {
  return tex(`bg_sky_${P.id}`, 8, 256, (g, W, H) => {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, P.skyTop); gr.addColorStop(1, P.skyBottom);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }, { scale: 1, theme: true });
}

export function farTex(P) {
  return tex(`bg_far_${P.id}`, 1024, 420, (g, W, H) => {
    const r = seeded(777), col = P.far;
    if (P.style === 'city' || P.style === 'roofs') {
      let x = -10;
      while (x < W) {
        const w = r.range(70, 130), h = r.range(140, 330), y = H - h;
        ink(g, rr(x, y, w, h + 4, 0), col, 3, shade(col, -0.25));
        if (P.style === 'roofs') fillPath(g, poly([[x - 6, y], [x + w / 2, y - 40], [x + w + 6, y]]), shade(col, -0.15));
        g.fillStyle = shade(col, 0.35);
        for (let wy = y + 16; wy < H - 30; wy += 30) for (let wx = x + 12; wx < x + w - 18; wx += 22) if (r() > 0.35) g.fillRect(wx, wy, 10, 14);
        x += w + r.range(4, 22);
      }
    } else if (P.style === 'factory') {
      for (let i = 0; i < 7; i++) {
        const cx = i * 150 + 60, rad = r.range(40, 80), cy = H - r.range(100, 300);
        ink(g, star(cx, cy, rad, rad * 0.8, 10), col, 3, shade(col, -0.3));
        fillPath(g, oval(cx - rad * 0.3, cy - rad * 0.3, rad * 0.6, rad * 0.6), shade(col, -0.2));
      }
      for (let i = 0; i < 4; i++) ink(g, rr(0, i * 90 + 40, W, 18, 0), shade(col, 0.1), 2, shade(col, -0.3));
    } else if (P.style === 'sewer') {
      for (let x = 0; x < W; x += 256) {
        const a = new Path2D(); a.moveTo(x, H); a.lineTo(x, 200); a.quadraticCurveTo(x + 128, 40, x + 256, 200); a.lineTo(x + 256, H); a.closePath();
        ink(g, a, shade(col, -0.25), 8, col);
      }
      g.fillStyle = shade(col, 0.1);
      for (let i = 0; i < 40; i++) g.fillRect(r.range(0, W), r.range(0, H), 26, 12);
    } else {
      for (let i = 0; i < 9; i++) {
        const cx = i * 120 + r.range(0, 40), cy = r.range(60, 260);
        ink(g, wobEllipse(cx - 90, cy - 40, 180, 80, i + 1, 6), col, 3, shade(col, -0.3));
      }
      ink(g, rr(700, 60, 90, H, 0), shade(col, -0.3), 3, shade(col, -0.5));
    }
  }, { scale: 1, theme: true });
}

export function midTex(P) {
  return tex(`bg_mid_${P.id}`, 1024, 260, (g, W, H) => {
    const r = seeded(4242), col = P.mid;
    if (P.style === 'city') {
      const hill = new Path2D(); hill.moveTo(0, H); hill.lineTo(0, 160);
      for (let x = 0; x < W; x += 256) hill.quadraticCurveTo(x + 128, r.range(40, 110), x + 256, 160);
      hill.lineTo(W, H); hill.closePath();
      ink(g, hill, col, 4, shade(col, -0.3));
      for (let i = 0; i < 8; i++) {
        const tx = r.range(20, W - 20);
        ink(g, rr(tx - 4, 150, 8, 40, 0), '#996633', 2.5);
        ink(g, wobEllipse(tx - 24, 104, 48, 52, i + 3, 3), shade(col, -0.15), 3);
      }
    } else if (P.style === 'roofs' || P.style === 'storm') {
      for (let x = 0; x < W;) {
        const w = r.range(90, 160), h = r.range(80, 200);
        ink(g, rr(x, H - h, w, h + 4, 0), col, 3, shade(col, -0.3));
        ink(g, rr(x + w * 0.6, H - h - 30, 18, 32, 0), shade(col, -0.1), 3, shade(col, -0.3));
        x += w;
      }
    } else {
      for (let i = 0; i < 5; i++) {
        const y = 40 + i * 46;
        ink(g, rr(-10, y, W + 20, 20, 10), i % 2 ? shade(col, 0.15) : col, 3, shade(col, -0.35));
        for (let px = 60; px < W; px += r.range(120, 220)) ink(g, rr(px, y - 4, 12, 28, 0), shade(col, -0.15), 2, shade(col, -0.4));
      }
    }
  }, { scale: 1, theme: true });
}

export function cloudTex() {
  return tex('bg_cloud', 200, 100, (g) => {
    const parts = [[50, 60, 34], [90, 44, 40], [135, 58, 32], [100, 68, 30]];
    g.fillStyle = '#ccc';
    for (const [x, y, r] of parts) g.fill(oval(x - r - 1.5, y - r - 1.5, r * 2 + 3, r * 2 + 3));
    g.fillStyle = '#fff';
    for (const [x, y, r] of parts) g.fill(oval(x - r, y - r, r * 2, r * 2));
  }, { scale: 1 });
}

// ---------------------------------------------------------------- Effekte & Bedienelemente
export function burstTex(w, h, fill) {
  return tex(`ui_burst_${w}_${h}_${fill}`, w + 10, h + 10, (g, W, H) => {
    const r = seeded(99), cx = W / 2, cy = H / 2, n = 18, pts = [];
    for (let i = 0; i < n * 2; i++) {
      const a = i / (n * 2) * Math.PI * 2, f = i % 2 === 0 ? 1 : r.range(0.62, 0.75);
      pts.push([cx + Math.cos(a) * w / 2 * f, cy + Math.sin(a) * h / 2 * f]);
    }
    ink(g, poly(pts), fill, 4);
  });
}
export function dustTex() { return tex('fx_dust', 18, 18, (g) => ink(g, wobEllipse(2, 2, 14, 14, 5, 1), 'rgba(255,255,255,.9)', 2)); }
export function sparkleTex() { return tex('fx_sparkle', 22, 22, (g) => ink(g, star(11, 11, 9, 3.5, 4, 0), C.yellow, 2)); }

export function buttonTex(radius, fill, icon) {
  return tex(`ui_btn_${radius | 0}_${icon}_${fill}`, radius * 2 + 12, radius * 2 + 12, (g, W, H) => {
    const cx = W / 2, cy = H / 2, k = radius * 0.42;
    ink(g, wobEllipse(cx - radius, cy - radius, radius * 2, radius * 2, 3, 0.8, 20), alpha(fill, 0.78), 5);
    if (icon === 'left' || icon === 'right') {
      const d = icon === 'left' ? -1 : 1;
      ink(g, poly([[cx + d * k, cy], [cx - d * k * 0.6, cy - k], [cx - d * k * 0.6, cy + k]]), '#fff', 4);
    } else if (icon === 'jump') {
      ink(g, poly([[cx, cy - k * 1.1], [cx + k, cy + k * 0.1], [cx + k * 0.4, cy + k * 0.1], [cx + k * 0.4, cy + k], [cx - k * 0.4, cy + k], [cx - k * 0.4, cy + k * 0.1], [cx - k, cy + k * 0.1]]), '#fff', 4);
    } else if (icon === 'action') {
      paw(g, cx, cy + k * 0.2, k * 2.1, '#fff');
    } else if (icon === 'special') {
      ink(g, star(cx, cy, k * 1.15, k * 0.5), '#fff', 4);
    } else if (icon === 'pause') {
      for (const dx of [-k * 0.45, k * 0.45]) ink(g, rr(cx + dx - k * 0.22, cy - k * 0.8, k * 0.44, k * 1.6, 3), '#fff', 3);
    }
  });
}

export function softCircle(radius, color) {
  return tex(`fx_soft_${radius}_${color}`, radius * 2, radius * 2, (g, W) => {
    const gr = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, radius);
    gr.addColorStop(0, alpha(color, 1)); gr.addColorStop(1, alpha(color, 0));
    g.fillStyle = gr; g.fillRect(0, 0, W, W);
  }, { scale: 1 });
}

/** Kleine Leinwand mit einer Grafik, z. B. für Menüs (DOM). */
export function toCanvas(t, scale = 1) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(t.w * scale * 2); c.height = Math.ceil(t.h * scale * 2);
  c.style.width = `${t.w * scale}px`; c.style.height = `${t.h * scale}px`;
  c.getContext('2d').drawImage(t.img, 0, 0, c.width, c.height);
  return c;
}
