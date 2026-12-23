// Fliegen im Stadtmodus: Patrouillenflugzeug (eigenes Design) mit freier 3D-Steuerung.
// Joystick: hoch/runter = Nase hoch/runter (Loopings), links/rechts = Rollen (Pirouetten) mit Kurvenflug.
// Grüner Knopf (oder Leertaste) gedrückt halten = Gas geben. 🔥-Knopf: einmal = Düsenjet (grau, größer, doppelt so
// schnell, Blaulicht), zweimal schnell = Nachbrenner (nochmal doppelt, riesiger Feuerstrahl); bei Nachbrenner zweimal
// schnell = zurück zur weißen Propellermaschine.
import * as THREE from '../three/three.module.js';
import * as MAP from './map.js';
import * as audio from '../audio.js';

const { height } = MAP;
const VMAX = [18, 38, 76];           // m/s: Propeller, Düse, Nachbrenner
const CEIL = 220;                    // maximale Flughöhe über Grund
const UP = new THREE.Vector3(0, 1, 0);
const tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.15, ...o });
function mesh(geo, m, x = 0, y = 0, z = 0) { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; return me; }
/** Rumpf als Drehkörper entlang z: Profil [[z, r], …] */
function lathe(profile, seg = 18) {
  const g = new THREE.LatheGeometry(profile.map(([z, r]) => new THREE.Vector2(r, z)), seg);
  g.rotateX(Math.PI / 2); // Profil-z → Welt +z (vorne)
  return g;
}
/** flache, abgerundete Fläche (Flügel/Leitwerk) aus Draufsicht-Umriss, mit weichen Kanten */
function wing(outline, thick = 0.03) {
  const sh = new THREE.Shape(); outline.forEach(([x, z], i) => (i ? sh.lineTo(x, z) : sh.moveTo(x, z)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.5, bevelSize: thick * 0.6, bevelSegments: 3, curveSegments: 10 });
  g.translate(0, 0, -thick / 2); g.rotateX(Math.PI / 2); // x = Spannweite, z = Länge
  return g;
}
const ellipseOutline = (span, chord, n = 28, sweep = 0) => { // Flügel mit runden Enden
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; pts.push([Math.cos(a) * span, Math.sin(a) * chord * (0.55 + 0.45 * Math.sin(a)) - Math.abs(Math.cos(a)) * sweep]); }
  for (let i = 0; i <= n; i++) { const a = Math.PI + Math.PI * i / n; pts.push([Math.cos(a) * span, Math.sin(a) * chord * 0.5 * (0.55 + 0.45 * Math.abs(Math.sin(a))) - Math.abs(Math.cos(a)) * sweep]); }
  return pts;
};
function decal(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 48; const x = c.getContext('2d');
  x.fillStyle = color; x.font = 'bold 30px Arial'; x.textBaseline = 'middle'; x.fillText(text, 46, 26);
  x.fillStyle = '#ffd400'; x.beginPath(); x.ellipse(20, 30, 11, 9, 0, 0, 7); x.fill(); for (const [px, py] of [[8, 16], [16, 11], [25, 11], [33, 16]]) { x.beginPath(); x.arc(px, py, 4.5, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Weiße, runde Propellermaschine */
function propModel() {
  const g = new THREE.Group(), white = mat(0xf6f7f9, { roughness: 0.3 }), blue = mat(0x1f4fa8), yellow = mat(0xffd400), dark = mat(0x26292d);
  g.add(mesh(lathe([[-1.15, 0.0], [-1.1, 0.04], [-0.7, 0.1], [-0.25, 0.17], [0.25, 0.19], [0.6, 0.17], [0.85, 0.11], [0.93, 0.0]]), white, 0, 0.3, 0));
  for (const x of [-1, 1]) { const s = mesh(new THREE.CapsuleGeometry(0.018, 1.25, 4, 8), blue, x * 0.172, 0.29, -0.05); s.rotation.x = Math.PI / 2; g.add(s); }
  const spin = mesh(new THREE.SphereGeometry(0.1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), yellow, 0, 0.3, 0.92); spin.rotation.x = Math.PI / 2; g.add(spin);
  const rim = mesh(new THREE.TorusGeometry(0.17, 0.025, 8, 24), dark, 0, 0.46, -0.02); rim.rotation.x = Math.PI / 2; rim.scale.set(1, 1.5, 1); g.add(rim);
  const shield = mesh(new THREE.SphereGeometry(0.2, 16, 8, -Math.PI * 0.35, Math.PI * 0.7, 0.2, 0.9), mat(0xbfe4f2, { transparent: true, opacity: 0.35, side: THREE.DoubleSide }), 0, 0.42, 0.12); shield.castShadow = false; g.add(shield);
  g.add(mesh(wing(ellipseOutline(1.05, 0.36)), white, 0, 0.19, 0.12));
  for (const x of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(0.06, 10, 8), blue, x * 1.0, 0.19, 0.1));
  g.add(mesh(wing(ellipseOutline(0.42, 0.2), 0.022), white, 0, 0.36, -1.02));
  const fin = mesh(wing([[0, 0.12], [0.05, 0.25], [0.22, 0.25], [0.32, 0.05], [0.3, -0.12], [0, -0.14]], 0.022), white, 0, 0.36, -1.0);
  fin.rotation.z = Math.PI / 2; fin.rotation.y = Math.PI; g.add(fin);
  for (const x of [-0.25, 0.25]) {
    const pant = mesh(new THREE.SphereGeometry(0.07, 12, 10), white, x, 0.08, 0.16); pant.scale.set(0.8, 1, 1.9); g.add(pant);
    const strut = mesh(new THREE.CapsuleGeometry(0.012, 0.12, 3, 6), dark, x * 0.75, 0.15, 0.16); strut.rotation.z = x > 0 ? -0.6 : 0.6; g.add(strut);
  }
  for (const sx of [-1, 1]) { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.085), new THREE.MeshBasicMaterial({ map: decal('PATROUILLE', '#1f4fa8'), transparent: true })); d.position.set(sx * 0.125, 0.33, -0.62); d.rotation.y = sx * Math.PI / 2; g.add(d); }
  const prop = new THREE.Group(); prop.position.set(0, 0.3, 0.97);
  for (let i = 0; i < 2; i++) { const b = mesh(new THREE.CapsuleGeometry(0.025, 0.5, 4, 8), dark); b.scale.set(1.4, 1, 0.35); b.rotation.z = i * Math.PI; b.position.y = 0; prop.add(b); }
  g.add(prop);
  return { g, prop };
}

/** Grauer Düsenjet (größer, gepfeilte Flügel, Glaskuppel, Doppelleitwerk, Nachbrennerdüse) */
function jetModel() {
  const g = new THREE.Group(), grey = mat(0x8c939b, { metalness: 0.55, roughness: 0.35 }), dark = mat(0x3b4148, { metalness: 0.6 }), blue = mat(0x1f4fa8);
  g.add(mesh(lathe([[-1.65, 0.12], [-1.4, 0.2], [-0.6, 0.25], [0.2, 0.24], [0.8, 0.17], [1.25, 0.06], [1.45, 0.0]]), grey, 0, 0.32, 0));
  const nozzle = mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.22, 16, 1, true), dark, 0, 0.32, -1.72); nozzle.rotation.x = Math.PI / 2; g.add(nozzle);
  for (const x of [-1, 1]) { const intake = mesh(new THREE.CapsuleGeometry(0.08, 0.5, 4, 10), grey, x * 0.24, 0.27, -0.15); intake.rotation.x = Math.PI / 2; g.add(intake); }
  const canopy = mesh(new THREE.SphereGeometry(0.26, 18, 12), mat(0x9fd3ea, { transparent: true, opacity: 0.32, metalness: 0.3, roughness: 0.05 }), 0, 0.62, 0.05); canopy.scale.set(0.95, 1.55, 1.5); canopy.castShadow = false; g.add(canopy);
  const delta = [[0, 0.55], [0.25, 0.3], [1.35, -0.55], [1.4, -0.78], [0.35, -0.72], [0, -0.85], [-0.35, -0.72], [-1.4, -0.78], [-1.35, -0.55], [-0.25, 0.3]];
  g.add(mesh(wing(delta, 0.04), grey, 0, 0.24, -0.25));
  for (const x of [-1.38, 1.38]) g.add(mesh(new THREE.SphereGeometry(0.05, 10, 8), blue, x, 0.24, -0.92));
  g.add(mesh(wing([[0, 0.2], [0.6, -0.15], [0.62, -0.3], [0, -0.3], [-0.62, -0.3], [-0.6, -0.15]], 0.03), grey, 0, 0.36, -1.42));
  for (const x of [-1, 1]) {
    const fin = mesh(wing([[0, 0.25], [0.45, -0.05], [0.5, -0.32], [0, -0.32]], 0.03), grey, x * 0.16, 0.42, -1.3);
    fin.rotation.z = x * (Math.PI / 2 - 0.25); g.add(fin);
  }
  for (const sx of [-1, 1]) { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.11), new THREE.MeshBasicMaterial({ map: decal('PATROUILLE', '#ffffff'), transparent: true })); d.position.set(sx * 0.215, 0.36, -0.85); d.rotation.y = sx * Math.PI / 2; g.add(d); }
  // Feuerstrahl: Stufe 1 bläulich, Stufe 2 riesig und feurig
  const fire = new THREE.Group(); fire.position.set(0, 0.32, -1.82);
  const cone = (r, l, color, op) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, l, 16, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.z = -l / 2; m.userData.l = l; return m; };
  const blueJet = new THREE.Group(); blueJet.add(cone(0.12, 0.7, 0x55aaff, 0.6), cone(0.06, 0.45, 0xffffff, 0.9));
  const bigFire = new THREE.Group(); bigFire.add(cone(0.34, 3.2, 0xff3a00, 0.5), cone(0.24, 2.4, 0xff8a00, 0.6), cone(0.15, 1.6, 0xffe14a, 0.8), cone(0.07, 0.9, 0xffffff, 0.95));
  const glow = { intensity: 0 }; // kein echtes Punktlicht: Lichter in der Szene machen das iPad langsam (Feuer leuchtet selbst)
  fire.add(blueJet, bigFire); g.add(fire);
  return { g, blueJet, bigFire, glow };
}

export function buildPlane() {
  const root = new THREE.Group();
  const P = propModel(), J = jetModel();
  J.g.visible = false;
  root.add(P.g, J.g);
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0x1a2a4a, emissive: 0x2a6cff, emissiveIntensity: 0 });
  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), beaconMat); b1.position.set(0, 0.62, -1.08); P.g.add(b1);
  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), beaconMat); b2.position.set(0, 0.62, -0.55); J.g.add(b2);
  root.userData = { P, J, beaconMat };
  return root;
}

export const FlightMixin = {
  /** Dachhöhe, wenn man sich (fast) auf dem Dach eines Gebäudes befindet – sonst null. Zum Landen und Herumlaufen auf Dächern. */
  roofAt(x, z, y) {
    let best = null;
    for (const c of this.near(x, z)) {
      if (c.type !== 'poly' || c.top == null || y < c.top - 1.2) continue;
      if (x < c.x0 || x > c.x1 || z < c.z0 || z > c.z1) continue;
      if (!this.inPolyC(x, z, c)) continue;
      if (best == null || c.top > best) best = c.top;
    }
    return best;
  },

  startFlight(obj) {
    const pl = this.player;
    this.fl = { q: new THREE.Quaternion().setFromAxisAngle(UP, obj.rotation.y), v: 0, ground: true, mode: 0, crash: 0, lastJet: -9, msgT: 0 };
    pl.face = obj.rotation.y; pl.flyH = 0;
    this.setPlaneMode(0, true);
  },

  setPlaneMode(mode, quiet) {
    const f = this.fl, o = this.riding?.obj; if (!f || !o) return;
    f.mode = mode; this.jet = mode > 0;
    const { P, J } = o.userData;
    P.g.visible = mode === 0; J.g.visible = mode > 0;
    J.blueJet.visible = mode === 1; J.bigFire.visible = mode === 2;
    if (quiet) return;
    audio.play(mode ? 'boing' : 'click', 0.7);
    this.say(mode === 2 ? '🔥🔥 NACHBRENNER! Doppelt so schnell – riesiger Feuerstrahl!' : mode === 1 ? '🔥 Düsenjet! Grau, größer, schneller – Blaulicht an.' : '✈️ Zurück zur weißen Propellermaschine.', 2.2);
  },

  /** 🔥-Knopf: einmal tippen = Düse an/aus, zweimal schnell = Nachbrenner an bzw. (bei Nachbrenner) zurück zum Propeller */
  pressJet() {
    const f = this.fl; if (!f) return;
    const now = this.t, dbl = now - f.lastJet < 0.4;
    if (dbl) { this.setPlaneMode(f.beforeTap === 2 ? 0 : 2); f.lastJet = -9; return; }
    f.beforeTap = f.mode; f.lastJet = now;
    this.setPlaneMode(f.mode === 0 ? 1 : f.mode === 1 ? 0 : 1);
  },

  updateFlight(dt, jx, jy) {
    const pl = this.player, f = this.fl, o = this.riding.obj, h = this.hero;
    const throttle = this.held?.has('jump') || this.input.keys.has('Space');
    const vmax = VMAX[f.mode];
    // Geschwindigkeit: Gas halten beschleunigt, sonst langsam ausrollen
    if (throttle) f.v = Math.min(vmax, f.v + (6 + f.mode * 10) * dt);
    else f.v = Math.max(0, f.v - (f.ground ? 5 : 2.5) * dt);
    if (f.v > vmax) f.v = Math.max(vmax, f.v - 12 * dt);
    const fwd = tmpV.set(0, 0, 1).applyQuaternion(f.q), right = tmpV2.set(-1, 0, 0).applyQuaternion(f.q);
    const upY = new THREE.Vector3(0, 1, 0).applyQuaternion(f.q).y;
    if (f.ground) {
      // Rollen am Boden: lenken; ab 9 m/s mit Joystick nach oben abheben
      const yaw = -jx * 1.6 * dt * Math.min(1, f.v / 3 + 0.3);
      f.q.premultiply(tmpQ.setFromAxisAngle(UP, yaw));
      if (jy > 0.2 && f.v > 9) { f.q.multiply(tmpQ.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -jy * 1.2 * dt)); f.ground = false; }
    } else {
      const rate = 1 + f.mode * 0.2;
      f.q.multiply(tmpQ.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -jy * 1.3 * rate * dt));   // Nase hoch/runter (Loopings)
      f.q.multiply(tmpQ.setFromAxisAngle(new THREE.Vector3(0, 0, 1), jx * 2.0 * rate * dt));    // Rollen (Pirouetten)
      f.q.premultiply(tmpQ.setFromAxisAngle(UP, right.y * 1.6 * dt));                         // Schräglage → Kurve
      // Joystick losgelassen: automatisch zurück in die Waagrechte (auch aus Rückenlage oder Looping)
      const idleX = Math.abs(jx) < 0.12, idleY = Math.abs(jy) < 0.12;
      if (idleX && idleY) {
        const level = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(fwd.x, fwd.z));
        f.q.slerp(level, Math.min(1, dt * 2.2));
      } else if (idleX) {
        const bank = Math.atan2(right.y, upY);
        f.q.multiply(tmpQ.setFromAxisAngle(new THREE.Vector3(0, 0, 1), bank * Math.min(1, dt * 2.2)));
      } else if (idleY && upY > 0) {
        const pitch = Math.asin(Math.max(-1, Math.min(1, fwd.y)));
        f.q.multiply(tmpQ.setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch * Math.min(1, dt * 2.2)));
      }
      if (f.v < 9) f.q.premultiply(tmpQ.setFromAxisAngle(tmpV2.set(-fwd.z, 0, fwd.x).normalize(), -(9 - f.v) * 0.12 * dt)); // zu langsam: Nase sinkt
    }
    f.q.normalize();
    fwd.set(0, 0, 1).applyQuaternion(f.q);
    // Bewegung in kleinen Schritten mit Kollision (Häuser, Bäume, Laternen …)
    let sink = !f.ground && f.v < 9 ? (9 - f.v) * 1.1 : 0;
    const dist = f.v * dt, n = Math.max(1, Math.ceil(dist / 0.3));
    for (let k = 0; k < n; k++) {
      const nx = pl.x + fwd.x * dist / n, nz = pl.z + fwd.z * dist / n;
      let ny = pl.y + fwd.y * dist / n - sink * dt / n;
      const B = MAP.BOUNDS;
      if (nx < B.minX + 5 || nx > B.maxX - 5 || nz < B.minZ + 5 || nz > B.maxZ - 5) {
        f.q.premultiply(tmpQ.setFromAxisAngle(UP, Math.PI)); f.v *= 0.6;
        if (f.msgT <= 0) { this.say('Hier endet unser Stadtplan – das Flugzeug wendet!', 2); f.msgT = 3; }
        break;
      }
      const floor = this.floorAt(nx, nz, ny);
      if (ny < floor + 0.02) { // Boden: aufsetzen
        if (!f.ground && fwd.y < -0.35 && f.v > 14) { f.v *= 0.5; audio.play('hurt', 0.5); if (f.msgT <= 0) { this.say('Harte Landung! 😅', 1.6); f.msgT = 2; } }
        ny = floor + 0.02;
        if (!f.ground && fwd.y <= 0.05) { f.ground = true; f.q.setFromAxisAngle(UP, Math.atan2(fwd.x, fwd.z)); if (this.roofAt(nx, nz, ny + 0.1) != null && f.msgT <= 0) { this.say('🏠 Auf dem Dach gelandet!', 2); f.msgT = 2; } }
      }
      if (ny > floor + CEIL) { ny = floor + CEIL; f.q.multiply(tmpQ.setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.8 * dt)); }
      const c = this.blocked(nx, nz, 0.5, ny + 0.3);
      if (c) {
        f.v *= 0.35; f.crash = 0.6;
        f.q.premultiply(tmpQ.setFromAxisAngle(UP, Math.PI * 0.8));
        if (!f.ground) f.q.multiply(tmpQ.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.4));
        audio.play('hurt', 0.6);
        if (f.msgT <= 0) { this.say('Autsch! Vorsicht, Hindernis!', 1.6); f.msgT = 2; }
        break;
      }
      pl.x = nx; pl.z = nz; pl.y = ny;
    }
    if (f.ground) pl.y = this.floorAt(pl.x, pl.z, pl.y + 0.5) + 0.02;
    f.msgT -= dt; f.crash = Math.max(0, f.crash - dt);
    pl.speed = f.v; pl.flyH = pl.y - this.floorAt(pl.x, pl.z, pl.y); pl.ground = true; pl.vy = 0;
    fwd.set(0, 0, 1).applyQuaternion(f.q);
    pl.face = Math.atan2(fwd.x, fwd.z);
    // Flugzeug + Figur ausrichten
    o.position.set(pl.x, pl.y, pl.z); o.quaternion.copy(f.q);
    h.root.position.set(pl.x, pl.y, pl.z); h.root.quaternion.copy(f.q);
    const { P, J, beaconMat } = o.userData;
    P.prop.rotation.z += dt * (6 + f.v * 3);
    beaconMat.emissiveIntensity = f.mode > 0 ? (Math.sin(this.t * 9) > 0.2 ? 3 : 0.2) : 0;
    beaconMat.color.setHex(f.mode > 0 ? 0x2a6cff : 0x1a2a4a);
    const thr = throttle ? 1 : 0.55;
    for (const grp of [J.blueJet, J.bigFire]) grp.children.forEach((m) => { if (m.isMesh) { const s = (0.75 + Math.random() * 0.4) * thr; m.scale.set(1, s, 1); m.position.z = -m.userData.l * s / 2; } });
    J.glow.intensity = f.mode === 2 ? 6 + Math.random() * 3 : 0;
    h.play('ride', { speed: 0 }); h.update(dt);
    // Verfolgerkamera (dreht beim Looping mit, damit man oben/unten nicht verliert)
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(f.q);
    const back = 6.5 + f.v * 0.07 + f.mode * 1.5;
    const want = new THREE.Vector3(pl.x, pl.y, pl.z).addScaledVector(fwd, -back).addScaledVector(up, 1.8).addScaledVector(UP, 0.6);
    const gy = height(want.x, want.z) + 0.8; if (want.y < gy) want.y = gy;
    const cam = this.camera;
    if (!this.camInit) { cam.position.copy(want); this.camInit = true; }
    cam.position.lerp(want, Math.min(1, dt * 6));
    cam.up.lerp(up.clone().multiplyScalar(0.6).add(new THREE.Vector3(0, 0.4, 0)).normalize(), Math.min(1, dt * 4)).normalize();
    cam.lookAt(pl.x + fwd.x * 4, pl.y + 0.6 + fwd.y * 4, pl.z + fwd.z * 4);
    this.camYaw = pl.face + Math.PI;
    this.heroLight.position.set(pl.x, pl.y + 2.2, pl.z); this.heroLight.intensity = (this.night || 0) * 6;
  },

  /** Boden-/Straßenhöhe an einer Stelle (Brücken nur, wenn man darüber ist) */
  floorAt(x, z, y) {
    let floor = height(x, z);
    const roof = this.roofAt(x, z, y); if (roof != null) floor = Math.max(floor, roof);
    for (const rd of this.roadsAt(x, z)) {
      const lvl = rd.bridge ? this.bridgeY(rd, x, z) : MAP.roadHeight(x, z, MAP.isLow(rd.name)) + 0.18;
      if (y > lvl - 1.4 || lvl < floor + 0.5) floor = Math.max(floor, lvl);
    }
    return floor;
  },
};

export function installFlight(cls) { Object.assign(cls.prototype, FlightMixin); }
