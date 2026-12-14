// Prozedurale Texturen (Canvas → Three.js), damit Kacheln und Gebäude realistischer wirken.
import * as THREE from '../three/three.module.js';
import { seeded } from '../art.js';

const cache = new Map();

function make(key, size, draw, repeat = [1, 1]) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

function noise(g, s, base, amt, n, seed, size = [1, 3]) {
  const r = seeded(seed);
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    const v = (r() - 0.5) * amt;
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    const w = r.range(size[0], size[1]);
    g.fillRect(r() * s, r() * s, w, w);
  }
}

export const tex = {
  grass: () => make('grass', 128, (g, s) => {
    noise(g, s, '#5a9a3a', 0.35, 1400, 3);
    const r = seeded(4);
    for (let i = 0; i < 260; i++) { g.strokeStyle = r() > 0.5 ? '#7cc04e' : '#3f7a28'; g.lineWidth = 1.5; g.beginPath(); const x = r() * s, y = r() * s; g.moveTo(x, y); g.lineTo(x + r.range(-2, 2), y - r.range(3, 7)); g.stroke(); }
  }),
  dirt: () => make('dirt', 128, (g, s) => {
    noise(g, s, '#7a5536', 0.35, 1600, 5, [1, 4]);
    const r = seeded(6);
    for (let i = 0; i < 18; i++) { g.fillStyle = 'rgba(160,150,140,.8)'; g.beginPath(); g.ellipse(r() * s, r() * s, r.range(2, 5), r.range(2, 4), r() * 3, 0, 7); g.fill(); }
  }),
  brick: (base = '#a85440') => make('brick' + base, 128, (g, s) => {
    g.fillStyle = '#b8ad9e'; g.fillRect(0, 0, s, s);
    const r = seeded(7);
    for (let row = 0; row < 8; row++) {
      const off = row % 2 ? 16 : 0;
      for (let x = -32; x < s; x += 32) {
        const l = r.range(-0.12, 0.12);
        g.fillStyle = base; g.globalAlpha = 1; g.fillRect(x + off + 1.5, row * 16 + 1.5, 29, 13);
        g.fillStyle = l > 0 ? `rgba(255,255,255,${l})` : `rgba(0,0,0,${-l})`; g.fillRect(x + off + 1.5, row * 16 + 1.5, 29, 13);
      }
    }
    noise(g, 0, '#000', 0, 0, 1);
    const n = seeded(8);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${n() * 0.12})`; g.fillRect(n() * s, n() * s, 1.5, 1.5); }
  }),
  stone: (base = '#9b9a94') => make('stone' + base, 128, (g, s) => {
    g.fillStyle = '#6f6d68'; g.fillRect(0, 0, s, s);
    const r = seeded(9);
    for (let row = 0; row < 4; row++) for (let x = -64; x < s; x += 64) {
      const off = row % 2 ? 32 : 0, l = r.range(-0.15, 0.15);
      g.fillStyle = base; g.fillRect(x + off + 2, row * 32 + 2, 60, 28);
      g.fillStyle = l > 0 ? `rgba(255,255,255,${l})` : `rgba(0,0,0,${-l})`; g.fillRect(x + off + 2, row * 32 + 2, 60, 28);
    }
    const n = seeded(10);
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${n() * 0.15})`; g.fillRect(n() * s, n() * s, 1.5, 1.5); }
  }),
  wood: () => make('wood', 128, (g, s) => {
    g.fillStyle = '#9c6b3c'; g.fillRect(0, 0, s, s);
    const r = seeded(11);
    for (let y = 0; y < s; y += 32) {
      g.fillStyle = `rgba(0,0,0,${r.range(0, 0.15)})`; g.fillRect(0, y, s, 31);
      g.fillStyle = 'rgba(40,20,5,.7)'; g.fillRect(0, y + 30, s, 2);
      for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(60,30,10,.35)'; g.beginPath(); const yy = y + r.range(4, 28); g.moveTo(0, yy); g.bezierCurveTo(40, yy + r.range(-3, 3), 90, yy + r.range(-3, 3), s, yy); g.stroke(); }
    }
  }),
  metal: () => make('metal', 128, (g, s) => {
    noise(g, s, '#8e959e', 0.25, 1200, 12, [1, 2]);
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.strokeRect(2, 2, s - 4, s - 4);
    g.fillStyle = 'rgba(40,40,40,.8)';
    for (const [x, y] of [[10, 10], [s - 10, 10], [10, s - 10], [s - 10, s - 10]]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
  }),
  crate: () => make('crate', 128, (g, s) => {
    g.fillStyle = '#b07d3f'; g.fillRect(0, 0, s, s);
    const r = seeded(13);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.12})`; g.fillRect(r() * s, r() * s, r.range(2, 12), 1.5); }
    g.strokeStyle = '#6a4520'; g.lineWidth = 12; g.strokeRect(6, 6, s - 12, s - 12);
    g.lineWidth = 10; g.beginPath(); g.moveTo(10, 10); g.lineTo(s - 10, s - 10); g.stroke();
  }),
  roof: () => make('roof', 128, (g, s) => {
    g.fillStyle = '#7a2f22'; g.fillRect(0, 0, s, s);
    const r = seeded(14);
    for (let row = 0; row < 8; row++) for (let x = -16; x < s; x += 16) {
      const off = row % 2 ? 8 : 0;
      g.fillStyle = `hsl(${r.range(5, 14)},55%,${r.range(32, 42)}%)`;
      g.beginPath(); g.ellipse(x + off + 8, row * 16 + 12, 7.5, 9, 0, 0, Math.PI); g.fill();
    }
  }),
  copper: () => make('copper', 128, (g, s) => {
    noise(g, s, '#5aa58a', 0.3, 1400, 15, [1, 5]);
    g.strokeStyle = 'rgba(30,70,55,.5)';
    for (let x = 0; x < s; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, s); g.stroke(); }
  }),
  /** Barocke Fassade (hell, mit Fensterreihen) – für das Stift. */
  facade: (wall = '#efe3c7', windows = 4, floors = 3) => make(`facade_${wall}_${windows}_${floors}`, 256, (g, s) => {
    g.fillStyle = wall; g.fillRect(0, 0, s, s);
    const r = seeded(16);
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(120,100,60,${r() * 0.06})`; g.fillRect(r() * s, r() * s, 2, 2); }
    const fw = s / windows, fh = s / floors;
    g.fillStyle = 'rgba(255,255,255,.55)';
    for (let f = 0; f <= floors; f++) g.fillRect(0, f * fh - 3, s, 5);
    for (let f = 0; f < floors; f++) for (let w = 0; w < windows; w++) {
      const x = w * fw + fw * 0.3, y = f * fh + fh * 0.22, ww = fw * 0.4, hh = fh * 0.58;
      g.fillStyle = '#fff8e6'; g.fillRect(x - 4, y - 6, ww + 8, hh + 10);
      g.fillStyle = '#2c3a4a'; g.fillRect(x, y, ww, hh);
      g.fillStyle = 'rgba(160,200,230,.35)'; g.fillRect(x + 2, y + 2, ww / 2 - 3, hh - 4);
      g.fillStyle = '#fff8e6'; g.fillRect(x + ww / 2 - 1.5, y, 3, hh); g.fillRect(x, y + hh * 0.45, ww, 3);
    }
  }),
  /** Bunte Bürgerhaus-Fassade */
  house: (wall) => make('house_' + wall, 128, (g, s) => {
    g.fillStyle = wall; g.fillRect(0, 0, s, s);
    const r = seeded(17);
    for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.05})`; g.fillRect(r() * s, r() * s, 2, 2); }
    for (let f = 0; f < 2; f++) for (let w = 0; w < 2; w++) {
      const x = 16 + w * 64, y = 14 + f * 62;
      g.fillStyle = '#ffffff'; g.fillRect(x - 3, y - 3, 38, 46);
      g.fillStyle = '#34495e'; g.fillRect(x, y, 32, 40);
      g.fillStyle = '#fff'; g.fillRect(x + 15, y, 2, 40); g.fillRect(x, y + 18, 32, 2);
      g.fillStyle = '#2e7d4f'; g.fillRect(x - 10, y, 8, 40); g.fillRect(x + 34, y, 8, 40);
    }
  }),
  tiles: (base = '#dff3fb', line = '#9cc7d8') => make('tiles' + base, 128, (g, s) => {
    g.fillStyle = line; g.fillRect(0, 0, s, s);
    const r = seeded(19);
    for (let y = 0; y < s; y += 32) for (let x = 0; x < s; x += 32) {
      const l = r.range(-0.05, 0.05);
      g.fillStyle = base; g.fillRect(x + 1.5, y + 1.5, 29, 29);
      g.fillStyle = l > 0 ? `rgba(255,255,255,${l})` : `rgba(0,0,0,${-l})`; g.fillRect(x + 1.5, y + 1.5, 29, 29);
      g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 3, y + 3, 10, 3);
    }
  }),
  water: () => make('water', 128, (g, s) => {
    const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, '#5fb3d9'); gr.addColorStop(1, '#2d6f9a');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    const r = seeded(18);
    for (let i = 0; i < 80; i++) { g.strokeStyle = 'rgba(255,255,255,.25)'; g.beginPath(); const x = r() * s, y = r() * s; g.moveTo(x, y); g.quadraticCurveTo(x + 6, y - 3, x + 12, y); g.stroke(); }
  }, [8, 8]),
  sky: (top, bottom) => {
    const key = 'sky' + top + bottom;
    if (cache.has(key)) return cache.get(key);
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, top); gr.addColorStop(1, bottom);
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    cache.set(key, t);
    return t;
  },
};
