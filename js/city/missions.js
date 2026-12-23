// 3D-Missionen im Modus „Stadt erkunden“: die fünf 2D-Level als Aufträge an ihren echten Orten.
// Aufbauend auf das Einstiegslevel (Stadt erkunden + Pfotenmarken sammeln): jede Mission wird mit
// einer Anzahl gefundener Pfotenmarken und der vorigen Mission freigeschaltet.
// Alle Gegner sind eigene Entwürfe der Pfoten-Patrouille (Spinnenbot, Hüpffrosch, Robo-Wespe, Robo-Rumpel, Brummbaron).
import * as THREE from '../three/three.module.js';
import * as MAP from './map.js';
import * as audio from '../audio.js';
import * as store from '../storage.js';

const H = (x, z) => MAP.height(x, z);
const place = (id) => MAP.PLACES.find((p) => p.id === id);

export const MISSIONS = [
  { id: 'm1', from: 'b1k1', icon: '🕷️', title: 'Spinnenbot-Alarm', where: 'Stadtplatz', paws: 3, time: 240, par: 120,
    intro: 'Professor Zahnrads Spinnenbots flitzen über den Stadtplatz und klauen alles, was nicht festgeschraubt ist!',
    goal: 'Fang 8 Spinnenbots – einfach hinlaufen oder draufspringen. Pass auf die Hüpffrösche auf!' },
  { id: 'm2', from: 'b1k2', icon: '⚙️', title: 'Über den Dächern', where: 'Rathausplatz', paws: 5, time: 300, par: 170,
    intro: 'Robo-Wespen haben Zahnräder aus der Rathausuhr gestohlen und auf den Dächern rund um den Rathausplatz versteckt.',
    goal: 'Hol 6 goldene Zahnräder von den Dächern. Kletter mit Leiter 🪜 oder Enterhaken 🪝 hinauf!' },
  { id: 'm3', from: 'b1k3', icon: '🤖', title: 'Robo-Rumpel im Happyland', where: 'Happyland', paws: 7, time: 300, par: 120,
    intro: 'Der riesige Robo-Rumpel stampft durchs Happyland. Professor Zahnrad steuert ihn aus der Ferne!',
    goal: 'Weich seinem Sturmangriff aus. Wenn er benommen ist, triff den leuchtenden Kern am Rücken – 3 Treffer! Spring über die Stampfwellen.' },
  { id: 'm4', from: 'b2k1', icon: '📡', title: 'Kuddelmuddel am Kierlingbach', where: 'Kierlinger Straße', paws: 9, time: 300, par: 160,
    intro: 'Störsender am Kierlingbach bringen die Ampeln und Busse durcheinander. Hüpffrösche bewachen sie!',
    goal: 'Schalte 6 Störsender am Bach aus – hinlaufen und berühren.' },
  { id: 'm5', from: 'b2k2', icon: '🎈', title: 'Sturm über Klosterneuburg', where: 'Niedermarkt', paws: 11, time: 360, par: 150,
    intro: 'Der Brummbaron kreist mit seinem Sturm-Luftschiff über dem Stift und bläst Gewitterwolken über die Stadt!',
    goal: 'Steig ins Polizeiflugzeug am Niedermarkt, flieg dem Brummbaron hinterher und ramme ihn 3-mal.' },
];

// ------------------------------------------------------------------ Modelle (eigene Entwürfe)
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.3, ...o });
const glow = (color, i = 2) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: i });

function spiderBot() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x8a96a3, { metalness: 0.7 }));
  body.position.y = 0.42; g.add(body);
  const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.14, 16), mat(0x3a4450)); belly.position.y = 0.38; g.add(belly);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), glow(0xff3020, 2.5)); eye.position.set(0, 0.6, 0.33); g.add(eye);
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), mat(0xb08a4a, { metalness: 0 })); sack.position.set(0, 0.92, -0.1); g.add(sack);
  const legs = [];
  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? 1 : -1, a = (i % 3 - 1) * 0.7;
    const hip = new THREE.Group(); hip.position.set(side * 0.34, 0.42, Math.sin(a) * 0.3); hip.rotation.y = side > 0 ? -a : Math.PI + a;
    const up = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.06), mat(0x2b333c)); up.position.x = 0.2; up.rotation.z = 0.5; hip.add(up);
    const lo = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.06), mat(0x2b333c)); lo.position.set(0.4, -0.1, 0); hip.add(lo);
    g.add(hip); legs.push(hip);
  }
  g.userData.legs = legs;
  return g;
}

function hopFrog() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), mat(0x3dbb4c, { metalness: 0.4 })); body.scale.set(1, 0.7, 1.15); body.position.y = 0.55; g.add(body);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), mat(0xffffff, { metalness: 0 })); e.position.set(s * 0.25, 0.95, 0.3); g.add(e);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), glow(0xffd000, 1.5)); p.position.set(s * 0.27, 0.98, 0.47); g.add(p);
    const spring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 6, 14), mat(0x9aa4ad, { metalness: 0.9 }));
    spring.rotation.x = Math.PI / 2; spring.position.set(s * 0.4, 0.15, -0.25); g.add(spring);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.4), mat(0x2a8a36)); foot.position.set(s * 0.42, 0.04, -0.15); g.add(foot);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.05), mat(0x14301a)); mouth.position.set(0, 0.5, 0.62); g.add(mouth);
  return g;
}

function roboWasp() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.6, 6, 12), mat(0xffc419)); body.rotation.x = Math.PI / 2; g.add(body);
  for (const z of [-0.2, 0.05, 0.3]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.08, 14), mat(0x1a1a1a)); st.rotation.x = Math.PI / 2; st.position.z = -z; g.add(st); }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), mat(0x2b333c, { metalness: 0.7 })); head.position.z = 0.55; g.add(head);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), glow(0x40c8ff, 2.5)); eye.position.set(0, 0.06, 0.72); g.add(eye);
  const sting = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.3, 8), mat(0x1a1a1a)); sting.rotation.x = -Math.PI / 2; sting.position.z = -0.7; g.add(sting);
  const wm = new THREE.MeshStandardMaterial({ color: 0xd8f2ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const wings = [];
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.3), wm); w.geometry.translate(0.35, 0, 0); w.position.set(s * 0.12, 0.25, 0.1); w.rotation.y = s > 0 ? 0 : Math.PI; g.add(w); wings.push(w); }
  g.userData.wings = wings;
  return g;
}

function goldGear() {
  const g = new THREE.Group(), m = mat(0xf2c230, { metalness: 0.9, roughness: 0.25, emissive: 0x6a4a00, emissiveIntensity: 0.6 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 20), m); disc.rotation.x = Math.PI / 2; g.add(disc);
  for (let i = 0; i < 10; i++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.16), m); const a = i / 10 * Math.PI * 2; t.position.set(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0); t.rotation.z = a; g.add(t); }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.22, 12), mat(0x7a5a10)); hub.rotation.x = Math.PI / 2; g.add(hub);
  return g;
}

function jammer() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 0.6), mat(0x5a3f8f)); box.position.y = 0.35; g.add(box);
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 12), mat(0xdddddd)); dial.rotation.x = Math.PI / 2; dial.position.set(0, 0.4, 0.32); g.add(dial);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 6), mat(0x9aa4ad, { metalness: 0.9 })); mast.position.y = 1.5; g.add(mast);
  for (const y of [1.0, 1.4, 1.8]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.02, 6, 14), mat(0x9aa4ad)); r.rotation.x = Math.PI / 2; r.position.y = y; g.add(r); }
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), glow(0xff2a1a, 3)); lamp.position.y = 2.35; g.add(lamp);
  g.userData.lamp = lamp;
  return g;
}

function roboRumpel() {
  const g = new THREE.Group(), steel = mat(0x6d7a86, { metalness: 0.7 }), dark = mat(0x2b333c), orange = mat(0xe8742a);
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.0, 1.7), orange); body.position.y = 2.6; g.add(body);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.3, 1.8), dark); belt.position.y = 1.7; g.add(belt);
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 1.1), steel); head.position.y = 4.05; g.add(head);
  const eyes = [];
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.08), glow(0x40c8ff, 2.5)); e.position.set(s * 0.3, 4.1, 0.56); g.add(e); eyes.push(e); }
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.7, 6), dark); ant.position.y = 4.85; g.add(ant);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), glow(0xff3020, 2)); tip.position.y = 5.25; g.add(tip);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), glow(0xffd23f, 0.3)); core.position.set(0, 2.7, -0.9); g.add(core);
  const arms = [], legs = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * 1.45, 3.3, 0); g.add(sh);
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 1.8, 10), steel); a.position.y = -0.9; sh.add(a);
    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), dark); fist.position.y = -1.9; sh.add(fist);
    arms.push(sh);
    const hp = new THREE.Group(); hp.position.set(s * 0.65, 1.6, 0); g.add(hp);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.4, 0.7), steel); l.position.y = -0.7; hp.add(l);
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.25, 1.1), dark); f.position.set(0, -1.45, 0.1); hp.add(f);
    legs.push(hp);
  }
  const stars = new THREE.Group(); stars.position.y = 5.0; stars.visible = false; g.add(stars);
  for (let i = 0; i < 4; i++) { const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), glow(0xffe14a, 2)); const a = i / 4 * Math.PI * 2; st.position.set(Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9); stars.add(st); }
  Object.assign(g.userData, { core, eyes, arms, legs, stars });
  return g;
}

function brummbaron() {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.SphereGeometry(3, 24, 16), mat(0x7b3fa0, { metalness: 0.2 })); hull.scale.set(1, 0.8, 2); g.add(hull);
  for (const z of [-2.5, 0, 2.5]) { const b = new THREE.Mesh(new THREE.TorusGeometry(2.45 * Math.sqrt(1 - (z / 6) ** 2), 0.08, 6, 24), mat(0xffd23f, { metalness: 0.8 })); b.position.z = z; b.scale.y = 0.8; g.add(b); }
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 2.6), mat(0x3a2050)); cabin.position.y = -2.7; g.add(cabin);
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.05), glow(0xffe14a, 1.5)); w.position.set(s * 0.4, -2.6, 1.31); g.add(w); }
  const fins = [];
  for (const [rx, rz] of [[0, 0], [0, Math.PI / 2]]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.15, 3, 1.8), mat(0x4a2066)); f.position.z = -5.4; f.rotation.z = rz; g.add(f); fins.push(f); void rx; }
  const props = [];
  for (const s of [-1, 1]) {
    const hub = new THREE.Group(); hub.position.set(s * 2.6, -1.2, -1.5); g.add(hub);
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.2, 10), mat(0x2b333c)); pod.rotation.x = Math.PI / 2; hub.add(pod);
    const pr = new THREE.Group(); pr.position.z = -0.7; hub.add(pr);
    for (let i = 0; i < 3; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.6, 0.05), mat(0xdddddd)); bl.rotation.z = i * Math.PI * 2 / 3; pr.add(bl); }
    props.push(pr);
  }
  // grimmiges Gesicht vorne
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), glow(0xff3020, 1.8)); e.position.set(s * 1.0, 0.6, 5.6); g.add(e); const brow = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.18, 0.2), mat(0x1a1a1a)); brow.position.set(s * 1.0, 1.15, 5.55); brow.rotation.z = s * 0.35; g.add(brow); }
  const cloud = new THREE.Group(); g.add(cloud);
  const cm = new THREE.MeshStandardMaterial({ color: 0x58606b, transparent: true, opacity: 0.75 });
  for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(1.6 + Math.random(), 10, 8), cm); c.position.set((Math.random() - 0.5) * 8, 4 + Math.random() * 1.5, (Math.random() - 0.5) * 10); cloud.add(c); }
  Object.assign(g.userData, { props, cloud, hull });
  return g;
}

function beacon(color = 0xffd23f) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 40, 10, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  m.geometry.translate(0, 20, 0);
  return m;
}

// ------------------------------------------------------------------ Methoden für CityMode
const MissionMixin = {
  missionSave() { return store.get().cityMissions || {}; },
  missionUnlocked(i) {
    const M = MISSIONS[i], done = this.missionSave();
    return this.found.size >= M.paws && (i === 0 || done[MISSIONS[i - 1].id]?.done);
  },

  /** freie Stelle (nicht in Häusern, nicht auf der Fahrbahn) in der Nähe suchen */
  freeSpot(x, z, rMax = 40, seed = 0, avoidRoad = true) {
    for (let k = 0; k < 80; k++) {
      const a = (seed + k) * 2.39996, r = Math.min(rMax, 2 + k * rMax / 60), x2 = x + Math.cos(a) * r, z2 = z + Math.sin(a) * r;
      if (this.blocked(x2, z2, 0.8)) continue;
      if (avoidRoad && this.onCarriageway(x2, z2, 0.6)) continue;
      if (MAP.creekDist(x2, z2) < 3) continue;
      return { x: x2, z: z2 };
    }
    return { x, z };
  },

  missionPress(k) {
    const ui = this.msUI;
    if (k === 'ms:open') { this.msUI = { view: 'list' }; audio.play('click'); return true; }
    if (!ui && !k.startsWith('ms:')) return false;
    if (ui && !k.startsWith('ms:')) return true; // Fenster offen: anderes ignorieren
    audio.play('click');
    if (k === 'ms:close') { this.msUI = null; return true; }
    if (k.startsWith('ms:pick:')) { const i = +k.slice(8); if (this.missionUnlocked(i)) this.msUI = { view: 'brief', i }; else this.say(`🔒 Diese Mission braucht ${MISSIONS[i].paws} Pfotenmarken${i ? ' und die Mission davor' : ''}.`, 3); return true; }
    if (k === 'ms:back') { this.msUI = { view: 'list' }; return true; }
    if (k === 'ms:go' || k === 'ms:retry') { const i = ui.i; this.msUI = null; this.startMission(i); return true; }
    if (k === 'ms:abort') { if (this.ms) { this.endMission(false, true); } return true; }
    if (k === 'ms:next') { const n = ui.i + 1; this.msUI = n < MISSIONS.length && this.missionUnlocked(n) ? { view: 'brief', i: n } : null; return true; }
    return true;
  },

  startMission(i) {
    if (this.ms) this.clearMission();
    const M = MISSIONS[i];
    if (this.aboard) return;
    if (this.riding) this.toggleRide();
    const group = new THREE.Group(); this.scene.add(group);
    const ms = this.ms = { i, M, t: M.time, group, items: [], foes: [], got: 0, need: 0, hurtT: 0, waves: [] };
    let start;
    if (M.id === 'm1') {
      const p = place('stadtplatz');
      start = this.freeSpot(p.x + 20, p.z + 10, 30, 3);
      ms.need = 8; ms.label = 'Spinnenbots';
      for (let k = 0; k < 8; k++) { const s = this.freeSpot(p.x + Math.cos(k) * 30, p.z + Math.sin(k * 1.7) * 30, 45, k * 7, false); const o = spiderBot(); group.add(o); ms.items.push({ kind: 'spider', o, x: s.x, z: s.z, tx: s.x, tz: s.z, home: p, alive: true }); }
      for (let k = 0; k < 3; k++) this.addFrog(ms, p.x + (k - 1) * 18, p.z, k);
    } else if (M.id === 'm2') {
      const p = place('rathausplatz');
      start = this.freeSpot(p.x + 8, p.z - 10, 20, 1);
      ms.need = 6; ms.label = 'Zahnräder';
      const roofs = [];
      for (const c of this.colliders) {
        if (c.type !== 'poly' || c.top == null || !c.poly) continue;
        const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2;
        if (Math.hypot(cx - p.x, cz - p.z) > 85 || !this.inPolyC(cx, cz, c)) continue;
        const h = c.top - H(cx, cz); if (h < 4 || h > 24) continue;
        if (this.roofAt(cx, cz, c.top + 1) == null) continue;
        roofs.push({ x: cx, z: cz, y: c.top, d: Math.hypot(cx - p.x, cz - p.z) });
      }
      roofs.sort((a, b) => a.d - b.d);
      const pick = [];
      for (const r of roofs) { if (pick.length >= 6) break; if (pick.every((q) => Math.hypot(q.x - r.x, q.z - r.z) > 14)) pick.push(r); }
      for (const r of pick) { const o = goldGear(); o.position.set(r.x, r.y + 0.9, r.z); group.add(o); const b = beacon(); b.position.set(r.x, r.y, r.z); group.add(b); ms.items.push({ kind: 'gear', o, b, x: r.x, z: r.z, y: r.y + 0.9, alive: true }); }
      ms.need = pick.length;
      for (let k = 0; k < 4; k++) { const r = pick[k % pick.length] || p; const o = roboWasp(); group.add(o); ms.foes.push({ kind: 'wasp', o, cx: r.x, cz: r.z, cy: (r.y || H(p.x, p.z)) + 2.2, a: k * 1.6, R: 5 + k, x: r.x, y: 0, z: r.z }); }
    } else if (M.id === 'm3') {
      const p = place('happyland');
      const bs = this.freeSpot(p.x, p.z, 40, 2);
      start = this.freeSpot(bs.x - 26, bs.z + 6, 20, 5);
      ms.need = 3; ms.label = 'Treffer';
      const o = roboRumpel(); group.add(o);
      ms.boss = { o, x: bs.x, z: bs.z, face: 0, state: 'walk', st: 2, hp: 3, phase: 1, stompT: 5, home: bs };
      this.missionMusic = true;
    } else if (M.id === 'm4') {
      const p = place('kierlingtal'), cr = MAP.creekPts();
      start = this.freeSpot(p.x + 30, p.z, 25, 4);
      ms.need = 6; ms.label = 'Störsender';
      // Bachpunkte in der Nähe von Kierling, gleichmäßig verteilt
      const pts = cr.filter((q) => Math.hypot(q[0] - p.x, q[1] - p.z) < 170);
      const pick = [];
      for (let k = 0; k < pts.length && pick.length < 6; k += Math.max(1, Math.floor(pts.length / 7))) {
        const q = pts[k]; if (!pick.every((r) => Math.hypot(r.x - q[0], r.z - q[1]) > 18)) continue;
        const s = this.freeSpot(q[0], q[1], 12, k, true); pick.push(s);
      }
      for (const s of pick) { const o = jammer(); o.position.set(s.x, H(s.x, s.z), s.z); o.rotation.y = Math.random() * 6; group.add(o); const b = beacon(0xff4a3a); b.position.set(s.x, H(s.x, s.z), s.z); group.add(b); ms.items.push({ kind: 'jam', o, b, x: s.x, z: s.z, y: H(s.x, s.z) + 0.6, alive: true }); }
      ms.need = pick.length;
      pick.forEach((s, k) => { if (k < 5) this.addFrog(ms, s.x + 4, s.z + 3, k + 10); });
    } else {
      const p = place('niedermarkt'), stift = place('stift');
      const plane = this.rideables.find((r) => r.type === 'plane');
      start = plane ? this.freeSpot(plane.obj.position.x + 3, plane.obj.position.z + 3, 10, 0, false) : this.freeSpot(p.x, p.z, 20, 0);
      ms.need = 3; ms.label = 'Treffer';
      const o = brummbaron(); group.add(o);
      ms.baron = { o, a: 0, cx: stift.x, cz: stift.z, R: 130, alt: 55, speed: 0.06, cool: 0, hp: 3 };
      this.missionMusic = true;
    }
    this.fade = 1.4;
    this.fadeAction = () => {
      const pl = this.player; pl.x = start.x; pl.z = start.z; pl.y = H(start.x, start.z) + 0.5; pl.vy = 0; this.camInit = false;
      ms.running = true;
      this.say(`${M.icon} Mission: ${M.title}! ${M.goal}`, 4, 9);
      if (M.id === 'm5') this.say('✈️ Das Flugzeug steht direkt neben dir – einsteigen mit dem blauen Knopf!', 4, 9);
    };
    audio.play('whoosh');
  },

  addFrog(ms, x, z, seed) {
    const s = this.freeSpot(x, z, 14, seed, false), o = hopFrog(); ms.group.add(o);
    ms.foes.push({ kind: 'frog', o, x: s.x, z: s.z, y: H(s.x, s.z), hx: s.x, hz: s.z, hop: 0, wait: 1 + seed % 3 * 0.5, vx: 0, vz: 0, vy: 0 });
  },

  hurtPlayer(fromX, fromZ, msg = 'Autsch!') {
    const ms = this.ms, pl = this.player;
    if (!ms || ms.hurtT > 0) return;
    ms.hurtT = 1.4; ms.t = Math.max(1, ms.t - 5);
    const dx = pl.x - fromX, dz = pl.z - fromZ, l = Math.hypot(dx, dz) || 1;
    pl.pushX = dx / l * 9; pl.pushZ = dz / l * 9; pl.bump = 1; if (pl.ground) { pl.vy = 4.5; pl.ground = false; }
    audio.play('hurt');
    this.say(`${msg} (−5 Sekunden)`, 1.8, 99);
  },

  updateMission(dt) {
    const ms = this.ms; if (!ms || !ms.running) return;
    const pl = this.player, T = this.t;
    ms.t -= dt; ms.hurtT = Math.max(0, ms.hurtT - dt);
    if (ms.t <= 0) { this.endMission(false); return; }
    const near = (x, y, z, r) => Math.hypot(pl.x - x, pl.z - z) < r && Math.abs(pl.y + 0.6 - y) < r + 0.8;
    // Sammelziele
    for (const it of ms.items) {
      if (!it.alive) continue;
      if (it.kind === 'spider') {
        const o = it.o, dp = Math.hypot(pl.x - it.x, pl.z - it.z);
        let sp = 2.2;
        if (dp < 10) { const l = dp || 1; it.tx = it.x + (it.x - pl.x) / l * 6; it.tz = it.z + (it.z - pl.z) / l * 6; sp = 4.6; } // flüchten
        else if (Math.hypot(it.tx - it.x, it.tz - it.z) < 0.8 || Math.random() < dt * 0.15) { const a = Math.random() * 6.28, r = Math.random() * 40; it.tx = it.home.x + Math.cos(a) * r; it.tz = it.home.z + Math.sin(a) * r; }
        const dx = it.tx - it.x, dz = it.tz - it.z, l = Math.hypot(dx, dz);
        if (l > 0.1) {
          const nx = it.x + dx / l * sp * dt, nz = it.z + dz / l * sp * dt;
          if (!this.blocked(nx, nz, 0.45) && MAP.creekDist(nx, nz) > 2.5 && Math.hypot(nx - it.home.x, nz - it.home.z) < 60) { it.x = nx; it.z = nz; o.rotation.y = Math.atan2(dx, dz); }
          else { it.tx = it.home.x + (Math.random() - 0.5) * 50; it.tz = it.home.z + (Math.random() - 0.5) * 50; }
        }
        const y = this.floorAt(it.x, it.z, H(it.x, it.z) + 1);
        o.position.set(it.x, y, it.z);
        o.userData.legs.forEach((lg, k) => { lg.rotation.x = Math.sin(T * 14 + k * 1.3) * 0.35; });
        if (near(it.x, y + 0.5, it.z, 1.3)) { it.alive = false; ms.got++; this.popFx(it.x, y + 0.6, it.z, 0xc0c8d0); o.visible = false; audio.play(pl.vy < -1 ? 'stomp' : 'coin'); pl.cheer = 0.8; this.say(`🕷️ Spinnenbot gefangen! ${ms.got}/${ms.need}`, 1.6, 99); }
      } else {
        const o = it.o;
        if (it.kind === 'gear') { o.rotation.y += dt * 2; o.position.y = it.y + Math.sin(T * 2 + it.x) * 0.15; }
        else { it.o.userData.lamp.material.emissiveIntensity = Math.sin(T * 8 + it.x) > 0 ? 3.5 : 0.4; }
        if (near(it.x, it.y, it.z, it.kind === 'gear' ? 1.4 : 1.5)) {
          it.alive = false; ms.got++; it.b.visible = false; pl.cheer = 0.8;
          if (it.kind === 'gear') { o.visible = false; audio.play('star'); this.say(`⚙️ Zahnrad geschnappt! ${ms.got}/${ms.need}`, 1.6, 99); }
          else { it.o.userData.lamp.material.color.setHex(0x22dd55); it.o.userData.lamp.material.emissive.setHex(0x22dd55); audio.play('key'); this.say(`📡 Störsender aus! ${ms.got}/${ms.need}`, 1.6, 99); }
          this.popFx(it.x, it.y + 0.5, it.z, it.kind === 'gear' ? 0xffd23f : 0x22dd55);
        }
      }
    }
    // Gegner
    for (const f of ms.foes) {
      const o = f.o;
      if (f.kind === 'frog') {
        if (f.hop > 0) {
          f.vy -= 20 * dt; f.x += f.vx * dt; f.z += f.vz * dt; f.y += f.vy * dt;
          const g = this.floorAt(f.x, f.z, f.y + 0.5);
          if (this.blocked(f.x, f.z, 0.5, f.y)) { f.x -= f.vx * dt; f.z -= f.vz * dt; f.vx = -f.vx * 0.3; f.vz = -f.vz * 0.3; }
          if (f.y <= g && f.vy < 0) { f.y = g; f.hop = 0; f.wait = 0.8 + Math.random() * 1.2; audio.play('boing', 0.3, true); }
          o.scale.set(0.9, 1.15, 0.9);
        } else {
          f.wait -= dt; o.scale.set(1.1, 0.85 + Math.max(0, 0.4 - f.wait) * 0.3, 1.1);
          if (f.wait <= 0) {
            const dp = Math.hypot(pl.x - f.x, pl.z - f.z);
            let tx, tz;
            if (dp < 14) { tx = pl.x; tz = pl.z; } else { const a = Math.random() * 6.28; tx = f.hx + Math.cos(a) * 10; tz = f.hz + Math.sin(a) * 10; }
            const dx = tx - f.x, dz = tz - f.z, l = Math.hypot(dx, dz) || 1, step = Math.min(5, l);
            f.vx = dx / l * step / 0.9; f.vz = dz / l * step / 0.9; f.vy = 9; f.hop = 1; o.rotation.y = Math.atan2(dx, dz);
          }
        }
        o.position.set(f.x, f.y, f.z);
        if (Math.hypot(pl.x - f.x, pl.z - f.z) < 1.1 && Math.abs(pl.y - f.y) < 1.2) {
          if (pl.vy < -2 && pl.y > f.y + 0.6) { pl.vy = 9; audio.play('boing'); this.say('Boing! Auf den Hüpffrosch gesprungen!', 1.5, 2); }
          else this.hurtPlayer(f.x, f.z, '🐸 Ein Hüpffrosch hat dich umgeschubst!');
        }
      } else if (f.kind === 'wasp') {
        f.a += dt * 0.9;
        const dp = Math.hypot(pl.x - f.x, pl.z - f.z);
        let tx = f.cx + Math.cos(f.a) * f.R, tz = f.cz + Math.sin(f.a) * f.R, ty = f.cy + Math.sin(f.a * 2) * 0.8;
        if (dp < 9 && Math.abs(pl.y - f.y) < 6) { tx = pl.x; tz = pl.z; ty = pl.y + 1; }
        const k = Math.min(1, dt * (dp < 9 ? 1.6 : 2));
        const ox = f.x; f.x += (tx - f.x) * k; f.z += (tz - f.z) * k; f.y += (ty - f.y) * k;
        o.position.set(f.x, f.y, f.z); o.rotation.y = Math.atan2(f.x - ox || 0.001, 0.001) * 0 + Math.atan2(tx - f.x, tz - f.z);
        o.userData.wings.forEach((w, i) => { w.rotation.z = Math.sin(T * 60) * 0.6 * (i ? 1 : -1); });
        if (Math.hypot(pl.x - f.x, pl.z - f.z) < 1.0 && Math.abs(pl.y + 0.8 - f.y) < 1.1) this.hurtPlayer(f.x, f.z, '🐝 Eine Robo-Wespe hat gestochen!');
      }
    }
    if (ms.boss) this.updateBoss(dt);
    if (ms.baron) this.updateBaron(dt);
    // Stampfwellen
    for (const w of ms.waves) {
      w.r += dt * 9; w.o.scale.set(w.r, 1, w.r); w.o.material.opacity = Math.max(0, 0.8 - w.r / 22);
      const d = Math.hypot(pl.x - w.x, pl.z - w.z);
      if (!w.hit && Math.abs(d - w.r) < 0.9 && pl.y - this.floorAt(pl.x, pl.z, pl.y + 0.5) < 0.4) { w.hit = true; this.hurtPlayer(w.x, w.z, '💥 Von der Stampfwelle erwischt – spring drüber!'); }
    }
    ms.waves = ms.waves.filter((w) => { if (w.r > 20) { ms.group.remove(w.o); return false; } return true; });
    if (this.fx) this.updateFx(dt);
    if (ms.got >= ms.need) this.endMission(true);
  },

  updateBoss(dt) {
    const ms = this.ms, b = ms.boss, o = b.o, pl = this.player, ud = o.userData, T = this.t;
    b.st -= dt;
    const dx = pl.x - b.x, dz = pl.z - b.z, dp = Math.hypot(dx, dz);
    const move = (sp) => {
      const nx = b.x + Math.sin(b.face) * sp * dt, nz = b.z + Math.cos(b.face) * sp * dt;
      if (this.blocked(nx, nz, 1.4) || Math.hypot(nx - b.home.x, nz - b.home.z) > 70) return false;
      b.x = nx; b.z = nz; return true;
    };
    const turnTo = (k) => { let d = Math.atan2(dx, dz) - b.face; while (d > Math.PI) d -= 6.283; while (d < -Math.PI) d += 6.283; b.face += d * Math.min(1, dt * k); };
    let walk = 0;
    if (b.state === 'walk') {
      turnTo(2.5); if (dp > 4) { move(1.6 + b.phase * 0.6); walk = 1; }
      if (b.phase >= 2) { b.stompT -= dt; if (b.stompT <= 0) { b.state = 'stomp'; b.st = 0.9; } }
      if (b.st <= 0 && dp < 22) { b.state = 'wind'; b.st = 1.0 - b.phase * 0.15; audio.play('boss_roar', 0.7); }
    } else if (b.state === 'wind') {
      turnTo(6); ud.eyes.forEach((e) => { e.material.color.setHex(0xff3020); e.material.emissive.setHex(0xff3020); });
      if (b.st <= 0) { b.state = 'charge'; b.st = 1.6; }
    } else if (b.state === 'charge') {
      walk = 2;
      if (!move(12 + b.phase * 2) || b.st <= 0) { b.state = 'stun'; b.st = 3.4; audio.play('hit'); this.say('💫 Robo-Rumpel ist benommen – schnell zum leuchtenden Kern am Rücken!', 2, 3); }
      if (dp < 2.4) this.hurtPlayer(b.x, b.z, '🤖 Robo-Rumpel hat dich umgerannt!');
    } else if (b.state === 'stun') {
      ud.stars.visible = true; ud.stars.rotation.y += dt * 4;
      ud.core.material.emissiveIntensity = 1.5 + Math.sin(T * 10) * 1.2;
      // Treffer: am Kern (Rückseite) oder von oben
      const cx = b.x - Math.sin(b.face) * 1.1, cz = b.z - Math.cos(b.face) * 1.1;
      if (Math.hypot(pl.x - cx, pl.z - cz) < 1.5 || (dp < 2 && pl.y > H(b.x, b.z) + 3)) {
        b.hp--; ms.got++; audio.play('boss_hit'); pl.cheer = 1; this.popFx(cx, H(b.x, b.z) + 2.7, cz, 0xffd23f);
        pl.pushX = Math.sin(b.face + Math.PI) * 10; pl.pushZ = Math.cos(b.face + Math.PI) * 10;
        if (b.hp > 0) { b.phase++; this.say(b.phase === 2 ? '💥 Treffer! Jetzt stampft er – spring über die Wellen!' : '💥 Noch ein Treffer! Er wird schneller …', 2.5, 3); }
        b.state = 'walk'; b.st = 3; b.stompT = 4;
      }
      if (b.st <= 0) { b.state = 'walk'; b.st = 3; }
    } else if (b.state === 'stomp') {
      if (b.st <= 0) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
        ring.rotation.x = -Math.PI / 2; ring.position.set(b.x, H(b.x, b.z) + 0.25, b.z); ms.group.add(ring);
        ms.waves.push({ o: ring, x: b.x, z: b.z, r: 1 });
        audio.play('thunder', 0.5); b.state = 'walk'; b.stompT = 6 - b.phase; b.st = Math.max(b.st, 1.5);
      }
    }
    if (b.state !== 'stun') { ud.stars.visible = false; ud.core.material.emissiveIntensity = 0.3; }
    if (b.state !== 'wind' && b.state !== 'charge') ud.eyes.forEach((e) => { e.material.color.setHex(0x40c8ff); e.material.emissive.setHex(0x40c8ff); });
    const sw = walk ? Math.sin(T * (walk === 2 ? 14 : 6)) * (walk === 2 ? 0.7 : 0.4) : 0;
    ud.legs[0].rotation.x = sw; ud.legs[1].rotation.x = -sw; ud.arms[0].rotation.x = -sw; ud.arms[1].rotation.x = sw;
    const hop = b.state === 'stomp' ? Math.max(0, Math.sin((0.9 - b.st) / 0.9 * Math.PI)) * 1.2 : 0;
    o.position.set(b.x, H(b.x, b.z) + 0.15 + hop, b.z); o.rotation.y = b.face;
    o.rotation.z = b.state === 'stun' ? Math.sin(T * 5) * 0.08 : 0;
  },

  updateBaron(dt) {
    const ms = this.ms, b = ms.baron, o = b.o, pl = this.player, ud = o.userData;
    b.a += dt * b.speed; b.cool = Math.max(0, b.cool - dt);
    const x = b.cx + Math.cos(b.a) * b.R, z = b.cz + Math.sin(b.a) * b.R * 0.8, y = H(b.cx, b.cz) + b.alt + Math.sin(b.a * 3) * 8;
    const nx = b.cx + Math.cos(b.a + 0.01) * b.R, nz = b.cz + Math.sin(b.a + 0.01) * b.R * 0.8;
    o.position.set(x, y, z); o.rotation.y = Math.atan2(nx - x, nz - z);
    ud.props.forEach((p) => { p.rotation.z += dt * 18; });
    ud.cloud.rotation.y += dt * 0.2;
    if (b.cool > 0) ud.hull.material.emissive.setHex(Math.sin(this.t * 30) > 0 ? 0x802020 : 0x000000); else ud.hull.material.emissive.setHex(0x000000);
    const d = Math.hypot(pl.x - x, pl.y - y, pl.z - z);
    if (d < 7.5 && b.cool <= 0 && this.riding?.type === 'plane') {
      b.hp--; ms.got++; b.cool = 3; audio.play('boss_hit'); this.popFx(x, y, z, 0xc080ff, 3);
      b.speed *= 1.35; b.alt += 15; b.R += 15;
      this.say(b.hp > 0 ? `💥 Volltreffer! Der Brummbaron flieht höher – noch ${b.hp}!` : '💥 Der Brummbaron trudelt davon!', 2.5, 9);
    }
    // Hinweis-Pfeil-Distanz für die Anzeige
    ms.targetDist = d;
  },

  /** kleine Funkenwolke an einem Fang-/Trefferpunkt */
  popFx(x, y, z, color, s = 1) {
    const n = 40, pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) { pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; const a = Math.random() * 6.28, u = Math.random() * 2 - 1, sp = (3 + Math.random() * 4) * s; vel.push([Math.cos(a) * Math.sqrt(1 - u * u) * sp, u * sp + 2, Math.sin(a) * Math.sqrt(1 - u * u) * sp]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.25 * s, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.scene.add(m); (this.fx = this.fx || []).push({ m, vel, t: 0.9 });
  },
  updateFx(dt) {
    for (const f of this.fx) {
      f.t -= dt; const p = f.m.geometry.attributes.position;
      f.vel.forEach((v, i) => { v[1] -= 9 * dt; p.array[i * 3] += v[0] * dt; p.array[i * 3 + 1] += v[1] * dt; p.array[i * 3 + 2] += v[2] * dt; });
      p.needsUpdate = true; f.m.material.opacity = Math.max(0, f.t / 0.9);
    }
    this.fx = this.fx.filter((f) => { if (f.t <= 0) { this.scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); return false; } return true; });
  },

  endMission(win, aborted = false) {
    const ms = this.ms; if (!ms) return;
    const used = ms.M.time - ms.t;
    if (win) {
      const stars = used <= ms.M.par ? 3 : used <= ms.M.par * 1.6 ? 2 : 1;
      let all = false, best = used, prevStars = 0;
      store.update((d) => {
        d.cityMissions = d.cityMissions || {};
        const o = d.cityMissions[ms.M.id] || {};
        prevStars = o.stars || 0; best = Math.min(o.best || Infinity, used);
        d.cityMissions[ms.M.id] = { done: true, stars: Math.max(stars, o.stars || 0), best: Math.round(best) };
        all = MISSIONS.every((m) => d.cityMissions[m.id]?.done);
        if (all && !d.cityChief) { d.cityChief = true; d._newChief = true; }
      });
      audio.play('fanfare');
      this.player.cheer = 2;
      this.msUI = { view: 'result', i: ms.i, win: true, stars, used, best, newBest: stars > prevStars };
      const d = store.get();
      if (d._newChief) { store.update((x) => { delete x._newChief; }); this.msUI.chief = true; this.startFireworks(20); }
    } else if (!aborted) {
      audio.play('hurt');
      this.msUI = { view: 'result', i: ms.i, win: false, got: ms.got, need: ms.need };
    }
    this.clearMission();
    if (aborted) this.say('Mission abgebrochen.', 2, 99);
  },

  clearMission() {
    const ms = this.ms; if (!ms) return;
    this.scene.remove(ms.group);
    ms.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    this.ms = null; this.missionMusic = false;
  },

  /** Ziele als Punkte auf der Minikarte (im bereits verschobenen Kartenausschnitt) */
  drawMissionMini(g, m, pl) {
    const ms = this.ms; if (!ms) return;
    const dot = (x, z, c, r = 3.5) => { g.fillStyle = c; g.strokeStyle = '#fff'; g.lineWidth = 1; g.beginPath(); g.arc((x - pl.x) * m.S, (z - pl.z) * m.S, r, 0, 7); g.fill(); g.stroke(); };
    for (const it of ms.items) if (it.alive) dot(it.x, it.z, it.kind === 'spider' ? '#9aa4ad' : it.kind === 'gear' ? '#ffd23f' : '#ff4a3a');
    if (ms.boss) dot(ms.boss.x, ms.boss.z, '#e8742a', 5);
    if (ms.baron) dot(ms.baron.o.position.x, ms.baron.o.position.z, '#b060e0', 5);
  },

  /** Missions-Knopf, Anzeige während der Mission und die Fenster (Liste, Auftrag, Ergebnis) */
  drawMissions(g, W, H2, F) {
    const ms = this.ms, done = this.missionSave();
    const rr = (x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
    const button = (key, x, y, w, h, c, text, tc = '#fff', fs = 16) => { rr(x - w / 2, y - h / 2, w, h, h / 2, c); g.fillStyle = tc; g.font = F(fs, 800); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y + 1); this.btn[key] = { x, y, w, h, r: h / 2 }; };
    if (!this.msUI) {
      for (const k of Object.keys(this.btn)) if (k.startsWith('ms:')) delete this.btn[k];
      if (ms && ms.running) {
        const w = Math.min(330, W - 420), x = W / 2;
        rr(x - w / 2, 12, w, 44, 14, 'rgba(120,20,30,0.78)');
        g.fillStyle = '#fff'; g.font = F(15, 800); g.textAlign = 'center'; g.textBaseline = 'middle';
        const mm = Math.floor(ms.t / 60), ss = String(Math.floor(ms.t % 60)).padStart(2, '0');
        g.fillText(`${ms.M.icon} ${ms.label} ${ms.got}/${ms.need}   ⏱️ ${mm}:${ss}`, x - 14, 34);
        if (ms.t < 30 && Math.sin(this.t * 8) > 0) { g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.beginPath(); g.roundRect(x - w / 2, 12, w, 44, 14); g.stroke(); }
        button('ms:abort', x + w / 2 - 22, 34, 32, 32, 'rgba(255,255,255,0.25)', '✖', '#fff', 15);
        if (ms.baron && this.riding?.type !== 'plane') { g.font = F(13, 700); g.fillStyle = '#ffd23f'; g.fillText('Steig ins Flugzeug ✈️', x, 70); }
        else if (ms.baron) { g.font = F(13, 700); g.fillStyle = '#ffd23f'; g.fillText(`Brummbaron: ${Math.round(ms.targetDist || 0)} m`, x, 70); }
      } else {
        const any = MISSIONS.some((m, i) => this.missionUnlocked(i) && !done[m.id]?.done);
        button('ms:open', 340, 34, 64, 40, any && Math.sin(this.t * 4) > -0.3 ? 'rgba(232,69,56,0.92)' : 'rgba(20,28,40,0.62)', '🎯 ' + MISSIONS.filter((m) => done[m.id]?.done).length + '/5', '#fff', 15);
      }
      return;
    }
    // Fenster: alle anderen Knöpfe aus
    for (const k of Object.keys(this.btn)) delete this.btn[k];
    g.fillStyle = 'rgba(10,16,26,0.78)'; g.fillRect(0, 0, W, H2);
    const ui = this.msUI, bw = Math.min(560, W - 30), x0 = W / 2;
    g.textBaseline = 'middle';
    if (ui.view === 'list') {
      const rh = Math.min(76, (H2 - 150) / 5), y0 = Math.max(70, H2 / 2 - rh * 2.5 - 10);
      g.fillStyle = '#ffd23f'; g.font = F(24, 900); g.textAlign = 'center'; g.fillText('🎯 Missionen der Pfoten-Patrouille', x0, y0 - 36);
      MISSIONS.forEach((M, i) => {
        const y = y0 + i * rh, open = this.missionUnlocked(i), d = done[M.id];
        rr(x0 - bw / 2, y, bw, rh - 8, 14, open ? 'rgba(255,255,255,0.94)' : 'rgba(255,255,255,0.35)');
        g.textAlign = 'left'; g.fillStyle = '#16202c'; g.font = F(26); g.fillText(open ? M.icon : '🔒', x0 - bw / 2 + 14, y + (rh - 8) / 2);
        g.font = F(17, 800); g.fillText(`${i + 1}. ${M.title}`, x0 - bw / 2 + 56, y + (rh - 8) / 2 - 10);
        g.font = F(13, 600); g.fillStyle = '#44505c';
        g.fillText(open ? `📍 ${M.where}` + (d?.best ? ` · Bestzeit ${Math.floor(d.best / 60)}:${String(d.best % 60).padStart(2, '0')}` : '') : `Braucht ${M.paws} 🐾 (du hast ${this.found.size})${i ? ' + Mission ' + i : ''}`, x0 - bw / 2 + 56, y + (rh - 8) / 2 + 12);
        g.textAlign = 'right'; g.font = F(18); g.fillStyle = '#e0a800';
        g.fillText(d?.done ? '★'.repeat(d.stars) + '☆'.repeat(3 - d.stars) : '', x0 + bw / 2 - 14, y + (rh - 8) / 2);
        this.btn['ms:pick:' + i] = { x: x0, y: y + (rh - 8) / 2, w: bw, h: rh - 8, r: 30 };
      });
      const yb = y0 + 5 * rh + 20;
      if (store.get().cityChief) { g.fillStyle = '#ffd23f'; g.font = F(14, 800); g.textAlign = 'center'; g.fillText('🏅 Patrouillen-Chef! Goldene Leuchtstreifen freigeschaltet.', x0, yb); }
      button('ms:close', x0, yb + 34, 150, 38, 'rgba(232,69,56,0.95)', 'Schließen');
    } else if (ui.view === 'brief') {
      const M = MISSIONS[ui.i], bh = 300, y0 = Math.max(30, H2 / 2 - bh / 2);
      rr(x0 - bw / 2, y0, bw, bh, 18, 'rgba(255,255,255,0.96)');
      g.textAlign = 'center'; g.fillStyle = '#16202c'; g.font = F(22, 900); g.fillText(`${M.icon} ${M.title}`, x0, y0 + 32);
      g.font = F(13, 700); g.fillStyle = '#1f5fa8'; g.fillText(`📍 ${M.where} · ⏱️ ${Math.round(M.time / 60)} Minuten · nach dem Level aus dem Comic-Buch`, x0, y0 + 58);
      g.textAlign = 'left'; g.fillStyle = '#26323e'; g.font = F(15, 600);
      let y = y0 + 90;
      for (const l of wrapText(g, 'Kommissarin Klecks: ' + M.intro, bw - 40)) { g.fillText(l, x0 - bw / 2 + 20, y); y += 21; }
      y += 8; g.font = F(15, 800); g.fillStyle = '#b02a20';
      for (const l of wrapText(g, '🎯 ' + M.goal, bw - 40)) { g.fillText(l, x0 - bw / 2 + 20, y); y += 21; }
      button('ms:go', x0 + 80, y0 + bh - 34, 170, 42, 'rgba(46,160,60,0.95)', 'Los geht’s! ▶', '#fff', 17);
      button('ms:back', x0 - 100, y0 + bh - 34, 130, 42, 'rgba(120,130,140,0.95)', 'Zurück');
    } else if (ui.view === 'result') {
      const M = MISSIONS[ui.i], bh = ui.chief ? 270 : 230, y0 = Math.max(30, H2 / 2 - bh / 2);
      rr(x0 - bw / 2, y0, bw, bh, 18, 'rgba(255,255,255,0.96)');
      g.textAlign = 'center';
      if (ui.win) {
        g.fillStyle = '#1b7f3a'; g.font = F(24, 900); g.fillText(`Mission geschafft! ${M.icon}`, x0, y0 + 36);
        g.font = F(40); g.fillStyle = '#e0a800'; g.fillText('★'.repeat(ui.stars) + '☆'.repeat(3 - ui.stars), x0, y0 + 86);
        g.font = F(15, 700); g.fillStyle = '#26323e';
        const t = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
        g.fillText(`Zeit ${t(ui.used)} · Bestzeit ${t(ui.best)} · 3 Sterne unter ${t(M.par)}`, x0, y0 + 126);
        if (ui.chief) { g.fillStyle = '#b07800'; g.font = F(16, 900); g.fillText('🏅 Alle 5 Missionen! Du bist Patrouillen-Chef!', x0, y0 + 156); g.font = F(13, 700); g.fillText('Freigeschaltet: goldene Leuchtstreifen in „Figuren anpassen“', x0, y0 + 178); }
        const nxt = ui.i + 1 < MISSIONS.length;
        if (nxt && this.missionUnlocked(ui.i + 1)) button('ms:next', x0 + 90, y0 + bh - 34, 170, 42, 'rgba(46,160,60,0.95)', 'Nächste Mission ▶');
        else if (nxt) { g.font = F(13, 700); g.fillStyle = '#44505c'; g.fillText(`Nächste Mission ab ${MISSIONS[ui.i + 1].paws} Pfotenmarken – such weiter!`, x0, y0 + bh - 74); }
        button('ms:close', nxt && this.missionUnlocked(ui.i + 1) ? x0 - 90 : x0, y0 + bh - 34, 150, 42, 'rgba(31,95,168,0.95)', 'Weiter erkunden');
      } else {
        g.fillStyle = '#b02a20'; g.font = F(24, 900); g.fillText('⏱️ Zeit ist um!', x0, y0 + 40);
        g.font = F(16, 700); g.fillStyle = '#26323e'; g.fillText(`Du hast ${ui.got} von ${ui.need} geschafft. Fast!`, x0, y0 + 84);
        g.font = F(14, 600); g.fillText('Tipp: Treffer von Gegnern kosten 5 Sekunden.', x0, y0 + 112);
        button('ms:retry', x0 + 90, y0 + bh - 34, 170, 42, 'rgba(46,160,60,0.95)', 'Nochmal! 🔁');
        button('ms:close', x0 - 90, y0 + bh - 34, 150, 42, 'rgba(120,130,140,0.95)', 'Später');
      }
    }
  },
};

function wrapText(g, text, w) {
  const out = []; let line = '';
  for (const word of text.split(' ')) { const t = line ? line + ' ' + word : word; if (g.measureText(t).width > w && line) { out.push(line); line = word; } else line = t; }
  if (line) out.push(line);
  return out;
}

export function installMissions(cls) { Object.assign(cls.prototype, MissionMixin); }
