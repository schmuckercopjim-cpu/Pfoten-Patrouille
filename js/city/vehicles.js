// Fahrzeuge aus einfachen Formen: Autos, Fahrräder, Motorräder, Zug. Je Fahrzeug nur 2 Zeichenaufrufe
// (Karosserie mit Vertex-Farben + Lichter), damit es auf dem iPad flüssig bleibt.
import * as THREE from '../three/three.module.js';
import { mergeGeometries } from '../three/BufferGeometryUtils.js';

function part(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = geo.toNonIndexed ? (geo.index ? geo.toNonIndexed() : geo) : geo;
  g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz);
  g.translate(x, y, z);
  const c = new THREE.Color(color), n = g.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}
const BODY = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25 });
export const LIGHTS = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.3 });
export const LIGHTS_OFF = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 });
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r, l, s = 12) => new THREE.CylinderGeometry(r, r, l, s);

const CAR_COLORS = [0xc0392b, 0xf4f4f4, 0x2c3e50, 0x7f8c8d, 0x2e86de, 0x1e1e1e, 0xd4ac0d, 0x16a085, 0x8e44ad, 0xb7b7b7];
const geoCache = new Map();

/** Geometrie eines Autos (für parkende Autos als Instanzen) */
export function carGeometry(seed, kind = 'car') { const r = car(seed, kind); return { body: r.children[0].geometry, lights: r.children[1].geometry, L: r.userData.length }; }
export const BODY_MAT = BODY;

// Seitenprofile (Länge entlang u, Höhe h in m) nach typischen Proportionen echter Fahrzeugklassen:
// Kleinwagen (Fließheck), Limousine, Kombi, SUV, Kastenwagen. glass = Fensterfläche, wheels = Radmitten (u).
const MODELS = {
  hatch: { L: 4.05, W: 1.76, r: 0.31, wheels: [0.72, 3.27], body: [[0, 0.32], [0, 0.98], [0.12, 1.06], [0.38, 1.44], [0.62, 1.48], [2.2, 1.47], [2.95, 0.99], [3.9, 0.86], [4.05, 0.62], [4.05, 0.32]], glass: [[0.45, 1.02], [0.66, 1.41], [2.17, 1.41], [2.83, 1.0]] },
  sedan: { L: 4.65, W: 1.8, r: 0.32, wheels: [0.95, 3.75], body: [[0, 0.34], [0, 0.95], [0.3, 1.04], [1.0, 1.42], [2.6, 1.44], [3.32, 0.99], [4.5, 0.86], [4.65, 0.6], [4.65, 0.34]], glass: [[1.05, 1.03], [1.12, 1.38], [2.55, 1.39], [3.2, 1.0]] },
  estate: { L: 4.7, W: 1.8, r: 0.32, wheels: [0.95, 3.75], body: [[0, 0.34], [0, 1.02], [0.08, 1.44], [0.3, 1.5], [2.7, 1.5], [3.4, 1.0], [4.58, 0.86], [4.7, 0.6], [4.7, 0.34]], glass: [[0.18, 1.06], [0.33, 1.45], [2.65, 1.45], [3.28, 1.03]] },
  suv: { L: 4.5, W: 1.86, r: 0.36, wheels: [0.85, 3.6], body: [[0, 0.46], [0, 1.15], [0.12, 1.62], [0.32, 1.7], [2.7, 1.7], [3.35, 1.18], [4.4, 1.04], [4.5, 0.76], [4.5, 0.46]], glass: [[0.2, 1.2], [0.35, 1.63], [2.63, 1.63], [3.24, 1.2]] },
  van: { L: 5.0, W: 2.0, r: 0.36, wheels: [0.9, 4.0], body: [[0, 0.42], [0, 2.02], [0.1, 2.08], [3.85, 2.08], [4.3, 1.3], [4.95, 1.06], [5.0, 0.72], [5.0, 0.42]], glass: [[3.5, 1.32], [3.55, 1.95], [3.85, 1.98], [4.22, 1.32]] },
};
const CAR_MODELS = ['hatch', 'hatch', 'sedan', 'estate', 'suv', 'hatch', 'estate', 'sedan', 'suv'];

function profileGeo(pts, depth, wheels, r, bevel = 0.06) {
  const sh = new THREE.Shape();
  sh.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) sh.lineTo(p[0], p[1]);
  if (wheels) { // Unterkante mit Radausschnitten (vorne → hinten)
    const yb = pts[pts.length - 1][1], ar = r + 0.08;
    for (const w of [...wheels].sort((a, b) => b - a)) { sh.lineTo(w + ar, yb); sh.absarc(w, Math.max(yb, r), ar, 0, Math.PI, false); sh.lineTo(w - ar, yb); }
  }
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 4 });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  g.rotateY(-Math.PI / 2); // u → +z
  return g;
}

/** Auto (schaut nach +z). kind: 'car' | 'van' | 'taxi' | 'bus' (bus nur noch als Fallback) */
export function car(seed, kind = 'car') {
  const model = kind === 'van' ? 'van' : kind === 'bus' ? 'van' : CAR_MODELS[seed % CAR_MODELS.length];
  const color = kind === 'taxi' ? [0x1e1e1e, 0xd9d9d9, 0xf2f2f2][seed % 3] : kind === 'van' ? [0xf4f4f4, 0xd9d9d9, 0x2c3e50, 0xc0392b][seed % 4] : CAR_COLORS[seed % CAR_COLORS.length];
  const key = `${kind}_${model}_${color}`;
  if (!geoCache.has(key)) {
    const M = MODELS[model], L = M.L, W = M.W, r = M.r;
    const glass = 0x1d2731, tyre = 0x161616, rim = 0xc3c8cc, dark = 0x222222, chrome = 0xd8dde0, plate = 0xf2f2f2;
    const p = [], lights = [];
    const body = profileGeo(M.body, W, M.wheels, r); body.translate(0, 0, -L / 2);
    p.push(part(body, color));
    const gl = profileGeo(M.glass, W + 0.03, null, 0, 0.0); gl.translate(0, 0, -L / 2);
    p.push(part(gl, glass));
    // Front- und Heckscheibe als dünne Platten entlang der Schrägen
    const slope = (a, b, off) => { const du = b[0] - a[0], dh = b[1] - a[1], len = Math.hypot(du, dh); const g = box(W * 0.88, len, 0.03); g.rotateX(Math.atan2(du, dh)); g.translate(0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2 - L / 2 + off); return g; };
    const G = M.glass;
    p.push(part(slope(G[2], G[3], 0.05), glass));
    if (model !== 'van') p.push(part(slope(G[0], G[1], -0.05), glass));
    // Kühlergrill, Stoßfänger, Kennzeichen, Spiegel, Türfugen, Griffe
    const front = L / 2, yb = M.body[0][1];
    p.push(part(box(W * 0.5, 0.16, 0.04), dark, 0, yb + 0.38, front + 0.03));
    p.push(part(box(W * 0.98, 0.16, 0.12), dark, 0, yb + 0.06, front - 0.02));
    p.push(part(box(W * 0.98, 0.16, 0.12), dark, 0, yb + 0.06, -front + 0.02));
    p.push(part(box(0.52, 0.12, 0.02), plate, 0, yb + 0.2, front + 0.05));
    p.push(part(box(0.52, 0.12, 0.02), plate, 0, yb + 0.32, -front - 0.03));
    const mirU = G[3][0] - 0.1 - L / 2;
    for (const sx of [-1, 1]) {
      p.push(part(box(0.2, 0.12, 0.1), color, sx * (W / 2 + 0.08), G[3][1] + 0.05, mirU));
      p.push(part(box(0.012, (G[1][1] - yb) * 0.6, 0.02), dark, sx * (W / 2 + 0.005), (G[0][1] + yb) / 2 + 0.1, (G[0][0] + G[3][0]) / 2 - L / 2));
      p.push(part(box(0.03, 0.03, 0.16), chrome, sx * (W / 2 + 0.01), G[0][1] - 0.12, (G[0][0] + G[3][0]) / 2 - L / 2 + 0.35));
      p.push(part(box(0.03, 0.03, 0.16), chrome, sx * (W / 2 + 0.01), G[0][1] - 0.12, G[3][0] - L / 2 - 0.45));
    }
    if (model === 'suv' || model === 'estate') for (const sx of [-1, 1]) p.push(part(box(0.05, 0.05, L * 0.5), 0x333333, sx * W * 0.4, M.body[4][1] + 0.04, -0.2));
    for (const w of M.wheels) for (const sx of [-1, 1]) {
      const xx = sx * (W / 2 - 0.12), zz = w - L / 2;
      p.push(part(cyl(r, 0.24, 10), tyre, xx, r, zz, 0, 0, Math.PI / 2));
      p.push(part(cyl(r * 0.62, 0.26, 8), rim, xx, r, zz, 0, 0, Math.PI / 2));
    }
    const hl = M.body.find((q) => q[0] >= L - 0.2 && q[1] > 0.7) || [L, 0.8];
    for (const sx of [-1, 1]) {
      lights.push(part(box(0.38, 0.12, 0.06), 0xfff6d8, sx * (W / 2 - 0.3), Math.min(hl[1], 1.1) - 0.08, front - 0.06));
      lights.push(part(box(0.28, 0.16, 0.06), 0xff2a1a, sx * (W / 2 - 0.22), yb + (model === 'van' ? 0.7 : 0.55), -front - 0.01));
    }
    geoCache.set(key, { body: mergeGeometries(p), lights: mergeGeometries(lights), L });
  }
  const g = geoCache.get(key);
  const root = new THREE.Group();
  const m = new THREE.Mesh(g.body, BODY); m.castShadow = true; root.add(m);
  root.add(new THREE.Mesh(g.lights, LIGHTS));
  root.userData.length = g.L;
  return root;
}

/** Fahrrad (+z). Rückgabe { root, seat } – Fahrer setzt sich auf seat. */
export function bike(seed, motor = false) {
  const key = motor ? 'moto' : `bike_${seed % 4}`;
  if (!geoCache.has(key)) {
    const frame = motor ? [0x1b1b1b, 0xc0392b, 0x2e86de][seed % 3] : [0x2e86de, 0xc0392b, 0x27ae60, 0xf1c40f][seed % 4];
    const p = [];
    const r = motor ? 0.32 : 0.34;
    for (const z of [-0.55, 0.55]) {
      p.push(part(new THREE.TorusGeometry(r, motor ? 0.09 : 0.025, 6, 18), 0x151515, 0, r, z * (motor ? 1.25 : 1), 0, Math.PI / 2));
    }
    if (motor) {
      p.push(part(box(0.45, 0.45, 1.1), frame, 0, 0.62, 0));
      p.push(part(box(0.35, 0.18, 0.75), 0x111111, 0, 0.92, -0.2));
      p.push(part(box(0.42, 0.3, 0.45), frame, 0, 0.95, 0.35));
      p.push(part(cyl(0.025, 0.7, 6), 0x999999, 0, 1.05, 0.62, 0, 0, Math.PI / 2));
      p.push(part(cyl(0.05, 0.8, 6), 0xaaaaaa, 0.22, 0.4, -0.45, Math.PI / 2));
    } else {
      p.push(part(cyl(0.025, 1.0, 6), frame, 0, 0.62, 0, Math.PI / 2 - 0.15));
      p.push(part(cyl(0.025, 0.6, 6), frame, 0, 0.62, -0.25, 0.4));
      p.push(part(cyl(0.025, 0.7, 6), frame, 0, 0.6, 0.45, -0.3));
      p.push(part(box(0.16, 0.05, 0.26), 0x111111, 0, 0.98, -0.32));
      p.push(part(cyl(0.02, 0.55, 6), 0x888888, 0, 1.02, 0.5, 0, 0, Math.PI / 2));
    }
    const lights = [part(box(0.12, 0.1, 0.05), 0xfff6d8, 0, motor ? 0.95 : 0.9, motor ? 0.6 : 0.58), part(box(0.1, 0.08, 0.05), 0xff2a1a, 0, motor ? 0.9 : 0.75, -0.62)];
    geoCache.set(key, { body: mergeGeometries(p), lights: mergeGeometries(lights) });
  }
  const g = geoCache.get(key);
  const root = new THREE.Group();
  const m = new THREE.Mesh(g.body, BODY); m.castShadow = true; root.add(m);
  root.add(new THREE.Mesh(g.lights, LIGHTS));
  const seat = new THREE.Group(); seat.position.set(0, motor ? 0.5 : 0.48, motor ? -0.5 : -0.62); root.add(seat);
  if (motor) { // Helm
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: [0xffffff, 0xd02020, 0x111111][seed % 3], roughness: 0.3 }));
    helmet.name = 'helmet';
    root.userData.helmet = helmet;
  }
  return { root, seat };
}

/** Regionalzug (rot-weiß, ohne Logos): mehrere Wagen hintereinander, schaut nach +x. */
export function train(cars = 4) {
  const g = new THREE.Group();
  const p = [], lights = [];
  for (let i = 0; i < cars; i++) {
    const x = -i * 26.5;
    p.push(part(box(26, 3.3, 2.9), 0xf2f2f2, x, 2.4, 0));
    p.push(part(box(26.02, 1.1, 2.92), 0xc8102e, x, 1.2, 0));
    p.push(part(box(24, 0.9, 2.94), 0x2a3640, x, 2.7, 0));
    p.push(part(box(26, 0.3, 2.6), 0x5a5a5a, x, 4.15, 0));
    for (const dx of [-9, 9]) p.push(part(box(2.6, 0.7, 2.4), 0x222222, x + dx, 0.45, 0));
    if (i === 0) {
      p.push(part(box(1.4, 3, 2.8), 0xc8102e, x + 13.6, 2.2, 0));
      p.push(part(box(0.2, 1, 2.2), 0x2a3640, x + 14.3, 2.9, 0));
      for (const z of [-0.9, 0.9]) lights.push(part(box(0.1, 0.25, 0.4), 0xfff6d8, x + 14.35, 1.3, z));
    }
  }
  const m = new THREE.Mesh(mergeGeometries(p), BODY); m.castShadow = true; g.add(m);
  g.add(new THREE.Mesh(mergeGeometries(lights), LIGHTS));
  return g;
}
