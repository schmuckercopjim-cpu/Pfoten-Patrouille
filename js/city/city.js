// „Stadt erkunden“: frei begehbares Klosterneuburg in 3D (Kamera hinter der Figur).
// Verkehr, Fußgänger, echte Tageszeit, Jahreszeit mit Schnee, Pfotenmarken-Suche.
import * as THREE from '../three/three.module.js';
import { mergeGeometries } from '../three/BufferGeometryUtils.js';
import * as MAP from './map.js';
import * as B from './buildings.js';
import * as L from '../game3d/landmarks.js';
import * as V from './vehicles.js';
import * as P from './people.js';
import * as PR from './props.js';
import { heroInstance, heroHeight } from '../heroes3d.js';
import * as audio from '../audio.js';
import * as store from '../storage.js';
import { HEROES } from '../config.js';
import { BIKE_GEO, TRIKE_GEO, MOTO_GEO, PLANE_GEO, CAR_GEO } from '../heroes3d.js';
import { installTransit } from './transitsys.js';
import * as T from './transit.js';
import { CitySound } from './sound.js';
import { installFlight, buildPlane } from './flight.js';
import { installClimb, CLIMB_LOW } from './climb.js';
import { installMissions } from './missions.js';

const { height } = MAP;
const HERO_H = { bello: 1.15, mieze: 1.0, piep: 0.78 };
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const lerp = (a, b, k) => a + (b - a) * k;
const rnd = P.mulberry(20261214);
const range = (a, b) => a + (b - a) * rnd();

let sharedRenderer = null, sharedCanvas = null;
// Fahrbare Dinge: Geschwindigkeit (m/s), Sitzhöhe, Pose der Figur, Springen erlaubt?
// Leistungsstufen: 0 = schönste Grafik … 4 = am flüssigsten. Wird während des Spiels automatisch angepasst.
const PERF = [
  { dpr: 1.5, sm: 2048, shEvery: 1, peopleR: 120, animR: 80, shadowPeople: 45, treeR: 130, rideR: 220, hud: 2 },
  { dpr: 1.25, sm: 2048, shEvery: 1, peopleR: 85, animR: 60, shadowPeople: 25, treeR: 110, rideR: 160, hud: 2 },
  { dpr: 1.0, sm: 1024, shEvery: 1, peopleR: 65, animR: 45, shadowPeople: 0, treeR: 90, rideR: 120, hud: 1.5 },
  { dpr: 0.85, sm: 1024, shEvery: 1, peopleR: 50, animR: 35, shadowPeople: 0, treeR: 70, rideR: 90, hud: 1.5 },
  { dpr: 0.7, sm: 512, shEvery: 1, peopleR: 38, animR: 26, shadowPeople: 0, treeR: 55, rideR: 70, hud: 1.25 },
];
const IS_TABLET = /iPad|iPhone|Android/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const RIDE = {
  bike: { gas: true, name: 'Fahrrad', icon: '🚲', v: 11, lift: 0, pose: 'ride', jump: false },
  trike: { gas: true, name: 'Dreirad', icon: '🚲', v: 5.5, lift: 0, pose: 'ride', jump: false },
  scooter: { name: 'Scooter', icon: '🛴', v: 9, lift: 0.12, pose: 'scoot', jump: true },
  skate: { name: 'Skateboard', icon: '🛹', v: 8, lift: 0.14, pose: 'skate', jump: true },
  cabrio: { gas: true, name: 'Cabrio', icon: '🚗', v: 17, lift: 0, pose: 'ride', jump: false, car: true, offroad: 0.5 },
  buggy: { gas: true, name: 'Geländebuggy', icon: '🏎️', v: 14, lift: 0, pose: 'ride', jump: false, car: true, offroad: 1.05 },
  plane: { name: 'Polizeiflugzeug', icon: '✈️', v: 14, lift: 0, pose: 'ride', jump: false, fly: true },
  moto: { gas: true, name: 'goldenen Motorrad', icon: '🏍️', v: 20, lift: 0, pose: 'ride', jump: false, label: 'Goldenes Motorrad' },
};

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
  g.fillStyle = '#74777b'; g.fillRect(0, 0, w, h); speckle(g, w, h, 3000, 0.25);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  for (let y = 0; y < h; y += 64) g.fillRect(w / 2 - 2, y, 4, 32);
  g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(4, 0, 3, h); g.fillRect(w - 7, 0, 3, h);
});
const asphaltPlain = () => canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#7a7d81'; g.fillRect(0, 0, w, h); speckle(g, w, h, 2500, 0.25); });
// Polygon (mit Löchern) aufs Gelände legen: triangulieren und fein unterteilen
function drapePolygon(poly, holes, yOff, lift = 0, uvScale = 1 / 3) {
  const contour = poly.map(([x, z]) => new THREE.Vector2(x, z)), hs = holes.map((h) => h.map(([x, z]) => new THREE.Vector2(x, z)));
  let faces; try { faces = THREE.ShapeUtils.triangulateShape(contour, hs); } catch { return null; }
  if (!faces.length) return null;
  const all = [...contour, ...hs.flat()];
  let tris = faces.map((f) => f.map((i) => [all[i].x, all[i].y]));
  for (let it = 0; it < 6; it++) { // unterteilen bis Kanten < 8 m
    const out = []; let split = false;
    for (const [a, b, c] of tris) {
      const l = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(b[0] - c[0], b[1] - c[1]), Math.hypot(c[0] - a[0], c[1] - a[1]));
      if (l < 8) { out.push([a, b, c]); continue; }
      split = true;
      const ab = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], bc = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2], ca = [(c[0] + a[0]) / 2, (c[1] + a[1]) / 2];
      out.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
    }
    tris = out; if (!split || tris.length > 20000) break;
  }
  // Wasser: ebene Fläche auf Höhe des tiefsten Punkts
  let flat = null;
  if (yOff == null) { flat = Infinity; for (const [x, z] of poly) flat = Math.min(flat, height(x, z)); flat += 0.15; }
  const pos = [], uv = [];
  for (const t of tris) {
    const [a, b, c] = t;
    const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const order = cross > 0 ? [a, c, b] : [a, b, c];
    for (const [x, z] of order) { pos.push(x, flat ?? height(x, z) + yOff + lift, z); uv.push(x * uvScale, z * uvScale); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
// Bogenpflaster (Segmentbögen aus kleinen Granitsteinen) wie in der Hundskehle
const fanTex = () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#6f7275'; g.fillRect(0, 0, w, h);
  const R = 64;
  for (let row = -1; row < 5; row++) for (let col = -1; col < 5; col++) {
    const cx = col * R + (row % 2 ? R / 2 : 0), cy = row * R * 0.5;
    for (let r = 8; r < R * 0.72; r += 7) for (let a = -1.0; a <= 1.0; a += 7 / r) {
      const x = cx + Math.sin(a) * r, y = cy + Math.cos(a) * r, v = 95 + Math.random() * 45;
      g.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      g.save(); g.translate(((x % w) + w) % w, ((y % h) + h) % h); g.rotate(-a); g.fillRect(-3, -3, 5.4, 5.4); g.restore();
    }
  }
}, [1, 1]);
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
      const y = yFn ? yFn(P[i][0], P[i][1]) : Math.max(MAP.roadHeight(x, z), MAP.roadHeight(P[i][0], P[i][1])) + yOff;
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
let cityData = null;
/** Stadtdaten (OpenStreetMap-Auszug) einmal laden */
export async function loadCityData() {
  if (!cityData) cityData = await (await fetch('assets/city/klosterneuburg.json')).json();
  return cityData;
}

export class CityMode {
  constructor(overlay, opts) {
    this.overlay = overlay; this.opts = opts;
    this.ctx = overlay.getContext('2d');
    this.heroId = opts.hero || 'bello';
    this.quality = opts.quality || 'scharf';
    this.data = opts.data;
    this.map = MAP; this.THREE = THREE;
    let sv = opts.save || {};
    if (sv.mapV !== MAP.MAP_VERSION) sv = { timeMode: sv.timeMode, seasonMode: sv.seasonMode };
    this.found = new Set(sv.paws || []);
    this.visited = new Set(sv.places || []);
    this.timeMode = sv.timeMode || 'echt';
    this.seasonMode = sv.seasonMode || 'echt';
    this.paused = false;
    this.perfLevel = this.quality === 'schnell' || IS_TABLET ? 3 : 0; this.perfMin = this.perfLevel === 0 ? 0 : 2; this.perf = PERF[this.perfLevel]; // iPad: von Anfang an auf flüssig
    this.messages = [];
    this.t = 0;
    this.setupRenderer();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.3, 6000);
    this.build();
    // Spieler
    // Start immer am Rathausplatz (Fortschritt wie Pfotenmarken und Orte bleibt gespeichert)
    const start = { x: -45, z: 232 };
    this.player = { x: start.x, z: start.z, y: height(start.x, start.z), vy: 0, ground: true, speed: 0, face: Math.PI, cheer: 0, bump: 0, inWater: false };
    this.camYaw = 0.2;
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
    this.loadProps();
    this.say(`Kommissarin Klecks: Professor Zahnrad hat ${MAP.PAWS.length} goldene Pfotenmarken in Klosterneuburg versteckt. Findet sie alle!`, 6);
    if (sv.x != null) this.say('Willkommen zurück am Rathausplatz! Deine gefundenen Pfotenmarken und Orte sind gespeichert.', 3);
    this.say('Stadtplan: © OpenStreetMap-Mitwirkende · Gelände: EU-DEM (Copernicus)', 4);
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
    const s = this.scene, D = this.data;
    this.colliders = []; this.grid = new Map();
    MAP.setCreek(D.creek || []);
    // Himmel
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } },
      vertexShader: 'varying float vY; void main(){ vY = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying float vY; void main(){ float k = smoothstep(-0.05, 0.45, vY); gl_FragColor = vec4(mix(bottom, top, k), 1.0); }',
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 24, 12), this.skyMat); s.add(this.sky);
    const sp = [];
    for (let i = 0; i < 900; i++) { const a = rnd() * Math.PI * 2, e = 0.08 + rnd() * 1.4; sp.push(Math.cos(a) * Math.cos(e) * 3500, Math.sin(e) * 3500, Math.sin(a) * Math.cos(e) * 3500); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
    s.add(this.stars);
    this.sunDisc = new THREE.Mesh(new THREE.SphereGeometry(70, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff1c4, fog: false }));
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(55, 16, 12), new THREE.MeshBasicMaterial({ color: 0xe8eefc, fog: false }));
    s.add(this.sunDisc, this.moon);
    this.hemi = new THREE.HemisphereLight(0xdfefff, 0x5a6a48, 1.4); s.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0d8, 2.5);
    this.sun.castShadow = true;
    const sm = this.perf.sm || 1024;
    this.sun.shadow.mapSize.set(sm, sm);
    Object.assign(this.sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 600 });
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05;
    s.add(this.sun, this.sun.target);
    s.fog = new THREE.Fog(0xcfe0ec, 150, 900);
    this.lampLights = [];
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffc98a, 0, 28, 1.6); s.add(l); this.lampLights.push(l); }

    this.buildRoads();       // zuerst: Gelände-Farben, Bäume und Schilder brauchen Wege, Flächen und Gebäude
    this.buildAreas();
    this.takeShopBuilding();
    this.buildBuildings();
    this.buildTerrain();
    this.buildWater();
    this.buildBarriers();
    this.buildSupermarket();
    this.buildLandmarks();
    this.buildTrees();
    this.buildLamps();
    this.buildSigns();
    this.buildHouseNumbers();
    this.buildRail();
    this.buildPaws();
    this.buildTraffic();
    this.buildSnow();
    this.buildMinimap();
    this.collectDetails();
  }

  addBox(x, z, hw, hd, yaw, top) { this.addCollider({ type: 'box', x, z, hw, hd, c: Math.cos(yaw), s: Math.sin(yaw), r: Math.hypot(hw, hd), top }); }
  addCircle(x, z, r, top) { this.addCollider({ type: 'circle', x, z, r, top }); }
  addCollider(c) {
    this.colliders.push(c);
    const r = c.r, x0 = Math.floor((c.x - r) / 40), x1 = Math.floor((c.x + r) / 40), z0 = Math.floor((c.z - r) / 40), z1 = Math.floor((c.z + r) / 40);
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
      const k = gx * 10007 + gz; if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(c);
    }
  }
  near(x, z) { return this.grid.get(Math.floor(x / 40) * 10007 + Math.floor(z / 40)) || []; }
  inPolyC(x, z, c) { return B.inPoly(x, z, c.poly) && !c.holes.some((h) => B.inPoly(x, z, h)); }

  blocked(x, z, r, y = -Infinity) {
    for (const c of this.near(x, z)) {
      if (c.top != null && y > c.top) continue;
      if (c.bot != null && y < c.bot) continue; // z. B. Brückengeländer: darunter frei durchfahren
      if (c.type === 'circle') { if (Math.hypot(x - c.x, z - c.z) < c.r + r) return c; continue; }
      if (c.type === 'poly') {
        if (x < c.x0 - r || x > c.x1 + r || z < c.z0 - r || z > c.z1 + r) continue;
        const inHole = c.holes.some((h) => B.inPoly(x, z, h) && B.distPolyEdge(x, z, h) > r);
        if (inHole) continue;
        if (B.inPoly(x, z, c.poly) || B.distPolyEdge(x, z, c.poly) < r) return c;
        if (c.holes.some((h) => B.distPolyEdge(x, z, h) < r)) return c;
        continue;
      }
      const dx = x - c.x, dz = z - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
      if (Math.abs(lx) < c.hw + r && Math.abs(lz) < c.hd + r) return c;
    }
    return null;
  }

  // Straßen-Index (für Gelände-Farbe, Bäume, „bin ich auf der Straße?“)
  roadIndex() {
    this.roadGrid = new Map();
    this.roadList.forEach((rd, i) => {
      for (let k = 0; k < rd.p.length - 1; k++) {
        const [ax, az] = rd.p[k], [bx, bz] = rd.p[k + 1];
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 10));
        for (let j = 0; j <= n; j++) {
          const key = Math.floor((ax + (bx - ax) * j / n) / 20) * 10007 + Math.floor((az + (bz - az) * j / n) / 20);
          if (!this.roadGrid.has(key)) this.roadGrid.set(key, new Set());
          this.roadGrid.get(key).add(i);
        }
      }
    });
  }
  roadsAt(x, z) {
    const s = this.roadGrid.get(Math.floor(x / 20) * 10007 + Math.floor(z / 20));
    if (!s) return [];
    const out = [];
    for (const i of s) { const rd = this.roadList[i]; if (MAP.distToPolyline(x, z, rd.p) < rd.w / 2 + 0.1) out.push(rd); }
    return out;
  }
  roadAt(x, z, extra = 0) {
    const s = this.roadGrid.get(Math.floor(x / 20) * 10007 + Math.floor(z / 20));
    if (!s) return null;
    let best = null, bd = Infinity;
    for (const i of s) { const rd = this.roadList[i], d = MAP.distToPolyline(x, z, rd.p) - rd.w / 2; if (d < extra && d < bd) { bd = d; best = rd; } }
    return best;
  }

  buildTerrain() {
    const mk = (W, D, step, cx, cz, sink) => {
      const geo = new THREE.PlaneGeometry(W, D, Math.round(W / step), Math.round(D / step));
      geo.rotateX(-Math.PI / 2); geo.translate(cx, 0, cz);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        let y = height(x, z) - (sink && Math.abs(x) < 760 && z > -500 && z < 540 ? sink : 0);
        if (!sink && step > 1.5 && this.patchRects.some((R) => x > R[0] && x < R[1] && z > R[2] && z < R[3])) y -= 30; // wird vom feinen Stück darüber ersetzt
        p.setY(i, y);
      }
      geo.computeVertexNormals();
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3), 3));
      return geo;
    };
    const fine = this.quality === 'schnell' ? 8 : 5;
    // feines 1-m-Gelände rund um den Hohlweg Hundskehle (sonst ragt das grobe Raster in den Einschnitt)
    this.patchRect = this.quality === 'schnell' ? [-216, -112, 88, 200] : [-210, -115, 95, 200];
    this.patchRects = [this.patchRect, [-52, 38, -348, -266]]; // + Bahnunterführung Rollfährestraße
    this.terrainGeos = [mk(1600, 1100, fine, 0, 20, 0), mk(6000, 5000, 60, 0, 0, 14), ...this.patchRects.map((R) => mk(R[1] - R[0], R[3] - R[2], 1, (R[0] + R[1]) / 2, (R[2] + R[3]) / 2, 0))];
    const grass = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); speckle(g, w, h, 4000, 0.22); }, [300, 200]);
    this.terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: grass, roughness: 0.95 });
    for (const g of this.terrainGeos) { const m = new THREE.Mesh(g, this.terrainMat); m.receiveShadow = true; this.scene.add(m); }
    // Flächen-Typ je Geländepunkt vorberechnen (Park, Wald, Stadtboden)
    const parks = this.data.areas.filter((a) => a.k === 'park' || a.k === 'forest');
    this.terrainKind = this.terrainGeos.map((geo) => {
      const p = geo.attributes.position, out = new Uint8Array(p.count);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        let k = 0; // 0 = Wiese
        for (const a of parks) if (a.bb && x > a.bb[0] && x < a.bb[1] && z > a.bb[2] && z < a.bb[3] && B.inPoly(x, z, a.p)) { k = a.k === 'forest' ? 2 : 1; break; }
        if (!k && this.townGround(x, z)) k = 3;
        if (!k && (z > 480 || x < -800 || x > 800)) k = 2;
        out[i] = k;
      }
      return out;
    });
  }
  // Stadtboden: dicht bebaut (Höfe, Pflaster) – grob über die Gebäudedichte
  townGround(x, z) {
    let n = 0;
    for (const c of this.near(x, z)) if (c.type === 'poly' && Math.abs(c.x - x) < 25 && Math.abs(c.z - z) < 25) n++;
    return n >= 3;
  }

  colorTerrain(season) {
    const col = new THREE.Color();
    const C = {
      winter: [0xeef3f7, 0xe8eef2, 0xdde5ea, 0xd8dcde], fruehling: [0x86b85e, 0x79b04f, 0x4f8a3e, 0xb7b0a2],
      sommer: [0x74a24a, 0x6a9c42, 0x46753a, 0xb5ad9f], herbst: [0x8f9c4c, 0x8a9a46, 0x6f6a35, 0xb1a998],
    }[season];
    this.terrainGeos.forEach((geo, gi) => {
      const p = geo.attributes.position, c = geo.attributes.color, kinds = this.terrainKind[gi];
      for (let i = 0; i < p.count; i++) {
        col.setHex(C[kinds[i]]);
        const x = p.getX(i), z = p.getZ(i), v = 0.93 + ((Math.sin(x * 0.13) * Math.cos(z * 0.11) + 1) * 0.04);
        c.setXYZ(i, col.r * v, col.g * v, col.b * v);
      }
      c.needsUpdate = true;
    });
  }

  // kleine Flächen (Pflaster, Parkplätze, Sportplätze, Becken, Bahnsteige) als Beläge über dem Gelände
  buildAreas() {
    for (const a of this.data.areas) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const [x, z] of a.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      a.bb = [x0, x1, z0, z1];
    }
    const pav = pavingTex('#c8c2b6');
    const off = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
    this.areaMats = {
      paving: new THREE.MeshStandardMaterial({ map: pav, roughness: 0.9, ...off }),
      parking: new THREE.MeshStandardMaterial({ color: 0x6f7276, map: asphaltPlain(), roughness: 0.9, ...off }),
      pitch: new THREE.MeshStandardMaterial({ color: 0x5f9a4a, roughness: 0.9, ...off }),
      track: new THREE.MeshStandardMaterial({ color: 0xb5553f, roughness: 0.9, ...off }),
      flowerbed: new THREE.MeshStandardMaterial({ color: 0x7d5a3a, roughness: 1, ...off }),
      platform: new THREE.MeshStandardMaterial({ color: 0xb0aaa0, roughness: 0.9, ...off }),
    };
    this.waterAreas = [];
    const geos = {};
    for (const a of this.data.areas) {
      const kind = a.k === 'pool' || a.k === 'water' ? 'water' : a.k;
      if (!this.areaMats[kind] && kind !== 'water') continue;
      const g = drapePolygon(a.p, a.holes || [], kind === 'water' ? null : 0.18, kind === 'platform' ? 0.9 : 0, 1 / 3);
      if (!g) continue;
      if (kind === 'water') { this.waterAreas.push(a); g.translate(0, 0, 0); (geos.water ||= []).push(g); continue; }
      const g2 = this.dropCutTris(g, a.bb); if (!g2) continue; // Plätze/Parkplätze nicht als Platte über Hohlweg oder Unterführung
      (geos[kind] ||= []).push(g2);
    }
    this.areaMeshes = [];
    for (const [k, list] of Object.entries(geos)) {
      if (k === 'water') { this.waterGeos = list; continue; }
      const m = new THREE.Mesh(mergeGeometries(list), this.areaMats[k]); m.receiveShadow = true; this.scene.add(m);
    }
  }

  /** Dreiecke entfernen, die über einem Einschnitt (Hundskehle, Bahnunterführung) liegen würden */
  dropCutTris(g, bb) {
    const near = (bb[1] > -235 && bb[0] < -90 && bb[3] > 80 && bb[2] < 215) || (bb[1] > -55 && bb[0] < 40 && bb[3] > -350 && bb[2] < -265);
    if (!near) return g;
    const src = g.index ? g.toNonIndexed() : g, pos = src.attributes.position, keep = [];
    const n = pos.count / 3;
    for (let t = 0; t < n; t++) {
      let bad = false;
      for (let k = 0; k < 4 && !bad; k++) { // drei Ecken + Mitte prüfen
        let x, z;
        if (k < 3) { x = pos.getX(t * 3 + k); z = pos.getZ(t * 3 + k); } else { x = (pos.getX(t * 3) + pos.getX(t * 3 + 1) + pos.getX(t * 3 + 2)) / 3; z = (pos.getZ(t * 3) + pos.getZ(t * 3 + 1) + pos.getZ(t * 3 + 2)) / 3; }
        if (MAP.cutDepth(x, z) > 0.25 && !MAP.onDeck(x, z) && !MAP.onRailDeck(x, z)) bad = true;
      }
      if (!bad) keep.push(t);
    }
    if (keep.length === n) return g;
    if (!keep.length) return null;
    const out = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(src.attributes)) {
      const sz = attr.itemSize, arr = new attr.array.constructor(keep.length * 3 * sz);
      keep.forEach((t, i) => arr.set(attr.array.subarray(t * 3 * sz, t * 3 * sz + 3 * sz), i * 3 * sz));
      out.setAttribute(name, new THREE.BufferAttribute(arr, sz, attr.normalized));
    }
    return out;
  }

  buildWater() {
    const water = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 120; i++) { g.fillStyle = 'rgba(160,200,220,0.35)'; g.fillRect(Math.random() * w, Math.random() * h, 18, 2); } }, [0.05, 0.05]);
    this.waterTex = water;
    this.waterMat = new THREE.MeshStandardMaterial({ color: 0x4e7f8e, map: water, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.92 });
    this.poolMat = new THREE.MeshStandardMaterial({ color: 0x3fb4dc, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.9 });
    if (this.waterGeos?.length) for (const g of this.waterGeos) this.scene.add(new THREE.Mesh(g, this.poolMat));
    // Donau (außerhalb des Kartenausschnitts, im Norden)
    const d = new THREE.Mesh(new THREE.PlaneGeometry(8000, 600), this.waterMat);
    d.rotation.x = -Math.PI / 2; d.position.set(0, -2.2, -1000); this.scene.add(d);
    // Kierlingbach
    if (this.data.creek?.length > 1) {
      const path = samplePath(this.data.creek);
      this.creekPath = path;
      const cg = stripGeometry(path, 4.2, 0, 1, 6, (x, z) => height(x, z) + 0.8);
      const uv = cg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.2, uv.getY(i) * 0.3);
      this.scene.add(new THREE.Mesh(cg, this.waterMat));
    }
    // Schiff auf der Donau
    const ship = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(85, 3, 11), new THREE.MeshStandardMaterial({ color: 0x2b2f36 })); hull.position.y = 0.8; ship.add(hull);
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(60, 1.5, 9.5), new THREE.MeshStandardMaterial({ color: 0x8a5a3a })); cargo.position.set(-6, 3, 0); ship.add(cargo);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(7, 5, 9), new THREE.MeshStandardMaterial({ color: 0xf0f0f0 })); bridge.position.set(36, 4.5, 0); ship.add(bridge);
    ship.position.set(-900, -2, -950); this.scene.add(ship); this.ship = ship;
  }

  buildRoads() {
    this.roadList = this.data.roads.slice();
    // Unterführung Rollfährestraße: OSM-„tunnel“ unter den Gleisen ist ein offener Einschnitt → Straße und Gehweg zeichnen, unten führen
    for (const rd of this.roadList) if (rd.tunnel && rd.p.every(([x, z]) => MAP.ufProject(x, z).d < 7)) { rd.tunnel = 0; rd.name = 'Rollfährestraße'; }
    this.roadList.push({ id: 'hkb', t: 'pedestrian', w: 6, p: [MAP.HK_BRIDGE.a, MAP.HK_BRIDGE.b], bridge: 1, name: MAP.HK_BRIDGE.name, deck: 1, cobble: 1 });
    this.roadIndex();
    this.findCreekCrossings();
    const main = asphaltTex(), plain = asphaltPlain();
    const po = (f) => ({ polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f, side: THREE.DoubleSide });
    this.roadMats = {
      main: new THREE.MeshStandardMaterial({ map: main, roughness: 0.85, ...po(-4) }),
      minor: new THREE.MeshStandardMaterial({ map: plain, roughness: 0.85, ...po(-4) }),
      walk: new THREE.MeshStandardMaterial({ map: pavingTex('#b9b3a8'), roughness: 0.9, ...po(-3) }),
      path: new THREE.MeshStandardMaterial({ color: 0xb8a588, map: plain, roughness: 1, ...po(-3) }),
      curb: new THREE.MeshStandardMaterial({ map: pavingTex('#b4aea3'), roughness: 0.9, ...po(-1) }),
      sett: new THREE.MeshStandardMaterial({ map: fanTex(), roughness: 0.8, ...po(-4) }),
    };
    const geos = { main: [], minor: [], walk: [], path: [], curb: [], sett: [] };
    const yFor = (rd) => {
      if (!rd.bridge) return null;
      const a = rd.p[0], b = rd.p[rd.p.length - 1];
      const ha = MAP.surface(a[0], a[1]), hb = MAP.surface(b[0], b[1]);
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return (x, z) => { const t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / (L * L))); return Math.max(ha + (hb - ha) * t, MAP.roadHeight(x, z)) + 0.25; };
    };
    for (const rd of this.roadList) {
      if (rd.tunnel) continue;
      rd.path = samplePath(rd.p);
      for (const path of this.cutPieces(rd)) {
      const t = rd.t;
      let yf = yFor(rd);
      if (!yf && MAP.isLow(rd.name)) yf = (x, z) => MAP.roadHeight(x, z, true) + 0.18;
      if (['Rathausplatz', 'Stadtplatz', 'Stiftsplatz', 'Niedermarkt'].includes(rd.name) && ['residential', 'tertiary', 'service', 'pedestrian'].includes(t)) { geos.walk.push(stripGeometry(path, rd.w + 2, 0.18, (rd.w + 2) / 2, 3, yf)); continue; }
      const sf = rd.sf || '';
      const sett = ['sett', 'pebblestone', 'cobblestone', 'unhewn_cobblestone'].includes(sf), gravel = ['fine_gravel', 'gravel', 'compacted', 'ground', 'dirt', 'clay', 'sand'].includes(sf);
      const curbOk = rd.sw !== 'no';
      if (['primary', 'secondary', 'tertiary', 'primary_link', 'residential', 'unclassified', 'service', 'living_street'].includes(t) && (sett || gravel || sf === 'paving_stones')) {
        if (curbOk && t !== 'service') geos.curb.push(stripGeometry(path, rd.w + 3, 0.1, 3, 3, yf && ((x, z) => yf(x, z) - 0.05)));
        (sett ? geos.sett : gravel ? geos.path : geos.walk).push(stripGeometry(path, rd.w, 0.18, sett ? rd.w / 3.5 : rd.w / 2, sett ? 3.5 : 3, yf));
      } else if (['primary', 'secondary', 'tertiary', 'primary_link'].includes(t)) {
        if (curbOk) geos.curb.push(stripGeometry(path, rd.w + 4.5, 0.1, 4, 3, yf && ((x, z) => yf(x, z) - 0.05)));
        geos.main.push(stripGeometry(path, rd.w, 0.18, 1, 12, yf));
      } else if (['residential', 'unclassified', 'service', 'living_street'].includes(t)) {
        if (t !== 'service' && curbOk) geos.curb.push(stripGeometry(path, rd.w + 3, 0.1, 3, 3, yf && ((x, z) => yf(x, z) - 0.05)));
        geos.minor.push(stripGeometry(path, rd.w, 0.18, 1, 8, yf));
      } else if (['pedestrian', 'footway', 'steps', 'cycleway'].includes(t)) geos.walk.push(stripGeometry(path, rd.w, 0.14, rd.w / 2, 3, yf));
      else geos.path.push(stripGeometry(path, rd.w, 0.12, 1, 6, yf));
      }
    }
    for (const [k, list] of Object.entries(geos)) {
      if (!list.length) continue;
      const m = new THREE.Mesh(mergeGeometries(list), this.roadMats[k]); m.receiveShadow = true; this.scene.add(m);
    }
    this.buildBridges();
    this.buildUnderpass();
    this.buildStreetDetails();
    this.buildRoadDetails();
  }

  /** Kleine Details auf den Fahrbahnen: Kanaldeckel in der Straßenmitte, Regenabläufe am Fahrbahnrand */
  buildRoadDetails() {
    const lid = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#3a3c3f'; g.beginPath(); g.arc(32, 32, 31, 0, 7); g.fill(); g.strokeStyle = '#55585c'; g.lineWidth = 3; for (let r = 8; r < 30; r += 7) { g.beginPath(); g.arc(32, 32, r, 0, 7); g.stroke(); } for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.beginPath(); g.moveTo(32, 32); g.lineTo(32 + Math.cos(a) * 29, 32 + Math.sin(a) * 29); g.stroke(); } });
    const grate = canvasTex(64, 32, (g, w, h) => { g.fillStyle = '#2b2d30'; g.fillRect(0, 0, w, h); g.fillStyle = '#121314'; for (let x = 4; x < w - 2; x += 6) g.fillRect(x, 4, 3, h - 8); });
    const lidM = new THREE.MeshStandardMaterial({ map: lid, roughness: 0.6, metalness: 0.4, transparent: true, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    const grM = new THREE.MeshStandardMaterial({ map: grate, roughness: 0.6, metalness: 0.4, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    const lids = [], grates = [];
    const DRIVE = ['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street'];
    for (const rd of this.roadList) {
      if (!DRIVE.includes(rd.t) || rd.bridge || rd.tunnel || !rd.path || rd.name === 'Hundskehle') continue;
      const P = rd.path;
      for (let s0 = 12; s0 < P.total - 8; s0 += 28) { const q = P.at(s0); if (MAP.cutDepth(q.x, q.z) > 0.1) continue; lids.push([q.x + q.tz * 0.8, q.z - q.tx * 0.8, Math.atan2(q.tx, q.tz)]); }
      if (rd.sw === 'no') continue;
      for (let s0 = 6; s0 < P.total - 4; s0 += 19) for (const side of [-1, 1]) { const q = P.at(s0 + side * 3); if (MAP.cutDepth(q.x, q.z) > 0.1) continue; const off = rd.w / 2 - 0.3; grates.push([q.x - q.tz * side * off, q.z + q.tx * side * off, Math.atan2(q.tx, q.tz)]); }
    }
    const inst = (list, geo, m) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, m, list.length), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), Pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
      list.forEach(([x, z, yaw], i) => { Q.setFromAxisAngle(up, yaw); im.setMatrixAt(i, M4.compose(Pv.set(x, MAP.roadHeight(x, z) + 0.2, z), Q, S)); });
      im.receiveShadow = true; this.scene.add(im);
    };
    const lg = new THREE.CircleGeometry(0.32, 16); lg.rotateX(-Math.PI / 2);
    const gg = new THREE.PlaneGeometry(0.5, 0.28); gg.rotateX(-Math.PI / 2);
    inst(lids, lg, lidM); inst(grates, gg, grM);
  }

  /** Liegt der Punkt auf einer Fahrbahn (egal welcher Straße)? Für Laternen- und Ampelmasten. */
  onCarriageway(x, z, margin = 0.4) {
    if (!this._drv) {
      const D = ['primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service'];
      this._drv = this.roadList.filter((r) => D.includes(r.t) && !r.tunnel).map((r) => { const xs = r.p.map((q) => q[0]), zs = r.p.map((q) => q[1]); return { r, b: [Math.min(...xs) - r.w, Math.max(...xs) + r.w, Math.min(...zs) - r.w, Math.max(...zs) + r.w] }; });
    }
    for (const { r, b } of this._drv) { if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue; if (MAP.distToPolyline(x, z, r.p) < r.w / 2 + margin) return true; }
    return false;
  }

  /** Echte Querungen von Straßen und Wegen über den Kierlingbach finden (vor dem Bau der Straßen). */
  findCreekCrossings() {
    this.creekSpans = [];
    for (const rd of this.roadList) {
      if (rd.tunnel || rd.deck) continue;
      const path = rd.path || samplePath(rd.p);
      let run = null;
      const flush = () => {
        if (run && run.e - run.s >= 1) {
          const a = path.at(Math.max(0, run.s - 4)), b = path.at(Math.min(path.total, run.e + 4));
          if (run.e - run.s <= 16 && !(MAP.creekDist(a.x, a.z) < 3.6 && MAP.creekDist(b.x, b.z) < 3.6)) {
            const m = path.at((run.s + run.e) / 2);
            this.creekSpans.push({ rd, s: run.s, e: run.e, x: m.x, z: m.z, tx: m.tx, tz: m.tz, len: run.e - run.s + 3, w: rd.w });
          }
        }
        run = null;
      };
      for (let s0 = 0; s0 <= path.total; s0 += 1) { const p = path.at(s0); if (MAP.creekDist(p.x, p.z) < 3.6) { if (!run) run = { s: s0, e: s0 }; else run.e = s0; } else flush(); }
      flush();
    }
    MAP.setCreekBridges(this.creekSpans);
  }

  /** Straßenstücke außerhalb des Hohlwegs Hundskehle: andere Straßen dürfen nicht als „Deckel“ oder
   *  schräge Fläche über bzw. in den Einschnitt ragen (nur die Brücke selbst führt darüber). */
  cutPieces(rd) {
    if (rd.bridge || rd.deck) return [rd.path];
    // 1) Straßenverlauf runden (Chaikin-Glättung, Endpunkte bleiben – Kreuzungen schließen weiter an)
    let P = rd.p;
    if (P.length > 2) for (let it = 0; it < 2; it++) {
      const Q = [P[0]];
      for (let k = 0; k < P.length - 1; k++) {
        const [ax, az] = P[k], [bx, bz] = P[k + 1], L = Math.hypot(bx - ax, bz - az), f = Math.min(0.25, 3.5 / Math.max(L, 0.01));
        Q.push([ax + (bx - ax) * f, az + (bz - az) * f], [bx - (bx - ax) * f, bz - (bz - az) * f]);
      }
      Q.push(P[P.length - 1]); P = Q;
    }
    // 2) Wege, die auf eine Straße führen, enden am Fahrbahnrand (Straße hat Vorrang)
    const WALK = ['footway', 'path', 'cycleway', 'steps', 'track', 'bridleway', 'pedestrian'];
    const DRIVE = ['primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service'];
    const plaza = ['Rathausplatz', 'Stadtplatz', 'Stiftsplatz', 'Niedermarkt'].includes(rd.name);
    const isWalk = WALK.includes(rd.t) && !plaza && rd.name !== 'Hundskehle';
    const underRoad = (x, z) => isWalk && this.roadsAt(x, z).some((o) => o !== rd && DRIVE.includes(o.t) && !o.tunnel && !o.bridge && MAP.distToPolyline(x, z, o.p) < o.w / 2 + 0.35);
    // 3) andere Straßen nicht als „Deckel“ über den Hohlweg Hundskehle
    const xs = P.map((q) => q[0]), zs = P.map((q) => q[1]);
    const nearHK = rd.name !== 'Hundskehle' && !(Math.max(...xs) < -225 || Math.min(...xs) > -100 || Math.max(...zs) < 85 || Math.min(...zs) > 210);
    const margin = MAP.HK_CUT.half + 2.6 + rd.w / 2 + 1.6;
    const inCut = (x, z) => { if (!nearHK) return false; const { d, s: s0 } = MAP.hkProject(x, z); return d < margin && s0 > 2 && s0 < MAP.HK_CUT.arch + MAP.HK_CUT.tail && !MAP.onDeck(x, z); };
    if (!isWalk && !nearHK) return [samplePath(P)];
    const drop = (x, z) => inCut(x, z) || underRoad(x, z);
    const pieces = []; let cur = [];
    for (let i = 0; i < P.length - 1; i++) {
      const [ax, az] = P[i], [bx, bz] = P[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5));
      for (let k = 0; k < n; k++) {
        const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
        if (drop(x, z)) { if (cur.length > 1) pieces.push(cur); cur = []; } else cur.push([x, z]);
      }
    }
    const L = P[P.length - 1]; if (!drop(L[0], L[1])) cur.push(L);
    if (cur.length > 1) pieces.push(cur);
    return pieces.filter((q) => q.length > 2 && Math.hypot(q[0][0] - q[q.length - 1][0], q[0][1] - q[q.length - 1][1]) > 0.6).map((q) => samplePath(q));
  }

  // ------------------------------------------------------------ Verkehrseinrichtungen & Straßenmöbel aus OpenStreetMap
  roadOfNode(id, x, z) {
    const drive = ['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'service', 'primary_link'];
    let best = null, bd = Infinity;
    for (const rd of this.roadList) {
      if (!drive.includes(rd.t) || !rd.path) continue;
      const d = rd.nodes?.includes(id) ? 0 : MAP.distToPolyline(x, z, rd.p);
      if (d < bd) { bd = d; best = rd; }
    }
    if (!best || bd > 4) return null;
    let bs = 0, bdd = Infinity;
    for (let s0 = 0; s0 <= best.path.total; s0 += 1) { const q = best.path.at(s0), d = Math.hypot(q.x - x, q.z - z); if (d < bdd) { bdd = d; bs = s0; } }
    return { rd: best, p: best.path.at(bs) };
  }

  buildStreetDetails() {
    const F = this.data.furn || [];
    const deco = new THREE.Group();
    const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
    const mats = { grey: M(0x6b7177, { metalness: 0.5 }), dark: M(0x2c3136, { metalness: 0.5 }), red: M(0xc62828), yellow: M(0xf7c600), green: M(0x2e7d32), white: M(0xf2f2f2), blue: M(0x1f4aa0), wood: M(0x8a5a3a) };
    const add = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; deco.add(m); return m; };
    // Zebrastreifen
    const zebraTex = canvasTex(128, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(245,245,245,0.95)'; for (let x = 4; x < w; x += 16) g.fillRect(x, 0, 8, h); });
    const zebraMat = new THREE.MeshStandardMaterial({ map: zebraTex, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, depthWrite: false });
    this.signals = [];
    const zebras = [];
    for (const f of F) {
      if (f.k !== 'crossing' && f.k !== 'signals') continue;
      const hit = this.roadOfNode(f.id, f.x, f.z);
      if (!hit) continue;
      const { rd, p } = hit, y = MAP.roadHeight(p.x, p.z, MAP.isLow(rd.name)) + 0.2;
      if (f.k === 'crossing' && f.c !== 'no' && f.c !== 'unmarked') {
        const g = new THREE.PlaneGeometry(rd.w, 3.2); g.rotateX(-Math.PI / 2); g.rotateY(Math.atan2(p.tx, p.tz)); g.translate(p.x, y, p.z); zebras.push(g);
      }
      if (f.k === 'signals' || f.c === 'traffic_signals') {
        // Ampeln an beiden Straßenseiten
        for (const side of [-1, 1]) {
          const ox = -p.tz * side * (rd.w / 2 + 0.7), oz = p.tx * side * (rd.w / 2 + 0.7);
          let x = p.x + ox, z = p.z + oz;
          if (this.onCarriageway(x, z)) { // an Kreuzungen: Mast entlang der Straße an den Fahrbahnrand schieben
            let ok = false;
            for (const d of [-2, 2, -4, 4, -6, 6, -8, 8]) { const x2 = x + p.tx * d, z2 = z + p.tz * d; if (!this.onCarriageway(x2, z2)) { x = x2; z = z2; ok = true; break; } }
            if (!ok) continue;
          }
          const gy = MAP.surface(x, z);
          add(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 8), mats.dark, x, gy + 1.6, z);
          const head = add(new THREE.BoxGeometry(0.32, 0.9, 0.25), mats.dark, x, gy + 3.0, z, Math.atan2(p.tx * side, p.tz * side) + (side > 0 ? Math.PI : 0));
          const lights = ['red', 'yellow', 'green'].map((c, i) => { const mm = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: { red: 0xff2a1a, yellow: 0xffb000, green: 0x22dd55 }[c], emissiveIntensity: 0 }); const l = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), mm); l.position.set(0, 0.28 - i * 0.28, 0.13); head.add(l); const back = l.clone(); back.rotation.y = Math.PI; back.position.z = -0.13; head.add(back); return mm; });
          this.addCircle(x, z, 0.15, gy + 3.3);
          this.signals.push({ x: p.x, z: p.z, tx: p.tx, tz: p.tz, lights, phase: (this.signals.length >> 1) * 7 % 30 });
        }
      }
    }
    if (zebras.length) { const m = new THREE.Mesh(mergeGeometries(zebras), zebraMat); m.receiveShadow = true; this.scene.add(m); }
    // weitere Möbel an ihren echten Orten
    const posterTex = canvasTex(256, 128, (g, w, h) => { const cols = ['#e74c3c', '#f1c40f', '#3498db', '#2ecc71', '#9b59b6', '#e67e22', '#ecf0f1']; for (let x = 0; x < w; x += 40) { g.fillStyle = cols[(Math.random() * cols.length) | 0]; g.fillRect(x, 0, 40, h); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(x + 6, 20 + Math.random() * 40, 28, 10); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x + 6, 70 + Math.random() * 30, 28, 6); } });
    for (const f of F) {
      const x = f.x, z = f.z, gy = height(x, z);
      if (this.blocked(x, z, 0.3) && !['lamp', 'bench', 'bin'].includes(f.k)) continue;
      switch (f.k) {
        case 'bin': add(new THREE.CylinderGeometry(0.22, 0.2, 0.7, 10), mats.green, x, gy + 0.6, z); add(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), mats.dark, x, gy + 0.45, z - 0.25); this.addCircle(x, z, 0.25, gy + 1); break;
        case 'hydrant': add(new THREE.CylinderGeometry(0.12, 0.14, 0.8, 10), mats.red, x, gy + 0.4, z); add(new THREE.SphereGeometry(0.13, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mats.red, x, gy + 0.8, z); this.addCircle(x, z, 0.18, gy + 1); break;
        case 'bollard': add(new THREE.CylinderGeometry(0.07, 0.08, 0.9, 8), mats.dark, x, gy + 0.45, z); this.addCircle(x, z, 0.1, gy + 1); break;
        case 'water': add(new THREE.CylinderGeometry(0.15, 0.2, 1.0, 10), mats.grey, x, gy + 0.5, z); add(new THREE.CylinderGeometry(0.22, 0.12, 0.12, 12), mats.grey, x, gy + 1.05, z); this.addCircle(x, z, 0.25, gy + 1.2); break;
        case 'litfass': { add(new THREE.CylinderGeometry(0.65, 0.65, 2.6, 20), new THREE.MeshStandardMaterial({ map: posterTex, roughness: 0.8 }), x, gy + 1.5, z); add(new THREE.CylinderGeometry(0.72, 0.72, 0.15, 20), mats.green, x, gy + 2.85, z); add(new THREE.SphereGeometry(0.55, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), mats.green, x, gy + 2.9, z); add(new THREE.CylinderGeometry(0.72, 0.72, 0.2, 20), mats.green, x, gy + 0.1, z); this.addCircle(x, z, 0.75, gy + 3.4); break; }
        case 'postbox': add(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 6), mats.grey, x, gy + 0.55, z); add(new THREE.BoxGeometry(0.4, 0.5, 0.28), mats.yellow, x, gy + 1.3, z); this.addCircle(x, z, 0.25, gy + 1.6); break;
        case 'phone': add(new THREE.BoxGeometry(0.9, 2.3, 0.9), new THREE.MeshStandardMaterial({ color: 0xd9dde0, transparent: true, opacity: 0.6, roughness: 0.2 }), x, gy + 1.15, z); add(new THREE.BoxGeometry(0.95, 0.12, 0.95), mats.blue, x, gy + 2.35, z); this.addCircle(x, z, 0.55, gy + 2.4); break;
        case 'picnic': { add(new THREE.BoxGeometry(1.8, 0.06, 0.8), mats.wood, x, gy + 0.75, z); for (const k of [-1, 1]) add(new THREE.BoxGeometry(1.8, 0.05, 0.3), mats.wood, x, gy + 0.45, z + k * 0.65); this.addCircle(x, z, 0.9, gy + 0.8); break; }
        case 'recycling': ['#2e7d32', '#1565c0', '#f9a825', '#c62828'].forEach((c, i) => { add(new THREE.BoxGeometry(1.1, 1.4, 1.1), M(new THREE.Color(c).getHex()), x + (i - 1.5) * 1.2, gy + 0.7, z); }); this.addCircle(x, z, 2.4, gy + 1.5); break;
        case 'busstop': {
          add(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 6), mats.grey, x, gy + 1.3, z);
          const sign = this.signMesh('H', 0.5, 0.5, '#f7c600', '#2e7d32', x, gy + 2.55, z); deco.add(sign);
          if (f.name) { const n = this.signMesh(f.name.replace('Klosterneuburg ', ''), 1.6, 0.28, '#ffffff', '#1f3b70', x, gy + 2.1, z); deco.add(n); }
          this.addCircle(x, z, 0.1, gy + 2.8); break;
        }
        case 'stop': case 'giveway': {
          add(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 6), mats.grey, x, gy + 1.1, z);
          const geo = f.k === 'stop' ? new THREE.CylinderGeometry(0.3, 0.3, 0.03, 8) : new THREE.CylinderGeometry(0.35, 0.35, 0.03, 3);
          const sg = add(geo, f.k === 'stop' ? mats.red : mats.white, x, gy + 2.2, z); sg.rotation.x = Math.PI / 2; if (f.k === 'giveway') sg.rotation.z = Math.PI;
          this.addCircle(x, z, 0.08, gy + 2.5); break;
        }
        default: break;
      }
    }
    this.scene.add(mergeStatic(deco));
  }

  /** Ampelphasen: grün 14 s, gelb 3 s, rot 15 s (gegenüberliegende Seiten gleich) */
  updateSignals(dt) {
    if (!this.signals?.length) return;
    this.sigT = (this.sigT || 0) + dt;
    for (const sg of this.signals) {
      const t = (this.sigT + sg.phase) % 32;
      sg.state = t < 14 ? 'green' : t < 17 ? 'yellow' : 'red';
      sg.lights[0].emissiveIntensity = sg.state === 'red' ? 2.2 : 0;
      sg.lights[1].emissiveIntensity = sg.state === 'yellow' ? 2.2 : 0;
      sg.lights[2].emissiveIntensity = sg.state === 'green' ? 2.2 : 0;
    }
  }

  // Brücken: über den Kierlingbach (überall, wo eine Straße oder ein Weg ihn kreuzt) und die Hundskehlbrücke
  buildBridges() {
    const stone = [], rail = [];
    const box = (x, y, z, w, h, d, yaw, list) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.rotateY(yaw); g.translate(x, y, z); list.push(g); };
    for (const sp of this.creekSpans) {
      const { rd } = sp, m = rd.path.at((sp.s + sp.e) / 2), L = sp.e - sp.s + 1.5, yaw = Math.atan2(m.tx, m.tz);
      const y = (rd.bridge ? this.bridgeY(rd, m.x, m.z) - 0.25 : MAP.roadHeight(m.x, m.z)) + 0.05;
      box(m.x, y - 0.35, m.z, rd.w + 1.2, 0.7, L, yaw, stone);                    // Tragwerk
      for (const side of [-1, 1]) {
        const ox = m.tz * side * (rd.w / 2 + 0.45), oz = -m.tx * side * (rd.w / 2 + 0.45);
        box(m.x + ox, y + 0.5, m.z + oz, 0.35, 1.0, L, yaw, stone);                // Brüstung
        // Geländer-Kollision nur über dem Wasser, damit Uferwege an den Brückenenden frei anschließen
        const crossed = [-0.4, -0.2, 0, 0.2, 0.4].some((f) => { const px = m.x + ox + m.tx * f * (sp.e - sp.s), pz = m.z + oz + m.tz * f * (sp.e - sp.s); return this.roadsAt(px, pz).some((o) => o !== rd && ['footway', 'steps', 'path', 'cycleway', 'pedestrian'].includes(o.t)); });
        if (sp.e - sp.s > 2 && !crossed) { this.addBox(m.x + ox, m.z + oz, 0.15, (sp.e - sp.s) / 2 - 0.8, yaw, y + 1); this.colliders[this.colliders.length - 1].bot = y - 0.6; }
      }
    }
    // Kopfsteinpflaster im Hohlweg (Sohle zwischen den Stützmauern)
    { const C0 = MAP.HK_CUT; const path = samplePath(C0.pts.slice(0, 5));
      const fan = new THREE.MeshStandardMaterial({ map: fanTex(), roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
      const g = stripGeometry(path, C0.half * 2 + 0.4, 0, (C0.half * 2 + 0.4) / 3.5, 3.5, (x, z) => MAP.roadHeight(x, z, true) + 0.2);
      const m = new THREE.Mesh(g, fan); m.receiveShadow = true; this.scene.add(m);
      // schmaler Gehsteig mit Randstein auf der Seite der Albrechtsbergergasse
      const side = path.pts.map((q, i) => { const p = path.at(path.len[i]); return [q[0] - p.tz * (C0.half - 0.7), q[1] + p.tx * (C0.half - 0.7)]; });
      const sw = stripGeometry(samplePath(side), 1.4, 0, 1, 3, (x, z) => MAP.roadHeight(x, z, true) + 0.35);
      const sm = new THREE.Mesh(sw, this.roadMats.walk); sm.receiveShadow = true; this.scene.add(sm); }
    // Steinerne Bogenbrücke über den Hohlweg Hundskehle (Ortnergasse ↔ Albrechtsbergergasse), nach Foto
    const HB = MAP.HK_BRIDGE, C = MAP.HK_CUT;
    const top = MAP.surface(HB.cx, HB.cz), bottom = top - C.depth;
    const span = C.half * 2 + 3, open = C.half * 2 - 0.6, rise = open / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-span / 2, 0); shape.lineTo(span / 2, 0); shape.lineTo(span / 2, C.depth + 0.4); shape.lineTo(-span / 2, C.depth + 0.4); shape.lineTo(-span / 2, 0);
    const hole = new THREE.Path();
    const legs = C.depth - 0.9 - rise;
    hole.moveTo(-open / 2, 0); hole.lineTo(open / 2, 0); hole.lineTo(open / 2, legs); hole.absarc(0, legs, open / 2, 0, Math.PI, false); hole.lineTo(-open / 2, 0);
    shape.holes.push(hole);
    const archGeo = new THREE.ExtrudeGeometry(shape, { depth: HB.w, bevelEnabled: false, curveSegments: 16 });
    archGeo.translate(0, 0, -HB.w / 2);
    // Ausrichtung: Bogenöffnung zeigt entlang der Hundskehle
    archGeo.rotateY(Math.atan2(HB.tx, HB.tz));
    archGeo.translate(HB.cx, bottom - 0.2, HB.cz);
    const uv = archGeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3);
    const plaster = [], brick = [], rubble = [];
    plaster.push(archGeo.index ? archGeo.toNonIndexed() : archGeo);
    // Ziegel-Widerlager an der Seite der Albrechtsbergergasse, Wappen-Medaillon am Scheitel
    for (const fside of [-1, 1]) {
      const fx = HB.cx + HB.tx * fside * (HB.w / 2 + 0.6), fz = HB.cz + HB.tz * fside * (HB.w / 2 + 0.6);
      box(fx + HB.tz * (C.half + 0.2), bottom + C.depth / 2, fz - HB.tx * (C.half + 0.2), 2.2, C.depth, 1.4, Math.atan2(HB.tx, HB.tz), brick);
      const med = new THREE.CylinderGeometry(0.45, 0.45, 0.12, 16).toNonIndexed(); med.rotateX(Math.PI / 2); med.rotateY(Math.atan2(HB.tx, HB.tz));
      med.translate(HB.cx + HB.tx * fside * (HB.w / 2 + 0.05), top - 0.5, HB.cz + HB.tz * fside * (HB.w / 2 + 0.05)); plaster.push(med);
    }
    // Steinfigur auf Sockel an der Albrechtsbergergasse
    { const sx = HB.cx + HB.tz * (C.half + 4) + HB.tx * 3, sz = HB.cz - HB.tx * (C.half + 4) + HB.tz * 3, sy = MAP.surface(sx, sz);
      const fig = mergeStatic(L.column(80, false)); fig.scale.setScalar(0.03); fig.position.set(sx, sy, sz); this.scene.add(fig); /* Maßstab erst nach dem Zusammenfassen setzen – sonst stand die Figur 255 m hoch in der Kartenmitte */ this.addCircle(sx, sz, 0.8, sy + 4); }
    // Geländer (schwarzes Eisen) entlang der Brückenränder und auf den Stützmauern
    const fence = (x0, z0, x1, z1, y0, y1) => {
      const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.2));
      for (let i = 0; i <= n; i++) { const t = i / n; box(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + 0.5, z0 + (z1 - z0) * t, 0.05, 1.0, 0.05, yaw, rail); }
      box((x0 + x1) / 2, (y0 + y1) / 2 + 1.0, (z0 + z1) / 2, 0.07, 0.07, L, yaw, rail);
      box((x0 + x1) / 2, (y0 + y1) / 2 + 0.25, (z0 + z1) / 2, 0.04, 0.04, L, yaw, rail);
    };
    for (const side of [-1, 1]) { // Brückenränder (quer zur Hundskehle)
      const ox = HB.tx * side * HB.w / 2, oz = HB.tz * side * HB.w / 2;
      const x0 = HB.cx + ox - HB.tz * (C.half + 1), z0 = HB.cz + oz + HB.tx * (C.half + 1), x1 = HB.cx + ox + HB.tz * (C.half + 1), z1 = HB.cz + oz - HB.tx * (C.half + 1);
      fence(x0, z0, x1, z1, top, top);
      box((x0 + x1) / 2, top + 0.35, (z0 + z1) / 2, 0.45, 0.7, Math.hypot(x1 - x0, z1 - z0), Math.atan2(x1 - x0, z1 - z0), stone);
      this.addBox((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2, 0.3, -Math.atan2(z1 - z0, x1 - x0), top + 1.2);
      this.colliders[this.colliders.length - 1].bot = top - 1.5;
    }
    // Stützmauern beidseits des Hohlwegs mit Geländer obenauf
    this.wallLamps = [];
    for (let s0 = 0; s0 < C.arch + C.tail; s0 += 2) {
      if (Math.abs(s0 - C.arch) < HB.w / 2 + 0.5) continue;
      const p = MAP.hkPoint(s0 + 1);
      for (const side of [-1, 1]) {
        let off = C.half + 1.2, x = p.x - p.tz * side * off, z = p.z + p.tx * side * off;
        // in Kurven: Mauerstück nach außen schieben, bis keine Ecke mehr in die Fahrbahn ragt
        for (let it = 0; it < 6; it++) {
          let dmin = Infinity;
          for (const al of [-1.1, 1.1]) { const cx = x + p.tz * side * 1.2 + p.tx * al, cz = z - p.tx * side * 1.2 + p.tz * al; dmin = Math.min(dmin, MAP.hkProject(cx, cz).d); }
          if (dmin >= C.half - 0.05) break;
          off += C.half - dmin + 0.05; x = p.x - p.tz * side * off; z = p.z + p.tx * side * off;
        }
        const wallTop = MAP.surface(x + p.tz * side * 1.2, z - p.tx * side * 1.2) + 0.15, bot = MAP.roadHeight(p.x, p.z, true) - 0.3;
        if (wallTop - bot < 0.6) continue;
        const yaw = Math.atan2(p.tx, p.tz);
        const lowH = Math.min(wallTop - bot, side > 0 ? 9 : 3.2);   // unten Bruchstein, darüber grauer Putz (Seite Ortnergasse)
        box(x, bot + lowH / 2, z, 2.4, lowH, 2.05, yaw, rubble);
        if (wallTop - bot > lowH) box(x, (bot + lowH + wallTop) / 2, z, 2.3, wallTop - bot - lowH, 2.05, yaw, plaster);
        if (side < 0 && Math.round(s0) % 16 === 0 && wallTop - bot > 4) this.wallLamps.push({ x: p.x - p.tz * side * (C.half + 0.1), z: p.z + p.tx * side * (C.half + 0.1), y: bot + 4.6, yaw });
        const fx = x - p.tz * side * -0.9, fz = z + p.tx * side * -0.9;
        fence(fx - p.tx * 1, fz - p.tz * 1, fx + p.tx * 1, fz + p.tz * 1, wallTop, wallTop);
        this.addBox(x, z, 1.3, 1.05, -Math.atan2(p.tz, p.tx), wallTop + 1.1);
      }
    }
    // (Stiege an der hohen Mauer entfernt: sie ragte in die Fahrbahn und war wie eine Wand im Weg)
    // Wandlaternen (grün, mit Schwanenhals) an der hohen Mauer
    const greenL = new THREE.MeshStandardMaterial({ color: 0x2f5a46, metalness: 0.5, roughness: 0.5 });
    this.lanternMat = this.lanternMat || new THREE.MeshStandardMaterial({ color: 0xfff1cc, emissive: 0xffd28a, emissiveIntensity: 0 });
    for (const l of this.wallLamps) {
      const nx = Math.cos(l.yaw), nz = -Math.sin(l.yaw); // nach innen in den Hohlweg
      const arm = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.035, 6, 12, Math.PI), greenL); arm.position.set(l.x, l.y, l.z); arm.rotation.y = l.yaw + Math.PI / 2; this.scene.add(arm);
      const lan = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.35, 6), this.lanternMat); lan.position.set(l.x + nx * 0.9 * 0, l.y - 0.2, l.z); this.scene.add(lan);
    }
    // Alte grüne Laternen an den Brückenecken
    this.lanternMat = new THREE.MeshStandardMaterial({ color: 0xfff1cc, emissive: 0xffd28a, emissiveIntensity: 0 });
    const green = new THREE.MeshStandardMaterial({ color: 0x2f5a46, metalness: 0.5, roughness: 0.5 });
    for (const [sx, sz] of [[-1, -1], [1, 1]]) {
      const x = HB.cx + HB.tx * sx * (HB.w / 2 + 0.6) - HB.tz * sz * (C.half + 2), z = HB.cz + HB.tz * sx * (HB.w / 2 + 0.6) + HB.tx * sz * (C.half + 2), y = MAP.surface(x, z);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 3.6, 8), green); post.position.set(x, y + 1.8, z); this.scene.add(post);
      const lan = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 0.5, 6), this.lanternMat); lan.position.set(x, y + 3.85, z); this.scene.add(lan);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.3, 6), green); cap.position.set(x, y + 4.25, z); this.scene.add(cap);
      this.addCircle(x, z, 0.2, y + 4);
    }
    const stoneMat = new THREE.MeshStandardMaterial({ map: pavingTex('#c9c0ad'), roughness: 0.95 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x3d4347, metalness: 0.6, roughness: 0.4 });
    if (stone.length) { const m = new THREE.Mesh(mergeGeometries(stone), stoneMat); m.castShadow = true; m.receiveShadow = true; this.scene.add(m); }
    if (rail.length) { const m = new THREE.Mesh(mergeGeometries(rail), railMat); m.castShadow = true; this.scene.add(m); }
    // Quadermauer: graue Steinblöcke mit Fugen, leichte Verwitterung
    const plasterMat = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#8f8b84'; g.fillRect(0, 0, w, h);
      for (let y = 0, row = 0; y < h; y += 32, row++) for (let x = row % 2 ? -32 : 0; x < w; x += 64) {
        const v = 160 + Math.random() * 35; g.fillStyle = `rgb(${v},${v - 3},${v - 9})`; g.fillRect(x + 2, y + 2, 60, 28);
        g.fillStyle = 'rgba(60,70,40,0.12)'; if (Math.random() < 0.35) g.fillRect(x + 2, y + 18 + Math.random() * 8, 60, 6);
      }
      speckle(g, w, h, 2500, 0.12);
    }, [1, 1]), roughness: 0.95 });
    const brickMat = new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#d8cfc4'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) for (let x = (y / 8) % 2 ? -8 : 0; x < w; x += 16) { const v = 120 + Math.random() * 40; g.fillStyle = `rgb(${v + 30},${v * 0.55},${v * 0.42})`; g.fillRect(x + 1, y + 1, 14, 6); } }, [1, 1]), roughness: 0.9 });
    const rubbleMat = new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#6b6153'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const v = 90 + Math.random() * 60; g.fillStyle = `rgb(${v + 12},${v + 4},${v - 10})`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 5 + Math.random() * 9, 4 + Math.random() * 6, Math.random() * 3, 0, 7); g.fill(); } }, [1, 1]), roughness: 1 });
    const scaleUV = (geos, k) => { for (const g of geos) { const uv = g.attributes.uv; if (!uv) continue; g.computeBoundingBox(); const bb = g.boundingBox, sx = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z), sy = bb.max.y - bb.min.y; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx / k, uv.getY(i) * sy / k); } };
    scaleUV(brick, 1.5); scaleUV(rubble, 2.5);
    // Texturen in echtem Maßstab (statt verzerrt): UV aus Weltkoordinaten je nach Flächenrichtung
    const worldUV = (geo, sc) => {
      const P0 = geo.attributes.position, N0 = geo.attributes.normal, uvA = new Float32Array(P0.count * 2);
      for (let i = 0; i < P0.count; i++) {
        const x = P0.getX(i), y = P0.getY(i), z = P0.getZ(i), nx = Math.abs(N0.getX(i)), ny = Math.abs(N0.getY(i)), nz = Math.abs(N0.getZ(i));
        let u, v; if (ny > 0.7) { u = x; v = z; } else if (nx > nz) { u = z; v = y; } else { u = x; v = y; }
        uvA[i * 2] = u / sc; uvA[i * 2 + 1] = v / sc;
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uvA, 2));
      return geo;
    };
    const aniso = this.renderer.capabilities.getMaxAnisotropy?.() || 1;
    for (const m0 of [plasterMat, brickMat, rubbleMat]) { m0.map.anisotropy = Math.min(8, aniso); m0.map.needsUpdate = true; } // keine Schlieren bei flachem Blickwinkel
    for (const [list, mat, sc] of [[plaster, plasterMat, 4], [brick, brickMat, 1.6], [rubble, rubbleMat, 2.2]]) if (list.length) { const m = new THREE.Mesh(worldUV(mergeGeometries(list), sc), mat); m.castShadow = true; m.receiveShadow = true; this.scene.add(m); }
    // Efeu und Moos an den Hohlweg-Mauern, Wandlaternen
    { const ivyTex = canvasTex(256, 256, (g2) => { g2.clearRect(0, 0, 256, 256); for (let k = 0; k < 900; k++) { const x = Math.random() * 256, y = Math.pow(Math.random(), 0.7) * 256; g2.fillStyle = `hsl(${95 + Math.random() * 30},${45 + Math.random() * 25}%,${18 + Math.random() * 22}%)`; g2.beginPath(); g2.ellipse(x, y, 4 + Math.random() * 5, 3 + Math.random() * 3, Math.random() * 3, 0, 7); g2.fill(); } });
      const ivyMat = new THREE.MeshStandardMaterial({ map: ivyTex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.9 });
      const lampMat = new THREE.MeshStandardMaterial({ color: 0x2b2b2b, metalness: 0.5 }), glowMat = new THREE.MeshStandardMaterial({ color: 0xfff1c4, emissive: 0xffd27a, emissiveIntensity: 0.4 });
      this.hkGlow = glowMat;
      for (let s0 = 8; s0 < C.arch + C.tail; s0 += 7) {
        if (Math.abs(s0 - C.arch) < HB.w / 2 + 2) continue;
        const q = MAP.hkPoint(s0), base = MAP.roadHeight(q.x, q.z, true), depth = MAP.surface(q.x, q.z) - base; if (depth < 2) continue;
        for (const side of [-1, 1]) {
          if (Math.random() < 0.55) {
            const hgt = 1.5 + Math.random() * (depth - 1.5), w = 2 + Math.random() * 3;
            const pl2 = new THREE.Mesh(new THREE.PlaneGeometry(w, hgt), ivyMat);
            pl2.position.set(q.x - q.tz * side * (C.half - 0.02), base + depth - hgt / 2 + 0.2, q.z + q.tx * side * (C.half - 0.02));
            pl2.rotation.y = Math.atan2(q.tx, q.tz) + Math.PI / 2; this.scene.add(pl2);
          }
          if (side === 1 && s0 % 14 < 7) {
            const lx = q.x - q.tz * (C.half - 0.25), lz = q.z + q.tx * (C.half - 0.25), ly = base + 3.2;
            const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.45), lampMat); arm.position.set(lx, ly, lz); arm.rotation.y = Math.atan2(-q.tz, q.tx); this.scene.add(arm);
            const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.32, 6), lampMat); cage.position.set(lx + q.tz * 0.25, ly - 0.15, lz - q.tx * 0.25); this.scene.add(cage);
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), glowMat); bulb.position.copy(cage.position); this.scene.add(bulb);
          }
        }
      } }
  }

  /** Bahnunterführung Rollfährestraße: Stützmauern aus Beton, Gleisbrücke mit Geländer, Kollision der Mauern */
  buildUnderpass() {
    const U = MAP.UF, D = U.deck;
    const conc = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#b9b4aa'; g.fillRect(0, 0, w, h); speckle(g, w, h, 5000, 0.18);
      g.strokeStyle = 'rgba(70,66,60,0.45)'; g.lineWidth = 3; for (let x = 0; x <= w; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } // Betonier-Fugen
      g.fillStyle = 'rgba(60,70,60,0.18)'; for (let i = 0; i < 8; i++) g.fillRect(Math.random() * w, h * 0.75, 6 + Math.random() * 20, h * 0.25); // Wasserspuren unten
    });
    const wallMat = new THREE.MeshStandardMaterial({ map: conc, roughness: 0.95 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x8f8b84, roughness: 0.9 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x3d5a6c, metalness: 0.6, roughness: 0.45 });
    const walls = [], caps = [];
    // Gehwege/Stiegen, die die Mauerlinie queren: dort Lücke lassen
    const walks = this.roadList.filter((r) => ['footway', 'steps', 'path', 'cycleway'].includes(r.t));
    const crossing = (x, z) => walks.some((r) => { for (let i = 0; i < r.p.length - 1; i++) { const A = MAP.ufProject(...r.p[i]), Bq = MAP.ufProject(...r.p[i + 1]); const ia = A.d < U.half + 0.3, ib = Bq.d < U.half + 0.3; if (ia !== ib && MAP.distToPolyline(x, z, [r.p[i], r.p[i + 1]]) < 1.8) return true; } return false; });
    const STEP = 2;
    for (let s0 = 0; s0 < MAP.UF_TOTAL - STEP; s0 += STEP) {
      const q = MAP.ufPoint(s0 + STEP / 2);
      for (const side of [-1, 1]) {
        const off = U.half + 0.45, x = q.x - q.tz * side * off, z = q.z + q.tx * side * off;
        const top = MAP.surface(x - q.tz * side * 0.6, z + q.tx * side * 0.6) + 0.9; // Brüstung 90 cm über dem Gehsteig oben
        const bot = MAP.roadHeight(q.x, q.z, true) - 0.3;
        if (top - bot < 1.4) continue; // an den Rampenenden keine Mauer nötig
        if (crossing(x, z)) continue;
        const hgt = top - bot, yaw = Math.atan2(q.tx, q.tz);
        const g = new THREE.BoxGeometry(0.5, hgt, STEP + 0.05); g.rotateY(yaw); g.translate(x, bot + hgt / 2, z);
        // Textur in Weltmaßstab (1 Kachel = 4 m)
        const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (s0 + uv.getX(i) * STEP) / 4, (bot + uv.getY(i) * hgt) / 4);
        walls.push(g);
        const c = new THREE.BoxGeometry(0.62, 0.12, STEP + 0.05); c.rotateY(yaw); c.translate(x, top + 0.06, z); caps.push(c);
        this.addBox(x, z, 0.3, STEP / 2 + 0.05, yaw, top + 0.1);
      }
    }
    if (walls.length) { const m = new THREE.Mesh(mergeGeometries(walls), wallMat); m.castShadow = m.receiveShadow = true; this.scene.add(m); }
    if (caps.length) this.scene.add(new THREE.Mesh(mergeGeometries(caps), capMat));
    // Gleisbrücke: Betonplatte quer über den Einschnitt, seitlich blaue Stahl-Randträger mit Geländer
    const deckTop = MAP.surface(D.cx, D.cz) - 0.02, span = (U.edge + 1.5) * 2, yawR = Math.atan2(D.rx, D.rz);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(D.hw * 2, 1.0, span), wallMat); slab.rotation.y = yawR; slab.position.set(D.cx, deckTop - 0.5, D.cz); slab.castShadow = slab.receiveShadow = true; this.scene.add(slab);
    const bars = [];
    for (const side of [-1, 1]) {
      const ox = D.rz * side * (D.hw - 0.15), oz = -D.rx * side * (D.hw - 0.15); // quer zu den Gleisen
      const girder = new THREE.BoxGeometry(0.3, 1.5, span); girder.rotateY(yawR); girder.translate(D.cx + ox, deckTop - 0.35, D.cz + oz); bars.push(girder);
      const rail = new THREE.BoxGeometry(0.08, 0.08, span); rail.rotateY(yawR); rail.translate(D.cx + ox, deckTop + 1.05, D.cz + oz); bars.push(rail);
      for (let t = -span / 2; t <= span / 2; t += 1.6) { const post = new THREE.BoxGeometry(0.07, 1.1, 0.07); post.translate(D.cx + ox + D.rx * t, deckTop + 0.55, D.cz + oz + D.rz * t); bars.push(post); }
      this.addBox(D.cx + ox, D.cz + oz, 0.2, span / 2, yawR, deckTop + 1.1); this.colliders[this.colliders.length - 1].bot = deckTop - 1.2; // Geländer: darunter frei
    }
    this.scene.add(new THREE.Mesh(mergeGeometries(bars), steel));
    // Lampen unter der Brücke (Wandleuchten)
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff2c8, emissive: 0xffe2a0, emissiveIntensity: 1.2 });
    const lamps = [];
    for (const side of [-1, 1]) for (const dt of [-3, 3]) {
      const q = MAP.ufPoint(U.cross + dt), x = q.x - q.tz * side * (U.half + 0.15), z = q.z + q.tx * side * (U.half + 0.15);
      const g = new THREE.BoxGeometry(0.15, 0.25, 0.9); g.rotateY(Math.atan2(q.tx, q.tz)); g.translate(x, MAP.roadHeight(q.x, q.z, true) + 3.4, z); lamps.push(g);
    }
    this.ufGlow = new THREE.Mesh(mergeGeometries(lamps), lampMat); this.scene.add(this.ufGlow);
  }

  buildBuildings() {
    const res = B.buildBuildings(this.data.buildings, height);
    this.scene.add(res.group);
    this.bld = res;
    for (const c of res.colliders) this.addCollider(c);
  }

  buildBarriers() {
    const wallMat = new THREE.MeshStandardMaterial({ map: pavingTex('#c9c0ad'), roughness: 0.95 });
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0x3e4448, roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x3f6f34, roughness: 1 });
    const geos = { wall: [], fence: [], hedge: [] };
    for (const b of this.data.barriers) {
      if (b.k === 'platform') continue;
      const kind = b.k === 'hedge' ? 'hedge' : b.k === 'fence' ? 'fence' : 'wall';
      const h = kind === 'fence' ? 1.3 : kind === 'hedge' ? 1.6 : b.k === 'retaining_wall' ? 2.2 : 2;
      const low = kind === 'wall' && b.p.some(([x, z]) => MAP.flatDist(x, z) < 14); // Mauer zum Stift entlang der Wiener Straße: max. 1,5 m
      const th = kind === 'fence' ? 0.05 : kind === 'hedge' ? 0.9 : 0.5;
      for (let i = 0; i < b.p.length - 1; i++) {
        const [ax, az] = b.p[i], [bx, bz] = b.p[i + 1], L = Math.hypot(bx - ax, bz - az);
        if (L < 0.3) continue;
        { let inUF = false; for (let t = 0; t <= 1.001; t += Math.min(1, 1 / Math.ceil(L))) { const x = ax + (bx - ax) * t, z = az + (bz - az) * t; if ((MAP.ufProject(x, z).d < MAP.UF.edge + 0.8 || MAP.hkProject(x, z).d < MAP.HK_CUT.half + 1.5) && MAP.cutDepth(x, z) > 0.1) { inUF = true; break; } if (this.onCarriageway(x, z, -0.3)) { inUF = true; break; } } if (inUF) continue; } // Einschnitte haben eigene Mauern; Mauern quer über Fahrbahnen (Kartenfehler) weglassen
        const ya = height(ax, az), yb = height(bx, bz), y = Math.min(ya, yb);
        const hh = low ? 1.4 : h;
        const g = new THREE.BoxGeometry(L, hh + Math.abs(ya - yb) + 1, th);
        g.translate(0, (hh + Math.abs(ya - yb) + 1) / 2 - 1, 0);
        g.rotateY(-Math.atan2(bz - az, bx - ax));
        g.translate((ax + bx) / 2, y, (az + bz) / 2);
        const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * L / 3, uv.getY(k) * hh / 3);
        geos[kind].push(g);
        const th2 = Math.atan2(bz - az, bx - ax);
        this.addBox((ax + bx) / 2, (az + bz) / 2, L / 2, th / 2 + 0.12, -th2, Math.max(ya, yb) + hh - 0.3);
      }
    }
    for (const [k, list] of Object.entries(geos)) if (list.length) {
      const m = new THREE.Mesh(mergeGeometries(list), k === 'wall' ? wallMat : k === 'fence' ? fenceMat : hedgeMat);
      m.castShadow = k !== 'fence'; m.receiveShadow = true; this.scene.add(m);
    }
  }

  buildLandmarks() {
    const s = this.scene;
    const place = (obj0, x, z, scale, y = null, yaw = 0) => {
      const obj = mergeStatic(obj0); obj.scale.setScalar(scale); obj.rotation.y = yaw;
      obj.position.set(x, y ?? height(x, z) - 0.1, z); s.add(obj); return obj;
    };
    // Säulen (Mariensäule, Pestsäule, Prandtsäule, Tutzsäule), Brunnen, Bildstöcke – Positionen aus OSM
    for (const p of this.data.pois) {
      if (p.k === 'column') { place(L.column(260, /pest|marien/i.test(p.name)), p.x, p.z, 0.028); this.addCircle(p.x, p.z, 1.8); }
      else if (p.k === 'fountain') {
        const g = new THREE.Group();
        const stone = new THREE.MeshStandardMaterial({ color: 0xd2cbbb, roughness: 0.9 });
        const basin = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.2, 0.8, 20, 1, true), stone); basin.position.y = 0.4; g.add(basin);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.18, 6, 24), stone); rim.rotation.x = Math.PI / 2; rim.position.y = 0.8; g.add(rim);
        const wat = new THREE.Mesh(new THREE.CircleGeometry(2.95, 20), this.poolMat || new THREE.MeshStandardMaterial({ color: 0x3fb4dc })); wat.rotation.x = -Math.PI / 2; wat.position.y = 0.6; g.add(wat);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 2.6, 10), stone); col.position.y = 1.3; g.add(col);
        const top = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), stone); top.position.y = 2.8; g.add(top);
        const mg = mergeStatic(g); mg.position.set(p.x, height(p.x, p.z) + 0.1, p.z); s.add(mg); this.addCircle(p.x, p.z, 3.1);
      } else if (p.k === 'shrine') {
        const g = new THREE.Group();
        const stone = new THREE.MeshStandardMaterial({ color: 0xdcd5c6 });
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.2, 0.5), stone); post.position.y = 1.1; g.add(post);
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.9, 0.6), stone); box.position.y = 2.6; g.add(box);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.6, 4), new THREE.MeshStandardMaterial({ color: 0x6a4030 })); roof.rotation.y = Math.PI / 4; roof.position.y = 3.35; g.add(roof);
        const mg = mergeStatic(g); mg.position.set(p.x, height(p.x, p.z), p.z); s.add(mg); this.addCircle(p.x, p.z, 0.5);
      }
    }
    // Kaiserkrone-Kuppel auf dem Kaisertrakt des Stifts (Ecke mit dem höheren Bauteil laut OSM)
    const domeAt = (x, z, h, type, sc) => { const d = mergeStatic(L.dome(80, 120, type)); d.scale.setScalar(sc); d.position.set(x, height(x, z) + h, z); s.add(d); };
    domeAt(81.5, 106.5, 17, 'krone', 0.1);
    // Ferne Berge: Leopoldsberg, Kahlenberg (Wienerwald)
    const farObj = (o0, sc2, x2, y2, z2) => { const o = mergeStatic(o0); o.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.fog = false; m.castShadow = false; if (m.material.color) m.material.color.lerp(new THREE.Color(0x9fb4c2), 0.35); } }); o.scale.setScalar(sc2); o.position.set(x2, y2, z2); s.add(o); };
    farObj(L.leopoldsberg(), 0.3, 2300, -40, 1500);
    farObj(L.kahlenberg(), 0.32, 1700, -40, 2400);
    farObj(L.hills(6000, 7, 0x456f3c), 0.4, -2200, -20, 2400);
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

  free(x, z, r = 1.5) {
    if (this.blocked(x, z, r)) return false;
    if (MAP.cutDepth(x, z) > 0.05 || MAP.cutDepth(x + r, z) > 0.05 || MAP.cutDepth(x - r, z) > 0.05 || MAP.cutDepth(x, z + r) > 0.05 || MAP.cutDepth(x, z - r) > 0.05) return false;
    if (this.roadAt(x, z, r)) return false;
    if (this.creekPath && MAP.creekDist(x, z) < 4 + r) return false;
    return true;
  }

  buildTrees() {
    const trees = [];
    const add = (x, z, near, conifer = rnd() < 0.25) => {
      if (!this.free(x, z, 1.2)) return;
      if (this.waterAreas.some((a) => B.inPoly(x, z, a.p))) return;
      const s = range(0.75, 1.25);
      trees.push({ x, z, y: height(x, z), s, conifer, near, hue: rnd() });
      if (near) this.addCircle(x, z, 0.4 * s, height(x, z) + 9);
    };
    for (const [x, z] of this.data.trees) add(x, z, true, false);
    // Parks, Gärten, Wald (Au) aus OSM-Flächen
    for (const a of this.data.areas) {
      if (a.k !== 'park' && a.k !== 'forest') continue;
      const [x0, x1, z0, z1] = a.bb, area = (x1 - x0) * (z1 - z0);
      const per = a.k === 'forest' ? 110 : 150;
      const n = Math.min(a.k === 'forest' ? (this.quality === 'schnell' ? 300 : 600) : 200, Math.round(area / per));
      for (let i = 0; i < n; i++) {
        const x = range(x0, x1), z = range(z0, z1);
        if (!B.inPoly(x, z, a.p)) continue;
        if ((a.holes || []).some((h) => B.inPoly(x, z, h))) continue;
        const inside = Math.abs(x) < 700 && z > -440 && z < 480;
        add(x, z, inside, a.k === 'forest' ? rnd() < 0.1 : rnd() < 0.2);
      }
    }
    // Ufer des Kierlingbachs
    if (this.creekPath) for (let s0 = 0; s0 < this.creekPath.total; s0 += range(9, 16)) {
      const p = this.creekPath.at(s0), side = rnd() < 0.5 ? -1 : 1;
      add(p.x - p.tz * side * 5.5, p.z + p.tx * side * 5.5, true, false);
    }
    // Wienerwald außerhalb (Süden, Westen) und Auwald im Norden – weit weg, einfach
    const step = this.quality === 'schnell' ? 40 : 30;
    for (let x = -1600; x < 1600; x += step) for (let z = -900; z < 1500; z += step) {
      const ring = Math.abs(x) > 760 || z > 520 || z < -470;
      if (!ring || (z < -700 && z > -1300)) continue;
      if (rnd() < 0.55) add(x + range(-5, 5), z + range(-5, 5), false, z > 520 ? rnd() < 0.4 : rnd() < 0.1);
    }
    // Alleebäume entlang ruhiger Straßen
    for (const rd of this.roadList) {
      if (!['residential', 'living_street', 'tertiary', 'unclassified'].includes(rd.t) || !rd.path || rd.path.total < 30) continue;
      let side = rnd() < 0.5 ? -1 : 1;
      for (let s0 = 10; s0 < rd.path.total - 10; s0 += range(11, 16)) {
        const p = rd.path.at(s0), off = rd.w / 2 + 2.2;
        if (rnd() < 0.55) add(p.x - p.tz * side * off, p.z + p.tx * side * off, true, false);
        if (rnd() < 0.3) side = -side;
      }
    }
    this.trees = trees;
    const trunkG = new THREE.CylinderGeometry(0.22, 0.32, 3, 6); trunkG.translate(0, 1.5, 0);
    const decG = new THREE.IcosahedronGeometry(2.6, 1); decG.scale(1, 1.15, 1); decG.translate(0, 5.2, 0);
    const conG = new THREE.ConeGeometry(2.4, 8, 7); conG.translate(0, 6, 0);
    const decLow = new THREE.IcosahedronGeometry(2.6, 0); decLow.scale(1, 1.15, 1); decLow.translate(0, 5.2, 0);
    const conLow = new THREE.ConeGeometry(2.4, 8, 5); conLow.translate(0, 6, 0);
    const trunkLow = new THREE.CylinderGeometry(0.22, 0.32, 3, 4); trunkLow.translate(0, 1.5, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 1 });
    this.crownMat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true });
    this.treeMeshes = [];
    const makeProc = (list, near) => {
      const [tg, dg, cg] = near ? [trunkG, decG, conG] : [trunkLow, decLow, conLow];
      const dec = list.filter((t) => !t.conifer), con = list.filter((t) => t.conifer);
      const tr = new THREE.InstancedMesh(tg, trunkMat, Math.max(1, list.length));
      const dm = new THREE.InstancedMesh(dg, this.crownMat, Math.max(1, dec.length));
      const cm = new THREE.InstancedMesh(cg, this.crownMat, Math.max(1, con.length));
      tr.count = list.length; dm.count = dec.length; cm.count = con.length;
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      list.forEach((t, i) => { m4.compose(new THREE.Vector3(t.x, t.y - 0.2, t.z), q.identity(), new THREE.Vector3(t.s, t.s, t.s)); tr.setMatrixAt(i, m4); });
      dec.forEach((t, i) => { q.setFromAxisAngle(up, t.hue * 6); m4.compose(new THREE.Vector3(t.x, t.y - 0.2, t.z), q, new THREE.Vector3(t.s, t.s, t.s)); dm.setMatrixAt(i, m4); });
      con.forEach((t, i) => { m4.compose(new THREE.Vector3(t.x, t.y - 0.2, t.z), q.identity(), new THREE.Vector3(t.s, t.s * 1.1, t.s)); cm.setMatrixAt(i, m4); });
      const group = new THREE.Group();
      for (const m of [tr, dm, cm]) { m.castShadow = near; m.receiveShadow = near; m.computeBoundingSphere(); group.add(m); }
      this.scene.add(group);
      const entry = { group, dm, cm, dec, con, trunk: tr };
      this.treeMeshes.push(entry);
      return entry;
    };
    // nahe Bäume in Zellen (je 160 m): nah = echtes Baum-Modell, weiter weg = einfache Form (spart Rechenleistung)
    this.treeCells = new Map();
    for (const t of trees.filter((t0) => t0.near)) {
      const k = `${Math.floor(t.x / 160)},${Math.floor(t.z / 160)}`;
      if (!this.treeCells.has(k)) this.treeCells.set(k, { cx: (Math.floor(t.x / 160) + 0.5) * 160, cz: (Math.floor(t.z / 160) + 0.5) * 160, list: [] });
      this.treeCells.get(k).list.push(t);
    }
    for (const c of this.treeCells.values()) c.proc = makeProc(c.list, true);
    makeProc(trees.filter((t) => !t.near), false);
  }

  /** Detailstufe der Bäume je Zelle umschalten */
  treeLod() {
    const cam = this.camera.position, R = this.perf.treeR;
    for (const c of this.treeCells.values()) {
      const d = Math.hypot(Math.max(0, Math.abs(cam.x - c.cx) - 80), Math.max(0, Math.abs(cam.z - c.cz) - 80));
      const detailed = d < R && c.model;
      if (c.model) c.model.visible = !!detailed;
      c.proc.group.visible = !detailed;
    }
  }

  colorTrees(season) {
    const c = new THREE.Color();
    const decCols = {
      winter: [0x8a7a6c, 0x7d6f63, 0x958675], fruehling: [0x8fcf5f, 0x9ad86a, 0xf3c6d8], sommer: [0x4f8f3a, 0x5a9a40, 0x467f34], herbst: [0xd9822b, 0xc8a02a, 0xa8452a, 0x7f8a30],
    }[season];
    for (const { dm, cm, dec, con } of this.treeMeshes) {
      dec.forEach((t, i) => { dm.setColorAt(i, c.setHex(decCols[Math.floor(t.hue * decCols.length) % decCols.length])); });
      con.forEach((t, i) => { c.setHex(0x2f5a34); if (season === 'winter') c.lerp(new THREE.Color(0xf0f4f6), 0.45); cm.setColorAt(i, c); });
      if (dm.instanceColor) dm.instanceColor.needsUpdate = true;
      if (cm.instanceColor) cm.instanceColor.needsUpdate = true;
    }

  }

  // ------------------------------------------------------------ Bepflanzung & Stadtmöbel (CC0-Modelle)
  async loadProps() {
    const season = this.season || 'sommer';
    const set = await PR.loadSet(season);
    if (this.dead || season !== this.season) return;
    if (this.propGroup) { this.scene.remove(this.propGroup); }
    this.propGroup = new THREE.Group();
    this.scene.add(this.propGroup);
    this.propsLoaded = true;
    // nahe Bäume: echte Baum-Modelle (je Zelle, nur in der Nähe sichtbar)
    const pl = (list, vMod) => list.map((t) => ({ x: t.x, y: t.y - 0.15, z: t.z, rot: t.hue * 6.28, s: t.s * 0.9, v: Math.floor(t.hue * 1000) % vMod }));
    for (const c of this.treeCells.values()) {
      const g = new THREE.Group();
      const dec = c.list.filter((t) => !t.conifer), con = c.list.filter((t) => t.conifer);
      g.add(PR.spread(set.trees, pl(dec.filter((t) => t.hue <= 0.8), set.trees.length)));
      g.add(PR.spread(set.birch, pl(dec.filter((t) => t.hue > 0.8), set.birch.length)));
      g.add(PR.spread(set.pine, pl(con, set.pine.length)));
      c.model = g; this.propGroup.add(g);
    }
    this.treeLod();
    this.propShadows();
    // Büsche in Parks und an Plätzen, Blumen in Beeten
    const bushes = [], flowers = [], plants = [];
    for (const a of this.data.areas) {
      if (!a.bb) continue;
      const [x0, x1, z0, z1] = a.bb, area = (x1 - x0) * (z1 - z0);
      if (Math.abs((x0 + x1) / 2) > 720 || (z0 + z1) / 2 < -450 || (z0 + z1) / 2 > 480) continue;
      if (a.k === 'park') for (let i = 0, n = Math.min(160, area / 90); i < n; i++) {
        const x = range(x0, x1), z = range(z0, z1);
        if (B.inPoly(x, z, a.p) && this.free(x, z, 0.8)) bushes.push({ x, y: height(x, z) - 0.1, z, rot: rnd() * 6, s: range(0.8, 1.5), v: (rnd() * 4) | 0 });
      }
      if (a.k === 'flowerbed' || (a.k === 'park' && area < 900)) for (let i = 0, n = Math.min(300, area / (a.k === 'flowerbed' ? 0.8 : 6)); i < n; i++) {
        const x = range(x0, x1), z = range(z0, z1);
        if (!B.inPoly(x, z, a.p) || this.roadAt(x, z, 0)) continue;
        (rnd() < 0.65 ? flowers : plants).push({ x, y: height(x, z) + 0.05, z, rot: rnd() * 6, s: range(0.8, 1.3), v: (rnd() * 2) | 0 });
      }
    }
    // Plätze freundlicher: Bänke, Mistkübel, Blumentröge, Büsche; im Advent ein Christkindlmarkt am Rathausplatz
    const furn = { bench: [], trash: [], market: [], gazebo: [], barrel: [] };
    const placeAround = (pl0, kind, n, rMin, rMax, faceIn = true, rad = 0.9) => {
      for (let i = 0, tries = 0; i < n && tries < n * 30; tries++) {
        const a = rnd() * Math.PI * 2, r = range(rMin, rMax), x = pl0.x + Math.cos(a) * r, z = pl0.z + Math.sin(a) * r;
        if (!this.free(x, z, rad) || this.bumpsInto(x, z)) continue;
        if ([...Object.values(furn)].flat().some((f) => Math.hypot(f.x - x, f.z - z) < rad * 2.5)) continue;
        const rot = faceIn ? Math.atan2(pl0.x - x, pl0.z - z) : rnd() * 6;
        furn[kind].push({ x, y: height(x, z), z, rot, s: 1, v: i });
        this.addCircle(x, z, rad * 0.7, height(x, z) + (kind === 'market' ? 3.5 : 1.2));
        i++;
      }
    };
    for (const pl0 of MAP.PLACES) {
      if (['happyland', 'kierlingtal', 'stift'].includes(pl0.id)) continue;
      placeAround(pl0, 'bench', pl0.id === 'aupark' ? 10 : 6, 4, pl0.r * 0.75, true, 1.0);
      placeAround(pl0, 'trash', 2, 4, pl0.r * 0.7, false, 0.4);
      for (let i = 0; i < 8; i++) {
        const a = rnd() * Math.PI * 2, r = range(3, pl0.r * 0.8), x = pl0.x + Math.cos(a) * r, z = pl0.z + Math.sin(a) * r;
        if (this.free(x, z, 1)) bushes.push({ x, y: height(x, z) - 0.1, z, rot: rnd() * 6, s: range(0.9, 1.3), v: i });
      }
    }
    // Bänke an ihren echten Orten (OSM)
    for (const f of this.data.furn || []) if (f.k === 'bench' && !this.blocked(f.x, f.z, 0.4)) { furn.bench.push({ x: f.x, y: height(f.x, f.z), z: f.z, rot: rnd() * 6, s: 1 }); this.addCircle(f.x, f.z, 0.7, height(f.x, f.z) + 1.2); }
    // Parkbänke entlang der Wege in Parks
    const parks = this.data.areas.filter((a2) => a2.k === 'park' && a2.bb);
    for (const rd of this.roadList) {
      if (!['footway', 'path', 'pedestrian'].includes(rd.t) || !rd.path || rd.deck) continue;
      for (let s0 = 6; s0 < rd.path.total - 4; s0 += 18) {
        const p = rd.path.at(s0), side = (s0 / 18) % 2 < 1 ? 1 : -1, off = rd.w / 2 + 0.8;
        const x = p.x - p.tz * side * off, z = p.z + p.tx * side * off;
        if (!parks.some((a2) => x > a2.bb[0] && x < a2.bb[1] && z > a2.bb[2] && z < a2.bb[3] && B.inPoly(x, z, a2.p))) continue;
        if (!this.free(x, z, 0.7) || furn.bench.some((f) => Math.hypot(f.x - x, f.z - z) < 6)) continue;
        furn.bench.push({ x, y: height(x, z), z, rot: Math.atan2(p.tz * side, -p.tx * side) + Math.PI, s: 1 });
        this.addCircle(x, z, 0.7, height(x, z) + 1.2);
      }
    }
    const advent = new Date().getMonth() === 11 || this.season === 'winter';
    const rp = MAP.PLACES.find((p) => p.id === 'rathausplatz');
    if (advent) placeAround(rp, 'market', 7, 6, 26, true, 2.2);
    placeAround(MAP.PLACES.find((p) => p.id === 'stadtplatz'), 'market', 3, 5, 30, true, 2.2);
    placeAround(MAP.PLACES.find((p) => p.id === 'aupark'), 'gazebo', 1, 0, 40, false, 2.8);
    this.propGroup.add(PR.spread(set.bush, bushes));
    if (this.season !== 'winter') { this.propGroup.add(PR.instances(set.flowers, flowers, { shadow: false })); this.propGroup.add(PR.spread(set.plants, plants, { shadow: false })); }
    this.propGroup.add(PR.instances(set.bench, furn.bench));
    this.propGroup.add(PR.instances(set.trash, furn.trash));
    this.propGroup.add(PR.spread(set.market, furn.market));
    this.propGroup.add(PR.instances(set.gazebo, furn.gazebo));
    // Christbaum am Rathausplatz (im Advent) mit leuchtenden Kugeln
    if (advent && set.pine[0]) {
      let x = rp.x, z = rp.z;
      for (let k = 0; k < 30 && !this.free(x, z, 2); k++) { x = rp.x + range(-15, 15); z = rp.z + range(-15, 15); }
      const tree = PR.instances(set.pine[0], [{ x, y: height(x, z), z, rot: 0, s: 1.25 }]);
      this.propGroup.add(tree);
      const pts = [];
      for (let i = 0; i < 140; i++) { const h = rnd() * 12 + 1, r = (13.5 - h) * 0.33 + 0.3, a = rnd() * 6.28; pts.push(x + Math.cos(a) * r, height(x, z) + h, z + Math.sin(a) * r); }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      this.xmasLights = new THREE.Points(gg, new THREE.PointsMaterial({ color: 0xffd36a, size: 0.35, transparent: true }));
      this.propGroup.add(this.xmasLights);
      this.addCircle(x, z, 1.5);
    }
    this.buildParkedCars();
    this.buildRideables();
    this.loadAnimals();
    setTimeout(() => { if (!this.dead) this.warmUp(); }, 1500);
  }

  // Parkende Autos: entlang ruhiger Straßen (halb am Gehsteig, wie in der Altstadt üblich) und auf Parkplätzen
  buildParkedCars() {
    if (this.parked) { this.scene.remove(this.parked.group); }
    const spots = [];
    const ok = (x, z, w = 1.3) => !this.blocked(x, z, w) && !spots.some((p) => Math.hypot(p.x - x, p.z - z) < 2.5);
    for (const rd of this.roadList) {
      if (!['residential', 'tertiary', 'unclassified', 'living_street'].includes(rd.t) || !rd.path || rd.path.total < 40 || rd.bridge || MAP.isLow(rd.name)) continue;
      const side = (rd.id.charCodeAt(rd.id.length - 1) % 2) ? 1 : -1;
      for (let s0 = 14; s0 < rd.path.total - 14; s0 += 5.6) {
        if (rnd() < 0.35) continue;
        const p = rd.path.at(s0), off = rd.w / 2 + 0.7;
        const x = p.x - p.tz * side * off, z = p.z + p.tx * side * off;
        if (ok(x, z)) spots.push({ x, z, yaw: Math.atan2(p.tx, p.tz) + (rnd() < 0.5 ? 0 : Math.PI) });
      }
    }
    for (const a of this.data.areas) {
      if (a.k !== 'parking' || !a.bb) continue;
      const [x0, x1, z0, z1] = a.bb;
      for (let x = x0 + 2; x < x1 - 2; x += 2.6) for (let z = z0 + 3; z < z1 - 3; z += 5.5) {
        if (!B.inPoly(x, z, a.p) || rnd() < 0.15) continue;
        if (ok(x, z, 1.2)) spots.push({ x, z, yaw: rnd() < 0.5 ? 0 : Math.PI });
      }
    }
    const max = this.quality === 'schnell' ? 160 : 340;
    spots.length = Math.min(spots.length, max);
    const group = new THREE.Group();
    const byKey = new Map();
    spots.forEach((sp, i) => { const seed = (i * 7 + 3) % 10, kind = i % 9 === 4 ? 'van' : 'car'; const k = `${kind}_${seed}`; if (!byKey.has(k)) byKey.set(k, { seed, kind, list: [] }); byKey.get(k).list.push(sp); });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3();
    for (const { seed, kind, list } of byKey.values()) {
      const g = V.carGeometry(seed, kind);
      const body = new THREE.InstancedMesh(g.body, V.BODY_MAT, list.length), lights = new THREE.InstancedMesh(g.lights, V.LIGHTS_OFF, list.length);
      list.forEach((sp, i) => { q.setFromAxisAngle(up, sp.yaw); m4.compose(pv.set(sp.x, height(sp.x, sp.z) + 0.15, sp.z), q, one); body.setMatrixAt(i, m4); lights.setMatrixAt(i, m4); });
      body.castShadow = true; body.receiveShadow = true;
      group.add(body, lights);
    }
    for (const sp of spots) this.addBox(sp.x, sp.z, 0.95, 2.2, -sp.yaw, height(sp.x, sp.z) + 1.6);
    // Parklücken-Markierung (in der Kurzparkzone der Innenstadt blau, sonst weiß)
    const lines = { blue: [], white: [] };
    for (const sp of spots) {
      const c = Math.sin(sp.yaw), cz = Math.cos(sp.yaw), y = MAP.surface(sp.x, sp.z) + 0.21, col = Math.hypot(sp.x + 100, sp.z) < 330 ? 'blue' : 'white';
      for (const e of [-2.8, 2.8]) { const g = new THREE.PlaneGeometry(2.1, 0.1); g.rotateX(-Math.PI / 2); g.rotateY(sp.yaw); g.translate(sp.x + c * e, y, sp.z + cz * e); lines[col].push(g); }
    }
    for (const [col, list] of Object.entries(lines)) if (list.length) group.add(new THREE.Mesh(mergeGeometries(list), new THREE.MeshBasicMaterial({ color: col === 'blue' ? 0x2a6fd6 : 0xf2f2f2, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 })));
    this.scene.add(group);
    this.parked = { group, spots };
  }

  // Hausnummern (blaue Emailtafeln wie in Österreich) aus den OSM-Adressen – alle Tafeln in einem Mesh
  buildHouseNumbers() {
    const list = [];
    const byPoly = (x, z) => this.data.buildings.find((b) => B.inPoly(x, z, b.p));
    for (const b of this.data.buildings) if (b.hn) list.push({ b, hn: b.hn, st: b.st });
    for (const a of this.data.addr || []) { const b = byPoly(a.x, a.z); if (b && !b.hn) list.push({ b, hn: a.hn, st: a.st }); }
    const uniq = [...new Set(list.map((l) => l.hn))].slice(0, 256);
    const N = 16, cell = 64;
    const atlas = canvasTex(N * cell, N * cell, (g) => {
      uniq.forEach((t, i) => {
        const x = (i % N) * cell, y = Math.floor(i / N) * cell;
        g.fillStyle = '#1f4aa0'; g.fillRect(x + 2, y + 10, cell - 4, cell - 20);
        g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(x + 6, y + 14, cell - 12, cell - 28);
        g.fillStyle = '#fff'; g.font = `bold ${t.length > 3 ? 18 : 24}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(t, x + cell / 2, y + cell / 2 + 1);
      });
    });
    atlas.wrapS = atlas.wrapT = THREE.ClampToEdgeWrapping; atlas.anisotropy = 4;
    const pos = [], uv = [], nor = [];
    for (const { b, hn, st } of list) {
      const idx = uniq.indexOf(hn); if (idx < 0) continue;
      // Wand zur (passenden) Straße
      let best = null, bd = Infinity;
      for (let i = 0; i < b.p.length; i++) {
        const [ax, az] = b.p[i], [bx, bz] = b.p[(i + 1) % b.p.length], L2 = Math.hypot(bx - ax, bz - az);
        if (L2 < 3) continue;
        const mx = ax + (bx - ax) * 0.3, mz = az + (bz - az) * 0.3;
        let nx = -(bz - az) / L2, nz = (bx - ax) / L2;
        if (B.inPoly(mx + nx * 0.4, mz + nz * 0.4, b.p)) { nx = -nx; nz = -nz; }
        const rd = this.roadAt(mx + nx * 3, mz + nz * 3, 12);
        if (!rd) continue;
        const d = MAP.distToPolyline(mx, mz, rd.p) - (rd.name === st ? 20 : 0);
        if (d < bd) { bd = d; best = { mx, mz, nx, nz, tx: (bx - ax) / L2, tz: (bz - az) / L2 }; }
      }
      if (!best) continue;
      const { mx, mz, nx, nz, tx, tz } = best, y = MAP.surface(mx, mz) + 2.6, w = 0.2, h = 0.15;
      const cx = mx + nx * 0.07, cz = mz + nz * 0.07;
      const P = (sx, sy) => [cx + tx * sx * w, y + sy * h, cz + tz * sx * w];
      const u0 = (idx % N) / N, v0 = 1 - (Math.floor(idx / N) + 1) / N, du = 1 / N;
      const A0 = P(-1, -1), A1 = P(1, -1), A2 = P(1, 1), A3 = P(-1, 1);
      // Ausrichtung prüfen: Vorderseite nach außen
      const flip = (tx * nz - tz * nx) > 0;
      const quad = flip ? [A1, A0, A3, A1, A3, A2] : [A0, A1, A2, A0, A2, A3];
      const quv = flip ? [[u0 + du, v0], [u0, v0], [u0, v0 + du], [u0 + du, v0], [u0, v0 + du], [u0 + du, v0 + du]] : [[u0, v0], [u0 + du, v0], [u0 + du, v0 + du], [u0, v0], [u0 + du, v0 + du], [u0, v0 + du]];
      quad.forEach((q, i) => { pos.push(...q); uv.push(...quv[i]); nor.push(nx, 0, nz); });
    }
    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    this.scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.4, side: THREE.DoubleSide })));
    this.houseNumbers = pos.length / 18;
  }

  // Streunende Hunde und Katzen (CC0-Modelle von Quaternius) auf Gehsteigen und Wegen
  async loadAnimals() {
    if (this.animals) return;
    this.animals = [];
    const { GLTFLoader } = await import('../three/GLTFLoader.js');
    const { MeshoptDecoder } = await import('../three/meshopt_decoder.module.js');
    const { clone } = await import('../three/SkeletonUtils.js');
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
    const get = (f) => new Promise((res) => loader.load(`assets/models/animals/${f}.glb`, res, undefined, () => res(null)));
    const [dog, cat] = await Promise.all([get('shiba'), get('cat')]);
    if (this.dead) return;
    const n = this.quality === 'schnell' ? 4 : 9;
    const make = (gltf, kind, i) => {
      if (!gltf) return;
      const model = clone(gltf.scene);
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model), sz = box.getSize(new THREE.Vector3());
      const target = kind === 'dog' ? 0.55 : 0.32, sc = target / sz.y;
      model.scale.setScalar(sc);
      const tints = kind === 'dog' ? [0xffffff, 0x6b4a30, 0x2a2522, 0xf1e6d2] : [0xffa860, 0x9a9aa2, 0x333333, 0xffffff];
      const tint = new THREE.Color(tints[i % tints.length]);
      model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.material = o.material.clone(); if (i % tints.length) o.material.color.multiply(tint); } });
      const pivot = new THREE.Group(); model.rotation.y = 0; pivot.add(model);
      const root = new THREE.Group(); root.add(pivot); this.scene.add(root);
      const mixer = new THREE.AnimationMixer(model), acts = {};
      for (const c of gltf.animations) { const nm = c.name.split('|').pop(); acts[nm] = mixer.clipAction(c); }
      const a = this.newAgent({ kind: 'animal', species: kind, root, mixer, acts, speed: kind === 'dog' ? 1.6 : 1.1, side: i % 2 ? 1 : -1, G: this.walkG, mode: 'walk', t: 0 }, 700 + i * 31);
      a.cur = null; this.playA(a, 'Walk');
      this.animals.push(a);
    };
    for (let i = 0; i < n; i++) { make(dog, 'dog', i); make(cat, 'cat', i); }
  }
  playA(a, name, fade = 0.25) {
    const act = a.acts[name] || a.acts.Walk; if (!act || a.cur === act) return;
    act.reset().play(); if (a.cur) act.crossFadeFrom(a.cur, fade, false); a.cur = act;
  }
  updateAnimals(dt) {
    if (!this.animals?.length) return;
    const pl = this.player, cam = this.camera.position;
    for (const a of this.animals) {
      a.t -= dt;
      const p0 = a.root.position, dpl = Math.hypot(pl.x - p0.x, pl.z - p0.z);
      // Verhalten: Katzen laufen vor der Figur weg, Hunde kommen schnuppern
      if (a.species === 'cat' && dpl < 3.5 && a.mode !== 'flee') { a.mode = 'flee'; a.t = 2.5; audio.play('meow', 0.5, true); }
      if (a.species === 'dog' && dpl < 4 && a.mode === 'walk' && Math.random() < 0.01) { a.mode = 'greet'; a.t = 3; audio.play('bark', 0.5, true); }
      if (a.t <= 0) { a.mode = Math.random() < 0.3 ? 'rest' : 'walk'; a.t = 3 + Math.random() * 6; }
      let v = a.mode === 'walk' ? a.speed : a.mode === 'flee' ? a.speed * 4 : 0;
      a.s += v * dt;
      if (a.s >= a.G.edges[a.edge].path.total) this.nextEdge(a);
      const q = this.agentPos(a, this.laneOf(a));
      let yaw = Math.atan2(q.tx, q.tz);
      if (a.mode === 'greet') yaw = Math.atan2(pl.x - q.x, pl.z - q.z);
      a.root.position.set(q.x, MAP.roadHeight(q.x, q.z) + 0.15, q.z);
      let d = yaw - a.root.rotation.y; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      a.root.rotation.y += d * Math.min(1, dt * 6);
      const dist = Math.hypot(q.x - cam.x, q.z - cam.z);
      a.root.visible = dist < this.perf.peopleR + 20;
      if (dist < 70) {
        this.playA(a, a.mode === 'flee' ? (a.acts.Run ? 'Run' : 'Gallop') : a.mode === 'walk' ? 'Walk' : a.mode === 'greet' ? 'Idle_2' : (a.species === 'cat' ? 'Idle_Eating' : 'Idle'));
        a.mixer.update(dt);
      }
    }
  }

  // Herumstehende Fahrräder (an Radständern) und Skateboards – die Figur kann aufsteigen
  buildRideables() {
    if (this.rideables) for (const r of this.rideables) if (r !== this.riding) this.scene.remove(r.obj);
    this.rideables = this.riding ? [this.riding] : [];
    const rackMat = new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.7, roughness: 0.35 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x2d7dd2, roughness: 0.6 }), wheelMat = new THREE.MeshStandardMaterial({ color: 0xf2d24b, roughness: 0.5 });
    const skate = () => {
      const g = new THREE.Group();
      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.82), deckMat); deck.position.y = 0.1; deck.castShadow = true; g.add(deck);
      for (const x of [-0.08, 0.08]) for (const z of [-0.28, 0.28]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.035, 10), wheelMat); w.rotation.z = Math.PI / 2; w.position.set(x, 0.04, z); g.add(w); }
      return g;
    };
    const spots = [['bahnhof', 6, 'bike'], ['aupark', 2, 'trike'], ['rathausplatz', 2, 'scooter'], ['bahnhof', 3, 'scooter'], ['rathausplatz', 3, 'bike'], ['stadtplatz', 3, 'bike'], ['niedermarkt', 3, 'bike'], ['stiftsplatz', 2, 'bike'], ['happyland', 3, 'bike'], ['aupark', 2, 'bike'],
      ['aupark', 2, 'skate'], ['rathausplatz', 1, 'skate'], ['leopoldihof', 1, 'skate'], ['stadtplatz', 1, 'skate'], ['happyland', 2, 'skate'], ['konventgarten', 1, 'skate']];
    const trike = () => {
      const g = new THREE.Group(), red = new THREE.MeshStandardMaterial({ color: [0xd63031, 0x0984e3, 0xfdcb6e][(rnd() * 3) | 0], roughness: 0.5 }), blk = new THREE.MeshStandardMaterial({ color: 0x1e1e1e });
      const wheel = (x, z, r) => { const w = new THREE.Mesh(new THREE.TorusGeometry(r, 0.035, 6, 16), blk); w.rotation.y = Math.PI / 2; w.position.set(x, r, z); g.add(w); };
      wheel(0, 0.35, 0.2); wheel(-0.25, -0.2, 0.13); wheel(0.25, -0.2, 0.13);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.6), red); frame.position.set(0, 0.3, 0.05); g.add(frame);
      const axle = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.08), red); axle.position.set(0, 0.15, -0.2); g.add(axle);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.22), blk); seat.position.set(0, 0.38, -0.08); g.add(seat);
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 6), red); fork.position.set(0, 0.45, 0.33); g.add(fork);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 6), blk); bar.rotation.z = Math.PI / 2; bar.position.set(0, 0.67, 0.33); g.add(bar);
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      return g;
    };
    const scooter = () => {
      const g = new THREE.Group(), col = new THREE.MeshStandardMaterial({ color: [0x00b894, 0xe84393, 0x636e72][(rnd() * 3) | 0], metalness: 0.4, roughness: 0.4 }), blk = new THREE.MeshStandardMaterial({ color: 0x1e1e1e });
      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.6), col); deck.position.set(0, 0.09, 0); g.add(deck);
      for (const z of [-0.3, 0.32]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 12), blk); w.rotation.z = Math.PI / 2; w.position.set(0, 0.07, z); g.add(w); }
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.85, 6), col); stem.position.set(0, 0.5, 0.32); stem.rotation.x = -0.12; g.add(stem);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.4, 6), blk); bar.rotation.z = Math.PI / 2; bar.position.set(0, 0.92, 0.37); g.add(bar);
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      return g;
    };
    const F = this.hero.model.scale.x; // Räder passend zur Größe der Figur
    const cycle = (trike) => { const b = V.rideBike((rnd() * 5) | 0, trike ? TRIKE_GEO : BIKE_GEO, trike); b.root.scale.setScalar(F); b.root.userData.crank = b.crank; return b.root; };
    const make = (type) => type === 'bike' ? cycle(false) : type === 'trike' ? cycle(true) : type === 'scooter' ? scooter() : skate();
    // Radabstellplätze an ihren echten Orten (OSM) mit 1–3 Rädern
    for (const f of this.data.furn || []) {
      if (f.k !== 'bikepark' || !this.free(f.x, f.z, 0.5)) continue;
      const n = 1 + ((rnd() * 2) | 0);
      for (let k = 0; k < n; k++) {
        const x = f.x + k * 0.8, z = f.z, y = height(x, z);
        const rack = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.025, 6, 14, Math.PI), rackMat); rack.position.set(x, y, z + 0.2); rack.rotation.y = Math.PI / 2; this.scene.add(rack);
        const obj = cycle(false); obj.position.set(x, y + 0.02, z); this.scene.add(obj);
        this.rideables.push({ type: 'bike', obj, free: true });
      }
    }
    // vereinzelt in der ganzen Stadt: an Gehwegen, in Parks, vor Häusern
    const kinds = ['bike', 'bike', 'trike', 'scooter', 'scooter', 'skate', 'skate'];
    const walkEdges = this.walkG.edges.filter((e) => e.path.total > 15);
    const count = this.quality === 'schnell' ? 18 : 30;
    for (let i = 0, tries = 0; i < count && tries < count * 20; tries++) {
      const e = walkEdges[(rnd() * walkEdges.length) | 0], p = e.path.at(rnd() * e.path.total), side = rnd() < 0.5 ? -1 : 1, off = e.w / 2 + 0.9;
      const x = p.x - p.tz * side * off, z = p.z + p.tx * side * off;
      if (Math.abs(x) > 660 || z < -400 || z > 450 || !this.free(x, z, 0.7)) continue;
      if (this.rideables.some((r) => Math.hypot(r.obj.position.x - x, r.obj.position.z - z) < 25)) continue;
      const type = kinds[i % kinds.length], obj = make(type);
      obj.position.set(x, height(x, z) + 0.05, z); obj.rotation.y = Math.atan2(p.tx, p.tz) + (rnd() - 0.5) * 0.6;
      this.scene.add(obj); this.rideables.push({ type, obj, free: true });
      i++;
    }
    let seed = 0;
    for (const [id, n, type] of spots) {
      const pl0 = MAP.PLACES.find((p) => p.id === id);
      let base = null;
      for (let t = 0; t < 60 && !base; t++) {
        const a = rnd() * Math.PI * 2, r = range(4, pl0.r * 0.7), x = pl0.x + Math.cos(a) * r, z = pl0.z + Math.sin(a) * r;
        let ok = true; for (let k = 0; k < n; k++) if (!this.free(x + k * 0.9, z, 0.6)) ok = false;
        if (ok) base = [x, z];
      }
      if (!base) continue;
      for (let k = 0; k < n; k++) {
        const x = base[0] + k * 0.9, z = base[1], y = height(x, z);
        let obj;
        if (type !== 'bike') obj = make(type);
        else {
          obj = cycle(false); seed++;
          const rack = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.025, 6, 14, Math.PI), rackMat); rack.position.set(x, y, z + 0.2); rack.rotation.y = Math.PI / 2; this.scene.add(rack);
        }
        obj.position.set(x, y + 0.05, z); obj.rotation.y = type === 'bike' ? 0 : rnd() * 6;
        this.scene.add(obj);
        this.rideables.push({ type, obj, free: true });
      }
    }
    // Cabrios und Buggys auf Parkplätzen, Buggys zusätzlich auf großen Wiesen
    { const polyArea = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const [x1, z1] = P[i], [x2, z2] = P[(i + 1) % P.length]; a += x1 * z2 - x2 * z1; } return Math.abs(a / 2); };
      const putCar = (type, P, n) => {
        const xs = P.map((q) => q[0]), zs = P.map((q) => q[1]);
        for (let t = 0; t < 60; t++) {
          const x = range(Math.min(...xs), Math.max(...xs)), z = range(Math.min(...zs), Math.max(...zs));
          if (!B.inPoly(x, z, P) || !this.free(x, z, 1.1 * F) || this.blocked(x, z, 1.0 * F) || this.bumpsInto(x, z) > 0) continue;
          const c = V.rideCar(type, n); c.root.scale.setScalar(F); c.root.userData.wheels = c.wheels;
          c.root.position.set(x, height(x, z) + 0.01, z); c.root.rotation.y = rnd() * 6; this.scene.add(c.root);
          this.rideables.push({ type, obj: c.root, free: true }); return true;
        }
        return false;
      };
      const lots = this.data.areas.filter((a) => a.k === 'parking').sort((a, b) => polyArea(b.p) - polyArea(a.p)).slice(0, 10);
      lots.forEach((a, i) => putCar(i % 2 ? 'buggy' : 'cabrio', a.p, i));
      const meadows = this.data.areas.filter((a) => (a.k === 'park' || a.k === 'pitch') && polyArea(a.p) > 1500).sort((a, b) => polyArea(b.p) - polyArea(a.p)).slice(0, 4);
      meadows.forEach((a, i) => putCar('buggy', a.p, i + 1)); }
    // Polizeiflugzeug am Niedermarkt
    { const nm = MAP.PLACES.find((p) => p.id === 'niedermarkt');
      for (let t = 0; t < 200; t++) {
        const a = rnd() * Math.PI * 2, r = range(2, nm.r * 0.8), x = nm.x + Math.cos(a) * r, z = nm.z + Math.sin(a) * r;
        if (!this.free(x, z, 1.6 * F) || this.blocked(x, z, 1.4 * F)) continue;
        const pp = { root: buildPlane() }; pp.root.scale.setScalar(F);
        pp.root.position.set(x, height(x, z) + 0.01, z); pp.root.rotation.y = rnd() * 6; this.scene.add(pp.root);
        this.rideables.push({ type: 'plane', obj: pp.root, free: true });
        break;
      } }
    // goldene Motorräder an markanten Plätzen
    for (const id of ['rathausplatz', 'niedermarkt', 'stadtplatz', 'aupark', 'bahnhof', 'happyland', 'stiftsplatz']) {
      const pl0 = MAP.PLACES.find((p) => p.id === id); if (!pl0) continue;
      for (let t = 0; t < 80; t++) {
        const a = rnd() * Math.PI * 2, r = range(3, pl0.r * 0.6), x = pl0.x + Math.cos(a) * r, z = pl0.z + Math.sin(a) * r;
        if (!this.free(x, z, 1.0) || this.roadAt(x, z, 0)?.t && !['pedestrian', 'footway'].includes(this.roadAt(x, z, 0).t)) continue;
        const obj = V.goldMoto(MOTO_GEO).root; obj.scale.setScalar(F);
        obj.position.set(x, height(x, z) + 0.02, z); obj.rotation.y = rnd() * 6; this.scene.add(obj);
        this.rideables.push({ type: 'moto', obj, free: true });
        break;
      }
    }
  }

  nearRideable() {
    const pl = this.player;
    let best = null, bd = 2.3;
    for (const r of this.rideables || []) { if (!r.free) continue; const d = Math.hypot(r.obj.position.x - pl.x, r.obj.position.z - pl.z); if (d < bd) { bd = d; best = r; } }
    return best;
  }

  toggleRide() {
    const pl = this.player;
    if (this.riding) {
      if (this.riding.type === 'plane' && this.fl && !(this.fl.ground && this.fl.v < 3)) { this.say('✈️ Erst landen und anhalten: Gas loslassen, sanft runter, ausrollen lassen.', 2.2); audio.play('click'); return; }
      const r = this.riding; this.riding = null; r.free = true; pl.flyH = 0; const F0 = this.hero.model.scale.x || 1;
      if (r.type === 'plane') { this.setPlaneMode(0, true); r.obj.userData.beaconMat.emissiveIntensity = 0; r.obj.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), pl.face); this.hero.root.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), pl.face); this.camera.up.set(0, 1, 0); this.fl = null; this.jet = false; this._exitY = pl.y; }
      this.hero.setGear?.(false);
      if (r.type === 'plane') { const y0 = this._exitY ?? pl.y; pl.x += Math.cos(pl.face) * 1.6 * (this.hero.model.scale.x || 1); pl.z -= Math.sin(pl.face) * 1.6 * (this.hero.model.scale.x || 1); pl.y = this.floorAt(pl.x, pl.z, y0 + 0.3); pl.vy = 0; } // auch auf Dächern aussteigen
      else if (RIDE[r.type].car) { r.obj.rotation.z = 0; r.obj.rotation.x = 0; for (const side of [1, -1]) { const nx = pl.x + Math.cos(pl.face) * 1.0 * side * F0, nz = pl.z - Math.sin(pl.face) * 1.0 * side * F0; if (!this.blocked(nx, nz, 0.35)) { pl.x = nx; pl.z = nz; break; } } }
      else { r.obj.position.set(pl.x + Math.cos(pl.face) * 0.8, height(pl.x, pl.z) + 0.02, pl.z - Math.sin(pl.face) * 0.8); r.obj.rotation.z = 0; }
      this.hero.root.rotation.z = 0; this.hero.root.rotation.x = 0;
      this.say(`${RIDE[r.type].name} abgestellt.`, 1.5);
      audio.play('click');
      return;
    }
    const r = this.nearRideable();
    if (!r) return;
    r.free = false; this.riding = r;
    this.hero.setGear?.(true);
    this.hero.setRide?.(r.type === 'trike' ? TRIKE_GEO : r.type === 'moto' ? MOTO_GEO : r.type === 'plane' ? PLANE_GEO : RIDE[r.type].car ? CAR_GEO : BIKE_GEO);
    if (RIDE[r.type].car) this.hero.setGear?.(r.type === 'buggy');
    this.jet = false;
    if (r.type === 'plane') { this.hero.setGear?.(false); this.startFlight(r.obj); }
    audio.play('boing', 0.6);
    if (r.type === 'plane') this.say('✈️ Grüner Knopf halten = Gas. Joystick: hoch/runter = steigen/sinken (Looping!), links/rechts = rollen. Ab Tempo mit Joystick hoch abheben. 🔥 = Düsenjet, 2× schnell = Nachbrenner.', 6);
    else if (r.type === 'cabrio') this.say('🚗 Cabrio! Auf den Straßen am schnellsten, auf Wiesen geht’s nur langsam. Rennen-Taste = Vollgas. Nochmal tippen zum Aussteigen.', 3.5);
    else if (r.type === 'buggy') this.say('🏎️ Geländebuggy! Fährt auf Straßen und quer über Wiesen und Parks. Rennen-Taste = Vollgas.', 3.5);
    else if (r.type === 'moto') this.say('🏍️ Goldenes Motorrad! Helm auf – und jetzt richtig Gas geben (Rennen-Taste)! Nochmal tippen zum Absteigen.', 3.5);
    else this.say(`Los geht’s mit dem ${RIDE[r.type].name}! ${RIDE[r.type].icon} Helm auf, Schoner an – sicher ist sicher! Nochmal tippen zum Absteigen.`, 3);
  }

  /** Personen und fahrende Fahrzeuge sind fest – man läuft nicht hindurch. Rückgabe: wie tief man „drin“ wäre (0 = frei).
   *  Hinausgehen ist immer erlaubt, damit man nie festhängt (z. B. wenn ein Auto die Figur berührt). */
  bumpsInto(x, z) {
    let depth = 0;
    for (const w of this.walkers || []) {
      if (!w.p.root.visible) continue;
      const p = w.p.root.position;
      if (Math.abs(p.x - x) > 1 || Math.abs(p.z - z) > 1) continue;
      depth = Math.max(depth, 0.62 - Math.hypot(p.x - x, p.z - z));
    }
    for (const v of [...(this.vehicles || []), ...(this.buses || [])]) {
      if (!v.mesh.visible || v === this.riding || v === this.aboard?.veh) continue;
      const p = v.mesh.position, dx = x - p.x, dz = z - p.z;
      if (Math.abs(dx) > 7 || Math.abs(dz) > 7) continue;
      const c = Math.cos(v.yaw), s = Math.sin(v.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c;
      const hw = (v.kind === 'bus' ? 1.3 : v.kind === 'bike' || v.kind === 'moto' ? 0.35 : 0.95) + 0.35, hl = (v.len || 4) / 2 + 0.35;
      depth = Math.max(depth, Math.min(hw - Math.abs(lx), hl - Math.abs(lz)));
    }
    return Math.max(0, depth);
  }

  buildLamps() {
    this.lamps = [];
    // Kreisverkehre: Mittelpunkt und Radius (Laternen nur außen am Rand, nie auf der Fahrbahn oder Mittelinsel)
    const rings = [];
    for (const rd of this.roadList) if (rd.rb) {
      let r = rings.find((q) => rd.p.some(([x, z]) => Math.hypot(x - q.x, z - q.z) < 40));
      if (!r) { r = { pts: [] }; rings.push(r); }
      r.pts.push(...rd.p); r.x = r.pts.reduce((a, p) => a + p[0], 0) / r.pts.length; r.z = r.pts.reduce((a, p) => a + p[1], 0) / r.pts.length; r.w = rd.w;
    }
    for (const r of rings) r.r = r.pts.reduce((a, p) => a + Math.hypot(p[0] - r.x, p[1] - r.z), 0) / r.pts.length;
    const DRIVE = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'service', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link'];
    const badSpot = (x, z) => this.onCarriageway(x, z, 0.5) || rings.some((r) => Math.hypot(x - r.x, z - r.z) < r.r + r.w / 2 + 0.6)
      || this.roadsAt(x, z).some((rd) => DRIVE.includes(rd.t) && !rd.bridge) || this.roadAt(x, z, 0.3)?.t && DRIVE.includes(this.roadAt(x, z, 0.3).t);
    for (const rd of this.roadList) {
      if (!rd.path || rd.deck || rd.id === 'hkstiege') continue;
      const town = Math.abs(rd.p[0][0]) < 620 && rd.p[0][1] > -420 && rd.p[0][1] < 440;
      if (!['primary', 'tertiary', 'residential', 'living_street', 'pedestrian', 'unclassified', 'secondary', 'service'].includes(rd.t) && !(town && ['footway', 'path', 'steps', 'cycleway'].includes(rd.t))) continue;
      const spacing = ['primary', 'tertiary', 'secondary'].includes(rd.t) ? 18 : rd.t === 'service' ? 30 : 22;
      let side = 1;
      for (let s0 = 6; s0 < rd.path.total - 3; s0 += spacing) {
        const p = rd.path.at(s0), off = rd.w / 2 + 0.9;
        const x = p.x - p.tz * side * off, z = p.z + p.tx * side * off;
        if (this.blocked(x, z, 0.3) || badSpot(x, z)) { side = -side; continue; }
        this.lamps.push({ x, z, y: height(x, z), yaw: Math.atan2(p.tz * side, -p.tx * side) });
        side = -side;
      }
    }
    for (const f of this.data.furn || []) if (f.k === 'lamp' && !badSpot(f.x, f.z) && !this.lamps.some((l) => Math.hypot(l.x - f.x, l.z - f.z) < 6)) this.lamps.push({ x: f.x, z: f.z, y: height(f.x, f.z), yaw: 0 });
    const pole = new THREE.CylinderGeometry(0.07, 0.1, 5, 6); pole.translate(0, 2.5, 0);
    const head = new THREE.BoxGeometry(0.5, 0.18, 0.35); head.translate(0, 5, 0.45);
    const arm = new THREE.BoxGeometry(0.06, 0.06, 0.6); arm.translate(0, 5.05, 0.25);
    const dark = new THREE.MeshStandardMaterial({ color: 0x2f3438, metalness: 0.5, roughness: 0.5 });
    this.lampHeadMat = new THREE.MeshStandardMaterial({ color: 0xfff3d6, emissive: 0xffd28a, emissiveIntensity: 0 });
    const n = Math.max(1, this.lamps.length);
    const meshes = [new THREE.InstancedMesh(pole, dark, n), new THREE.InstancedMesh(arm, dark, n), new THREE.InstancedMesh(head, this.lampHeadMat, n)];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    this.lamps.forEach((l, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), l.yaw); m4.compose(new THREE.Vector3(l.x, l.y, l.z), q, one); meshes.forEach((m) => m.setMatrixAt(i, m4)); });
    meshes.forEach((m) => { m.count = this.lamps.length; m.castShadow = true; this.scene.add(m); });
    const glowTex = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,214,150,0.9)'); gr.addColorStop(1, 'rgba(255,214,150,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
    const pool = new THREE.PlaneGeometry(9, 9); pool.rotateX(-Math.PI / 2);
    this.glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 });
    const pools = new THREE.InstancedMesh(pool, this.glowMat, n);
    this.lamps.forEach((l, i) => { const ox = Math.sin(l.yaw) * 0.6, oz = Math.cos(l.yaw) * 0.6; m4.makeTranslation(l.x + ox, height(l.x + ox, l.z + oz) + 0.3, l.z + oz); pools.setMatrixAt(i, m4); });
    pools.count = this.lamps.length;
    this.scene.add(pools);
    for (const l of this.lamps) this.addCircle(l.x, l.z, 0.15, l.y + 5);
  }

  buildSigns() {
    const s = this.scene;
    const post = new THREE.MeshStandardMaterial({ color: 0x8a8f94, metalness: 0.5 });
    const mkSign = (text, x, z, yaw, w, bg, fg, hgt = 2.6) => {
      const g = new THREE.Group();
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, hgt + 0.4, 6), post); p.position.y = (hgt + 0.4) / 2; g.add(p);
      g.add(this.signMesh(text, w, w * 0.22, bg, fg, 0, hgt, 0.06));
      g.position.set(x, height(x, z) - 0.1, z); g.rotation.y = yaw; s.add(g);
    };
    // Straßennamen-Schilder (blau, wie in Österreich) – je Straße eins pro ~250 m
    const last = new Map();
    for (const rd of this.roadList) {
      if (!rd.name || !rd.path || rd.path.total < 25 || ['footway', 'path', 'steps', 'service'].includes(rd.t)) continue;
      const p = rd.path.at(Math.min(10, rd.path.total / 2));
      const prev = last.get(rd.name);
      if (prev && prev.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < 250)) continue;
      const off = rd.w / 2 + 1.2, x = p.x - p.tz * off, z = p.z + p.tx * off;
      if (this.blocked(x, z, 0.4)) continue;
      mkSign(rd.name, x, z, Math.atan2(p.tx, p.tz) + Math.PI / 2, 2.4, '#1f4aa0', '#ffffff', 2.4);
      if (!last.has(rd.name)) last.set(rd.name, []);
      last.get(rd.name).push([p.x, p.z]);
    }
    // Namensschilder an bekannten Gebäuden (an der Wand zur nächsten Straße)
    for (const b of this.data.buildings) {
      if (!b.name || /^(Burg Kebap|Juri|Gyros|Pizzeria|Giant|KFZ)/.test(b.name)) continue;
      let best = null, bd = Infinity;
      for (let i = 0; i < b.p.length; i++) {
        const [ax, az] = b.p[i], [bx, bz] = b.p[(i + 1) % b.p.length], L2 = Math.hypot(bx - ax, bz - az);
        if (L2 < 4) continue;
        const mx = (ax + bx) / 2, mz = (az + bz) / 2, rd = this.roadAt(mx, mz, 30);
        const d = rd ? MAP.distToPolyline(mx, mz, rd.p) : 99;
        if (d < bd) { bd = d; best = { mx, mz, nx: -(bz - az) / L2, nz: (bx - ax) / L2 }; }
      }
      if (!best) continue;
      // nach außen zeigen
      let { nx, nz } = best;
      if (B.inPoly(best.mx + nx * 0.5, best.mz + nz * 0.5, b.p)) { nx = -nx; nz = -nz; }
      const w = Math.min(7, 1.2 + b.name.length * 0.28);
      const sign = this.signMesh(b.name, w, 0.9, '#f6f1e4', '#5a3a1a');
      sign.position.set(best.mx + nx * 0.12, height(best.mx, best.mz) + 3.4, best.mz + nz * 0.12);
      sign.rotation.y = Math.atan2(nx, nz);
      s.add(sign);
    }
    // Bahnhofs-Schild
    const st = this.data.pois.find((p) => p.k === 'station');
    if (st) mkSign('Klosterneuburg-Kierling', st.x + 8, st.z + 3, 0.9, 4.6, '#ffffff', '#1f3b70', 2.8);
    // Ortstafeln an den Stadteinfahrten (Wiener Straße, Kierlinger Straße)
    mkSign('Klosterneuburg', -700, 62, Math.PI / 2, 3.2, '#f2c200', '#111111', 1.8);
  }

  buildRail() {
    const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.8, roughness: 0.3 });
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x8b8276, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
    const geos = [], rails = [];
    for (const r of this.data.rails) {
      const path = samplePath(r);
      geos.push(stripGeometry(path, 3.6, 0.12, 1, 4));
      for (const o of [-0.72, 0.72]) {
        const off = path.pts.map((p, i) => { const q = path.at(path.len[i]); return [p[0] - q.tz * o, p[1] + q.tx * o]; });
        rails.push(stripGeometry(samplePath(off), 0.12, 0.32, 1, 4));
      }
    }
    if (geos.length) { const m = new THREE.Mesh(mergeGeometries(geos), bedMat); m.receiveShadow = true; this.scene.add(m); }
    if (rails.length) this.scene.add(new THREE.Mesh(mergeGeometries(rails), steel));
    this.trainPath = this.data.train?.length > 1 ? samplePath(this.data.train) : null;
    // Bahnsteigdach am Bahnhof
    const st = this.data.pois.find((p) => p.k === 'station');
    if (st && this.trainPath) {
      let bs = 0, bd = Infinity;
      for (let s0 = 0; s0 < this.trainPath.total; s0 += 2) { const q = this.trainPath.at(s0), d = Math.hypot(q.x - st.x, q.z - st.z); if (d < bd) { bd = d; bs = s0; } }
      this.stationS = bs;
    }
    this.buildTrainSet();
  }

  buildPaws() {
    const gold = new THREE.MeshStandardMaterial({ color: 0xffcf3a, metalness: 0.75, roughness: 0.25, emissive: 0x6a4a00, emissiveIntensity: 0.6 });
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending });
    this.paws = MAP.PAWS.map((p0, i) => {
      const p = { ...p0 };
      // falls in einem Gebäude: zur nächsten freien Stelle schieben
      for (let k = 0; k < 40 && this.blocked(p.x, p.z, 0.8); k++) { const a = k * 2.4, r = 1 + k * 0.6; p.x = p0.x + Math.cos(a) * r; p.z = p0.z + Math.sin(a) * r; }
      const g = new THREE.Group();
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 10), gold); pad.scale.set(1, 0.85, 0.35); g.add(pad);
      for (const [x, y] of [[-0.3, 0.32], [-0.1, 0.45], [0.1, 0.45], [0.3, 0.32]]) { const t = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), gold); t.scale.z = 0.4; t.position.set(x, y, 0); g.add(t); }
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.9, 40, 10, 1, true), beamMat); beam.position.y = 20;
      const holder = new THREE.Group(); holder.add(g); holder.add(beam);
      const y = height(p.x, p.z) + 1.1;
      holder.position.set(p.x, y, p.z);
      holder.visible = !this.found.has(i);
      this.scene.add(holder);
      return { ...p, i, holder, spin: g, y };
    });
  }

  // ------------------------------------------------------------ Verkehr & Leute (auf dem OSM-Straßennetz)
  prepGraph(G) {
    G.adj = G.nodes.map(() => []);
    G.edges.forEach((e, i) => { e.path = samplePath(e.p); G.adj[e.a].push(i); G.adj[e.b].push(i); });
    // Randknoten = Ausfahrten (dort verschwinden Autos und tauchen woanders wieder auf)
    G.exits = G.nodes.map(([x, z], i) => G.adj[i].length === 1 && (Math.abs(x) > 640 || z < -380 || z > 420)).map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    return G;
  }

  buildTraffic() {
    this.drive = this.prepGraph(this.data.drive);
    this.walkG = this.prepGraph(this.data.walk);
    this.vehicles = [];
    const n = this.perfLevel >= 2 ? 14 : 24;
    for (let i = 0; i < n; i++) {
      const kind = i % 6 === 5 ? 'van' : i % 8 === 3 ? 'taxi' : 'car';
      const mesh = V.car(i * 3 + 1, kind);
      if (kind === 'taxi') { const sg = T.taxiSign(); sg.position.set(0, 1.62, -0.2); mesh.add(sg); }
      this.scene.add(mesh);
      this.vehicles.push(this.newAgent({ mesh, kind, speed: kind === 'bus' ? 7 : range(7.5, 10), len: mesh.userData.length, G: this.drive }, i));
    }
    for (let i = 0; i < (this.quality === 'schnell' ? 5 : 9); i++) {
      const motor = i % 3 === 2;
      const gold = motor && i % 6 === 2; // jedes zweite Motorrad im Verkehr ist golden
      const b = V.bike(i, motor, gold);
      this.scene.add(b.root);
      this.vehicles.push(this.newAgent({ mesh: b.root, seat: b.seat, kind: motor ? 'moto' : 'bike', speed: motor ? 10 : range(4, 5.5), len: 1.8, G: this.drive }, 100 + i));
    }
    this.walkers = [];
    this.buildTransit();
  }

  newAgent(a, seed) {
    const G = a.G;
    // bevorzugt Kanten mit echter Straße (nicht Sackgasse am Rand)
    let e = (seed * 37) % G.edges.length;
    for (let k = 0; k < 20 && G.edges[e].path.total < 20; k++) e = (e + 7) % G.edges.length;
    Object.assign(a, { edge: e, dir: seed % 2 ? 1 : -1, s: (seed * 13) % Math.max(5, G.edges[e].path.total), v: a.speed, yaw: 0, active: true });
    return a;
  }

  spawnPeople() {
    const season = this.season;
    for (const w of this.walkers) w.p.root.parent?.remove(w.p.root);
    this.walkers = [];
    let seed = 1;
    const winterOk = (k) => season !== 'winter' || ![0, 4].includes(k % P.PEOPLE_FILES.length); // im Winter keine kurzen Hosen/Kleider
    const person = () => { while (!winterOk(seed)) seed++; return P.makePerson(seed++, season); };
    const count = this.perfLevel >= 3 ? 30 : this.perfLevel >= 2 ? 45 : this.quality === 'schnell' ? 40 : 80; // Tablet: weniger Fußgänger
    // Fußgänger bevorzugt in der Altstadt starten
    const town = this.walkG.edges.map((e, i) => i).filter((i) => { const [x, z] = this.walkG.edges[i].p[0]; return Math.hypot(x + 60, z) < 330; });
    for (let i = 0; i < count; i++) {
      const p = person();
      this.scene.add(p.root);
      const a = this.newAgent({ p, kind: 'walk', speed: range(1.1, 1.6), side: i % 2 ? 1 : -1, G: this.walkG }, 300 + i * 13);
      if (town.length) { a.edge = town[(i * 17) % town.length]; a.s = 0; }
      a.v = a.speed;
      this.walkers.push(a);
    }
    // Leute, die auf den Plätzen stehen und plaudern
    for (const pl of MAP.PLACES.filter((q) => ['rathausplatz', 'stiftsplatz', 'stadtplatz', 'niedermarkt', 'leopoldihof', 'bahnhof', 'konventgarten', 'aupark'].includes(q.id))) for (let k = 0; k < 4; k++) {
      let x = pl.x, z = pl.z;
      for (let t = 0; t < 20; t++) { const a = rnd() * Math.PI * 2, r = range(3, pl.r * 0.6); x = pl.x + Math.cos(a) * r; z = pl.z + Math.sin(a) * r; if (!this.blocked(x, z, 0.6) && !this.roadAt(x, z, -1)) break; }
      const p = person();
      p.root.position.set(x, height(x, z) + 0.15, z); p.root.rotation.y = rnd() * 6;
      this.scene.add(p.root);
      this.walkers.push({ p, kind: 'stand', x, z, v: 0 });
    }
    for (const [x, z] of this.shopPeople || []) { // Kundschaft und Personal im Supermarkt
      const p = person(); p.root.position.set(x, this.shop.y0 + 0.02, z); p.root.rotation.y = this.shopYaw + (rnd() < 0.5 ? 0 : Math.PI);
      this.scene.add(p.root); this.walkers.push({ p, kind: 'stand', x, z, v: 0 });
    }
    for (const v of this.vehicles) if (v.seat) {
      if (v.rider) v.seat.remove(v.rider.root);
      v.rider = person();
      v.rider.root.rotation.y = 0;
      v.seat.add(v.rider.root);
      { const hips = v.rider.root.getObjectByName('Hips'); v.rider.root.updateMatrixWorld(true); const hp = new THREE.Vector3(); if (hips) { hips.getWorldPosition(hp); v.rider.root.worldToLocal(hp); } v.rider.root.position.set(0, -(hips ? hp.y : 0.86) + 0.07, -(hips ? hp.z : 0)); } // Becken genau auf den Sattel
      if (!v.mesh.userData.helmet) v.mesh.userData.helmet = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: [0x2e86de, 0xe84393, 0x27ae60, 0xf1c40f][(rnd() * 4) | 0], roughness: 0.4 }));
      if (v.mesh.userData.helmet) {
        const head = v.rider.root.getObjectByName('Head');
        if (head) { const s = new THREE.Vector3(); head.getWorldScale(s); const h = v.mesh.userData.helmet; h.scale.setScalar(1 / s.x); h.position.set(0, 0.12 / s.x, 0.01 / s.x); head.add(h); }
      }
    }
    this.applyPopulation(true);
  }

  agentPos(a, offset) {
    const e = a.G.edges[a.edge], p = e.path.at(a.dir > 0 ? a.s : e.path.total - a.s);
    const tx = p.tx * a.dir, tz = p.tz * a.dir;
    return { x: p.x - tz * offset, z: p.z + tx * offset, tx, tz };
  }

  nextEdge(a) {
    const G = a.G, e = G.edges[a.edge], node = a.dir > 0 ? e.b : e.a;
    if (G.exits.includes(node) && a.kind !== 'walk' && a.kind !== 'stand') { // an der Stadtgrenze: woanders neu einfahren
      const ex = G.exits[(Math.random() * G.exits.length) | 0];
      a.edge = G.adj[ex][0]; a.dir = G.edges[a.edge].a === ex ? 1 : -1; a.s = 0;
      return;
    }
    let opts = G.adj[node].filter((i) => i !== a.edge);
    if (a.kind === 'walk') opts = opts.filter((i) => G.edges[i].t !== 'primary' || Math.random() < 0.3);
    if (!opts.length) opts = [a.edge];
    a.edge = opts[(Math.random() * opts.length) | 0];
    a.dir = G.edges[a.edge].a === node ? 1 : -1;
    a.s = 0;
  }

  laneOf(a) {
    const e = a.G.edges[a.edge];
    if (a.kind === 'walk' || a.kind === 'animal') return e.w >= 5 ? (e.w / 2 + 1.1) * a.side : 0.3 * a.side; // auf dem Gehsteig
    if (a.kind === 'bike') return Math.max(0.6, e.w / 2 - 0.9);
    return e.w >= 6 ? e.w * 0.25 : 0.4;
  }

  updateAgents(dt) {
    const pl = this.player, cam = this.camera.position;
    for (const a of this.vehicles) {
      if (!a.active) { a.mesh.visible = false; continue; }
      const e = a.G.edges[a.edge], lane = this.laneOf(a);
      const pos = this.agentPos(a, lane);
      let target = a.speed * (e.w < 5 ? 0.6 : 1);
      const check = (ox, oz, dist) => {
        const dx = ox - pos.x, dz = oz - pos.z, ahead = dx * pos.tx + dz * pos.tz, side = Math.abs(-dx * pos.tz + dz * pos.tx);
        if (ahead > 0 && ahead < dist && side < 1.8) target = Math.min(target, Math.max(0, (ahead - a.len / 2 - 2.5) * 1.2));
      };
      if (this.riding !== a) check(pl.x, pl.z, 16);
      for (const sg of this.signals || []) if (sg.state !== 'green') { const dx = sg.x - pos.x, dz = sg.z - pos.z, ahead = dx * pos.tx + dz * pos.tz; if (ahead > 2 && ahead < 25 && Math.abs(-dx * pos.tz + dz * pos.tx) < 6) target = Math.min(target, Math.max(0, (ahead - a.len / 2 - 2.5) * 0.9)); }
      for (const b of this.vehicles) if (b !== a && b.active && b.mesh.visible) check(b.mesh.position.x, b.mesh.position.z, 14);
      for (const b of this.buses || []) { const dx = b.mesh.position.x - pos.x, dz = b.mesh.position.z - pos.z; if (Math.sin(b.yaw) * pos.tx + Math.cos(b.yaw) * pos.tz < -0.3 && dx * pos.tx + dz * pos.tz > 6) continue; check(b.mesh.position.x, b.mesh.position.z, 16); } // Gegenverkehr-Busse nicht als Hindernis
      for (const w of this.walkers) if (w.kind === 'walk' && w.active && w.p.root.visible) check(w.p.root.position.x, w.p.root.position.z, 9);
      if (target < 0.3 && a.v < 0.5) { a.stuck = (a.stuck || 0) + dt; if (a.stuck > 7) { target = 2.5; if (a.stuck > 10) a.stuck = 0; } } else a.stuck = 0; // Knoten lösen
      a.v = lerp(a.v, target, Math.min(1, dt * (target < a.v ? 4 : 1.2)));
      a.s += a.v * dt;
      if (a.s >= e.path.total) this.nextEdge(a);
      const q = this.agentPos(a, this.laneOf(a));
      const hk = MAP.isLow(a.G.edges[a.edge].name);
      const y = MAP.roadHeight(q.x, q.z, hk) + 0.18;
      a.mesh.position.set(q.x, y, q.z);
      let yaw = Math.atan2(q.tx, q.tz), d = yaw - a.yaw;
      while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      a.yaw += d * Math.min(1, dt * 6);
      a.mesh.rotation.y = a.yaw;
      const ahead = MAP.roadHeight(q.x + q.tx * 2, q.z + q.tz * 2, hk) - MAP.roadHeight(q.x - q.tx * 2, q.z - q.tz * 2, hk);
      a.mesh.rotation.x = -Math.atan2(ahead, 4);
      const dist = Math.hypot(q.x - cam.x, q.z - cam.z);
      a.mesh.visible = dist < 600;
      if (a.rider) { this.shadowNear(a.rider, dist); if (dist < 120) a.rider.pose(dt, a.kind === 'moto' ? 'moto' : 'ride', a.kind === 'moto' ? 0 : a.v / 4.5); }
      if (Math.hypot(pl.x - q.x, pl.z - q.z) < (['car', 'bus', 'van'].includes(a.kind) ? 2.2 : 1.2) && pl.bump <= 0 && a.v > 1.5) {
        pl.bump = 1; pl.vy = 5; pl.ground = false;
        pl.pushX = q.tx * 6; pl.pushZ = q.tz * 6;
        audio.play('hurt'); this.say('Hoppla! Vorsicht auf der Straße!', 2);
      }
    }
    for (const a of this.walkers) {
      const dist = Math.hypot(a.p.root.position.x - cam.x, a.p.root.position.z - cam.z);
      if (a.kind === 'stand') {
        a.p.root.visible = a.popVis !== false && dist < this.perf.peopleR;
        this.shadowNear(a.p, dist);
        if (dist < this.perf.animR && a.p.root.visible) {
          const dx = pl.x - a.x, dz = pl.z - a.z;
          if (Math.hypot(dx, dz) < 5) a.p.root.rotation.y = lerp(a.p.root.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 3));
          a.p.pose(dt, 'idle');
        }
        continue;
      }
      if (!a.active) { a.p.root.visible = false; continue; }
      const pos0 = this.agentPos(a, this.laneOf(a));
      const dpx = pl.x - pos0.x, dpz = pl.z - pos0.z, close = Math.hypot(dpx, dpz);
      a.wait = Math.max(0, (a.wait || 0) - dt);
      const blocked = close < 1.6 && dpx * pos0.tx + dpz * pos0.tz > 0;
      const v = blocked || a.wait > 0 ? 0 : a.speed;
      a.s += v * dt;
      if (a.s >= a.G.edges[a.edge].path.total) this.nextEdge(a);
      const q = this.agentPos(a, this.laneOf(a));
      a.p.root.position.set(q.x, MAP.roadHeight(q.x, q.z, MAP.isLow(a.G.edges[a.edge].name)) + 0.15, q.z);
      const look = a.wait > 0 ? Math.atan2(dpx, dpz) : Math.atan2(q.tx, q.tz);
      let d = look - a.p.root.rotation.y;
      while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      a.p.root.rotation.y += d * Math.min(1, dt * 5);
      a.p.root.visible = dist < this.perf.peopleR;
      this.shadowNear(a.p, dist);
      if (dist < this.perf.animR) a.p.pose(dt, v > 0 ? 'walk' : 'idle', v / 1.35);
    }
  }

  shadowNear(person, dist) {
    const on = dist < this.perf.shadowPeople;
    if (person.shadowOn === on) return;
    person.shadowOn = on;
    person.root.traverse((o) => { if (o.isMesh) o.castShadow = on; });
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
      this.bld.setSeason(season);
      this.colorTrees(season);
      const w = season === 'winter';
      // Straßen, Gehsteige und Plätze sind geräumt (kein Schnee), nur nasser und etwas dunkler im Winter
      this.roadMats.main.color.setHex(w ? 0xe2e4e6 : 0xffffff); this.roadMats.minor.color.setHex(w ? 0xe2e4e6 : 0xffffff);
      this.roadMats.main.roughness = this.roadMats.minor.roughness = w ? 0.55 : 0.85;
      this.roadMats.path.color.setHex(0xb8a588);
      this.areaMats.pitch.color.setHex(w ? 0xeef3f6 : 0x5f9a4a);
      if (P.peopleReady() && !force) this.spawnPeople();
      if (!force && this.propsLoaded) this.loadProps();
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
    if (this.lanternMat) this.lanternMat.emissiveIntensity = lampsOn * 3;
    this.glowMat.opacity = lampsOn * 0.55;
    for (const m of this.bld.lightMats) m.emissiveIntensity = lampsOn * 1.1;
    V.LIGHTS.emissiveIntensity = 0.2 + lampsOn * 2.2;
    T.GLOW.emissiveIntensity = 0.3 + lampsOn * 2;
    if (this.hkGlow) this.hkGlow.emissiveIntensity = 0.3 + lampsOn * 2.5;
    if (this.shopWinMat) this.shopWinMat.emissiveIntensity = lampsOn * 0.9;
    this.applyPopulation();
  }

  // weniger Leute und Autos in der Nacht
  applyPopulation(force) {
    const share = this.night > 0.7 ? 0.35 : this.night > 0.3 ? 0.7 : 1;
    if (share === this.popShare && !force) return;
    this.popShare = share;
    this.vehicles.forEach((v, i) => { v.active = i < Math.ceil(this.vehicles.length * share) || (v.kind === 'bus'); });
    this.walkers.filter((w) => w.kind === 'walk').forEach((w, i, arr) => { w.active = i < Math.ceil(arr.length * share); });
    this.walkers.filter((w) => w.kind === 'stand').forEach((w, i) => { w.popVis = share === 1 || i % 3 === 0; w.p.root.visible = w.popVis; });
  }

  // ------------------------------------------------------------ Eingabe
  bindInput() {
    const cv = this.overlay;
    this.btn = {};
    const pt = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }; };
    this.held = new Set(); this.heldPtr = new Map();
    this.onDown = (e) => {
      if (this.paused) return;
      const p = pt(e);
      if (this.bigMap) {
        for (const [k, b] of Object.entries(this.btn)) if (k.startsWith('map:') && Math.abs(p.x - b.x) < b.w / 2 && Math.abs(p.y - b.y) < b.h / 2) { this.press(k); e.preventDefault(); return; }
        const d = this.mapDrag = this.mapDrag || { pts: new Map() };
        d.pts.set(e.pointerId, { x: p.x, y: p.y });
        cv.setPointerCapture?.(e.pointerId); e.preventDefault(); return;
      }
      for (const [k, b] of Object.entries(this.btn)) if (b.w ? (Math.abs(p.x - b.x) < b.w / 2 && Math.abs(p.y - b.y) < b.h / 2) : Math.hypot(p.x - b.x, p.y - b.y) < b.r) { this.held.add(k); this.heldPtr.set(e.pointerId, k); this.press(k); e.preventDefault(); return; }
      if (p.x < p.w * 0.45 && p.y > p.h * 0.3 && !this.input.stick) this.input.stick = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y };
      else if (!this.input.look) this.input.look = { id: e.pointerId, x: p.x, y: p.y };
      cv.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    };
    this.onMove = (e) => {
      const p = pt(e), st = this.input.stick, lk = this.input.look;
      if (this.bigMap && this.mapDrag?.pts.has(e.pointerId)) {
        const d = this.mapDrag, bm = this.bigMap, old = d.pts.get(e.pointerId), k = this.bigMapK || 1;
        if (d.pts.size >= 2) { // zwei Finger: zoomen
          const [a, b] = [...d.pts.values()], o = a === old ? b : a, d0 = Math.hypot(old.x - o.x, old.y - o.y), d1 = Math.hypot(p.x - o.x, p.y - o.y);
          if (d0 > 10) bm.z = Math.max(1, Math.min(6, bm.z * d1 / d0));
        } else { bm.cx -= (p.x - old.x) / k; bm.cz -= (p.y - old.y) / k; }
        d.pts.set(e.pointerId, { x: p.x, y: p.y }); return;
      }
      if (st && st.id === e.pointerId) { st.x = p.x; st.y = p.y; }
      if (lk && lk.id === e.pointerId) { this.camYaw -= (p.x - lk.x) * 0.008; this.camPitch = Math.min(0.9, Math.max(0.08, this.camPitch + (p.y - lk.y) * 0.004)); lk.x = p.x; lk.y = p.y; this.lookT = 2; }
    };
    this.onUp = (e) => {
      if (this.mapDrag) { this.mapDrag.pts.delete(e.pointerId); if (!this.mapDrag.pts.size) this.mapDrag = null; }
      if (this.heldPtr.has(e.pointerId)) { this.held.delete(this.heldPtr.get(e.pointerId)); this.heldPtr.delete(e.pointerId); }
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
      if (down && e.code === 'KeyF') this.press('ride');
      if (down && e.code === 'KeyB') this.press('transit');
      if (down && e.code === 'KeyT') this.press('taxi');
      if (down && e.code === 'KeyJ') this.press('jet');
      if (down && e.code === 'Escape') this.press(this.bigMap ? 'map:close' : 'pause');
      if (down && this.bigMap && (e.key === '+' || e.key === '=')) this.press('map:in');
      if (down && this.bigMap && e.key === '-') this.press('map:out');
      if (down) this.input.keys.add(e.code); else this.input.keys.delete(e.code);
    };
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKey);
  }

  press(k) {
    if (this.bigMap) { // große Karte: ✖ schließt, + / − zoomen, Ziehen verschiebt
      const bm = this.bigMap;
      if (k === 'map:close') { this.bigMap = null; this.mapDrag = null; for (const k2 of Object.keys(this.btn)) delete this.btn[k2]; this.input.stick = null; this.input.look = null; this.held.clear(); }
      else if (k === 'map:in') bm.z = Math.min(6, bm.z * 1.6);
      else if (k === 'map:out') bm.z = Math.max(1, bm.z / 1.6);
      audio.play('click'); return;
    }
    if (this.missionPress(k)) return;
    if (k === 'map') { this.bigMap = { z: 1.6, cx: this.player.x, cz: this.player.z }; audio.play('click'); return; }
    const pl = this.player;
    if (k === 'ride') { if (this.aboard || this.climb) return; if (!this.riding && !this.nearRideable()) { const w = this.wallAhead(); if (w && w.h > CLIMB_LOW) this.startClimb('tool'); return; } this.toggleRide(); return; }
    if (k === 'transit') { this.pressTransit(); return; }
    if (k === 'jet') {
      if (this.riding?.type !== 'plane') return;
      this.pressJet();
      return;
    }
    if (k === 'taxi') { if (this.nearTaxi() || this.taxiMenu) { this.taxiMenu = !this.taxiMenu; audio.play('click'); } return; }
    if (k.startsWith('taxi:')) { this.taxiTo(k.slice(5)); return; }
    if (this.aboard && (k === 'jump' || k === 'voice')) return;
    if (k === 'jump' && this.riding && (this.riding.type === 'plane' || RIDE[this.riding.type].gas)) return; // grüner Knopf = Gas (gedrückt halten)
    if (k === 'jump' && this.riding && !RIDE[this.riding.type].jump) { audio.play('click'); return; }
    if (k === 'jump' && this.climb) return;
    if (k === 'jump' && !this.riding && pl.ground) { const w = this.wallAhead(); if (w && w.h <= CLIMB_LOW && this.startClimb('hands')) return; }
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
    if (!this.sound) this.sound = new CitySound(this);
    this.sound.update(dt);
    if (!this.paused) {
      this.t += dt;
      this.envT = (this.envT || 0) - dt;
      if (this.envT <= 0) { this.envT = 10; this.applyEnvironment(); }
      this.updatePlayer(dt);
      this.updateAgents(dt);
      this.updateAnimals(dt);
      this.updateSignals(dt);
      this.updateTrainSet(dt);
      this.updateBuses(dt);
      this.updateBoards(dt);
      this.updateShop(dt);
      this.updateFireworks(dt);
      this.updateMission(dt);
      this.updateWorld(dt);
      this.autoT = (this.autoT || 0) + dt;
      if (this.autoT > 4) { this.autoT = 0; this.save(); }
    }
    this.perfTick(dt);
    this.renderer.render(this.scene, this.camera);
    this.drawHud(dt);
  }

  /** Kleine feste Teile (Schilder, Hausnummern, Poller, Masten …) sammeln: nur in der Nähe zeichnen, keine Schatten */
  collectDetails() {
    this.details = [];
    const v = new THREE.Vector3(), skip = new Set([this.hero?.root, this.ship, this.sky, this.stars, this.snow, this.sunDisc, this.moon, this.propGroup].filter(Boolean));
    const mov = (o) => o && (o.isObject3D ? o : o.mesh || o.obj || o.o || o.root || o.g || o.p?.root);
    for (const list of [this.vehicles, this.buses, this.taxis, this.trainCars, this.rideables, this.animals, this.walkers, this.paws]) for (const x of list || []) { const o = mov(x); if (o?.isObject3D) skip.add(o); }
    const moving = (o) => { for (let q = o; q; q = q.parent) if (skip.has(q)) return true; return false; };
    this.scene.updateMatrixWorld(true);
    for (const ch of this.scene.children) {
      if (skip.has(ch) || ch.isLight || ch === this.hero?.root) continue;
      ch.traverse((o) => {
        if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || !o.geometry || moving(o)) return;
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const bs = o.geometry.boundingSphere, sc = o.matrixWorld.getMaxScaleOnAxis(), r = bs.radius * sc;
        if (r > 3) return;
        v.copy(bs.center).applyMatrix4(o.matrixWorld);
        if (r < 1.2) o.castShadow = false;
        this.details.push({ o, x: v.x, z: v.z, r });
      });
    }
    // Raster für schnelles Durchgehen
    this.detailGrid = new Map();
    for (const d of this.details) { const k = Math.floor(d.x / 50) * 1000 + Math.floor(d.z / 50); if (!this.detailGrid.has(k)) this.detailGrid.set(k, []); this.detailGrid.get(k).push(d); }
  }

  cullDetails() {
    if (!this.details) return;
    const c = this.camera.position, R = this.perf.peopleR + 15;
    for (const d of this.details) { const dx = d.x - c.x, dz = d.z - c.z; const on = dx * dx + dz * dz < (R + d.r * 12) * (R + d.r * 12); if (d.on !== on) { d.on = on; d.o.visible = on; } }
  }

  /** Bildrate messen und Grafik automatisch anpassen (iPad: flüssig statt ruckelig) */
  perfTick(dt) {
    const r = this.renderer, P = this.perf;
    // Schatten nur jedes n-te Bild neu berechnen
    this.shFrame = (this.shFrame || 0) + 1;
    r.shadowMap.autoUpdate = false;
    if (P.shEvery && this.shFrame % P.shEvery === 0) r.shadowMap.needsUpdate = true;
    // weit entfernte Fahrzeuge zum Mitnehmen ausblenden
    this.rideCullT = (this.rideCullT || 0) - dt;
    if (this.rideCullT <= 0 && this.rideables) {
      this.rideCullT = 0.5; const c = this.camera.position, R2 = P.rideR * P.rideR;
      for (const q of this.rideables) if (q !== this.riding && q.obj) { const dx = q.obj.position.x - c.x, dz = q.obj.position.z - c.z; q.obj.visible = dx * dx + dz * dz < R2; }
    }
    this.detT = (this.detT || 0) - dt; if (this.detT <= 0) { this.detT = 0.4; this.cullDetails(); }
    // Messung (erst nach dem Laden, Pausen und Ladehänger nicht mitzählen)
    if (this.paused || !this.warmed || this.t < this.warmed + 4 || dt >= 0.2) return;
    const m = this.perfM = this.perfM || { t: 0, n: 0, good: 0, bad: 0, cool: 0 };
    m.t += dt; m.n++; m.cool = Math.max(0, m.cool - dt);
    if (m.t < 2) return;
    const avg = m.t / m.n; m.t = 0; m.n = 0;
    if (avg > 1 / 36) { m.good = 0; if (++m.bad >= 2 && this.perfLevel < PERF.length - 1 && m.cool <= 0) { this.setPerf(this.perfLevel + 1); m.cool = 4; m.bad = 0; } }
    else { m.bad = 0; if (avg < 1 / 57 && !IS_TABLET) { if (++m.good >= 8 && this.perfLevel > this.perfMin && m.cool <= 0) { this.setPerf(this.perfLevel - 1); m.good = 0; m.cool = 25; } } else m.good = 0; }
  }

  setPerf(level) {
    const old = this.perf; this.perfLevel = level; const P = this.perf = PERF[level];
    if (P.sm !== old.sm) {
      this.sun.shadow.mapSize.set(P.sm, P.sm); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; // Schatten nie ganz aus: das würde alle Shader neu übersetzen (langer Hänger)
    }
    this.resize(); this.treeLod();
    for (const w of this.walkers || []) w.p.shadowOn = undefined; // Schatten der Leute neu setzen
    this.propShadows();
  }

  /** Einmal alles sichtbar schalten und in ein winziges Bild zeichnen: Shader übersetzen und Modelle auf die
   *  Grafikkarte laden, solange noch der Ladebildschirm läuft – sonst hakt es später beim Herumlaufen. */
  warmUp() {
    // Nur Shader vorbereiten (im Hintergrund, wenn der Browser das kann) – nichts zeichnen, nichts hochladen.
    // Früher wurde hier die ganze Stadt auf einmal gezeichnet: das hat das iPad beim Start komplett hängen lassen.
    const r = this.renderer, shown = [];
    if (this.treeCells) for (const c of this.treeCells.values()) if (c.model && !c.model.visible) { c.model.visible = true; shown.push(c.model); }
    const done = () => { this.warmed = this.t || 0.01; };
    try {
      r.compile(this.scene, this.camera); // nur die wenigen noch fehlenden Shader (Bäume) – einmal, kurz
      done();
    } catch (e) { console.warn('warmUp', e); done(); }
    for (const o of shown) o.visible = false; // Programme sind angelegt, Sichtbarkeit sofort zurück
    this.treeLod();
  }

  /** Baum- und Busch-Modelle werfen nur bei hoher Stufe Schatten (Schattenbild kostet sonst doppelt) */
  propShadows() {
    const on = this.perfLevel < 2;
    if (this.propGroup && this.propGroup.userData.sh !== on) { this.propGroup.userData.sh = on; this.propGroup.traverse((o) => { if (o.isMesh) o.castShadow = on; }); }
  }

  updatePlayer(dt) {
    if (this.aboard) { this.updateAboard(dt); return; }
    if (this.climb) { this.updateClimb(dt); this.pickups(); return; }
    const pl = this.player, inp = this.input, k = inp.keys;
    let jx = 0, jy = 0;
    if (inp.stick) { const dx = inp.stick.x - inp.stick.x0, dy = inp.stick.y - inp.stick.y0, l = Math.hypot(dx, dy), m = Math.min(1, l / 60); if (l > 6) { jx = dx / l * m; jy = -dy / l * m; } }
    if (k.has('ArrowLeft') || k.has('KeyA')) jx -= 1; if (k.has('ArrowRight') || k.has('KeyD')) jx += 1;
    if (k.has('ArrowUp') || k.has('KeyW')) jy += 1; if (k.has('ArrowDown') || k.has('KeyS')) jy -= 1;
    if (this.riding?.type === 'plane' && this.fl) { this.updateFlight(dt, jx, jy); this.pickups(); return; }
    this.camera.up.set(0, 1, 0);
    const run = k.has('ShiftLeft') || Math.hypot(jx, jy) > 0.75;
    const mag = Math.min(1, Math.hypot(jx, jy));
    const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw), rx = Math.cos(this.camYaw), rz = -Math.sin(this.camYaw);
    let mx = fx * jy + rx * jx, mz = fz * jy + rz * jx; const ml = Math.hypot(mx, mz);
    if (ml > 0) { mx /= ml; mz /= ml; }
    let rideV = this.riding ? RIDE[this.riding.type].v * (this.riding.type === 'plane' && this.jet ? 2.2 : 1) : 0;
    if (this.riding && RIDE[this.riding.type].car) { // Gelände: Cabrio langsam, Buggy flott
      const off = !this.roadAt(pl.x, pl.z, 0.5); rideV *= off ? RIDE[this.riding.type].offroad : 1;
      if (off && this.riding.type === 'cabrio' && !this.offMsg) { this.offMsg = true; this.say('Auf der Wiese kommt das Cabrio nur langsam voran – der Buggy kann das besser!', 2.5, 2); }
      if (!off) this.offMsg = false;
    }
    const maxV = rideV ? rideV * (run ? 1 : 0.6) : (run ? 6.5 : 2.6) * (pl.inWater ? 0.55 : 1) * (this.heroId === 'piep' ? 1.05 : 1);
    const gasRide = this.riding && RIDE[this.riding.type].gas;
    if (gasRide) { // Fahrzeuge: grüner Knopf = Gas, Joystick links/rechts = lenken, Joystick zurück = bremsen/rückwärts
      const gas = this.held?.has('jump') || k.has('Space');
      const brake = jy < -0.45 || k.has('ArrowDown') || k.has('KeyS');
      const car = RIDE[this.riding.type].car;
      let target = 0, acc = 1.2;
      if (gas && !brake) { target = rideV; acc = car ? 0.9 : 1.4; }
      else if (brake) { target = pl.speed > 0.5 ? 0 : -Math.min(4, rideV * 0.3); acc = pl.speed > 0.5 ? 3.5 : 1.5; }
      else acc = 0.45; // ausrollen
      pl.speed = lerp(pl.speed, target, Math.min(1, dt * acc));
      if (Math.abs(pl.speed) < 0.05 && !gas && !brake) pl.speed = 0;
      const steer = Math.max(-1, Math.min(1, jx));
      const grip = Math.min(1, Math.abs(pl.speed) / 3) * (Math.abs(pl.speed) > rideV * 0.7 ? 0.75 : 1); // schnell: etwas weiter lenken
      const rate = (car ? 1.7 : 2.3) * grip * Math.sign(pl.speed || 1);
      const turn = -steer * rate * dt; pl.face += turn; this.turnRate = turn / Math.max(0.001, dt);
      if (!this.gasHint) { this.gasHint = true; this.say('🟢 Grüner Knopf = Gas geben · Joystick links/rechts = lenken · Joystick zurück = bremsen und rückwärts', 4, 2); }
    } else
    pl.speed = lerp(pl.speed, mag > 0.05 ? maxV * Math.max(0.4, mag) : 0, Math.min(1, dt * (rideV ? 2.5 : 8)));
    if (ml > 0 && !gasRide) {
      let d = Math.atan2(mx, mz) - pl.face; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      const turn = d * Math.min(1, dt * (rideV ? 5 : 12)); pl.face += turn; this.turnRate = turn / Math.max(0.001, dt);
    }
    const vx = Math.sin(pl.face) * pl.speed + (pl.pushX || 0), vz = Math.cos(pl.face) * pl.speed + (pl.pushZ || 0);
    if (pl.pushX) { pl.pushX *= Math.max(0, 1 - dt * 3); pl.pushZ *= Math.max(0, 1 - dt * 3); }
    pl.bump = Math.max(0, pl.bump - dt);
    // Bewegung mit Kollision (x und z getrennt → an Wänden entlanggleiten)
    const r = 0.35;
    const tryMove = (nx, nz) => {
      if (nx < MAP.BOUNDS.minX || nx > MAP.BOUNDS.maxX || nz < MAP.BOUNDS.minZ || nz > MAP.BOUNDS.maxZ) { if (!this.deepMsg) { this.say('Hier endet unser Stadtplan – kehr um!', 2); this.deepMsg = 3; } return false; }
      if (this.blocked(nx, nz, r, pl.y + 0.5)) return false;
      const flying = (pl.flyH || 0) > 1.2;
      if (!flying && this.bumpsInto(nx, nz) > this.bumpsInto(pl.x, pl.z) + 1e-4) return false;
      if (!flying && !this.roadAt(nx, nz, 0.4) && this.waterAreas.some((a) => a.k === 'water' && B.inPoly(nx, nz, a.p))) return false; // über Brücken/Wege darf man
      const step = height(nx, nz) - pl.y;
      if (step > 1.2 + (pl.flyH || 0) && pl.ground) return false;
      return true;
    };
    this.deepMsg = Math.max(0, (this.deepMsg || 0) - dt);
    const nSub = Math.max(1, Math.ceil(Math.hypot(vx, vz) * dt / 0.3)); // schnelle Fahrten in kleinen Schritten (nicht durch Mauern)
    for (let k = 0; k < nSub; k++) {
      const nx = pl.x + vx * dt / nSub, nz = pl.z + vz * dt / nSub;
      if (tryMove(nx, pl.z)) pl.x = nx;
      if (tryMove(pl.x, nz)) pl.z = nz;
    }
    // Höhe & Springen
    const g = height(pl.x, pl.z);
    const water = MAP.creekDist(pl.x, pl.z) < 2.2 && !this.roadAt(pl.x, pl.z, 0);
    if (water && !pl.inWater && pl.ground) audio.play('splash', 0.6);
    pl.inWater = water;
    let floor = g;
    { const roof = this.roofAt(pl.x, pl.z, pl.y); if (roof != null) floor = Math.max(floor, roof); } // auf Dächern stehen/gehen
    for (const rd of this.roadsAt(pl.x, pl.z)) {
      const lvl = rd.bridge ? this.bridgeY(rd, pl.x, pl.z) : MAP.roadHeight(pl.x, pl.z, MAP.isLow(rd.name)) + 0.18;
      if (pl.y > lvl - 1.4 || lvl < g + 0.5) floor = Math.max(floor, lvl);
    }
    if (this.riding?.type === 'plane') { // Fliegen: Höhe über Boden folgt der Geschwindigkeit (abheben/landen)
      const target = (this.flyAlt || 2.2) * Math.max(0, Math.min(1, (pl.speed - 2.5) / 4));
      pl.flyH = lerp(pl.flyH || 0, target, Math.min(1, dt * 1.6));
      pl.y = floor + pl.flyH; pl.vy = 0; pl.ground = true;
      const o = this.riding.obj; o.userData.prop.rotation.z += dt * (8 + pl.speed * 3);
      o.userData.beacon.material.emissiveIntensity = this.jet ? (Math.sin(this.t * 9) > 0.2 ? 3 : 0.2) : 0; // Blaulicht nur mit Düsenantrieb
      o.userData.beacon.material.color.setHex(this.jet ? 0x2a6cff : 0x1a2a4a);
      const fl = o.userData.flames; fl.visible = !!this.jet && pl.speed > 1;
      if (fl.visible) fl.children.forEach((f, i) => { f.scale.z = f.scale.x = 1; f.scale.y = 0.8 + Math.random() * 0.5 + pl.speed / 40; });
    }
    if (this.riding?.type !== 'plane') { pl.vy -= 20 * dt; pl.y += pl.vy * dt; }
    if (pl.y <= floor) { if (!pl.ground && pl.vy < -4) audio.play('step', 0.5); pl.y = floor; pl.vy = 0; pl.ground = true; }
    else if (pl.y > floor + 0.25) pl.ground = false;
    else if (pl.ground) pl.y = floor;
    // Figur
    const h = this.hero;
    const lift = this.riding ? RIDE[this.riding.type].lift : 0;
    h.root.position.set(pl.x, pl.y + lift, pl.z);
    h.root.rotation.y = pl.face;
    if (this.riding) {
      const o = this.riding.obj; o.rotation.order = 'YXZ'; h.root.rotation.order = 'YXZ';
      // Räder liegen auf: Boden unter Vorder- und Hinterrad messen, Fahrzeug darauf setzen und mit der Steigung neigen
      const F1 = o.scale.x || 1, half = (this.riding.type === 'moto' ? 0.47 : RIDE[this.riding.type].car ? 0.45 : 0.32) * F1;
      const fx0 = Math.sin(pl.face), fz0 = Math.cos(pl.face);
      const yF = this.floorAt(pl.x + fx0 * half, pl.z + fz0 * half, pl.y + 0.6), yR = this.floorAt(pl.x - fx0 * half, pl.z - fz0 * half, pl.y + 0.6);
      const yG = Math.max(pl.y, (yF + yR) / 2, Math.min(yF, yR) + 0.02) + 0.04;
      const pitch = -Math.atan2(yF - yR, half * 2);
      o.position.set(pl.x, yG, pl.z); o.rotation.y = pl.face; o.rotation.x = pitch;
      h.root.position.y = yG; h.root.rotation.x = pitch;
      const bank = this.riding.type === 'plane' ? -Math.max(-0.5, Math.min(0.5, (this.turnRate || 0) * 0.14)) : this.riding.type === 'bike' || this.riding.type === 'moto' ? -Math.max(-0.25, Math.min(0.25, (this.turnRate || 0) * 0.07)) : 0;
      o.rotation.z = bank; h.root.rotation.z = bank; // Fahrer legt sich mit in die Kurve
      if (o.userData.crank) o.userData.crank.rotation.x = h.phase?.() || 0;
      if (o.userData.wheels) {
        const F1 = o.scale.x || 1;
        for (const w of o.userData.wheels) { w.spin.rotation.x += pl.speed * dt / (w.r * F1); if (w.front) w.g.rotation.y = Math.max(-0.45, Math.min(0.45, (this.turnRate || 0) * 0.12)); }
        const off = !this.roadAt(pl.x, pl.z, 0.5), bump = off && pl.speed > 1 ? Math.sin(this.t * 17) * 0.012 * Math.min(1, pl.speed / 8) * (this.riding.type === 'buggy' ? 2 : 1) : 0;
        o.position.y += bump; h.root.position.y += bump; o.rotation.x = pitch + bump * 2;
      }
    } else h.root.rotation.z = 0;
    this.heroLight.position.set(pl.x + Math.sin(this.camYaw) * 2, pl.y + 2.2, pl.z + Math.cos(this.camYaw) * 2);
    this.heroLight.intensity = (this.night || 0) * 6;
    pl.cheer = Math.max(0, pl.cheer - dt);
    let anim = 'idle', speed = 1;
    if (this.riding) { const R0 = RIDE[this.riding.type]; anim = pl.ground ? R0.pose : 'jump'; speed = this.riding.type === 'plane' || this.riding.type === 'moto' || R0.car ? 0 : R0.pose === 'ride' ? pl.speed / R0.v : 1; }
    else if (pl.bump > 0.5) anim = 'hurt';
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
    const indoor = this.inShop(pl.x, pl.z);
    const dist = indoor ? 3.6 : 6.5 + (pl.speed > 4 ? 0.8 : 0) + (this.riding ? 1.5 : 0) + (pl.flyH || 0) * 1.2, cp = Math.cos(this.camPitch), spch = Math.sin(this.camPitch);
    let cx = pl.x + Math.sin(this.camYaw) * dist * cp, cz = pl.z + Math.cos(this.camYaw) * dist * cp, cy = pl.y + 1.2 + dist * spch;
    cy = Math.max(cy, height(cx, cz) + 1.2);
    if (indoor) cy = Math.min(cy, this.shop.y0 + this.shop.FH - 0.4);
    // Kamera nicht in Häusern verschwinden lassen
    for (let k = 1; k <= 14; k++) {
      const f = k / 14, x = pl.x + (cx - pl.x) * f, z = pl.z + (cz - pl.z) * f, yy = pl.y + 1 + (cy - pl.y - 1) * f;
      if (this.blocked(x, z, 0.4, yy)) { const f2 = Math.max(0.12, (k - 1.5) / 14); cx = pl.x + (cx - pl.x) * f2; cz = pl.z + (cz - pl.z) * f2; cy = pl.y + 1 + (cy - pl.y - 1) * f2 + (1 - f2) * 1.5; break; }
    }
    const cam = this.camera;
    if (!this.camInit) { cam.position.set(cx, cy, cz); this.camInit = true; }
    cam.position.lerp(new THREE.Vector3(cx, cy, cz), Math.min(1, dt * 8));
    cam.lookAt(pl.x, pl.y + 1, pl.z);
    this.pickups();
  }

  pickups() {
    const pl = this.player;
    this.checkPlaces();
    for (const p of this.paws) {
      if (this.found.has(p.i)) continue;
      if (Math.hypot(pl.x - p.x, pl.z - p.z) < 1.6 && Math.abs(pl.y + 0.6 - p.y) < 2) {
        this.found.add(p.i); p.holder.visible = false; pl.cheer = 1.4;
        audio.play('star');
        const n = this.found.size, total = this.paws.length;
        if (n === total) { audio.play('fanfare'); this.say(`Geschafft! Alle ${total} Pfotenmarken gefunden – Professor Zahnrads Plan ist geplatzt!`, 6); this.checkMaster(); }
        else this.say(`Pfotenmarke ${p.hint} gefunden! Noch ${total - n}.`, 3);
        this.save();
      }
    }
  }

  /** Alle Pfotenmarken und alle Orte gefunden → Belohnung: Feuerwerk am Rathausplatz, goldene Meister-Uniform, Abzeichen */
  checkMaster() {
    if (this.found.size < this.paws.length || this.visited.size < MAP.PLACES.length + 1) return;
    const d = store.get(); if (d.cityMaster) return;
    store.update((x) => { x.cityMaster = true; });
    audio.play('fanfare');
    this.say('🏆 MEISTER DER PFOTEN-PATROUILLE! Alle Pfotenmarken und alle Orte gefunden. Feuerwerk über dem Rathausplatz!', 6, 1);
    setTimeout(() => this.say('⭐ Freigeschaltet: goldene Meister-Uniform (Figuren anpassen) und das Meister-Abzeichen im Menü.', 6, 1), 6500);
    this.startFireworks(25);
  }

  startFireworks(sec) {
    const rp = MAP.PLACES.find((p) => p.id === 'rathausplatz');
    this.fw = { t: sec, next: 0, bursts: [], x: rp.x, z: rp.z, y: height(rp.x, rp.z) };
  }

  updateFireworks(dt) {
    const f = this.fw; if (!f) return;
    f.t -= dt; f.next -= dt;
    if (f.t > 0 && f.next <= 0) {
      f.next = 0.45 + Math.random() * 0.5;
      const n = 90, pos = new Float32Array(n * 3), vel = [], col = new THREE.Color().setHSL(Math.random(), 0.9, 0.6);
      const cx = f.x + (Math.random() - 0.5) * 50, cy = f.y + 28 + Math.random() * 18, cz = f.z + (Math.random() - 0.5) * 50;
      for (let i = 0; i < n; i++) { pos[i * 3] = cx; pos[i * 3 + 1] = cy; pos[i * 3 + 2] = cz; const v = new THREE.Vector3().randomDirection().multiplyScalar(9 + Math.random() * 5); vel.push(v); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({ color: col, size: 0.9, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
      const pts = new THREE.Points(geo, mat); this.scene.add(pts);
      f.bursts.push({ pts, vel, life: 2.2 });
      if (Math.hypot(this.player.x - cx, this.player.z - cz) < 250) audio.play('jump', 0.4, true);
    }
    for (const b of f.bursts) {
      b.life -= dt; const P = b.pts.geometry.attributes.position;
      for (let i = 0; i < b.vel.length; i++) { const v = b.vel[i]; v.y -= 6 * dt; v.multiplyScalar(1 - dt * 0.9); P.setXYZ(i, P.getX(i) + v.x * dt, P.getY(i) + v.y * dt, P.getZ(i) + v.z * dt); }
      P.needsUpdate = true; b.pts.material.opacity = Math.max(0, b.life / 2.2);
      if (b.life <= 0) { this.scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); }
    }
    f.bursts = f.bursts.filter((b) => b.life > 0);
    if (f.t <= 0 && !f.bursts.length) this.fw = null;
  }

  bridgeY(rd, x, z) {
    const a = rd.p[0], b = rd.p[rd.p.length - 1];
    const ha = rd.ya ?? MAP.surface(a[0], a[1]), hb = rd.yb ?? MAP.surface(b[0], b[1]), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / (L * L)));
    return ha + (hb - ha) * t + (rd.ya != null ? 0 : 0.25);
  }

  checkPlaces() {
    const pl = this.player;
    let here = null;
    for (const p of MAP.PLACES) if (Math.hypot(pl.x - p.x, pl.z - p.z) < p.r) { here = p; break; }
    if (!here && MAP.creekDist(pl.x, pl.z) < 8) here = { id: 'kierlingbach', name: 'Kierlingbach', r: 8 };
    if (here?.id !== this.place?.id) {
      this.place = here;
      if (here) {
        if (!this.visited.has(here.id)) { this.visited.add(here.id); audio.play('checkpoint'); this.say(`Neu entdeckt: ${here.name}!`, 3); this.save(); this.checkMaster(); }
        else this.say(`📍 ${here.name}`, 2);
      }
    }
    // Straßenname, wenn man auf einer Straße steht
    const rd = this.roadAt(pl.x, pl.z, 3);
    this.street = rd?.name || null;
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
    this.lodT = (this.lodT || 0) - dt;
    if (this.lodT <= 0 && this.treeCells) { this.lodT = 0.5; this.treeLod(); }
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
    const dpr = Math.min(window.devicePixelRatio || 1, this.perf.dpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const od = Math.min(window.devicePixelRatio || 1, this.perf.hud);
    this.overlay.width = Math.round(w * od); this.overlay.height = Math.round(h * od);
    this.od = od; this.W = w; this.H = h;
  }

  /** Hinweis anzeigen – klein am linken Rand. Gleiche Hinweise erscheinen nur begrenzt oft (Standard 3×, mit limit anpassbar). */
  say(text, dur = 3, limit = 3) {
    const key = text.replace(/[0-9.,]+/g, '#');
    this.sayCount = this.sayCount || new Map();
    const n = this.sayCount.get(key) || 0;
    if (n >= limit || this.messages.some((m) => m.text === text)) return;
    this.sayCount.set(key, n + 1);
    this.messages.push({ text, t: Math.min(dur, 4), max: Math.min(dur, 4) });
    if (this.messages.length > 2) this.messages.shift();
  }

  /** Große Übersichtskarte: Orte, Pfotenmarken, Fahrzeuge (Autos, Motorräder, Flugzeug), Supermarkt, Taxis */
  drawBigMap(g, W, H, F) {
    const bm = this.bigMap, pl = this.player;
    if (!this.bigMini) this.bigMini = this.buildMinimap(1.0, false); // feinere Karte fürs Zoomen (einmal erzeugt)
    const m = this.bigMini;
    const vx0 = 20, vy0 = 50, vw = W - 40, vh = H - 110;
    const fit = Math.min(vw / m.c.width, vh / m.c.height), k = fit * bm.z; // Bildpunkte pro Kartenpixel
    this.bigMapK = k * m.S; // Bildpunkte pro Meter (fürs Verschieben)
    // Ausschnitt begrenzen
    const halfW = vw / 2 / this.bigMapK, halfH = vh / 2 / this.bigMapK, B0 = MAP.BOUNDS;
    bm.cx = Math.max(B0.minX + Math.min(halfW, (B0.maxX - B0.minX) / 2), Math.min(B0.maxX - Math.min(halfW, (B0.maxX - B0.minX) / 2), bm.cx));
    bm.cz = Math.max(B0.minZ + Math.min(halfH, (B0.maxZ - B0.minZ) / 2), Math.min(B0.maxZ - Math.min(halfH, (B0.maxZ - B0.minZ) / 2), bm.cz));
    const P = (x, z) => [vx0 + vw / 2 + (m.X(x) - m.X(bm.cx)) * k, vy0 + vh / 2 + (m.Z(z) - m.Z(bm.cz)) * k];
    g.fillStyle = 'rgba(10,16,26,0.9)'; g.fillRect(0, 0, W, H);
    g.save(); g.beginPath(); g.rect(vx0, vy0, vw, vh); g.clip();
    const [ox, oy] = P(-760, -500);
    g.imageSmoothingEnabled = true; g.drawImage(m.c, ox, oy, m.c.width * k, m.c.height * k);
    const sz = Math.round(12 + Math.min(8, bm.z * 1.5));
    const icon = (x, z, ch, size = sz) => { const [px, py] = P(x, z); if (px < vx0 - 20 || py < vy0 - 20 || px > vx0 + vw + 20 || py > vy0 + vh + 20) return; g.font = F(size); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, px, py); };
    for (const p of this.paws) if (!this.found.has(p.i)) icon(p.x, p.z, '🐾');
    const ICON = { cabrio: '🚗', buggy: '🏎️', moto: '🏍️', plane: '✈️' };
    for (const r of this.rideables || []) if (ICON[r.type] && (r.free || r === this.riding)) icon(r.obj.position.x, r.obj.position.z, ICON[r.type], r.type === 'plane' ? sz + 6 : sz);
    if (this.shop) icon(this.shop.cx, this.shop.cz, '🛒', sz + 4);
    if (this.taxiStand) icon(this.taxiStand.x, this.taxiStand.z, '🚕', sz + 2);
    const st = this.stationPlatform; if (st) icon(st.x, st.z, '🚆', sz + 2);
    if (this.ms) for (const it of this.ms.items) if (it.alive) icon(it.x, it.z, '🎯', sz);
    const [px, py] = P(pl.x, pl.z);
    g.save(); g.translate(px, py); g.rotate(-pl.face + Math.PI); g.fillStyle = '#e84538'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -12); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10); g.closePath(); g.fill(); g.stroke(); g.restore();
    g.restore();
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(vx0, vy0, vw, vh);
    g.fillStyle = '#fff'; g.font = F(18, 900); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🗺️ Stadtplan', W / 2, 26);
    g.font = F(12, 700); g.fillStyle = 'rgba(255,255,255,0.85)';
    g.fillText('🐾 Pfotenmarke  🚗 Cabrio  🏎️ Buggy  🏍️ Motorrad  ✈️ Flugzeug  🛒 Supermarkt  🚕 Taxi  🚆 Bahnhof  ▲ du', W / 2, H - 42);
    g.fillText('Ziehen = verschieben · zwei Finger oder + / − = zoomen', W / 2, H - 22);
    for (const key of Object.keys(this.btn)) delete this.btn[key];
    const b = (key, x, y, w, txt, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x - w / 2, y - 22, w, 44, 14); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#fff'; g.font = F(24, 900); g.fillText(txt, x, y + 1); this.btn[key] = { x, y, w: w + 10, h: 54, r: 27 }; };
    b('map:close', W - 52, 26 + 0, 60, '✖', 'rgba(232,69,56,0.95)');
    b('map:in', W - 52, vy0 + 50, 52, '+', 'rgba(31,95,168,0.95)');
    b('map:out', W - 52, vy0 + 106, 52, '−', 'rgba(31,95,168,0.95)');
  }

  buildMinimap(S = 0.3, keep = true) {
    const X0 = -760, Z0 = -500, W = Math.round(1520 * S), H = Math.round(1020 * S);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const X = (x) => (x - X0) * S, Z = (z) => (z - Z0) * S;
    const poly = (p, fill) => { g.fillStyle = fill; g.beginPath(); p.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.closePath(); g.fill(); };
    g.fillStyle = '#a9c98f'; g.fillRect(0, 0, W, H);
    for (const a of this.data.areas) { const col = { park: '#8fbf6a', forest: '#6c9f55', water: '#5e9fc4', pool: '#5e9fc4', pitch: '#7fb56a', paving: '#e4ddd0', parking: '#c9c6c0' }[a.k]; if (col) poly(a.p, col); }
    if (this.data.creek?.length) { g.strokeStyle = '#5e9fc4'; g.lineWidth = 2.5; g.beginPath(); this.data.creek.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke(); }
    g.strokeStyle = '#6b6b6b'; g.setLineDash([3, 3]); g.lineWidth = 1.5;
    for (const r of this.data.rails) { g.beginPath(); r.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke(); }
    g.setLineDash([]); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const rd of this.roadList) {
      const big = ['primary', 'tertiary', 'secondary'].includes(rd.t), small = ['footway', 'path', 'steps', 'track', 'cycleway'].includes(rd.t);
      g.strokeStyle = big ? '#fff3c4' : small ? 'rgba(255,255,255,0.55)' : '#ffffff'; g.lineWidth = Math.max(small ? 1 : 2, rd.w * S * 1.3);
      g.beginPath(); rd.p.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke();
    }
    for (const b of this.data.buildings) poly(b.p, b.k === 'monastery' || (b.name || '').includes('Stift') ? '#d9a35b' : 'rgba(150,110,85,0.85)');
    const out = { c, X, Z, S };
    if (keep) this.mini = out;
    return out;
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
    g.fillStyle = '#ffffff'; g.fillText(`📍 ${this.visited.size}/${MAP.PLACES.length + 1} Orte`, 170, 35);
    // Ort / Straße
    const label = this.place ? this.place.name : this.street;
    if (label) { g.font = F(17, 700); const tw = g.measureText(label).width; pill(66, 60, tw + 28, 30, 'rgba(31,95,168,0.85)'); g.fillStyle = '#fff'; g.fillText(label, 80, 76); }
    // Minimap oben rechts
    const R = Math.min(78, W * 0.1), mx = W - R - 16, my = R + 16, pl = this.player, m = this.mini;
    g.save(); g.beginPath(); g.arc(mx, my, R, 0, 7); g.clip();
    const zoom = 1.4;
    g.translate(mx, my); g.scale(zoom, zoom);
    g.drawImage(m.c, -m.X(pl.x), -m.Z(pl.z));
    this.drawMissionMini(g, m, pl);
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
    this.btn.map = { x: mx, y: my, r: R };
    const y2 = y1 + 34;
    pill(mx - 70, y2 - 14, 140, 28); g.fillStyle = '#fff'; g.fillText(`${sIcon} ${SEASON_NAME[this.season]}${this.seasonMode === 'echt' ? '' : ' ✎'}`, mx, y2 + 1);
    this.btn.season = { x: mx, y: y2, r: 22 };
    // Nachrichten

    // klein am linken Rand unter der Ortsanzeige, nicht mitten im Bild
    let y = 100;
    const mw = Math.min(280, W * 0.34);
    for (const msg of this.messages) {
      msg.t -= dt;
      const a = Math.min(1, msg.t / 0.4, (msg.max - msg.t) / 0.25 + 0.2);
      g.globalAlpha = Math.max(0, a) * 0.95;
      g.font = F(13, 700); g.textAlign = 'left';
      const lines = wrap(g, msg.text, mw - 20);
      const bh = lines.length * 17 + 10;
      g.fillStyle = 'rgba(20,28,40,0.72)'; g.beginPath(); g.roundRect(14, y, mw, bh, 10); g.fill();
      g.fillStyle = '#ffffff'; lines.forEach((l, i) => g.fillText(l, 24, y + 14 + i * 17));
      y += bh + 6;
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
    if (this.riding?.type === 'plane' || (this.riding && RIDE[this.riding.type].gas)) btn('jump', W - 80, H - 90, 46, this.held?.has('jump') ? 'rgba(46,140,50,0.95)' : 'rgba(76,175,80,0.9)', (x, yy) => { g.fillStyle = '#fff'; g.font = F(20, 900); g.textAlign = 'center'; g.fillText('GAS', x, yy + 2); g.font = F(11, 800); g.fillText(`${Math.round((this.riding?.type === 'plane' ? (this.fl?.v || 0) : Math.abs(this.player.speed)) * 3.6)} km/h`, x, yy + 62); });
    else btn('jump', W - 80, H - 90, 46, 'rgba(76,175,80,0.9)', (x, yy) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x, yy - 18); g.lineTo(x + 18, yy + 4); g.lineTo(x + 7, yy + 4); g.lineTo(x + 7, yy + 18); g.lineTo(x - 7, yy + 18); g.lineTo(x - 7, yy + 4); g.lineTo(x - 18, yy + 4); g.closePath(); g.fill(); });
    const nr = this.riding || this.nearRideable();
    const wa = !nr && !this.climb ? (this._waT = (this._waT || 0) - dt, this._waT <= 0 ? (this._waT = 0.15, this._wa = this.wallAhead()) : this._wa) : null;
    if (nr) btn('ride', W - 175, H - 150, 34, 'rgba(45,125,210,0.92)', (x, yy) => { g.font = F(24); g.textAlign = 'center'; g.fillText(this.riding ? '⬇️' : RIDE[nr.type].icon, x, yy + 2); });
    else if (wa && wa.h > CLIMB_LOW) btn('ride', W - 175, H - 150, 34, 'rgba(45,125,210,0.92)', (x, yy) => { g.font = F(24); g.textAlign = 'center'; g.fillText(wa.h <= 9 ? '🪜' : '🪝', x, yy + 2); g.font = F(11, 800); g.fillStyle = '#fff'; g.fillText(`${wa.h <= 9 ? 'Leiter' : 'Haken'} · ${Math.round(wa.h)} m`, x, yy + 48); });
    else delete this.btn.ride;
    if (wa && wa.h <= CLIMB_LOW) { g.font = F(12, 800); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText('Kraxeln!', W - 80, H - 150); }
    const bo = this.aboard ? (this.canAlight() ? 'out' : 'ride') : (this.boardable() ? 'in' : null);
    if (bo) btn('transit', W - 80, H - 210, 40, bo === 'ride' ? 'rgba(120,120,120,0.85)' : 'rgba(27,127,58,0.92)', (x, yy) => { g.font = F(26); g.textAlign = 'center'; g.fillText(bo === 'in' ? (this.boardable().type === 'train' ? '🚆' : '🚌') : '🚏', x, yy + 2); g.font = F(12, 800); g.fillStyle = '#fff'; g.fillText(bo === 'in' ? 'Einsteigen' : bo === 'out' ? 'Aussteigen' : 'Fahrt…', x, yy + 54); });
    else delete this.btn.transit;
    if (this.riding?.type === 'plane' && this.fl) { // Höhenmesser
      const hgt = Math.max(0, this.player.flyH || 0), bx = 18, by = H * 0.32, bh = H * 0.3, maxH = 220;
      g.fillStyle = 'rgba(20,28,40,0.7)'; g.beginPath(); g.roundRect(bx - 6, by - 34, 74, bh + 60, 12); g.fill();
      g.fillStyle = '#fff'; g.font = F(12, 800); g.textAlign = 'left'; g.fillText('HÖHE', bx + 4, by - 16);
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(bx + 4, by, 10, bh);
      const k = Math.min(1, Math.sqrt(hgt / maxH)); // Wurzel-Skala: unten feiner
      g.fillStyle = hgt < 1 ? '#9aa4ad' : '#4fc3f7'; g.fillRect(bx + 4, by + bh * (1 - k), 10, bh * k);
      g.font = F(10, 700); g.fillStyle = 'rgba(255,255,255,0.8)';
      for (const m of [0, 10, 50, 100, 200]) { const yy = by + bh * (1 - Math.sqrt(m / maxH)); g.fillRect(bx + 15, yy, 5, 1.5); g.fillText(String(m), bx + 23, yy + 4); }
      g.font = F(17, 900); g.fillStyle = '#fff'; g.fillText(`${Math.round(hgt)} m`, bx + 2, by + bh + 20);
      if (this.fl.ground) { g.font = F(10, 700); g.fillStyle = '#ffd400'; g.fillText(this.roofAt(this.player.x, this.player.z, this.player.y) != null ? 'auf Dach' : 'am Boden', bx + 2, by - 34 + 12); }
    }
    if (this.riding?.type === 'plane') btn('jet', W - 270, H - 100, 34, this.fl?.mode === 2 ? 'rgba(255,90,20,0.95)' : this.jet ? 'rgba(42,108,255,0.95)' : 'rgba(60,70,90,0.85)', (x, yy) => { g.font = F(24); g.textAlign = 'center'; g.fillText(this.fl?.mode === 2 ? '🔥🔥' : '🔥', x, yy + 2); g.font = F(11, 800); g.fillStyle = '#fff'; g.fillText(['Propeller', 'Düsenjet', 'Nachbrenner'][this.fl?.mode || 0], x, yy + 48); });
    else delete this.btn.jet;
    if (!this.aboard && this.nearTaxi()) btn('taxi', W - 270, H - 100, 34, 'rgba(255,212,0,0.95)', (x, yy) => { g.font = F(24); g.textAlign = 'center'; g.fillText('🚕', x, yy + 2); });
    else delete this.btn.taxi;
    for (const k2 of Object.keys(this.btn)) if (k2.startsWith('taxi:')) delete this.btn[k2];
    if (this.taxiMenu) {
      if (!this.nearTaxi()) this.taxiMenu = false;
      const list = MAP.PLACES, bw = Math.min(360, W - 40), rh = 40, x0 = W / 2, y0 = Math.max(60, H / 2 - (list.length + 1) * rh / 2);
      g.fillStyle = 'rgba(20,28,40,0.88)'; g.beginPath(); g.roundRect(x0 - bw / 2 - 10, y0 - 50, bw + 20, (list.length + 1) * rh + 60, 16); g.fill();
      g.fillStyle = '#ffd400'; g.font = F(20); g.textAlign = 'center'; g.fillText('🚕 Wohin soll das Taxi fahren?', x0, y0 - 24);
      list.forEach((p, i) => { const yy = y0 + i * rh + 14; g.fillStyle = 'rgba(255,255,255,0.92)'; g.beginPath(); g.roundRect(x0 - bw / 2, yy - 16, bw, 34, 12); g.fill(); g.fillStyle = '#16202c'; g.font = F(16, 700); g.fillText(p.name, x0, yy + 2); this.btn['taxi:' + p.id] = { x: x0, y: yy, w: bw, h: 34, r: 0 }; });
      const yy = y0 + list.length * rh + 14; g.fillStyle = 'rgba(232,69,56,0.95)'; g.beginPath(); g.roundRect(x0 - 70, yy - 16, 140, 34, 12); g.fill(); g.fillStyle = '#fff'; g.fillText('Abbrechen', x0, yy + 2); this.btn.taxi = { x: x0, y: yy, w: 140, h: 34, r: 0 };
    }
    if (this.fade > 0) { this.fade -= dt; const a = Math.min(1, 1 - Math.abs(this.fade - 0.7) / 0.7 + 0.3); if (this.fadeAction && this.fade < 0.7) { const f = this.fadeAction; this.fadeAction = null; f(); } g.fillStyle = `rgba(0,0,0,${Math.max(0, Math.min(1, a))})`; g.fillRect(0, 0, W, H); }
    btn('voice', W - 175, H - 60, 34, 'rgba(255,152,0,0.9)', (x, yy) => { g.font = F(26); g.textAlign = 'center'; g.fillText('🐾', x, yy + 2); });
    this.drawMissions(g, W, H, F);
    if (this.bigMap) this.drawBigMap(g, W, H, F);
    if (!this.hintShown && this.t < 9) { g.font = F(14, 700); g.fillStyle = 'rgba(255,255,255,0.85)'; g.textAlign = 'left'; g.fillText('Links ziehen = laufen · rechts wischen = umschauen', 20, H - 200); }
  }

  save() {
    const pl = this.player;
    if (!pl) return;
    this.opts.onSave?.({ x: Math.round(pl.x * 10) / 10, z: Math.round(pl.z * 10) / 10, face: pl.face, camYaw: this.camYaw, paws: [...this.found], places: [...this.visited], timeMode: this.timeMode, seasonMode: this.seasonMode, mapV: MAP.MAP_VERSION, savedAt: Date.now() });
  }

  destroy() {
    this.save();
    this.dead = true;
    this.sound?.destroy();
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

installTransit(CityMode, { samplePath, audio });

installFlight(CityMode);
installClimb(CityMode);
installMissions(CityMode);
