// Öffentlicher Verkehr, Taxis und begehbarer Supermarkt für den Stadtmodus.
// Wird als Methoden-Paket in CityMode eingehängt (installTransit), damit city.js übersichtlich bleibt.
import * as THREE from '../three/three.module.js';
import { mergeGeometries } from '../three/BufferGeometryUtils.js';
import * as MAP from './map.js';
import * as B from './buildings.js';
import * as V from './vehicles.js';
import * as T from './transit.js';

let H; // Hilfsfunktionen aus city.js (samplePath, audio)
const { height } = MAP;
const lerp = (a, b, t) => a + (b - a) * t;
const short = (n) => (n || '').replace(/^Klosterneuburg[- ]/, '').replace(/^Klosterneuburg$/, 'Klosterneuburg');

// Linien aus OSM (VOR). Takt im Spiel stark verkürzt (Sekunden statt Minuten), damit man nicht ewig wartet.
const LINE_CFG = [
  { ref: '1', kind: 'stadt', head: 240, color: 0x0e7c3a },
  { ref: '2', kind: 'stadt', head: 240, color: 0x0e7c3a },
  { ref: '3', kind: 'stadt', head: 240, color: 0x0e7c3a },
  { ref: '400', kind: 'regio', head: 240, color: 0x1f5fa8 },
  { ref: '402', kind: 'regio', head: 240, color: 0x1f5fa8 },
  { ref: '403', kind: 'regio', head: 240, color: 0x1f5fa8 },
];
const STOP_NAME_FIX = { 'Klosterneuburg-Kierling Bahnhof': 'Kierling Bahnhof (Niedermarkt)' };
export const TRAIN_HEAD = 75; // Sekunden zwischen zwei Zügen (je Richtung abwechselnd)

function nearestS(path, x, z) {
  let bs = 0, bd = Infinity;
  for (let i = 0; i < path.pts.length; i++) { const d = Math.hypot(path.pts[i][0] - x, path.pts[i][1] - z); if (d < bd) { bd = d; bs = path.len[i]; } }
  return { s: bs, d: bd };
}

export const TransitMixin = {
  // ------------------------------------------------------------------ Busse
  buildTransit() {
    const D = this.data;
    this.buses = []; this.busLines = []; this.stops = [];
    const slow = this.quality === 'schnell' ? 1.6 : 1;
    const clusters = [];
    const stopOf = (st) => {
      const name = STOP_NAME_FIX[st.name] || short(st.name) || 'Haltestelle';
      let c = clusters.find((q) => q.name === name && Math.hypot(q.x - st.x, q.z - st.z) < 70);
      if (!c) { c = { name, x: st.x, z: st.z, pts: [], deps: [], i: clusters.length }; clusters.push(c); }
      return c;
    };
    for (const cfg of LINE_CFG) {
      const dirs = (D.lines || []).filter((l) => l.mode === 'bus' && l.ref === cfg.ref && l.path.length > 1 && l.stops.length >= 2);
      // je Richtung die längste Variante
      const byTo = new Map();
      for (const l of dirs) if (!byTo.has(l.to) || byTo.get(l.to).len < l.len) byTo.set(l.to, l);
      for (const l of [...byTo.values()].sort((a, b) => b.stops.length - a.stops.length).slice(0, 2)) {
        const path = H.samplePath(l.path);
        const stops = [];
        for (const st of l.stops) {
          const { s, d } = nearestS(path, st.x, st.z);
          if (d > 30 || s < 15 || s > path.total - 5) continue;
          const c = stopOf(st), q = path.at(s);
          const side = { x: q.x - q.tz * 1.7, z: q.z + q.tx * 1.7, nx: -q.tz, nz: q.tx, tx: q.tx, tz: q.tz };
          if (!c.pts.some((p) => Math.hypot(p.x - side.x, p.z - side.z) < 8)) c.pts.push(side);
          stops.push({ s, c });
        }
        stops.sort((a, b) => a.s - b.s);
        if (stops.length < 1) continue;
        const line = { ref: cfg.ref, kind: cfg.kind, color: cfg.color, to: short(l.to), path, stops, head: cfg.head * slow, next: 0, pool: [] };
        // gleich zu Beginn schon Busse unterwegs verteilen
        const n = Math.max(1, Math.round(path.total / (8 * line.head)));
        for (let k = 0; k < n; k++) this.spawnBus(line, path.total * (k + 0.3) / (n + 0.3));
        line.next = line.head * 0.5;
        this.busLines.push(line);
        for (const st of stops) st.c.deps.push(line);
      }
    }
    this.stops = clusters.filter((c) => c.pts.length);
    this.buildStopFurniture();
    this.buildBusStation();
  },

  spawnBus(line, s0 = 0) {
    let mesh = line.pool.pop();
    if (!mesh) { mesh = T.bus(line.kind === 'stadt', line.color, `${line.ref}  ${line.to}`); this.scene.add(mesh); }
    mesh.visible = true;
    const bus = { line, mesh, kind: 'bus', s: s0, v: 8, yaw: 0, len: mesh.userData.L, stopI: line.stops.findIndex((st) => st.s > s0 + 2), dwell: 0 };
    if (bus.stopI < 0) bus.stopI = line.stops.length;
    const q = line.path.at(s0); bus.yaw = Math.atan2(q.tx, q.tz);
    this.buses.push(bus);
    return bus;
  },

  busPos(b) {
    const q = b.line.path.at(b.s);
    return { x: q.x - q.tz * 1.7, z: q.z + q.tx * 1.7, tx: q.tx, tz: q.tz };
  },

  updateBuses(dt) {
    const pl = this.player;
    for (const line of this.busLines) { line.next -= dt; if (line.next <= 0) { line.next = line.head; this.spawnBus(line, 0); } }
    for (const b of this.buses) {
      const pos = this.busPos(b), st = b.line.stops[b.stopI];
      let target = 8.5;
      if (b.dwell > 0) {
        b.dwell -= dt; target = 0;
        if (b.dwell <= 0) {
          b.stopI++;
          this.sound?.busDepart(b);
          if (this.aboard?.veh === b) { const n = b.line.stops[b.stopI]; this.say(n ? `🚌 Nächster Halt: ${n.c.name}` : '🚌 Nächster Halt: Endstation', 2.5); }
        }
      } else if (st) {
        const toSt = st.s - b.s;
        if (toSt < 40) target = Math.min(target, Math.max(1.2, toSt * 0.35));
        if (toSt <= 0.8) { b.dwell = 9; b.v = 0; this.sound?.busArrive(b); if (this.aboard?.veh === b) { this.say(`🚏 ${st.c.name} – hier kannst du aussteigen.`, 3); H.audio.play('click'); } }
      }
      const check = (ox, oz, dist, yaw) => {
        const dx = ox - pos.x, dz = oz - pos.z, ahead = dx * pos.tx + dz * pos.tz, side = Math.abs(-dx * pos.tz + dz * pos.tx);
        if (yaw != null && Math.sin(yaw) * pos.tx + Math.cos(yaw) * pos.tz < -0.3 && ahead > b.len / 2 + 2) return; // Gegenverkehr
        if (ahead > 0 && ahead < dist && side < 1.9) target = Math.min(target, Math.max(0, (ahead - b.len / 2 - 2.5) * 1.2));
      };
      if (!this.aboard || this.aboard.veh !== b) check(pl.x, pl.z, 18);
      b.ghost = Math.max(0, (b.ghost || 0) - dt);
      if (b.ghost <= 0) { // Fahrzeuge: nur wenn kein „Knoten“ (sonst nach 5 s langsam durchfädeln)
        for (const v of this.vehicles) if (v.active && v.mesh.visible) check(v.mesh.position.x, v.mesh.position.z, 16, v.yaw);
        for (const o of this.buses) {
          if (o === b) continue;
          // an einer anderen Haltestelle stehende Busse überholen (Busbucht), an derselben Haltestelle anstellen
          if (o.dwell > 0 && o.line.stops[o.stopI]?.c !== b.line.stops[b.stopI]?.c) continue;
          check(o.mesh.position.x, o.mesh.position.z, 18, o.yaw);
        }
        for (const w of this.walkers) if (w.kind === 'walk' && w.active && w.p.root.visible) check(w.p.root.position.x, w.p.root.position.z, 10);
      }
      for (const sg of this.signals || []) if (sg.state !== 'green') { const dx = sg.x - pos.x, dz = sg.z - pos.z, ah = dx * pos.tx + dz * pos.tz; if (ah > 2 && ah < 28 && Math.abs(-dx * pos.tz + dz * pos.tx) < 6) target = Math.min(target, Math.max(0, (ah - b.len / 2 - 2.5) * 0.9)); }
      if (b.dwell <= 0 && target < 0.3 && b.ghost <= 0) { b.stuck = (b.stuck || 0) + dt; if (b.stuck > 3) { b.ghost = 4; b.stuck = 0; } } else b.stuck = 0;
      b.v = lerp(b.v, target, Math.min(1, dt * (target < b.v ? 3 : 0.9)));
      b.s += b.v * dt;
      const q = this.busPos(b);
      const y = MAP.roadHeight(q.x, q.z, true) + 0.18; // im Hohlweg Hundskehle unten durch
      b.mesh.position.set(q.x, y, q.z);
      let yaw = Math.atan2(q.tx, q.tz), d = yaw - b.yaw;
      while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      b.yaw += d * Math.min(1, dt * 4);
      b.mesh.rotation.y = b.yaw;
      const sl = MAP.roadHeight(q.x + q.tx * 4, q.z + q.tz * 4, true) - MAP.roadHeight(q.x - q.tx * 4, q.z - q.tz * 4, true);
      b.mesh.rotation.x = -Math.atan2(sl, 8);
      if (Math.hypot(pl.x - q.x, pl.z - q.z) < 2.4 && pl.bump <= 0 && b.v > 1.5 && this.aboard?.veh !== b) {
        pl.bump = 1; pl.vy = 5; pl.ground = false; pl.pushX = q.tx * 6; pl.pushZ = q.tz * 6;
        H.audio.play('hurt'); this.say('Hoppla! Vorsicht, der Bus!', 2);
      }
      if (b.s >= b.line.path.total - 1) b.done = true;
    }
    for (const b of this.buses) if (b.done) {
      if (this.aboard?.veh === b) this.alight(true);
      b.mesh.visible = false; b.line.pool.push(b.mesh);
    }
    this.buses = this.buses.filter((b) => !b.done);
  },

  // Haltestellen: Mast mit Haltestellenschild (gelber Kreis, grünes H), Name, Wartehäuschen, Abfahrtstafel
  buildStopFurniture() {
    const hTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
      g.fillStyle = '#ffd200'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.strokeStyle = '#1b7f3a'; g.lineWidth = 8; g.stroke();
      g.fillStyle = '#1b7f3a'; g.font = 'bold 84px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 64, 68);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const hMat = new THREE.MeshStandardMaterial({ map: hTex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x6b7378, metalness: 0.6, roughness: 0.4 });
    this.boards = [];
    for (const c of this.stops) {
      c.board = null;
      for (const p of c.pts) {
        // vom Fahrbahnrand nach außen bis zum Gehsteig gehen
        let off = 1.6;
        while (off < 8 && this.roadAt(p.x + p.nx * off, p.z + p.nz * off, -1.5)) off += 0.5;
        const x = p.x + p.nx * (off + 0.6), z = p.z + p.nz * (off + 0.6), y = height(x, z);
        p.wx = x; p.wz = z;
        const yaw = Math.atan2(-p.nx, -p.nz); // Front Richtung Straße
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.9, 6), poleMat); pole.position.set(x + p.tx * 2.6, y + 1.45, z + p.tz * 2.6);
        const sign = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), hMat); sign.position.set(0, 1.2, 0); sign.rotation.y = yaw + Math.PI / 2; pole.add(sign);
        const nm = this.signMesh(c.name, 1.6, 0.26, '#ffffff', '#1b3a2a'); nm.position.set(0, 0.75, 0); nm.rotation.y = yaw + Math.PI / 2; pole.add(nm);
        this.scene.add(pole);
        this.addCircle(pole.position.x, pole.position.z, 0.12, y + 3);
        const sx = x + p.nx * 0.9, sz = z + p.nz * 0.9;
        if (!this.blocked(sx, sz, 1.9) && !this.blocked(sx - p.tx * 1.8, sz - p.tz * 1.8, 0.4) && !this.blocked(sx + p.tx * 1.8, sz + p.tz * 1.8, 0.4)) {
          const sh = T.shelter(); sh.position.set(sx, height(sx, sz), sz); sh.rotation.y = yaw; this.scene.add(sh);
          const bx = sx - Math.sin(yaw) * 0.7, bz = sz - Math.cos(yaw) * 0.7;
          this.addBox(bx, bz, 1.8, 0.08, yaw, height(sx, sz) + 2.5);
          for (const k of [-1, 1]) this.addBox(sx + Math.cos(yaw) * 1.75 * k, sz - Math.sin(yaw) * 1.75 * k, 0.08, 0.7, yaw, height(sx, sz) + 2.5);
        }
        if (!c.board && this.boards.length < 14) {
          const bd = T.departureBoard(); const bx = x - p.tx * 3, bz = z - p.tz * 3;
          if (!this.blocked(bx, bz, 0.5)) { bd.position.set(bx, height(bx, bz), bz); bd.rotation.y = yaw + Math.PI; this.scene.add(bd); c.board = bd; this.boards.push(c); this.addCircle(bx, bz, 0.12, height(bx, bz) + 3.3); }
        }
      }
    }
  },

  // Busbahnhof Niedermarkt (Bahnhof Kierling): Bussteig-Schilder, Taxistandplatz mit wartenden Taxis
  buildBusStation() {
    const nm = this.stops.find((c) => c.name.startsWith('Kierling Bahnhof'));
    if (nm) {
      const t = this.signMesh('Busbahnhof Kierling Bahnhof · Niedermarkt', 5.2, 0.5, '#1b7f3a', '#ffffff');
      const p = nm.pts[0]; t.position.set(p.wx - p.tx * 6, height(p.wx, p.wz) + 3.1, p.wz - p.tz * 6); t.rotation.y = Math.atan2(-p.nx, -p.nz) + Math.PI; this.scene.add(t);
      nm.pts.forEach((q, i) => { const s = this.signMesh(`Bussteig ${'ABCDEF'[i] || i + 1}`, 1.5, 0.32, '#ffffff', '#1b3a2a'); s.position.set(q.wx + q.tx * 2.6, height(q.wx, q.wz) + 3.2, q.wz + q.tz * 2.6); s.rotation.y = Math.atan2(-q.nx, -q.nz) + Math.PI; this.scene.add(s); });
    }
    // Taxistandplatz (OSM amenity=taxi „Niedermarkt“)
    const tx0 = (this.data.pois || []).find((q) => q.k === 'taxi') || { x: -12, z: -254 };
    let best = null, bd = Infinity;
    for (const e of this.drive.edges) for (let s = 0; s < e.path.total; s += 2) { const q = e.path.at(s), d = Math.hypot(q.x - tx0.x, q.z - tx0.z); if (d < bd) { bd = d; best = { e, s, q }; } }
    this.taxis = [];
    if (best) {
      const { e } = best;
      for (let k = 0; k < 3; k++) {
        const s = Math.max(3, Math.min(e.path.total - 3, best.s + (k - 1) * 5.6)), q = e.path.at(s), off = Math.max(2.2, e.w / 2 + 0.2);
        const x = q.x - q.tz * off, z = q.z + q.tx * off, yaw = Math.atan2(q.tx, q.tz);
        const m = V.car(k, 'taxi'), sgn = T.taxiSign(); sgn.position.set(0, 1.62, -0.2); m.add(sgn);
        m.position.set(x, MAP.roadHeight(x, z, false) + 0.18, z); m.rotation.y = yaw; this.scene.add(m);
        this.addBox(x, z, 0.95, 2.3, yaw, m.position.y + 1.6);
        this.taxis.push({ mesh: m, x, z, nx: -q.tz, nz: q.tx });
      }
      const q = best.q, s = this.signMesh('TAXI', 1.2, 0.4, '#ffd400', '#111111');
      const off = Math.max(2.2, best.e.w / 2 + 0.2) + 2.2, sx = q.x - q.tz * off, sz = q.z + q.tx * off;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.8, 6), new THREE.MeshStandardMaterial({ color: 0x6b7378 }));
      pole.position.set(sx, height(sx, sz) + 1.4, sz); s.position.y = 1.2; s.rotation.y = Math.atan2(q.tx, q.tz) + Math.PI / 2; pole.add(s); this.scene.add(pole);
      this.taxiStand = { x: sx, z: sz };
    }
  },

  stopNear(r = 7) {
    const pl = this.player;
    for (const c of this.stops) for (const p of c.pts) if (p.wx != null && Math.hypot(pl.x - p.wx, pl.z - p.wz) < r) return { c, p };
    return null;
  },

  /** Fahrzeug, in das man gerade einsteigen kann (Bus hält an dieser Haltestelle bzw. Zug steht am Bahnhof) */
  boardable() {
    const pl = this.player;
    for (const b of this.buses) if (b.dwell > 0.6 && Math.hypot(b.mesh.position.x - pl.x, b.mesh.position.z - pl.z) < 9) return { veh: b, type: 'bus' };
    const t = this.trainState;
    if (t && t.stopped > 1 && this.trainCars) for (const c of this.trainCars) if (c.visible && Math.hypot(c.position.x - pl.x, c.position.z - pl.z) < 17) return { veh: t, type: 'train' };
    return null;
  },

  board(o) {
    if (this.riding) this.toggleRide();
    this.aboard = o;
    this.hero.root.visible = false;
    H.audio.play('boing', 0.5);
    if (o.type === 'bus') {
      const b = o.veh, n = b.line.stops[b.stopI + 1];
      this.say(`🚌 Eingestiegen: Linie ${b.line.ref} Richtung ${b.line.to}.${n ? ` Nächster Halt: ${n.c.name}.` : ''} Bei jedem Halt kannst du aussteigen.`, 4);
    } else this.say(`🚆 Eingestiegen in die S40 Richtung ${this.trainState.dir < 0 ? 'Klosterneuburg-Weidling · Wien' : 'Kritzendorf · Tulln'}. Gute Fahrt!`, 4);
  },

  alight(forced = false) {
    const o = this.aboard; if (!o) return;
    const pl = this.player;
    let x = pl.x, z = pl.z;
    if (o.type === 'bus') {
      const q = this.busPos(o.veh);
      let near = null, nd = 25;
      for (const c of this.stops) for (const p of c.pts) if (p.wx != null) { const d = Math.hypot(p.wx - q.x, p.wz - q.z); if (d < nd) { nd = d; near = p; } }
      if (near && !this.blocked(near.wx, near.wz, 0.4)) { x = near.wx; z = near.wz; }
      else for (const off of [3, 4, 5, 6, 7, 8]) { x = q.x - q.tz * off; z = q.z + q.tx * off; if (!this.blocked(x, z, 0.4) && !this.roadAt(x, z, -1)) break; }
    } else {
      const st = this.stationPlatform || { x: pl.x, z: pl.z };
      x = st.x; z = st.z;
    }
    pl.x = x; pl.z = z; pl.y = height(x, z) + 0.3; pl.vy = 0; pl.speed = 0;
    this.aboard = null;
    this.hero.root.visible = true;
    H.audio.play('click');
    this.say(forced ? 'Endstation – bitte alle aussteigen!' : 'Ausgestiegen. Viel Spaß beim Erkunden!', 2.2);
  },

  canAlight() {
    const o = this.aboard; if (!o) return false;
    if (o.type === 'bus') return o.veh.dwell > 0.3;
    return this.trainState.stopped > 0.5;
  },

  pressTransit() {
    if (this.aboard) { if (this.canAlight()) this.alight(); else this.say('Bitte warte, bis das Fahrzeug an der nächsten Haltestelle hält.', 2); return; }
    const o = this.boardable();
    if (o) this.board(o);
  },

  updateAboard(dt) {
    const o = this.aboard, pl = this.player;
    let x, y, z, yaw;
    if (o.type === 'bus') { const m = o.veh.mesh; x = m.position.x; z = m.position.z; y = m.position.y + 1.2; yaw = o.veh.yaw; }
    else { const c = this.trainCars[1] || this.trainCars[0]; x = c.position.x; z = c.position.z; y = c.position.y + 3.2; yaw = c.rotation.y + Math.PI / 2; }
    pl.x = x; pl.z = z; pl.y = y - 1.2; pl.face = yaw;
    this.hero.root.visible = false;
    const lookY = y;
    let d = (yaw + Math.PI * 0.75) - this.camYaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    if (!this.input.look && (this.lookT || 0) <= 0) this.camYaw += d * Math.min(1, dt * 0.8);
    this.lookT = Math.max(0, (this.lookT || 0) - dt);
    const dist = o.type === 'bus' ? 13 : 24, cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
    const cx = x + Math.sin(this.camYaw) * dist * cp, cz = z + Math.cos(this.camYaw) * dist * cp;
    const cy = Math.max(lookY + dist * sp, height(cx, cz) + 1.5);
    this.camera.position.lerp(new THREE.Vector3(cx, cy, cz), Math.min(1, dt * 5));
    this.camera.lookAt(x, lookY, z);
    this.heroLight.intensity = 0;
    this.checkPlaces();
  },

  updateBoards(dt) {
    this.boardT = (this.boardT || 0) - dt;
    if (this.boardT > 0) return;
    this.boardT = 1;
    const pl = this.player;
    for (const c of this.boards || []) {
      if (Math.hypot(c.board.position.x - pl.x, c.board.position.z - pl.z) > 45) continue;
      const rows = [];
      for (const line of c.deps) {
        const st = line.stops.find((q) => q.c === c); if (!st) continue;
        let best = Infinity;
        for (const b of this.buses) if (b.line === line && b.s <= st.s + 1) { const t = (st.s - b.s) / 7 + (b.dwell > 0 ? b.dwell : 0); if (t < best) best = t; }
        if (!isFinite(best)) best = line.next + st.s / 7;
        rows.push([line.ref, line.to, best < 12 ? 'jetzt' : `${Math.round(best)} s`, best]);
      }
      rows.sort((a, b) => a[3] - b[3]);
      c.board.userData.draw(rows, c.name);
    }
    if (this.trainBoard && Math.hypot(this.trainBoard.position.x - pl.x, this.trainBoard.position.z - pl.z) < 60) {
      const t = this.trainState, rows = [];
      const nextIn = t.wait > 0 ? t.wait + 25 : t.stopped > 0 ? 0 : 20;
      const nowDir = t.dir < 0 ? 'Weidling · Wien FJB' : 'Kritzendorf · Tulln';
      const othDir = t.dir < 0 ? 'Kritzendorf · Tulln' : 'Weidling · Wien FJB';
      rows.push(['S40', nowDir, t.stopped > 0 ? 'steht' : t.wait > 0 ? `${Math.round(nextIn)} s` : (t.passed ? 'fort' : `${Math.round(nextIn)} s`)]);
      rows.push(['S40', othDir, `${Math.round(nextIn + TRAIN_HEAD + 40)} s`]);
      this.trainBoard.userData.draw(rows, 'Bahnhof Klosterneuburg-Kierling');
    }
  },

  // ------------------------------------------------------------------ Zug (S40, Doppelstock)
  buildTrainSet() {
    const T0 = T.dostoTrain(4, 'S40');
    this.trainCars = T0.cars; this.trainCarLen = T0.carLen;
    for (const c of this.trainCars) { c.visible = false; this.scene.add(c); }
    this.trainState = { s: 0, dir: -1, wait: 6, stopped: 0, v: 0 };
    if (this.stationS != null && this.trainPath) {
      const q = this.trainPath.at(this.stationS);
      // Bahnsteig auf der Stadtseite des Gleises
      let side = 1; const nx = -q.tz, nz = q.tx;
      const st = (this.data.pois || []).find((p) => p.k === 'station');
      if (st && ((st.x - q.x) * nx + (st.z - q.z) * nz) < 0) side = -1;
      const px = q.x + nx * side * 4.2, pz = q.z + nz * side * 4.2;
      this.stationPlatform = { x: q.x + nx * side * 4.6, z: q.z + nz * side * 4.6 };
      const yaw = Math.atan2(q.tx, q.tz), y = height(px, pz);
      const plat = new THREE.Mesh(new THREE.BoxGeometry(3, 0.55, 90), new THREE.MeshStandardMaterial({ color: 0xa8a39a, roughness: 0.95 }));
      plat.position.set(px, y + 0.27, pz); plat.rotation.y = yaw; plat.receiveShadow = true; this.scene.add(plat);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 90), new THREE.MeshStandardMaterial({ color: 0xf2f2f2 })); edge.position.set(-side * 1.1, 0.29, 0); plat.add(edge);
      const roofM = new THREE.MeshStandardMaterial({ color: 0x5d6770, metalness: 0.4, roughness: 0.5 });
      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.15, 30), roofM); roof.position.set(0, 3.4, 0); plat.add(roof);
      for (const k of [-12, 0, 12]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.1, 8), roofM); p.position.set(side * 1.0, 1.85, k); plat.add(p); }
      const nmS = this.signMesh('Klosterneuburg-Kierling', 3.6, 0.45, '#1f5fa8', '#ffffff'); nmS.position.set(side * 1.0, 2.9, 16); nmS.rotation.y = Math.PI / 2; plat.add(nmS);
      const bd = T.departureBoard(); bd.position.set(px + q.tx * 6, y + 0.5, pz + q.tz * 6); bd.rotation.y = yaw + Math.PI / 2 * side; this.scene.add(bd); this.trainBoard = bd;
    }
  },

  /** Takt: Zug kommt vom Kartenrand, hält 25 s in Kierling, fährt weiter. Danach in Gegenrichtung (Weidling ↔ Kritzendorf). */
  updateTrainSet(dt) {
    const t = this.trainState, P0 = this.trainPath;
    if (!P0) return;
    const total = P0.total, Ltrain = this.trainCars.length * this.trainCarLen;
    if (t.wait > 0) {
      t.wait -= dt; for (const c of this.trainCars) c.visible = false;
      if (t.wait <= 0) { t.dir = -t.dir; t.s = t.dir > 0 ? -20 : total + 20; t.stopped = 0; t.passed = false; t.v = 20; }
      return;
    }
    // Zugspitze (s) – Halt so, dass der Zug mittig am Bahnsteig steht
    const stopAt = this.stationS != null ? this.stationS + t.dir * Ltrain / 2 : null;
    let v = 20;
    if (stopAt != null && !t.passed) {
      const toSt = (stopAt - t.s) * t.dir;
      if (toSt < 160) v = Math.max(1.2, toSt * 0.16);
      if (toSt <= 0.5 && !t.stopped) { t.stopped = 25; v = 0; this.sound?.trainArrive(); if (this.aboard?.type === 'train') this.say('🚆 Klosterneuburg-Kierling – hier kannst du aussteigen.', 3); }
    }
    if (t.stopped > 0) { t.stopped -= dt; v = 0; if (t.stopped <= 0) { t.stopped = 0; t.passed = true; } }
    t.v = lerp(t.v ?? 20, v, Math.min(1, dt * 1.2));
    t.s += t.v * t.dir * dt;
    this.trainCars.forEach((c, i) => {
      const sh = t.s - t.dir * (i * this.trainCarLen + this.trainCarLen / 2);
      const a = P0.at(sh + t.dir * 10), b = P0.at(sh - t.dir * 10), m = P0.at(sh);
      c.visible = sh > -40 && sh < total + 40;
      c.position.set(m.x, height(m.x, m.z) + 0.45, m.z);
      c.rotation.y = Math.atan2(-(a.z - b.z), a.x - b.x) + (c.userData.flip ? Math.PI : 0);
    });
    const tail = t.s - t.dir * Ltrain;
    if ((t.dir > 0 && tail > total + 30) || (t.dir < 0 && tail < -30)) {
      if (this.aboard?.type === 'train') {
        // außerhalb des Stadtplans: kurz „ankommen“ und gleich wieder zurück nach Kierling
        this.say(t.dir < 0 ? '🚆 Halt Klosterneuburg-Weidling (außerhalb unseres Stadtplans). Der Zug fährt zurück nach Kierling.' : '🚆 Halt Kritzendorf (außerhalb unseres Stadtplans). Der Zug fährt zurück nach Kierling.', 4);
        this.fade = 1.2; t.wait = 0.01;
      } else t.wait = TRAIN_HEAD;
    }
  },

  // ------------------------------------------------------------------ Taxi
  nearTaxi() {
    const pl = this.player;
    if (!this.taxiStand) return false;
    return (this.taxis || []).some((t) => Math.hypot(t.x - pl.x, t.z - pl.z) < 4.5) || Math.hypot(this.taxiStand.x - pl.x, this.taxiStand.z - pl.z) < 3;
  },

  taxiTo(id) {
    const p = MAP.PLACES.find((q) => q.id === id); if (!p) return;
    this.taxiMenu = false;
    if (this.riding) this.toggleRide();
    let x = p.x, z = p.z;
    for (let k = 0; k < 40; k++) { const a = k * 2.4, r = k * 0.6; x = p.x + Math.cos(a) * r; z = p.z + Math.sin(a) * r; if (!this.blocked(x, z, 0.6) && !this.roadAt(x, z, -1)) break; }
    this.fade = 1.4;
    this.fadeAction = () => { const pl = this.player; pl.x = x; pl.z = z; pl.y = height(x, z) + 0.5; pl.vy = 0; this.camInit = false; this.say(`🚕 Angekommen: ${p.name}. Danke fürs Mitfahren!`, 3); this.save(); };
    H.audio.play('click');
    this.say(`🚕 Taxi fährt los nach ${p.name} …`, 1.5);
  },

  // ------------------------------------------------------------------ Supermarkt (begehbar)
  /** Nimmt das Gebäude mit dem Lebensmittelmarkt aus der normalen Gebäudeliste heraus. */
  takeShopBuilding() {
    const sp = (this.data.pois || []).find((p) => p.k === 'supermarket') || { x: -109, z: -242 };
    const i = this.data.buildings.findIndex((b) => B.inPoly(sp.x, sp.z, b.p));
    if (i < 0) return;
    this.shopBld = this.data.buildings[i];
    this.data.buildings = this.data.buildings.filter((_, k) => k !== i);
  },

  buildSupermarket() {
    const bld = this.shopBld; if (!bld) return;
    let P = bld.p.slice();
    if (P.length > 2 && P[0][0] === P[P.length - 1][0] && P[0][1] === P[P.length - 1][1]) P.pop();
    // gegen den Uhrzeigersinn ordnen (Innenseite links)
    let area = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; area += a[0] * b[1] - b[0] * a[1]; }
    if (area < 0) P.reverse();
    const cx = P.reduce((s, p) => s + p[0], 0) / P.length, cz = P.reduce((s, p) => s + p[1], 0) / P.length;
    let y0 = Infinity; for (const [x, z] of P) y0 = Math.min(y0, height(x, z)); y0 = Math.max(y0, height(cx, cz) - 0.3) + 0.08;
    const FH = 4.3, top = Math.max(bld.h || 10, FH + 3);
    const g = new THREE.Group(); this.scene.add(g);
    this.shop = { P, cx, cz, y0, FH };
    // Schaufensterseite: Kante, deren Mitte am nächsten zu einer Straße liegt
    let front = 0, fd = Infinity;
    P.forEach((a, i) => { const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 5) return; const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L; for (let d = 1; d < 15; d++) if (this.roadAt(mx + nx * d, mz + nz * d, 0)) { if (d < fd) { fd = d; front = i; } break; } });
    const wallM = new THREE.MeshStandardMaterial({ color: 0xeee6d4, roughness: 0.9 });
    const glassM = new THREE.MeshStandardMaterial({ color: 0xbfe0ea, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.1, depthWrite: false });
    const frameM = new THREE.MeshStandardMaterial({ color: 0x33383d, metalness: 0.5, roughness: 0.4 });
    const walls = [], glass = [], frames = [];
    const seg = (ax, az, bx, bz, y, h, arr, th = 0.25) => {
      const L = Math.hypot(bx - ax, bz - az); if (L < 0.05) return;
      const geo = new THREE.BoxGeometry(L, h, th), yaw = Math.atan2(-(bz - az), bx - ax);
      const nx = -(bz - az) / L, nz = (bx - ax) / L; // Innenseite
      geo.rotateY(yaw); geo.translate((ax + bx) / 2 + nx * th / 2, y + h / 2, (az + bz) / 2 + nz * th / 2);
      arr.push(geo);
      return { L, yaw };
    };
    P.forEach((a, i) => {
      const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
      const nx = -uz, nz = ux;
      const col = (s0, s1) => { const m0 = s0 + 0.0, mx = a[0] + ux * (s0 + s1) / 2 + nx * 0.12, mz = a[1] + uz * (s0 + s1) / 2 + nz * 0.12; void m0; this.addBox(mx, mz, (s1 - s0) / 2, 0.14, Math.atan2(-uz, ux), y0 + FH); };
      if (i === front) {
        const DW = Math.min(2.3, L / 2 - 1.2), d0 = L / 2 - DW, d1 = L / 2 + DW; // breiter Eingang (4,6 m) mit Schiebetüren
        seg(a[0], a[1], a[0] + ux * 0.4, a[1] + uz * 0.4, y0, FH, walls);
        seg(a[0] + ux * (L - 0.4), a[1] + uz * (L - 0.4), b[0], b[1], y0, FH, walls);
        seg(a[0] + ux * 0.4, a[1] + uz * 0.4, a[0] + ux * d0, a[1] + uz * d0, y0, 0.5, frames, 0.3);
        seg(a[0] + ux * d1, a[1] + uz * d1, a[0] + ux * (L - 0.4), a[1] + uz * (L - 0.4), y0, 0.5, frames, 0.3);
        seg(a[0] + ux * 0.4, a[1] + uz * 0.4, a[0] + ux * d0, a[1] + uz * d0, y0 + 0.5, FH - 1.3, glass, 0.06);
        seg(a[0] + ux * d1, a[1] + uz * d1, a[0] + ux * (L - 0.4), a[1] + uz * (L - 0.4), y0 + 0.5, FH - 1.3, glass, 0.06);
        seg(a[0] + ux * 0.4, a[1] + uz * 0.4, a[0] + ux * (L - 0.4), a[1] + uz * (L - 0.4), y0 + FH - 0.8, 0.8, frames, 0.3);
        for (let s = 0.4; s <= L - 0.4; s += (L - 0.8) / Math.max(1, Math.round((L - 0.8) / 2.2))) if (s < d0 - 0.1 || s > d1 + 0.1) seg(a[0] + ux * (s - 0.05), a[1] + uz * (s - 0.05), a[0] + ux * (s + 0.05), a[1] + uz * (s + 0.05), y0, FH - 0.8, frames, 0.12);
        col(0, d0); col(d1, L);
        this.shop.door = { x: a[0] + ux * L / 2, z: a[1] + uz * L / 2, nx, nz, ux, uz };
        // Schild über dem Eingang (neutral, ohne Markenlogo): großer roter SUPERMARKT-Schriftzug mit Einkaufswagen
        const sw = Math.min(L - 1, 11), sh = 1.3;
        const st = document.createElement('canvas'); st.width = 1024; st.height = Math.round(1024 * sh / sw); const sg2 = st.getContext('2d');
        { const W2 = st.width, H2 = st.height; sg2.fillStyle = '#d8262f'; sg2.fillRect(0, 0, W2, H2); sg2.fillStyle = '#ffffff'; sg2.fillRect(0, H2 - 14, W2, 14);
          // Einkaufswagen-Piktogramm
          const cx0 = H2 * 0.75, cy0 = H2 * 0.5, k = H2 / 120; sg2.strokeStyle = '#fff'; sg2.lineWidth = 7 * k; sg2.lineJoin = 'round';
          sg2.beginPath(); sg2.moveTo(cx0 - 45 * k, cy0 - 30 * k); sg2.lineTo(cx0 - 30 * k, cy0 - 30 * k); sg2.lineTo(cx0 - 15 * k, cy0 + 15 * k); sg2.lineTo(cx0 + 35 * k, cy0 + 15 * k); sg2.lineTo(cx0 + 45 * k, cy0 - 15 * k); sg2.lineTo(cx0 - 24 * k, cy0 - 15 * k); sg2.stroke();
          sg2.fillStyle = '#fff'; for (const dx of [-8, 28]) { sg2.beginPath(); sg2.arc(cx0 + dx * k, cy0 + 28 * k, 7 * k, 0, 7); sg2.fill(); }
          sg2.font = `900 ${Math.round(H2 * 0.5)}px Arial, Helvetica, sans-serif`; sg2.textAlign = 'center'; sg2.textBaseline = 'middle'; sg2.fillText('SUPERMARKT', W2 / 2 + H2 * 0.45, H2 * 0.47); }
        const stx = new THREE.CanvasTexture(st); stx.colorSpace = THREE.SRGBColorSpace;
        const sign = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 0.18), [frameM, frameM, frameM, frameM, new THREE.MeshStandardMaterial({ map: stx, emissive: 0xffffff, emissiveMap: stx, emissiveIntensity: 0.35 }), frameM]);
        sign.position.set(a[0] + ux * L / 2 - nx * 0.2, y0 + FH + 0.75, a[1] + uz * L / 2 - nz * 0.2); sign.rotation.y = Math.atan2(-nx, -nz); g.add(sign);
        // durchgehendes rotes Band über den Schaufenstern
        seg(a[0] + ux * 0.4 - nx * 0.06, a[1] + uz * 0.4 - nz * 0.06, a[0] + ux * (L - 0.4) - nx * 0.06, a[1] + uz * (L - 0.4) - nz * 0.06, y0 + FH - 0.8, 0.8, this._shopRed = this._shopRed || [], 0.1);
        // Plakate in den Schaufenstern
        const poster = (txt, sub, col, s0) => {
          const c = document.createElement('canvas'); c.width = 256; c.height = 360; const q = c.getContext('2d');
          q.fillStyle = col; q.fillRect(0, 0, 256, 360); q.fillStyle = '#fff'; q.fillRect(12, 12, 232, 336); q.fillStyle = col;
          q.font = '900 54px Arial'; q.textAlign = 'center'; q.fillText(txt, 128, 90); q.font = '700 30px Arial'; q.fillStyle = '#333'; sub.split('|').forEach((l, i) => q.fillText(l, 128, 160 + i * 42));
          q.fillStyle = '#ffd400'; q.beginPath(); q.arc(128, 300, 40, 0, 7); q.fill(); q.fillStyle = '#d8262f'; q.font = '900 30px Arial'; q.fillText('−30%', 128, 311);
          const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
          const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.26), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide }));
          m.position.set(a[0] + ux * s0 + nx * 0.12, y0 + 1.55, a[1] + uz * s0 + nz * 0.12); m.rotation.y = Math.atan2(-nx, -nz); g.add(m);
        };
        const posters = [['ANGEBOT', 'Frisches|Obst', '#d8262f'], ['FRISCH', 'Brot &|Gebäck', '#2e8b3e'], ['NEU', 'Joghurt|& Käse', '#1f5fa8'], ['ANGEBOT', 'Gemüse|der Saison', '#e67e22']];
        let pi = 0; for (let s0 = 1.6; s0 < L - 1; s0 += 3.2) { if (s0 > d0 - 0.8 && s0 < d1 + 0.8) continue; poster(...posters[pi++ % posters.length], s0); }
        // Schiebetüren aus Glas (öffnen sich, wenn jemand davor steht)
        const doors = [];
        for (const side of [-1, 1]) {
          const dg = new THREE.Group(), w2 = DW;
          const pane = new THREE.Mesh(new THREE.BoxGeometry(w2, FH - 1.0, 0.05), glassM); pane.position.y = (FH - 1.0) / 2; dg.add(pane);
          for (const yy of [0.02, FH - 1.02]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(w2, 0.06, 0.07), frameM); bar.position.y = yy; dg.add(bar); }
          for (const xx of [-w2 / 2, w2 / 2]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, FH - 1.0, 0.07), frameM); bar.position.set(xx, (FH - 1.0) / 2, 0); dg.add(bar); }
          const stk = new THREE.Mesh(new THREE.CircleGeometry(0.18, 20), new THREE.MeshStandardMaterial({ color: 0x2e8b3e, side: THREE.DoubleSide })); stk.position.set(side * -0.25 * w2, 1.3, 0.04); dg.add(stk);
          dg.rotation.y = Math.atan2(-uz, ux); g.add(dg);
          doors.push({ g: dg, side, base: L / 2 + side * w2 / 2 });
        }
        this.shopDoors = { list: doors, a, ux, uz, nx, nz, y0, open: 0, DW };
        // Fußmatte mit Pfeil „EINGANG“
        const mc = document.createElement('canvas'); mc.width = 256; mc.height = 128; const mq = mc.getContext('2d');
        mq.fillStyle = '#2e3b33'; mq.fillRect(0, 0, 256, 128); mq.fillStyle = '#7fd08a'; mq.font = '900 34px Arial'; mq.textAlign = 'center'; mq.fillText('EINGANG', 128, 46);
        mq.beginPath(); mq.moveTo(128, 120); mq.lineTo(98, 78); mq.lineTo(118, 78); mq.lineTo(118, 60); mq.lineTo(138, 60); mq.lineTo(138, 78); mq.lineTo(158, 78); mq.closePath(); mq.fill();
        const mt = new THREE.CanvasTexture(mc); mt.colorSpace = THREE.SRGBColorSpace;
        const mat2 = new THREE.Mesh(new THREE.PlaneGeometry(DW * 1.6, 1.6), new THREE.MeshStandardMaterial({ map: mt })); mat2.rotation.x = -Math.PI / 2; mat2.rotation.z = Math.atan2(nx, nz) + Math.PI;
        mat2.position.set(a[0] + ux * L / 2 - nx * 0.9, Math.max(y0, height(a[0] + ux * L / 2 - nx * 0.9, a[1] + uz * L / 2 - nz * 0.9)) + 0.03, a[1] + uz * L / 2 - nz * 0.9); g.add(mat2);
        // Obst- und Gemüsestand vor den Schaufenstern (schräge Kisten, keine Kollision: Gehsteig bleibt frei)
        const crates = [], cm2 = new THREE.MeshStandardMaterial({ color: 0xb07a45, roughness: 0.9 });
        const fruitCols = [0xd62d20, 0xf6c445, 0x4caf50, 0xff8c1a, 0x7b2d8b, 0x9ccc3c];
        const fruit = [];
        for (const sideK of [-1, 1]) for (let j = 0; j < 3; j++) {
          const s0 = sideK < 0 ? d0 - 0.9 - j * 1.1 : d1 + 0.9 + j * 1.1; if (s0 < 0.8 || s0 > L - 0.8) continue;
          const x = a[0] + ux * s0 - nx * 0.45, z = a[1] + uz * s0 - nz * 0.45, yb = Math.max(y0, height(x, z));
          const cg = new THREE.BoxGeometry(1.0, 0.25, 0.6); cg.rotateX(0.25); cg.rotateY(Math.atan2(-uz, ux)); cg.translate(x, yb + 0.6, z); crates.push(cg);
          const leg = new THREE.BoxGeometry(0.9, 0.5, 0.05); leg.rotateY(Math.atan2(-uz, ux)); leg.translate(x, yb + 0.25, z); crates.push(leg);
          const col = fruitCols[(j + (sideK > 0 ? 3 : 0)) % fruitCols.length];
          for (let f = 0; f < 10; f++) { const fu = (f % 5 - 2) * 0.17, fv = (Math.floor(f / 5) - 0.5) * 0.22; const sp = new THREE.SphereGeometry(0.085, 8, 6); sp.translate(x + ux * fu - nx * fv, yb + 0.76 - fv * 0.25, z + uz * fu - nz * fv); fruit.push([sp, col]); }
        }
        if (crates.length) g.add(new THREE.Mesh(mergeGeometries(crates), cm2));
        for (const c of fruitCols) { const list = fruit.filter((f) => f[1] === c).map((f) => f[0]); if (list.length) g.add(new THREE.Mesh(mergeGeometries(list), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }))); }
      } else {
        seg(a[0], a[1], b[0], b[1], y0, FH, walls);
        col(0, L);
      }
    });
    const add = (arr, mat, shadow) => { if (!arr.length) return; const m = new THREE.Mesh(mergeGeometries(arr), mat); m.castShadow = shadow; m.receiveShadow = true; g.add(m); return m; };
    add(walls, wallM, true); add(frames, frameM, true); add(glass, glassM, false);
    if (this._shopRed?.length) { add(this._shopRed, new THREE.MeshStandardMaterial({ color: 0xd8262f, roughness: 0.6 }), false); this._shopRed = null; }
    // Obergeschoße (Altstadthaus über dem Geschäft) mit Fensterreihen
    const shape = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z)));
    const upper = new THREE.ExtrudeGeometry(shape, { depth: top - FH, bevelEnabled: false });
    upper.rotateX(-Math.PI / 2); upper.translate(0, y0 + FH, 0);
    const up = new THREE.Mesh(upper, new THREE.MeshStandardMaterial({ color: 0xe8d9b5, roughness: 0.95 })); up.castShadow = true; up.receiveShadow = true; g.add(up);
    const win = [];
    P.forEach((a, i) => {
      const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, n = Math.floor((L - 1) / 2.6);
      for (let k = 0; k < n; k++) for (let y = y0 + FH + 1.0; y + 1.6 < y0 + top - 0.3; y += 3.1) {
        const s = (L - (n - 1) * 2.6) / 2 + k * 2.6, x = a[0] + ux * s + uz * 0.03, z = a[1] + uz * s - ux * 0.03;
        const w = new THREE.BoxGeometry(1.1, 1.5, 0.08); w.rotateY(Math.atan2(-uz, ux)); w.translate(x, y + 0.75, z); win.push(w);
      }
    });
    if (win.length) { const wm = new THREE.Mesh(mergeGeometries(win), new THREE.MeshStandardMaterial({ color: 0x3a4652, roughness: 0.2, metalness: 0.3, emissive: 0xffd9a0, emissiveIntensity: 0 })); g.add(wm); this.shopWinMat = wm.material; }
    // Boden (Fliesen) und Decke mit Lichtbändern
    const tc = document.createElement('canvas'); tc.width = tc.height = 128; const tg = tc.getContext('2d');
    tg.fillStyle = '#e4e1da'; tg.fillRect(0, 0, 128, 128); tg.strokeStyle = '#cfcac0'; tg.lineWidth = 3; tg.strokeRect(0, 0, 64, 64); tg.strokeRect(64, 64, 64, 64); tg.strokeRect(64, 0, 64, 64); tg.strokeRect(0, 64, 64, 64);
    const tt = new THREE.CanvasTexture(tc); tt.wrapS = tt.wrapT = THREE.RepeatWrapping; tt.colorSpace = THREE.SRGBColorSpace;
    const fl = new THREE.ShapeGeometry(shape); fl.rotateX(-Math.PI / 2);
    const uv = fl.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, fl.attributes.position.getX(i) / 1.2, fl.attributes.position.getZ(i) / 1.2);
    const floor = new THREE.Mesh(fl, new THREE.MeshStandardMaterial({ map: tt, roughness: 0.35 })); floor.position.y = y0 + 0.02; floor.receiveShadow = true; g.add(floor);
    const ceil = new THREE.ShapeGeometry(shape); ceil.rotateX(Math.PI / 2);
    const cm = new THREE.Mesh(ceil, new THREE.MeshStandardMaterial({ color: 0xf4f4f2, side: THREE.DoubleSide })); cm.position.y = y0 + FH - 0.02; g.add(cm);
    // Einrichtung in einem lokalen Raster (u entlang der Schaufensterfront, v nach innen)
    const D0 = this.shop.door;
    const toW = (u, v) => [D0.x + D0.ux * u + D0.nx * v, D0.z + D0.uz * u + D0.nz * v];
    const inside = (u, v, m) => { const [x, z] = toW(u, v); return B.inPoly(x, z, P) && [[m, 0], [-m, 0], [0, m], [0, -m]].every(([du, dv]) => { const [x2, z2] = toW(u + du, v + dv); return B.inPoly(x2, z2, P); }); };
    const yawF = Math.atan2(D0.nx, D0.nz); // Regal-Längsachse entlang v
    const prodColors = [0xd63031, 0xf9ca24, 0x6ab04c, 0x0984e3, 0xe17055, 0xffffff, 0x8e44ad, 0xfdcb6e, 0x00b894, 0x2d3436, 0xfab1a0, 0x74b9ff];
    const shelfGeo = (seed) => {
      const p = [], r = (k) => { const x = Math.sin(seed * 91 + k * 13.7) * 43758.5; return x - Math.floor(x); };
      const frame = (geo, c, x, y, z) => { geo.translate(x, y, z); const cc = new THREE.Color(c), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = cc.r; a[i * 3 + 1] = cc.g; a[i * 3 + 2] = cc.b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); geo.deleteAttribute('uv'); p.push(geo.index ? geo.toNonIndexed() : geo); };
      frame(new THREE.BoxGeometry(0.06, 1.9, 0.9), 0x9aa1a6, 0, 0.95, 0); // Mittelwand (x quer)
      for (const sx of [-1, 1]) {
        for (let k = 0; k < 5; k++) {
          frame(new THREE.BoxGeometry(0.42, 0.03, 3.9), 0xd9dcde, sx * 0.24, 0.12 + k * 0.4, 0);
          for (let j = 0; j < 9; j++) { const h = 0.16 + r(k * 17 + j + sx * 3) * 0.16, w = 0.38 + r(j * 7 + k) * 0.06; frame(new THREE.BoxGeometry(0.3, h, w), prodColors[Math.floor(r(k * 31 + j * 5 + sx) * prodColors.length)], sx * 0.25, 0.14 + k * 0.4 + h / 2, -1.75 + j * 0.43); }
        }
        frame(new THREE.BoxGeometry(0.05, 0.08, 3.9), 0xf0f0f0, sx * 0.47, 0.12, 0);
      }
      frame(new THREE.BoxGeometry(0.95, 0.3, 0.05), 0x2f3a33, 0, 2.05, 1.96); // Gangschild
      return mergeGeometries(p);
    };
    const shelves = [];
    for (let u = -39.15; u <= 40; u += 2.9) for (let v = 6.5; v < 60; v += 5.6) if (inside(u, v, 2.6)) shelves.push([u, v]);
    const vMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up3 = new THREE.Vector3(0, 1, 0), pv = new THREE.Vector3();
    for (let variant = 0; variant < 3; variant++) {
      const list = shelves.filter((_, i) => i % 3 === variant); if (!list.length) continue;
      const im = new THREE.InstancedMesh(shelfGeo(variant + 1), vMat, list.length);
      list.forEach(([u, v], i) => { const [x, z] = toW(u, v); q.setFromAxisAngle(up3, yawF); im.setMatrixAt(i, m4.compose(pv.set(x, y0, z), q, one)); });
      im.castShadow = true; im.receiveShadow = true; g.add(im);
    }
    for (const [u, v] of shelves) { const [x, z] = toW(u, v); this.addBox(x, z, 0.5, 2.0, yawF, y0 + 2.1); }
    // Kassen beim Eingang, Kühlregale an der Rückwand, Einkaufswagen
    const deco = [];
    const piece = (geo, c, u, v, y, rot = 0) => { geo.rotateY(yawF + rot); const [x, z] = toW(u, v); geo.translate(x, y0 + y, z); const cc = new THREE.Color(c), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = cc.r; a[i * 3 + 1] = cc.g; a[i * 3 + 2] = cc.b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); geo.deleteAttribute('uv'); deco.push(geo.index ? geo.toNonIndexed() : geo); };
    for (const u of [-4.5, 4.5]) if (inside(u, 3, 1)) {
      piece(new THREE.BoxGeometry(0.8, 0.9, 2.6), 0x4a5560, u, 3, 0.45); piece(new THREE.BoxGeometry(0.5, 0.03, 2.5), 0x1a1a1a, u, 3, 0.92);
      piece(new THREE.BoxGeometry(0.3, 0.25, 0.3), 0xdddddd, u - 0.2, 2.2, 1.05); piece(new THREE.BoxGeometry(0.04, 1.6, 0.04), 0x9aa1a6, u + 0.35, 1.8, 0.8);
      const [x, z] = toW(u, 3); this.addBox(x, z, 0.45, 1.35, yawF, y0 + 1);
    }
    let fv = 6; while (inside(0, fv + 2, 1)) fv += 1;
    for (let u = -30; u <= 30; u += 2.1) if (inside(u, fv, 1.2)) {
      piece(new THREE.BoxGeometry(0.8, 2.0, 2.0), 0xf2f2f2, u, fv, 1.0, Math.PI / 2); piece(new THREE.BoxGeometry(0.05, 1.5, 1.8), 0x9fd8ff, u, fv - 0.42, 1.1, Math.PI / 2);
      const [x, z] = toW(u, fv); this.addBox(x, z, 1.0, 0.45, yawF, y0 + 2.1);
    }
    for (let k = 0; k < 4; k++) { const u = -6.2 - k * 0.55, v = 1.6; if (!inside(u, v, 0.5)) continue; piece(new THREE.BoxGeometry(0.5, 0.5, 0.8), 0xb0b6ba, u, v, 0.65); piece(new THREE.BoxGeometry(0.48, 0.02, 0.78), 0x6b7378, u, v, 0.4); for (const du of [-0.2, 0.2]) for (const dv of [-0.32, 0.32]) piece(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8), 0x222222, u + du, v + dv, 0.06, 0); }
    // Feinkost-Theke
    if (inside(9, 8, 1.5)) { piece(new THREE.BoxGeometry(4.5, 1.0, 1.0), 0xe8e2d4, 9, 8, 0.5, Math.PI / 2); piece(new THREE.BoxGeometry(4.4, 0.45, 0.9), 0xcfe9f5, 9, 8, 1.25, Math.PI / 2); const [x, z] = toW(9, 8); this.addBox(x, z, 2.3, 0.55, yawF + Math.PI / 2, y0 + 1.5); }
    if (deco.length) { const m = new THREE.Mesh(mergeGeometries(deco), vMat); m.castShadow = true; m.receiveShadow = true; g.add(m); }
    // Lichtbänder an der Decke + Innenlicht
    const lp = [];
    for (let u = -30; u <= 30; u += 3) for (let v = 2; v < 50; v += 4) if (inside(u, v, 0.8)) { const [x, z] = toW(u, v); const geo = new THREE.PlaneGeometry(0.3, 2.2); geo.rotateX(Math.PI / 2); geo.rotateY(yawF); geo.translate(x, y0 + FH - 0.05, z); lp.push(geo); }
    if (lp.length) g.add(new THREE.Mesh(mergeGeometries(lp), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })));
    this.shopLight = new THREE.PointLight(0xfff4e0, 0, 30, 1.2); this.shopLight.position.set(cx, y0 + FH - 0.6, cz); g.add(this.shopLight);
    this.shopLight2 = new THREE.PointLight(0xfff4e0, 0, 30, 1.2); { const [x, z] = toW(0, 3); this.shopLight2.position.set(x, y0 + FH - 0.6, z); } g.add(this.shopLight2);
    this.shopPeople = [toW(-3, 9.3), toW(3.2, 15), toW(9, 6.4), toW(-4.5, 3.9)].filter(([x, z]) => B.inPoly(x, z, P) && !this.blocked(x, z, 0.3));
    this.shopYaw = yawF;
  },

  inShop(x, z) { return !!this.shop && B.inPoly(x, z, this.shop.P); },

  updateShop(dt) {
    if (!this.shop) return;
    const pl = this.player, inside = !this.aboard && this.inShop(pl.x, pl.z), d = Math.hypot(pl.x - this.shop.cx, pl.z - this.shop.cz);
    const k = inside ? 1 : d < 40 ? 0.5 : 0;
    this.shopLight.intensity = lerp(this.shopLight.intensity, k * 14, Math.min(1, dt * 3));
    this.shopLight2.intensity = this.shopLight.intensity;
    if (inside && !this.wasInShop) this.say('🛒 Willkommen im Supermarkt! Schau dich um – Regale, Kühlregale, Feinkost-Theke und Kassen.', 3.5);
    this.wasInShop = inside;
    const D = this.shopDoors;
    if (D) { // automatische Schiebetüren
      const door = this.shop.door, near = Math.abs((pl.x - door.x) * door.ux + (pl.z - door.z) * door.uz) < D.DW + 1.5 && Math.abs((pl.x - door.x) * door.nx + (pl.z - door.z) * door.nz) < 4;
      const was = D.open; D.open = lerp(D.open, near ? 1 : 0, Math.min(1, dt * 4));
      if (near && was < 0.05) H.audio.play('whoosh', 0.25, true);
      for (const d of D.list) { const s0 = d.base + d.side * D.open * D.DW * 0.95; d.g.position.set(D.a[0] + D.ux * s0 + D.nx * 0.05, D.y0, D.a[1] + D.uz * s0 + D.nz * 0.05); }
    }
    if (!inside && d < 18 && !this.shopHint) { this.shopHint = true; this.say('🛒 Der Supermarkt ist hier – der Eingang mit den Schiebetüren ist unter dem roten SUPERMARKT-Schild.', 4, 2); }
  },
};

export function installTransit(cls, helpers) {
  H = helpers;
  Object.assign(cls.prototype, TransitMixin);
}
