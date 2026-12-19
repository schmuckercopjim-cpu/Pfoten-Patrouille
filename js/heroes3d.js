// Die drei Helden als aufrecht gehende Tiere – ganz aus Formen gebaut (keine Downloads nötig).
// Fell, Pfoten und Schwanz bleiben tierisch; dazu nur eine Patrouillen-Weste mit Abzeichen.
import * as THREE from './three/three.module.js';

const SPEC = {
  bello: { height: 80, fur: 0x9a6a3c, light: 0xf1dfc4, dark: 0x5a3a1f, nose: 0x1d1612, ear: 'flop', tail: 'dog', snout: 0.16, head: 0.2, build: 1.0 },
  mieze: { height: 68, fur: 0xf09a45, light: 0xfff1de, dark: 0xb85d1c, nose: 0xf08aa0, ear: 'point', tail: 'cat', snout: 0.08, head: 0.19, build: 0.88, stripes: true },
  piep: { height: 50, fur: 0x9b9ba3, light: 0xe7e2e2, dark: 0x6d6d75, nose: 0xf2a0b0, ear: 'round', tail: 'rat', snout: 0.15, head: 0.18, build: 0.82 },
};
export const isProcHero = (name) => name in SPEC;
// Anpassungen je Figur (aus dem Menü „Figuren anpassen“): Fell, Uniform, Akzent, Mütze, Brille, Schal
export const DEFAULT_CUSTOM = { outfit: 'uniform', jacket: 0x1f2f52, accent: 0xffd400, hat: 'cap', glasses: false, scarf: false, fur: null };
let customs = {};
export function setCustoms(c) { customs = c || {}; }
export const customOf = (id) => ({ ...DEFAULT_CUSTOM, ...(customs[id] || {}) });
export const customKey = (id) => (id in SPEC ? JSON.stringify(customOf(id)) : '');
export const FUR_DEFAULT = Object.fromEntries(Object.entries({ bello: 0x9a6a3c, mieze: 0xf09a45, piep: 0x9b9ba3 }));
export const heroHeight = (name) => SPEC[name].height;

// ------------------------------------------------------------ Fell-Textur
const texCache = new Map();
function furTex(base, dark, stripes) {
  const key = `${base}_${dark}_${stripes}`;
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const b = new THREE.Color(base), d = new THREE.Color(dark);
  g.fillStyle = `#${b.getHexString()}`; g.fillRect(0, 0, 128, 128);
  if (stripes) {
    g.fillStyle = `#${d.getHexString()}`;
    for (let y = 6; y < 128; y += 21) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(40, y + 7, 80, y - 6, 128, y + 3); g.lineTo(128, y + 9); g.bezierCurveTo(80, y + 2, 40, y + 14, 0, y + 7); g.fill(); }
  }
  // feine Haarstriche
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 128, y = Math.random() * 128, l = 2 + Math.random() * 4;
    g.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 1.5, y + l); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set(key, t);
  return t;
}

function vestTex(base = 0x1f3d7a, accent = 0xffe23a) {
  const key = `vest_${base}_${accent}`;
  if (texCache.has(key)) return texCache.get(key);
  const B0 = '#' + new THREE.Color(base).getHexString(), A0 = '#' + new THREE.Color(accent).getHexString();
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = B0; g.fillRect(0, 0, 256, 64);
  g.fillStyle = A0; g.fillRect(0, 24, 256, 9);
  g.fillStyle = '#dfe6ee'; g.fillRect(0, 26, 256, 5);
  // Rückenaufschrift (Rücken liegt bei u = 0.5)
  g.fillStyle = A0; g.font = 'bold 13px Arial'; g.textAlign = 'center';
  g.fillText('PATROUILLE', 128, 52);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...extra });

function capsule(r, len, m) {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), m);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function ball(r, m, sx = 1, sy = 1, sz = 1) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m);
  mesh.scale.set(sx, sy, sz); mesh.castShadow = true;
  return mesh;
}
function tube(points, r, m, rEnd) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, 20, r, 8, false);
  if (rEnd != null) { // zur Spitze hin dünner
    const pos = geo.attributes.position, n = 21, rad = 9;
    for (let i = 0; i < n; i++) {
      const k = 1 - (i / (n - 1)) * (1 - rEnd / r), c = curve.getPoint(i / (n - 1));
      for (let j = 0; j < rad; j++) {
        const idx = i * rad + j, v = new THREE.Vector3().fromBufferAttribute(pos, idx).sub(c).multiplyScalar(k).add(c);
        pos.setXYZ(idx, v.x, v.y, v.z);
      }
    }
    geo.computeVertexNormals();
  }
  const mesh = new THREE.Mesh(geo, m); mesh.castShadow = true;
  return mesh;
}

/** Baut die Figur (Höhe 1, schaut nach +z). Gibt Teile zum Animieren zurück. */
function build(id, cu = customOf(id)) {
  const s0 = SPEC[id];
  const s = { ...s0, fur: cu.fur ?? s0.fur, dark: cu.fur != null ? new THREE.Color(cu.fur).multiplyScalar(0.62).getHex() : s0.dark };
  const fur = mat(0xffffff, { map: furTex(s.fur, s.dark, s.stripes) });
  const light = mat(s.light), dark = mat(s.dark), nose = mat(s.nose, { roughness: 0.4 });
  const pink = mat(0xf3a7b5);
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const B = s.build;
  // Beine (Drehpunkt an der Hüfte)
  const legs = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(side * 0.085 * B, 0.36, 0);
    const thigh = capsule(0.062 * B, 0.12, fur); thigh.position.y = -0.1; hip.add(thigh);
    if (cu.outfit === 'uniform') { const tr = capsule(0.07 * B, 0.12, mat(new THREE.Color(cu.jacket).multiplyScalar(0.75).getHex(), { roughness: 0.8 })); tr.position.y = -0.1; hip.add(tr); }
    const knee = new THREE.Group(); knee.position.y = -0.19; hip.add(knee);
    const shin = capsule(0.05 * B, 0.08, fur); shin.position.y = -0.07; knee.add(shin);
    if (cu.outfit === 'uniform') { const tr = capsule(0.058 * B, 0.07, mat(new THREE.Color(cu.jacket).multiplyScalar(0.75).getHex(), { roughness: 0.8 })); tr.position.y = -0.065; knee.add(tr);
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.059 * B, 0.008, 4, 14), mat(cu.accent, { emissive: cu.accent, emissiveIntensity: 0.15 })); stripe.rotation.x = Math.PI / 2; stripe.position.y = -0.1; knee.add(stripe); }
    const paw = ball(0.065 * B, light, 1, 0.55, 1.45); paw.position.set(0, -0.15, 0.04); knee.add(paw);
    body.add(hip); legs.push({ hip, knee });
  }
  // Rumpf
  const torso = new THREE.Group(); torso.position.y = 0.36; body.add(torso);
  const trunk = capsule(0.15 * B, 0.18, fur); trunk.position.y = 0.17; trunk.scale.set(1, 1, 0.85); torso.add(trunk);
  const belly = ball(0.12 * B, light, 0.9, 1.25, 0.6); belly.position.set(0, 0.14, 0.085 * B); torso.add(belly);
  const jacketM = mat(cu.jacket, { roughness: 0.75 }), accentM = mat(cu.accent, { roughness: 0.5, emissive: cu.accent, emissiveIntensity: 0.12 });
  const trouserM = mat(new THREE.Color(cu.jacket).multiplyScalar(0.75).getHex(), { roughness: 0.8 });
  const gold = mat(0xffd54a, { metalness: 0.7, roughness: 0.3, emissive: 0x332200 });
  const uniform = cu.outfit === 'uniform';
  if (uniform) {
    // Pfoten-Patrouille-Uniform: geschlossene Jacke mit Leuchtstreifen, Kragen, Gürtel, Abzeichen, Schulterklappen
    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.163 * B, 0.172 * B, 0.25, 20), new THREE.MeshStandardMaterial({ map: vestTex(cu.jacket, cu.accent), roughness: 0.75 }));
    jacket.scale.z = 0.9; jacket.position.y = 0.19; torso.add(jacket);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.168 * B, 0.014, 6, 20), mat(0x151515)); belt.rotation.x = Math.PI / 2; belt.scale.y = 0.9; belt.position.y = 0.075; torso.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.01), gold); buckle.position.set(0, 0.075, 0.155 * B); torso.add(buckle);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075 * B, 0.022, 6, 16), jacketM); collar.rotation.x = Math.PI / 2; collar.position.y = 0.32; torso.add(collar);
    for (const k of [-1, 1]) { const ep = new THREE.Mesh(new THREE.BoxGeometry(0.07 * B, 0.015, 0.05), accentM); ep.position.set(k * 0.13 * B, 0.31, 0); ep.rotation.z = k * -0.25; torso.add(ep); }
  } else {
    const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.158 * B, 0.165 * B, 0.21, 20, 1, true, Math.PI * 0.18, Math.PI * 1.64),
      new THREE.MeshStandardMaterial({ map: vestTex(cu.jacket, cu.accent), roughness: 0.7, side: THREE.DoubleSide }));
    vest.scale.z = 0.88; vest.position.y = 0.2; torso.add(vest);
  }
  // Abzeichen: goldene Pfote
  const badge = new THREE.Group();
  const pad0 = new THREE.Mesh(new THREE.CircleGeometry(0.018, 10), gold); badge.add(pad0);
  for (const [bx, by] of [[-0.018, 0.02], [-0.006, 0.027], [0.006, 0.027], [0.018, 0.02]]) { const t = new THREE.Mesh(new THREE.CircleGeometry(0.007, 8), gold); t.position.set(bx, by, 0); badge.add(t); }
  badge.position.set(-0.075 * B, 0.25, 0.158 * B); badge.rotation.y = -0.45; torso.add(badge);
  // Arme (Drehpunkt an der Schulter)
  const arms = [];
  for (const side of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(side * 0.16 * B, 0.29, 0); torso.add(sh);
    const up = capsule(0.045 * B, 0.1, fur); up.position.y = -0.07; sh.add(up);
    if (cu.outfit === 'uniform') { const sl = capsule(0.052 * B, 0.1, mat(cu.jacket, { roughness: 0.75 })); sl.position.y = -0.07; sh.add(sl); }
    const el = new THREE.Group(); el.position.y = -0.14; sh.add(el);
    const lo = capsule(0.04 * B, 0.07, fur); lo.position.y = -0.05; el.add(lo);
    if (cu.outfit === 'uniform') { const sl = capsule(0.047 * B, 0.06, mat(cu.jacket, { roughness: 0.75 })); sl.position.y = -0.04; el.add(sl);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.047 * B, 0.009, 4, 14), mat(cu.accent, { emissive: cu.accent, emissiveIntensity: 0.15 })); cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.085; el.add(cuff); }
    const paw = ball(0.05 * B, light, 1, 0.9, 1.1); paw.position.y = -0.12; el.add(paw);
    sh.rotation.z = side * 0.12;
    arms.push({ sh, el, side });
  }
  // Kopf
  const neck = new THREE.Group(); neck.position.y = 0.42; torso.add(neck);
  const head = new THREE.Group(); head.position.y = s.head * 0.85; neck.add(head);
  const skull = ball(s.head, fur, 1, 0.95, 0.95); head.add(skull);
  const cheeks = ball(s.head * 0.62, light, 1.25, 0.75, 0.8); cheeks.position.set(0, -s.head * 0.35, s.head * 0.5); head.add(cheeks);
  const muzzle = ball(s.head * 0.45, light, 0.85, 0.7, 1 + s.snout * 4); muzzle.position.set(0, -s.head * 0.25, s.head * (0.75 + s.snout * 1.6)); head.add(muzzle);
  const nz = ball(s.head * 0.15, nose, 1.3, 0.9, 1); nz.position.set(0, -s.head * 0.12, s.head * (1.05 + s.snout * 3.2)); head.add(nz);
  for (const side of [-1, 1]) {
    const eye = ball(s.head * 0.2, mat(0xffffff, { roughness: 0.2 }), 1, 1.15, 0.6); eye.position.set(side * s.head * 0.38, s.head * 0.15, s.head * 0.82); head.add(eye);
    const pupil = ball(s.head * 0.12, mat(0x15120f, { roughness: 0.15 }), 1, 1.2, 0.6); pupil.position.set(side * s.head * 0.38, s.head * 0.14, s.head * 0.93); head.add(pupil);
    const shine = ball(s.head * 0.04, mat(0xffffff, { emissive: 0xffffff }), 1, 1, 0.5); shine.position.set(side * s.head * 0.34, s.head * 0.2, s.head * 0.99); head.add(shine);
    const brow = ball(s.head * 0.14, dark, 1.6, 0.35, 0.5); brow.position.set(side * s.head * 0.4, s.head * 0.42, s.head * 0.78); brow.rotation.z = side * -0.25; head.add(brow);
    // Ohren
    let ear;
    if (s.ear === 'flop') { ear = ball(s.head * 0.38, dark, 0.55, 1.25, 0.3); ear.position.set(side * s.head * 0.9, -s.head * 0.05, -s.head * 0.05); ear.rotation.z = side * 0.35; }
    else if (s.ear === 'point') {
      ear = new THREE.Group();
      const outer = new THREE.Mesh(new THREE.ConeGeometry(s.head * 0.34, s.head * 0.62, 4), fur); outer.castShadow = true; ear.add(outer);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(s.head * 0.2, s.head * 0.42, 4), pink); inner.position.set(0, -s.head * 0.04, s.head * 0.08); ear.add(inner);
      ear.position.set(side * s.head * 0.55, s.head * 0.85, -s.head * 0.05); ear.rotation.set(-0.1, Math.PI / 4, side * -0.3);
    } else {
      ear = new THREE.Group();
      const outer = ball(s.head * 0.5, fur, 1, 1, 0.25); ear.add(outer);
      const inner = ball(s.head * 0.36, pink, 1, 1, 0.2); inner.position.z = s.head * 0.04; ear.add(inner);
      ear.position.set(side * s.head * 0.78, s.head * 0.72, -s.head * 0.1); ear.rotation.z = side * -0.4;
    }
    head.add(ear);
    // Schnurrhaare
    if (id !== 'bello') for (const k of [-1, 0, 1]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, s.head * 0.9, 3), mat(0xffffff));
      w.rotation.z = Math.PI / 2 + k * 0.15; w.position.set(side * s.head * 0.55, -s.head * (0.22 + k * 0.05), s.head * (0.95 + s.snout * 2)); head.add(w);
    }
  }
  if (id === 'bello') { const tongue = ball(s.head * 0.12, pink, 1, 0.4, 1.3); tongue.position.set(0, -s.head * 0.5, s.head * 1.05); head.add(tongue); }
  // Dienstmütze mit Schirm, Leuchtband und Pfoten-Emblem
  if (cu.hat === 'cap') {
    const cap = new THREE.Group();
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(s.head * 0.95, s.head * 0.82, s.head * 0.45, 20), mat(cu.jacket, { roughness: 0.7 })); cap.add(crown);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(s.head * 0.84, s.head * 0.84, s.head * 0.12, 20), mat(cu.accent, { emissive: cu.accent, emissiveIntensity: 0.15 })); band.position.y = -s.head * 0.16; cap.add(band);
    const visorM = new THREE.Mesh(new THREE.CylinderGeometry(s.head * 0.6, s.head * 0.6, s.head * 0.04, 20, 1, false, -Math.PI / 2, Math.PI), mat(0x111111, { roughness: 0.3 }));
    visorM.position.set(0, -s.head * 0.22, s.head * 0.55); visorM.rotation.x = 0.18; cap.add(visorM);
    const emb = new THREE.Mesh(new THREE.CircleGeometry(s.head * 0.12, 12), gold); emb.position.set(0, 0, s.head * 0.9); emb.rotation.x = -0.15; cap.add(emb);
    cap.position.y = s.head * 0.92; cap.rotation.x = -0.12; cap.name = 'cap'; head.add(cap);
  }
  if (cu.glasses) {
    const gl = mat(0x111111, { roughness: 0.2, metalness: 0.4 });
    for (const k of [-1, 1]) { const lens = new THREE.Mesh(new THREE.CylinderGeometry(s.head * 0.22, s.head * 0.22, 0.01, 14), gl); lens.rotation.x = Math.PI / 2; lens.position.set(k * s.head * 0.38, s.head * 0.15, s.head * 1.0); head.add(lens); }
    const br = new THREE.Mesh(new THREE.BoxGeometry(s.head * 0.35, 0.008, 0.008), gl); br.position.set(0, s.head * 0.18, s.head * 1.0); head.add(br);
  }
  if (cu.scarf) {
    const sc = new THREE.Mesh(new THREE.TorusGeometry(0.085 * B, 0.03, 8, 16), mat(0xd63031, { roughness: 0.95 })); sc.rotation.x = Math.PI / 2; sc.position.y = 0.33; torso.add(sc);
    const tail2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.02), mat(0xd63031, { roughness: 0.95 })); tail2.position.set(0.05, 0.27, 0.13 * B); tail2.rotation.z = 0.2; torso.add(tail2);
  }
  // Schwanz
  const tailRoot = new THREE.Group(); tailRoot.position.set(0, 0.06, -0.12 * B); torso.add(tailRoot);
  let tail;
  if (s.tail === 'dog') tail = tube([[0, 0, 0], [0, 0.06, -0.08], [0, 0.16, -0.12], [0, 0.24, -0.08]], 0.035, fur, 0.02);
  else if (s.tail === 'cat') tail = tube([[0, 0, 0], [0, -0.02, -0.15], [0, 0.12, -0.28], [0, 0.32, -0.3], [0, 0.42, -0.22]], 0.03, fur, 0.022);
  else tail = tube([[0, 0, 0], [0, -0.1, -0.15], [0, -0.22, -0.35], [0, -0.3, -0.52], [0, -0.28, -0.7]], 0.022, pink, 0.006);
  tailRoot.add(tail);
  // Schutzausrüstung (Helm, Knie- und Ellbogenschoner) – nur beim Fahren sichtbar
  const gear = new THREE.Group(); gear.visible = false;
  const shell = mat(0xff7a1a, { roughness: 0.35 }), pad = mat(0x24313f, { roughness: 0.6 }), strap = mat(0x111111);
  const helmet = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(s.head * 1.08, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), shell); dome.scale.set(1, 0.85, 1.08); helmet.add(dome);
  for (const k of [-1, 0, 1]) { const vent = new THREE.Mesh(new THREE.BoxGeometry(s.head * 0.12, s.head * 0.06, s.head * 0.9), pad); vent.position.set(k * s.head * 0.35, s.head * 0.86, 0); helmet.add(vent); }
  const visor = new THREE.Mesh(new THREE.BoxGeometry(s.head * 1.2, s.head * 0.06, s.head * 0.35), shell); visor.position.set(0, s.head * 0.05, s.head * 1.02); visor.rotation.x = 0.25; helmet.add(visor);
  for (const k of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(s.head * 0.05, s.head * 0.7, s.head * 0.05), strap); st.position.set(k * s.head * 0.8, -s.head * 0.3, s.head * 0.15); helmet.add(st); }
  helmet.position.y = s.head * 0.25; head.add(helmet);
  const pads = [];
  for (const l of legs) { const kp = new THREE.Mesh(new THREE.SphereGeometry(0.06 * B, 10, 8), pad); kp.scale.set(1, 1.2, 0.7); kp.position.set(0, 0, 0.05 * B); l.knee.add(kp); pads.push(kp); }
  for (const a of arms) { const ep = new THREE.Mesh(new THREE.SphereGeometry(0.05 * B, 10, 8), pad); ep.scale.set(1, 1.1, 0.8); ep.position.set(0, 0, -0.04 * B); a.el.add(ep); pads.push(ep); }
  const gearParts = [helmet, ...pads];
  gearParts.forEach((g) => { g.visible = false; });
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { root, body, torso, head, neck, legs, arms, tailRoot, gearParts };
}

// ------------------------------------------------------------ Posen
const lerp = (a, b, k) => a + (b - a) * k;

/** Fahrrad-/Dreirad-Geometrie in Figur-Einheiten (gleiches Koordinatensystem wie das Figurenmodell, +z = vorne).
 *  Sattel, Tretlager (Kurbelmitte), Kurbellänge und Lenker – daraus rechnet die Pose Beine und Arme (2-Gelenk-IK). */
export const BIKE_GEO = { lean: 0.22, bodyY: -0.02, seat: [0.26, 0.07], crank: [0.12, 0.2], r: 0.065, bar: [0.47, 0.36], wheel: 0.16, rear: -0.1, front: 0.53 };
// Motorrad: Füße fest auf den Rasten (Kurbel 0), sportlich nach vorne gebeugt
export const MOTO_GEO = { lean: 0.38, bodyY: -0.02, seat: [0.3, -0.02], crank: [0.16, 0.12], r: 0.0001, bar: [0.47, 0.36], wheel: 0.17, rear: -0.42, front: 0.5 };
// Flugzeug-Cockpit: aufrecht sitzen, Füße vorne an den Pedalen, Hände am Steuerknüppel
export const PLANE_GEO = { lean: 0.02, bodyY: -0.1, seat: [0.24, -0.05], crank: [0.2, 0.3], r: 0.0001, bar: [0.36, 0.14] };
// Auto: tief sitzen, Beine nach vorne zu den Pedalen, Hände am Lenkrad
export const CAR_GEO = { lean: -0.08, bodyY: -0.1, seat: [0.3, -0.05], crank: [0.18, 0.36], r: 0.0001, bar: [0.47, 0.2] };
export const TRIKE_GEO = { lean: 0.05, bodyY: -0.02, seat: [0.27, 0.0], crank: [0.14, 0.22], r: 0.05, bar: [0.46, 0.25], wheel: 0.14, rear: -0.15, front: 0.22, small: 0.09 };
function ik2(ty, tz, l1, l2) { // Ziel relativ zum Gelenk, Glied hängt nach unten; Rückgabe [Winkel nach vorne, Beugung]
  let d = Math.hypot(ty, tz); d = Math.min(Math.max(d, Math.abs(l1 - l2) + 1e-3), l1 + l2 - 1e-3);
  const a = Math.atan2(tz, -ty), g = Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)), kb = Math.PI - Math.acos((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2));
  return [a, g, kb];
}
function ridePose(tgt, G, t) {
  const l = G.lean, cl = Math.cos(l), sl = Math.sin(l);
  const toBody = (py, pz, jy) => { // Modellpunkt → Vektor ab Gelenk (Körper-Höhe jy) im gedrehten Körper
    const hy = jy * cl + G.bodyY, hz = jy * sl, vy = py - hy, vz = pz - hz;
    return [vy * cl + vz * sl, -vy * sl + vz * cl];
  };
  for (const [side, ph] of [['L', t], ['R', t + Math.PI]]) {
    const py = G.crank[0] + G.r * Math.cos(ph), pz = G.crank[1] + G.r * Math.sin(ph);
    const [vy, vz] = toBody(py, pz, 0.36), [a, g, kb] = ik2(vy, vz, 0.19, 0.155);
    tgt['hip' + side] = a + g; tgt['knee' + side] = kb;
  }
  const [vy, vz] = toBody(G.bar[0], G.bar[1], 0.65), [a, g, kb] = ik2(vy, vz, 0.14, 0.12);
  tgt.shL = tgt.shR = -(a - g); tgt.elL = tgt.elR = -kb;
  tgt.lean = l; tgt.crouch = -G.bodyY; tgt.bob = 0; tgt.tail = 0.5; tgt.headTilt = 0;
}
function pose(p, state, t, k) {
  const L = p.legs, A = p.arms;
  const tgt = { lean: 0, bob: 0, hipL: 0, hipR: 0, kneeL: 0, kneeR: 0, shL: 0, shR: 0, elL: -0.15, elR: -0.15, armOutL: 0, armOutR: 0, tail: Math.sin(t * 6) * 0.3, headTilt: 0, crouch: 0 };
  const s = Math.sin(t), c = Math.cos(t);
  switch (state) {
    case 'run': case 'slide':
      tgt.hipL = s * 0.95; tgt.hipR = -s * 0.95; tgt.kneeL = Math.max(0, -c) * 1.2; tgt.kneeR = Math.max(0, c) * 1.2;
      tgt.shL = -s * 0.9; tgt.shR = s * 0.9; tgt.elL = tgt.elR = -1.1; tgt.lean = 0.28; tgt.bob = Math.abs(c) * 0.04; tgt.tail = Math.sin(t * 2) * 0.5;
      if (state === 'slide') { tgt.lean = 0.9; tgt.hipL = tgt.hipR = -1.2; tgt.kneeL = tgt.kneeR = 0.2; tgt.shL = tgt.shR = -1.6; }
      break;
    case 'walk': case 'climb':
      tgt.hipL = s * 0.5; tgt.hipR = -s * 0.5; tgt.kneeL = Math.max(0, -c) * 0.6; tgt.kneeR = Math.max(0, c) * 0.6;
      tgt.shL = -s * 0.45; tgt.shR = s * 0.45; tgt.lean = 0.06; tgt.bob = Math.abs(c) * 0.02;
      if (state === 'climb') { tgt.shL = -2.6 + s * 0.5; tgt.shR = -2.6 - s * 0.5; tgt.elL = tgt.elR = -0.4; tgt.lean = -0.1; }
      break;
    case 'jump': tgt.hipL = -1.0; tgt.hipR = -0.3; tgt.kneeL = 1.4; tgt.kneeR = 0.8; tgt.shL = -2.4; tgt.shR = -0.8; tgt.lean = 0.1; tgt.tail = 0.6; break;
    case 'fall': tgt.hipL = -0.3; tgt.hipR = 0.2; tgt.kneeL = 0.5; tgt.kneeR = 0.3; tgt.armOutL = 1.3; tgt.armOutR = 1.3; tgt.shL = tgt.shR = -0.6; tgt.tail = -0.4; break;
    case 'glide': tgt.armOutL = tgt.armOutR = 1.5; tgt.lean = 0.35; tgt.hipL = tgt.hipR = 0.4; break;
    case 'attack': tgt.shR = -1.7; tgt.elR = 0; tgt.shL = 0.5; tgt.lean = 0.3; tgt.hipL = -0.5; tgt.kneeL = 0.4; tgt.hipR = 0.4; break;
    case 'hurt': tgt.lean = -0.4; tgt.armOutL = tgt.armOutR = 1.1; tgt.shL = tgt.shR = -0.8; tgt.headTilt = -0.3; tgt.kneeL = tgt.kneeR = 0.3; break;
    case 'cheer': tgt.shL = -2.9 + Math.sin(t * 3) * 0.3; tgt.shR = -2.9 - Math.sin(t * 3) * 0.3; tgt.elL = tgt.elR = -0.2; tgt.bob = Math.max(0, Math.sin(t * 2)) * 0.08; tgt.tail = Math.sin(t * 9) * 0.6; tgt.headTilt = 0.15; break;
    case 'sit': tgt.hipL = tgt.hipR = -1.4; tgt.kneeL = tgt.kneeR = 1.4; tgt.crouch = 0.2; break;
    case 'ride': ridePose(tgt, p.rideGeo || BIKE_GEO, t); break;
    case 'scoot': tgt.hipL = -0.15; tgt.hipR = 0.3 + Math.max(0, Math.sin(t)) * 0.5; tgt.kneeL = 0.3; tgt.kneeR = 0.4; tgt.lean = 0.1; tgt.shL = tgt.shR = -1.3; tgt.elL = tgt.elR = -0.2; break;
    case 'skate': tgt.hipL = -0.35; tgt.hipR = 0.25; tgt.kneeL = 0.55; tgt.kneeR = 0.45; tgt.crouch = 0.05; tgt.lean = 0.12; tgt.armOutL = 0.9; tgt.armOutR = 0.7; tgt.tail = Math.sin(t * 2) * 0.3; break;
    default: // idle
      tgt.bob = Math.sin(t * 0.8) * 0.008; tgt.shL = Math.sin(t * 0.8) * 0.06; tgt.shR = -Math.sin(t * 0.8) * 0.06; tgt.headTilt = Math.sin(t * 0.4) * 0.08;
  }
  const cur = p.cur || (p.cur = { ...tgt });
  for (const key in tgt) cur[key] = lerp(cur[key], tgt[key], k);
  p.body.position.y = cur.bob - cur.crouch;
  p.body.rotation.x = cur.lean;
  L[0].hip.rotation.x = -cur.hipL; L[1].hip.rotation.x = -cur.hipR;
  L[0].knee.rotation.x = cur.kneeL; L[1].knee.rotation.x = cur.kneeR;
  A[0].sh.rotation.x = cur.shL; A[1].sh.rotation.x = cur.shR;
  A[0].el.rotation.x = cur.elL; A[1].el.rotation.x = cur.elR;
  A[0].sh.rotation.z = -0.12 - cur.armOutL; A[1].sh.rotation.z = 0.12 + cur.armOutR;
  p.tailRoot.rotation.y = cur.tail; p.tailRoot.rotation.x = cur.tail * 0.2;
  p.head.rotation.z = cur.headTilt; p.head.rotation.x = -cur.lean * 0.5;
}

const RATE = { run: 13, slide: 13, walk: 7, climb: 7, cheer: 3, idle: 1, ride: 9.5, skate: 2, scoot: 3 };

/** Gleiche Schnittstelle wie assets3d.instance(): { root, pivot, model, mixer, has, play, update, dispose, setTime } */
export function heroInstance(id, opts = {}) {
  const s = SPEC[id];
  const parts = build(id);
  const model = parts.root;
  model.scale.setScalar(s.height * (opts.scale || 1));
  const pivot = new THREE.Group(); pivot.add(model); pivot.rotation.y = opts.turn ?? Math.PI / 2;
  const root = new THREE.Group(); root.add(pivot);
  let state = 'idle', t = 0, speed = 1, onceT = 0;
  const api = {
    root, pivot, model, mixer: null, proc: true,
    has: () => true,
    play(key, { once = false, speed: sp = 1 } = {}) {
      if (key !== state) { state = key; onceT = once ? 0.45 : 0; }
      speed = sp;
    },
    update(dt) {
      t += dt * (RATE[state] || 4) * speed;
      if (onceT > 0) onceT -= dt;
      pose(parts, state, t, Math.min(1, dt * 14));
    },
    /** Pose ohne Übergang (für Porträts) */
    setTime(key, phase) { state = key; parts.cur = null; t = phase * Math.PI * 2; pose(parts, state, t, 1); },
    dispose() {},
    /** Fahrzeug-Geometrie für die Tret-Pose (BIKE_GEO / TRIKE_GEO) */
    setRide(geo) { parts.rideGeo = geo; },
    /** aktueller Kurbelwinkel (für die mitdrehenden Pedale) */
    phase: () => t,
        /** Helm und Schoner an/aus */
    setGear(on) { parts.gearParts.forEach((g) => { g.visible = on; }); const c = parts.head.getObjectByName('cap'); if (c) c.visible = !on; },
    parts,
  };
  api.setTime('idle', 0);
  return api;
}
