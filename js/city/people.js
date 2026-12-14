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
    return { b, rest: b.quaternion.clone(), ax: new THREE.Vector3(1, 0, 0).applyQuaternion(inv), az: new THREE.Vector3(0, 0, 1).applyQuaternion(inv) };
  };
  const B = {
    lu: bone('UpperLegL'), ru: bone('UpperLegR'), ll: bone('LowerLegL'), rl: bone('LowerLegR'),
    la: bone('UpperArmL'), ra: bone('UpperArmR'), lf: bone('LowerArmL'), rf: bone('LowerArmR'), hips: bone('Hips'),
  };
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
  const set = (bn, x = 0, z = 0) => {
    if (!bn) return;
    tmpQ.setFromAxisAngle(bn.ax, x);
    tmpQ2.setFromAxisAngle(bn.az, z);
    bn.b.quaternion.copy(tmpQ).multiply(tmpQ2).multiply(bn.rest);
  };
  return {
    root, height: s / p.scale,
    /** mode: 'walk' | 'idle' | 'ride' (Rad/Motorrad) | 'drive' */
    pose(dt, mode = 'walk', speed = 1) {
      t += dt * speed * (mode === 'walk' ? 6.5 : mode === 'ride' ? 5 : 1);
      const sw = Math.sin(t);
      const down = 1.25; // Arme aus der T-Pose nach unten
      if (mode === 'walk') {
        set(B.lu, sw * 0.5); set(B.ru, -sw * 0.5);
        set(B.ll, -Math.max(0, -Math.cos(t)) * 0.7); set(B.rl, -Math.max(0, Math.cos(t)) * 0.7);
        set(B.la, -sw * 0.45, -down); set(B.ra, sw * 0.45, down);
        set(B.lf, 0, -0.15); set(B.rf, 0, 0.15);
      } else if (mode === 'ride' || mode === 'drive') {
        const pedal = mode === 'ride' ? Math.sin(t) * 0.35 : 0;
        set(B.lu, 1.35 + pedal); set(B.ru, 1.35 - pedal);
        set(B.ll, -1.3 - pedal * 0.6); set(B.rl, -1.3 + pedal * 0.6);
        set(B.la, 0.9, -0.9); set(B.ra, 0.9, 0.9);
        set(B.lf, 0, -0.2); set(B.rf, 0, 0.2);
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
