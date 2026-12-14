// Bepflanzung und Stadtmöbel aus CC0-Modellen (Quaternius: Nature Pack, Medieval Village, Survival).
// Jedes Modell wird als InstancedMesh je Teil-Mesh gezeichnet → tausende Bäume mit wenigen Zeichenaufrufen.
import * as THREE from '../three/three.module.js';
import { GLTFLoader } from '../three/GLTFLoader.js';
import { MeshoptDecoder } from '../three/meshopt_decoder.module.js';

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();

// Ziel-Höhen in Metern
const SIZE = { tree: 9, birch: 10, pine: 11, bush: 1.3, flowers: 0.45, plant: 0.7, bench: 0.9, market: 3.2, gazebo: 4.2, trash: 1.0, barrel: 1.0 };

function load(file, height) {
  if (cache.has(file)) return cache.get(file);
  const pr = new Promise((res) => {
    loader.load(`assets/models/city/${file}.glb`, (g) => {
      const root = g.scene; root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
      const s = height / Math.max(0.001, size.y);
      const norm = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z));
      const parts = [];
      root.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) { if (m.map) m.map.colorSpace = THREE.SRGBColorSpace; m.side = THREE.FrontSide; }
        parts.push({ geometry: o.geometry, material: o.material, matrix: norm.clone().multiply(o.matrixWorld) });
      });
      res({ parts, radius: Math.max(size.x, size.z) * s / 2 });
    }, undefined, () => res(null));
  });
  cache.set(file, pr);
  return pr;
}

/** Modelle für eine Jahreszeit laden */
export async function loadSet(season) {
  const v = season === 'winter' ? '_snow' : season === 'herbst' ? '_autumn' : '';
  const trees = await Promise.all([3, 4, 5].map((n) => load(`commontree${v}_${n}`, SIZE.tree)));
  const birch = await Promise.all([1, 2].map((n) => load(`birchtree${v}_${n}`, SIZE.birch)));
  const pine = await Promise.all([1, 2].map((n) => load(`pinetree${season === 'winter' ? '_snow' : ''}_${n}`, SIZE.pine)));
  const bush = await Promise.all(season === 'winter' ? [load('bush_snow_1', SIZE.bush)] : [load('bush_1', SIZE.bush), load('bush_2', SIZE.bush)]);
  const [flowers, plant1, plant3, bench, market1, market2, gazebo, trash, barrel] = await Promise.all([
    load('flowers', SIZE.flowers), load('plant_1', SIZE.plant), load('plant_3', SIZE.plant), load('bench_1', SIZE.bench),
    load('marketstand_1', SIZE.market), load('marketstand_2', SIZE.market), load('gazebo', SIZE.gazebo), load('trashcan', SIZE.trash), load('barrel', SIZE.barrel)]);
  return { trees: trees.filter(Boolean), birch: birch.filter(Boolean), pine: pine.filter(Boolean), bush: bush.filter(Boolean), flowers, plants: [plant1, plant3].filter(Boolean), bench, market: [market1, market2].filter(Boolean), gazebo, trash, barrel };
}

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sv = new THREE.Vector3(), pv = new THREE.Vector3();

/** placements: [{x, y, z, rot, s}] → Gruppe aus InstancedMeshes */
export function instances(model, placements, { shadow = true, receive = true } = {}) {
  const g = new THREE.Group();
  if (!model || !placements.length) return g;
  for (const part of model.parts) {
    const im = new THREE.InstancedMesh(part.geometry, part.material, placements.length);
    placements.forEach((p, i) => {
      q.setFromAxisAngle(up, p.rot || 0);
      m4.compose(pv.set(p.x, p.y, p.z), q, sv.set(p.s || 1, p.s || 1, p.s || 1)).multiply(part.matrix);
      im.setMatrixAt(i, m4);
    });
    im.castShadow = shadow; im.receiveShadow = receive;
    im.computeBoundingSphere();
    g.add(im);
  }
  return g;
}

/** Verteilt Platzierungen gleichmäßig auf mehrere Modell-Varianten */
export function spread(models, placements, opts) {
  const g = new THREE.Group();
  models.forEach((m, k) => g.add(instances(m, placements.filter((p) => (p.v ?? 0) % models.length === k), opts)));
  return g;
}
