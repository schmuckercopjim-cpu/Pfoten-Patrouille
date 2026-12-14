// Nachgebaute Wahrzeichen von Klosterneuburg (vereinfacht, aus Grundformen):
// Stift mit Kaiserkrone- und Erzherzogshut-Kuppel, Stiftskirche mit zwei Türmen,
// Leopoldsberg, Kahlenberg-Sendemast, Donau, Wienerwald-Hügel und Weingärten.
import * as THREE from '../three/three.module.js';
import { tex } from './textures.js';
import { seeded } from '../art.js';

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });
const GOLD = std({ color: 0xe2b33c, metalness: 0.8, roughness: 0.3 });
const COPPER = () => std({ map: tex.copper(), roughness: 0.6 });

function mesh(geo, mat, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow; m.receiveShadow = true;
  return m;
}

/** Satteldach als Prisma über einer Box (Breite w, Tiefe d, Höhe h). */
function gableRoof(w, d, h, mat) {
  const shape = new THREE.Shape();
  shape.moveTo(-d / 2, 0); shape.lineTo(d / 2, 0); shape.lineTo(0, h); shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
  geo.rotateY(Math.PI / 2);
  geo.translate(-w / 2, 0, 0);
  return new THREE.Mesh(geo, mat);
}

/** Krone auf einer Kuppel: goldener Reif mit Zacken, Bügel und Kreuz. */
function crown(r, archducal = false) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(r, r * 0.92, r * 0.5, 16), GOLD, 0, r * 0.25, 0));
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    g.add(mesh(new THREE.ConeGeometry(r * 0.16, r * 0.45, 6), GOLD, Math.cos(a) * r * 0.9, r * 0.72, Math.sin(a) * r * 0.9));
  }
  if (archducal) {
    // Erzherzogshut: rote Haube mit Hermelinrand
    g.add(mesh(new THREE.SphereGeometry(r * 0.85, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0xb3262e }), 0, r * 0.45, 0));
    const fur = mesh(new THREE.TorusGeometry(r * 0.98, r * 0.14, 8, 20), std({ color: 0xf5f2ea }), 0, r * 0.15, 0);
    fur.rotation.x = Math.PI / 2;
    g.add(fur);
  } else {
    for (let i = 0; i < 2; i++) {
      const arch = mesh(new THREE.TorusGeometry(r * 0.82, r * 0.07, 6, 16, Math.PI), GOLD, 0, r * 0.5, 0);
      arch.rotation.y = i * Math.PI / 2;
      g.add(arch);
    }
  }
  g.add(mesh(new THREE.SphereGeometry(r * 0.18, 10, 8), GOLD, 0, r * 1.45, 0));
  g.add(mesh(new THREE.BoxGeometry(r * 0.08, r * 0.5, r * 0.08), GOLD, 0, r * 1.8, 0));
  g.add(mesh(new THREE.BoxGeometry(r * 0.3, r * 0.08, r * 0.08), GOLD, 0, r * 1.85, 0));
  return g;
}

export function dome(r, h, crownType) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(r * 0.95, r * 1.0, h * 0.5, 20), std({ map: tex.facade('#efe3c7', 6, 1) }), 0, h * 0.25, 0));
  g.add(mesh(new THREE.SphereGeometry(r, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), COPPER(), 0, h * 0.5, 0));
  g.add(mesh(new THREE.CylinderGeometry(r * 0.22, r * 0.25, r * 0.4, 12), COPPER(), 0, h * 0.5 + r * 0.95, 0));
  const c = crown(r * 0.38, crownType === 'hut');
  c.position.y = h * 0.5 + r * 1.12;
  g.add(c);
  return g;
}

/** Stift Klosterneuburg: barocker Kaisertrakt mit zwei Kuppeln + Stiftskirche mit Doppelturm. */
export function stift() {
  const g = new THREE.Group();
  const wallMat = std({ map: tex.facade('#efe3c7', 4, 3) });
  wallMat.map = wallMat.map.clone(); wallMat.map.needsUpdate = true; wallMat.map.repeat.set(6, 1);
  const roofMat = std({ color: 0x5d6b70, roughness: 0.7 });
  // Kaisertrakt
  g.add(mesh(new THREE.BoxGeometry(900, 230, 170), wallMat, 0, 115, 0));
  const roof = gableRoof(900, 170, 70, roofMat); roof.position.y = 230; g.add(roof);
  // Mittelrisalit
  const midMat = std({ map: tex.facade('#f4ead2', 3, 3) });
  g.add(mesh(new THREE.BoxGeometry(220, 260, 190), midMat, 0, 130, 10));
  const tri = gableRoof(220, 190, 60, roofMat); tri.position.set(0, 260, 10); g.add(tri);
  // Eckpavillons mit Kuppeln: Kaiserkrone (rechts) und Erzherzogshut (links)
  for (const [x, type] of [[-410, 'hut'], [410, 'krone']]) {
    g.add(mesh(new THREE.BoxGeometry(150, 270, 200), midMat, x, 135, 0));
    const d = dome(80, 120, type);
    d.position.set(x, 270, 0);
    g.add(d);
  }
  // Stiftskirche mit zwei neugotischen Türmen (links dahinter)
  const church = new THREE.Group();
  const stone = std({ color: 0xd8d2c4 });
  church.add(mesh(new THREE.BoxGeometry(160, 200, 340), stone, 0, 100, -40));
  const cr = gableRoof(340, 160, 90, std({ map: tex.roof() })); cr.rotation.y = Math.PI / 2; cr.position.set(0, 200, -40); church.add(cr);
  for (const dx of [-55, 55]) {
    church.add(mesh(new THREE.BoxGeometry(60, 330, 60), stone, dx, 165, 150));
    church.add(mesh(new THREE.CylinderGeometry(26, 32, 60, 8), stone, dx, 360, 150));
    church.add(mesh(new THREE.ConeGeometry(30, 170, 8), std({ color: 0x6e7f7a }), dx, 475, 150));
    church.add(mesh(new THREE.BoxGeometry(4, 40, 4), GOLD, dx, 575, 150));
    church.add(mesh(new THREE.BoxGeometry(18, 4, 4), GOLD, dx, 585, 150));
  }
  church.position.set(-700, 0, -80);
  g.add(church);
  return g;
}

/** Leopoldsberg mit Kirche und Burgmauer auf dem Gipfel. */
export function leopoldsberg() {
  const g = new THREE.Group();
  const hill = mesh(new THREE.SphereGeometry(1400, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0x3f6b37 }), 0, -200, 0, false);
  hill.scale.set(1, 0.55, 0.5);
  g.add(hill);
  const stone = std({ color: 0xd9d3c3 });
  const top = new THREE.Group();
  top.add(mesh(new THREE.BoxGeometry(320, 60, 160), std({ map: tex.stone('#b9b2a2') }), 0, 30, 0));
  top.add(mesh(new THREE.BoxGeometry(140, 120, 100), stone, 0, 120, 0));
  top.add(mesh(new THREE.SphereGeometry(50, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), COPPER(), 0, 180, 0));
  for (const dx of [-60, 60]) {
    top.add(mesh(new THREE.BoxGeometry(34, 170, 34), stone, dx, 145, 30));
    top.add(mesh(new THREE.ConeGeometry(24, 60, 4), COPPER(), dx, 260, 30));
  }
  top.position.y = 540;
  g.add(top);
  return g;
}

/** Sendemast am Kahlenberg (rot-weiß). */
export function kahlenberg() {
  const g = new THREE.Group();
  const hill = mesh(new THREE.SphereGeometry(1300, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0x46703c }), 0, -200, 0, false);
  hill.scale.set(1, 0.5, 0.5);
  g.add(hill);
  for (let i = 0; i < 8; i++) {
    g.add(mesh(new THREE.CylinderGeometry(10 - i * 0.8, 11 - i * 0.8, 60, 8), std({ color: i % 2 ? 0xffffff : 0xd8332c }), 0, 450 + i * 60, 0, false));
  }
  return g;
}

/** Wienerwald-Hügel mit Weingärten als ferner Hintergrund. */
export function hills(width, seed = 1, color = 0x4e7d43) {
  const g = new THREE.Group();
  const r = seeded(seed);
  for (let x = -600; x < width + 600; x += r.range(700, 1100)) {
    const s = r.range(900, 1500);
    const h = mesh(new THREE.SphereGeometry(s, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: new THREE.Color(color).offsetHSL(r.range(-0.02, 0.02), 0, r.range(-0.06, 0.04)) }), x, -150, r.range(-400, 0), false);
    h.scale.set(1, r.range(0.28, 0.45), 0.6);
    g.add(h);
  }
  return g;
}

/** Weingarten-Reihen (Klosterneuburg ist eine Weinstadt). */
export function vineyard(w, rows = 6) {
  const g = new THREE.Group();
  const mat = std({ color: 0x4f8a35 });
  const geo = new THREE.BoxGeometry(w, 26, 16);
  for (let i = 0; i < rows; i++) g.add(mesh(geo, mat, 0, 13 + i * 4, -i * 46, false));
  return g;
}

/** Die Donau: breite Wasserfläche mit Gegenufer. */
export function donau(width) {
  const g = new THREE.Group();
  const water = new THREE.Mesh(new THREE.PlaneGeometry(width + 4000, 1800), std({ map: tex.water(), roughness: 0.15, metalness: 0.3, color: 0x9ccfe8 }));
  water.rotation.x = -Math.PI / 2;
  g.add(water);
  const bank = mesh(new THREE.BoxGeometry(width + 4000, 40, 300), std({ color: 0x5b8a46 }), 0, 0, -1050, false);
  g.add(bank);
  return g;
}

/** Bürgerhaus im Stil der Klosterneuburger Altstadt: Putzfassade, Gesimse, plastische Fenster, Tür, Dach mit Gaupen. */
export function townHouse(color, w = 160, h = 220, d = 140, seed = 1) {
  const g = new THREE.Group();
  const r = seeded(seed);
  const wall = std({ color: new THREE.Color(color), roughness: 0.95 });
  g.add(mesh(new THREE.BoxGeometry(w, h, d), wall, 0, h / 2, 0));
  const trim = std({ color: 0xfbf7ee });
  // Sockel und Gesimse
  g.add(mesh(new THREE.BoxGeometry(w + 4, 26, d + 4), std({ color: new THREE.Color(color).multiplyScalar(0.8) }), 0, 13, 0));
  const floors = Math.max(2, Math.round((h - 30) / 85));
  const fh = (h - 30) / floors;
  for (let f = 1; f <= floors; f++) g.add(mesh(new THREE.BoxGeometry(w + 6, 6, d + 6), trim, 0, 26 + f * fh - 3, 0, false));
  // Fenster mit Rahmen, Glas und Sprossen
  const cols = Math.max(2, Math.round(w / 60));
  const glass = std({ color: 0x2a3a4c, roughness: 0.15, metalness: 0.4 });
  const shut = r() < 0.5 ? std({ color: 0x2f6b46 }) : null;
  for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
    const x = -w / 2 + (c + 0.5) * (w / cols), y = 26 + f * fh + fh * 0.55;
    if (f === 0 && c === Math.floor(cols / 2)) {
      g.add(mesh(new THREE.BoxGeometry(30, 52, 4), std({ color: 0x5a3a22 }), x, 26 + 26, d / 2 + 1, false));
      g.add(mesh(new THREE.BoxGeometry(36, 4, 6), trim, x, 26 + 54, d / 2 + 2, false));
      continue;
    }
    g.add(mesh(new THREE.BoxGeometry(30, 44, 4), trim, x, y, d / 2 + 1, false));
    g.add(mesh(new THREE.BoxGeometry(24, 38, 3), glass, x, y, d / 2 + 2, false));
    g.add(mesh(new THREE.BoxGeometry(2, 38, 2), trim, x, y, d / 2 + 4, false));
    g.add(mesh(new THREE.BoxGeometry(24, 2, 2), trim, x, y + 4, d / 2 + 4, false));
    g.add(mesh(new THREE.BoxGeometry(34, 5, 8), trim, x, y - 24, d / 2 + 3, false));
    if (shut) for (const sx of [-20, 20]) g.add(mesh(new THREE.BoxGeometry(9, 40, 3), shut, x + sx, y, d / 2 + 2, false));
  }
  // Dach
  const roof = gableRoof(w + 12, d + 18, h * 0.38, std({ map: tex.roof() }));
  roof.position.y = h;
  g.add(roof);
  if (w > 150) for (const dx of [-w / 4, w / 4]) {
    const dorm = mesh(new THREE.BoxGeometry(26, 24, 30), trim, dx, h + h * 0.1, d / 4);
    g.add(dorm);
  }
  g.add(mesh(new THREE.BoxGeometry(18, 40, 18), std({ color: 0x8a5a48 }), w * 0.3, h + h * 0.3, -d / 6));
  return g;
}

/** Säule mit Figur (Pestsäule am Stadtplatz bzw. Sebastianisäule in Kierling, vereinfacht). */
export function column(h = 320, cloud = true) {
  const g = new THREE.Group();
  const stone = std({ map: tex.stone('#d6d0c2') });
  g.add(mesh(new THREE.BoxGeometry(110, 30, 110), stone, 0, 15, 0));
  g.add(mesh(new THREE.BoxGeometry(80, 60, 80), stone, 0, 60, 0));
  g.add(mesh(new THREE.CylinderGeometry(16, 20, h, 12), stone, 0, 90 + h / 2, 0));
  if (cloud) for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    g.add(mesh(new THREE.SphereGeometry(22, 10, 8), stone, Math.cos(a) * 18, 90 + h * 0.55 + (i % 2) * 30, Math.sin(a) * 18));
  }
  const fig = new THREE.Group();
  fig.add(mesh(new THREE.CylinderGeometry(9, 16, 56, 10), GOLD, 0, 28, 0));
  fig.add(mesh(new THREE.SphereGeometry(9, 10, 8), GOLD, 0, 64, 0));
  fig.add(mesh(new THREE.TorusGeometry(13, 2, 6, 16), GOLD, 0, 70, -4));
  fig.position.y = 90 + h;
  g.add(fig);
  return g;
}

/** Rathaus am Rathausplatz: barocke Fassade mit Mittelgiebel und Uhr (vereinfacht). */
export function rathaus() {
  const g = new THREE.Group();
  const wall = std({ color: 0xf3e1b3 });
  const trim = std({ color: 0xffffff });
  const w = 460, h = 300, d = 160;
  g.add(mesh(new THREE.BoxGeometry(w, h, d), wall, 0, h / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(w + 6, 34, d + 6), std({ color: 0xc9b07c }), 0, 17, 0));
  for (let f = 0; f < 3; f++) for (let c = 0; c < 7; c++) {
    const x = -w / 2 + (c + 0.5) * (w / 7), y = 70 + f * 85;
    if (f === 0 && c === 3) { g.add(mesh(new THREE.BoxGeometry(56, 80, 6), std({ color: 0x5c3b24 }), x, 74, d / 2 + 2)); continue; }
    g.add(mesh(new THREE.BoxGeometry(36, 52, 4), trim, x, y, d / 2 + 1, false));
    g.add(mesh(new THREE.BoxGeometry(28, 44, 3), std({ color: 0x2a3a4c, roughness: 0.15 }), x, y, d / 2 + 2, false));
    g.add(mesh(new THREE.BoxGeometry(42, 8, 8), trim, x, y + 32, d / 2 + 3, false));
  }
  for (const x of [-w / 2 + 6, w / 2 - 6, -70, 70]) g.add(mesh(new THREE.BoxGeometry(14, h, 10), std({ color: 0xe6cf98 }), x, h / 2, d / 2 + 4, false));
  const gable = new THREE.Shape(); gable.moveTo(-90, 0); gable.lineTo(90, 0); gable.quadraticCurveTo(60, 50, 0, 90); gable.quadraticCurveTo(-60, 50, -90, 0);
  const gg = new THREE.ExtrudeGeometry(gable, { depth: 20, bevelEnabled: false });
  g.add(mesh(gg, wall, 0, h, d / 2 - 20));
  const clock = mesh(new THREE.CylinderGeometry(22, 22, 4, 24), std({ color: 0xffffff }), 0, h + 40, d / 2 + 2);
  clock.rotation.x = Math.PI / 2; g.add(clock);
  g.add(mesh(new THREE.BoxGeometry(3, 18, 2), std({ color: 0x111111 }), 0, h + 46, d / 2 + 5));
  g.add(mesh(new THREE.BoxGeometry(14, 3, 2), std({ color: 0x111111 }), 5, h + 40, d / 2 + 5));
  const roof = gableRoof(w + 10, d + 20, 90, std({ color: 0x5d6b70 }));
  roof.position.y = h; g.add(roof);
  g.add(mesh(new THREE.CylinderGeometry(14, 18, 70, 8), COPPER(), 0, h + 110, 0));
  g.add(mesh(new THREE.ConeGeometry(18, 50, 8), COPPER(), 0, h + 170, 0));
  return g;
}

/** Erlebnisbad-Halle (Happyland): Glasfront, Stahlbögen, Rutsche, Palmen-Kübel. */
export function poolHall(width) {
  const g = new THREE.Group();
  const glass = std({ color: 0xbfe6f5, transparent: true, opacity: 0.5, roughness: 0.1, metalness: 0.3 });
  g.add(mesh(new THREE.BoxGeometry(width + 2000, 900, 10), glass, width / 2, 450, -300, false));
  const steel = std({ color: 0xe8edf2, metalness: 0.6, roughness: 0.35 });
  for (let x = -200; x < width + 600; x += 260) {
    g.add(mesh(new THREE.BoxGeometry(14, 900, 14), steel, x, 450, -290, false));
    const arch = mesh(new THREE.TorusGeometry(130, 6, 6, 20, Math.PI), steel, x + 130, 700, -280, false);
    g.add(arch);
  }
  const slideMat = std({ color: 0xff6a3d, roughness: 0.4 });
  for (let x = 500; x < width; x += 1800) {
    const pts = [];
    for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push(new THREE.Vector3(x + Math.sin(t * 9) * 90, 620 - t * 520, -200 + Math.cos(t * 9) * 60)); }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 18, 10, false), slideMat);
    g.add(tube);
    g.add(mesh(new THREE.BoxGeometry(14, 640, 14), steel, x, 320, -230, false));
  }
  const pot = std({ color: 0x9a6b44 }), leaf = std({ color: 0x3f8f3a });
  for (let x = 250; x < width; x += 700) {
    const p = new THREE.Group();
    p.add(mesh(new THREE.CylinderGeometry(22, 16, 36, 10), pot, 0, 18, 0));
    p.add(mesh(new THREE.CylinderGeometry(5, 7, 140, 6), std({ color: 0x7a5a3a }), 0, 100, 0));
    for (let k = 0; k < 6; k++) { const l = mesh(new THREE.ConeGeometry(14, 90, 4), leaf, 0, 170, 0); l.rotation.z = 1.2; l.rotation.y = k; l.geometry.translate(0, 45, 0); p.add(l); }
    p.position.set(x, 96, -170);
    g.add(p);
  }
  return g;
}

/** Schild mit Text (z. B. Ortsname). */
export function sign(text, w = 220, h = 60, bg = '#1f5fa8', fg = '#ffffff') {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = fg; x.lineWidth = 10; x.strokeRect(12, 12, c.width - 24, c.height - 24);
  x.fillStyle = fg; x.font = `bold ${Math.round(c.height * 0.45)}px Helvetica, Arial, sans-serif`;
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, c.width / 2, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(6, 120, 6), std({ color: 0x777777 }), -w / 2 + 10, 60, 0));
  g.add(mesh(new THREE.BoxGeometry(6, 120, 6), std({ color: 0x777777 }), w / 2 - 10, 60, 0));
  g.add(mesh(new THREE.BoxGeometry(w, h, 4), [std({ color: 0xcccccc }), std({ color: 0xcccccc }), std({ color: 0xcccccc }), std({ color: 0xcccccc }), std({ map: t }), std({ color: 0xcccccc })], 0, 120 + h / 2, 0));
  return g;
}

/** Industriehalle (für die Spielzeugfabrik): Rückwand mit Fenstern, Rohre, Zahnräder. */
export function factoryHall(width) {
  const g = new THREE.Group();
  const wall = std({ map: tex.brick('#8a4b3a') });
  wall.map = wall.map.clone(); wall.map.needsUpdate = true; wall.map.repeat.set(width / 128, 6);
  g.add(mesh(new THREE.BoxGeometry(width + 2000, 900, 20), wall, width / 2, 450, -260, false));
  const glass = std({ color: 0x9fd0e8, emissive: 0x335566, roughness: 0.2 });
  for (let x = 0; x < width; x += 300) g.add(mesh(new THREE.BoxGeometry(160, 200, 6), glass, x, 520, -248, false));
  const pipeMat = std({ color: 0xb0b6bd, metalness: 0.6, roughness: 0.4 });
  for (let i = 0; i < 3; i++) {
    const p = mesh(new THREE.CylinderGeometry(14, 14, width + 2000, 12), pipeMat, width / 2, 200 + i * 90, -230 + i * 8, false);
    p.rotation.z = Math.PI / 2;
    g.add(p);
  }
  const gearMat = std({ color: 0xc98b2a, metalness: 0.7, roughness: 0.35 });
  for (let x = 200; x < width; x += 650) {
    const gear = new THREE.Group();
    gear.add(mesh(new THREE.CylinderGeometry(90, 90, 18, 24), gearMat, 0, 0, 0, false));
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2;
      gear.add(mesh(new THREE.BoxGeometry(22, 18, 26), gearMat, Math.cos(a) * 100, 0, Math.sin(a) * 100, false));
    }
    gear.rotation.x = Math.PI / 2;
    gear.position.set(x, 380, -220);
    gear.userData.spin = (x / 650) % 2 ? 0.4 : -0.4;
    g.add(gear);
  }
  return g;
}
