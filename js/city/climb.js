// Klettern im Stadtmodus: vor einer Mauer oder Hauswand stehen →
//  • bis 2,5 m Höhe: grüner Knopf = drüberkraxeln (bzw. aufs niedrige Dach),
//  • höher: blauer Knopf = Leiter (bis 9 m) oder Wurfhaken mit Seil (höher) → über die Mauer oder aufs Dach.
import * as THREE from '../three/three.module.js';
import * as MAP from './map.js';
import * as audio from '../audio.js';

const { height } = MAP;
const LOW = 2.5, LADDER_MAX = 9;
const ease = (t) => t * t * (3 - 2 * t);

export const ClimbMixin = {
  /** Was steht direkt vor der Figur? → { c, h, fx, fz } oder null */
  wallAhead() {
    const pl = this.player;
    if (this.riding || this.aboard || this.climb || !pl.ground) return null;
    const fx = Math.sin(pl.face), fz = Math.cos(pl.face);
    for (const d of [0.55, 0.85, 1.15]) {
      const x = pl.x + fx * d, z = pl.z + fz * d, c = this.blocked(x, z, 0.2, pl.y + 0.5);
      if (!c) continue;
      if (c.top == null || c.type === 'circle') return null; // Laternen, Bäume: nicht beklettern
      const h = c.top - pl.y;
      if (h < 0.4 || h > 60) return null;
      return { c, h, fx, fz, d };
    }
    return null;
  },

  /** Ziel hinter bzw. auf der Mauer finden */
  climbTarget(w) {
    const pl = this.player, { c, fx, fz } = w;
    if (c.type === 'poly') { // Gebäude: aufs Dach, knapp hinter der Kante
      for (let d = w.d + 0.4; d < w.d + 6; d += 0.3) {
        const x = pl.x + fx * d, z = pl.z + fz * d;
        if (this.inPolyC(x, z, c)) { const x2 = x + fx * 0.8, z2 = z + fz * 0.8; const ok = this.inPolyC(x2, z2, c); return { x: ok ? x2 : x, z: ok ? z2 : z, y: c.top, roof: true }; }
      }
      return null;
    }
    for (let d = w.d + 0.3; d < w.d + 4.5; d += 0.25) { // Mauer: dahinter wieder auf den Boden
      const x = pl.x + fx * d, z = pl.z + fz * d;
      if (!this.blocked(x, z, 0.35, c.top - 0.2) && !this.blocked(x, z, 0.35, height(x, z) + 0.5)) return { x, z, y: this.floorAt(x, z, c.top), roof: false };
    }
    return { x: c.x, z: c.z, y: c.top, roof: true }; // keine freie Stelle dahinter: oben auf der Mauer stehen
  },

  startClimb(tool) {
    const w = this.wallAhead(); if (!w) return false;
    if (tool === 'hands' && w.h > LOW) return false;
    const to = this.climbTarget(w); if (!to) { this.say('Da komme ich nicht hinauf.', 1.5); return false; }
    const pl = this.player;
    const kind = tool === 'hands' ? 'hands' : w.h <= LADDER_MAX ? 'ladder' : 'hook';
    const wallX = pl.x + w.fx * (w.d - 0.35), wallZ = pl.z + w.fz * (w.d - 0.35);
    const top = w.c.top;
    const dur = kind === 'hands' ? 0.55 + w.h * 0.18 : kind === 'ladder' ? 0.6 + w.h * 0.32 : 0.9 + w.h * 0.06;
    this.climb = { kind, t: 0, dur, from: { x: pl.x, y: pl.y, z: pl.z }, wall: { x: wallX, z: wallZ }, top, to, props: [] };
    // Hilfsmittel sichtbar machen
    const metal = new THREE.MeshStandardMaterial({ color: kind === 'ladder' ? 0xc9a36a : 0x9aa1a6, metalness: kind === 'ladder' ? 0.1 : 0.7, roughness: 0.5 });
    if (kind === 'ladder') {
      const g = new THREE.Group(), L = top - pl.y + 0.6, yaw = pl.face;
      for (const sx of [-0.22, 0.22]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.05, L, 0.05), metal); r.position.set(sx, L / 2, 0); g.add(r); }
      for (let y = 0.3; y < L; y += 0.3) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 6), metal); s.rotation.z = Math.PI / 2; s.position.y = y; g.add(s); }
      g.position.set(wallX - w.fx * 0.25, pl.y, wallZ - w.fz * 0.25); g.rotation.y = yaw; g.rotation.x = 0.12; // leicht angelehnt
      this.scene.add(g); this.climb.props.push(g);
      audio.play('click');
      this.say('🪜 Leiter angelehnt – rauf geht’s!', 1.6);
    } else if (kind === 'hook') {
      const hook = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 6), metal); hook.add(shaft);
      for (let k = 0; k < 3; k++) { const p = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.018, 6, 10, Math.PI), metal); p.position.y = -0.12; p.rotation.y = k * Math.PI * 2 / 3; hook.add(p); }
      hook.position.set(wallX + w.fx * 0.2, top + 0.1, wallZ + w.fz * 0.2); this.scene.add(hook); this.climb.props.push(hook);
      const ropeGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const rope = new THREE.Line(ropeGeo, new THREE.LineBasicMaterial({ color: 0xd9c08c })); this.scene.add(rope); this.climb.props.push(rope); this.climb.rope = rope;
      audio.play('boing', 0.6);
      this.say('🪝 Wurfhaken sitzt – hochziehen!', 1.6);
    } else { audio.play('jump', 0.6, true); }
    return true;
  },

  updateClimb(dt) {
    const pl = this.player, C = this.climb, h = this.hero;
    C.t += dt;
    const k = Math.min(1, C.t / C.dur), up = 0.78; // erst hinauf, dann hinüber
    const peak = C.top + 0.15;
    if (k < up) {
      const a = ease(k / up);
      pl.x = C.from.x + (C.wall.x - C.from.x) * Math.min(1, a * 3);
      pl.z = C.from.z + (C.wall.z - C.from.z) * Math.min(1, a * 3);
      pl.y = C.from.y + (peak - C.from.y) * a;
      h.play(C.kind === 'hands' && k > up * 0.5 ? 'jump' : 'climb', { speed: C.kind === 'hook' ? 1.6 : 1 });
    } else {
      const a = ease((k - up) / (1 - up));
      pl.x = C.wall.x + (C.to.x - C.wall.x) * a;
      pl.z = C.wall.z + (C.to.z - C.wall.z) * a;
      pl.y = peak + (C.to.y - peak) * a + Math.sin(a * Math.PI) * 0.25;
      h.play('jump');
    }
    if (C.rope) { const P = C.rope.geometry.attributes.position; P.setXYZ(0, pl.x, pl.y + 0.6, pl.z); P.setXYZ(1, C.props[0].position.x, C.props[0].position.y, C.props[0].position.z); P.needsUpdate = true; }
    h.root.position.set(pl.x, pl.y, pl.z); h.root.rotation.y = pl.face; h.update(dt);
    pl.vy = 0; pl.speed = 0;
    if (k >= 1) {
      pl.x = C.to.x; pl.z = C.to.z; pl.y = C.to.y; pl.ground = true;
      const props = C.props; setTimeout(() => props.forEach((o) => this.scene.remove(o)), C.kind === 'ladder' ? 2500 : 600);
      this.climb = null;
      if (C.to.roof) this.say(C.kind === 'hands' ? 'Oben! 💪' : '🏠 Geschafft – oben auf dem Dach!', 1.6);
      audio.play('click');
    }
  },
};

export function installClimb(cls) { Object.assign(cls.prototype, ClimbMixin); }
export const CLIMB_LOW = LOW;
