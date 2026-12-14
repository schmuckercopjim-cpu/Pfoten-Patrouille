// Spielstand: localStorage mit Sicherungskopie, Export/Import als Datei.
// Fällt auf Arbeitsspeicher zurück, falls der Browser das Speichern verweigert.

const KEY = 'pfoten-patrouille-v1';
const BACKUP = 'pfoten-patrouille-v1-backup';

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
