// Menüs, Bildschirme und App-Steuerung (Service Worker, Updates).
import { VERSION, HEROES, HERO_IDS, BOSS_NAMES, UNLOCK } from './config.js';
import { CAMPAIGN, LEVELS } from './data.js';
import * as A from './art.js';
import * as audio from './audio.js';
import * as store from './storage.js';
import { Intro } from './intro.js';
import { CityMode, loadCityData } from './city/city.js';
import * as H from './heroes3d.js';
import { Game3D } from './game3d/game3d.js';
import * as M from './assets3d.js';

const $ = (s, el = document) => el.querySelector(s);
const ORDER = CAMPAIGN.books.flatMap((b) => b.chapters);
let game = null;
let intro = null;
let waitingWorker = null;

// ------------------------------------------------------------ Kampagne
const isUnlocked = (id, d = store.get()) => {
  const i = ORDER.indexOf(id);
  if (i < 0) return false;
  if (i === 0 || d.progress[id]?.completed) return true;
  return !!d.progress[ORDER[i - 1]]?.completed;
};
const nextPlayable = () => ORDER.find((id) => isUnlocked(id) && !store.get().progress[id]?.completed) || ORDER[ORDER.length - 1];
const bookOf = (id) => CAMPAIGN.books.find((b) => b.chapters.includes(id));
const code = (id) => { const bi = CAMPAIGN.books.findIndex((b) => b.chapters.includes(id)); return `${bi + 1}-${CAMPAIGN.books[bi].chapters.indexOf(id) + 1}`; };
const starCount = (id) => LEVELS[id].rows.join('').split('*').length - 1;
const fmtTime = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ------------------------------------------------------------ Bildschirme
function show(name) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === `s-${name}`));
  document.body.dataset.screen = name;
}

function menuMusic() {
  const m = audio.currentMusic();
  if (!m || m.startsWith('level') || m === 'boss' || m === 'sieg' || m === 'intro') audio.playMusic('menu');
}

function heroCanvas(id, anim = 'idle', scale = 1.4, flip = false, dark = false) {
  const frames = A.heroFrames(id, anim);
  const c = A.toCanvas(frames[0], scale);
  if (flip) c.style.transform = 'scaleX(-1)';
  if (dark) c.style.filter = 'brightness(0.15)';
  if (frames.length > 1) {
    let i = 0;
    const g = c.getContext('2d');
    const iv = setInterval(() => {
      if (!c.isConnected) { clearInterval(iv); return; }
      i = (i + 1) % frames.length;
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(frames[i].img, 0, 0, c.width, c.height);
    }, A.HERO_ANIMS[anim].t * 1000);
  }
  return c;
}

function starsHtml(stars, size = 34) {
  return [0, 1, 2].map((i) => `<span class="star ${stars[i] ? 'on' : ''}" style="font-size:${size}px">★</span>`).join('');
}


function ago(t) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'gerade eben';
  if (m < 60) return `vor ${m} Min.`;
  const h = Math.round(m / 60);
  if (h < 24) return `vor ${h} Std.`;
  return `vor ${Math.round(h / 24)} Tagen`;
}

function unlockProgress(id) {
  const need = UNLOCK[id];
  if (!need) return '';
  const t = store.totals();
  const s = Math.min(t.stars, need.stars), q = Math.min(t.secrets, need.secrets || 0);
  return `<p class="unlock">⭐ ${s} / ${need.stars} Sterne${need.secrets ? `<br>🐾 ${q} / ${need.secrets} Geheimnis` : ''}</p>`;
}

// ------------------------------------------------------------ Spielerauswahl
function showPlayers() {
  stopGame();
  const el = $('#s-players');
  const list = store.listProfiles();
  el.innerHTML = `<h1 class="title wobble">WER SPIELT?</h1><p class="subtitle">Jeder Spieler hat seinen eigenen Spielstand</p>
    <div class="player-cards">${list.map((p) => {
      const k = store.peek(p.id);
      return `<div class="player-card" style="--c:${p.color}">
        <button class="player-main" data-player="${p.id}"><div class="pic" data-pichero="${k.hero}"></div>
          <b>${esc(p.name)}</b><small>⭐ ${k.stars} Sterne${k.resume ? ' · ▶ Spiel läuft' : ''}</small></button>
        <button class="player-edit" data-edit="${p.id}" aria-label="Bearbeiten">✎</button></div>`;
    }).join('')}
    ${list.length < 6 ? '<button class="player-card add" data-a="newplayer"><span>＋</span><b>NEUER SPIELER</b></button>' : ''}</div>`;
  el.querySelectorAll('.pic[data-pichero]').forEach((pic) => pic.appendChild(heroCanvas(pic.dataset.pichero, 'idle', pic.dataset.pichero === 'piep' ? 1.5 : 1.0)));
  show('players');
  menuMusic();
}

function nameDialog(title, value, onOk, extra = '') {
  const o = $('#overlay');
  o.innerHTML = `<div class="panel-box dialog"><p>${title}</p>
    <input class="name-input" maxlength="16" value="${esc(value)}" placeholder="Name" autocomplete="off">
    <div class="row buttons"><button class="btn green" data-x="ok">OK</button><button class="btn grey" data-x="no">ABBRECHEN</button></div>${extra}</div>`;
  o.hidden = false;
  const inp = o.querySelector('input');
  setTimeout(() => inp.focus(), 50);
  o.onclick = (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (!x) return;
    audio.play('click');
    const v = inp.value.trim();
    o.hidden = true; o.innerHTML = '';
    onOk(x, v);
  };
}

function choosePlayer(id) {
  store.selectProfile(id);
  audio.applyVolumes();
  applyCustoms();
  const d = store.get();
  if (!d.introSeen && !d.resume) showIntro(false); else showMenu();
}

// ------------------------------------------------------------ Hauptmenü
function showMenu() {
  stopGame();
  const d = store.get(), t = store.totals();
  const totalStars = ORDER.reduce((a, id) => a + starCount(id), 0);
  let info = '';
  if (d.resume && LEVELS[d.resume.levelId]) info = `Gespeichert: ${code(d.resume.levelId)} ${LEVELS[d.resume.levelId].title}`;
  else { const n = nextPlayable(); info = `Nächstes Kapitel: ${code(n)} ${LEVELS[n].title} – 📍 ${LEVELS[n].place || ''}`; }
  const el = $('#s-menu');
  const me = store.currentProfile();
  const r = d.resume && LEVELS[d.resume.levelId] ? d.resume : null;
  el.innerHTML = `
    <button class="player-chip" data-a="players" style="--c:${me?.color || '#3b80e8'}">👤 ${esc(me?.name || 'Spieler')} · wechseln</button>
    ${r ? `<button class="btn green big resume-btn pulse" data-a="start">▶ WEITERSPIELEN<small>📍 ${esc(LEVELS[r.levelId].place || LEVELS[r.levelId].title)}${r.savedAt ? ' · ' + ago(r.savedAt) : ''}</small></button>` : ''}
    <h1 class="title wobble">DIE PFOTEN-PATROUILLE</h1>
    <p class="subtitle">Das große 3D-Abenteuer in Klosterneuburg</p>
    <button class="btn city-btn big" data-a="city">🏙️ STADT ERKUNDEN<small>Klosterneuburg frei in 3D – ${d.city?.mapV === 2 ? `🐾 ${(d.city.paws || []).length}/12 Pfotenmarken` : 'jetzt nach echtem Stadtplan!'}</small></button>
    <div class="menu-grid">
      <button class="btn green" data-a="start">SPIEL STARTEN</button>
      <button class="btn orange" data-a="adventure">ABENTEUER</button>
      <button class="btn blue" data-a="levels">LEVEL AUSWÄHLEN</button>
      <button class="btn purple" data-a="heroes">CHARAKTERE</button>
      <button class="btn orange" data-a="custom">FIGUREN ANPASSEN</button>
      <button class="btn red" data-a="story">GESCHICHTE</button>
      <button class="btn grey" data-a="settings">EINSTELLUNGEN</button>
    </div>
    <p class="info">${esc(info)}</p>
    <div class="install-hint" hidden>📲 Als App installieren: in Safari auf <b>Teilen</b> ⬆︎ und dann <b>„Zum Home-Bildschirm“</b> tippen.</div>
    <div class="update-hint" hidden><button class="btn small green" data-a="update">✨ Neue Version installieren</button></div>
    <div class="menu-heroes"></div>
    <p class="stats">Sterne ${t.stars}/${totalStars} · Münzen ${t.coins} · Geheimnisse ${t.secrets}/${ORDER.length}</p>
    <p class="version">Offline · Version ${VERSION}</p>`;
  const heroes = el.querySelector('.menu-heroes');
  [['bello', false], ['piep', false], ['mieze', true]].forEach(([id, flip]) => {
    const unlocked = d.unlockedHeroes.includes(id);
    const wrap = document.createElement('div');
    wrap.className = 'menu-hero';
    wrap.appendChild(heroCanvas(id, 'idle', id === 'piep' ? 1.9 : 1.5, flip, !unlocked));
    if (!unlocked) wrap.insertAdjacentHTML('beforeend', '<span class="q">?</span>');
    heroes.appendChild(wrap);
  });
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (!standalone && /iPad|iPhone|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document) el.querySelector('.install-hint').hidden = false;
  if (waitingWorker) el.querySelector('.update-hint').hidden = false;
  show('menu');
  menuMusic();
}

function continueGame() {
  const d = store.get();
  if (d.resume && LEVELS[d.resume.levelId]) startGame(d.resume.levelId, true);
  else showChapter(nextPlayable());
}

// ------------------------------------------------------------ Abenteuer & Level
function showAdventure(bookIndex = null) {
  const el = $('#s-adventure');
  if (bookIndex == null) {
    el.innerHTML = `<button class="btn back" data-a="menu">◀ ZURÜCK</button><h1 class="title">ABENTEUER AUSWÄHLEN</h1>
      <div class="books">${CAMPAIGN.books.map((b, i) => {
        const open = isUnlocked(b.chapters[0]);
        const done = b.chapters.filter((id) => store.progress(id).completed).length;
        const st = b.chapters.reduce((a, id) => a + store.progress(id).stars.filter(Boolean).length, 0);
        const max = b.chapters.reduce((a, id) => a + starCount(id), 0);
        return `<button class="book ${open ? '' : 'locked'}" data-book="${i}" style="--c:${open ? b.color : '#9ea3ad'}">
          <span class="book-title">${esc(b.title.toUpperCase())}</span><span class="book-sub">${esc(b.subtitle)}</span>
          <span class="book-art" data-boss="${b.chapters.map((id) => LEVELS[id].boss).find(Boolean) || ''}"></span>
          <span class="book-info">${open ? `Kapitel ${done}/${b.chapters.length} · Sterne ${st}/${max}` : '🔒 Erst das vorige Buch beenden'}</span></button>`;
      }).join('')}</div><p class="note">Weitere Bücher können als Leveldaten ergänzt werden.</p>`;
    el.querySelectorAll('.book-art').forEach((s) => {
      if (!s.dataset.boss) return;
      const c = A.toCanvas(A.bossTex(s.dataset.boss, 'move1'), 0.75);
      if (s.closest('.locked')) c.style.filter = 'brightness(0.15)';
      s.appendChild(c);
    });
  } else {
    const b = CAMPAIGN.books[bookIndex];
    el.innerHTML = `<button class="btn back" data-a="adventure">◀ ZURÜCK</button>
      <h1 class="title small">${esc(b.title)}: ${esc(b.subtitle)}</h1>
      <div class="chapters">${b.chapters.map((id) => {
        const L = LEVELS[id], p = store.progress(id), open = isUnlocked(id);
        let detail = esc(L.mechanic);
        if (p.bestTime != null) detail += ` · Bestzeit ${fmtTime(p.bestTime)}`;
        if (p.secretFound) detail += ' · Geheimnis ✓';
        return `<button class="chapter ${open ? '' : 'locked'}" data-chapter="${id}">
          <span class="num">${L.chapter}</span>
          <span class="ch-text"><b>${open ? '' : '🔒 '}${esc(L.title)}</b><small class="place">📍 ${esc(L.place || '')}</small><small>${detail}</small></span>
          <span class="ch-stars">${starsHtml(p.stars, 30)}${p.completed ? '<em>GESCHAFFT</em>' : ''}</span></button>`;
      }).join('')}</div>`;
  }
  show('adventure');
  menuMusic();
}

function showLevels() {
  const el = $('#s-levels');
  el.innerHTML = `<button class="btn back" data-a="menu">◀ ZURÜCK</button><h1 class="title">LEVEL AUSWÄHLEN</h1>
    <div class="level-grid">${ORDER.map((id) => {
      const L = LEVELS[id], p = store.progress(id), open = isUnlocked(id);
      return `<button class="level ${open ? '' : 'locked'} ${L.boss ? 'boss' : ''}" data-chapter="${id}">
        ${L.boss ? '<span class="tag">BOSS</span>' : ''}<span class="code">${open ? code(id) : '🔒'}</span>
        <span class="lt">📍 ${esc(L.place || L.title)}</span><span>${starsHtml(p.stars, 26)}</span></button>`;
    }).join('')}</div>`;
  show('levels');
  menuMusic();
}

// ------------------------------------------------------------ Figuren
function showHeroes() {
  const el = $('#s-heroes'), d = store.get();
  el.innerHTML = `<button class="btn back" data-a="menu">◀ ZURÜCK</button><h1 class="title">WÄHLE DEINE FIGUR</h1><div class="hero-cards"></div>`;
  const box = el.querySelector('.hero-cards');
  for (const id of HERO_IDS) {
    const h = HEROES[id], open = d.unlockedHeroes.includes(id), sel = d.selectedHero === id;
    const card = document.createElement('button');
    card.className = `hero-card ${open ? '' : 'locked'} ${sel ? 'selected' : ''}`;
    card.dataset.hero = id;
    card.innerHTML = `${sel ? '<span class="sel">AUSGEWÄHLT</span>' : ''}<div class="pic"></div>
      <h2>${open ? h.name.toUpperCase() : '???'}</h2><p class="species">${h.species}</p>
      <div class="desc">${open ? `<p>${esc(h.tagline)}</p><p class="traits">${h.traits.join(' · ')}</p><ul>${h.abilities.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>`
        : `<p>Noch nicht freigeschaltet.</p><p><b>${esc(h.unlockHint)}</b></p>${unlockProgress(id)}`}</div>`;
    card.querySelector('.pic').appendChild(heroCanvas(id, sel ? 'cheer' : 'idle', id === 'piep' ? 2.1 : 1.45, false, !open));
    box.appendChild(card);
  }
  show('heroes');
  menuMusic();
}

// ------------------------------------------------------------ Einstellungen
function showSettings() {
  const s = store.get().settings, el = $('#s-settings');
  const slider = (key, label, min, max, step) => `<label class="row"><span>${label}</span>
    <input type="range" data-set="${key}" min="${min}" max="${max}" step="${step}" value="${s[key]}"></label>`;
  el.innerHTML = `<button class="btn back" data-a="menu">◀ ZURÜCK</button><h1 class="title">EINSTELLUNGEN</h1>
    <div class="panel-box settings">
      ${slider('music', 'Musiklautstärke', 0, 1, 0.05)}
      ${slider('sfx', 'Soundeffekte', 0, 1, 0.05)}
      ${slider('sensitivity', 'Steuerungsempfindlichkeit', 0.5, 1.5, 0.05)}
      ${slider('controlScale', 'Knopfgröße', 0.8, 1.3, 0.05)}
      <div class="row buttons">
        <button class="btn blue small" data-a="quality">Grafik: ${s.quality === 'schnell' ? 'SCHNELL (spart Akku)' : 'SCHARF'}</button>
        <button class="btn blue small" data-a="fps">FPS-Anzeige: ${s.showFps ? 'AN' : 'AUS'}</button>
      </div>
      <div class="row buttons">
        <button class="btn green small" data-a="story">EINFÜHRUNG ANSEHEN</button>
        <button class="btn orange small" data-a="export">💾 SPIELSTAND SICHERN</button>
        <button class="btn orange small" data-a="import">📂 SPIELSTAND LADEN</button>
        <button class="btn red small" data-a="reset">SPIELSTAND ZURÜCKSETZEN</button>
      </div>
      ${waitingWorker ? '<div class="row buttons"><button class="btn green small" data-a="update">✨ Neue Version installieren</button></div>' : ''}
      <p class="note">Version ${VERSION} · Tastatur: ← → laufen, ↑/Leertaste springen, X Aktion, C Spezial, P Pause</p>
    </div>
    <button class="btn purple" data-a="menu">ZURÜCK ZUM HAUPTMENÜ</button>`;
  el.querySelectorAll('input[type=range]').forEach((inp) => {
    inp.addEventListener('input', () => {
      store.update((d) => { d.settings[inp.dataset.set] = parseFloat(inp.value); });
      audio.applyVolumes();
    });
    inp.addEventListener('change', () => { if (inp.dataset.set === 'sfx') audio.play('coin'); });
  });
  show('settings');
  menuMusic();
}

function confirmBox(text, yes, onYes) {
  const o = $('#overlay');
  o.innerHTML = `<div class="panel-box dialog"><p>${text}</p><div class="row buttons">
    <button class="btn red" data-x="yes">${yes}</button><button class="btn green" data-x="no">NEIN</button></div></div>`;
  o.hidden = false;
  o.onclick = (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (!x) return;
    audio.play('click');
    o.hidden = true; o.innerHTML = '';
    if (x === 'yes') onYes();
  };
}

// ------------------------------------------------------------ Kapitel-Einführung
function showChapter(id) {
  const L = LEVELS[id], b = bookOf(id), d = store.get(), p = store.progress(id);
  const names = L.characters.map((c) => HEROES[c]?.name).filter(Boolean).join(', ');
  const el = $('#s-chapter');
  const resume = d.resume && d.resume.levelId === id;
  el.innerHTML = `<button class="btn back" data-a="book" data-book="${CAMPAIGN.books.indexOf(b)}">◀ ZURÜCK</button>
    <p class="kicker">${esc(b.title.toUpperCase())} · KAPITEL ${L.chapter} · 📍 ${esc(L.place || '')}</p>
    <h1 class="title small">${esc(L.title)}</h1>
    <div class="chapter-layout">
      <div class="panel-box story">
        <div class="caption-box">${esc(L.intro)}</div>
        <p>${esc(L.summary)}</p>
        <p><b>Mit dabei:</b> ${esc(names)}<br><b>Gegner:</b> ${esc(L.villains.join(', '))}<br><b>Besonderheit:</b> ${esc(L.mechanic)}
        ${p.completed ? `<br><b>Geheimtipp:</b> ${esc(L.secretHint)}` : ''}</p>
      </div>
      <div class="side">
        <div class="panel-box hero-pick"><h3>DEINE FIGUR</h3><div class="pic"></div><p class="hero-name"></p>
          <button class="btn purple small" data-a="cycle" ${d.unlockedHeroes.length > 1 ? '' : 'disabled'}>FIGUR WECHSELN</button></div>
        ${resume
          ? `<button class="btn green" data-a="resume" data-id="${id}">AM CHECKPOINT WEITER</button><button class="btn orange small" data-a="play" data-id="${id}">NEU STARTEN</button>`
          : `<button class="btn green big pulse" data-a="play" data-id="${id}">LOS GEHT'S!</button>`}
      </div>
    </div>`;
  el.dataset.theme = L.theme;
  const pic = () => {
    const h = store.get().selectedHero;
    const box = el.querySelector('.hero-pick .pic');
    box.innerHTML = '';
    box.appendChild(heroCanvas(h, 'idle', h === 'piep' ? 2 : 1.35));
    el.querySelector('.hero-name').textContent = HEROES[h].name;
  };
  el._pic = pic;
  pic();
  show('chapter');
  menuMusic();
}

// ------------------------------------------------------------ Spiel
// Modelle, die ein Level braucht (Figur, Gegner, Boss, Umgebung)
function modelsFor(id) {
  const L = LEVELS[id], rows = L.rows.join('');
  const list = new Set(['coin', 'star', 'key', 'secret', 'exit', 'trampoline', 'ball', 'bomb', store.get().selectedHero]);
  if (store.get().resume?.levelId === id) list.add(store.get().resume.hero);
  for (const [ch, m] of [['g', 'walker'], ['j', 'jumper'], ['f', 'flyer'], ['k', 'shooter']]) if (rows.includes(ch)) list.add(m);
  if (L.boss) { list.add(L.boss); list.add('flyer'); }
  const bg = {
    stadt: ['tree1', 'tree2', 'tree3', 'bush', 'lamp', 'bench', 'market', 'cloud1', 'cloud2'],
    dach: ['cloud1', 'cloud2'],
    fabrik: ['robot'],
    kanal: ['tree1', 'tree2', 'tree3', 'bush'],
    gewitter: [],
  }[L.theme] || [];
  bg.forEach((b) => list.add(b));
  return [...list];
}

async function startGame(id, resume = false) {
  stopGame();
  intro?.stop(); intro = null;
  if (!resume) store.update((d) => { if (d.resume?.levelId === id) d.resume = null; });
  const load = $('#loading');
  const need = modelsFor(id).filter((n) => !M.loaded(n));
  if (need.length) {
    load.hidden = false;
    load.querySelector('.bar i').style.width = '0%';
    load.querySelector('p').textContent = `${LEVELS[id].title} – 3D-Welt wird geladen …`;
    await M.preload(need, (f) => { load.querySelector('.bar i').style.width = `${Math.round(f * 100)}%`; });
  }
  load.hidden = true;
  show('game');
  game = new Game3D($('#game-canvas'), $('#gl-canvas'), {
    levelId: id,
    resume: resume ? store.get().resume : null,
    onPause: () => showPause(),
    onFinish: (r) => { stopGame(); showComplete(r); },
  });
  game.start();
}

// ------------------------------------------------------------ Figuren anpassen
const CUSTOM_OPTS = {
  jacket: [['Dunkelblau', 0x1f2f52], ['Schwarz', 0x1b1b1f], ['Waldgrün', 0x1f4d33], ['Rot', 0x9b1d20], ['Lila', 0x4b2a7b], ['Himmelblau', 0x2e86de], ['Grau', 0x5c636a]],
  accent: [['Gelb', 0xffd400], ['Orange', 0xff7a1a], ['Grün', 0x39d353], ['Pink', 0xff5fa2], ['Weiß', 0xf4f4f4], ['Türkis', 0x1dd3c4]],
  fur: [['Original', null], ['Braun', 0x8a5a32], ['Schwarz', 0x2a2522], ['Weiß', 0xf1ede6], ['Grau', 0x8d8f96], ['Rotbraun', 0xb5562a], ['Creme', 0xe8d2a6], ['Gold', 0xd9a441]],
};
let customHero = null, customYaw = 0.5;
function applyCustoms() { H.setCustoms(store.get().custom || {}); }
function showCustom() {
  const d = store.get();
  if (!customHero || !d.unlockedHeroes.includes(customHero)) customHero = d.selectedHero;
  const cu = H.customOf(customHero);
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');
  const opts = { ...CUSTOM_OPTS, jacket: d.cityMaster ? [...CUSTOM_OPTS.jacket, ['Gold ⭐ (Meister)', 0xc9a227]] : CUSTOM_OPTS.jacket, accent: d.cityChief ? [...CUSTOM_OPTS.accent, ['Gold 🏅 (Patrouillen-Chef)', 0xffd23f]] : CUSTOM_OPTS.accent };
  const sw = (key) => opts[key].map(([name, v]) => `<button class="swatch ${cu[key] === v ? 'on' : ''}" title="${name}" data-cust="${key}" data-val="${v}" style="background:${v == null ? `linear-gradient(135deg, ${hex(H.FUR_DEFAULT[customHero])} 50%, #fff 50%)` : hex(v)}"></button>`).join('');
  const tg = (key, label, on) => `<button class="${on ? 'on' : ''}" data-ctog="${key}">${label}</button>`;
  const el = $('#s-custom');
  el.innerHTML = `<button class="btn back" data-a="menu">◀ ZURÜCK</button><h1 class="title">FIGUREN ANPASSEN</h1>
    <div class="custom-tabs">${HERO_IDS.map((id) => `<button class="${id === customHero ? 'on' : ''}" data-chero="${id}" ${d.unlockedHeroes.includes(id) ? '' : 'disabled'}>${HEROES[id].name}${d.unlockedHeroes.includes(id) ? '' : ' 🔒'}</button>`).join('')}</div>
    <div class="custom-wrap">
      <div class="custom-preview"><div class="pic"></div><div class="rot-btns"><button class="btn small blue" data-crot="-1">⟲</button><button class="btn small blue" data-crot="1">⟳</button></div></div>
      <div class="custom-opts">
        <h3>Kleidung</h3><div class="toggles">${tg('outfit', '👮 Uniform', cu.outfit === 'uniform')}${tg('vest', '🦺 Nur Weste', cu.outfit === 'vest')}</div>
        <h3>Jacken-Farbe</h3><div class="swatches">${sw('jacket')}</div>
        <h3>Leuchtstreifen</h3><div class="swatches">${sw('accent')}</div>
        <h3>Fell</h3><div class="swatches">${sw('fur')}</div>
        <h3>Extras</h3><div class="toggles">${tg('hat', '🧢 Dienstmütze', cu.hat === 'cap')}${tg('glasses', '🕶️ Sonnenbrille', cu.glasses)}${tg('scarf', '🧣 Schal', cu.scarf)}</div>
        <p style="margin-top:12px"><button class="btn small grey" data-creset="1">Zurücksetzen</button></p>
      </div>
    </div>`;
  const pic = el.querySelector('.pic');
  const t = M.portrait(customHero, 'cheer', 0, 1, 150, 170, customYaw);
  if (t) { const c = A.toCanvas(t, 1.7); pic.appendChild(c); }
  show('custom');
}
function setCustom(fn) {
  store.update((d) => { d.custom = d.custom || {}; d.custom[customHero] = { ...(d.custom[customHero] || {}) }; fn(d.custom[customHero]); });
  applyCustoms();
  showCustom();
}
$('#s-custom').addEventListener('click', (e) => {
  const t = e.target.closest('[data-cust],[data-ctog],[data-chero],[data-crot],[data-creset]');
  if (!t) return;
  audio.play('click');
  if (t.dataset.chero) { customHero = t.dataset.chero; showCustom(); return; }
  if (t.dataset.crot) { customYaw += Number(t.dataset.crot) * 0.8; showCustom(); return; }
  if (t.dataset.creset) { store.update((d) => { if (d.custom) delete d.custom[customHero]; }); applyCustoms(); showCustom(); return; }
  if (t.dataset.cust) { const k = t.dataset.cust, v = t.dataset.val === 'null' ? null : Number(t.dataset.val); setCustom((c) => { c[k] = v; }); return; }
  const k = t.dataset.ctog;
  setCustom((c) => {
    const cur = H.customOf(customHero);
    if (k === 'outfit') c.outfit = 'uniform'; else if (k === 'vest') c.outfit = 'vest';
    else if (k === 'hat') c.hat = cur.hat === 'cap' ? 'none' : 'cap';
    else c[k] = !cur[k];
  });
});

// ------------------------------------------------------------ Stadt erkunden (freie 3D-Welt)
async function startCity() {
  stopGame();
  intro?.stop(); intro = null;
  const load = $('#loading');
  load.hidden = false; load.querySelector('.bar i').style.width = '30%';
  load.querySelector('p').textContent = 'Klosterneuburg wird aufgebaut …';
  const data = await loadCityData();
  load.querySelector('.bar i').style.width = '80%';
  await new Promise((r) => setTimeout(r, 30));
  show('game');
  const d = store.get();
  game = new CityMode($('#game-canvas'), {
    data, hero: d.selectedHero, quality: d.settings.quality, save: d.city || null,
    onSave: (c) => store.update((x) => { x.city = c; }),
    onPause: () => showCityPause(),
  });
  load.hidden = true;
  game.start();
  audio.stopMusic(0.5); // die Stadt hat eigene, live erzeugte Musik und Klangkulisse
}

function showCityPause() {
  const p = $('#pause');
  p.innerHTML = `<div class="panel-box pause-box"><h1 class="title">PAUSE</h1><p>Stadt erkunden · Klosterneuburg</p>
    <button class="btn green" data-c="resume">WEITER</button>
    <button class="btn purple" data-c="heroes">FIGUR WECHSELN</button>
    <button class="btn blue" data-c="menu">HAUPTMENÜ</button></div>`;
  p.hidden = false;
}

function stopGame() {
  if (game) { game.destroy(); game = null; }
  $('#pause').hidden = true;
}

function showPause() {
  const p = $('#pause');
  p.innerHTML = `<div class="panel-box pause-box"><h1 class="title">PAUSE</h1><p>${esc(LEVELS[game.levelId].title)}</p>
    <button class="btn green" data-p="resume">WEITER</button>
    <button class="btn orange" data-p="restart">NEU STARTEN</button>
    <button class="btn blue" data-p="chapters">KAPITELAUSWAHL</button>
    <button class="btn purple" data-p="menu">HAUPTMENÜ</button></div>`;
  p.hidden = false;
}

$('#pause').addEventListener('click', (e) => {
  const c = e.target.closest('[data-c]')?.dataset.c;
  if (c && game) {
    audio.play('click');
    if (c === 'resume') { $('#pause').hidden = true; game.resume(); }
    else if (c === 'heroes') { stopGame(); showHeroes(); }
    else { stopGame(); showMenu(); }
    return;
  }
  const a = e.target.closest('[data-p]')?.dataset.p;
  if (!a || !game) return;
  audio.play('click');
  const id = game.levelId;
  if (a === 'resume') { $('#pause').hidden = true; game.resume(); }
  else if (a === 'restart') { store.update((d) => { if (d.resume?.levelId === id) d.resume = null; }); startGame(id); }
  else if (a === 'chapters') { stopGame(); showAdventure(CAMPAIGN.books.indexOf(bookOf(id))); }
  else { stopGame(); showMenu(); }
});

// ------------------------------------------------------------ Kapitelabschluss
function showComplete(r) {
  const L = LEVELS[r.levelId], b = bookOf(r.levelId);
  const next = ORDER[ORDER.indexOf(r.levelId) + 1];
  const bookDone = b.chapters[b.chapters.length - 1] === r.levelId;
  const el = $('#s-complete');
  el.dataset.theme = L.theme;
  el.innerHTML = `<h1 class="title pop">${L.boss ? 'BOSS BESIEGT!' : 'KAPITEL GESCHAFFT!'}</h1>
    <div class="chapter-layout">
      <div class="panel-box story">
        <div class="big-stars">${[0, 1, 2].map((i) => `<span class="star ${r.stars[i] ? 'on' : ''}" style="animation-delay:${0.4 + i * 0.35}s">★</span>`).join('')}</div>
        <p class="result">Münzen: ${r.coins} von ${r.totalCoins}<br>Zeit: ${fmtTime(r.time)}${r.newBest ? ' – Neue Bestzeit!' : ''}<br>
        ${r.secretFound ? 'Geheime Pfotenmarke: gefunden!' : 'Geheime Pfotenmarke: noch versteckt …'}</p>
        <div class="caption-box">${esc(L.outro)}</div>
      </div>
      <div class="side">
        ${r.unlocked ? `<div class="burst">NEUE FIGUR:<br>${HEROES[r.unlocked].name.toUpperCase()}!</div>` : ''}
        <div class="pic"></div>
        <button class="btn green" data-a="${next ? 'chapter' : 'finale'}" data-id="${next || ''}">${!next ? 'ZUM FINALE' : bookDone ? 'NÄCHSTES BUCH' : 'WEITER'}</button>
        <button class="btn orange small" data-a="play" data-id="${r.levelId}">NOCHMAL</button>
        <button class="btn purple small" data-a="menu">HAUPTMENÜ</button>
      </div>
    </div>`;
  const hero = r.unlocked || r.hero;
  el.querySelector('.pic').appendChild(heroCanvas(hero, 'cheer', hero === 'piep' ? 2.4 : 1.6));
  [0, 1, 2].forEach((i) => { if (r.stars[i]) setTimeout(() => audio.play('star'), 500 + i * 350); });
  if (r.unlocked) setTimeout(() => audio.play(HEROES[r.unlocked].voice), 1200);
  show('complete');
}

function showFinale() {
  const o = $('#overlay');
  o.innerHTML = `<div class="finale"><h1 class="title">ENDE … FÜR JETZT!</h1>
    <p>Die Pfoten-Patrouille hat Klosterneuburg gerettet!<br>Sammle alle Sterne und Geheimnisse – und schau, ob neue Bücher dazukommen.</p>
    <div class="finale-heroes"></div><button class="btn green" data-x="menu">HAUPTMENÜ</button></div>`;
  HERO_IDS.forEach((id) => o.querySelector('.finale-heroes').appendChild(heroCanvas(id, 'cheer', id === 'piep' ? 2.4 : 1.6)));
  o.hidden = false;
  audio.play('fanfare');
  o.onclick = (e) => { if (e.target.closest('[data-x]')) { o.hidden = true; o.innerHTML = ''; showMenu(); } };
}

// ------------------------------------------------------------ Einführung
function showIntro(replay) {
  stopGame();
  show('intro');
  $('#intro-skip').textContent = replay ? 'ZURÜCK' : 'ÜBERSPRINGEN ▶▶';
  intro?.stop();
  intro = new Intro($('#s-intro'), () => finishIntro());
  intro.start();
}
function finishIntro() {
  intro?.stop();
  intro = null;
  if (!store.get().introSeen) store.update((d) => { d.introSeen = true; });
  showMenu();
}

// ------------------------------------------------------------ Klicks (zentral)
document.addEventListener('click', async (e) => {
  audio.unlock();
  const t = e.target.closest('[data-player],[data-edit],[data-a],[data-book],[data-chapter],[data-hero]');
  if (!t || t.disabled) return;
  if (t.classList.contains('locked')) {
    audio.play('hurt', 0.4);
    t.animate([{ transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 160 });
    return;
  }
  audio.play('click');
  if (t.dataset.player) { choosePlayer(t.dataset.player); return; }
  if (t.dataset.hero) {
    const id = t.dataset.hero;
    store.update((d) => { d.selectedHero = id; });
    audio.play(HEROES[id].voice);
    showHeroes();
    return;
  }
  if (t.dataset.chapter) { showChapter(t.dataset.chapter); return; }
  if (t.dataset.edit) {
    const id = t.dataset.edit, p = store.listProfiles().find((x) => x.id === id);
    nameDialog('Spieler umbenennen', p.name, (x, v) => {
      if (x === 'ok' && v) store.renameProfile(id, v);
      if (x === 'del') {
        confirmBox(`Spieler <b>${esc(p.name)}</b> mit ganzem Spielstand löschen?`, 'JA, LÖSCHEN', () => { store.deleteProfile(id); if (!store.listProfiles().length) store.listProfiles(); showPlayers(); });
        return;
      }
      showPlayers();
    }, store.listProfiles().length > 1 ? '<button class="btn red small" data-x="del">🗑 SPIELER LÖSCHEN</button>' : '');
    return;
  }
  const a = t.dataset.a;
  if (!a && t.dataset.book != null) { showAdventure(+t.dataset.book); return; }
  switch (a) {
    case 'start': continueGame(); break;
    case 'city': startCity(); break;
    case 'adventure': showAdventure(); break;
    case 'book': showAdventure(+t.dataset.book); break;
    case 'levels': showLevels(); break;
    case 'heroes': showHeroes(); break;
    case 'custom': showCustom(); break;
    case 'story': showIntro(true); break;
    case 'settings': showSettings(); break;
    case 'menu': showMenu(); break;
    case 'players': showPlayers(); break;
    case 'newplayer':
      nameDialog('Wie heißt der neue Spieler?', '', (x, v) => {
        if (x !== 'ok') return;
        const p = store.addProfile(v);
        choosePlayer(p.id);
      });
      break;
    case 'play': startGame(t.dataset.id, false); break;
    case 'resume': startGame(t.dataset.id, true); break;
    case 'chapter': showChapter(t.dataset.id); break;
    case 'finale': showFinale(); break;
    case 'cycle': {
      const d = store.get(), list = HERO_IDS.filter((h) => d.unlockedHeroes.includes(h));
      const n = list[(list.indexOf(d.selectedHero) + 1) % list.length];
      store.update((x) => { x.selectedHero = n; });
      audio.play(HEROES[n].voice);
      $('#s-chapter')._pic?.();
      break;
    }
    case 'quality':
      store.update((d) => { d.settings.quality = d.settings.quality === 'schnell' ? 'scharf' : 'schnell'; });
      showSettings(); break;
    case 'fps': store.update((d) => { d.settings.showFps = !d.settings.showFps; }); showSettings(); break;
    case 'export': store.exportFile(); break;
    case 'import': {
      const ok = await store.importFile();
      confirmBox(ok ? 'Spielstand geladen! ✔' : 'Diese Datei ist kein Spielstand.', 'OK', () => {});
      $('#overlay [data-x=no]')?.remove();
      showSettings();
      break;
    }
    case 'reset':
      confirmBox('Wirklich den ganzen Spielstand löschen?<br>Sterne, Münzen und freigeschaltete Figuren gehen verloren.', 'JA, LÖSCHEN', () => { store.resetProgress(); showMenu(); });
      break;
    case 'update':
      waitingWorker?.postMessage('SKIP_WAITING');
      break;
  }
});
$('#intro-skip').addEventListener('click', (e) => { e.stopPropagation(); audio.unlock(); audio.play('click'); finishIntro(); });

// iPad: Doppeltipp-Zoom und Kontextmenüs vermeiden
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('touchstart', () => audio.unlock(), { passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) audio.suspend(); else audio.resume(); });

// ------------------------------------------------------------ Service Worker
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const check = () => { if (reg.waiting && navigator.serviceWorker.controller) { waitingWorker = reg.waiting; if (document.body.dataset.screen === 'menu') showMenu(); } };
    check();
    reg.addEventListener('updatefound', () => {
      reg.installing?.addEventListener('statechange', check);
    });
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded || game) return;
    reloaded = true;
    location.reload();
  });
}

// ------------------------------------------------------------ Start
async function boot() {
  store.load();
  A.setQuality(Math.min(2, window.devicePixelRatio || 1) >= 2 ? 2 : 1.5);
  await A.loadOverrides();
  registerSW();
  const splash = $('#splash');
  // Echte 3D-Figuren auch in Menüs und Einführung
  const bar = splash.querySelector('.bar i');
  try {
    // Schnellstart: nur die drei Figuren vorab, Gegner im Hintergrund, Bosse erst bei Bedarf
    if (bar) bar.style.width = '100%';
    setTimeout(() => M.preload(['walker', 'jumper', 'flyer', 'shooter', 'brummbaron']), 300);
    const ENEMY_ANIM = { walker: 'move', jumper: 'move', flyer: 'move', shooter: 'idle' };
    applyCustoms();
    A.setProviders({
      hero: (id, anim, frame, n, w, h) => M.portrait(id, anim, frame, n, w, h),
      enemy: (kind, frame, w, h) => (M.loaded(kind) ? M.portrait(kind, ENEMY_ANIM[kind] || 'idle', frame, 2, w, h, 0.5) : null),
      boss: (kind, p, w, h) => (M.loaded(kind) ? M.portrait(kind, p === 'stunned' ? 'stunned' : 'idle', 0, 1, w, h, 0.5) : null),
    });
  } catch (e) { console.warn('3D-Porträts nicht verfügbar', e); }
  setTimeout(() => {
    splash.classList.add('gone');
    setTimeout(() => splash.remove(), 500);
    // Beim Start: Wer spielt? (die erste Berührung schaltet auch den Ton frei)
    showPlayers();
  }, 150);
}

window.__pfoten = { store, LEVELS, startGame: (id, r) => startGame(id, r), startCity: () => startCity(), get game() { return game; } };
boot();
