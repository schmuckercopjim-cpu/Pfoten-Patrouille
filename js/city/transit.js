// Öffentlicher Verkehr nach den echten VOR-Linien aus OpenStreetMap: Stadtbus 1–3, Regionalbusse 400/402/403,
// S-Bahn S40 (Doppelstockzug) Klosterneuburg-Kierling ↔ Klosterneuburg-Weidling, Taxis.
// Fahrzeuge sind eigene, neutrale Modelle (ohne Firmenlogos). Fahrpläne im Spiel verkürzt (Takt in Sekunden).
import * as THREE from '../three/three.module.js';
import { mergeGeometries } from '../three/BufferGeometryUtils.js';

function part(geo, color, x = 0, y = 0, z = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.translate(x, y, z);
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const BODY = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.2 });
export const GLOW = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0.2 });

function displayTex(text, w = 512, h = 48) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#111'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffb000'; g.font = `bold ${Math.round(h * 0.62)}px Arial`; g.textBaseline = 'middle';
  g.fillText(text, 10, h / 2 + 2, w - 20);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const geoCache = new Map();
/** Niederflur-Linienbus (+z vorne, Türen rechts = -x). midi = Stadtbus (kürzer). */
export function bus(midi, accent, dest) {
  const key = `${midi}_${accent}`;
  if (!geoCache.has(key)) {
    const L = midi ? 9.6 : 12, W = 2.5, H = 3.0, p = [], lights = [];
    const white = 0xf4f5f6, glass = 0x1f2a33, skirt = 0x3a3f44, tyre = 0x141414, rim = 0xb9bec3;
    p.push(part(box(W, 0.55, L), skirt, 0, 0.55, 0));
    p.push(part(box(W, H - 0.8, L), white, 0, 0.8 + (H - 0.8) / 2, 0));
    p.push(part(box(W + 0.02, 1.25, L - 1.6), glass, 0, 1.95, -0.3));            // Fensterband
    p.push(part(box(W - 0.2, 1.7, 0.05), glass, 0, 1.7, L / 2 + 0.01));            // Frontscheibe
    p.push(part(box(W + 0.03, 0.22, L), accent, 0, 0.95, 0));                      // Zierstreifen
    p.push(part(box(W + 0.03, 0.1, L * 0.6), accent, 0, 2.72, -L * 0.15));
    p.push(part(box(W * 0.9, 0.25, L * 0.4), 0xdfe2e5, 0, H + 0.12, -L * 0.15));  // Dachaufbau (Klima/Hybrid)
    const doors = midi ? [L / 2 - 1.2, -0.6] : [L / 2 - 1.2, 0.3, -L / 2 + 2.4];
    for (const dz of doors) p.push(part(box(0.06, 2.3, 1.2), 0x2b3a46, -W / 2 - 0.02, 1.45, dz));
    for (const [z, r] of [[L / 2 - 2.4, 0.5], [-L / 2 + 2.6, 0.5]]) for (const sx of [-1, 1]) {
      const t = new THREE.CylinderGeometry(r, r, 0.3, 14); t.rotateZ(Math.PI / 2); p.push(part(t, tyre, sx * (W / 2 - 0.15), r, z));
      const rr = new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.32, 10); rr.rotateZ(Math.PI / 2); p.push(part(rr, rim, sx * (W / 2 - 0.15), r, z));
    }
    for (const sx of [-1, 1]) { lights.push(part(box(0.35, 0.15, 0.05), 0xfff6d8, sx * 0.9, 0.85, L / 2 + 0.02)); lights.push(part(box(0.3, 0.3, 0.05), 0xff2a1a, sx * 1.05, 1.0, -L / 2 - 0.02)); }
    geoCache.set(key, { body: mergeGeometries(p), lights: mergeGeometries(lights), L, W, H, doors });
  }
  const g = geoCache.get(key);
  const root = new THREE.Group();
  const m = new THREE.Mesh(g.body, BODY); m.castShadow = true; root.add(m);
  root.add(new THREE.Mesh(g.lights, GLOW));
  // Zielanzeige vorne und seitlich
  const dt = displayTex(dest);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.24), new THREE.MeshBasicMaterial({ map: dt })); front.position.set(0, g.H - 0.25, g.L / 2 + 0.04); root.add(front);
  const side = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.2), new THREE.MeshBasicMaterial({ map: dt })); side.position.set(-g.W / 2 - 0.04, 2.55, g.L / 2 - 2.2); side.rotation.y = -Math.PI / 2; root.add(side);
  root.userData = { L: g.L, W: g.W, doors: g.doors };
  return root;
}

/** Doppelstock-Wendezug (S-Bahn): Lok-/Steuerwagenköpfe an beiden Enden, Wagen weiß mit roter Bauchbinde,
 *  grauer Dachzone. Rückgabe: { cars: [Group], carLen } – jeder Wagen wird einzeln aufs Gleis gesetzt (+x = vorne). */
const carCache = new Map();
export function dostoTrain(cars = 4, dest = 'S40') {
  const len = 26.8, out = [], dt = displayTex(dest, 512, 48);
  const build = (cab) => {
    if (carCache.has(cab)) return carCache.get(cab);
    const p = [], lights = [];
    const white = 0xf3f3f3, red = 0xc8102e, grey = 0x7a8088, glass = 0x26323d, dark = 0x2a2a2a;
    p.push(part(box(len, 4.0, 2.8), white, 0, 2.9, 0));
    p.push(part(box(len - 0.2, 0.7, 2.82), red, 0, 1.15, 0));
    p.push(part(box(len - 6, 0.85, 2.84), glass, 0, 2.3, 0));
    p.push(part(box(len - 6, 0.85, 2.84), glass, 0, 3.95, 0));
    p.push(part(box(len - 0.4, 0.4, 2.5), grey, 0, 5.05, 0));
    for (const dx of [-10, 10]) p.push(part(box(2.8, 0.8, 2.4), dark, dx, 0.5, 0));
    for (const dx of [-11.6, 11.6]) { p.push(part(box(1.4, 2.4, 2.86), red, dx, 2.1, 0)); p.push(part(box(0.5, 1.2, 2.88), glass, dx, 2.5, 0)); }
    if (cab) { // Führerstand vorne (+x)
      p.push(part(box(2.2, 3.4, 2.75), white, len / 2 + 1.0, 2.6, 0));
      const ws = box(0.12, 1.2, 2.3); ws.rotateZ(-0.35); p.push(part(ws, glass, len / 2 + 2.0, 3.5, 0));
      p.push(part(box(0.3, 1.0, 2.7), red, len / 2 + 2.0, 1.5, 0));
      for (const z of [-0.9, 0.9]) lights.push(part(box(0.1, 0.22, 0.4), 0xfff6d8, len / 2 + 2.16, 2.1, z));
      for (const z of [-1.1, 1.1]) lights.push(part(box(0.1, 0.16, 0.2), 0xff2a1a, len / 2 + 2.16, 1.8, z * 0.95));
    }
    const r = { body: mergeGeometries(p), lights: lights.length ? mergeGeometries(lights) : null };
    carCache.set(cab, r); return r;
  };
  for (let i = 0; i < cars; i++) {
    const cab = i === 0 || i === cars - 1, G = build(cab), g = new THREE.Group();
    const m = new THREE.Mesh(G.body, BODY); m.castShadow = true; g.add(m);
    if (G.lights) g.add(new THREE.Mesh(G.lights, GLOW));
    if (cab) {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.22), new THREE.MeshBasicMaterial({ map: dt })); d.position.set(len / 2 + 2.12, 4.05, 0); d.rotation.y = Math.PI / 2; g.add(d);
      if (i === cars - 1) g.rotation.order = 'YXZ', (g.userData.flip = true); // hinterer Kopf schaut nach hinten
    }
    out.push(g);
  }
  return { cars: out, carLen: len + 0.6, cabLen: 2.3 };
}

/** Dachschild „TAXI“ */
export function taxiSign() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 40;
  const x = c.getContext('2d'); x.fillStyle = '#ffd400'; x.fillRect(0, 0, 128, 40); x.fillStyle = '#111'; x.font = 'bold 28px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('TAXI', 64, 21);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 0.18), [new THREE.MeshStandardMaterial({ color: 0xffd400 }), new THREE.MeshStandardMaterial({ color: 0xffd400 }), new THREE.MeshStandardMaterial({ color: 0xffd400 }), new THREE.MeshStandardMaterial({ color: 0xffd400 }), new THREE.MeshStandardMaterial({ map: t, emissive: 0x332a00 }), new THREE.MeshStandardMaterial({ map: t, emissive: 0x332a00 })]);
  m.rotation.y = Math.PI / 2;
  return m;
}

/** Wartehäuschen mit Glaswänden, Dach und Bank */
export function shelter() {
  const g = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: 0x4a5258, metalness: 0.6, roughness: 0.4 });
  const glassM = new THREE.MeshStandardMaterial({ color: 0xcfe6ef, transparent: true, opacity: 0.35, roughness: 0.05 });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 1.6), frame); roof.position.y = 2.45; g.add(roof);
  for (const x of [-1.75, 1.75]) for (const z of [-0.7, 0.7]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.4, 0.06), frame); p.position.set(x, 1.2, z); g.add(p); }
  const back = new THREE.Mesh(new THREE.BoxGeometry(3.5, 2.0, 0.02), glassM); back.position.set(0, 1.3, -0.7); g.add(back);
  for (const x of [-1.75, 1.75]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.02, 2.0, 1.3), glassM); s.position.set(x, 1.3, 0); g.add(s); }
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.4), new THREE.MeshStandardMaterial({ color: 0x8a5a3a })); bench.position.set(0, 0.48, -0.45); g.add(bench);
  return g;
}

/** Abfahrtsanzeige (LED-Tafel) – Text wird laufend neu gezeichnet */
export function departureBoard() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ map: t })); panel.position.y = 2.6; g.add(panel);
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.3, 0.1), new THREE.MeshStandardMaterial({ color: 0x2b2f33 })); back.position.set(0, 2.6, -0.06); g.add(back);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.0, 8), new THREE.MeshStandardMaterial({ color: 0x4a5258 })); post.position.y = 1.0; g.add(post);
  g.userData.draw = (rows, title) => {
    const x = c.getContext('2d');
    x.fillStyle = '#0b0b0b'; x.fillRect(0, 0, 512, 256);
    x.fillStyle = '#ffb000'; x.font = 'bold 26px Arial'; x.fillText(title, 14, 34);
    x.font = 'bold 24px Arial';
    rows.slice(0, 6).forEach((r, i) => { const y = 74 + i * 34; x.fillText(r[0], 14, y); x.fillText(r[1].slice(0, 26), 90, y); x.textAlign = 'right'; x.fillText(r[2], 498, y); x.textAlign = 'left'; });
    t.needsUpdate = true;
  };
  return g;
}
