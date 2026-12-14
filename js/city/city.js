// „Stadt erkunden“: frei begehbares Klosterneuburg in 3D (Kamera hinter der Figur).
// Verkehr, Fußgänger, echte Tageszeit, Jahreszeit mit Schnee, Pfotenmarken-Suche.
import * as THREE from '../three/three.module.js';
import { mergeGeometries } from '../three/BufferGeometryUtils.js';
import * as MAP from './map.js';
import * as L from '../game3d/landmarks.js';
import * as V from './vehicles.js';
import * as P from './people.js';
import { heroInstance, heroHeight } from '../heroes3d.js';
import * as audio from '../audio.js';
import { HEROES } from '../config.js';

const { height } = MAP;
const HERO_H = { bello: 1.15, mieze: 1.0, piep: 0.78 };
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const lerp = (a, b, k) => a + (b - a) * k;
const rnd = P.mulberry(20261214);
const range = (a, b) => a + (b - a) * rnd();

let sharedRenderer = null, sharedCanvas = null;

// ------------------------------------------------------------ kleine Textur-Helfer
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (repeat) t.repeat.set(...repeat);
  return t;
}
function speckle(g, w, h, n, alpha) {
  for (let i = 0; i < n; i++) {
    const v = Math.random() - 0.5;
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v * alpha})` : `rgba(0,0,0,${-v * alpha})`;
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
}
const asphaltTex = () => canvasTex(128, 256, (g, w, h) => {
  g.fillStyle = '#5b5e62'; g.fillRect(0, 0, w, h); speckle(g, w, h, 3000, 0.25);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  for (let y = 0; y < h; y += 64) g.fillRect(w / 2 - 2, y, 4, 32);
  g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(4, 0, 3, h); g.fillRect(w - 7, 0, 3, h);
});
const pavingTex = (base) => canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) {
    const v = 0.85 + Math.random() * 0.25;
    g.fillStyle = `rgba(${(200 * v) | 0},${(194 * v) | 0},${(182 * v) | 0},1)`;
    g.fillRect(x + 1, y + 1, 14, 14);
  }
  speckle(g, w, h, 600, 0.2);
});
function facadeTex(floors, lit) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = lit ? '#000' : '#ffffff'; g.fillRect(0, 0, w, h);
    if (!lit) speckle(g, w, h, 1500, 0.08);
    const cols = 4, fh = h / floors;
    for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
      const x = c * (w / cols) + 16, y = f * fh + fh * 0.22, ww = w / cols - 32, hh = fh * 0.5;
      if (f === floors - 1 && c === 1) { // Tür / Geschäft im Erdgeschoß
        if (!lit) { g.fillStyle = '#6b4a32'; g.fillRect(x, f * fh + fh * 0.18, ww, fh * 0.82); }
        else if (Math.random() < 0.5) { g.fillStyle = '#ffcf7a'; g.fillRect(x + 4, f * fh + fh * 0.25, ww - 8, fh * 0.3); }
        continue;
      }
      if (lit) { g.fillStyle = Math.random() < 0.55 ? (Math.random() < 0.5 ? '#ffd08a' : '#ffe9b8') : '#000'; g.fillRect(x + 3, y + 3, ww - 6, hh - 6); continue; }
      g.fillStyle = '#f2efe8'; g.fillRect(x - 4, y - 4, ww + 8, hh + 10);
      g.fillStyle = '#34414e'; g.fillRect(x, y, ww, hh);
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x + 2, y + 2, ww * 0.35, hh - 4);
      g.fillStyle = '#f2efe8'; g.fillRect(x + ww / 2 - 1.5, y, 3, hh); g.fillRect(x, y + hh * 0.4, ww, 3);
      g.fillStyle = '#4f3a2a'; g.fillRect(x - 10, y, 6, hh); g.fillRect(x + ww + 4, y, 6, hh); // Fensterläden
    }
    if (!lit) { g.fillStyle = 'rgba(0,0,0,0.12)'; for (let f = 1; f < floors; f++) g.fillRect(0, f * fh - 3, w, 4); }
  });
}

// Satteldach-Prisma (Breite 1 entlang x, Tiefe 1 entlang z, Höhe 1)
function roofGeometry() {
  const v = [
    -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 1, 0, -0.5, 1, 0,
    0.5, 0, -0.5, -0.5, 0, -0.5, -0.5, 1, 0, 0.5, 1, 0,
    -0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 1, 0,
    0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 1, 0,
  ];
  const idx = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 11, 12, 13];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

// Statische Gruppe zu wenigen Meshes zusammenfassen (je Material eins) → viel weniger Zeichenaufrufe
function mergeStatic(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const byMat = new Map(), keep = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (Array.isArray(o.material) || o.isInstancedMesh || o.isSkinnedMesh) { keep.push(o); return; }
    let g = o.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(g);
  });
  const out = new THREE.Group();
  for (const [mat, list] of byMat) {
    const m = new THREE.Mesh(mergeGeometries(list), mat);
    m.castShadow = true; m.receiveShadow = true; out.add(m);
  }
  for (const k of keep) { const c = k.clone(); c.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, k.matrixWorld)); out.add(c); }
  return out;
}

// Pfad-Hilfe: dichte Abtastung einer Polylinie
function samplePath(pts) {
  const out = [], len = [];
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / 2));
    for (let k = 0; k < n; k++) { const t = k / n; out.push([ax + (bx - ax) * t, az + (bz - az) * t]); len.push(acc + d * t); }
    acc += d;
  }
  out.push(pts[pts.length - 1]); len.push(acc);
  return {
    pts: out, len, total: acc,
    at(s) {
      s = Math.max(0, Math.min(acc, s));
      let lo = 0, hi = len.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (len[m] <= s) lo = m; else hi = m; }
      const k = (s - len[lo]) / Math.max(1e-6, len[hi] - len[lo]);
      const [ax, az] = out[lo], [bx, bz] = out[hi];
      const tx = bx - ax, tz = bz - az, tl = Math.hypot(tx, tz) || 1;
      return { x: ax + tx * k, z: az + tz * k, tx: tx / tl, tz: tz / tl };
    },
  };
}

// Band (Straße, Gehsteig, Bach) entlang einer Polylinie auf dem Gelände
function stripGeometry(path, width, yOff, uScale = 1, vLen = 8, yFn = null) {
  const pos = [], uv = [], idx = [];
  const P = path.pts;
  for (let i = 0; i < P.length; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const nx = -tz, nz = tx;
    for (const side of [-1, 1]) {
      const x = P[i][0] + nx * side * width / 2, z = P[i][1] + nz * side * width / 2;
      const y = yFn ? yFn(P[i][0], P[i][1]) : Math.max(height(x, z), height(P[i][0], P[i][1])) + yOff;
      pos.push(x, y, z); uv.push((side + 1) / 2 * uScale, path.len[i] / vLen);
    }
    if (i > 0) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------ Sonne nach echter Uhrzeit (Wien, 48,3° N)
function sunState(date) {
  const start = new Date(date.getFullYear(), 0, 0);
  const doy = Math.floor((date - start) / 86400000);
  const decl = 23.44 * Math.sin((2 * Math.PI * (doy - 81)) / 365);
  const lat = 48.3 * Math.PI / 180, d = decl * Math.PI / 180;
  const dst = -date.getTimezoneOffset() / 60 === 2 ? 1 : 0;
  const hours = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
  const solarHour = hours - dst - 0.27; // Wien liegt östlich von 15° E → Mittag etwa 11:44 MEZ
  const ha = (solarHour - 12) * 15 * Math.PI / 180;
  const sinE = Math.sin(lat) * Math.sin(d) + Math.cos(lat) * Math.cos(d) * Math.cos(ha);
  const elev = Math.asin(sinE);
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat) - Math.tan(d) * Math.cos(lat)); // 0 = Süden
  return { elev, az, doy };
}
export function seasonOf(date) {
  const m = date.getMonth();
  if (m === 11 || m <= 1) return 'winter';
  if (m <= 4) return 'fruehling';
  if (m <= 7) return 'sommer';
  return 'herbst';
}
const SEASON_NAME = { winter: 'Winter', fruehling: 'Frühling', sommer: 'Sommer', herbst: 'Herbst' };
const TIME_MODES = ['echt', 'tag', 'abend', 'nacht'];
const TIME_NAME = { echt: 'Echtzeit', tag: 'Tag', abend: 'Abend', nacht: 'Nacht' };
const SEASON_MODES = ['echt', 'fruehling', 'sommer', 'herbst', 'winter'];

// ============================================================ Stadtmodus
export class CityMode {
  constructor(overlay, opts) {
    this.overlay = overlay; this.opts = opts;
    this.ctx = overlay.getContext('2d');
    this.heroId = opts.hero || 'bello';
    this.quality = opts.quality || 'scharf';
    const sv = opts.save || {};
    this.found = new Set(sv.paws || []);
    this.visited = new Set(sv.places || []);
    this.timeMode = sv.timeMode || 'echt';
    this.seasonMode = sv.seasonMode || 'echt';
    this.paused = false;
    this.messages = [];
    this.t = 0;
    this.setupRenderer();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.3, 6000);
    this.build();
    // Spieler
    const start = sv.x != null ? { x: sv.x, z: sv.z } : { x: -205, z: 32 };
    this.player = { x: start.x, z: start.z, y: height(start.x, start.z), vy: 0, ground: true, speed: 0, face: sv.face ?? Math.PI, cheer: 0, bump: 0, inWater: false };
    this.camYaw = sv.camYaw ?? 0.3;
    this.camPitch = 0.3;
    this.hero = heroInstance(this.heroId, { scale: HERO_H[this.heroId] / heroHeight(this.heroId), turn: 0 });
    this.scene.add(this.hero.root);
    this.heroLight = new THREE.PointLight(0xfff2dd, 0, 6, 1.5); this.scene.add(this.heroLight);
    this.input = { jx: 0, jy: 0, keys: new Set(), stick: null, look: null, jump: false };
    this.bindInput();
    this.resize();
    this.onResize = () => this.resize();
    window.addEventListener('resize', this.onResize);
    this.onVis = () => { if (document.hidden) { this.save(); if (!this.paused) this.pause(); } };
    document.addEventListener('visibilitychange', this.onVis);
    this.onHide = () => this.save();
    window.addEventListener('pagehide', this.onHide);
    this.applyEnvironment(true);
    // Bevölkerung nachladen (Figuren-Modelle ~4 MB, werden zwischengespeichert)
    P.loadPeople().then(() => { if (!this.dead) this.spawnPeople(); });
    this.say(`Kommissarin Klecks: Professor Zahnrad hat ${MAP.PAWS.length} goldene Pfotenmarken in Klosterneuburg versteckt. Findet sie alle!`, 6);
    if (sv.x != null) this.say('Willkommen zurück! Du bist dort, wo du aufgehört hast.', 3);
  }

  setupRenderer() {
    if (!sharedRenderer) {
      sharedCanvas = document.createElement('canvas');
      sharedCanvas.id = 'city-canvas';
      sharedRenderer = new THREE.WebGLRenderer({ canvas: sharedCanvas, antialias: true, powerPreference: 'high-performance' });
      sharedRenderer.outputColorSpace = THREE.SRGBColorSpace;
      sharedRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      sharedRenderer.shadowMap.enabled = true;
      sharedRenderer.shadowMap.type = THREE.PCFShadowMap;
    }
    this.renderer = sharedRenderer;
    this.overlay.parentNode.insertBefore(sharedCanvas, this.overlay);
    sharedCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    this.overlay.parentNode.classList.add('city');
  }

  // ------------------------------------------------------------ Welt aufbauen
  build() {
    const s = this.scene;
    this.colliders = []; this.grid = new Map();
    // Himmel
    const skyGeo = new THREE.SphereGeometry(4000, 24, 12);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } },
      vertexShader: 'varying float vY; void main(){ vY = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying float vY; void main(){ float k = smoothstep(-0.05, 0.45, vY); gl_FragColor = vec4(mix(bottom, top, k), 1.0); }',
    });
    this.sky = new THREE.Mesh(skyGeo, this.skyMat); s.add(this.sky);
    // Sterne
    const sp = [];
    for (let i = 0; i < 900; i++) { const a = rnd() * Math.PI * 2, e = 0.08 + rnd() * 1.4; sp.push(Math.cos(a) * Math.cos(e) * 3500, Math.sin(e) * 3500, Math.sin(a) * Math.cos(e) * 3500); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
    s.add(this.stars);
    this.sunDisc = new THREE.Mesh(new THREE.SphereGeometry(70, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff1c4, fog: false }));
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(55, 16, 12), new THREE.MeshBasicMaterial({ color: 0xe8eefc, fog: false }));
    s.add(this.sunDisc, this.moon);
    // Licht
    this.hemi = new THREE.HemisphereLight(0xdfefff, 0x5a6a48, 1.4); s.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0d8, 2.5);
    this.sun.castShadow = true;
    const sm = this.quality === 'schnell' ? 1024 : 2048;
    this.sun.shadow.mapSize.set(sm, sm);
    Object.assign(this.sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 500 });
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    s.add(this.sun, this.sun.target);
    s.fog = new THREE.Fog(0xcfe0ec, 150, 900);
    this.lampLights = [];
    for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffc98a, 0, 26, 1.6); s.add(l); this.lampLights.push(l); }

    this.buildTerrain();
    this.buildWater();
    this.buildRoads();
    this.buildLandmarks();
    this.buildHouses();
    this.buildTrees();
    this.buildVines();
    this.buildLamps();
    this.buildSigns();
    this.buildRail();
    this.buildPaws();
    this.buildTraffic();
    this.buildSnow();
    this.buildMinimap();
  }

  addBox(x, z, hw, hd, yaw) { this.addCollider({ type: 'box', x, z, hw, hd, c: Math.cos(yaw), s: Math.sin(yaw), r: Math.hypot(hw, hd) }); }
  addCircle(x, z, r) { this.addCollider({ type: 'circle', x, z, r }); }
  addCollider(c) {
    this.colliders.push(c);
    const r = c.r, x0 = Math.floor((c.x - r) / 40), x1 = Math.floor((c.x + r) / 40), z0 = Math.floor((c.z - r) / 40), z1 = Math.floor((c.z + r) / 40);
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
      const k = gx * 10007 + gz; if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(c);
    }
  }
  near(x, z) { return this.grid.get(Math.floor(x / 40) * 10007 + Math.floor(z / 40)) || []; }
  blocked(x, z, r, y = -Infinity) {
    for (const c of this.near(x, z)) {
      if (c.top != null && y > c.top) continue;
      if (c.type === 'circle') { if (Math.hypot(x - c.x, z - c.z) < c.r + r) return true; continue; }
      const dx = x - c.x, dz = z - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
      if (Math.abs(lx) < c.hw + r && Math.abs(lz) < c.hd + r) return true;
    }
    return false;
  }

  buildTerrain() {
    const W = 4400, D = 2600, cx = 100, cz = -150;
    const geo = new THREE.PlaneGeometry(W, D, 330, 200);
    geo.rotateX(-Math.PI / 2); geo.translate(cx, 0, cz);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
    geo.computeVertexNormals();
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3), 3));
    this.terrainGeo = geo;
    const grass = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); speckle(g, w, h, 4000, 0.22); }, [W / 6, D / 6]);
    this.terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: grass, roughness: 0.95 }));
    this.terrain.receiveShadow = true;
    this.scene.add(this.terrain);
    // Plätze (Pflaster)
    const pav = pavingTex('#c8c2b6');
    this.plazaMat = new THREE.MeshStandardMaterial({ map: pav, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    for (const pl of MAP.PLACES) {
      if (!pl.plaza) continue;
      const g = new THREE.CircleGeometry(pl.plaza, 40); g.rotateX(-Math.PI / 2); g.translate(pl.x, 0, pl.z);
      const q = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < q.count; i++) { q.setY(i, height(q.getX(i), q.getZ(i)) + 0.14); uv.setXY(i, q.getX(i) / 3, q.getZ(i) / 3); }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, this.plazaMat); m.receiveShadow = true; this.scene.add(m);
    }
  }

  colorTerrain(season) {
    const p = this.terrainGeo.attributes.position, col = this.terrainGeo.attributes.color, c = new THREE.Color();
    const base = { winter: 0xeef3f7, fruehling: 0x7fb35a, sommer: 0x6f9e48, herbst: 0x8a9a4a }[season];
    const forest = { winter: 0xdfe7ec, fruehling: 0x4f8a3e, sommer: 0x46753a, herbst: 0x6f6a35 }[season];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
      c.setHex(base);
      const f = smooth(300, 480, z) + smooth(-500, -700, x) * smooth(150, 300, z);
      c.lerp(new THREE.Color(forest), Math.min(1, f));
      if (z < MAP.DONAU_Z + 10 && z > -700 && y < 0.6) c.setHex(season === 'winter' ? 0xcfd6d8 : 0xb9ab86); // Sandufer
      const v = 0.92 + ((Math.sin(x * 0.13) * Math.cos(z * 0.11) + 1) * 0.05);
      col.setXYZ(i, c.r * v, c.g * v, c.b * v);
    }
    col.needsUpdate = true;
  }

  buildWater() {
    const water = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 120; i++) { g.fillStyle = 'rgba(160,200,220,0.35)'; g.fillRect(Math.random() * w, Math.random() * h, 18, 2); } }, [60, 10]);
    this.waterTex = water;
    this.waterMat = new THREE.MeshStandardMaterial({ color: 0x4e7f8e, map: water, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.92 });
    const d = new THREE.Mesh(new THREE.PlaneGeometry(6000, 300), this.waterMat);
    d.rotation.x = -Math.PI / 2; d.position.set(100, -0.5, -585); this.scene.add(d);
    // Kierlingbach
    const path = samplePath(MAP.CREEK);
    const cg = stripGeometry(path, 4.5, 0, 1, 6, (x, z) => height(x, z) + 0.75);
    const creek = new THREE.Mesh(cg, this.waterMat); this.scene.add(creek);
    // Schiff auf der Donau
    const ship = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(85, 3, 11), new THREE.MeshStandardMaterial({ color: 0x2b2f36 })); hull.position.y = 0.8; ship.add(hull);
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(60, 1.5, 9.5), new THREE.MeshStandardMaterial({ color: 0x8a5a3a })); cargo.position.set(-6, 3, 0); ship.add(cargo);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(7, 5, 9), new THREE.MeshStandardMaterial({ color: 0xf0f0f0 })); bridge.position.set(36, 4.5, 0); ship.add(bridge);
    ship.position.set(-900, -0.3, -600); this.scene.add(ship); this.ship = ship;
  }

  buildRoads() {
    const asphalt = asphaltTex();
    this.roadMat = new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.walkMat = new THREE.MeshStandardMaterial({ map: pavingTex('#b4aea3'), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this.paths = [];
    for (const e of MAP.EDGES) {
      const path = samplePath(MAP.edgePoints(e));
      e.path = path;
      const walk = new THREE.Mesh(stripGeometry(path, e.w + 5.5, 0.08, 4, 3), this.walkMat); walk.receiveShadow = true; this.scene.add(walk);
      const road = new THREE.Mesh(stripGeometry(path, e.w, 0.16, 1, 12), this.roadMat); road.receiveShadow = true; this.scene.add(road);
    }
    // Straßengraph
    this.adj = {};
    MAP.EDGES.forEach((e, i) => { (this.adj[e.a] ||= []).push(i); (this.adj[e.b] ||= []).push(i); });
  }

  buildLandmarks() {
    const s = this.scene;
    const place = (obj0, x, z, yaw, scale, sink = 0.5) => {
      const obj = mergeStatic(obj0);
      obj.scale.setScalar(scale); obj.rotation.y = yaw;
      obj.position.set(x, height(x, z) - sink, z); obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      s.add(obj); return obj;
    };
    // Stift Klosterneuburg (Kaisertrakt mit Kuppeln, Stiftskirche)
    const sy = -0.55, sc = 0.17;
    // Das Stift steht auf einer Terrasse: Stützmauern/Fundament reichen bis ins Tal hinunter
    const stiftG = L.stift();
    const wallTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#c9c0ad'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(90,80,65,0.35)'; for (let y = 0; y < h; y += 16) { g.fillRect(0, y, w, 2); for (let x = (y / 16) % 2 ? 0 : 16; x < w; x += 32) g.fillRect(x, y, 2, 16); } speckle(g, w, h, 800, 0.2); }, [10, 2]);
    const found = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95 });
    const fd = 160; // Tiefe des Fundaments in Modell-Einheiten (≈ 27 m)
    const f1 = new THREE.Mesh(new THREE.BoxGeometry(1000, fd, 230), found); f1.position.set(0, -fd / 2 + 1, 0); stiftG.add(f1);
    const f2 = new THREE.Mesh(new THREE.BoxGeometry(200, fd, 420), found); f2.position.set(-700, -fd / 2 + 1, -10); stiftG.add(f2);
    const f3 = new THREE.Mesh(new THREE.BoxGeometry(560, fd, 360), found); f3.position.set(-380, -fd / 2 + 1, -60); stiftG.add(f3);
    place(stiftG, 255, -15, sy, sc, 1);
    const c = Math.cos(sy), sn = Math.sin(sy);
    const toW = (lx, lz) => [255 + (lx * c + lz * sn) * sc, -15 + (-lx * sn + lz * c) * sc];
    let [x, z] = toW(0, 0); this.addBox(x, z, 450 * sc + 13, 100 * sc, sy);
    [x, z] = toW(-700, -80); this.addBox(x, z, 80 * sc + 2, 170 * sc + 2, sy);
    [x, z] = toW(-700, 150); this.addCircle(x, z, 75 * sc + 6);
    // Rathaus am Rathausplatz
    place(L.rathaus(), 90, 50, 0, 0.065);
    this.addBox(90, 50, 15.5, 5.6, 0);
    // Pestsäule (Stadtplatz) & Sebastianisäule (Kierling)
    place(L.column(320), -238, 40, 0, 0.03, 0.2); this.addCircle(-238, 40, 2.2);
    place(L.column(220, false), -742, 34, 0, 0.03, 0.2); this.addCircle(-742, 34, 2.2);
    // Bahnhof Klosterneuburg-Kierling
    const bf = new THREE.Group();
    const wall = new THREE.MeshStandardMaterial({ map: facadeTex(2, false), color: 0xf1e2b8 });
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(26, 7.5, 10), wall); b1.position.y = 3.75; bf.add(b1);
    const r1 = new THREE.Mesh(roofGeometry(), new THREE.MeshStandardMaterial({ color: 0x8a3b2a })); r1.scale.set(27.5, 3.2, 11.5); r1.position.y = 7.5; bf.add(r1);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(70, 0.3, 5), new THREE.MeshStandardMaterial({ color: 0x7c868e, metalness: 0.5 })); canopy.position.set(0, 4, -8.5); bf.add(canopy);
    for (let i = -3; i <= 3; i++) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 4), canopy.material); post.position.set(i * 10, 2, -10); bf.add(post); }
    const platform = new THREE.Mesh(new THREE.BoxGeometry(110, 0.8, 5), new THREE.MeshStandardMaterial({ color: 0xa9a49a })); platform.position.set(0, 0.4, -9); bf.add(platform);
    bf.add(this.signMesh('Klosterneuburg-Kierling', 12, 1.4, '#ffffff', '#1f3b70', 0, 8.9, 5.1));
    place(bf, -140, -212, 0, 1, 0.2);
    this.addBox(-140, -212, 13.5, 5.5, 0);
    // Happyland (Freizeitzentrum in der Au)
    const hl = new THREE.Group();
    const glass = new THREE.MeshStandardMaterial({ color: 0xbfe6f5, transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0.3 });
    const hall = new THREE.Mesh(new THREE.BoxGeometry(72, 11, 38), glass); hall.position.y = 5.5; hl.add(hall);
    const steel = new THREE.MeshStandardMaterial({ color: 0xe8edf2, metalness: 0.6, roughness: 0.35 });
    for (let i = -3; i <= 3; i++) { const arch = new THREE.Mesh(new THREE.TorusGeometry(19, 0.4, 6, 24, Math.PI), steel); arch.rotation.y = Math.PI / 2; arch.scale.y = 0.4; arch.position.set(i * 11, 11, 0); hl.add(arch); }
    const roofG = new THREE.Mesh(new THREE.CylinderGeometry(19, 19, 72, 24, 1, true, -Math.PI / 2, Math.PI), glass); roofG.rotation.z = Math.PI / 2; roofG.scale.set(1, 1, 0.4); roofG.position.y = 11; hl.add(roofG);
    const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push(new THREE.Vector3(30 + Math.sin(t * 9) * 5, 15 - t * 14, 12 + Math.cos(t * 9) * 4)); }
    const slide = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.9, 10, false), new THREE.MeshStandardMaterial({ color: 0xff6a3d, roughness: 0.4 })); hl.add(slide);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(4, 16, 4), steel); tower.position.set(30, 8, 12); hl.add(tower);
    hl.add(this.signMesh('HAPPYLAND', 20, 3, '#ff7a1a', '#ffffff', 0, 13.5, 19.3));
    place(hl, 450, -322, 0.12, 1, 0.1);
    this.addBox(450, -322, 37, 20, 0.12); this.addCircle(450 + 30, -322 + 12, 3);
    // Ferne Berge: Leopoldsberg mit Kirche, Kahlenberg mit Sendemast, Bisamberg
    const far = (obj) => mergeStatic(obj).traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.fog = false; o.castShadow = false; if (o.material.color) o.material.color.lerp(new THREE.Color(0x9fb4c2), 0.35); } });
    const farObj = (o0, sc2, x2, y2, z2) => { const o = mergeStatic(o0); o.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.fog = false; m.castShadow = false; if (m.material.color) m.material.color.lerp(new THREE.Color(0x9fb4c2), 0.35); } }); o.scale.setScalar(sc2); o.position.set(x2, y2, z2); s.add(o); };
    farObj(L.leopoldsberg(), 0.28, 1750, -30, 150);
    farObj(L.kahlenberg(), 0.3, 1500, -30, 900);
    farObj(L.hills(5000, 7, 0x456f3c), 0.35, -1500, -20, 1500);
  }

  signMesh(text, w, h, bg, fg, x = 0, y = 0, z = 0) {
    const t = canvasTex(512, Math.round(512 * h / w), (g, cw, ch) => {
      g.fillStyle = bg; g.fillRect(0, 0, cw, ch);
      g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(8, 8, cw - 16, ch - 16);
      g.fillStyle = fg; g.font = `bold ${Math.min(ch * 0.55, 1.6 * cw / Math.max(6, text.length))}px Arial, Helvetica, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, cw / 2, ch / 2 + 2);
    });
    const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
    const m = new THREE.Group();
    const front = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); front.position.z = 0.02; m.add(front);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); back.rotation.y = Math.PI; back.position.z = -0.02; m.add(back);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.03), new THREE.MeshStandardMaterial({ color: 0x9aa0a6 })); m.add(frame);
    m.position.set(x, y, z);
    return m;
  }

  buildHouses() {
    const houses = [];
    const pastel = [0xf3e1b3, 0xf6d6c8, 0xd8e6c8, 0xf1ecd8, 0xe8d0a8, 0xcfe0ea, 0xf2c9a0, 0xe9e4f0, 0xf7f0c8, 0xe4c1a2];
    const roofCols = [0x9a3a26, 0x7d2e22, 0xa8492f, 0x5d6b70, 0x6e3524];
    const excl = (x, z, r) => {
      if (z < MAP.DONAU_Z + 40 || x < MAP.BOUNDS.minX + 20 || x > MAP.BOUNDS.maxX) return true;
      if (Math.hypot(x - 230, z + 20) < 115 + r) return true; // Stift
      if (Math.hypot(x - 90, z - 50) < 18 + r) return true;
      if (Math.abs(x + 140) < 22 + r && Math.abs(z + 212) < 14 + r) return true;
      if (Math.abs(x - 450) < 45 + r && Math.abs(z + 322) < 30 + r) return true;
      if (Math.abs(z - MAP.railZ(x)) < 9 + r) return true;
      if (MAP.distToPolyline(x, z, MAP.CREEK) < 7 + r) return true;
      if (Math.hypot(x + 380, z - 330) < 150) return true; // Weinberge
      for (const p of MAP.PLACES) if (p.plaza && Math.hypot(x - p.x, z - p.z) < p.plaza + r + 1) return true;
      for (const e of MAP.EDGES) if (MAP.distToPolyline(x, z, e.path.pts) < e.w / 2 + 2.8 + r * 0.8) return true;
      for (const h of this.near(x, z)) if (h.house && Math.hypot(x - h.x, z - h.z) < (h.r0 + r) * 0.82) return true;
      return false;
    };
    const tryHouse = (x, z, yaw, w, d, h, old) => {
      const r = Math.hypot(w, d) / 2;
      if (excl(x, z, Math.min(w, d) / 2)) return false;
      // Hangneigung prüfen
      let lo = Infinity, hi = -Infinity;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const lx = a * w / 2, lz = b * d / 2, y = height(x + lx * c + lz * s, z - lx * s + lz * c);
        lo = Math.min(lo, y); hi = Math.max(hi, y);
      }
      if (hi - lo > 4) return false;
      const col = { type: 'box', house: true, x, z, hw: w / 2, hd: d / 2, c: Math.cos(-yaw), s: Math.sin(-yaw), r, r0: r, top: lo + h + (hi - lo) + d * 0.45 };
      this.addCollider(col);
      houses.push({ x, z, yaw, w, d, h: h + (hi - lo), y: lo - 0.3, old, color: pastel[(rnd() * pastel.length) | 0], roof: roofCols[(rnd() * roofCols.length) | 0] });
      return true;
    };
    for (const e of MAP.EDGES) {
      const path = e.path;
      for (const side of [-1, 1]) {
        let s0 = 8 + rnd() * 6;
        while (s0 < path.total - 8) {
          const p = path.at(s0);
          const old = Math.hypot(p.x - -220, p.z - 20) < 240 || Math.hypot(p.x - 85, p.z - 92) < 170 || Math.hypot(p.x + 760, p.z - 62) < 70;
          const w = old ? range(9, 13) : range(9, 12), d = old ? range(11, 14) : range(9, 11), h = old ? range(9.5, 12.5) : range(6.2, 7.6);
          const nx = -p.tz * side, nz = p.tx * side;
          const off = e.w / 2 + 3 + d / 2;
          const x = p.x + nx * off, z = p.z + nz * off;
          const yaw = Math.atan2(-nx, -nz);
          const ok = tryHouse(x, z, yaw, w, d, h, old);
          if (ok && old) { // zweite Reihe in der Altstadt
            const off2 = off + d / 2 + 6 + 6;
            tryHouse(p.x + nx * off2, p.z + nz * off2, yaw, range(9, 12), range(10, 12), range(9, 11.5), true);
          }
          s0 += old ? w + 0.4 : w + range(7, 16);
          if (!ok) s0 += 2;
        }
      }
    }
    this.houses = houses;
    // Instanzen: Baukörper (Altstadt 3 Geschoße / Vorstadt 2 Geschoße) + Dächer
    const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
    const mk = (floors) => new THREE.MeshStandardMaterial({ map: facadeTex(floors, false), emissiveMap: facadeTex(floors, true), emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.9 });
    this.houseMats = [mk(3), mk(2)];
    const roofGeo = roofGeometry();
    this.roofMat = new THREE.MeshStandardMaterial({ roughness: 0.8, map: canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,0.18)'; for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 2); for (let y = 0; y < h; y += 8) for (let x = (y / 8) % 2 ? 4 : 0; x < w; x += 8) g.fillRect(x, y, 1, 8); }, [6, 4]) });
    const old = houses.filter((h) => h.old), sub = houses.filter((h) => !h.old);
    this.houseMeshes = [];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(), ps = new THREE.Vector3(), c = new THREE.Color();
    [[old, 0], [sub, 1]].forEach(([list, mi]) => {
      const bodies = new THREE.InstancedMesh(box, this.houseMats[mi], list.length);
      const roofs = new THREE.InstancedMesh(roofGeo, this.roofMat, list.length);
      list.forEach((h, i) => {
        q.setFromAxisAngle(up, h.yaw);
        m4.compose(ps.set(h.x, h.y, h.z), q, sc.set(h.w, h.h, h.d)); bodies.setMatrixAt(i, m4);
        bodies.setColorAt(i, c.setHex(h.color));
        m4.compose(ps.set(h.x, h.y + h.h, h.z), q, sc.set(h.w + 0.8, h.old ? h.d * 0.42 : h.d * 0.48, h.d + 1)); roofs.setMatrixAt(i, m4);
        roofs.setColorAt(i, c.setHex(h.roof));
      });
      for (const m of [bodies, roofs]) { m.castShadow = true; m.receiveShadow = true; this.scene.add(m); }
      this.houseMeshes.push({ bodies, roofs, list });
    });
  }

  colorRoofs(season) {
    const c = new THREE.Color(), snow = new THREE.Color(0xf4f7fa);
    for (const { roofs, list } of this.houseMeshes) {
      list.forEach((h, i) => { c.setHex(h.roof); if (season === 'winter') c.lerp(snow, 0.82); roofs.setColorAt(i, c); });
      roofs.instanceColor.needsUpdate = true;
    }
  }

  buildTrees() {
    const trees = [];
    const ok = (x, z, r = 2.5) => {
      if (z < -690 || (z < MAP.DONAU_Z + 8 && z > -690)) return false;
      if (Math.hypot(x - 230, z + 20) < 95) return false;
      if (Math.abs(x - 450) < 42 && Math.abs(z + 322) < 26) return false;
      if (Math.abs(z - MAP.railZ(x)) < 6) return false;
      if (MAP.distToPolyline(x, z, MAP.CREEK) < 4) return false;
      if (Math.hypot(x + 380, z - 330) < 150) return false;
      for (const p of MAP.PLACES) if (p.plaza && Math.hypot(x - p.x, z - p.z) < p.plaza + 2) return false;
      for (const e of MAP.EDGES) if (MAP.distToPolyline(x, z, e.path.pts) < e.w / 2 + 3) return false;
      if (this.blocked(x, z, r)) return false;
      return true;
    };
    const add = (x, z, near, conifer = rnd() < 0.3) => {
      if (!ok(x, z)) return;
      const s = range(0.8, 1.3);
      trees.push({ x, z, y: height(x, z), s, conifer, near, hue: rnd() });
      if (near) this.addCircle(x, z, 0.45 * s);
    };
    // Straßenbäume in der Vorstadt und entlang des Bachs
    for (const e of MAP.EDGES) for (let s0 = 5; s0 < e.path.total; s0 += range(14, 24)) {
      const p = e.path.at(s0), side = rnd() < 0.5 ? -1 : 1, off = e.w / 2 + 3.2;
      add(p.x - p.tz * side * off, p.z + p.tx * side * off, true, false);
    }
    const cp = samplePath(MAP.CREEK);
    for (let s0 = 0; s0 < cp.total; s0 += range(7, 12)) { const p = cp.at(s0), side = rnd() < 0.5 ? -1 : 1; add(p.x - p.tz * side * 6, p.z + p.tx * side * 6, true, false); }
    // Stiftspark
    for (let i = 0; i < 90; i++) { const a = rnd() * Math.PI * 2, r = range(100, 170); add(230 + Math.cos(a) * r, -20 + Math.sin(a) * r, true); }
    // Gärten zwischen den Häusern
    for (const h of this.houses) if (!h.old && rnd() < 0.7) {
      const c = Math.cos(h.yaw), s = Math.sin(h.yaw), lz = -h.d / 2 - 5;
      add(h.x + lz * s, h.z + lz * c, true);
    }
    // Wienerwald im Süden/Westen und Auwald an der Donau
    const step = this.quality === 'schnell' ? 22 : 15;
    for (let x = MAP.BOUNDS.minX - 300; x < MAP.BOUNDS.maxX + 300; x += step) for (let z = -460; z < 1300; z += step) {
      const forest = z > 360 || (x < -520 && z > 170) || (z < -330 && z > -460);
      if (!forest) continue;
      if (rnd() < (z < -330 ? 0.4 : 0.6)) add(x + range(-4, 4), z + range(-4, 4), false, z > 360 ? rnd() < 0.45 : rnd() < 0.1);
    }
    // Nordufer
    for (let x = -1500; x < 1700; x += 24) for (let z = -760; z > -1150; z -= 24) if (rnd() < 0.5) add(x + range(-4, 4), z, false, rnd() < 0.2);
    this.trees = trees;
    const trunkG = new THREE.CylinderGeometry(0.22, 0.32, 3, 6); trunkG.translate(0, 1.5, 0);
    const decG = new THREE.IcosahedronGeometry(2.6, 1); decG.scale(1, 1.15, 1); decG.translate(0, 5.2, 0);
    const conG = new THREE.ConeGeometry(2.4, 8, 7); conG.translate(0, 6, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 1 });
    this.crownMat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true });
    this.treeMeshes = [];
    const decLow = new THREE.IcosahedronGeometry(2.6, 0); decLow.scale(1, 1.15, 1); decLow.translate(0, 5.2, 0);
    const conLow = new THREE.ConeGeometry(2.4, 8, 5); conLow.translate(0, 6, 0);
    const trunkLow = new THREE.CylinderGeometry(0.22, 0.32, 3, 4); trunkLow.translate(0, 1.5, 0);
    for (const near of [true, false]) {
      const list = trees.filter((t) => t.near === near);
      const [trunkGeo, decGeo, conGeo] = near ? [trunkG, decG, conG] : [trunkLow, decLow, conLow];
      const dec = list.filter((t) => !t.conifer), con = list.filter((t) => t.conifer);
      const tr = new THREE.InstancedMesh(trunkGeo, trunkMat, list.length);
      const dm = new THREE.InstancedMesh(decGeo, this.crownMat, Math.max(1, dec.length));
      const cm = new THREE.InstancedMesh(conGeo, this.crownMat, Math.max(1, con.length));
      dm.count = dec.length; cm.count = con.length;
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
      list.forEach((t, i) => { m4.compose(new THREE.Vector3(t.x, t.y - 0.2, t.z), q, new THREE.Vector3(t.s, t.s, t.s)); tr.setMatrixAt(i, m4); });
      dec.forEach((t, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.hue * 6); m4.compose(new THREE.Vector3(t.x, t.y - 0.2, t.z), q, new THREE.Vector3(t.s, t.s, t.s)); dm.setMatrixAt(i, m4); });
      con.forEach((t, i) => { m4.compose(new THREE.Vector3(t.x, t.y - 0.2, t.z), q, new THREE.Vector3(t.s, t.s * 1.1, t.s)); cm.setMatrixAt(i, m4); });
      for (const m of [tr, dm, cm]) { m.castShadow = near; m.receiveShadow = near; this.scene.add(m); }
      this.treeMeshes.push({ dm, cm, dec, con });
    }
  }

  colorTrees(season) {
    const c = new THREE.Color();
    const decCols = {
      winter: [0x8a7a6c, 0x7d6f63, 0x958675], fruehling: [0x8fcf5f, 0x9ad86a, 0xf3c6d8], sommer: [0x4f8f3a, 0x5a9a40, 0x467f34], herbst: [0xd9822b, 0xc8a02a, 0xa8452a, 0x7f8a30],
    }[season];
    for (const { dm, cm, dec, con } of this.treeMeshes) {
      dec.forEach((t, i) => { dm.setColorAt(i, c.setHex(decCols[Math.floor(t.hue * decCols.length) % decCols.length])); });
      con.forEach((t, i) => { c.setHex(0x2f5a34); if (season === 'winter') c.lerp(new THREE.Color(0xf0f4f6), 0.45); con.length && cm.setColorAt(i, c); });
      if (dm.instanceColor) dm.instanceColor.needsUpdate = true;
      if (cm.instanceColor) cm.instanceColor.needsUpdate = true;
    }
    // Winter: kahle Laubbäume etwas kleiner und lichter
    this.crownMat.transparent = season === 'winter';
    this.crownMat.opacity = season === 'winter' ? 0.75 : 1;
  }

  buildVines() {
    const pos = [];
    for (let z = 200; z < 460; z += 3.6) for (let x = -540; x < -220; x += 2.6) {
      if (((x + 380) / 160) ** 2 + ((z - 330) / 120) ** 2 > 1) continue;
      pos.push([x, z]);
    }
    const geo = new THREE.BoxGeometry(2.4, 1.3, 0.55); geo.translate(0, 0.65, 0);
    this.vineMat = new THREE.MeshStandardMaterial({ roughness: 1 });
    const m = new THREE.InstancedMesh(geo, this.vineMat, pos.length);
    const m4 = new THREE.Matrix4();
    pos.forEach(([x, z], i) => { m4.makeTranslation(x, height(x, z) - 0.1, z); m.setMatrixAt(i, m4); });
    this.scene.add(m);
  }

  buildLamps() {
    this.lamps = [];
    for (const e of MAP.EDGES) {
      let side = 1;
      for (let s0 = 10; s0 < e.path.total - 5; s0 += 28) {
        const p = e.path.at(s0), off = e.w / 2 + 1.4;
        const x = p.x - p.tz * side * off, z = p.z + p.tx * side * off;
        if (this.blocked(x, z, 0.3)) { side = -side; continue; }
        this.lamps.push({ x, z, y: height(x, z), yaw: Math.atan2(p.tz * side, -p.tx * side) });
        side = -side;
      }
    }
    for (const pl of MAP.PLACES) if (pl.plaza) for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2 + 0.4, x = pl.x + Math.cos(a) * (pl.plaza - 3), z = pl.z + Math.sin(a) * (pl.plaza - 3);
      if (!this.blocked(x, z, 0.3)) this.lamps.push({ x, z, y: height(x, z), yaw: a, plaza: true });
    }
    const pole = new THREE.CylinderGeometry(0.07, 0.1, 5, 6); pole.translate(0, 2.5, 0);
    const head = new THREE.BoxGeometry(0.5, 0.18, 0.35); head.translate(0, 5, 0.45);
    const arm = new THREE.BoxGeometry(0.06, 0.06, 0.6); arm.translate(0, 5.05, 0.25);
    const dark = new THREE.MeshStandardMaterial({ color: 0x2f3438, metalness: 0.5, roughness: 0.5 });
    this.lampHeadMat = new THREE.MeshStandardMaterial({ color: 0xfff3d6, emissive: 0xffd28a, emissiveIntensity: 0 });
    const meshes = [new THREE.InstancedMesh(pole, dark, this.lamps.length), new THREE.InstancedMesh(arm, dark, this.lamps.length), new THREE.InstancedMesh(head, this.lampHeadMat, this.lamps.length)];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    this.lamps.forEach((l, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), l.yaw); m4.compose(new THREE.Vector3(l.x, l.y, l.z), q, one); meshes.forEach((m) => m.setMatrixAt(i, m4)); });
    meshes.forEach((m) => { m.castShadow = true; this.scene.add(m); });
    // Lichtkegel am Boden (billiger als echte Lichter): weiche Kreise
    const glowTex = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,214,150,0.9)'); gr.addColorStop(1, 'rgba(255,214,150,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
    const pool = new THREE.PlaneGeometry(9, 9); pool.rotateX(-Math.PI / 2);
    this.poolMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 });
    const pools = new THREE.InstancedMesh(pool, this.poolMat, this.lamps.length);
    this.lamps.forEach((l, i) => { const ox = Math.sin(l.yaw) * 0.6, oz = Math.cos(l.yaw) * 0.6; m4.makeTranslation(l.x + ox, height(l.x + ox, l.z + oz) + 0.25, l.z + oz); pools.setMatrixAt(i, m4); });
    this.scene.add(pools);
    for (const l of this.lamps) this.addCircle(l.x, l.z, 0.15);
  }

  buildSigns() {
    const s = this.scene;
    const post = new THREE.MeshStandardMaterial({ color: 0x8a8f94, metalness: 0.5 });
    const mkSign = (text, x, z, yaw, w, bg, fg, hgt = 2.6) => {
      const g = new THREE.Group();
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, hgt + 0.4, 6), post); p.position.y = (hgt + 0.4) / 2; g.add(p);
      const board = this.signMesh(text, w, w * 0.22, bg, fg, 0, hgt, 0.06); g.add(board);
      g.position.set(x, height(x, z) - 0.1, z); g.rotation.y = yaw; s.add(g);
    };
    // Ortsschilder an den Plätzen
    for (const pl of MAP.PLACES) {
      if (['donau', 'au', 'weinberge', 'stift'].includes(pl.id)) {
        const x = pl.x + 8, z = pl.z + 6;
        if (!this.blocked(x, z, 0.5)) mkSign(pl.name, x, z, 0.3, 3.4, '#1f5fa8', '#ffffff');
        continue;
      }
      const r = (pl.plaza || 20) - 4;
      mkSign(pl.name, pl.x + r * 0.7, pl.z + r * 0.7, Math.PI / 4, 3.6, '#1f5fa8', '#ffffff', 2.8);
    }
    // Straßennamen (einmal je Straße)
    const seen = new Set();
    for (const e of MAP.EDGES) {
      if (seen.has(e.name)) continue; seen.add(e.name);
      const p = e.path.at(Math.min(14, e.path.total / 2)), off = e.w / 2 + 2;
      mkSign(e.name, p.x - p.tz * off, p.z + p.tx * off, Math.atan2(p.tx, p.tz) + Math.PI / 2, 2.6, '#1f4aa0', '#ffffff', 2.4);
    }
    // Ortstafeln (gelb-weiß) an den Stadteinfahrten
    for (const [x, z, yaw] of [[-1080, 88, Math.PI / 2], [1220, 586, -Math.PI / 2]]) mkSign('Klosterneuburg', x, z + 7, yaw, 3.2, '#f2c200', '#111111', 1.8);
  }

  buildRail() {
    const pts = [];
    for (let x = -1400; x <= 1600; x += 20) pts.push([x, MAP.railZ(x)]);
    const path = samplePath(pts);
    const bed = new THREE.Mesh(stripGeometry(path, 4.2, 0.12, 1, 4, (x, z) => height(x, z) + 0.15), new THREE.MeshStandardMaterial({ color: 0x8b8276, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
    bed.receiveShadow = true; this.scene.add(bed);
    const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.8, roughness: 0.3 });
    for (const o of [-0.72, 0.72]) {
      const pp = pts.map(([x, z]) => [x, z + o]);
      const r = new THREE.Mesh(stripGeometry(samplePath(pp), 0.12, 0.3, 1, 4, (x, z) => height(x, z - o) + 0.32), steel); this.scene.add(r);
    }
    this.railPath = path;
    this.train = V.train(4); this.scene.add(this.train);
    this.trainState = { x: -1500, dir: 1, wait: 8 };
  }

  buildPaws() {
    const gold = new THREE.MeshStandardMaterial({ color: 0xffcf3a, metalness: 0.75, roughness: 0.25, emissive: 0x6a4a00, emissiveIntensity: 0.6 });
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending });
    this.paws = MAP.PAWS.map((p, i) => {
      const g = new THREE.Group();
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 10), gold); pad.scale.set(1, 0.85, 0.35); g.add(pad);
      for (const [x, y] of [[-0.3, 0.32], [-0.1, 0.45], [0.1, 0.45], [0.3, 0.32]]) { const t = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), gold); t.scale.z = 0.4; t.position.set(x, y, 0); g.add(t); }
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.9, 40, 10, 1, true), beamMat); beam.position.y = 20;
      const holder = new THREE.Group(); holder.add(g); holder.add(beam);
      const y = height(p.x, p.z) + 1.1;
      holder.position.set(p.x, y, p.z);
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      holder.visible = !this.found.has(i);
      this.scene.add(holder);
      return { ...p, i, holder, spin: g, y };
    });
  }

  // ------------------------------------------------------------ Verkehr & Leute
  buildTraffic() {
    this.vehicles = [];
    const n = this.quality === 'schnell' ? 10 : 16;
    for (let i = 0; i < n; i++) {
      const kind = i === 0 ? 'bus' : i % 6 === 5 ? 'van' : 'car';
      const mesh = V.car(i * 3 + 1, kind);
      this.scene.add(mesh);
      this.vehicles.push(this.newAgent({ mesh, kind, speed: kind === 'bus' ? 7.5 : range(8.5, 11.5), len: mesh.userData.length, lane: 0.5 }, i));
    }
    for (let i = 0; i < (this.quality === 'schnell' ? 3 : 6); i++) {
      const motor = i % 3 === 2;
      const b = V.bike(i, motor);
      this.scene.add(b.root);
      this.vehicles.push(this.newAgent({ mesh: b.root, seat: b.seat, kind: motor ? 'moto' : 'bike', speed: motor ? 12 : range(4, 5.5), len: 1.8, lane: 0.85 }, 100 + i));
    }
    this.walkers = [];
  }

  newAgent(a, seed) {
    const e = (seed * 7) % MAP.EDGES.length;
    Object.assign(a, { edge: e, dir: seed % 2 ? 1 : -1, s: (seed * 37) % Math.max(10, MAP.EDGES[e].path.total), v: a.speed, yaw: 0, active: true });
    return a;
  }

  spawnPeople() {
    const season = this.season;
    for (const w of this.walkers) this.scene.remove(w.p.root);
    this.walkers = [];
    let seed = 1;
    const winterOk = (k) => season !== 'winter' || ![0, 3].includes(k % P.PEOPLE_FILES.length); // im Winter keine kurzen Hosen/Kleider
    const person = () => { while (!winterOk(seed)) seed++; return P.makePerson(seed++, season); };
    const count = this.quality === 'schnell' ? 14 : 24;
    for (let i = 0; i < count; i++) {
      const p = person();
      this.scene.add(p.root);
      const a = this.newAgent({ p, kind: 'walk', speed: range(1.1, 1.6), side: i % 2 ? 1 : -1 }, 300 + i * 13);
      a.v = a.speed;
      this.walkers.push(a);
    }
    // Leute, die auf den Plätzen stehen und plaudern
    for (const pl of MAP.PLACES.filter((q) => q.plaza)) for (let k = 0; k < 2; k++) {
      const p = person();
      const a = rnd() * Math.PI * 2, r = range(6, pl.plaza - 6);
      const x = pl.x + Math.cos(a) * r, z = pl.z + Math.sin(a) * r;
      p.root.position.set(x, height(x, z) + 0.12, z); p.root.rotation.y = rnd() * 6;
      this.scene.add(p.root);
      this.walkers.push({ p, kind: 'stand', x, z, v: 0 });
    }
    // Fahrer auf Rädern und Motorrädern
    for (const v of this.vehicles) if (v.seat) {
      if (v.rider) v.seat.remove(v.rider.root);
      v.rider = person();
      v.rider.root.rotation.y = 0;
      v.seat.add(v.rider.root);
      if (v.mesh.userData.helmet) {
        const head = v.rider.root.getObjectByName('Head');
        if (head) { const s = new THREE.Vector3(); head.getWorldScale(s); const h = v.mesh.userData.helmet; h.scale.setScalar(1 / s.x); h.position.set(0, 0.12 / s.x, 0.01 / s.x); head.add(h); }
      }
    }
    this.applyPopulation(true);
  }

  agentPos(a, offset) {
    const e = MAP.EDGES[a.edge], p = e.path.at(a.dir > 0 ? a.s : e.path.total - a.s);
    const tx = p.tx * a.dir, tz = p.tz * a.dir;
    const x = p.x - tz * offset, z = p.z + tx * offset; // rechts fahren
    return { x, z, tx, tz };
  }

  nextEdge(a) {
    const e = MAP.EDGES[a.edge], node = a.dir > 0 ? e.b : e.a;
    if (MAP.EXITS.includes(node) && a.kind !== 'walk') { // an der Stadtgrenze: woanders neu einfahren
      const ex = MAP.EXITS[(Math.random() * MAP.EXITS.length) | 0];
      const opts = this.adj[ex];
      a.edge = opts[0]; a.dir = MAP.EDGES[a.edge].a === ex ? 1 : -1; a.s = 0;
      return;
    }
    let opts = this.adj[node].filter((i) => i !== a.edge);
    if (!opts.length) opts = [a.edge];
    a.edge = opts[(Math.random() * opts.length) | 0];
    a.dir = MAP.EDGES[a.edge].a === node ? 1 : -1;
    a.s = 0;
  }

  updateAgents(dt) {
    const pl = this.player, cam = this.camera.position;
    for (const a of this.vehicles) {
      if (!a.active) { a.mesh.visible = false; continue; }
      const e = MAP.EDGES[a.edge];
      const lane = a.kind === 'bike' ? e.w / 2 - 0.9 : e.w * 0.25;
      const pos = this.agentPos(a, lane);
      // Bremsen für Hindernisse vor sich (Spieler, andere Fahrzeuge, Fußgänger auf der Straße)
      let target = a.speed;
      const check = (ox, oz, dist) => {
        const dx = ox - pos.x, dz = oz - pos.z, ahead = dx * pos.tx + dz * pos.tz, side = Math.abs(-dx * pos.tz + dz * pos.tx);
        if (ahead > 0 && ahead < dist && side < 1.8) target = Math.min(target, Math.max(0, (ahead - a.len / 2 - 2.5) * 1.2));
      };
      check(pl.x, pl.z, 16);
      for (const b of this.vehicles) if (b !== a && b.active && b.mesh.visible) check(b.mesh.position.x, b.mesh.position.z, 14);
      a.v = lerp(a.v, target, Math.min(1, dt * (target < a.v ? 4 : 1.2)));
      a.s += a.v * dt;
      if (a.s >= e.path.total) this.nextEdge(a);
      const q = this.agentPos(a, lane);
      const y = height(q.x, q.z) + 0.16;
      a.mesh.position.set(q.x, y, q.z);
      let yaw = Math.atan2(q.tx, q.tz), d = yaw - a.yaw;
      while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      a.yaw += d * Math.min(1, dt * 6);
      a.mesh.rotation.y = a.yaw;
      // Neigung am Hang
      const ahead = height(q.x + q.tx * 2, q.z + q.tz * 2) - height(q.x - q.tx * 2, q.z - q.tz * 2);
      a.mesh.rotation.x = -Math.atan2(ahead, 4);
      const dist = Math.hypot(q.x - cam.x, q.z - cam.z);
      a.mesh.visible = dist < 650;
      if (a.rider && dist < 120) a.rider.pose(dt, 'ride', a.kind === 'moto' ? 0 : a.v / 4.5);
      // Zusammenstoß mit dem Spieler: anschubsen
      if (Math.hypot(pl.x - q.x, pl.z - q.z) < (a.kind === 'car' || a.kind === 'bus' || a.kind === 'van' ? 2.2 : 1.2) && pl.bump <= 0 && a.v > 1.5) {
        pl.bump = 1; pl.vy = 5; pl.ground = false;
        pl.pushX = q.tx * 6; pl.pushZ = q.tz * 6;
        audio.play('hurt'); this.say('Hoppla! Vorsicht auf der Straße!', 2);
      }
    }
    for (const a of this.walkers) {
      if (!a.p.root.visible && a.kind === 'stand') continue;
      const dist = Math.hypot(a.p.root.position.x - cam.x, a.p.root.position.z - cam.z);
      if (a.kind === 'stand') {
        if (dist < 90) {
          const dx = pl.x - a.x, dz = pl.z - a.z;
          if (Math.hypot(dx, dz) < 5) a.p.root.rotation.y = lerp(a.p.root.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 3));
          a.p.pose(dt, 'idle');
        }
        continue;
      }
      if (!a.active) { a.p.root.visible = false; continue; }
      const e = MAP.EDGES[a.edge];
      // stehen bleiben, wenn der Spieler im Weg ist oder bellt
      const pos0 = this.agentPos(a, (e.w / 2 + 1.6) * a.side);
      const dpx = pl.x - pos0.x, dpz = pl.z - pos0.z, close = Math.hypot(dpx, dpz);
      a.wait = Math.max(0, (a.wait || 0) - dt);
      const blocked = close < 1.6 && dpx * pos0.tx + dpz * pos0.tz > 0;
      const v = blocked || a.wait > 0 ? 0 : a.speed;
      a.s += v * dt;
      if (a.s >= e.path.total) { this.nextEdge(a); if (MAP.EXITS.includes(a.dir > 0 ? MAP.EDGES[a.edge].a : MAP.EDGES[a.edge].b)) { /* weiter */ } }
      const q = this.agentPos(a, (MAP.EDGES[a.edge].w / 2 + 1.6) * a.side);
      a.p.root.position.set(q.x, height(q.x, q.z) + 0.1, q.z);
      const look = a.wait > 0 ? Math.atan2(dpx, dpz) : Math.atan2(q.tx, q.tz);
      let d = look - a.p.root.rotation.y;
      while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      a.p.root.rotation.y += d * Math.min(1, dt * 5);
      a.p.root.visible = dist < 220;
      if (dist < 90) a.p.pose(dt, v > 0 ? 'walk' : 'idle', v / 1.35);
      // Endknoten an der Stadtgrenze: umdrehen
      const node = a.dir > 0 ? MAP.EDGES[a.edge].b : MAP.EDGES[a.edge].a;
      if (MAP.EXITS.includes(node) && MAP.EDGES[a.edge].path.total - a.s < 3) { a.dir = -a.dir; a.s = 3; }
    }
  }

  updateTrain(dt) {
    const t = this.trainState;
    if (t.wait > 0) { t.wait -= dt; this.train.visible = false; return; }
    this.train.visible = true;
    // Halt am Bahnhof
    const station = -140;
    let v = 24;
    const toSt = (station - t.x) * t.dir;
    if (!t.stopped && toSt > 0 && toSt < 160) v = Math.max(1.5, toSt * 0.2);
    if (!t.stopped && toSt <= 2 && toSt > -5) { t.stopped = 14; }
    if (t.stopped > 0) { t.stopped -= dt; v = 0; if (t.stopped <= 0) t.stopped = -1; }
    if (t.stopped === -1 && Math.abs(station - t.x) > 300) t.stopped = 0;
    t.v = lerp(t.v || 24, v, Math.min(1, dt * 1.5));
    t.x += t.v * t.dir * dt;
    const z = MAP.railZ(t.x);
    this.train.position.set(t.x, height(t.x, z) + 0.45, z);
    this.train.rotation.y = -Math.atan(MAP.RAIL.slope) + (t.dir < 0 ? Math.PI : 0);
    if (Math.abs(t.x) > 1650) { t.dir = -t.dir; t.wait = 50 + Math.random() * 40; t.stopped = 0; }
  }

  buildSnow() {
    const n = this.quality === 'schnell' ? 1500 : 3500, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 80; pos[i * 3 + 1] = Math.random() * 40; pos[i * 3 + 2] = (Math.random() - 0.5) * 80; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const flake = canvasTex(32, 32, (c) => { const gr = c.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 32, 32); });
    this.snow = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.22, map: flake, transparent: true, depthWrite: false, color: 0xffffff }));
    this.snow.frustumCulled = false;
    this.scene.add(this.snow);
  }

  // ------------------------------------------------------------ Zeit, Jahreszeit, Licht
  now() {
    const d = new Date();
    if (this.timeMode === 'echt') return d;
    const s = sunState(d);
    void s;
    const set = (h, m = 0) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x; };
    if (this.timeMode === 'tag') return set(12, 30);
    if (this.timeMode === 'nacht') return set(22, 30);
    // Abend: kurz nach Sonnenuntergang (je nach Jahreszeit)
    for (let m = 15 * 60; m < 22 * 60; m += 5) { const x = set(0, m); if (sunState(x).elev < -0.02) return set(0, m + 10); }
    return set(19);
  }

  applyEnvironment(force = false) {
    const date = this.now();
    const season = this.seasonMode === 'echt' ? seasonOf(date) : this.seasonMode;
    if (season !== this.season || force) {
      this.season = season;
      this.colorTerrain(season);
      this.colorRoofs(season);
      this.colorTrees(season);
      this.vineMat.color.setHex(season === 'winter' ? 0x8a7a68 : season === 'herbst' ? 0xb99a3a : 0x5f8f3a);
      this.roadMat.color.setHex(season === 'winter' ? 0xd2d6da : 0xffffff);
      this.walkMat.color.setHex(season === 'winter' ? 0xf0f3f5 : 0xffffff);
      this.plazaMat.color.setHex(season === 'winter' ? 0xf2f5f7 : 0xffffff);
      if (P.peopleReady() && !force) this.spawnPeople();
    }
    this.snowing = season === 'winter';
    this.snow.visible = this.snowing;
    const sun = sunState(date);
    this.sunInfo = sun;
    const e = sun.elev;
    const day = smooth(-0.1, 0.12, e), dusk = smooth(-0.14, 0.0, e) * (1 - smooth(0.05, 0.3, e));
    this.night = 1 - smooth(-0.12, 0.02, e);
    const over = this.snowing ? 0.55 : 0; // Schneetage sind bewölkt
    const top = new THREE.Color(0x0a1230).lerp(new THREE.Color(0x3a7fd0), day).lerp(new THREE.Color(0x9aa7b4), over * day);
    const bot = new THREE.Color(0x1a2440).lerp(new THREE.Color(0xcfe3f2), day).lerp(new THREE.Color(0xf09a58), dusk * 0.8).lerp(new THREE.Color(0xc9d0d6), over * day);
    this.skyMat.uniforms.top.value.copy(top);
    this.skyMat.uniforms.bottom.value.copy(bot);
    this.scene.fog.color.copy(bot);
    this.scene.fog.near = this.snowing ? 60 : 160;
    this.scene.fog.far = this.snowing ? 520 : 1100;
    this.hemi.intensity = lerp(0.35, 1.5, day) * (1 - over * 0.15);
    this.hemi.color.setHex(this.night > 0.5 ? 0x7f95c8 : 0xe6f2ff);
    this.hemi.groundColor.setHex(this.season === 'winter' ? 0x9aa6b0 : 0x5a6a48);
    // Sonnen-/Mondrichtung (x=Ost, z=Süd)
    const dir = new THREE.Vector3(-Math.sin(sun.az) * Math.cos(e), Math.sin(e), Math.cos(sun.az) * Math.cos(e)).normalize();
    this.sunDir = e > -0.05 ? dir : new THREE.Vector3(-dir.x, Math.max(0.35, -dir.y), -dir.z).normalize();
    this.sun.intensity = e > -0.05 ? lerp(0.2, 2.6, day) * (1 - over * 0.55) : 0.35;
    this.sun.color.setHex(e > -0.05 ? (dusk > 0.3 ? 0xffb070 : 0xfff0d8) : 0x9fb4ff);
    this.stars.material.opacity = this.night * (this.snowing ? 0.15 : 1);
    this.sunDisc.visible = e > -0.05 && !this.snowing;
    this.moon.visible = this.night > 0.3 && !this.snowing;
    this.renderer.toneMappingExposure = lerp(1.25, 1.0, day);
    // Lichter in der Stadt
    const lampsOn = smooth(-0.02, -0.1, e) > 0 ? smooth(0.02, -0.08, e) : 0;
    this.lampsOn = lampsOn;
    this.lampHeadMat.emissiveIntensity = lampsOn * 2.5;
    this.poolMat.opacity = lampsOn * 0.55;
    for (const m of this.houseMats) m.emissiveIntensity = lampsOn * 1.1;
    V.LIGHTS.emissiveIntensity = 0.2 + lampsOn * 2.2;
    this.applyPopulation();
  }

  // weniger Leute und Autos in der Nacht
  applyPopulation(force) {
    const share = this.night > 0.7 ? 0.35 : this.night > 0.3 ? 0.7 : 1;
    if (share === this.popShare && !force) return;
    this.popShare = share;
    this.vehicles.forEach((v, i) => { v.active = i < Math.ceil(this.vehicles.length * share) || (v.kind === 'bus'); });
    this.walkers.filter((w) => w.kind === 'walk').forEach((w, i, arr) => { w.active = i < Math.ceil(arr.length * share); });
    this.walkers.filter((w) => w.kind === 'stand').forEach((w, i) => { w.p.root.visible = share === 1 || i % 3 === 0; });
  }

  // ------------------------------------------------------------ Eingabe
  bindInput() {
    const cv = this.overlay;
    this.btn = {};
    const pt = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }; };
    this.onDown = (e) => {
      if (this.paused) return;
      const p = pt(e);
      for (const [k, b] of Object.entries(this.btn)) if (Math.hypot(p.x - b.x, p.y - b.y) < b.r) { this.press(k); e.preventDefault(); return; }
      if (p.x < p.w * 0.45 && p.y > p.h * 0.3 && !this.input.stick) this.input.stick = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y };
      else if (!this.input.look) this.input.look = { id: e.pointerId, x: p.x, y: p.y };
      cv.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    };
    this.onMove = (e) => {
      const p = pt(e), st = this.input.stick, lk = this.input.look;
      if (st && st.id === e.pointerId) { st.x = p.x; st.y = p.y; }
      if (lk && lk.id === e.pointerId) { this.camYaw -= (p.x - lk.x) * 0.008; this.camPitch = Math.min(0.9, Math.max(0.08, this.camPitch + (p.y - lk.y) * 0.004)); lk.x = p.x; lk.y = p.y; this.lookT = 2; }
    };
    this.onUp = (e) => {
      if (this.input.stick?.id === e.pointerId) this.input.stick = null;
      if (this.input.look?.id === e.pointerId) this.input.look = null;
    };
    cv.addEventListener('pointerdown', this.onDown);
    cv.addEventListener('pointermove', this.onMove);
    cv.addEventListener('pointerup', this.onUp);
    cv.addEventListener('pointercancel', this.onUp);
    this.onKey = (e) => {
      const down = e.type === 'keydown';
      if (down && (e.code === 'Space')) this.press('jump');
      if (down && e.code === 'KeyE') this.press('voice');
      if (down && e.code === 'Escape') this.press('pause');
      if (down) this.input.keys.add(e.code); else this.input.keys.delete(e.code);
    };
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKey);
  }

  press(k) {
    const pl = this.player;
    if (k === 'jump' && pl.ground) { pl.vy = this.heroId === 'mieze' ? 7.2 : this.heroId === 'piep' ? 6.2 : 6.6; pl.ground = false; audio.play('jump', 0.7, true); }
    if (k === 'voice') {
      audio.play(HEROES[this.heroId].voice);
      for (const w of this.walkers) if (w.kind === 'walk' && Math.hypot(w.p.root.position.x - pl.x, w.p.root.position.z - pl.z) < 9) w.wait = 2.5;
      this.hero.play('cheer'); pl.cheer = 0.8;
    }
    if (k === 'pause') { this.pause(); audio.play('click'); this.opts.onPause?.(); }
    if (k === 'time') { this.timeMode = TIME_MODES[(TIME_MODES.indexOf(this.timeMode) + 1) % TIME_MODES.length]; this.applyEnvironment(); audio.play('click'); this.say(`Tageszeit: ${TIME_NAME[this.timeMode]}`, 1.6); this.save(); }
    if (k === 'season') { this.seasonMode = SEASON_MODES[(SEASON_MODES.indexOf(this.seasonMode) + 1) % SEASON_MODES.length]; this.applyEnvironment(); audio.play('click'); this.say(`Jahreszeit: ${this.seasonMode === 'echt' ? 'wie draußen' : SEASON_NAME[this.seasonMode]}`, 1.6); this.save(); }
  }

  // ------------------------------------------------------------ Ablauf
  start() { this.last = performance.now(); this.loop = (t) => { if (this.dead) return; this.raf = requestAnimationFrame(this.loop); this.frame(t); }; this.raf = requestAnimationFrame(this.loop); }
  pause() { this.paused = true; }
  resume() { this.paused = false; this.last = performance.now(); }

  frame(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    if (!this.paused) {
      this.t += dt;
      this.envT = (this.envT || 0) - dt;
      if (this.envT <= 0) { this.envT = 10; this.applyEnvironment(); }
      this.updatePlayer(dt);
      this.updateAgents(dt);
      this.updateTrain(dt);
      this.updateWorld(dt);
      this.autoT = (this.autoT || 0) + dt;
      if (this.autoT > 4) { this.autoT = 0; this.save(); }
    }
    this.renderer.render(this.scene, this.camera);
    this.drawHud(dt);
  }

  updatePlayer(dt) {
    const pl = this.player, inp = this.input, k = inp.keys;
    let jx = 0, jy = 0;
    if (inp.stick) { const dx = inp.stick.x - inp.stick.x0, dy = inp.stick.y - inp.stick.y0, l = Math.hypot(dx, dy), m = Math.min(1, l / 60); if (l > 6) { jx = dx / l * m; jy = -dy / l * m; } }
    if (k.has('ArrowLeft') || k.has('KeyA')) jx -= 1; if (k.has('ArrowRight') || k.has('KeyD')) jx += 1;
    if (k.has('ArrowUp') || k.has('KeyW')) jy += 1; if (k.has('ArrowDown') || k.has('KeyS')) jy -= 1;
    const run = k.has('ShiftLeft') || Math.hypot(jx, jy) > 0.75;
    const mag = Math.min(1, Math.hypot(jx, jy));
    const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw), rx = Math.cos(this.camYaw), rz = -Math.sin(this.camYaw);
    let mx = fx * jy + rx * jx, mz = fz * jy + rz * jx; const ml = Math.hypot(mx, mz);
    if (ml > 0) { mx /= ml; mz /= ml; }
    const maxV = (run ? 6.5 : 2.6) * (pl.inWater ? 0.55 : 1) * (this.heroId === 'piep' ? 1.05 : 1);
    pl.speed = lerp(pl.speed, mag > 0.05 ? maxV * Math.max(0.4, mag) : 0, Math.min(1, dt * 8));
    if (ml > 0) {
      let d = Math.atan2(mx, mz) - pl.face; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      pl.face += d * Math.min(1, dt * 12);
    }
    const vx = Math.sin(pl.face) * pl.speed + (pl.pushX || 0), vz = Math.cos(pl.face) * pl.speed + (pl.pushZ || 0);
    if (pl.pushX) { pl.pushX *= Math.max(0, 1 - dt * 3); pl.pushZ *= Math.max(0, 1 - dt * 3); }
    pl.bump = Math.max(0, pl.bump - dt);
    // Bewegung mit Kollision (x und z getrennt → an Wänden entlanggleiten)
    const r = 0.35;
    const tryMove = (nx, nz) => {
      if (nx < MAP.BOUNDS.minX || nx > MAP.BOUNDS.maxX || nz > MAP.BOUNDS.maxZ) return false;
      if (nz < MAP.DONAU_Z + 12 && height(nx, nz) < -0.25) { if (!this.deepMsg) { this.say('Zu tief! Die Donau ist nur zum Anschauen.', 2); this.deepMsg = 3; } return false; }
      if (this.blocked(nx, nz, r)) return false;
      const step = height(nx, nz) - pl.y;
      if (step > 1.2 && pl.ground) return false;
      return true;
    };
    this.deepMsg = Math.max(0, (this.deepMsg || 0) - dt);
    const nx = pl.x + vx * dt, nz = pl.z + vz * dt;
    if (tryMove(nx, pl.z)) pl.x = nx;
    if (tryMove(pl.x, nz)) pl.z = nz;
    // Höhe & Springen
    const g = height(pl.x, pl.z);
    const water = MAP.distToPolyline(pl.x, pl.z, MAP.CREEK) < 2.4;
    if (water && !pl.inWater && pl.ground) audio.play('splash', 0.6);
    pl.inWater = water;
    const floor = this.onPlaza(pl.x, pl.z) ? g + 0.14 : this.onRoad(pl.x, pl.z) ? g + 0.16 : g;
    pl.vy -= 20 * dt; pl.y += pl.vy * dt;
    if (pl.y <= floor) { if (!pl.ground && pl.vy < -4) audio.play('step', 0.5); pl.y = floor; pl.vy = 0; pl.ground = true; }
    else if (pl.y > floor + 0.25) pl.ground = false;
    else if (pl.ground) pl.y = floor;
    // Figur
    const h = this.hero;
    h.root.position.set(pl.x, pl.y, pl.z);
    h.root.rotation.y = pl.face;
    this.heroLight.position.set(pl.x + Math.sin(this.camYaw) * 2, pl.y + 2.2, pl.z + Math.cos(this.camYaw) * 2);
    this.heroLight.intensity = (this.night || 0) * 6;
    pl.cheer = Math.max(0, pl.cheer - dt);
    let anim = 'idle', speed = 1;
    if (pl.bump > 0.5) anim = 'hurt';
    else if (!pl.ground) anim = pl.vy > 0 ? 'jump' : 'fall';
    else if (pl.cheer > 0) anim = 'cheer';
    else if (pl.speed > 3.2) { anim = 'run'; speed = pl.speed / 6.5; }
    else if (pl.speed > 0.3) { anim = 'walk'; speed = pl.speed / 2.4; }
    h.play(anim, { speed });
    h.update(dt);
    // Kamera folgt (dreht sich langsam hinter die Laufrichtung, wenn nicht gezogen wird)
    this.lookT = Math.max(0, (this.lookT || 0) - dt);
    if (pl.speed > 1 && this.lookT <= 0 && !inp.look) {
      let d = (pl.face + Math.PI) - this.camYaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      this.camYaw += d * Math.min(1, dt * 1.2) * Math.min(1, pl.speed / 4);
    }
    const dist = 6.5 + (pl.speed > 4 ? 0.8 : 0), cp = Math.cos(this.camPitch), spch = Math.sin(this.camPitch);
    let cx = pl.x + Math.sin(this.camYaw) * dist * cp, cz = pl.z + Math.cos(this.camYaw) * dist * cp, cy = pl.y + 1.2 + dist * spch;
    cy = Math.max(cy, height(cx, cz) + 1.2);
    // Kamera nicht in Häusern verschwinden lassen
    for (let k = 1; k <= 14; k++) {
      const f = k / 14, x = pl.x + (cx - pl.x) * f, z = pl.z + (cz - pl.z) * f, yy = pl.y + 1 + (cy - pl.y - 1) * f;
      if (this.blocked(x, z, 0.4, yy)) { const f2 = Math.max(0.12, (k - 1.5) / 14); cx = pl.x + (cx - pl.x) * f2; cz = pl.z + (cz - pl.z) * f2; cy = pl.y + 1 + (cy - pl.y - 1) * f2 + (1 - f2) * 1.5; break; }
    }
    const cam = this.camera;
    if (!this.camInit) { cam.position.set(cx, cy, cz); this.camInit = true; }
    cam.position.lerp(new THREE.Vector3(cx, cy, cz), Math.min(1, dt * 8));
    cam.lookAt(pl.x, pl.y + 1, pl.z);
    // Orte & Pfotenmarken
    this.checkPlaces();
    for (const p of this.paws) {
      if (this.found.has(p.i)) continue;
      if (Math.hypot(pl.x - p.x, pl.z - p.z) < 1.6 && Math.abs(pl.y + 0.6 - p.y) < 2) {
        this.found.add(p.i); p.holder.visible = false; pl.cheer = 1.4;
        audio.play('star');
        const n = this.found.size, total = this.paws.length;
        if (n === total) { audio.play('fanfare'); this.say(`Geschafft! Alle ${total} Pfotenmarken gefunden – Professor Zahnrads Plan ist geplatzt!`, 6); }
        else this.say(`Pfotenmarke ${p.hint} gefunden! Noch ${total - n}.`, 3);
        this.save();
      }
    }
  }

  onRoad(x, z) { for (const e of MAP.EDGES) if (MAP.distToPolyline(x, z, e.path.pts) < e.w / 2 + 0.2) return true; return false; }
  onPlaza(x, z) { for (const p of MAP.PLACES) if (p.plaza && Math.hypot(x - p.x, z - p.z) < p.plaza) return true; return false; }

  checkPlaces() {
    const pl = this.player;
    let here = null;
    for (const p of MAP.PLACES) if (Math.hypot(pl.x - p.x, pl.z - p.z) < p.r) { here = p; break; }
    if (!here && pl.z < -400) here = MAP.PLACES.find((p) => p.id === 'donau');
    if (here?.id !== this.place?.id) {
      this.place = here;
      if (here) {
        if (!this.visited.has(here.id)) { this.visited.add(here.id); audio.play('checkpoint'); this.say(`Neu entdeckt: ${here.name}!`, 3); this.save(); }
        else this.say(`📍 ${here.name}`, 2);
      }
    }
    // Straßenname, wenn man auf einer Straße steht
    let street = null;
    for (const e of MAP.EDGES) if (MAP.distToPolyline(pl.x, pl.z, e.path.pts) < e.w / 2 + 3) { street = e.name; break; }
    this.street = street;
  }

  updateWorld(dt) {
    const pl = this.player;
    for (const p of this.paws) if (p.holder.visible) { p.spin.rotation.y += dt * 2; p.spin.position.y = Math.sin(this.t * 2 + p.i) * 0.15; }
    this.waterTex.offset.x += dt * 0.01;
    this.ship.position.x += dt * 3; if (this.ship.position.x > 2200) this.ship.position.x = -2200;
    // Licht folgt dem Spieler
    const sd = this.sunDir || new THREE.Vector3(0.3, 1, 0.3);
    this.sun.target.position.set(pl.x, pl.y, pl.z);
    this.sun.position.set(pl.x + sd.x * 200, pl.y + sd.y * 200, pl.z + sd.z * 200);
    this.sky.position.copy(this.camera.position);
    this.stars.position.copy(this.camera.position);
    this.sunDisc.position.copy(this.camera.position).addScaledVector(sd, 3000);
    this.moon.position.copy(this.camera.position).addScaledVector(sd, 3000);
    // Straßenlaternen: die nächsten bekommen echtes Licht
    this.lampT = (this.lampT || 0) - dt;
    if (this.lampT <= 0) {
      this.lampT = 0.4;
      const near = this.lampsOn > 0 ? this.lamps.map((l) => ({ l, d: Math.hypot(l.x - pl.x, l.z - pl.z) })).sort((a, b) => a.d - b.d).slice(0, this.lampLights.length) : [];
      this.lampLights.forEach((L, i) => {
        const n = near[i];
        if (!n || n.d > 70) { L.intensity = 0; return; }
        L.position.set(n.l.x + Math.sin(n.l.yaw) * 0.5, n.l.y + 4.7, n.l.z + Math.cos(n.l.yaw) * 0.5);
        L.intensity = this.lampsOn * 28;
      });
    }
    // Schnee um die Kamera
    if (this.snowing) {
      const p = this.snow.geometry.attributes.position, cam = this.camera.position, a = p.array;
      for (let i = 0; i < a.length; i += 3) {
        a[i + 1] -= dt * 1.3; a[i] += Math.sin(this.t * 0.7 + i) * dt * 0.25;
        if (a[i + 1] < -2) a[i + 1] += 40;
      }
      p.needsUpdate = true;
      this.snow.position.set(Math.round(cam.x / 80) * 80 * 0 + cam.x, cam.y - 15, cam.z);
    }
  }

  // ------------------------------------------------------------ Anzeige
  resize() {
    const r = this.overlay.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    const dpr = this.quality === 'schnell' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const od = Math.min(window.devicePixelRatio || 1, 2);
    this.overlay.width = Math.round(w * od); this.overlay.height = Math.round(h * od);
    this.od = od; this.W = w; this.H = h;
  }

  say(text, dur = 3) { this.messages.push({ text, t: dur, max: dur }); if (this.messages.length > 3) this.messages.shift(); }

  buildMinimap() {
    const S = 0.25; // Pixel pro Meter
    const W = Math.round((MAP.BOUNDS.maxX - MAP.BOUNDS.minX) * S), H = Math.round((MAP.BOUNDS.maxZ - MAP.BOUNDS.minZ + 200) * S);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const X = (x) => (x - MAP.BOUNDS.minX) * S, Z = (z) => (z - MAP.BOUNDS.minZ + 200) * S;
    g.fillStyle = '#8fbf6a'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#5d8f4a'; g.fillRect(0, Z(380), W, H);
    g.fillStyle = '#5e9fc4'; g.fillRect(0, Z(-700), W, Z(MAP.DONAU_Z) - Z(-700));
    g.strokeStyle = '#5e9fc4'; g.lineWidth = 2.5; g.beginPath(); MAP.CREEK.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke();
    g.strokeStyle = '#6b6b6b'; g.setLineDash([3, 3]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(-1400), Z(MAP.railZ(-1400))); g.lineTo(X(1600), Z(MAP.railZ(1600))); g.stroke(); g.setLineDash([]);
    for (const e of MAP.EDGES) { g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(2, e.w * S * 1.6); g.lineCap = 'round'; g.beginPath(); MAP.edgePoints(e).forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke(); }
    g.fillStyle = '#ece4d2'; for (const p of MAP.PLACES) if (p.plaza) { g.beginPath(); g.arc(X(p.x), Z(p.z), p.plaza * S, 0, 7); g.fill(); }
    g.fillStyle = '#d9a35b'; g.save(); g.translate(X(255), Z(-15)); g.rotate(0.55); g.fillRect(-26 * 0.6, -6, 52 * 0.6, 12); g.restore();
    g.fillStyle = 'rgba(160,120,90,0.65)'; for (const h of this.houses) g.fillRect(X(h.x) - 1.3, Z(h.z) - 1.3, 2.6, 2.6);
    this.mini = { c, X, Z, S };
  }

  drawHud(dt) {
    const g = this.ctx, od = this.od, W = this.W, H = this.H;
    g.setTransform(od, 0, 0, od, 0, 0);
    g.clearRect(0, 0, W, H);
    const font = (s, w = 800) => `${w} ${s}px ${getComputedStyle(document.body).getPropertyValue('--font') || 'Arial'}`;
    if (!this.fontName) this.fontName = getComputedStyle(document.body).fontFamily || 'Arial';
    const F = (s, w = 800) => `${w} ${s}px ${this.fontName}`;
    void font;
    const pill = (x, y, w, h, fill = 'rgba(20,28,40,0.62)') => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); };
    // Zähler oben links (neben Pause)
    this.btn.pause = { x: 34, y: 34, r: 26 };
    g.fillStyle = 'rgba(20,28,40,0.62)'; g.beginPath(); g.arc(34, 34, 24, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.fillRect(26, 23, 5, 22); g.fillRect(37, 23, 5, 22);
    pill(66, 14, 230, 40);
    g.fillStyle = '#ffd23f'; g.font = F(20); g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillText(`🐾 ${this.found.size}/${this.paws.length}`, 80, 35);
    g.fillStyle = '#ffffff'; g.fillText(`📍 ${this.visited.size}/${MAP.PLACES.length} Orte`, 170, 35);
    // Ort / Straße
    const label = this.place ? this.place.name : this.street;
    if (label) { g.font = F(17, 700); const tw = g.measureText(label).width; pill(66, 60, tw + 28, 30, 'rgba(31,95,168,0.85)'); g.fillStyle = '#fff'; g.fillText(label, 80, 76); }
    // Minimap oben rechts
    const R = Math.min(78, W * 0.1), mx = W - R - 16, my = R + 16, pl = this.player, m = this.mini;
    g.save(); g.beginPath(); g.arc(mx, my, R, 0, 7); g.clip();
    const zoom = 1.4;
    g.translate(mx, my); g.scale(zoom, zoom);
    g.drawImage(m.c, -m.X(pl.x), -m.Z(pl.z));
    for (const p of this.paws) if (!this.found.has(p.i)) { const dx = (p.x - pl.x) * m.S, dz = (p.z - pl.z) * m.S; g.fillStyle = '#ffcf3a'; g.strokeStyle = '#7a5a00'; g.lineWidth = 1; g.beginPath(); g.arc(dx, dz, 3, 0, 7); g.fill(); g.stroke(); }
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3; g.beginPath(); g.arc(mx, my, R, 0, 7); g.stroke();
    g.save(); g.translate(mx, my); g.rotate(-pl.face + Math.PI);
    g.fillStyle = '#e84538'; g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 3); g.lineTo(-6, 7); g.closePath(); g.fill(); g.restore();
    g.fillStyle = '#fff'; g.font = F(12, 800); g.textAlign = 'center'; g.fillText('N', mx, my - R + 10);
    // Uhr + Jahreszeit (antippen zum Umschalten)
    const d = this.now(), hh = String(d.getHours()).padStart(2, '0'), mm = String(d.getMinutes()).padStart(2, '0');
    const sIcon = { winter: '❄️', fruehling: '🌸', sommer: '☀️', herbst: '🍂' }[this.season];
    const tIcon = this.night > 0.5 ? '🌙' : '🕒';
    g.font = F(15, 700); g.textAlign = 'center';
    const y1 = my + R + 22;
    pill(mx - 70, y1 - 14, 140, 28); g.fillStyle = '#fff'; g.fillText(`${tIcon} ${hh}:${mm} · ${TIME_NAME[this.timeMode]}`, mx, y1 + 1);
    this.btn.time = { x: mx, y: y1, r: 22 };
    const y2 = y1 + 34;
    pill(mx - 70, y2 - 14, 140, 28); g.fillStyle = '#fff'; g.fillText(`${sIcon} ${SEASON_NAME[this.season]}${this.seasonMode === 'echt' ? '' : ' ✎'}`, mx, y2 + 1);
    this.btn.season = { x: mx, y: y2, r: 22 };
    // Nachrichten
    let y = 112;
    for (const msg of this.messages) {
      msg.t -= dt;
      const a = Math.min(1, msg.t / 0.4, (msg.max - msg.t) / 0.25 + 0.2);
      g.globalAlpha = Math.max(0, a);
      g.font = F(18, 700); g.textAlign = 'center';
      const lines = wrap(g, msg.text, Math.min(W - 60, 620));
      const bh = lines.length * 24 + 16;
      g.fillStyle = 'rgba(255,255,255,0.93)'; g.beginPath(); g.roundRect(W / 2 - Math.min(W - 40, 660) / 2, y, Math.min(W - 40, 660), bh, 14); g.fill();
      g.fillStyle = '#16202c'; lines.forEach((l, i) => g.fillText(l, W / 2, y + 20 + i * 24));
      y += bh + 8;
      g.globalAlpha = 1;
    }
    this.messages = this.messages.filter((m2) => m2.t > 0);
    // Steuerung
    const st = this.input.stick;
    const sx = st ? st.x0 : 120, sy = st ? st.y0 : H - 120;
    g.globalAlpha = st ? 0.55 : 0.3;
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(sx, sy, 62, 0, 7); g.fill();
    g.globalAlpha = 0.85; g.fillStyle = '#1f5fa8';
    let kx = sx, ky = sy;
    if (st) { const dx = st.x - st.x0, dy = st.y - st.y0, l = Math.hypot(dx, dy), k = Math.min(1, 60 / Math.max(1, l)); kx = sx + dx * k; ky = sy + dy * k; }
    g.beginPath(); g.arc(kx, ky, 28, 0, 7); g.fill();
    g.globalAlpha = 1;
    const btn = (key, x, yy, r, color, draw) => { this.btn[key] = { x, y: yy, r }; g.fillStyle = color; g.beginPath(); g.arc(x, yy, r, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3; g.stroke(); draw(x, yy); };
    btn('jump', W - 80, H - 90, 46, 'rgba(76,175,80,0.9)', (x, yy) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x, yy - 18); g.lineTo(x + 18, yy + 4); g.lineTo(x + 7, yy + 4); g.lineTo(x + 7, yy + 18); g.lineTo(x - 7, yy + 18); g.lineTo(x - 7, yy + 4); g.lineTo(x - 18, yy + 4); g.closePath(); g.fill(); });
    btn('voice', W - 175, H - 60, 34, 'rgba(255,152,0,0.9)', (x, yy) => { g.font = F(26); g.textAlign = 'center'; g.fillText('🐾', x, yy + 2); });
    if (!this.hintShown && this.t < 9) { g.font = F(14, 700); g.fillStyle = 'rgba(255,255,255,0.85)'; g.textAlign = 'left'; g.fillText('Links ziehen = laufen · rechts wischen = umschauen', 20, H - 200); }
  }

  save() {
    const pl = this.player;
    if (!pl) return;
    this.opts.onSave?.({ x: Math.round(pl.x * 10) / 10, z: Math.round(pl.z * 10) / 10, face: pl.face, camYaw: this.camYaw, paws: [...this.found], places: [...this.visited], timeMode: this.timeMode, seasonMode: this.seasonMode, savedAt: Date.now() });
  }

  destroy() {
    this.save();
    this.dead = true;
    cancelAnimationFrame(this.raf);
    const cv = this.overlay;
    cv.removeEventListener('pointerdown', this.onDown); cv.removeEventListener('pointermove', this.onMove);
    cv.removeEventListener('pointerup', this.onUp); cv.removeEventListener('pointercancel', this.onUp);
    window.removeEventListener('keydown', this.onKey); window.removeEventListener('keyup', this.onKey);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVis);
    window.removeEventListener('pagehide', this.onHide);
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    this.renderer.renderLists.dispose();
    sharedCanvas?.remove();
    this.overlay.parentNode?.classList.remove('city');
    this.ctx.setTransform(1, 0, 0, 1, 0, 0); this.ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
  }
}

function wrap(g, text, maxW) {
  const words = text.split(' '), lines = [];
  let line = '';
  for (const w of words) { const t = line ? `${line} ${w}` : w; if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  return lines;
}
