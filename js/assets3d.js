// Lädt die 3D-Modelle (alle CC0, siehe CREDITS.md) und erzeugt animierte Kopien.
import * as THREE from './three/three.module.js';
import { GLTFLoader } from './three/GLTFLoader.js';
import { MeshoptDecoder } from './three/meshopt_decoder.module.js';
import { clone as skeletonClone } from './three/SkeletonUtils.js';
import { isProcHero, heroInstance, customKey } from './heroes3d.js';

/**
 * height = Zielhöhe in Spieleinheiten (1 Kachel = 48), turn = Drehung, damit das Modell nach +x schaut.
 * anims: Spielzustand → Clip-Name (Endung genügt).
 */
export const MODELS = {
  // bello, mieze, piep: aufrecht gehende Tiere aus Formen → js/heroes3d.js
  walker: { file: 'walker', height: 34, turn: Math.PI / 2, anims: { idle: 'Spider_Idle', move: 'Spider_Walk', attack: 'Spider_Attack', death: 'Spider_Death' } },
  jumper: { file: 'jumper', height: 40, turn: Math.PI / 2, anims: { idle: 'Frog_Idle', move: 'Frog_Jump', attack: 'Frog_Attack', death: 'Frog_Death' } },
  flyer: { file: 'flyer', height: 44, turn: Math.PI / 2, anims: { idle: 'Wasp_Flying', move: 'Wasp_Flying', attack: 'Wasp_Attack', death: 'Wasp_Death' } },
  shooter: { file: 'shooter', height: 46, turn: 0, anims: {} },
  roborumpel: { file: 'roborumpel', height: 200, turn: Math.PI / 2, anims: { idle: 'Idle', move: 'Walk', charge: 'Run', hop: 'Jump', stunned: 'HitRecieve_2', hurt: 'HitRecieve_1', death: 'Death', intro: 'Hello' } },
  brummbaron: { file: 'brummbaron', height: 120, turn: Math.PI / 2, anims: { idle: 'Flying', move: 'Flying', charge: 'Bite_Front', stunned: 'HitRecieve', hurt: 'HitRecieve', death: 'Death', intro: 'Flying' } },
  robot: { file: 'robot', height: 150, turn: Math.PI / 2, anims: { idle: 'Idle', wave: 'Wave', dance: 'Dance' } },
  coin: { file: 'coin', height: 30 }, star: { file: 'star', height: 36 }, key: { file: 'key', height: 30 }, secret: { file: 'gem_pink', height: 34 },
  exit: { file: 'goal_flag', height: 110 }, trampoline: { file: 'bouncer', height: 40, anims: { idle: 'Bouncer_Idle', bounce: 'Bouncer_Bounce' } },
  ball: { file: 'cannonball', height: 18 }, bomb: { file: 'bomb', height: 30 }, crate: { file: 'cube_crate', height: 48 },
  cloud1: { file: 'cloud_1', height: 90 }, cloud2: { file: 'cloud_2', height: 90 },
  tree1: { file: 'commontree_1', height: 230 }, tree2: { file: 'commontree_2', height: 260 }, tree3: { file: 'commontree_3', height: 200 },
  bush: { file: 'bush_1', height: 50 }, rock: { file: 'rock_1', height: 40 }, lamp: { file: 'streetlight', height: 200 },
  bench: { file: 'bench_1', height: 40 }, well: { file: 'well', height: 110 }, market: { file: 'marketstand_1', height: 120 },
  house1: { file: 'house_1', height: 300 }, house2: { file: 'house_2', height: 320 }, house3: { file: 'house_3', height: 280 },
  house4: { file: 'house_4', height: 300 }, inn: { file: 'inn', height: 340 },
  city1: { file: '2story_mat', height: 300 }, city2: { file: '3story_balcony_mat', height: 420 }, city3: { file: '2story_sign_mat', height: 300 }, city4: { file: '3story_slim_mat', height: 420 },
};

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();   // name → { scene, clips, scale, offsetY }
const loading = new Set();

export const loaded = (name) => isProcHero(name) || cache.has(name);

function loadOne(name) {
  const def = MODELS[name];
  return new Promise((resolve) => {
    loader.load(`assets/models/${def.file}.glb`, (gltf) => {
      const scene = gltf.scene;
      scene.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) { if (m.map) m.map.colorSpace = THREE.SRGBColorSpace; m.side = THREE.FrontSide; }
        }
      });
      if (def.tint) scene.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.multiply(new THREE.Color(def.tint)); } });
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene);
      const size = box.getSize(new THREE.Vector3());
      const scale = def.height / Math.max(0.0001, size.y);
      cache.set(name, { scene, clips: gltf.animations, scale, minY: box.min.y, center: box.getCenter(new THREE.Vector3()), size });
      resolve();
    }, undefined, () => { console.warn('Modell fehlt', name); resolve(); });
  });
}

/** Lädt eine Liste von Modellen; onProgress(0..1). */
export async function preload(names, onProgress) {
  const todo = names.filter((n) => !cache.has(n) && !isProcHero(n));
  let done = 0;
  await Promise.all(todo.map((n) => loadOne(n).then(() => { done++; onProgress?.(done / todo.length); })));
  onProgress?.(1);
}

/**
 * Erzeugt eine eigene Kopie (mit Skelett) samt Animations-Mischer.
 * Rückgabe: { root (zum Platzieren), mixer, play(state), update(dt) }
 */
export function instance(name, opts = {}) {
  if (isProcHero(name)) return heroInstance(name, opts);
  const c = cache.get(name);
  const def = MODELS[name];
  const root = new THREE.Group();
  if (!c) { root.userData.missing = true; return { root, play() {}, update() {}, mixer: null }; }
  const model = c.clips.length ? skeletonClone(c.scene) : c.scene.clone(true);
  const pivot = new THREE.Group();
  const s = c.scale * (opts.scale || 1);
  model.scale.setScalar(s);
  // Füße auf y = 0, Mitte auf x/z = 0
  model.position.set(-c.center.x * s, -c.minY * s, -c.center.z * s);
  pivot.add(model);
  pivot.rotation.y = def.turn || 0;
  root.add(pivot);
  if (!opts.shadow) model.traverse((o) => { if (o.isMesh) o.castShadow = opts.castShadow ?? true; });

  let mixer = null, current = null, currentName = null;
  const actions = new Map();
  if (c.clips.length) {
    mixer = new THREE.AnimationMixer(model);
    for (const clip of c.clips) actions.set(clip.name, mixer.clipAction(clip));
  }
  const find = (key) => {
    const wanted = def.anims?.[key] || key;
    for (const [n, a] of actions) if (n === wanted || n.endsWith('|' + wanted) || n.endsWith(wanted)) return a;
    return null;
  };
  return {
    root, pivot, model, mixer,
    has: (key) => !!find(key),
    play(key, { once = false, fade = 0.15, speed = 1 } = {}) {
      if (!mixer) return;
      if (currentName === key && !once) { if (current) current.timeScale = speed; return; }
      const a = find(key);
      if (!a) return;
      a.reset();
      a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
      a.clampWhenFinished = once;
      a.timeScale = speed;
      a.enabled = true;
      if (current && current !== a) a.crossFadeFrom(current, fade, false);
      a.play();
      current = a; currentName = key;
    },
    update(dt) { mixer?.update(dt); },
    dispose() { mixer?.stopAllAction(); },
  };
}

// ------------------------------------------------------------ Porträts für Menüs & Einführung
let pr = null;
const portraitCache = new Map();

function portraitRenderer() {
  if (pr) return pr;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(2, 4, 5);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 5000);
  pr = { renderer, scene, camera };
  return pr;
}

/**
 * Rendert ein Modell in einer Pose zu einem Bild {img, w, h} – Ersatz für die 2D-Zeichnungen.
 * w/h in Punkten wie bei art.js.
 */
const checkedOk = new Set();
export function portrait(name, anim = 'idle', frame = 0, frames = 1, w = 130, h = 118, yaw = 0.55) {
  const key = `${name}_${anim}_${frame}_${w}x${h}_${yaw}_${customKey(name)}`;
  if (portraitCache.has(key)) return portraitCache.get(key) || null;
  const c = cache.get(name);
  if (!c && !isProcHero(name)) { if (MODELS[name] && !loading.has(name)) { loading.add(name); loadOne(name); } return null; }
  const { renderer, scene, camera } = portraitRenderer();
  const inst = instance(name);
  inst.root.rotation.y = -yaw;
  scene.add(inst.root);
  if (inst.proc) inst.setTime(anim, frame / Math.max(1, frames));
  if (inst.mixer) {
    inst.play(anim, { fade: 0 });
    const a = inst.mixer._actions[0];
    const dur = a ? a.getClip().duration : 1;
    inst.mixer.update(0);
    inst.mixer.setTime((frame / Math.max(1, frames)) * dur);
  }
  inst.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inst.root, true); // genau: berücksichtigt die animierte (Skinning-)Pose
  if (box.isEmpty()) box.setFromObject(inst.root);
  const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  const px = 2, W = Math.round(w * px), H = Math.round(h * px);
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  const fit = Math.max(size.y, size.x / camera.aspect) * 1.12;
  const dist = fit / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(center.x, center.y + size.y * 0.15, center.z + dist);
  camera.lookAt(center.x, center.y, center.z);
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  out.getContext('2d').drawImage(renderer.domElement, 0, 0);
  scene.remove(inst.root);
  inst.dispose();
  // Sicherheitsnetz: leeres (durchsichtiges) Bild nie verwenden – sonst wäre z. B. ein Gegner unsichtbar.
  // Dann zeichnet das Spiel stattdessen die gemalte 2D-Figur.
  // nur einmal je Figur und Bewegung prüfen (Auslesen bremst die Grafikkarte kurz aus)
  const ck = name + '_' + anim;
  let opaque = 99;
  if (!checkedOk.has(ck)) {
    const px2 = out.getContext('2d').getImageData(0, 0, W, H).data;
    opaque = 0; for (let i = 3; i < px2.length; i += 16) if (px2[i] > 40) opaque++;
    if (opaque >= 20) checkedOk.add(ck);
  }
  if (opaque < 20) { portraitCache.set(key, null); console.warn('3D-Bild leer, nehme 2D-Figur:', name, anim, frame); return null; }
  const t = { img: out, w, h };
  portraitCache.set(key, t);
  return t;
}
