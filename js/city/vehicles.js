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
export function carGeometry(seed, kind = 'car') { car(seed, kind); return geoCache.get(`${kind}_${CAR_COLORS[seed % CAR_COLORS.length]}`); }
export const BODY_MAT = BODY;

/** Auto (schaut nach +z). kind: 'car' | 'van' | 'bus' */
export function car(seed, kind = 'car') {
  const color = CAR_COLORS[seed % CAR_COLORS.length];
  const key = `${kind}_${color}`;
  if (!geoCache.has(key)) {
    const glass = 0x26323d, tyre = 0x171717, rim = 0xbfc4c8;
    const p = [];
    let L = 4.2, W = 1.8, wheelR = 0.33;
    if (kind === 'bus') { L = 11; W = 2.5; wheelR = 0.5; }
    if (kind === 'van') { L = 5; W = 2; wheelR = 0.38; }
    if (kind === 'car') {
      p.push(part(box(W, 0.7, L), color, 0, 0.62, 0));
      p.push(part(box(W * 0.92, 0.55, L * 0.5), color, 0, 1.2, -0.25));
      p.push(part(box(W * 0.94, 0.45, L * 0.46), glass, 0, 1.2, -0.25));
      p.push(part(box(W * 0.86, 0.05, L * 0.48), color, 0, 1.49, -0.25));
    } else if (kind === 'van') {
      p.push(part(box(W, 1.75, L * 0.8), color, 0, 1.25, -0.45));
      p.push(part(box(W, 0.9, L * 0.25), color, 0, 0.8, L * 0.37));
      p.push(part(box(W * 0.94, 0.55, 0.1), glass, 0, 1.5, L * 0.3 - 0.05, -0.5));
      p.push(part(box(W + 0.02, 0.45, L * 0.35), glass, 0, 1.55, L * 0.05));
    } else {
      p.push(part(box(W, 2.6, L), 0xc8102e, 0, 1.75, 0));
      p.push(part(box(W + 0.02, 0.9, L * 0.9), glass, 0, 2.15, 0));
      p.push(part(box(W + 0.01, 0.25, L), 0xffffff, 0, 1.45, 0));
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const zz = sz * (L / 2 - wheelR * 1.7), xx = sx * (W / 2 - 0.1);
      p.push(part(cyl(wheelR, 0.26), tyre, xx, wheelR, zz, 0, 0, Math.PI / 2));
      p.push(part(cyl(wheelR * 0.55, 0.28, 8), rim, xx, wheelR, zz, 0, 0, Math.PI / 2));
    }
    const lights = [];
    for (const sx of [-1, 1]) {
      lights.push(part(box(0.35, 0.16, 0.06), 0xfff6d8, sx * (W / 2 - 0.3), kind === 'bus' ? 0.9 : 0.75, L / 2 + 0.01));
      lights.push(part(box(0.3, 0.14, 0.06), 0xff2a1a, sx * (W / 2 - 0.25), kind === 'bus' ? 0.9 : 0.8, -L / 2 - 0.01));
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
