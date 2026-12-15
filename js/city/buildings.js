// Gebäude aus OpenStreetMap-Grundrissen: Wände mit maßstabsgetreuen Fenster-Fassaden, Dächer nach roof:shape.
// Alles wird je Stadtviertel und Material zu wenigen Meshes zusammengefasst (schnell auf dem iPad).
import * as THREE from '../three/three.module.js';

const BAY = 3.4, FLOOR = 3.3;          // Fensterachse / Geschoßhöhe in Metern
const SCALE = { baroque: [6.2, 5.3] };   // Stift: breitere Achsen, höhere Geschoße
const TEX_BAYS = 4, TEX_FLOORS = 4;    // die Textur zeigt 4 × 4 Fenster
const CELL = 400;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function speckle(g, w, h, n, a) {
  for (let i = 0; i < n; i++) { const v = Math.random() - 0.5; g.fillStyle = v > 0 ? `rgba(255,255,255,${v * a})` : `rgba(0,0,0,${-v * a})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
}

/** Fassaden-Textur: style 'old' (Altstadt), 'modern', 'church', 'plain'. lit = Nachtfenster (Leuchtkarte). */
function facade(style, lit) {
  return canvasTex(256, 256, (g, w, h) => {
    const bw = w / TEX_BAYS, fh = h / TEX_FLOORS;
    g.fillStyle = lit ? '#000' : '#ffffff'; g.fillRect(0, 0, w, h);
    if (!lit) speckle(g, w, h, 1800, style === 'plain' ? 0.12 : 0.07);
    if (style === 'plain') return;
    if (style === 'baroque') { // Stift: Lisenen, hohe Fenster mit Verdachung, gequaderter Sockel, Gurtgesimse
      for (let f = 0; f < TEX_FLOORS; f++) {
        const y0 = h - (f + 1) * fh;
        if (!lit) {
          if (f === 0) { g.fillStyle = 'rgba(0,0,0,0.10)'; for (let y = y0 + 8; y < y0 + fh; y += 14) g.fillRect(0, y, w, 2); }
          g.fillStyle = '#fffaf0'; g.fillRect(0, y0 + 1, w, 6); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, y0 + 7, w, 2);
          for (let b = 0; b <= TEX_BAYS; b += 2) { g.fillStyle = '#fbf3df'; g.fillRect(b * bw - 6, y0, 12, fh); g.fillStyle = 'rgba(0,0,0,0.07)'; g.fillRect(b * bw + 5, y0, 2, fh); }
        }
        for (let b = 0; b < TEX_BAYS; b++) {
          const x0 = b * bw, ww = bw * 0.38, wx = x0 + (bw - ww) / 2, wy = y0 + fh * 0.2, wh = fh * (f === 0 ? 0.48 : 0.62);
          if (lit) { if (Math.random() < 0.35) { g.fillStyle = '#ffd99a'; g.fillRect(wx + 2, wy + 2, ww - 4, wh - 4); } continue; }
          g.fillStyle = '#fffaf0'; g.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);                 // Fasche
          g.beginPath(); g.moveTo(wx - 9, wy - 6); g.lineTo(wx + ww / 2, wy - 18); g.lineTo(wx + ww + 9, wy - 6); g.closePath(); g.fill(); // Dreiecksgiebel
          g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(wx - 8, wy + wh + 5, ww + 16, 3);
          g.fillStyle = '#2e3a46'; g.fillRect(wx, wy, ww, wh);
          g.fillStyle = 'rgba(170,200,230,0.22)'; g.fillRect(wx + 2, wy + 2, ww * 0.4, wh - 4);
          g.fillStyle = '#fffaf0'; g.fillRect(wx + ww / 2 - 1.5, wy, 3, wh); g.fillRect(wx, wy + wh * 0.33, ww, 2); g.fillRect(wx, wy + wh * 0.66, ww, 2);
        }
      }
      return;
    }
    for (let f = 0; f < TEX_FLOORS; f++) {
      const y0 = h - (f + 1) * fh; // Geschoß 0 = unten im Bild (= unten an der Wand)
      if (!lit && style === 'old') { g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(0, y0 + fh - 5, w, 3); g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(0, y0 + fh - 8, w, 3); }
      if (!lit && f === 0 && style !== 'church') { // Sockelzone (0,9 m) etwas dunkler, mit Kante
        const sh = fh * 0.27; g.fillStyle = 'rgba(70,60,50,0.28)'; g.fillRect(0, y0 + fh - sh, w, sh);
        g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, y0 + fh - sh - 3, w, 3);
        speckle(g, w, sh, 300, 0.12);
      }
      for (let b = 0; b < TEX_BAYS; b++) {
        const x0 = b * bw;
        if (style === 'church') {
          if (f === 0 && b !== 1) continue;
          const ww = bw * 0.34, wx = x0 + (bw - ww) / 2, wy = y0 + fh * 0.12, wh = fh * 0.8;
          if (lit) { if (Math.random() < 0.3) { g.fillStyle = '#ffd99a'; g.fillRect(wx, wy + ww / 2, ww, wh - ww / 2); } continue; }
          g.fillStyle = '#2d3540'; g.beginPath(); g.moveTo(wx, wy + wh); g.lineTo(wx, wy + ww / 2); g.arc(wx + ww / 2, wy + ww / 2, ww / 2, Math.PI, 0); g.lineTo(wx + ww, wy + wh); g.fill();
          g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2; g.stroke();
          continue;
        }
        if (f === 0) { // Erdgeschoß: Sockel 0,9 m, Fenster darüber; Eingangstür beginnt am Boden
          const door = b === 1;
          const ww = door ? bw * 0.36 : bw * 0.56, wx = x0 + (bw - ww) / 2, wy = y0 + fh * (door ? 0.2 : 0.2), wh = fh * (door ? 0.8 : 0.5);
          if (!lit && !door) { g.fillStyle = 'rgba(0,0,0,0.05)'; g.fillRect(x0, y0 + fh * 0.75, bw, 2); }
          if (lit) { if (!door && Math.random() < 0.6) { g.fillStyle = '#ffe2a8'; g.fillRect(wx, wy, ww, wh); } continue; }
          g.fillStyle = door ? '#5b3d27' : '#33414d'; g.fillRect(wx, wy, ww, wh);
          if (!door) { g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(wx + 3, wy + 3, ww * 0.3, wh - 6); }
          g.fillStyle = style === 'old' ? '#e9e2d4' : '#d0d3d6'; g.fillRect(wx - 3, wy - 4, ww + 6, 4);
          continue;
        }
        const ww = bw * (style === 'old' ? 0.42 : 0.5), wh = fh * (style === 'old' ? 0.52 : 0.48), wx = x0 + (bw - ww) / 2, wy = y0 + fh * 0.24;
        if (lit) { const r = Math.random(); if (r < 0.5) { g.fillStyle = r < 0.25 ? '#ffd08a' : '#fff0c8'; g.fillRect(wx + 2, wy + 2, ww - 4, wh - 4); } continue; }
        if (style === 'old') { // Faschen-Umrahmung, Sohlbank, Verdachung
          g.fillStyle = '#f4efe4'; g.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
          g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(wx - 7, wy + wh + 5, ww + 14, 4);
          g.fillStyle = '#f4efe4'; g.fillRect(wx - 8, wy - 10, ww + 16, 5);
        } else { g.fillStyle = '#9aa1a8'; g.fillRect(wx - 2, wy + wh, ww + 4, 3); }
        g.fillStyle = '#2f3b47'; g.fillRect(wx, wy, ww, wh);
        g.fillStyle = 'rgba(160,200,230,0.25)'; g.fillRect(wx + 2, wy + 2, ww * 0.4, wh - 4);
        g.fillStyle = style === 'old' ? '#f4efe4' : '#e8eaec';
        g.fillRect(wx + ww / 2 - 1.5, wy, 3, wh); if (style === 'old') g.fillRect(wx, wy + wh * 0.38, ww, 3);
      }
    }
  });
}

const tileTex = () => canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 8) {
    g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, y, w, 2);
    for (let x = (y / 8) % 2 ? 5 : 0; x < w; x += 10) { g.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.12})`; g.fillRect(x, y + 2, 9, 6); }
  }
});

const PASTEL = ['#f3e1b3', '#f6d6c8', '#dce8cc', '#f1ecd8', '#ead2a8', '#d3e2ec', '#f2cba4', '#ebe6f0', '#f7efc6', '#e6c5a6', '#f4f0ea', '#e8dcc8'];
const MODERN = ['#f2f2ee', '#e6e4de', '#ded9cf', '#f0e9d8', '#d9dde0', '#ece3d3'];
const TILE = [0x9a3a26, 0x8a3324, 0xa8492f, 0x7d2e22, 0x94402c];
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };

function parseColor(c, fallback) {
  try { const col = new THREE.Color(); col.setStyle(c); return col; } catch { return new THREE.Color(fallback); }
}

function signedArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const [x1, z1] = p[i], [x2, z2] = p[(i + 1) % p.length]; a += x1 * z2 - x2 * z1; } return a / 2; }

// Minimal umschließendes Rechteck (über alle Kantenrichtungen)
function obb(p) {
  let best = null;
  for (let i = 0; i < p.length; i++) {
    const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length];
    const l = Math.hypot(bx - ax, bz - az); if (l < 0.5) continue;
    const ux = (bx - ax) / l, uz = (bz - az) / l;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, z] of p) { const a = x * ux + z * uz, b = -x * uz + z * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const area = (a1 - a0) * (b1 - b0);
    if (!best || area < best.area) best = { area, ux, uz, a0, a1, b0, b1 };
  }
  return best;
}

class Buf {
  constructor(uv = true) { this.pos = []; this.nor = []; this.col = []; this.uv = uv ? [] : null; }
  tri(a, b, c, color, uva, uvb, uvc) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
    for (const v of [a, b, c]) { this.pos.push(...v); this.nor.push(...n); this.col.push(color.r, color.g, color.b); }
    if (this.uv) this.uv.push(...(uva || [0, 0]), ...(uvb || [0, 0]), ...(uvc || [0, 0]));
  }
  geometry() {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}

/**
 * Baut alle Gebäude. Rückgabe: { group, colliders, roofColorUpdate(season), materials }
 */
export function buildBuildings(list, height) {
  const mats = {
    old: new THREE.MeshStandardMaterial({ vertexColors: true, map: facade('old', false), emissiveMap: facade('old', true), emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.9 }),
    modern: new THREE.MeshStandardMaterial({ vertexColors: true, map: facade('modern', false), emissiveMap: facade('modern', true), emissive: 0xffe2b0, emissiveIntensity: 0, roughness: 0.85 }),
    baroque: new THREE.MeshStandardMaterial({ vertexColors: true, map: facade('baroque', false), emissiveMap: facade('baroque', true), emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.9 }),
    church: new THREE.MeshStandardMaterial({ vertexColors: true, map: facade('church', false), emissiveMap: facade('church', true), emissive: 0xffd28a, emissiveIntensity: 0, roughness: 0.95 }),
    plain: new THREE.MeshStandardMaterial({ vertexColors: true, map: facade('plain', false), roughness: 0.95 }),
    roof: new THREE.MeshStandardMaterial({ vertexColors: true, map: tileTex(), roughness: 0.8 }),
    flat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
  };
  const chunks = new Map();
  const chunk = (x, z) => { const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; if (!chunks.has(k)) chunks.set(k, { old: new Buf(), modern: new Buf(), baroque: new Buf(), church: new Buf(), plain: new Buf(), roof: new Buf(), flat: new Buf(false), roofCols: [] }); return chunks.get(k); };
  const colliders = [];

  for (const b of list) {
    let outer = b.p.slice();
    if (outer.length < 3) continue;
    if (signedArea(outer) > 0) outer.reverse();
    const holes = (b.holes || []).map((h) => { const r = h.slice(); if (signedArea(r) < 0) r.reverse(); return r; });
    const n = outer.length;
    let cx = 0, cz = 0; for (const [x, z] of outer) { cx += x; cz += z; } cx /= n; cz /= n;
    let lo = Infinity, hi = -Infinity;
    for (const [x, z] of outer) { const y = height(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    const ground = hi - lo < 6 ? hi : (lo + hi) / 2;
    const r = hash(`${cx.toFixed(1)}${cz.toFixed(1)}`);
    const kind = b.k, tall = b.h > 25;
    const isChurch = kind === 'church' || kind === 'chapel' || (kind === 'part' && Math.hypot(cx + 10, cz - 15) < 40) || /kapelle|kirche/i.test(b.name || '');
    const plainKind = ['garage', 'garages', 'carport', 'shed', 'roof', 'service', 'barn'].includes(kind) || b.h < 4;
    const isStift = !isChurch && (kind === 'monastery' || (kind === 'part' && Math.hypot(cx - 45, cz - 20) < 110));
    const style = isChurch ? 'church' : isStift ? 'baroque' : plainKind ? 'plain' : (b.old || kind === 'monastery' || kind === 'part' || kind === 'public') ? 'old' : 'modern';
    // Farben
    let wall;
    if (b.c) wall = parseColor(b.c, 0xf1ecd8);
    else if (isChurch) wall = new THREE.Color(0xe9e4d8);
    else if (isStift) wall = new THREE.Color(0xf0dca6);
    else if (plainKind) wall = new THREE.Color(0xc9c6bf);
    else wall = new THREE.Color(style === 'old' ? PASTEL[(r * PASTEL.length) | 0] : MODERN[(r * MODERN.length) | 0]);
    let roofCol;
    if (b.rc) roofCol = parseColor(b.rc, 0x8a3324);
    else if (isStift) roofCol = new THREE.Color(0x707a7e);
    else if (isChurch) roofCol = new THREE.Color(0x5d6468);
    else if (style === 'old') roofCol = new THREE.Color(TILE[(r * 7 * TILE.length | 0) % TILE.length]);
    else roofCol = new THREE.Color(r < 0.55 ? TILE[(r * 13 * TILE.length | 0) % TILE.length] : 0x5b6066);
    // Höhen
    let shape = b.roof || null;
    if (shape === 'auto') shape = plainKind ? null : (style === 'old' || kind === 'house' || kind === 'detached' || r < 0.7) ? 'auto' : null;
    const box = obb(outer);
    const rect = box ? Math.abs(signedArea(outer)) / box.area : 0;
    const L = box ? box.a1 - box.a0 : 0, S = box ? box.b1 - box.b0 : 0;
    const pyramid = shape === 'pyramidal' || shape === 'dome' || shape === 'onion' || shape === 'cone';
    const pitched = !pyramid && shape && shape !== 'flat' && shape !== 'skillion' && box && rect > 0.78 && Math.min(L, S) < 26;
    let roofH = 0;
    if (pyramid) roofH = b.rh || Math.min(18, Math.max(L, S) * 0.7);
    else if (pitched) roofH = b.rh || Math.min(8, Math.min(L, S) * 0.42);
    const base = ground + (b.min || 0);
    const wallTop = ground + Math.max(b.min ? b.min + 2.5 : 2.5, b.h - (b.rh && (pitched || pyramid) ? b.rh : 0));
    const bottom = b.min ? base : lo - 1.2;
    const C = chunk(cx, cz);
    const walls = C[b.open ? 'plain' : style];
    // Wände (außen + Innenhöfe)
    if (!b.open) for (const ringPts of [outer, ...holes]) {
      let u = r * 7;
      for (let i = 0; i < ringPts.length; i++) {
        const [ax, az] = ringPts[i], [bx, bz] = ringPts[(i + 1) % ringPts.length];
        const len = Math.hypot(bx - ax, bz - az); if (len < 0.05) continue;
        const [bay, fl] = SCALE[style] || [BAY, FLOOR];
        const u0 = u / (bay * TEX_BAYS), u1 = (u + len) / (bay * TEX_BAYS);
        // Geschoße ab dem Gelände an dieser Wand zählen: unten immer Sockel, nie Fenster im/aus dem Boden
        const eg = b.min ? base : Math.min(Math.max(height(ax, az), height(bx, bz)), wallTop - 2.5);
        const vS = 0.002, v1 = (wallTop - eg) / (fl * TEX_FLOORS);
        const A0 = [ax, bottom, az], B0 = [bx, bottom, bz], Ag = [ax, eg, az], Bg = [bx, eg, bz], A1 = [ax, wallTop, az], B1 = [bx, wallTop, bz];
        if (eg > bottom + 0.01) { walls.tri(A0, B0, Bg, wall, [u0, vS], [u1, vS], [u1, vS]); walls.tri(A0, Bg, Ag, wall, [u0, vS], [u1, vS], [u0, vS]); }
        walls.tri(Ag, Bg, B1, wall, [u0, 0], [u1, 0], [u1, v1]);
        walls.tri(Ag, B1, A1, wall, [u0, 0], [u1, v1], [u0, v1]);
        u += len;
      }
    } else { // offenes Dach (Carport, Bahnsteigdach): nur Stützen
      for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 4))) {
        const [x, z] = outer[i];
        const s = 0.15;
        C.plain.tri([x - s, lo - 0.5, z], [x + s, lo - 0.5, z], [x + s, wallTop, z], wall); C.plain.tri([x - s, lo - 0.5, z], [x + s, wallTop, z], [x - s, wallTop, z], wall);
      }
    }
    // Dach
    const roofStart = C.roof.col.length;
    const flatStart = C.flat.col.length;
    if (pitched) {
      const o = 0.35, { ux, uz } = box;
      const a0 = box.a0 - o, a1 = box.a1 + o, b0 = box.b0 - o, b1 = box.b1 + o;
      const P = (a, bb, y) => [a * ux - bb * uz, y, a * uz + bb * ux];
      const longA = (a1 - a0) >= (b1 - b0);
      const gable = shape === 'gabled' || (shape === 'auto' && Math.max(L, S) / Math.max(1, Math.min(L, S)) > 1.7 && style === 'old');
      const yT = wallTop + roofH, y0 = wallTop - 0.15;
      // Koordinaten so drehen, dass der First entlang „a“ läuft
      const Q = longA ? P : (a, bb, y) => P(bb, a, y);
      const [A0, A1, B0, B1] = longA ? [a0, a1, b0, b1] : [b0, b1, a0, a1];
      const mid = (B0 + B1) / 2, half = (A1 - A0) / 2, inset = gable ? 0 : Math.min(half, (B1 - B0) / 2);
      const r0 = A0 + inset, r1 = A1 - inset;
      const p00 = Q(A0, B0, y0), p10 = Q(A1, B0, y0), p11 = Q(A1, B1, y0), p01 = Q(A0, B1, y0);
      const q0 = Q(r0, mid, yT), q1 = Q(r1, mid, yT);
      const sl = Math.hypot((B1 - B0) / 2, roofH) / 2;
      const uvq = (aa) => [(aa - A0) / 2, sl];
      const tris = [];
      tris.push([p00, q1, p10, [0, 0], uvq(r1), [(A1 - A0) / 2, 0]], [p00, q0, q1, [0, 0], uvq(r0), uvq(r1)]);
      tris.push([p11, q0, p01, [(A1 - A0) / 2, 0], uvq(r0), [0, 0]], [p11, q1, q0, [(A1 - A0) / 2, 0], uvq(r1), uvq(r0)]);
      if (gable) { // Giebeldreiecke in Wandfarbe
        const g0 = Q(A0 + o, B0 + o, y0), g1 = Q(A0 + o, B1 - o, y0), g2 = Q(A0 + o, mid, yT - 0.1);
        const h0 = Q(A1 - o, B0 + o, y0), h1 = Q(A1 - o, B1 - o, y0), h2 = Q(A1 - o, mid, yT - 0.1);
        C.plain.tri(g0, g2, g1, wall); C.plain.tri(g0, g1, g2, wall);
        C.plain.tri(h0, h1, h2, wall); C.plain.tri(h0, h2, h1, wall);
      } else {
        tris.push([p00, p01, q0, [0, 0], [(B1 - B0) / 2, 0], [(B1 - B0) / 4, sl]]);
        tris.push([p10, q1, p11, [0, 0], [(B1 - B0) / 4, sl], [(B1 - B0) / 2, 0]]);
      }
      for (const [a, bb, c, ua, ub, uc] of tris) {
        // nach oben zeigen lassen
        const e1 = [bb[0] - a[0], bb[1] - a[1], bb[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const ny = e1[2] * e2[0] - e1[0] * e2[2];
        if (ny >= 0) C.roof.tri(a, bb, c, roofCol, ua, ub, uc); else C.roof.tri(a, c, bb, roofCol, ua, uc, ub);
      }
    } else if (pyramid) {
      const apex = [cx, wallTop + roofH, cz];
      for (let i = 0; i < n; i++) {
        const [ax, az] = outer[i], [bx, bz] = outer[(i + 1) % n];
        C.roof.tri([bx, wallTop, bz], [ax, wallTop, az], apex, roofCol, [0, 0], [1, 0], [0.5, roofH / 2]);
      }
    } else if (!b.open && b.roof !== 'flat' && (style === 'old' || style === 'baroque' || style === 'church') && Math.abs(signedArea(outer)) > 60) {
      // Steildach entlang aller Wände (auch für verwinkelte Altstadthäuser und Höfe): Dachflächen steigen von jeder Wand nach innen an
      const depth = style === 'baroque' ? 7.5 : 6, rh2 = style === 'baroque' ? 6.5 : 5;
      const yT = wallTop + rh2;
      roofH = rh2;
      for (const ringPts of [outer, ...holes]) {
        const m = ringPts.length;
        const off = [];
        for (let i = 0; i < m; i++) {
          const [ax, az] = ringPts[i], [bx, bz] = ringPts[(i + 1) % m];
          const L2 = Math.hypot(bx - ax, bz - az) || 1, nx = (bz - az) / L2, nz = -(bx - ax) / L2; // nach innen (zur Baumasse)
          off.push([ax + nx * depth, az + nz * depth, bx + nx * depth, bz + nz * depth]);
        }
        for (let i = 0; i < m; i++) {
          const [ax, az] = ringPts[i], [bx, bz] = ringPts[(i + 1) % m], o = off[i];
          const A = [ax, wallTop - 0.1, az], Bp = [bx, wallTop - 0.1, bz], A2 = [o[0], yT, o[1]], B2 = [o[2], yT, o[3]];
          const up = (p, q, r2, ua, ub, uc) => { const e1 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], e2 = [r2[0] - p[0], r2[1] - p[1], r2[2] - p[2]]; if (e1[2] * e2[0] - e1[0] * e2[2] >= 0) C.roof.tri(p, q, r2, roofCol, ua, ub, uc); else C.roof.tri(p, r2, q, roofCol, ua, uc, ub); };
          const L2 = Math.hypot(bx - ax, bz - az) / 2;
          up(A, Bp, B2, [0, 0], [L2, 0], [L2, 4]); up(A, B2, A2, [0, 0], [L2, 4], [0, 4]);
          const p = off[(i + m - 1) % m]; // Ecke schließen
          up(A, [p[2], yT, p[3]], A2, [0, 0], [1, 4], [0, 4]);
        }
      }
      // Rest der Dachfläche (tiefe Gebäude): flach auf Firsthöhe
      const contour = outer.map(([x, z]) => new THREE.Vector2(x, z));
      const hs = holes.map((h) => h.map(([x, z]) => new THREE.Vector2(x, z)));
      let faces = [];
      try { faces = THREE.ShapeUtils.triangulateShape(contour, hs); } catch { faces = []; }
      const all = [...contour, ...hs.flat()];
      for (const [i0, i1, i2] of faces) {
        const a = [all[i0].x, yT - 0.15, all[i0].y], bb = [all[i1].x, yT - 0.15, all[i1].y], c = [all[i2].x, yT - 0.15, all[i2].y];
        const ny = (bb[2] - a[2]) * (c[0] - a[0]) - (bb[0] - a[0]) * (c[2] - a[2]);
        if (ny >= 0) C.flat.tri(a, bb, c, roofCol); else C.flat.tri(a, c, bb, roofCol);
      }
    } else {
      // Flachdach (mit Innenhöfen)
      const contour = outer.map(([x, z]) => new THREE.Vector2(x, z));
      const hs = holes.map((h) => h.map(([x, z]) => new THREE.Vector2(x, z)));
      let faces = [];
      try { faces = THREE.ShapeUtils.triangulateShape(contour, hs); } catch { faces = []; }
      const all = [...contour, ...hs.flat()];
      const fc = b.open ? roofCol : roofCol.clone().lerp(new THREE.Color(0x8a8d90), b.rc ? 0 : 0.6);
      for (const [i0, i1, i2] of faces) {
        const a = [all[i0].x, wallTop, all[i0].y], bb = [all[i1].x, wallTop, all[i1].y], c = [all[i2].x, wallTop, all[i2].y];
        const e1 = [bb[0] - a[0], 0, bb[2] - a[2]], e2 = [c[0] - a[0], 0, c[2] - a[2]];
        const ny = e1[2] * e2[0] - e1[0] * e2[2];
        if (ny >= 0) C.flat.tri(a, bb, c, fc); else C.flat.tri(a, c, bb, fc);
      }
    }
    C.roofCols.push({ buf: 'roof', from: roofStart, to: C.roof.col.length, color: roofCol });
    C.roofCols.push({ buf: 'flat', from: flatStart, to: C.flat.col.length, color: null });
    // Kollision
    if (!b.open && !(b.min > 2)) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const [x, z] of outer) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      colliders.push({ type: 'poly', poly: outer, holes, x0, x1, z0, z1, x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2, top: wallTop + roofH, name: b.name });
    }
  }
  // Meshes erzeugen
  const group = new THREE.Group();
  const roofMeshes = [];
  for (const C of chunks.values()) {
    for (const key of ['old', 'modern', 'baroque', 'church', 'plain', 'roof', 'flat']) {
      const g = C[key].geometry();
      if (!g) continue;
      const m = new THREE.Mesh(g, mats[key]);
      m.castShadow = true; m.receiveShadow = true;
      group.add(m);
      if (key === 'roof' || key === 'flat') roofMeshes.push({ mesh: m, key, C, base: g.attributes.color.array.slice() });
    }
  }
  /** Schnee auf den Dächern im Winter */
  const setSeason = (season) => {
    const snow = new THREE.Color(0xf3f6f9);
    for (const rm of roofMeshes) {
      const arr = rm.mesh.geometry.attributes.color.array;
      for (let i = 0; i < arr.length; i += 3) {
        // steile Turmdächer behalten ihre Farbe besser
        const k = season === 'winter' ? 0.85 : 0;
        arr[i] = rm.base[i] * (1 - k) + snow.r * k; arr[i + 1] = rm.base[i + 1] * (1 - k) + snow.g * k; arr[i + 2] = rm.base[i + 2] * (1 - k) + snow.b * k;
      }
      rm.mesh.geometry.attributes.color.needsUpdate = true;
    }
  };
  return { group, colliders, setSeason, lightMats: [mats.old, mats.modern, mats.baroque, mats.church] };
}

/** Punkt-in-Polygon */
export function inPoly(x, z, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[j], [bx, bz] = poly[i];
    if ((bz > z) !== (az > z) && x < (ax - bx) * (z - bz) / (az - bz) + bx) c = !c;
  }
  return c;
}
export function distPolyEdge(x, z, poly) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[j], [bx, bz] = poly[i];
    const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
    const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0;
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
