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
    const glass = 0x23384a, tyre = 0x161616, rim = 0xc3c8cc, dark = 0x222222, chrome = 0xd8dde0, plate = 0xf2f2f2;
    const p = [], lights = [];
    const body = profileGeo(M.body, W, M.wheels, r); body.translate(0, 0, -L / 2);
    p.push(part(body, color));
    const gl = profileGeo(M.glass, W + 0.03, null, 0, 0.0); gl.translate(0, 0, -L / 2);
    p.push(part(gl, glass));
    // Front- und Heckscheibe als dünne Platten entlang der Schrägen
    const slope = (a, b, off) => { const du = b[0] - a[0], dh = b[1] - a[1], len = Math.hypot(du, dh); const nu = -dh / len, nh = du / len, sg = off > 0 ? 1 : -1; const g = box(W * 0.86, len * 0.94, 0.03); g.rotateX(Math.atan2(du, dh)); g.translate(0, (a[1] + b[1]) / 2 + nh * 0.085 * sg, (a[0] + b[0]) / 2 - L / 2 + nu * 0.085 * sg); return g; }; // Scheibe knapp außerhalb der gerundeten Karosserie
    const G = M.glass;
    p.push(part(slope(G[2], G[3], 1), glass));
    if (model !== 'van') p.push(part(slope(G[0], G[1], 1), glass));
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
export const GOLD = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.25, emissive: 0x2a1c00, emissiveIntensity: 0.3 });
export function bike(seed, motor = false, gold = false) {
  const key = motor ? (gold ? 'moto_gold' : 'moto') : `bike_${seed % 4}`;
  if (!geoCache.has(key)) {
    const frame = gold ? 0xffc83a : motor ? [0x1b1b1b, 0xc0392b, 0x2e86de][seed % 3] : [0x2e86de, 0xc0392b, 0x27ae60, 0xf1c40f][seed % 4];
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
      p.push(part(box(0.16, 0.05, 0.26), 0x111111, 0, 0.86, -0.32)); p.push(part(cyl(0.02, 0.25, 6), 0x888888, 0, 0.73, -0.3));
      p.push(part(cyl(0.02, 0.55, 6), 0x888888, 0, 1.02, 0.5, 0, 0, Math.PI / 2));
    }
    const lights = [part(box(0.12, 0.1, 0.05), 0xfff6d8, 0, motor ? 0.95 : 0.9, motor ? 0.6 : 0.58), part(box(0.1, 0.08, 0.05), 0xff2a1a, 0, motor ? 0.9 : 0.75, -0.62)];
    geoCache.set(key, { body: mergeGeometries(p), lights: mergeGeometries(lights) });
  }
  const g = geoCache.get(key);
  const root = new THREE.Group();
  const m = new THREE.Mesh(g.body, gold ? GOLD : BODY); m.castShadow = true; root.add(m);
  root.add(new THREE.Mesh(g.lights, LIGHTS));
  const seat = new THREE.Group(); seat.position.set(0, motor ? 1.0 : 0.88, motor ? -0.22 : -0.34); root.add(seat); // Sattelhöhe: Fahrer sitzt mit dem Becken darauf
  if (motor) { // Helm
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: [0xffffff, 0xd02020, 0x111111][seed % 3], roughness: 0.3 }));
    helmet.name = 'helmet';
    root.userData.helmet = helmet;
  }
  return { root, seat };
}

// Rohr zwischen zwei Punkten (x, y, z)
function tube(a, b, r, color, seg = 6) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz);
  const g = new THREE.CylinderGeometry(r, r, L, seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / L, dy / L, dz / L)));
  return part(g, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}
function wheelParts(p, x, y, z, r, tyreW) {
  const t = new THREE.TorusGeometry(r - tyreW, tyreW, 6, 20); t.rotateY(Math.PI / 2); p.push(part(t, 0x151515, x, y, z));
  const rim = new THREE.TorusGeometry(r - tyreW * 2.2, tyreW * 0.35, 4, 20); rim.rotateY(Math.PI / 2); p.push(part(rim, 0xc8ccd0, x, y, z));
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, rr = r - tyreW * 2.2; p.push(tube([x, y, z], [x, y + Math.cos(a) * rr, z + Math.sin(a) * rr], 0.004, 0xb0b4b8, 3)); }
  const hub = new THREE.CylinderGeometry(r * 0.12, r * 0.12, tyreW * 2.4, 8); hub.rotateZ(Math.PI / 2); p.push(part(hub, 0x888888, x, y, z));
}
const RIDE_GEO_CACHE = new Map();
/** Kinderfahrrad bzw. Dreirad, passend zur Figur gebaut (Maße in Figur-Einheiten: seat/crank/bar/wheel aus heroes3d).
 *  Rückgabe { root, crank } – crank dreht sich beim Treten mit. */
export function rideBike(seed, G, trike = false) {
  const color = (trike ? [0xd63031, 0x0984e3, 0xfdcb6e] : [0x2e86de, 0xc0392b, 0x27ae60, 0xf1c40f, 0x8e44ad])[seed % (trike ? 3 : 5)];
  const key = `${trike}_${color}`;
  if (!RIDE_GEO_CACHE.has(key)) {
    const p = [], tw = 0.018, R = 0.011, [cy, cz] = G.crank, [sy, sz] = G.seat, [by, bz] = G.bar, W = G.wheel;
    if (!trike) {
      wheelParts(p, 0, W, G.rear, W, tw); wheelParts(p, 0, W, G.front, W, tw);
      const head = [0, by - 0.1, bz + 0.05], headLow = [0, by - 0.17, bz + 0.08], seatTop = [0, sy - 0.03, sz + 0.01], bb = [0, cy, cz];
      p.push(tube(bb, seatTop, R, color), tube(seatTop, head, R, color), tube(bb, headLow, R * 1.15, color));
      p.push(tube(bb, [0.03, W, G.rear], R * 0.7, color), tube(bb, [-0.03, W, G.rear], R * 0.7, color));
      p.push(tube(seatTop, [0.03, W, G.rear], R * 0.7, color), tube(seatTop, [-0.03, W, G.rear], R * 0.7, color));
      p.push(tube(head, headLow, R * 1.2, color));
      for (const x of [-0.03, 0.03]) p.push(tube([x, headLow[1], headLow[2]], [x, W, G.front], R * 0.75, 0xb0b4b8));
      p.push(tube(head, [0, by, bz - 0.01], R * 0.8, 0x888888));
      p.push(tube([-0.1, by, bz], [0.1, by, bz], R * 0.8, 0x333333));
      for (const x of [-0.1, 0.1]) p.push(tube([x * 0.8, by, bz], [x * 1.1, by, bz], R * 1.6, 0x1e1e1e));
      p.push(tube(seatTop, [0, sy, sz], R * 0.8, 0x888888));
      p.push(part(new THREE.BoxGeometry(0.07, 0.018, 0.11), 0x1e1e1e, 0, sy + 0.005, sz - 0.01));
      p.push(tube([0.045, cy, cz], [0.045, W, G.rear], 0.004, 0x555555, 3)); // Kette
      const fender = new THREE.TorusGeometry(W + 0.01, 0.006, 3, 12, Math.PI * 0.6); fender.rotateY(Math.PI / 2); fender.rotateX(-0.3);
      p.push(part(fender, color, 0, W, G.rear));
      const fb = new THREE.SphereGeometry(0.018, 6, 4); p.push(part(fb, 0xfff6d8, 0, by - 0.1, bz + 0.08));
      p.push(part(new THREE.BoxGeometry(0.02, 0.02, 0.01), 0xff2a1a, 0, W + 0.04, G.rear - W - 0.005));
    } else {
      wheelParts(p, 0, W, G.front, W, tw * 1.1);
      for (const x of [-G.small * 1.8, G.small * 1.8]) wheelParts(p, x, G.small, G.rear, G.small, tw);
      p.push(tube([-G.small * 1.8, G.small, G.rear], [G.small * 1.8, G.small, G.rear], R, color));
      const head = [0, by - 0.08, bz - 0.02];
      p.push(tube([0, W, G.front], head, R * 1.3, color));
      p.push(tube([0, by - 0.11, bz - 0.03], [0, sy - 0.04, sz], R * 1.4, color));
      p.push(tube([0, sy - 0.04, sz], [0, G.small, G.rear], R * 1.4, color));
      p.push(tube(head, [0, by, bz], R, 0x888888));
      p.push(tube([-0.1, by, bz], [0.1, by, bz], R * 0.8, 0x333333));
      for (const x of [-0.1, 0.1]) p.push(tube([x * 0.8, by, bz], [x * 1.1, by, bz], R * 1.6, 0xffffff));
      p.push(part(new THREE.BoxGeometry(0.09, 0.02, 0.1), 0x1e1e1e, 0, sy + 0.005, sz - 0.01));
      p.push(part(new THREE.BoxGeometry(0.06, 0.07, 0.015), 0x1e1e1e, 0, sy + 0.04, sz - 0.06)); // Rückenlehne
      p.push(part(new THREE.BoxGeometry(0.2, 0.01, 0.06), color, 0, G.small + 0.03, G.rear - 0.02)); // Trittbrett
    }
    // Kurbel mit Pedalen (eigene, drehbare Geometrie)
    const k = [], r = G.r;
    k.push(part(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.008, 12).rotateZ(Math.PI / 2), 0x666666, 0.04, 0, 0));
    for (const [side, sgn] of [[0.055, 1], [-0.055, -1]]) {
      k.push(tube([side, 0, 0], [side, sgn * r, 0], 0.006, 0x777777, 4));
      k.push(part(new THREE.BoxGeometry(0.04, 0.01, 0.025), 0x222222, side + Math.sign(side) * 0.02, sgn * r, 0));
    }
    k.push(tube([-0.055, 0, 0], [0.055, 0, 0], 0.006, 0x777777, 4));
    RIDE_GEO_CACHE.set(key, { body: mergeGeometries(p), crank: mergeGeometries(k) });
  }
  const g = RIDE_GEO_CACHE.get(key);
  const root = new THREE.Group();
  const m = new THREE.Mesh(g.body, BODY); m.castShadow = true; root.add(m);
  const crank = new THREE.Mesh(g.crank, BODY); crank.position.set(0, G.crank[0], G.crank[1]); root.add(crank);
  return { root, crank };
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

/** Goldenes Motorrad für die Figur (Maße in Figur-Einheiten, passend zu MOTO_GEO): Goldtank und -verkleidung,
 *  Chromgabel, Motorblock, Auspuff, Scheinwerfer. Rückgabe { root }. */
export function goldMoto(G) {
  if (!geoCache.has('goldmoto')) {
    const gold = [], dark = [], W = G.wheel, [sy, sz] = G.seat, [by, bz] = G.bar;
    const gp = (geo, x, y, z, rx = 0, ry = 0, rz = 0) => gold.push(part(geo, 0xffc83a, x, y, z, rx, ry, rz));
    const dp = (geo, c, x, y, z, rx = 0, ry = 0, rz = 0) => dark.push(part(geo, c, x, y, z, rx, ry, rz));
    for (const z of [G.rear, G.front]) {
      const t = new THREE.TorusGeometry(W - 0.035, 0.035, 8, 22); t.rotateY(Math.PI / 2); dark.push(part(t, 0x141414, 0, W, z));
      const rim = new THREE.CylinderGeometry(W * 0.68, W * 0.68, 0.03, 16); rim.rotateZ(Math.PI / 2); gold.push(part(rim, 0xffc83a, 0, W, z));
      const disc = new THREE.CylinderGeometry(W * 0.4, W * 0.4, 0.045, 12); disc.rotateZ(Math.PI / 2); dark.push(part(disc, 0xb8bec4, 0, W, z));
    }
    gp(box(0.15, 0.1, 0.32), 0, sy + 0.04, sz + 0.25);                       // Tank
    gp(box(0.12, 0.06, 0.2), 0, sy + 0.1, sz + 0.24);
    dp(box(0.13, 0.04, 0.24), 0x1b1b1b, 0, sy + 0.005, sz - 0.03);           // Sitzbank
    gp(box(0.11, 0.05, 0.22), 0, sy - 0.01, sz - 0.24, 0.25);               // Heck
    dp(box(0.13, 0.13, 0.2), 0x55595e, 0, W + 0.05, (G.rear + G.front) / 2 + 0.02); // Motor
    dp(box(0.15, 0.06, 0.12), 0x3a3d40, 0, W + 0.12, (G.rear + G.front) / 2 + 0.04);
    for (const x of [-0.045, 0.045]) dark.push(tube([x, by - 0.04, bz + 0.02], [x, W, G.front], 0.014, 0xd9dde0));  // Gabel
    dark.push(tube([0, W + 0.08, G.rear + 0.02], [0, sy - 0.03, sz - 0.12], 0.014, 0x2a2a2a)); // Federbein
    dark.push(tube([0.06, W + 0.02, (G.rear + G.front) / 2], [0.08, W - 0.02, G.rear - 0.12], 0.02, 0xd9dde0)); // Auspuff
    dark.push(tube([-0.12, by, bz], [0.12, by, bz], 0.011, 0x2a2a2a));       // Lenker
    gp(box(0.16, 0.1, 0.06), 0, by - 0.04, bz + 0.07);                       // Verkleidung
    dp(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12), 0xfff6d8, 0, by - 0.05, bz + 0.105, Math.PI / 2);
    gp(box(0.035, 0.02, 0.1), 0, W + 0.18, G.front - 0.02);                  // Kotflügel
    geoCache.set('goldmoto', { gold: mergeGeometries(gold), dark: mergeGeometries(dark) });
  }
  const g = geoCache.get('goldmoto'), root = new THREE.Group();
  const a = new THREE.Mesh(g.gold, GOLD); a.castShadow = true; root.add(a);
  const b = new THREE.Mesh(g.dark, BODY); b.castShadow = true; root.add(b);
  return { root };
}

/** Kleines Polizei-Patrouillenflugzeug (eigenes Design: weiß-blau, gelbe Streifen, Pfoten-Abzeichen, Blaulicht am
 *  Leitwerk). Maße in Figur-Einheiten passend zu PLANE_GEO. Rückgabe { root, prop, beacon }. */
export function patrolPlane() {
  if (!geoCache.has('plane')) {
    const p = [], white = 0xf4f6f8, blue = 0x1f4fa8, yellow = 0xffd400, dark = 0x23272b, grey = 0x9aa1a6;
    // Rumpf: Nase, Cockpit-Wanne (offen), Heckausleger
    p.push(part(box(0.36, 0.3, 0.55), white, 0, 0.32, 0.58));                     // Motorhaube
    p.push(part(box(0.37, 0.07, 0.56), blue, 0, 0.3, 0.58));
    const cone = new THREE.ConeGeometry(0.15, 0.2, 10); cone.rotateX(Math.PI / 2); p.push(part(cone, yellow, 0, 0.32, 0.95));
    p.push(part(box(0.36, 0.08, 0.62), white, 0, 0.2, 0.0));                     // Cockpit-Boden
    for (const x of [-0.17, 0.17]) { p.push(part(box(0.03, 0.26, 0.62), white, x, 0.33, 0.0)); p.push(part(box(0.035, 0.07, 0.62), blue, x, 0.3, 0.0)); }
    p.push(part(box(0.36, 0.26, 0.04), white, 0, 0.33, -0.3));                    // Rückwand
    const boom = new THREE.CylinderGeometry(0.07, 0.15, 0.85, 8); boom.rotateX(Math.PI / 2); p.push(part(boom, white, 0, 0.33, -0.72));
    p.push(part(box(0.05, 0.08, 0.8), blue, 0, 0.3, -0.7));
    // Flügel (Tiefdecker) mit Spitzen, Höhen- und Seitenleitwerk
    p.push(part(box(2.0, 0.035, 0.32), white, 0, 0.19, 0.12));
    for (const x of [-0.92, 0.92]) p.push(part(box(0.16, 0.04, 0.33), blue, x, 0.19, 0.12));
    for (const x of [-0.55, 0.55]) p.push(part(box(0.3, 0.038, 0.06), yellow, x, 0.19, 0.0));
    p.push(part(box(0.8, 0.03, 0.2), white, 0, 0.38, -1.08));
    p.push(part(box(0.03, 0.36, 0.26), white, 0, 0.56, -1.1));
    p.push(part(box(0.035, 0.1, 0.26), blue, 0, 0.66, -1.1));
    // Fahrwerk
    for (const x of [-0.26, 0.26]) {
      p.push(tube([x * 0.6, 0.18, 0.2], [x, 0.06, 0.18], 0.015, grey));
      const w = new THREE.CylinderGeometry(0.06, 0.06, 0.04, 12); w.rotateZ(Math.PI / 2); p.push(part(w, dark, x, 0.06, 0.18));
    }
    p.push(tube([0, 0.27, -1.05], [0, 0.04, -1.12], 0.01, grey));
    // Windschutzscheibe-Rahmen und Instrumente
    p.push(part(box(0.3, 0.1, 0.06), dark, 0, 0.43, 0.3));
    p.push(tube([0, 0.2, 0.18], [0, 0.34, 0.12], 0.012, dark));                   // Steuerknüppel
    geoCache.set('plane', mergeGeometries(p));
  }
  const root = new THREE.Group();
  const m = new THREE.Mesh(geoCache.get('plane'), BODY); m.castShadow = true; root.add(m);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.2), new THREE.MeshStandardMaterial({ color: 0xbfe4f2, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
  glass.position.set(0, 0.55, 0.31); glass.rotation.x = -0.5; root.add(glass);
  // Schriftzug + Pfote an beiden Rumpfseiten
  const c = document.createElement('canvas'); c.width = 256; c.height = 48; const x = c.getContext('2d');
  x.fillStyle = '#1f4fa8'; x.font = 'bold 30px Arial'; x.textBaseline = 'middle'; x.fillText('PATROUILLE', 46, 26);
  x.fillStyle = '#ffd400'; x.beginPath(); x.ellipse(20, 30, 11, 9, 0, 0, 7); x.fill(); for (const [px, py] of [[8, 16], [16, 11], [25, 11], [33, 16]]) { x.beginPath(); x.arc(px, py, 4.5, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  for (const sx of [-1, 1]) { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.09), new THREE.MeshBasicMaterial({ map: t, transparent: true })); d.position.set(sx * 0.155, 0.4, -0.62); d.rotation.y = sx * Math.PI / 2; root.add(d); }
  // Propeller
  const prop = new THREE.Group(); prop.position.set(0, 0.32, 1.06);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 0.015), new THREE.MeshStandardMaterial({ color: 0x2a2a2a })); prop.add(blade);
  const blade2 = blade.clone(); blade2.rotation.z = Math.PI / 2; prop.add(blade2);
  root.add(prop);
  // Blaulicht am Seitenleitwerk
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshStandardMaterial({ color: 0x2a6cff, emissive: 0x2a6cff, emissiveIntensity: 0.3 }));
  beacon.position.set(0, 0.76, -1.1); root.add(beacon);
  // zwei kleine Düsen unter den Flügeln, Flammen nur bei eingeschaltetem Düsenantrieb
  const jetMat = new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.8, roughness: 0.3 });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.85, depthWrite: false });
  const flames = new THREE.Group(); flames.visible = false;
  for (const x of [-0.5, 0.5]) {
    const n = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.32, 10), jetMat); n.rotation.x = Math.PI / 2; n.position.set(x, 0.13, 0.02); root.add(n);
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.3, 10), flameMat); f.rotation.x = -Math.PI / 2; f.position.set(x, 0.13, -0.3); flames.add(f);
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.18, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })); core.rotation.x = -Math.PI / 2; core.position.set(x, 0.13, -0.22); flames.add(core);
  }
  root.add(flames);
  return { root, prop, beacon, flames };
}

/** Kinder-Cabrio bzw. Geländebuggy für die Figur (eigene Entwürfe, Figur-Einheiten, +z vorne, Fahrersitz mittig).
 *  Rückgabe { root, wheels: [{mesh, front}] } – Räder drehen sich beim Fahren, Vorderräder lenken. */
export function rideCar(type, seed) {
  const buggy = type === 'buggy';
  const col = buggy ? [0xff7a1a, 0x2ecc71, 0xf1c40f][seed % 3] : [0xd63031, 0x0984e3, 0xfdcb6e, 0x6c5ce7][seed % 4];
  const key = `ridecar_${type}_${col}`;
  if (!geoCache.has(key)) {
    const p = [], dark = 0x1e1f22, chrome = 0xd5d9dd, seat = 0x2b2b2b;
    if (!buggy) {
      // Cabrio: runde Karosserie aus Seitenprofil (offen), Windschutzscheibe, Überrollbügel, Chromleisten
      const prof = [[-0.62, 0.14], [-0.66, 0.3], [-0.6, 0.38], [-0.3, 0.4], [-0.18, 0.33], [0.22, 0.33], [0.3, 0.4], [0.62, 0.36], [0.72, 0.3], [0.74, 0.16], [0.7, 0.12], [-0.6, 0.12]];
      const sh = new THREE.Shape(); prof.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y)));
      const body = new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 3, curveSegments: 6 });
      body.translate(0, 0, -0.25); body.rotateY(-Math.PI / 2);
      p.push(part(body, col));
      p.push(part(box(0.5, 0.04, 0.36), seat, 0, 0.3, -0.02));                    // Sitz
      p.push(part(box(0.5, 0.24, 0.05), seat, 0, 0.42, -0.2));                     // Lehne
      const ws = box(0.52, 0.18, 0.015); ws.rotateX(-0.45); p.push(part(ws, 0xbfe4f2, 0, 0.47, 0.24));
      p.push(tube([-0.27, 0.4, 0.22], [-0.27, 0.56, 0.18], 0.012, chrome)); p.push(tube([0.27, 0.4, 0.22], [0.27, 0.56, 0.18], 0.012, chrome));
      p.push(tube([-0.24, 0.4, -0.32], [-0.2, 0.6, -0.32], 0.018, chrome)); p.push(tube([0.24, 0.4, -0.32], [0.2, 0.6, -0.32], 0.018, chrome)); p.push(tube([-0.2, 0.6, -0.32], [0.2, 0.6, -0.32], 0.018, chrome));
      p.push(part(box(0.56, 0.05, 0.05), chrome, 0, 0.17, 0.77)); p.push(part(box(0.56, 0.05, 0.05), chrome, 0, 0.17, -0.67));
      for (const x of [-0.19, 0.19]) { p.push(part(new THREE.SphereGeometry(0.045, 10, 8), 0xfff6d8, x, 0.3, 0.74)); p.push(part(box(0.08, 0.04, 0.02), 0xff2a1a, x, 0.32, -0.68)); }
      p.push(part(box(0.2, 0.05, 0.02), 0xf2f2f2, 0, 0.2, 0.79));
    } else {
      // Buggy: Wanne, Überrollkäfig aus Rohren, offener Motor hinten, große Stollenreifen, Frontbügel
      p.push(part(box(0.5, 0.1, 1.05), col, 0, 0.28, 0.02));
      p.push(part(box(0.44, 0.04, 0.34), seat, 0, 0.34, -0.04)); p.push(part(box(0.44, 0.26, 0.05), seat, 0, 0.47, -0.22));
      const cage = (a, b) => p.push(tube(a, b, 0.016, dark));
      for (const x of [-0.24, 0.24]) { cage([x, 0.33, -0.28], [x * 0.85, 0.78, -0.24]); cage([x, 0.33, 0.3], [x * 0.85, 0.72, 0.12]); cage([x * 0.85, 0.78, -0.24], [x * 0.85, 0.72, 0.12]); cage([x, 0.33, 0.3], [x * 0.9, 0.3, 0.6]); }
      cage([-0.2, 0.78, -0.24], [0.2, 0.78, -0.24]); cage([-0.2, 0.72, 0.12], [0.2, 0.72, 0.12]); cage([-0.22, 0.3, 0.6], [0.22, 0.3, 0.6]);
      p.push(part(box(0.3, 0.16, 0.22), 0x55595e, 0, 0.42, -0.42)); p.push(tube([0.1, 0.45, -0.5], [0.14, 0.58, -0.6], 0.02, chrome));
      p.push(part(box(0.46, 0.03, 0.26), col, 0, 0.36, 0.45)); for (const x of [-0.14, 0.14]) p.push(part(new THREE.SphereGeometry(0.04, 10, 8), 0xfff6d8, x, 0.34, 0.6));
      for (const x of [-1, 1]) { p.push(tube([x * 0.24, 0.3, 0.35], [x * 0.33, 0.2, 0.42], 0.014, 0x888888)); p.push(tube([x * 0.24, 0.3, -0.35], [x * 0.33, 0.22, -0.42], 0.014, 0x888888)); }
    }
    // Lenkrad
    const wheel = new THREE.TorusGeometry(0.075, 0.012, 6, 16); wheel.rotateX(-0.9); p.push(part(wheel, dark, 0, buggy ? 0.5 : 0.46, buggy ? 0.2 : 0.17));
    p.push(tube([0, buggy ? 0.44 : 0.4, buggy ? 0.3 : 0.27], [0, buggy ? 0.5 : 0.46, buggy ? 0.2 : 0.17], 0.01, dark));
    geoCache.set(key, mergeGeometries(p));
  }
  const root = new THREE.Group();
  const m = new THREE.Mesh(geoCache.get(key), BODY); m.castShadow = true; root.add(m);
  const R = buggy ? 0.2 : 0.14, W = buggy ? 0.1 : 0.07, wx = buggy ? 0.36 : 0.29, wz = buggy ? [0.42, -0.42] : [0.48, -0.42];
  const tyreM = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.9 }), rimM = new THREE.MeshStandardMaterial({ color: buggy ? 0x333333 : 0xd5d9dd, metalness: 0.7, roughness: 0.3 });
  const wheels = [];
  for (const z of wz) for (const x of [-wx, wx]) {
    const g = new THREE.Group(); g.position.set(x, R, z);
    const spin = new THREE.Group(); g.add(spin);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(R, R, W, buggy ? 12 : 16), tyreM); t.rotation.z = Math.PI / 2; t.castShadow = true; spin.add(t);
    const rm = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.55, R * 0.55, W + 0.005, 10), rimM); rm.rotation.z = Math.PI / 2; spin.add(rm);
    if (buggy) for (let k = 0; k < 10; k++) { const lug = new THREE.Mesh(new THREE.BoxGeometry(W + 0.01, 0.03, 0.04), tyreM); const a = k * Math.PI / 5; lug.position.set(0, Math.cos(a) * R, Math.sin(a) * R); lug.rotation.x = -a; spin.add(lug); }
    else { const bar = new THREE.Mesh(new THREE.BoxGeometry(W + 0.01, R * 0.9, 0.02), rimM); spin.add(bar); }
    root.add(g); wheels.push({ g, spin, front: z > 0, r: R });
  }
  return { root, wheels };
}
