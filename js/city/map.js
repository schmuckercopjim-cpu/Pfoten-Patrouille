// Klosterneuburg nach OpenStreetMap (Kartendaten © OpenStreetMap-Mitwirkende, ODbL).
// 1 Einheit = 1 Meter. Ursprung: Stiftskirche. x = Osten, z = Süden (Norden ist -z).
// Gebäude, Straßen, Wege, Flächen stammen aus assets/city/klosterneuburg.json (tools/osm_to_city.py).
// Das Gelände (Stiftsterrasse) ist nachmodelliert, weil OSM keine Höhen enthält.

export const MAP_VERSION = 2;
export const BOUNDS = { minX: -680, maxX: 680, minZ: -420, maxZ: 460 };
export const DONAU_Z = -700;

export const PLACES = [
  { id: 'rathausplatz', name: 'Rathausplatz', x: -55, z: 245, r: 48 },
  { id: 'stiftsplatz', name: 'Stiftsplatz', x: -35, z: 85, r: 32 },
  { id: 'leopoldihof', name: 'Leopoldihof', x: -5, z: -55, r: 26 },
  { id: 'stift', name: 'Stift Klosterneuburg', x: 45, z: 20, r: 95 },
  { id: 'konventgarten', name: 'Konventgarten', x: 150, z: 125, r: 35 },
  { id: 'stadtplatz', name: 'Stadtplatz', x: -185, z: -205, r: 60 },
  { id: 'niedermarkt', name: 'Niedermarkt', x: -25, z: -240, r: 32 },
  { id: 'bahnhof', name: 'Bahnhof Klosterneuburg-Kierling', x: 50, z: -212, r: 28 },
  { id: 'happyland', name: 'Happyland', x: 280, z: -245, r: 75 },
  { id: 'aupark', name: 'Aupark', x: 470, z: 200, r: 120 },
  { id: 'kierlingtal', name: 'Kierlinger Straße', x: -520, z: 25, r: 90 },
];

export const PAWS = [
  { x: -63, z: 252, hint: 'bei der Mariensäule am Rathausplatz' },
  { x: -36, z: 270, hint: 'vor dem Rathaus' },
  { x: -29, z: 70, hint: 'bei der Tutzsäule am Stiftsplatz' },
  { x: 6, z: -40, hint: 'beim Leopoldsbrunnen im Leopoldihof' },
  { x: -82, z: 75, hint: 'bei der Sebastianikapelle' },
  { x: -168, z: -220, hint: 'bei der Pestsäule am Stadtplatz' },
  { x: -305, z: -64, hint: 'bei der Prandtsäule' },
  { x: -24, z: -236, hint: 'am Niedermarkt' },
  { x: 48, z: -210, hint: 'am Bahnsteig' },
  { x: 300, z: -262, hint: 'beim Happyland' },
  { x: 512, z: 130, hint: 'beim Bienenstock im Aupark' },
  { x: 150, z: 122, hint: 'im Konventgarten' },
];

const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

// Echte Geländehöhen: EU-DEM v1.1 (Copernicus Land Monitoring Service, 25 m), abgefragt über api.opentopodata.org.
// Raster 60 m, x von -690 bis 690, z von -450 bis 450; Werte in Metern über 166 m Seehöhe.
const DEM = { x0: -690, z0: -450, step: 60, nx: 24, nz: 16, base: 166, h: [30.5, 27.3, 23.8, 21.7, 20.4, 18.3, 16.3, 14.7, 12.3, 8.7, 2.6, 1.0, 0.4, 0.0, 0.7, 1.7, 3.3, 5.4, 10.0, 11.3, 9.3, 4.2, 0.9, 2.9, 29.3, 26.7, 23.6, 20.8, 19.4, 18.0, 15.3, 14.0, 13.0, 9.6, 4.3, 1.4, 0.8, 0.3, 1.1, 1.9, 3.2, 4.7, 6.2, 8.2, 7.5, 8.0, 3.1, 0.9, 30.2, 27.0, 23.9, 20.8, 19.6, 18.3, 14.1, 12.4, 12.8, 10.2, 5.8, 1.6, 0.9, 1.2, 2.4, 2.6, 3.0, 3.5, 4.5, 5.5, 6.2, 7.9, 7.7, 3.0, 31.7, 27.8, 24.5, 21.8, 19.8, 17.9, 13.2, 11.2, 11.5, 10.3, 7.1, 2.6, 0.9, 2.0, 3.4, 3.4, 3.6, 3.6, 3.8, 4.6, 5.1, 7.8, 8.8, 6.9, 32.5, 28.5, 25.2, 22.3, 19.0, 16.1, 13.7, 12.1, 11.0, 9.7, 7.4, 4.2, 1.5, 1.7, 3.4, 3.5, 4.0, 3.8, 2.9, 3.8, 6.5, 8.1, 8.6, 6.5, 30.7, 27.5, 25.1, 22.4, 19.3, 15.8, 14.3, 13.5, 10.7, 8.4, 6.9, 7.0, 5.0, 2.5, 3.3, 4.0, 4.1, 3.3, 2.0, 2.5, 5.8, 7.8, 7.7, 5.0, 27.0, 25.2, 24.0, 21.8, 19.2, 16.3, 14.1, 13.5, 10.3, 7.5, 8.8, 13.9, 13.8, 8.5, 4.8, 4.4, 4.1, 2.4, 1.0, 2.1, 3.7, 4.6, 4.9, 3.1, 23.4, 21.9, 21.0, 20.5, 18.8, 16.4, 12.7, 11.2, 8.9, 9.3, 16.0, 22.8, 24.0, 19.0, 11.3, 3.9, 5.2, 3.2, 0.1, 1.8, 5.1, 5.8, 4.5, 1.8, 20.5, 18.6, 16.9, 16.7, 16.1, 14.3, 10.8, 9.3, 9.5, 16.9, 24.4, 30.4, 31.3, 28.2, 18.6, 6.1, 6.1, 5.8, 6.9, 8.4, 9.5, 7.7, 5.0, 2.9, 16.1, 14.2, 12.4, 11.9, 11.5, 10.6, 8.8, 9.7, 16.2, 23.0, 28.7, 30.8, 31.3, 31.5, 20.5, 7.7, 4.7, 7.9, 10.1, 12.0, 12.3, 11.1, 7.1, 4.6, 13.8, 12.0, 10.7, 10.9, 11.0, 10.4, 11.1, 13.8, 21.2, 24.7, 27.5, 28.6, 29.9, 28.0, 16.7, 5.1, 2.0, 7.0, 10.3, 12.3, 13.4, 13.9, 7.9, 4.0, 20.0, 17.7, 15.7, 14.4, 13.8, 11.9, 16.0, 21.5, 25.0, 27.1, 27.6, 26.7, 26.6, 22.4, 11.6, 2.8, 1.5, 3.6, 10.8, 12.7, 13.6, 14.7, 8.0, 2.9, 27.7, 25.5, 24.2, 22.6, 19.2, 16.9, 21.5, 25.9, 27.9, 28.8, 28.2, 27.3, 25.4, 20.8, 11.8, 3.8, 2.1, 1.4, 8.3, 12.8, 13.0, 14.2, 9.5, 3.2, 38.0, 34.3, 31.6, 30.2, 26.0, 25.5, 27.5, 28.9, 29.3, 29.6, 28.9, 28.1, 26.7, 22.7, 15.8, 9.2, 3.4, 1.3, 4.8, 11.5, 12.2, 11.6, 7.2, 3.5, 46.9, 42.0, 37.8, 36.7, 34.3, 31.5, 31.5, 32.0, 31.1, 30.3, 29.5, 28.8, 27.9, 24.9, 21.6, 15.5, 8.9, 3.3, 2.3, 7.6, 10.4, 10.2, 7.8, 4.7, 56.7, 49.5, 43.8, 41.3, 39.9, 36.0, 34.6, 35.2, 34.2, 31.8, 30.2, 29.4, 28.1, 25.8, 25.3, 22.0, 16.4, 5.9, 3.6, 3.1, 7.0, 8.4, 6.5, 2.1] };
function demAt(x, z) {
  const fx = Math.min(DEM.nx - 1.001, Math.max(0, (x - DEM.x0) / DEM.step)), fz = Math.min(DEM.nz - 1.001, Math.max(0, (z - DEM.z0) / DEM.step));
  const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
  // weiche (kubisch geglättete) Interpolation, damit Hänge keine Knicke haben
  const sx = tx * tx * (3 - 2 * tx) * 0.5 + tx * 0.5, sz = tz * tz * (3 - 2 * tz) * 0.5 + tz * 0.5;
  const H = (i, j) => DEM.h[j * DEM.nx + i];
  const a = H(ix, iz) + (H(ix + 1, iz) - H(ix, iz)) * sx, b = H(ix, iz + 1) + (H(ix + 1, iz + 1) - H(ix, iz + 1)) * sx;
  return a + (b - a) * sz;
}

export function distToPolyline(x, z, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
    const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0;
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) best = d;
  }
  return best;
}

let creek = [];
const creekGrid = new Map();
export function setCreek(pts) {
  creek = pts; creekGrid.clear();
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 10);
    for (let k = 0; k <= n; k++) {
      const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, key = `${Math.floor(x / 20)},${Math.floor(z / 20)}`;
      if (!creekGrid.has(key)) creekGrid.set(key, new Set());
      creekGrid.get(key).add(i);
    }
  }
}
export function creekPts() { return creek; }
export function creekDist(x, z) {
  let best = Infinity;
  const gx = Math.floor(x / 20), gz = Math.floor(z / 20);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const s = creekGrid.get(`${gx + a},${gz + b}`);
    if (!s) continue;
    for (const i of s) best = Math.min(best, distToPolyline(x, z, [creek[i], creek[i + 1]]));
  }
  return best;
}

// Hohlweg „Hundskehle“ (nach Foto vom Rathausplatz): Rampe beginnt am Platz, führt unter einer steinernen
// Bogenbrücke durch, die Ortnergasse und Albrechtsbergergasse verbindet; Stützmauern mit Eisengeländer.
export const HK_CUT = { pts: [[-125, 184], [-145, 168], [-155, 160], [-187, 134], [-194, 127], [-196, 112]], depth: 6.5, half: 4.2, arch: 33, ramp: 24, tail: 55 }; // Bogen dort, wo die Johannesbrücke (OSM) den Hohlweg quert
const HK_LEN = (() => { const L = [0]; for (let i = 1; i < HK_CUT.pts.length; i++) L.push(L[i - 1] + Math.hypot(HK_CUT.pts[i][0] - HK_CUT.pts[i - 1][0], HK_CUT.pts[i][1] - HK_CUT.pts[i - 1][1])); return L; })();
/** Abstand zur Hohlweg-Achse und Position entlang (s) */
export function hkProject(x, z) {
  let best = { d: Infinity, s: 0 };
  for (let i = 0; i < HK_CUT.pts.length - 1; i++) {
    const [ax, az] = HK_CUT.pts[i], [bx, bz] = HK_CUT.pts[i + 1];
    const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l));
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best.d) best = { d, s: HK_LEN[i] + Math.sqrt(l) * t };
  }
  return best;
}
export function hkPoint(s0) {
  for (let i = 0; i < HK_CUT.pts.length - 1; i++) if (s0 <= HK_LEN[i + 1] || i === HK_CUT.pts.length - 2) {
    const [ax, az] = HK_CUT.pts[i], [bx, bz] = HK_CUT.pts[i + 1], L = HK_LEN[i + 1] - HK_LEN[i], t = (s0 - HK_LEN[i]) / L;
    return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, tx: (bx - ax) / L, tz: (bz - az) / L };
  }
}
const ARCH = hkPoint(HK_CUT.arch);
// Bogenbrücke über den Hohlweg (schräg, wie in Wirklichkeit; Bogen 13 m tief)
// Deck folgt der Johannesbrücke: von der Albrechtsbergergasse / Hohenstauffenplatz direkt in die Ortnergasse
export const HK_BRIDGE = { cx: ARCH.x, cz: ARCH.z, tx: ARCH.tx, tz: ARCH.tz, a: [-157.5, 166.2], b: [-142, 160], w: 13, name: 'Johannesbrücke' };
// Bahnunterführung Rollfährestraße (Niedermarkt → Donau): die Straße taucht unter den beiden Gleisen der
// Franz-Josefs-Bahn durch (OSM: tunnel). Gleise bleiben oben auf einer Brückenplatte.
export const UF = { pts: [[-37.7, -279.6], [-32.7, -293], [-26.6, -300.1], [-16.1, -306.9], [-4.5, -313.8], [21, -329.3], [23.9, -331.2]], depth: 4.9, half: 6.3, edge: 7.1, cross: 43.2, flat: 8, ramp: 24,
  deck: { cx: -10.1, cz: -310.5, rx: -0.519, rz: -0.855, hw: 5.6 } }; // Gleisrichtung rx/rz, halbe Plattenbreite quer zu den Gleisen
const UF_LEN = (() => { const L = [0]; for (let i = 1; i < UF.pts.length; i++) L.push(L[i - 1] + Math.hypot(UF.pts[i][0] - UF.pts[i - 1][0], UF.pts[i][1] - UF.pts[i - 1][1])); return L; })();
/** Abstand zur Achse der Unterführung (mit Vorzeichen: links/rechts) und Position entlang (s) */
export function ufProject(x, z) {
  let best = { d: Infinity, s: 0, side: 1 };
  for (let i = 0; i < UF.pts.length - 1; i++) {
    const [ax, az] = UF.pts[i], [bx, bz] = UF.pts[i + 1];
    const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l));
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best.d) best = { d, s: UF_LEN[i] + Math.sqrt(l) * t, side: (dx * (z - az) - dz * (x - ax)) >= 0 ? 1 : -1 };
  }
  return best;
}
export function ufPoint(s0) {
  for (let i = 0; i < UF.pts.length - 1; i++) if (s0 <= UF_LEN[i + 1] || i === UF.pts.length - 2) {
    const [ax, az] = UF.pts[i], [bx, bz] = UF.pts[i + 1], L = UF_LEN[i + 1] - UF_LEN[i], t = (s0 - UF_LEN[i]) / L;
    return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, tx: (bx - ax) / L, tz: (bz - az) / L };
  }
}
export const UF_TOTAL = UF_LEN[UF_LEN.length - 1];
function ufDepth(x, z) {
  if (x < -50 || x > 35 || z < -345 || z > -268) return 0;
  const { d, s } = ufProject(x, z);
  if (d > UF.edge) return 0;
  const along = 1 - smooth(UF.flat, UF.flat + UF.ramp, Math.abs(s - UF.cross));
  return UF.depth * along * (1 - smooth(UF.half + 0.2, UF.edge, d));
}
/** Liegt der Punkt auf der Gleisbrücke über der Unterführung? */
export function onRailDeck(x, z) {
  const D = UF.deck, dx = x - D.cx, dz = z - D.cz;
  return Math.abs(-dx * D.rz + dz * D.rx) < D.hw && Math.abs(dx * D.rx + dz * D.rz) < UF.edge + 1.5;
}
/** Straßen, die unten im Einschnitt liegen (Hohlweg Hundskehle, Unterführung Rollfährestraße) */
export function isLow(name) { return name === 'Hundskehle' || name === 'Rollfährestraße'; }

export function cutDepth(x, z) { return hkDepth(x, z) + ufDepth(x, z); }
function hkDepth(x, z) {
  if (x < -215 || x > -110 || z < 95 || z > 200) return 0;
  const { d, s } = hkProject(x, z);
  if (d > HK_CUT.half + 2.2) return 0;
  const C = HK_CUT;
  const along = s < C.arch ? smooth(0, C.ramp, s) : 1 - smooth(C.arch + 10, C.arch + C.tail, s);
  return C.depth * along * (1 - smooth(C.half + 1.5, C.half + 2.2, d)); // breiter als die Sohle: die dicken Mauern verdecken den Rand
}

/** Geländehöhe ohne Bachgraben und ohne Hohlweg (für Straßen auf Brücken) */
// Ebene Straßenzüge, die das grobe 60-m-Höhenraster fälschlich über den Stiftshang führt:
// Wiener Straße vom Kreisverkehr bis zum Niedermarkt ist in Wirklichkeit flach (Donauufer).
const FLAT = [{ pts: [[300, 306], [268, 274], [262, 262], [256, 199], [92, -114], [60, -160], [40, -189], [29, -206]], inner: 13, outer: 22 }];
for (const f of FLAT) {
  f.len = [0]; for (let i = 1; i < f.pts.length; i++) f.len.push(f.len[i - 1] + Math.hypot(f.pts[i][0] - f.pts[i - 1][0], f.pts[i][1] - f.pts[i - 1][1]));
  f.h0 = demAt(...f.pts[0]); f.h1 = demAt(...f.pts[f.pts.length - 1]);
  const xs = f.pts.map((p) => p[0]), zs = f.pts.map((p) => p[1]), m = f.inner + f.outer;
  f.box = [Math.min(...xs) - m, Math.max(...xs) + m, Math.min(...zs) - m, Math.max(...zs) + m];
}
function flatten(x, z, h) {
  for (const f of FLAT) {
    if (x < f.box[0] || x > f.box[1] || z < f.box[2] || z > f.box[3]) continue;
    let bd = Infinity, bs = 0;
    for (let i = 0; i < f.pts.length - 1; i++) {
      const [ax, az] = f.pts[i], [bx, bz] = f.pts[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < bd) { bd = d; bs = f.len[i] + t * Math.sqrt(L2); }
    }
    if (bd >= f.inner + f.outer) continue;
    const total = f.len[f.len.length - 1];
    if (bs <= 0.01 || bs >= total - 0.01) { // an den Enden weich auslaufen
      const e = bs <= 0.01 ? f.pts[0] : f.pts[f.pts.length - 1]; bd = Math.max(bd, Math.hypot(x - e[0], z - e[1]));
      if (bd >= f.inner + f.outer) continue;
    }
    const flat = f.h0 + (f.h1 - f.h0) * (bs / total);
    const k = bd <= f.inner ? 1 : 1 - (bd - f.inner) / f.outer, kk = k * k * (3 - 2 * k);
    h = h + (flat - h) * kk;
  }
  return h;
}

export function flatDist(x, z) { let d = Infinity; for (const f of FLAT) d = Math.min(d, distToPolyline(x, z, f.pts)); return d; }

export function surface(x, z) {
  let h = flatten(x, z, demAt(x, z));
  // außerhalb des Messrasters: sanft weiter (Wienerwald im Süden/Westen steigt, Donau im Norden fällt)
  const ox = Math.max(0, Math.abs(x) - 690), oz = Math.max(0, z - 450), on = Math.max(0, -450 - z);
  h += ox * 0.03 + oz * 0.06 - Math.min(4, on * 0.02);
  return h;
}

/** Geländehöhe in Metern (0 = 166 m Seehöhe; Niedermarkt ≈ 2,5, Stiftsplatz ≈ 28) */
export function height(x, z) {
  let h = surface(x, z) - cutDepth(x, z);
  // Kierlingbach-Graben
  const dc = creekDist(x, z);
  if (dc < 7) h -= (1 - dc / 7) * 2.3;
  return h;
}
/** Liegt der Punkt auf dem Deck der Bogenbrücke? */
export function onDeck(x, z) {
  const B = HK_BRIDGE, dx = x - B.cx, dz = z - B.cz;
  return Math.abs(dx * B.tx + dz * B.tz) < B.w / 2 + 0.3 && Math.abs(-dx * B.tz + dz * B.tx) < HK_CUT.half + 2.5;
}
/** Höhe für Straßen: über den Bach führen Brücken (kein Graben). Die Hundskehle liegt im Hohlweg,
 *  andere Straßen führen über das Brückendeck (dort Platzniveau), sonst folgen sie dem Gelände. */
let creekBridges = [];
/** Brücken über den Kierlingbach (nur echte Querungen): dort bleibt die Straße eben, sonst folgt sie dem Bachufer. */
export function setCreekBridges(list) { creekBridges = list; }
function onCreekBridge(x, z) {
  for (const b of creekBridges) {
    const dx = x - b.x, dz = z - b.z;
    if (Math.abs(dx * b.tx + dz * b.tz) < b.len / 2 + 2.5 && Math.abs(-dx * b.tz + dz * b.tx) < b.w / 2 + 1.2) return true;
  }
  return false;
}
export function roadHeight(x, z, isHK = false) {
  const c = cutDepth(x, z);
  let h = surface(x, z) - (c && (isHK || !(onDeck(x, z) || onRailDeck(x, z))) ? c : 0);
  const dc = creekDist(x, z);
  if (dc < 7 && !onCreekBridge(x, z)) h -= (1 - dc / 7) * 2.3; // Weg am Bach entlang: auf dem Ufer, nicht in der Luft
  return h;
}
