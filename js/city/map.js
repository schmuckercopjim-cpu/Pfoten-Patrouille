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

// Oberstadt-Plateau (Stift, Stiftsplatz, Rathausplatz) – Rand grob nach Stiegen und Hundskehle
const PLATEAU = [[-135, 520], [-150, 220], [-140, 120], [-118, 35], [-90, -35], [-58, -92], [10, -118], [100, -112], [150, -40], [150, 60], [138, 160], [150, 260], [175, 520]];
function signedDist(x, z, poly) {
  let inside = false, best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[j], [bx, bz] = poly[i];
    if ((bz > z) !== (az > z) && x < (ax - bx) * (z - bz) / (az - bz) + bx) inside = !inside;
    const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return inside ? -best : best;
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

/** Geländehöhe in Metern (Unterstadt/Au ≈ 0, Oberstadt ≈ 20) */
export function height(x, z) {
  let h = 0.5;
  const d = signedDist(x, z, PLATEAU);
  h += 20 * (1 - smooth(-12, 38, d));
  // Kierlingtal steigt nach Westen leicht an, Hügel im Süden und Südwesten
  h += Math.max(0, -x - 350) * 0.025;
  h += smooth(420, 750, z) * 25 + smooth(-200, -700, x) * smooth(300, 650, z) * 20;
  // Au und Donau im Norden/Osten
  const au = Math.min(1, smooth(250, 420, x) * smooth(-50, -300, z) + smooth(-400, -520, z));
  h = h * (1 - au) + 0.3 * au;
  h -= smooth(-640, -700, z) * 3;
  // Kierlingbach-Graben
  const dc = creekDist(x, z);
  if (dc < 7) h -= (1 - dc / 7) * 2.3;
  return h;
}
