// Spielstand: mehrere Spieler (Profile), je Spieler ein eigener Spielstand in localStorage
// mit Sicherungskopie, Export/Import als Datei.

const LEGACY = 'pfoten-patrouille-v1';
const PROFILES = 'pfoten-patrouille-profile';
let KEY = LEGACY;
let BACKUP = LEGACY + '-backup';
const COLORS = ['#e84538', '#3b80e8', '#4dba4d', '#ff8c26', '#8c59cc', '#ff8cb3'];

// ------------------------------------------------------------ Spieler
let profiles = { list: [], current: null };

function readProfiles() {
  try { const raw = localStorage.getItem(PROFILES); if (raw) profiles = JSON.parse(raw); } catch { /* neu */ }
  if (!Array.isArray(profiles.list)) profiles = { list: [], current: null };
  if (!profiles.list.length) {
    // Bisherigen Spielstand als ersten Spieler übernehmen
    const id = 'p1';
    profiles.list.push({ id, name: 'Spieler 1', color: COLORS[0] });
    try { const old = localStorage.getItem(LEGACY); if (old) localStorage.setItem(`${LEGACY}-${id}`, old); } catch { /* egal */ }
    profiles.current = id;
    writeProfiles();
  }
}
function writeProfiles() { try { localStorage.setItem(PROFILES, JSON.stringify(profiles)); } catch { /* egal */ } }

export function listProfiles() { if (!profiles.list.length) readProfiles(); return profiles.list; }
export function currentProfile() { return profiles.list.find((p) => p.id === profiles.current) || null; }

export function selectProfile(id) {
  profiles.current = id;
  writeProfiles();
  KEY = `${LEGACY}-${id}`;
  BACKUP = `${KEY}-backup`;
  return load();
}

export function addProfile(name) {
  const n = profiles.list.reduce((m, p) => Math.max(m, parseInt(p.id.slice(1), 10) || 0), 0) + 1;
  const p = { id: `p${n}`, name: (name || `Spieler ${n}`).slice(0, 16), color: COLORS[(n - 1) % COLORS.length] };
  profiles.list.push(p);
  writeProfiles();
  return p;
}

export function renameProfile(id, name) {
  const p = profiles.list.find((x) => x.id === id);
  if (p && name) { p.name = name.slice(0, 16); writeProfiles(); }
}

export function deleteProfile(id) {
  profiles.list = profiles.list.filter((p) => p.id !== id);
  try { localStorage.removeItem(`${LEGACY}-${id}`); localStorage.removeItem(`${LEGACY}-${id}-backup`); } catch { /* egal */ }
  if (profiles.current === id) profiles.current = profiles.list[0]?.id || null;
  writeProfiles();
}

/** Kurzinfo für die Spielerauswahl, ohne den Spieler zu wechseln. */
export function peek(id) {
  try {
    const raw = localStorage.getItem(`${LEGACY}-${id}`);
    if (!raw) return { stars: 0, hero: 'bello', resume: null };
    const d = JSON.parse(raw);
    const stars = Object.values(d.progress || {}).reduce((a, p) => a + (p.stars || []).filter(Boolean).length, 0);
    return { stars, hero: d.selectedHero || 'bello', resume: d.resume || null };
  } catch { return { stars: 0, hero: 'bello', resume: null }; }
}

export function defaultSave() {
  return {
    version: 1,
    introSeen: false,
    selectedHero: 'bello',
    unlockedHeroes: ['bello'],
    progress: {},
    settings: { music: 0.6, sfx: 0.9, sensitivity: 1.0, controlScale: 1.0, quality: 'scharf', showFps: false },
    resume: null,
  };
}

let data = defaultSave();
let persistent = true;

function sanitize(d) {
  const base = defaultSave();
  const out = { ...base, ...d, settings: { ...base.settings, ...(d.settings || {}) } };
  if (!Array.isArray(out.unlockedHeroes)) out.unlockedHeroes = ['bello'];
  if (!out.unlockedHeroes.includes('bello')) out.unlockedHeroes.unshift('bello');
  if (!out.unlockedHeroes.includes(out.selectedHero)) out.selectedHero = 'bello';
  for (const k of Object.keys(out.progress || {})) {
    const p = out.progress[k];
    p.stars = [0, 1, 2].map((i) => !!(p.stars && p.stars[i]));
  }
  return out;
}

export function load() {
  if (!profiles.list.length) readProfiles();
  if (KEY === LEGACY && profiles.current) { KEY = `${LEGACY}-${profiles.current}`; BACKUP = `${KEY}-backup`; }
  for (const k of [KEY, BACKUP]) {
    try {
      const raw = localStorage.getItem(k);
      if (raw) { data = sanitize(JSON.parse(raw)); return data; }
    } catch { /* weiter mit Sicherung */ }
  }
  data = defaultSave();
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { persistent = false; }
  // Browser bitten, die Daten nicht automatisch zu löschen
  try { navigator.storage?.persist?.(); } catch { /* egal */ }
  return data;
}

export function save() {
  if (!persistent) return;
  try {
    const prev = localStorage.getItem(KEY);
    if (prev) localStorage.setItem(BACKUP, prev);
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch { /* Speicher voll oder gesperrt */ }
}

export function get() { return data; }

export function update(fn) {
  fn(data);
  data = sanitize(data);
  save();
}

export function resetProgress() {
  const settings = data.settings;
  data = defaultSave();
  data.settings = settings;
  save();
}

export function progress(id) {
  return data.progress[id] || { completed: false, stars: [false, false, false], bestTime: null, bestCoins: 0, secretFound: false, played: 0 };
}

export function totals() {
  const ps = Object.values(data.progress);
  return {
    stars: ps.reduce((a, p) => a + p.stars.filter(Boolean).length, 0),
    coins: ps.reduce((a, p) => a + (p.bestCoins || 0), 0),
    secrets: ps.filter((p) => p.secretFound).length,
  };
}

export function exportFile() {
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `pfoten-patrouille-spielstand-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

export function importFile() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = async () => {
      try {
        const text = await input.files[0].text();
        const parsed = JSON.parse(text);
        if (typeof parsed !== 'object' || !parsed.progress) throw new Error('kein Spielstand');
        data = sanitize(parsed);
        save();
        resolve(true);
      } catch { resolve(false); }
    };
    input.click();
  });
}
