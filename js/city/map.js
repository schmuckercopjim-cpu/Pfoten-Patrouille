// Klosterneuburg (vereinfacht, nach Augenmaß nachgebaut): Gelände, Straßen, Plätze, Sehenswürdigkeiten.
// 1 Einheit = 1 Meter. x = Osten, z = Süden (Norden ist -z). Die Donau liegt im Norden.

export const BOUNDS = { minX: -1150, maxX: 1300, minZ: -520, maxZ: 760 };
export const DONAU_Z = -470;

// ------------------------------------------------------------ Orte
export const PLACES = [
  { id: 'stadtplatz', name: 'Stadtplatz', x: -220, z: 20, r: 48, plaza: 34 },
  { id: 'niedermarkt', name: 'Niedermarkt', x: -310, z: -45, r: 38, plaza: 22 },
  { id: 'rathausplatz', name: 'Rathausplatz', x: 85, z: 92, r: 50, plaza: 36 },
  { id: 'stift', name: 'Stift Klosterneuburg', x: 230, z: -10, r: 110 },
  { id: 'bahnhof', name: 'Bahnhof Klosterneuburg-Kierling', x: -140, z: -205, r: 48, plaza: 20 },
  { id: 'happyland', name: 'Happyland', x: 430, z: -310, r: 75, plaza: 30 },
  { id: 'kierling', name: 'Kierling', x: -760, z: 60, r: 130, plaza: 22 },
  { id: 'donau', name: 'Donauufer', x: -60, z: -430, r: 120 },
  { id: 'weinberge', name: 'Weinberge', x: -380, z: 330, r: 140 },
  { id: 'au', name: 'Au', x: 700, z: -330, r: 150 },
];

// ------------------------------------------------------------ Straßennetz (Knoten + Kanten)
export const NODES = {
  KW: [-1150, 95], KI: [-760, 62], LE: [-450, 72], SP: [-220, 20], NM: [-310, -45], BF: [-140, -190],
  RP: [85, 92], W1: [125, 190], W2: [800, 430], WE: [1300, 620], ST: [205, 55], HL: [430, -282], DW: [-1150, -330],
};
export const EDGES = [
  { name: 'Kierlinger Straße', a: 'KW', b: 'KI', pts: [[-950, 75]], w: 8 },
  { name: 'Kierlinger Straße', a: 'KI', b: 'LE', pts: [[-620, 80]], w: 8 },
  { name: 'Kierlinger Straße', a: 'LE', b: 'SP', pts: [[-330, 55]], w: 8 },
  { name: 'Wiener Straße', a: 'SP', b: 'W1', pts: [[-130, 85], [-20, 150]], w: 9 },
  { name: 'Wiener Straße', a: 'W1', b: 'W2', pts: [[380, 285], [600, 360]], w: 9 },
  { name: 'Wiener Straße', a: 'W2', b: 'WE', pts: [[1050, 520]], w: 9 },
  { name: 'Hundskehle', a: 'SP', b: 'RP', pts: [[-140, 40], [-40, 72]], w: 6.5 },
  { name: 'Rathausplatz', a: 'RP', b: 'W1', pts: [[110, 140]], w: 7 },
  { name: 'Stiftsplatz', a: 'RP', b: 'ST', pts: [[150, 70]], w: 7 },
  { name: 'Niedermarkt', a: 'SP', b: 'NM', pts: [[-265, -10]], w: 7 },
  { name: 'Leopoldstraße', a: 'LE', b: 'NM', pts: [[-430, 0], [-380, -40]], w: 7 },
  { name: 'Bahnhofstraße', a: 'NM', b: 'BF', pts: [[-250, -120]], w: 7 },
  { name: 'In der Au', a: 'BF', b: 'HL', pts: [[40, -250], [260, -280]], w: 7 },
  { name: 'In der Au', a: 'HL', b: 'W2', pts: [[650, -250], [820, -60], [860, 220]], w: 7.5 },
  { name: 'Donaulände', a: 'BF', b: 'DW', pts: [[-420, -290], [-800, -320]], w: 7 },
];
export const EXITS = ['KW', 'WE', 'DW'];

/** Polylinie einer Kante (inkl. Endknoten) */
export function edgePoints(e) { return [NODES[e.a], ...e.pts, NODES[e.b]]; }

// Kierlingbach: von Kierling durch die Unterstadt zur Donau
export const CREEK = [[-1150, 120], [-900, 105], [-700, 98], [-520, 95], [-380, 92], [-270, 70], [-200, -40], [-120, -130], [-30, -260], [40, -380], [80, -480]];
// Bahnstrecke entlang der Donau
export const RAIL = { z0: -232, slope: 0.12, x0: -140 };
export const railZ = (x) => RAIL.z0 + (x - RAIL.x0) * RAIL.slope;

// ------------------------------------------------------------ Gelände
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
function n2(x, z) { return Math.sin(x * 0.011 + Math.sin(z * 0.007) * 2) * Math.cos(z * 0.013 - x * 0.003) ; }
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

/** Geländehöhe in Metern */
export function height(x, z) {
  let h = 2;
  // Stiftsterrasse (Oberstadt): Stift + Rathausplatz liegen ~16 m über der Unterstadt
  const ex = (x - 150) / 250, ez = (z - 50) / 175;
  h += 16 * (1 - smooth(0.75, 1.15, Math.hypot(ex, ez)));
  // Wienerwald-Hügel im Süden und Westen, Weinberge
  h += Math.max(0, z - 220) * 0.11 + Math.max(0, -x - 450) * 0.012 * smooth(150, 400, Math.abs(z - 70));
  h += smooth(250, 700, z) * n2(x, z) * 9;
  // Donau-Au im Norden flach, Ufer fällt ab
  const north = smooth(-380, -470, z);
  h = h * (1 - smooth(-200, -330, z)) + 1 * smooth(-200, -330, z);
  h -= north * 3.5;
  // Nordufer der Donau (gegenüber), dahinter sanfte Hügel
  const nb = smooth(-690, -740, z);
  h = h * (1 - nb) + (1.5 + Math.max(0, -z - 760) * 0.05 + (n2(x, z) + 1) * 4 * smooth(-800, -1100, z)) * nb;
  // Kierlingbach-Graben
  const dc = distToPolyline(x, z, CREEK);
  if (dc < 9) h -= (1 - dc / 9) * 2.2;
  return h;
}
export const CREEK_WATER = -0.6; // Wasser relativ zum Gelände an der Bachmitte

// ------------------------------------------------------------ Pfotenmarken (Sammelaufgabe)
export const PAWS = [
  { x: -228, z: 46, hint: 'bei der Pestsäule am Stadtplatz' },
  { x: -322, z: -60, hint: 'am Niedermarkt' },
  { x: 60, z: 110, hint: 'vor dem Rathaus' },
  { x: 215, z: 70, hint: 'vor dem Stift' },
  { x: 330, z: 40, hint: 'hinter dem Stift' },
  { x: -118, z: -212, hint: 'am Bahnhof' },
  { x: 470, z: -280, hint: 'beim Happyland' },
  { x: -770, z: 30, hint: 'in Kierling' },
  { x: -40, z: -410, hint: 'am Donauufer' },
  { x: -420, z: 300, hint: 'in den Weinbergen' },
  { x: -460, z: 90, hint: 'beim Kierlingbach' },
  { x: 760, z: 395, hint: 'an der Wiener Straße' },
];
