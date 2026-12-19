// Stadtbevölkerung: CC0-Figuren (Quaternius „Modular Characters“), per Knochen-Drehung animiert.
// Kleidung passt sich der Jahreszeit an (Winter: dunkle Mäntel, Mütze, Schal; Sommer: hell und bunt).
import * as THREE from '../three/three.module.js';
import { GLTFLoader } from '../three/GLTFLoader.js';
import { clone as skeletonClone } from '../three/SkeletonUtils.js';

export const PEOPLE_FILES = ['man1', 'woman1', 'man2', 'woman2', 'man3', 'woman3'];
const loader = new GLTFLoader();
const proto = new Map();

export function loadPeople(onEach) {
  return Promise.all(PEOPLE_FILES.map((f) => new Promise((res) => {
    loader.load(`assets/models/people/${f}.glb`, (g) => {
      g.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g.scene);
      proto.set(f, { scene: g.scene, scale: 1 / box.getSize(new THREE.Vector3()).y });
      onEach?.(f); res();
    }, undefined, () => res());
  })));
}
export const peopleReady = () => proto.size > 0;

// Kleiderfarben je Jahreszeit (Materialnamen der Modelle → neue Farbe)
const CLOTH = new Set(['Purple', 'White', 'LightBlue', 'LightBrown', 'Red_Dark', 'Suit', 'Tie', 'Black', 'Grey', 'Brown', 'Orange', 'LimeGreen', 'Red', 'Gold', 'Brown2']);
const WINTER = [0x2b2f3a, 0x4a2e2a, 0x1f3b5a, 0x3b4a2c, 0x5a1f2a, 0x333333, 0x6b5a48, 0x23324a];
const SUMMER = [0xffffff, 0xf4d35e, 0x62b6cb, 0xee6c4d, 0x8ac926, 0xff99c8, 0xf6f1e4, 0x5fa8d3];
const HATS = [0xc0392b, 0x2e86de, 0xf1c40f, 0x27ae60, 0xecf0f1, 0x8e44ad];

const tmpQ = new THREE.Quaternion(), tmpQ2 = new THREE.Quaternion();

/** Erstellt eine Person. season: 'winter' | 'sommer' | 'herbst' */
export function makePerson(seed, season, height = 1.72) {
  const keys = [...proto.keys()];
  const p = proto.get(keys[seed % keys.length]);
  const model = skeletonClone(p.scene);
  const rnd = mulberry(seed * 7919 + 13);
  const palette = season === 'winter' ? WINTER : season === 'sommer' ? SUMMER : [...WINTER.slice(0, 4), ...SUMMER.slice(1, 5)];
  const mats = new Map();
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = true;
    if (o.geometry) { o.geometry = o.geometry.clone(); o.geometry.computeBoundingSphere(); o.geometry.boundingSphere.radius *= 1.6; }
    o.castShadow = true;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    const out = list.map((m) => {
      if (!mats.has(m.name)) {
        const c = m.clone();
        if (CLOTH.has(m.name)) c.color.setHex(palette[(rnd() * palette.length) | 0]);
        if (season === 'winter' && m.name === 'Skin') c.color.multiplyScalar(0.97);
        mats.set(m.name, c);
      }
      return mats.get(m.name);
    });
    o.material = Array.isArray(o.material) ? out : out[0];
  });
  const s = p.scale * height * (0.92 + rnd() * 0.14);
  model.scale.setScalar(s);
  const root = new THREE.Group(); root.add(model);
  // Knochen + Achsen (in Elternraum) vorbereiten
  model.updateMatrixWorld(true);
  const rootInv = new THREE.Quaternion();
  model.getWorldQuaternion(rootInv).invert();
  const bone = (n) => {
    const b = model.getObjectByName(n);
    if (!b) return null;
    const pq = new THREE.Quaternion();
    b.parent.getWorldQuaternion(pq);
    pq.premultiply(rootInv); // Elternrotation relativ zur Figur
    const inv = pq.clone().invert();
    return { b, rest: b.quaternion.clone(), ax: new THREE.Vector3(1, 0, 0).applyQuaternion(inv), az: new THREE.Vector3(0, 0, 1).applyQuaternion(inv), ay: new THREE.Vector3(0, 1, 0).applyQuaternion(inv) };
  };
  const B = {
    lu: bone('UpperLegL'), ru: bone('UpperLegR'), ll: bone('LowerLegL'), rl: bone('LowerLegR'),
    la: bone('UpperArmL'), ra: bone('UpperArmR'), lf: bone('LowerArmL'), rf: bone('LowerArmR'), hips: bone('Hips'),
    spine: bone('Abdomen') || bone('Spine') || bone('Torso'), chest: bone('Torso') || bone('Chest') || bone('Spine1'), head: bone('Head'),
    lfoot: bone('FootL'), rfoot: bone('FootR'),
  };
  // jede Person geht ein bisschen anders: Schrittlänge, Armschwung, Haltung, Tempo
  const style = { stride: 0.42 + rnd() * 0.16, arm: 0.32 + rnd() * 0.26, sway: 0.04 + rnd() * 0.05, bounce: 0.6 + rnd() * 0.6, lean: rnd() * 0.08, cad: 0.9 + rnd() * 0.2 };
  const baseY = model.position.y;
  const ARM = { fwd: -1 }; // Vorzeichen: Arme nach vorne
  // Wintermütze und Schal
  if (season === 'winter') {
    const head = model.getObjectByName('Head');
    if (head && rnd() < 0.8) {
      const hat = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: HATS[(rnd() * HATS.length) | 0], roughness: 0.95 }));
      hat.scale.set(1, 0.9, 1.05);
      attach(head, hat, model, 0.15, 0.015);
    }
    const neck = model.getObjectByName('Neck');
    if (neck && rnd() < 0.7) {
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.03, 6, 12), new THREE.MeshStandardMaterial({ color: HATS[(rnd() * HATS.length) | 0], roughness: 0.95 }));
      scarf.rotation.x = Math.PI / 2;
      attach(neck, scarf, model, 0.02, 0.01);
    }
  }
  let t = rnd() * 10;
  const tmpQ3 = new THREE.Quaternion();
  const set = (bn, x = 0, z = 0, y = 0) => {
    if (!bn) return;
    tmpQ.setFromAxisAngle(bn.ax, x);
    tmpQ2.setFromAxisAngle(bn.az, z);
    tmpQ3.setFromAxisAngle(bn.ay, y);
    bn.b.quaternion.copy(tmpQ3).multiply(tmpQ).multiply(tmpQ2).multiply(bn.rest);
  };
  return {
    root, height: s / p.scale,
    /** mode: 'walk' | 'idle' | 'ride' (Rad/Motorrad) | 'drive' */
    pose(dt, mode = 'walk', speed = 1) {
      t += dt * speed * (mode === 'walk' ? 6.5 * style.cad : mode === 'ride' ? 5 : 1);
      const sw = Math.sin(t), cw = Math.cos(t);
      const down = 1.25; // Arme aus der T-Pose nach unten
      model.position.y = baseY;
      if (mode === 'walk') {
        // natürlicher Gang: Becken wippt und dreht, Oberkörper dreht gegen, Knie beugt im Schwung stark und beim
        // Auftreten leicht (Abfedern), Füße rollen ab, Ellbogen leicht gebeugt, Kopf bleibt ruhig
        const S = style.stride, kneeSwingL = Math.max(0, -cw), kneeSwingR = Math.max(0, cw);
        const absorbL = Math.max(0, Math.sin(t + 0.6)) * Math.max(0, cw) * 0.22, absorbR = Math.max(0, -Math.sin(t + 0.6)) * Math.max(0, -cw) * 0.22;
        set(B.lu, sw * S + 0.06); set(B.ru, -sw * S + 0.06);
        set(B.ll, 0.08 + kneeSwingL * 0.95 + absorbL); set(B.rl, 0.08 + kneeSwingR * 0.95 + absorbR); // Knie beugt nach vorne (Unterschenkel nach hinten)
        set(B.lfoot, Math.max(0, -sw) * 0.25 - kneeSwingL * 0.2); set(B.rfoot, Math.max(0, sw) * 0.25 - kneeSwingR * 0.2);
        set(B.hips, 0, sw * style.sway, sw * 0.12);
        set(B.spine, style.lean, -sw * style.sway * 0.6, -sw * 0.14);
        set(B.chest, 0.02, 0, -sw * 0.08);
        set(B.head, -style.lean * 0.6 + Math.cos(t * 2) * 0.02, 0, sw * 0.1);
        set(B.la, -sw * style.arm - 0.05, -down + 0.08); set(B.ra, sw * style.arm - 0.05, down - 0.08);
        set(B.lf, -0.25 - Math.max(0, sw) * 0.35, -0.12); set(B.rf, -0.25 - Math.max(0, -sw) * 0.35, 0.12);
        model.position.y = baseY + (Math.abs(cw) - 0.6) * 0.035 * style.bounce;
      } else if (mode === 'ride' || mode === 'drive' || mode === 'moto') {
        // ergonomisch sitzen: Becken auf dem Sattel, Oberkörper leicht vorgebeugt, Hände am Lenker,
        // beim Rad treten die Füße im Kreis, am Motorrad stehen sie auf den Rasten
        const moto = mode === 'moto', pedal = mode === 'ride' ? Math.sin(t) : 0, pc = mode === 'ride' ? Math.cos(t) : 0;
        const th = moto ? -1.25 : -1.05, kn = moto ? 1.75 : 1.15;
        set(B.lu, th - pedal * 0.32); set(B.ru, th + pedal * 0.32);
        set(B.ll, kn + pc * 0.35); set(B.rl, kn - pc * 0.35);
        set(B.lfoot, -0.15); set(B.rfoot, -0.15);
        set(B.hips, 0, 0, 0); set(B.spine, moto ? 0.42 : 0.28); set(B.chest, moto ? 0.12 : 0.06); set(B.head, -(moto ? 0.45 : 0.3));
        set(B.la, ARM.fwd * (moto ? 1.15 : 1.05), -down + 0.28); set(B.ra, ARM.fwd * (moto ? 1.15 : 1.05), down - 0.28);
        set(B.lf, 0, -0.15); set(B.rf, 0, 0.15);
      } else {
        const b = Math.sin(t * 0.3) * 0.04;
        set(B.lu, 0); set(B.ru, 0); set(B.ll, 0); set(B.rl, 0);
        set(B.la, b, -down - 0.05); set(B.ra, -b, down + 0.05);
        set(B.lf, 0, -0.1); set(B.rf, 0, 0.1);
      }
    },
  };
}

// Hängt ein Objekt an einen Knochen; Größen in Metern (Figur ≈ 1,7 m)
function attach(bone, mesh, model, up, fwd) {
  const s = new THREE.Vector3(); model.getWorldScale(s);
  const bs = new THREE.Vector3(); bone.getWorldScale(bs);
  const k = 1 / bs.x;
  mesh.scale.multiplyScalar(k * 1.72 / 1.72);
  mesh.position.set(0, up * k, fwd * k);
  bone.add(mesh);
  mesh.castShadow = true;
}

export function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
