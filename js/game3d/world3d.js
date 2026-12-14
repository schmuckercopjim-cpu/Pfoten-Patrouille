// 3D-Darstellung eines Levels (2.5D): Die Spiellogik bleibt 2D (game.js), hier wird sie
// mit three.js räumlich gezeigt – Kacheln als Blöcke, echte Tiermodelle, Klosterneuburg im Hintergrund.
import * as THREE from '../three/three.module.js';
import { mergeGeometries } from '../three/BufferGeometryUtils.js';
import * as M from '../assets3d.js';
import { tex } from './textures.js';
import * as L from './landmarks.js';
import { K, T, key, midX, midY } from '../game/world.js';
import { seeded } from '../art.js';

const VH = 768;
const FOV = 40;
const DIST = (VH / 2) / Math.tan(THREE.MathUtils.degToRad(FOV / 2));   // Spielebene z = 0 erscheint 1:1
const DEPTH = 96;          // Tiefe der Kachelblöcke (nach hinten)
const ACT_Z = 14;          // Figuren stehen knapp vor der Blockvorderkante
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });

/** Licht, Himmel und Hintergrund je Umgebung. */
const THEMES = {
  stadt: { skyTop: '#5fa8e8', skyBottom: '#cfe9fb', fog: 0xcfe9fb, hemi: [0xdff1ff, 0x6b8f4e, 1.6], sun: [0xfff2d6, 2.6], sunDir: [-0.5, 1, 0.7] },
  dach: { skyTop: '#e8735a', skyBottom: '#ffd59a', fog: 0xffc89a, hemi: [0xffd2b0, 0x6a4b5a, 1.4], sun: [0xffb070, 2.8], sunDir: [-1, 0.45, 0.5] },
  fabrik: { skyTop: '#7cc3ea', skyBottom: '#d8f1fb', fog: 0xcdeaf5, hemi: [0xe8f6ff, 0x7fa6b5, 1.7], sun: [0xfff4e0, 2.3], sunDir: [0.3, 1, 0.6] },
  kanal: { skyTop: '#6f8a8c', skyBottom: '#b9c9c4', fog: 0xa9bbb6, hemi: [0xd5e2dc, 0x4b5d48, 1.5], sun: [0xe8f0ea, 1.6], sunDir: [-0.3, 1, 0.8] },
  gewitter: { skyTop: '#161a44', skyBottom: '#5a4c86', fog: 0x3a3466, hemi: [0xa8aef0, 0x3a3a4c, 1.5], sun: [0xc0c8ff, 1.8], sunDir: [0.4, 1, 0.6] },
};

export class World3D {
  constructor(game, canvas) {
    this.game = game;
    this.quality = game.settings.quality;
    const fast = this.quality === 'schnell';
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !fast, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = !fast;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 4 / 3, 20, 9000);
    this.theme = THEMES[game.def.theme] || THEMES.stadt;
    this.actors = new Map();       // Logik-Objekt → 3D-Objekt
    this.spin = [];                 // drehende Dekoration
    this.time = 0;
    this.build();
  }

  // ------------------------------------------------------------ Aufbau
  build() {
    const th = this.theme, s = this.scene;
    s.background = tex.sky(th.skyTop, th.skyBottom);
    s.fog = new THREE.Fog(th.fog, 2600, 8000);
    this.hemi = new THREE.HemisphereLight(th.hemi[0], th.hemi[1], th.hemi[2]);
    s.add(this.hemi);
    this.sun = new THREE.DirectionalLight(th.sun[0], th.sun[1]);
    this.sunDir = new THREE.Vector3(...th.sunDir).normalize();
    this.sun.castShadow = this.renderer.shadowMap.enabled;
    const sc = this.sun.shadow.camera;
    sc.left = -760; sc.right = 760; sc.top = 560; sc.bottom = -560; sc.near = 10; sc.far = 3000;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0006;
    s.add(this.sun, this.sun.target);
    this.buildTiles();
    this.buildBackground();
    this.buildStatic();
  }

  materials() {
    const id = this.game.def.theme;
    const grassTop = std({ map: tex.grass() }), dirt = std({ map: tex.dirt() });
    const side = std({ map: tex.dirt() });
    let ground = [dirt, dirt, grassTop, dirt, side, dirt], fill = dirt, block = std({ map: tex.brick() });
    if (id === 'dach') {
      const roof = std({ map: tex.roof() }), wall = std({ map: tex.brick('#b86a52') });
      ground = [wall, wall, roof, wall, wall, wall]; fill = wall; block = [wall, wall, roof, wall, wall, wall];
    } else if (id === 'fabrik') {
      // Happyland: Fliesenboden und Fliesenblöcke
      const tile = std({ map: tex.tiles(), roughness: 0.35 }), tile2 = std({ map: tex.tiles('#f6f1e4', '#c9b98f'), roughness: 0.4 });
      ground = [tile2, tile2, tile, tile2, tile2, tile2]; fill = tile2; block = std({ map: tex.tiles('#7fc6e8', '#4f97b8'), roughness: 0.35 });
    } else if (id === 'kanal' || id === 'gewitter') {
      const stone = std({ map: tex.stone(id === 'kanal' ? '#8f9a8a' : '#9d98ad') });
      const top = id === 'kanal' ? std({ map: tex.stone('#a7ad9a') }) : stone;
      ground = [stone, stone, top, stone, stone, stone]; fill = stone; block = std({ map: tex.stone(id === 'kanal' ? '#857565' : '#85809e') });
    }
    return { ground, fill, block };
  }

  buildTiles() {
    const w = this.game.world, lv = this.game.lv, mats = this.materials();
    const lists = { ground: [], fill: [], block: [], platform: [], spikes: [], water: [] };
    for (let r = 0; r < lv.rows; r++) for (let c = 0; c < lv.cols; c++) {
      const k = w.raw(c, r);
      const x = (c + 0.5) * T, y = (r + 0.5) * T;
      if (k === K.ground) {
        const up = w.raw(c, r + 1);
        const covered = (up === K.ground || up === K.block || up === K.secret || up === K.door) && r + 1 < lv.rows;
        lists[covered ? 'fill' : 'ground'].push([x, y]);
      } else if (k === K.block) lists.block.push([x, y]);
      else if (k === K.platform) lists.platform.push([x, y]);
      else if (k === K.spikes) lists.spikes.push([x, y]);
      else if (k === K.water) lists.water.push([x, y, w.raw(c, r + 1) !== K.water]);
      else if (k === K.ladder) this.addLadder(x, y);
      else if (k === K.door) this.addDoor(c, r);
      else if (k === K.secret) this.addSecret(c, r, mats.block);
      else if (k === K.trampoline) this.addTrampoline(c, r);
    }
    const box = new THREE.BoxGeometry(T, T, DEPTH);
    box.translate(0, 0, -DEPTH / 2);
    const inst = (geo, mat, arr, place, shadow = true) => {
      if (!arr.length) return null;
      const m = new THREE.InstancedMesh(geo, mat, arr.length);
      const o = new THREE.Object3D();
      arr.forEach((p, i) => { place(o, p); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
      m.receiveShadow = true; m.castShadow = shadow;
      this.scene.add(m);
      return m;
    };
    const at = (o, p) => { o.position.set(p[0], p[1], 0); };
    inst(box, mats.ground, lists.ground, at);
    inst(box, mats.fill, lists.fill, at);
    inst(box, mats.block, lists.block, at);
    const plank = new THREE.BoxGeometry(T + 1, 14, 70);
    plank.translate(0, T / 2 - 7, -26);
    inst(plank, std({ map: tex.wood() }), lists.platform, at);
    const cone = new THREE.ConeGeometry(7, 26, 6);
    cone.translate(0, -T / 2 + 13, 0);
    const cones = [];
    for (const p of lists.spikes) for (let i = 0; i < 3; i++) for (const z of [-40, -10]) cones.push([p[0] - 16 + i * 16, p[1], z]);
    inst(cone, std({ color: 0xc9ccd2, metalness: 0.8, roughness: 0.3 }), cones, (o, p) => o.position.set(p[0], p[1], p[2]));
    if (lists.water.length) {
      const wbox = new THREE.BoxGeometry(T, T, DEPTH + 40);
      wbox.translate(0, 0, -DEPTH / 2 + 20);
      const wm = std({ color: 0x3f8fc0, transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0.2, depthWrite: false });
      const m = inst(wbox, wm, lists.water, at, false);
      m.renderOrder = 5;
    }
  }

  addLadder(x, y) {
    if (!this.ladderGeo) {
      const parts = [];
      for (const dx of [-14, 14]) { const g = new THREE.BoxGeometry(5, T, 5); g.translate(dx, 0, 0); parts.push(g); }
      for (const dy of [-12, 12]) { const g = new THREE.BoxGeometry(28, 4, 4); g.translate(0, dy, 0); parts.push(g); }
      this.ladderGeo = mergeGeometries(parts);
      this.ladderMat = std({ map: tex.wood() });
    }
    const m = new THREE.Mesh(this.ladderGeo, this.ladderMat);
    m.position.set(x, y, -6);
    m.castShadow = true;
    this.scene.add(m);
  }

  addDoor(c, r) {
    const g = new THREE.Group();
    const door = new THREE.Mesh(new THREE.BoxGeometry(T, T, DEPTH + 20), std({ color: 0x6f4d9a, map: tex.wood() }));
    door.position.z = -DEPTH / 2 + 10;
    door.castShadow = door.receiveShadow = true;
    g.add(door);
    const lock = new THREE.Mesh(new THREE.BoxGeometry(18, 18, 6), std({ color: 0xe2b33c, metalness: 0.8, roughness: 0.3 }));
    lock.position.z = 12;
    g.add(lock);
    g.position.set((c + 0.5) * T, (r + 0.5) * T, 0);
    this.scene.add(g);
    (this.doors ||= new Map()).set(key(c, r), g);
  }

  addSecret(c, r, blockMat) {
    const mat = (Array.isArray(blockMat) ? blockMat[4] : blockMat).clone();
    mat.transparent = true;
    const m = new THREE.Mesh(new THREE.BoxGeometry(T, T, DEPTH + 40), mat);
    m.position.set((c + 0.5) * T, (r + 0.5) * T, -DEPTH / 2 + 20);
    m.renderOrder = 6;
    this.scene.add(m);
    (this.secrets ||= new Map()).set(key(c, r), m);
  }

  addTrampoline(c, r) {
    const t = M.instance('trampoline');
    t.root.position.set((c + 0.5) * T, r * T, ACT_Z - 20);
    t.play('idle');
    this.scene.add(t.root);
    (this.tramps ||= new Map()).set(key(c, r), t);
  }

  /** Klosterneuburg im Hintergrund – je nach Kapitel ein anderer Schauplatz. */
  buildBackground() {
    const id = this.game.def.theme, W = this.game.world.width, s = this.scene, r = seeded(31);
    const add = (o, x, y, z, rot = 0, sc = 1) => { o.position.set(x, y, z); o.rotation.y = rot; o.scale.multiplyScalar(sc); s.add(o); return o; };
    const prop = (name, x, y, z, rot = 0, sc = 1) => add(M.instance(name, { castShadow: z > -400 }).root, x, y, z, rot, sc);
    const floor = (y, color, map) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(W + 12000, 9000), std(map ? { color, map } : { color }));
      if (map) { map.repeat.set((W + 12000) / 300, 30); }
      m.rotation.x = -Math.PI / 2;
      m.position.set(W / 2, y, -DEPTH - 4500);
      m.receiveShadow = true;
      s.add(m);
    };
    const pastel = ['#f2d7a6', '#e9b7a5', '#cfe0c3', '#f4e6b8', '#d9c7e6', '#f6c9a0', '#bfd8e8'];

    if (id === 'stadt') {
      // Unterstadt: Niedermarkt mit Bahnhof Klosterneuburg-Kierling, Stadtplatz mit Pestsäule – oben das Stift
      floor(2 * T, 0x7aa85a, (() => { const t = tex.grass().clone(); t.needsUpdate = true; return t; })());
      const street = new THREE.Mesh(new THREE.PlaneGeometry(W + 4000, 300), std({ map: (() => { const t = tex.stone('#a7a39a').clone(); t.needsUpdate = true; t.repeat.set((W + 4000) / 128, 2.5); return t; })() }));
      street.rotation.x = -Math.PI / 2; street.position.set(W / 2, 2 * T + 1, -DEPTH - 170); street.receiveShadow = true; s.add(street);
      let i = 0;
      for (let x = -300; x < W + 600; x += r.range(185, 235)) {
        const h = add(L.townHouse(pastel[(r() * pastel.length) | 0], r.range(170, 215), r.range(210, 290), 140, i++), x, 2 * T, -DEPTH - 420, r.range(-0.03, 0.03));
        void h;
      }
      for (let x = -200; x < W + 400; x += r.range(260, 420)) prop(['tree1', 'tree2', 'tree3'][(r() * 3) | 0], x, 2 * T, -DEPTH - r.range(250, 330), r() * 6, r.range(0.8, 1.15));
      for (let x = 0; x < W; x += r.range(300, 500)) prop('bush', x, 2 * T, -DEPTH - 60, r() * 6, r.range(0.7, 1.2));
      for (let x = 200; x < W; x += 520) prop('lamp', x, 2 * T, -DEPTH - 30);
      for (let x = 650; x < W; x += 1300) { prop('bench', x, 2 * T, -DEPTH - 80); prop('market', x + 420, 2 * T, -DEPTH - 150, 0.1); }
      add(L.column(300), W * 0.55, 2 * T, -DEPTH - 230);
      add(L.sign('Niedermarkt', 220, 60), 240, 2 * T, -DEPTH - 30);
      add(L.sign('Klosterneuburg-Kierling', 300, 56, '#c8102e'), 760, 2 * T, -DEPTH - 50);
      add(L.sign('Stadtplatz', 200, 60), W * 0.5, 2 * T, -DEPTH - 30);
      const hill = new THREE.Mesh(new THREE.SphereGeometry(1600, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0x5f8f4a }));
      hill.scale.set(1.4, 0.52, 0.45); hill.position.set(W * 0.55, 0, -2350); s.add(hill);
      add(L.stift(), W * 0.55, 800, -2250, 0.05, 1.3);
      add(L.vineyard(2400, 9), W * 0.25, 420, -1900);
      add(L.leopoldsberg(), W * 0.95, 0, -5200, 0, 1.3);
      add(L.kahlenberg(), W * 0.35, 0, -6200, 0, 1.2);
      add(L.hills(W, 3), 0, 0, -4300);
      this.clouds(W, 1500);
    } else if (id === 'dach') {
      // Über den Dächern beim Rathausplatz: Dachlandschaft, das Stift ganz nah, die Donau im Abendlicht
      floor(-300, 0x6c5a52);
      for (let x = -400; x < W + 600; x += r.range(200, 260)) {
        add(L.townHouse(pastel[(r() * pastel.length) | 0], r.range(180, 240), r.range(260, 420), 160, (x | 0)), x, -300, -DEPTH - r.range(200, 420));
      }
      add(L.rathaus(), W * 0.35, -300, -DEPTH - 900, 0, 1.6);
      add(L.sign('Rathausplatz', 230, 62), 300, 2 * T, -DEPTH - 30);
      const st = add(L.stift(), W * 0.5, 120, -1500, -0.08, 1.4);
      st.userData.parallax = 0.15;
      add(L.donau(W), W / 2, -200, -3600);
      add(L.hills(W, 5, 0x5a6d4a), 0, -200, -5200);
      add(L.leopoldsberg(), W * 0.1, -200, -5000, 0, 1.2);
      this.clouds(W, 1700);
    } else if (id === 'fabrik') {
      // Happyland in der Au: Erlebnisbad-Halle mit Glasfront, Rutsche und Palmen
      floor(2 * T, 0x9fd4e6, (() => { const t = tex.tiles().clone(); t.needsUpdate = true; t.repeat.set((W + 12000) / 120, 60); return t; })());
      add(L.poolHall(W), 0, 0, -DEPTH - 60);
      const pool = new THREE.Mesh(new THREE.BoxGeometry(W + 400, 20, 200), std({ color: 0x3fa9d6, transparent: true, opacity: 0.75, roughness: 0.05, metalness: 0.2 }));
      pool.position.set(W / 2, 2 * T - 4, -DEPTH - 190); s.add(pool);
      add(L.sign('Happyland', 220, 64, '#ff7a1a'), 300, 2 * T, -DEPTH - 30);
      add(L.donau(W), W / 2, 0, -3200);
      add(L.hills(W, 11, 0x4f7f45), 0, 0, -4800);
      for (let x = 700; x < W; x += 1100) { const bot = M.instance('robot', { castShadow: true }); bot.play('dance'); add(bot.root, x, 2 * T, -DEPTH - 300, 0.3, 0.8); this.spin.push({ inst: bot }); }
      this.scene.traverse((o) => { if (o.userData.spin) this.spin.push({ obj: o, speed: o.userData.spin }); });
    } else if (id === 'kanal') {
      // Am Kierlingbach: Ufermauern, Brücken, Bäume
      floor(-100, 0x5c6e55);
      const wall = std({ map: (() => { const t = tex.stone('#8b8f80').clone(); t.needsUpdate = true; t.repeat.set((W + 2000) / 128, 3); return t; })() });
      const wm = new THREE.Mesh(new THREE.BoxGeometry(W + 2000, 420, 40), wall);
      wm.position.set(W / 2, 110, -DEPTH - 150); wm.receiveShadow = true; s.add(wm);
      for (let x = 400; x < W; x += 1400) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(200, 34, 8, 20, Math.PI), std({ map: tex.stone('#9a9483') }));
        arch.position.set(x, 320, -DEPTH - 120); s.add(arch);
      }
      for (let x = -200; x < W + 400; x += r.range(220, 320)) prop(['tree1', 'tree2', 'tree3', 'bush'][(r() * 4) | 0], x, 320, -DEPTH - r.range(240, 520), r() * 6);
      for (let x = 0; x < W; x += 600) add(L.townHouse(pastel[(r() * pastel.length) | 0], 200, 240, 140, x | 0), x + 150, 320, -DEPTH - 760);
      add(L.sign('Kierling', 200, 64), 300, 2 * T + 48, -DEPTH - 40);
      add(L.column(220, false), W * 0.45, 320, -DEPTH - 300);
      add(L.sign('Sebastianisäule', 240, 50), W * 0.45 + 160, 320, -DEPTH - 260);
      add(L.stift(), W * 0.6, 420, -3000, 0, 1.1);
      add(L.hills(W, 7, 0x4a6b40), 0, 0, -4600);
    } else {
      // Sturm auf dem Leopoldsberg: Burgmauern, Blick auf Donau und Stadtlichter
      floor(-400, 0x2f3546);
      const wall = std({ map: (() => { const t = tex.stone('#77728a').clone(); t.needsUpdate = true; t.repeat.set((W + 2000) / 128, 4); return t; })() });
      const wm = new THREE.Mesh(new THREE.BoxGeometry(W + 2000, 560, 60), wall);
      wm.position.set(W / 2, -110, -DEPTH - 200); s.add(wm);
      for (let x = 0; x < W + 1000; x += 120) {
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(60, 50, 60), wall);
        merlon.position.set(x, 195, -DEPTH - 200); s.add(merlon);
      }
      add(L.donau(W), W / 2, -400, -3400);
      add(L.sign('Leopoldsberg', 240, 64), 300, 2 * T, -DEPTH - 30);
      const lights = new THREE.Group(), lm = new THREE.MeshBasicMaterial({ color: 0xffd27a });
      const lg = new THREE.SphereGeometry(6, 6, 4);
      for (let i = 0; i < 260; i++) { const m = new THREE.Mesh(lg, lm); m.position.set(r.range(-1000, W + 1000), -390, r.range(-2600, -1800)); lights.add(m); }
      s.add(lights);
      add(L.stift(), W * 0.3, -380, -2400, 0.1, 1.0);
      add(L.kahlenberg(), W * 0.85, -400, -5200, 0, 1.2);
      add(L.hills(W, 9, 0x283348), 0, -400, -5600);
      this.storm = true;
    }
  }

  clouds(W, y) {
    const r = seeded(77);
    this.cloudList = [];
    for (let x = -800; x < W + 1500; x += r.range(700, 1200)) {
      const c = M.instance(r() < 0.5 ? 'cloud1' : 'cloud2', { castShadow: false });
      c.root.position.set(x, y + r.range(-150, 250), r.range(-3600, -2600));
      c.root.scale.multiplyScalar(r.range(2.2, 3.6));
      c.root.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xc8d8e8, emissiveIntensity: 0.55, fog: true }); });
      this.scene.add(c.root);
      this.cloudList.push(c.root);
    }
  }

  buildStatic() {
    const g = this.game;
    // Ziel
    this.exit = M.instance('exit');
    const e = g.lv.exit;
    this.exit.root.position.set((e.col + 0.5) * T, e.row * T, ACT_Z - 20);
    this.scene.add(this.exit.root);
    // Checkpoints
    this.cps = g.checkpoints.map((cp) => {
      const grp = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 96, 8), std({ color: 0xbfc4cc, metalness: 0.6, roughness: 0.4 }));
      pole.position.y = 48; pole.castShadow = true; grp.add(pole);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(40, 26, 2), std({ color: 0xaaaaaa }));
      flag.position.set(22, 30, 0); flag.castShadow = true; grp.add(flag);
      grp.position.set(cp.box.x + 24, cp.box.y, ACT_Z - 24);
      this.scene.add(grp);
      return { cp, grp, flag };
    });
    // Sammelobjekte
    for (const p of g.pickups) {
      const name = p.kind === 'secret' ? 'secret' : p.kind;
      const inst = M.instance(name);
      inst.root.position.set(p.x, p.y - (name === 'coin' ? 15 : 17), ACT_Z);
      this.scene.add(inst.root);
      this.actors.set(p, { inst, kind: 'pickup' });
    }
    // Bewegliche Plattformen
    this.plats = g.platforms.map((p) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, 70), std({ map: tex.metal(), metalness: 0.5, roughness: 0.5 }));
      m.castShadow = m.receiveShadow = true;
      this.scene.add(m);
      return { p, m };
    });
    // Bossarena-Gitter
    if (g.boss) {
      const lv = g.lv, mat = new THREE.MeshStandardMaterial({ color: 0xb48cff, emissive: 0x6a3cff, transparent: true, opacity: 0, depthWrite: false });
      this.barrierMat = mat;
      for (const c of [lv.arenaLeft, lv.arenaRight]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(T * 0.6, lv.rows * T, DEPTH), mat);
        m.position.set((c + 0.5) * T, lv.rows * T / 2, -DEPTH / 2);
        this.scene.add(m);
      }
    }
    // Spieler
    this.hero = M.instance(g.hero);
    this.scene.add(this.hero.root);
    this.heroYaw = -0.4;
    // Käseköder
    const cheese = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 16, 3, 1, false, 0, Math.PI * 0.5), std({ color: 0xffd23f }));
    cheese.rotation.x = Math.PI / 2;
    this.cheese = new THREE.Group(); this.cheese.add(cheese); cheese.position.y = 8;
    this.cheese.visible = false;
    this.scene.add(this.cheese);
  }

  // ------------------------------------------------------------ Aktualisierung pro Bild
  update(dt) {
    const g = this.game;
    this.time += dt;
    this.syncHero(dt);
    this.syncEnemies(dt);
    this.syncBoss(dt);
    this.syncHazards();
    this.syncObjects(dt);
    for (const sp of this.spin) { if (sp.obj) sp.obj.rotation.y += sp.speed * dt; if (sp.inst) sp.inst.update(dt); }
    if (this.cloudList) for (const c of this.cloudList) { c.position.x += dt * 12; if (c.position.x > g.world.width + 2000) c.position.x = -1500; }
    for (const t of (this.tramps || new Map()).values()) t.update(dt);
    if (this.storm) this.hemi.intensity = this.theme.hemi[2] + g.flash * 3;
  }

  syncHero(dt) {
    const p = this.game.player, h = this.hero;
    h.root.position.set(midX(p.box), p.box.y - 1, ACT_Z);
    const target = p.facing > 0 ? -0.4 : Math.PI + 0.4;
    let d = target - this.heroYaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.heroYaw += d * Math.min(1, dt * 14);
    h.root.rotation.y = this.heroYaw;
    const a = p.anim;
    let anim = a, speed = 1;
    if (a === 'run') { anim = Math.abs(p.vx) > p.d.run * 0.6 || p.inWater ? 'run' : 'walk'; speed = p.inWater ? 0.6 : 1; }
    if (a === 'climb') speed = Math.abs(p.vy) > 1 || p.wallSide ? 1 : 0;
    h.play(anim, { once: a === 'attack' || a === 'hurt', speed });
    h.root.scale.set(1, p.sliding ? 0.6 : 1, 1);
    h.root.visible = !(p.invul > 0 && !p.cheering && Math.floor(p.invul * 12) % 2 === 0);
    h.update(dt);
  }

  syncEnemies(dt) {
    const g = this.game;
    for (const e of g.enemies) {
      let a = this.actors.get(e);
      const near = Math.abs(midX(e.box) - g.cam.x) < g.VW * 1.1;
      if (!a) {
        if (!near || (!e.alive && e.dying <= 0)) continue;
        const inst = M.instance(e.kind);
        this.scene.add(inst.root);
        a = { inst, kind: 'enemy', yaw: e.facing > 0 ? -0.3 : Math.PI + 0.3, dead: false };
        this.actors.set(e, a);
      }
      const r = a.inst.root;
      if (!e.alive && e.dying <= 0) { this.scene.remove(r); this.actors.delete(e); continue; }
      r.visible = near;
      if (!near) continue;
      r.position.set(midX(e.box), e.box.y, ACT_Z - 4);
      const target = e.kind === 'shooter' ? (e.facing > 0 ? 0 : Math.PI) : (e.facing > 0 ? -0.3 : Math.PI + 0.3);
      a.yaw += (target - a.yaw) * Math.min(1, dt * 10);
      r.rotation.y = a.yaw;
      if (!e.alive) {
        if (!a.dead) { a.dead = true; a.inst.play('death', { once: true, fade: 0.05 }); }
        const k = Math.max(0, e.dying / 0.4);
        r.scale.setScalar(0.3 + 0.7 * k);
      } else if (e.kind === 'shooter') {
        r.scale.set(1, e.firing > 0 ? 0.9 : 1, 1);
      } else {
        a.inst.play(e.kind === 'jumper' ? (e.grounded ? 'idle' : 'move') : (e.kind === 'walker' && e.distracted > 0 && Math.abs(e.vx) < 1) ? 'idle' : 'move');
      }
      a.inst.update(dt);
    }
  }

  syncBoss(dt) {
    const b = this.game.boss;
    if (!b) return;
    if (!this.bossInst) {
      this.bossInst = M.instance(b.kind);
      this.scene.add(this.bossInst.root);
      this.bossYaw = Math.PI + 0.3;
      const glow = new THREE.Mesh(new THREE.SphereGeometry(22, 16, 12), new THREE.MeshStandardMaterial({ color: 0xfff3a0, emissive: 0xffd200, emissiveIntensity: 2 }));
      glow.visible = false;
      this.bossGlow = glow;
      this.scene.add(glow);
      this.stars = new THREE.Group();
      const sm = new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffc000, emissiveIntensity: 1.5 });
      for (let i = 0; i < 4; i++) { const st = new THREE.Mesh(new THREE.OctahedronGeometry(9), sm); this.stars.add(st); }
      this.scene.add(this.stars);
    }
    const inst = this.bossInst, r = inst.root, s = b.state;
    r.position.set(midX(b.box) + b.jitter, b.box.y, ACT_Z - 30);
    const target = b.facing > 0 ? -0.3 : Math.PI + 0.3;
    let d = target - this.bossYaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.bossYaw += d * Math.min(1, dt * 6);
    r.rotation.y = this.bossYaw;
    const map = { intro: 'intro', walk: 'move', hover: 'move', windup: 'idle', aim: 'move', charge: 'charge', swoop: 'charge', hop: 'hop', stunned: 'stunned', hurt: 'hurt', rise: 'move', defeated: 'death' };
    inst.play(map[s] || 'idle', { once: s === 'defeated' || s === 'hurt' || s === 'hop', speed: s === 'stunned' ? 0.5 : 1 });
    inst.update(dt);
    r.visible = b.fade > 0.02;
    if (s === 'defeated') r.scale.setScalar(Math.max(0.05, b.fade));
    const stunned = s === 'stunned';
    this.stars.visible = stunned;
    const top = b.box.y + b.box.h + 20;
    if (stunned) this.stars.children.forEach((st, i) => {
      const ang = this.time * 3 + i * Math.PI / 2;
      st.position.set(midX(b.box) + Math.cos(ang) * 50, top + Math.sin(ang * 2) * 6, ACT_Z - 30 + Math.sin(ang) * 50);
      st.rotation.y += dt * 4;
    });
    this.bossGlow.visible = stunned && b.kind === 'roborumpel';
    this.bossGlow.position.set(midX(b.box), b.box.y + b.box.h - 10, ACT_Z);
    if (this.barrierMat) this.barrierMat.opacity = (this.game.barrierAlpha || 0) * 0.45;
  }

  syncHazards() {
    const g = this.game;
    this.hz ||= new Map();
    const seen = new Set();
    for (const h of g.hazards) {
      seen.add(h);
      let o = this.hz.get(h);
      if (!o) {
        if (h.kind === 'ball') o = M.instance('ball').root;
        else if (h.kind === 'bomb') o = M.instance('bomb').root;
        else if (h.kind === 'bolt') o = new THREE.Mesh(new THREE.IcosahedronGeometry(13, 1), new THREE.MeshStandardMaterial({ color: 0xfff06a, emissive: 0xffc400, emissiveIntensity: 2 }));
        else { o = new THREE.Mesh(new THREE.TorusGeometry(22, 8, 6, 12, Math.PI), new THREE.MeshStandardMaterial({ color: 0xff8c26, emissive: 0xff5a00, emissiveIntensity: 1 })); }
        this.scene.add(o);
        this.hz.set(h, o);
      }
      const ground = h.kind === 'ball' || h.kind === 'bomb';
      o.position.set(midX(h.box), ground ? h.box.y : midY(h.box) - (h.kind === 'shockwave' ? 13 : 0), ACT_Z);
      if (h.kind === 'bolt') o.rotation.set(h.rot, h.rot * 0.7, 0);
    }
    for (const [h, o] of this.hz) if (!seen.has(h)) { this.scene.remove(o); this.hz.delete(h); }
  }

  syncObjects(dt) {
    const g = this.game;
    for (const [p, a] of this.actors) {
      if (a.kind !== 'pickup') continue;
      if (p.taken) { if (a.inst.root.parent) this.scene.remove(a.inst.root); continue; }
      const r = a.inst.root;
      r.rotation.y = p.t * (p.kind === 'coin' ? 2.6 : 1.2);
      r.position.y = p.y - 16 + (p.kind === 'coin' ? 0 : Math.sin(p.t * 2.2) * 4);
      const glow = p.glow > 0;
      if (glow !== a.glow) {
        a.glow = glow;
        r.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(glow ? 0xffcc33 : 0x000000); o.material.emissiveIntensity = glow ? 0.8 : 0; } });
      }
    }
    this.exit.root.visible = g.exitVisible;
    if (g.exitVisible) this.exit.root.scale.setScalar(Math.max(0.1, 1 - (g.exitPop || 0) * 2));
    for (const c of this.cps) {
      c.flag.material.color.set(c.cp.active ? 0x4dba4d : 0xaaaaaa);
      c.flag.position.y = c.cp.active ? 80 : 30;
      c.flag.rotation.y = Math.sin(this.time * 4) * 0.2;
    }
    for (const { p, m } of this.plats) m.position.set(p.x + p.w / 2, p.y + p.h / 2, -22);
    if (this.doors) for (const [k, d] of this.doors) {
      if (g.world.openDoors.has(k)) { d.position.y += dt * 120; d.scale.multiplyScalar(Math.max(0, 1 - dt * 3)); if (d.scale.x < 0.05) { this.scene.remove(d); this.doors.delete(k); } }
    }
    if (this.secrets) for (const [k, m] of this.secrets) m.material.opacity = g.secretAlpha.get(k) ?? 1;
    if (this.tramps) for (const [k, t] of this.tramps) if (g.trampSquash.has(k) && !t.bouncing) { t.bouncing = true; t.play('bounce', { once: true, fade: 0.05 }); setTimeout(() => { t.bouncing = false; t.play('idle'); }, 500); }
    this.cheese.visible = !!g.decoy;
    if (g.decoy) { this.cheese.position.set(g.decoy.x, g.decoy.y, ACT_Z); this.cheese.rotation.y += dt; }
  }

  // ------------------------------------------------------------ Kamera & Ausgabe
  resize(cssW, cssH, dpr, VW) {
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(cssW, cssH, false);
    this.camera.aspect = VW / VH;
    this.camera.updateProjectionMatrix();
  }

  render(cam, shakeX, shakeY) {
    const c = this.camera;
    c.position.set(cam.x - shakeX, cam.y + shakeY, DIST);
    c.lookAt(cam.x - shakeX, cam.y + shakeY, 0);
    const d = this.sunDir;
    this.sun.position.set(cam.x + d.x * 1200, cam.y + d.y * 1200, d.z * 1200);
    this.sun.target.position.set(cam.x, cam.y - 150, -100);
    this.renderer.render(this.scene, c);
  }

  dispose() {
    this.scene.traverse((o) => {
      if (o.isMesh || o.isInstancedMesh) {
        o.geometry?.dispose?.();
      }
    });
    this.renderer.dispose();
  }
}
