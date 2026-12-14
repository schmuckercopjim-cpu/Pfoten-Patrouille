// Das eigentliche Jump'n'Run-Level auf einem Canvas.
import { PHYS, HEROES, BOSS_NAMES, UNLOCK } from '../config.js';
import { LEVELS, CAMPAIGN } from '../data.js';
import * as A from '../art.js';
import * as audio from '../audio.js';
import * as store from '../storage.js';
import { parseLevel, World, T, K, key, hit, inset, midX, midY } from './world.js';
import { Player, Enemy, Hazard, MovingPlatform, Boss } from './entities.js';

const VH = 768;

export class Game {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} opts { levelId, resume, onFinish(result), onPause(), onError() }
   */
  constructor(canvas, opts) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.opts = opts;
    this.levelId = opts.levelId;
    this.def = LEVELS[this.levelId];
    const save = store.get();
    this.resumeState = opts.resume && opts.resume.levelId === this.levelId ? opts.resume : null;
    this.hero = this.resumeState?.hero || save.selectedHero;
    this.P = A.palette(this.def.theme);
    this.settings = save.settings;

    this.lv = parseLevel(this.def.rows);
    this.world = new World(this.lv);
    this.enemies = []; this.hazards = []; this.platforms = []; this.pickups = []; this.checkpoints = [];
    this.fx = []; this.words = [];
    this.trampSquash = new Map();
    this.secretAlpha = new Map();   // Geheimwand-Sichtbarkeit
    this.doorFade = new Map();
    this.elapsed = 0; this.coins = 0; this.totalCoins = 0; this.stars = [false, false, false]; this.keys = 0;
    this.secretFound = false; this.secretWallFound = false; this.collected = new Set();
    this.arenaActive = false; this.finished = false; this.paused = false;
    this.acc = 0; this.last = 0; this.running = false; this.lightning = 6; this.flash = 0; this.shake = 0;
    this.message = null; this.decoy = null; this.hitSet = new Set(); this.bossBar = null;
    this.input = { left: false, right: false, jumpHeld: false, jumpPressed: false, actionHeld: false, actionPressed: false, specialPressed: false };
    this.touches = new Map();
    this.keysDown = new Set();
    this.padPrev = {};
    this.fpsT = 0; this.fpsN = 0; this.fps = 0;

    this.build();
    const s = this.lv.start;
    this.checkpoint = { x: (s.col + 0.5) * T, y: s.row * T };
    this.player = new Player(this.hero, this.checkpoint.x, this.checkpoint.y);
    this.player.sens = this.settings.sensitivity;
    this.applyResume();
    this.cam = { x: midX(this.player.box), y: VH / 2 };
    this.camTarget = { ...this.cam };
    this.resize();
    this.clampCam(this.cam);

    this.onResize = () => this.resize();
    this.onKeyDown = (e) => this.key(e, true);
    this.onKeyUp = (e) => this.key(e, false);
    this.onPointer = (e) => this.pointer(e);
    this.onVis = () => { if (document.hidden) { this.saveResume(); this.pause(); } };
    this.onHide = () => this.saveResume();
    window.addEventListener('pagehide', this.onHide);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) canvas.addEventListener(t, this.onPointer);
    document.addEventListener('visibilitychange', this.onVis);

    audio.playMusic(this.def.music.replace('musik_', ''));
    this.say(`📍 Klosterneuburg – ${this.def.place || this.def.title}`, 3);
    this.later(3.1, () => { if (!this.message) this.say(`Kapitel ${this.def.chapter}: ${this.def.title}`, 2); });
    if (this.levelId === CAMPAIGN.books[0].chapters[0] && !this.resumeState) {
      this.later(3, () => this.say('Links/rechts laufen · Grün: Springen · Orange: Aktion · Lila: Spezial', 4.5));
    }
  }

  // ------------------------------------------------------------ Aufbau
  build() {
    const lv = this.lv;
    let starIdx = 0;
    for (const s of lv.spawns) {
      const x = (s.col + 0.5) * T, y = s.row * T;
      if (['walker', 'jumper', 'flyer', 'shooter'].includes(s.kind)) { const en = new Enemy(s.kind, x, y); en.idx = this.enemies.length; this.enemies.push(en); }
      else if (s.kind === 'checkpoint') this.checkpoints.push({ col: s.col, row: s.row, active: false, box: { x: x - 24, y, w: 48, h: 96 }, pop: 0 });
      else {
        const sz = { coin: 30, star: 40, key: 36, secret: 40 }[s.kind];
        const p = { kind: s.kind, col: s.col, row: s.row, x, y: y + T / 2, box: { x: x - sz / 2, y: y + T / 2 - sz / 2, w: sz, h: sz }, taken: false, t: Math.random() * 6, glow: 0 };
        if (s.kind === 'star') p.star = Math.min(starIdx++, 2);
        if (s.kind === 'coin') this.totalCoins++;
        this.pickups.push(p);
      }
    }
    for (const s of lv.platforms) this.platforms.push(new MovingPlatform(s));
    for (let r = 0; r < lv.rows; r++) for (let c = 0; c < lv.cols; c++) if (this.world.raw(c, r) === K.secret) this.secretAlpha.set(key(c, r), 1);
    const e = lv.exit;
    this.exitRect = { x: e.col * T - 6, y: e.row * T, w: T + 12, h: T * 2 };
    this.exitVisible = true;
    if (this.def.boss && lv.bossSpawn && lv.arenaLeft != null && lv.arenaRight != null) {
      this.arenaMin = (lv.arenaLeft + 1) * T;
      this.arenaMax = lv.arenaRight * T;
      this.arenaGround = lv.bossSpawn.row * T;
      this.boss = new Boss(this.def.boss, (lv.bossSpawn.col + 0.5) * T, lv.bossSpawn.row * T, this.arenaMin, this.arenaMax);
      this.boss.onLand = (x, y) => { this.puff(x, y, 8); this.shake = 10; };
      this.exitVisible = false;
      this.barrierAlpha = 0;
    }
  }

  applyResume() {
    const r = this.resumeState;
    if (!r) return;
    const got = new Set(r.collected);
    for (const p of this.pickups) if (got.has(key(p.col, p.row))) p.taken = true;
    this.collected = got;
    this.coins = r.coins; this.stars = [0, 1, 2].map((i) => !!r.stars[i]); this.keys = r.keys;
    this.secretFound = r.secretFound; this.elapsed = r.elapsed;
    for (const k of r.openedDoors || []) { const [c, rr] = k.split(',').map(Number); this.world.openDoor(c, rr); }
    this.checkpoint = { x: r.cx, y: r.cy };
    for (const cp of this.checkpoints) if (cp.col * T <= r.cx) cp.active = true;
    const gone = new Set(r.defeated || []);
    for (const e of this.enemies) if (gone.has(e.idx)) { e.alive = false; e.dying = 0; }
    if (this.boss && r.bossHp) this.boss.hp = Math.max(1, r.bossHp);
    const exact = r.px != null && r.py != null;
    this.player.respawn(exact ? r.px : r.cx, exact ? r.py : r.cy, true);
    if (r.hearts) this.player.hearts = Math.min(this.player.maxHearts, Math.max(1, r.hearts));
    this.say(exact ? 'Weiter geht\'s – genau dort, wo du aufgehört hast!' : 'Weiter geht\'s am Checkpoint!', 2.2);
  }

  // ------------------------------------------------------------ Lebenszyklus
  start() {
    this.running = true;
    this.last = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      this.frame(now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) this.canvas.removeEventListener(t, this.onPointer);
    document.removeEventListener('visibilitychange', this.onVis);
    window.removeEventListener('pagehide', this.onHide);
    for (const t of this.timers || []) clearTimeout(t);
    A.purgeTheme();
  }

  pause() {
    if (this.paused || this.finished) return;
    this.saveResume();
    this.paused = true;
    this.touches.clear(); this.syncTouch();
    audio.duck(true);
    this.opts.onPause?.();
  }

  resume() {
    if (!this.paused) return;
    this.paused = false;
    this.last = performance.now();
    this.acc = 0;
    audio.duck(false);
  }

  later(sec, fn) {
    this.timers = this.timers || [];
    this.timers.push(setTimeout(() => { if (this.running) fn(); }, sec * 1000));
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    const cssW = Math.max(1, r.width), cssH = Math.max(1, r.height);
    const dpr = this.settings.quality === 'schnell' ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.VW = Math.max(768, VH * cssW / cssH);
    this.scale = this.canvas.height / VH;
    this.cssScale = cssH / VH;
    this.layoutControls();
  }

  // ------------------------------------------------------------ Eingabe
  layoutControls() {
    const s = this.settings.controlScale * (0.9 + this.settings.sensitivity * 0.1), W = this.VW;
    this.buttons = {
      left: { x: 100 * s, y: VH - 100 * s, r: 64 * s, icon: 'left', color: A.C.blue },
      right: { x: 250 * s, y: VH - 100 * s, r: 64 * s, icon: 'right', color: A.C.blue },
      jump: { x: W - 100 * s, y: VH - 105 * s, r: 72 * s, icon: 'jump', color: A.C.green },
      action: { x: W - 245 * s, y: VH - 80 * s, r: 56 * s, icon: 'action', color: A.C.orange },
      special: { x: W - 175 * s, y: VH - 225 * s, r: 50 * s, icon: 'special', color: A.C.purple },
      pause: { x: W - 48, y: 48, r: 32, icon: 'pause', color: A.C.grey },
    };
  }

  toView(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / this.cssScale, y: (e.clientY - r.top) / this.cssScale };
  }

  buttonAt(p) {
    const B = this.buttons;
    if (Math.hypot(p.x - B.pause.x, p.y - B.pause.y) < 60) return 'pause';
    if (p.x < this.VW / 2 - 80 && p.y > VH - 330) return p.x < (B.left.x + B.right.x) / 2 ? 'left' : 'right';
    if (p.x > this.VW / 2 + 40 && p.y > VH - 360) {
      let best = null, bd = Infinity;
      for (const b of ['jump', 'action', 'special']) {
        const d = Math.hypot(p.x - B[b].x, p.y - B[b].y);
        if (d < B[b].r * 1.7 && d < bd) { best = b; bd = d; }
      }
      if (!best && p.x > this.VW - 220) best = 'jump';
      return best;
    }
    return null;
  }

  pointer(e) {
    e.preventDefault();
    audio.unlock();
    if (this.paused || this.finished) return;
    const p = this.toView(e);
    if (e.type === 'pointerdown') {
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* egal */ }
      const b = this.buttonAt(p);
      if (!b) return;
      if (b === 'pause') { this.pause(); return; }
      this.touches.set(e.pointerId, b);
      if (b === 'jump') this.input.jumpPressed = true;
      if (b === 'action') this.input.actionPressed = true;
      if (b === 'special') this.input.specialPressed = true;
      this.pressFx(b);
    } else if (e.type === 'pointermove') {
      const old = this.touches.get(e.pointerId);
      if (old === 'left' || old === 'right') {
        const b = this.buttonAt(p);
        if (b === 'left' || b === 'right') this.touches.set(e.pointerId, b);
      }
    } else {
      this.touches.delete(e.pointerId);
    }
    this.syncTouch();
  }

  pressFx(b) { this.buttons[b].press = 0.12; }

  syncTouch() {
    const held = new Set(this.touches.values());
    this.tLeft = held.has('left'); this.tRight = held.has('right');
    this.tJump = held.has('jump'); this.tAction = held.has('action');
  }

  key(e, down) {
    const k = e.key.toLowerCase();
    const map = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'jump', w: 'jump', ' ': 'jump', x: 'action', j: 'action', arrowdown: 'action', s: 'action', c: 'special', k: 'special', shift: 'special' };
    if (k === 'escape' || k === 'p') { if (down) (this.paused ? null : this.pause()); return; }
    const a = map[k];
    if (!a) return;
    e.preventDefault();
    audio.unlock();
    if (down && !this.keysDown.has(a)) {
      if (a === 'jump') this.input.jumpPressed = true;
      if (a === 'action') this.input.actionPressed = true;
      if (a === 'special') this.input.specialPressed = true;
    }
    if (down) this.keysDown.add(a); else this.keysDown.delete(a);
  }

  pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = [...pads].find((p) => p && p.connected);
    if (!pad) return {};
    const b = (i) => !!pad.buttons[i]?.pressed;
    const ax = pad.axes[0] || 0;
    const st = {
      left: b(14) || ax < -0.35, right: b(15) || ax > 0.35, jump: b(0), action: b(2) || b(7), special: b(3) || b(1) || b(6), down: b(13), pause: b(9),
    };
    if (st.jump && !this.padPrev.jump) this.input.jumpPressed = true;
    if (st.action && !this.padPrev.action) this.input.actionPressed = true;
    if (st.special && !this.padPrev.special) this.input.specialPressed = true;
    if (st.pause && !this.padPrev.pause) this.pause();
    this.padPrev = st;
    return st;
  }

  readInput() {
    const pad = this.pollPad(), k = this.keysDown, i = this.input;
    const left = this.tLeft || k.has('left') || pad.left, right = this.tRight || k.has('right') || pad.right;
    const out = {
      h: (right ? 1 : 0) - (left ? 1 : 0),
      jumpHeld: this.tJump || k.has('jump') || !!pad.jump,
      actionHeld: this.tAction || k.has('action') || !!pad.action || !!pad.down,
      jumpPressed: i.jumpPressed, actionPressed: i.actionPressed, specialPressed: i.specialPressed,
    };
    i.jumpPressed = i.actionPressed = i.specialPressed = false;
    if (this.finished) return { h: 0, jumpHeld: false, actionHeld: false, jumpPressed: false, actionPressed: false, specialPressed: false };
    return out;
  }

  // ------------------------------------------------------------ Spielschleife
  frame(now) {
    let dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.paused) { this.render(); return; }
    this.fpsN++; this.fpsT += dt;
    if (this.fpsT >= 0.5) { this.fps = Math.round(this.fpsN / this.fpsT); this.fpsN = 0; this.fpsT = 0; }

    const inp = this.readInput();
    this.acc += dt;
    let steps = 0;
    while (this.acc >= PHYS.step && steps < 12) {
      this.sim(PHYS.step, inp);
      inp.jumpPressed = inp.actionPressed = inp.specialPressed = false;
      this.acc -= PHYS.step;
      steps++;
    }
    if (steps === 12) this.acc = 0;
    this.player.updateAnim(dt);
    this.updateFx(dt);
    this.updateCamera(dt);
    this.render();
  }

  sim(dt, inp) {
    if (!this.finished) this.elapsed += dt;
    // Sichere Position merken und regelmäßig automatisch speichern
    const pl = this.player;
    if (pl.grounded && !pl.inWater && pl.hurtT <= 0 && pl.invul <= 0 && !pl.platform && pl.hearts > 0) {
      this.safePos = { x: pl.box.x + pl.box.w / 2, y: pl.box.y };
    }
    this.autoT = (this.autoT || 0) + dt;
    if (this.autoT > 4 && !this.finished) { this.autoT = 0; this.saveResume(); }
    for (const p of this.platforms) p.update(dt);
    const ev = [];
    this.player.step(dt, inp, this.world, this.platforms, ev);
    for (const e of ev) this.handle(e);
    this.tiles();
    this.collect();
    this.updateEnemies(dt);
    this.updateHazards(dt);
    this.updateBoss(dt);
    if (this.decoy) { this.decoy.t -= dt; if (this.decoy.t <= 0) this.decoy = null; }
    if (!this.finished && this.exitVisible && hit(this.player.box, this.exitRect)) this.finish();
  }

  handle(e) {
    const p = this.player;
    switch (e.t) {
      case 'jump': audio.play(e.double ? 'jump2' : 'jump'); if (e.double) this.puff(midX(p.box), p.box.y, 4); break;
      case 'land': if (e.hard) { this.puff(midX(p.box), p.box.y, 5); audio.play('stomp', 0.4); } break;
      case 'tramp':
        audio.play('boing');
        this.trampSquash.set(key(e.pos.col, e.pos.row), 0.15);
        this.word('BOING!', midX(p.box), p.box.y + 30, A.C.pink, 26);
        break;
      case 'attack':
        this.hitSet.clear();
        audio.play(p.d.attack === 'squeak' ? 'squeak' : 'whoosh');
        if (p.d.attack === 'bite') audio.play('bark', 0.6);
        break;
      case 'special': this.special(e.s); break;
      case 'splash': audio.play('splash'); this.puff(midX(p.box), p.box.y, 6); break;
      case 'step': audio.play('step', 0.35, true); break;
    }
  }

  special(s) {
    const p = this.player, px = midX(p.box);
    if (s === 'sniff') {
      audio.play('sniff'); audio.play('bark', 0.7);
      this.fx.push({ kind: 'ring', x: px, y: midY(p.box), life: 0.7, max: 0.7 });
      const R = 14 * T;
      let found = 0;
      for (const e of this.enemies) if (e.alive && Math.abs(midX(e.box) - px) < R) { e.revealT = 4; found++; }
      for (const [k, a] of this.secretAlpha) {
        const [c, r] = k.split(',').map(Number);
        if (Math.abs((c + 0.5) * T - px) < R && a > 0.5) {
          this.secretAlpha.set(k, 0.45); found++;
          this.sparkle((c + 0.5) * T, (r + 0.5) * T, 4);
          this.later(4, () => { if (this.secretAlpha.get(k) === 0.45) this.secretAlpha.set(k, 1); });
        }
      }
      for (const q of this.pickups) if ((q.kind === 'secret' || q.kind === 'star') && Math.abs(q.x - px) < R) q.glow = 4.5;
      this.say(found ? 'Schnüff, schnüff! Da ist etwas!' : 'Schnüff … hier riecht nichts verdächtig.', 1.6);
    } else if (s === 'slide') {
      audio.play('meow', 0.7); audio.play('whoosh'); this.puff(px, p.box.y, 4);
    } else if (s === 'decoy') {
      audio.play('decoy'); audio.play('squeak', 0.6);
      this.decoy = { x: px, y: p.box.y, t: 5 };
      let lured = 0;
      for (const e of this.enemies) if (e.alive && Math.abs(midX(e.box) - px) < 9 * T && Math.abs(midY(e.box) - midY(p.box)) < 5 * T) { e.distract(px, 5); lured++; }
      this.say(lured ? 'Käse! Die Roboter sind abgelenkt.' : 'Käseköder ausgelegt.', 1.5);
    }
  }

  tiles() {
    const p = this.player, b = p.box, w = this.world;
    if (b.y + b.h < -40) {
      audio.play('hurt');
      p.hearts--;
      this.respawn(p.hearts > 0 ? 'Hoppla! Zurück zum Checkpoint.' : 'Nochmal versuchen!');
      return;
    }
    const feet = { x: b.x + 4, y: b.y, w: b.w - 8, h: 20 };
    const sp = w.first(feet, K.spikes);
    if (sp && b.y < sp.row * T + T * 0.55) this.damage(midX(b) - p.facing * 10, true);
    if (this.keys > 0) {
      const door = w.first({ x: b.x - 8, y: b.y + 2, w: b.w + 16, h: b.h - 4 }, K.door);
      if (door) {
        this.keys--;
        for (const o of w.openDoor(door.col, door.row)) this.doorFade.set(key(o.col, o.row), 0.3);
        audio.play('door'); this.say('Tür geöffnet!', 1.2);
      }
    }
    const sw = w.first(b, K.secret);
    if (sw) this.revealSecret(sw.col, sw.row);
    for (const cp of this.checkpoints) {
      if (!cp.active && hit(b, cp.box)) {
        cp.active = true; cp.pop = 0.25;
        this.checkpoint = { x: (cp.col + 0.5) * T, y: cp.row * T };
        audio.play('checkpoint');
        this.sparkle(cp.box.x + 24, cp.box.y + 80, 6);
        this.say('Checkpoint! Spielstand gesichert.', 1.4);
        p.hearts = p.maxHearts;
        this.saveResume();
      }
    }
  }

  revealSecret(c, r) {
    const stack = [[c, r]], seen = new Set();
    while (stack.length) {
      const [x, y] = stack.pop(), k = key(x, y);
      if (seen.has(k) || !this.secretAlpha.has(k)) continue;
      seen.add(k);
      this.secretAlpha.set(k, 0.3);
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    if (!this.secretWallFound) { this.secretWallFound = true; audio.play('secret'); this.say('Ein Geheimgang!', 1.5); }
  }

  collect() {
    const b = this.player.box;
    for (const p of this.pickups) {
      if (p.taken || !hit(b, p.box)) continue;
      p.taken = true;
      this.collected.add(key(p.col, p.row));
      this.fx.push({ kind: 'pickup', tex: this.pickupTex(p), x: p.x, y: p.y, life: 0.3, max: 0.3 });
      if (p.kind === 'coin') { this.coins++; this.coinBump = 0.15; audio.play('coin', 1, true); }
      else if (p.kind === 'star') {
        this.stars[p.star] = true; this.starPop = [p.star, 0.3]; audio.play('star'); this.sparkle(p.x, p.y, 8);
        this.say(`Stern ${this.stars.filter(Boolean).length} von 3!`, 1.2);
      } else if (p.kind === 'key') { this.keys++; audio.play('key'); this.say('Schlüssel gefunden! Er öffnet eine Tür.', 1.8); }
      else if (p.kind === 'secret') { this.secretFound = true; audio.play('secret'); this.sparkle(p.x, p.y, 10); this.say('Geheime Pfotenmarke gefunden!', 1.8); }
    }
  }

  updateEnemies(dt) {
    const p = this.player, ab = p.attacking ? p.attackBox() : null;
    for (const e of this.enemies) {
      if (e.dying > 0) { e.dying -= dt; continue; }
      if (!e.alive || Math.abs(midX(e.box) - this.cam.x) > this.VW) continue;
      e.update(dt, this.world, midX(p.box), midY(p.box), (h) => { this.hazards.push(h); this.near('shoot', midX(h.box)); });
      if (!e.alive) continue;
      if (ab && hit(ab, e.box) && !this.hitSet.has(e)) { this.hitSet.add(e); this.defeat(e, ['ZACK!', 'BONK!', 'WUMMS!'][Math.random() * 3 | 0]); continue; }
      if (!hit(p.box, e.box)) continue;
      if (p.sliding) { this.defeat(e, 'RUTSCH!'); continue; }
      if (p.vy < 0 && p.box.y > midY(e.box) - 6) {
        this.defeat(e, 'PLATSCH!'); p.bounce(this.tJump || this.keysDown.has('jump') || this.padPrev.jump); audio.play('stomp');
      } else if (e.harmful) this.damage(midX(e.box), false);
    }
  }

  defeat(e, word) {
    e.defeat();
    audio.play('hit', 1, true);
    this.word(word, midX(e.box), e.box.y + e.box.h + 20, A.C.yellow, 26);
    this.puff(midX(e.box), midY(e.box), 6);
  }

  updateHazards(dt) {
    const p = this.player;
    for (const h of this.hazards) {
      if (h.dead) continue;
      if (h.update(dt, this.world)) {
        this.puff(midX(h.box), midY(h.box), 4);
        if (h.kind === 'bomb') {
          this.near('stomp', midX(h.box));
          this.word('BUMM!', midX(h.box), h.box.y + h.box.h + 16, A.C.orange, 22);
          if (hit({ x: h.box.x - 24, y: h.box.y - 10, w: h.box.w + 48, h: h.box.h + 20 }, p.box)) this.damage(midX(h.box), true);
        }
      }
      if (!h.dead && hit(inset(h.box, 3, 3), p.box)) {
        if (p.attacking && (h.kind === 'ball' || h.kind === 'bolt') && hit(p.attackBox(), h.box)) this.puff(midX(h.box), midY(h.box), 3);
        else this.damage(midX(h.box), h.kind === 'shockwave');
        h.dead = true;
      }
    }
    this.hazards = this.hazards.filter((h) => !h.dead);
  }

  damage(fromX, knockUp) {
    if (this.finished) return;
    const p = this.player;
    if (!p.hurt(fromX)) return;
    if (knockUp) p.vy = 700;
    audio.play('hurt'); audio.play(p.d.voice, 0.6);
    this.heartPulse = 0.25; this.shake = 6;
    if (p.hearts <= 0) this.respawn('Nochmal versuchen!');
  }

  respawn(msg) {
    const p = this.player, refill = p.hearts <= 0;
    let pt = this.checkpoint;
    if (this.arenaActive) pt = { x: this.arenaMin + T * 1.5, y: this.arenaGround };
    p.respawn(pt.x, pt.y, refill);
    this.say(msg, 1.4);
    this.flash = 0.7;
    this.camTarget.x = pt.x;
  }

  // ------------------------------------------------------------ Boss
  updateBoss(dt) {
    const boss = this.boss;
    if (!boss) return;
    const p = this.player;
    if (this.arenaActive || boss.defeated) this.barrierAlpha = Math.max(0, Math.min(1, this.barrierAlpha + (this.arenaActive ? dt * 2.5 : -dt * 2.5)));
    if (!this.arenaActive && !boss.defeated && p.box.x > this.arenaMin + T * 0.5) this.startBoss();
    if (!this.arenaActive) { if (boss.defeated) boss.update(dt, this.world, 0, 0, () => {}, () => {}); return; }
    boss.update(dt, this.world, midX(p.box), midY(p.box), (h) => this.hazards.push(h), (x, y) => {
      const n = this.enemies.filter((e) => e.alive && e.kind === 'flyer' && midX(e.box) > this.arenaMin).length;
      if (n >= 2) return;
      this.enemies.push(new Enemy('flyer', x, y));
      this.puff(x, y, 6);
    });
    if (boss.defeated) { this.endBoss(); return; }
    const atk = p.attacking ? p.attackBox() : null;
    if (boss.vulnerable) {
      const stomp = p.vy < 0 && hit(p.box, boss.weak) && p.box.y > midY(boss.weak) - 10;
      if ((stomp || (atk && hit(atk, boss.weak)) || (p.sliding && hit(p.box, boss.box))) && boss.takeHit()) {
        if (stomp) p.bounce(true);
        this.word(['KAWUMM!', 'PENG!', 'ZONG!'][Math.random() * 3 | 0], midX(boss.box), boss.box.y + boss.box.h + 30, A.C.red, 32);
        this.shake = 8;
        if (boss.hp === 4) this.say(`${BOSS_NAMES[boss.kind]} wird wütend!`, 1.5);
        if (boss.hp === 2) this.say('Letzte Phase – gleich geschafft!', 1.5);
      }
    } else if (hit(inset(p.box, 6, 6), inset(boss.box, 10, 6))) {
      if (p.vy < 0 && p.box.y > boss.box.y + boss.box.h - 26) { p.bounce(true); audio.play('boing', 0.6); }
      else if (boss.harmful) this.damage(midX(boss.box), true);
    }
  }

  startBoss() {
    this.arenaActive = true;
    this.world.barrier = true;
    this.bossBar = { show: 0 };
    audio.playMusic('boss');
    this.say(this.boss.kind === 'roborumpel'
      ? 'Lass ihn gegen die Wand rennen – dann auf die Glühbirne springen!'
      : 'Weiche den Bomben aus! Nach dem Sturzflug steckt er fest!', 3.2);
    this.word('ALARM!', midX(this.boss.box), this.boss.box.y + this.boss.box.h + 40, A.C.red, 34);
    this.shake = 10;
    this.later(1, () => this.boss.start());
  }

  endBoss() {
    if (!this.arenaActive) return;
    this.arenaActive = false;
    this.world.barrier = false;
    this.hazards = [];
    for (const e of this.enemies) if (e.alive && midX(e.box) > this.arenaMin) e.defeat();
    const b = this.boss.box;
    this.word('GESCHAFFT!', midX(b), midY(b) + 60, A.C.green, 40);
    audio.play('fanfare');
    audio.playMusic('sieg', false);
    this.say(`${BOSS_NAMES[this.boss.kind]} ist besiegt! Lauf zur Zielfahne!`, 3);
    this.exitVisible = true;
    this.exitPop = 0.4;
    this.bossBar = null;
  }

  // ------------------------------------------------------------ Ende & Speichern
  finish() {
    if (this.finished) return;
    this.finished = true;
    const p = this.player;
    p.cheer();
    audio.play('fanfare'); audio.play(p.d.voice);
    audio.playMusic('sieg', false);
    this.word('SUPER!', midX(p.box), p.box.y + p.box.h + 50, A.C.green, 40);
    this.sparkle(midX(p.box), midY(p.box), 12);
    let newBest = false, unlocked = null;
    const time = this.elapsed, id = this.levelId, def = this.def;
    store.update((d) => {
      const pr = d.progress[id] || { completed: false, stars: [false, false, false], bestTime: null, bestCoins: 0, secretFound: false, played: 0 };
      pr.completed = true;
      pr.stars = pr.stars.map((s, i) => s || this.stars[i]);
      if (pr.bestTime == null || time < pr.bestTime) { pr.bestTime = time; newBest = true; }
      pr.bestCoins = Math.max(pr.bestCoins || 0, this.coins);
      pr.secretFound = pr.secretFound || this.secretFound;
      pr.played = (pr.played || 0) + 1;
      d.progress[id] = pr;
      // Freischaltung über gesammelte Sterne und Geheimnisse (siehe UNLOCK in config.js)
      const ps = Object.values(d.progress);
      const stars = ps.reduce((a, q) => a + q.stars.filter(Boolean).length, 0), secrets = ps.filter((q) => q.secretFound).length;
      for (const [hero, need] of Object.entries(UNLOCK)) {
        if (!d.unlockedHeroes.includes(hero) && stars >= need.stars && secrets >= (need.secrets || 0)) { d.unlockedHeroes.push(hero); unlocked = unlocked || hero; }
      }
      void def;
      if (d.resume?.levelId === id) d.resume = null;
    });
    const result = { levelId: id, hero: this.hero, time, coins: this.coins, totalCoins: this.totalCoins, stars: [...this.stars], secretFound: this.secretFound, newBest, unlocked };
    this.later(2.4, () => this.opts.onFinish?.(result));
  }

  saveResume() {
    if (this.finished) return;
    let pos = this.safePos || null;
    if (this.arenaActive) pos = { x: this.arenaMin + T * 1.5, y: this.arenaGround };
    const r = {
      levelId: this.levelId, hero: this.hero, cx: this.checkpoint.x, cy: this.checkpoint.y, collected: [...this.collected],
      coins: this.coins, stars: [...this.stars], keys: this.keys, secretFound: this.secretFound, elapsed: this.elapsed,
      openedDoors: [...this.world.openDoors], px: pos?.x ?? null, py: pos?.y ?? null, hearts: this.player.hearts,
      defeated: this.enemies.filter((e) => e.idx != null && !e.alive).map((e) => e.idx),
      bossHp: this.boss ? this.boss.hp : null, savedAt: Date.now(),
    };
    store.update((d) => { d.resume = r; });
  }

  // ------------------------------------------------------------ Effekte
  say(text, dur = 2.2) { this.message = { text, t: dur, max: dur }; }
  word(text, x, y, fill, size) { this.words.push({ text, x, y, fill, size, t: 0, max: 0.8, rot: (Math.random() - 0.5) * 0.5 }); }
  puff(x, y, n = 6) {
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, d = 18 + Math.random() * 16;
      this.fx.push({ kind: 'dust', x, y, vx: Math.cos(a) * d / 0.3, vy: (Math.sin(a) * d * 0.6 + 8) / 0.3, life: 0.3, max: 0.3, s: 0.6 + Math.random() * 0.6 });
    }
  }
  sparkle(x, y, n = 5) {
    for (let i = 0; i < n; i++) {
      this.fx.push({ kind: 'spark', x, y, vx: (Math.random() - 0.5) * 130, vy: 20 + Math.random() * 80, life: 0.45, max: 0.45, rot: 0 });
    }
  }
  near(sfx, x) { if (Math.abs(x - this.cam.x) < this.VW * 0.6) audio.play(sfx, 0.6); }

  updateFx(dt) {
    for (const f of this.fx) {
      f.life -= dt;
      if (f.vx !== undefined) { f.x += f.vx * dt; f.y += f.vy * dt; }
      if (f.kind === 'spark') f.rot += 7 * dt;
      if (f.kind === 'pickup') f.y += 160 * dt;
    }
    this.fx = this.fx.filter((f) => f.life > 0);
    for (const w of this.words) w.t += dt;
    this.words = this.words.filter((w) => w.t < w.max);
    if (this.message) { this.message.t -= dt; if (this.message.t <= 0) this.message = null; }
    for (const [k, v] of this.trampSquash) { if (v - dt <= 0) this.trampSquash.delete(k); else this.trampSquash.set(k, v - dt); }
    for (const [k, v] of this.doorFade) { if (v - dt <= 0) this.doorFade.delete(k); else this.doorFade.set(k, v - dt); }
    for (const p of this.pickups) { p.t += dt; p.glow = Math.max(0, p.glow - dt); }
    for (const cp of this.checkpoints) cp.pop = Math.max(0, cp.pop - dt);
    for (const b of Object.values(this.buttons)) if (b.press) b.press = Math.max(0, b.press - dt);
    this.flash = Math.max(0, this.flash - dt * 2);
    this.shake = Math.max(0, this.shake - dt * 40);
    this.coinBump = Math.max(0, (this.coinBump || 0) - dt);
    this.heartPulse = Math.max(0, (this.heartPulse || 0) - dt);
    this.exitPop = Math.max(0, (this.exitPop || 0) - dt);
    if (this.starPop) { this.starPop[1] -= dt; if (this.starPop[1] <= 0) this.starPop = null; }
    if (this.bossBar) this.bossBar.show = Math.min(1, this.bossBar.show + dt * 4);
    if (this.P.style === 'storm') {
      this.lightning -= dt;
      if (this.lightning <= 0) { this.lightning = 6 + Math.random() * 5; this.flash = 0.6; audio.play('thunder', 0.7); }
    }
  }

  // ------------------------------------------------------------ Kamera
  clampCam(c) {
    let minX = this.VW / 2, maxX = this.world.width - this.VW / 2;
    if (this.arenaActive) {
      minX = Math.max(minX, this.arenaMin - T + this.VW / 2);
      maxX = Math.min(maxX, this.arenaMax + T - this.VW / 2);
      if (maxX < minX) minX = maxX = (this.arenaMin + this.arenaMax) / 2;
    }
    if (maxX < minX) minX = maxX = this.world.width / 2;
    const minY = VH / 2, maxY = Math.max(minY, this.world.height - VH / 2);
    c.x = Math.min(Math.max(c.x, minX), maxX);
    c.y = Math.min(Math.max(c.y, minY), maxY);
    return c;
  }

  updateCamera(dt) {
    const p = this.player.box, t = this.camTarget;
    t.x += (midX(p) + this.player.facing * 90 - t.x) * Math.min(1, dt * 3);
    t.y += (midY(p) + 80 - t.y) * Math.min(1, dt * 4);
    const goal = this.clampCam({ ...t }), k = Math.min(1, dt * 8);
    this.cam.x += (goal.x - this.cam.x) * k;
    this.cam.y += (goal.y - this.cam.y) * k;
  }

  // ------------------------------------------------------------ Zeichnen
  sx(wx) { return wx - (this.cam.x - this.VW / 2) + this.shakeX; }
  sy(wy) { return VH - (wy - (this.cam.y - VH / 2)) + this.shakeY; }

  /** Textur mit Ankerpunkt (ax: 0..1 horizontal, ay: 0 = unten, 1 = oben) an Weltposition zeichnen. */
  spr(t, wx, wy, ax = 0.5, ay = 0, flip = false, alpha = 1, sc = 1, scY = sc, rot = 0) {
    const g = this.g, w = t.w * sc, h = t.h * scY;
    const x = this.sx(wx), y = this.sy(wy);
    if (x + w < -50 || x - w > this.VW + 50) return;
    g.save();
    g.globalAlpha = alpha;
    g.translate(x, y);
    if (rot) g.rotate(rot);
    if (flip) g.scale(-1, 1);
    g.drawImage(t.img, -ax * w, -(1 - ay) * h + 0, w, h);
    g.restore();
  }

  render() {
    const g = this.g, VW = this.VW;
    g.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    this.shakeX = this.shake ? (Math.random() - 0.5) * this.shake : 0;
    this.shakeY = this.shake ? (Math.random() - 0.5) * this.shake : 0;

    // Himmel & Parallax
    g.drawImage(A.skyTex(this.P).img, 0, 0, VW, VH);
    const camLeft = this.cam.x - VW / 2;
    if (this.P.style === 'city' || this.P.style === 'roofs') {
      const cl = A.cloudTex(), off = (camLeft * 0.06) % 1024;
      for (let i = -1; i < VW / 1024 + 1; i++) for (const [x, y, s] of [[80, 60, 0.9], [420, 140, 0.7], [760, 80, 1]]) {
        g.globalAlpha = 0.9; g.drawImage(cl.img, i * 1024 - off + x - 100 * s, y - 50 * s, 200 * s, 100 * s); g.globalAlpha = 1;
      }
    }
    this.parallax(A.farTex(this.P), 0.15, VH - 420 - 120 + (this.cam.y - VH / 2) * 0.1);
    this.parallax(A.midTex(this.P), 0.35, VH - 260 - 60 + (this.cam.y - VH / 2) * 0.3);

    // Kacheln
    const w = this.world, P = this.P;
    const c0 = Math.max(0, Math.floor(camLeft / T) - 1), c1 = Math.min(this.lv.cols - 1, Math.ceil((camLeft + VW) / T) + 1);
    const r0 = Math.max(0, Math.floor((this.cam.y - VH / 2) / T) - 1), r1 = Math.min(this.lv.rows - 1, Math.ceil((this.cam.y + VH / 2) / T));
    const tileImg = (art) => A.tileTex(art, P).img;
    const waters = [];
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const k = w.raw(c, r);
      if (!k) continue;
      const x = this.sx(c * T), y = this.sy((r + 1) * T);
      let art = null;
      if (k === K.ground) { const up = w.raw(c, r + 1); art = (up === K.ground || up === K.block || up === K.secret || up === K.door) && r + 1 < this.lv.rows ? 'groundFill' : 'groundTop'; }
      else if (k === K.block) art = 'block';
      else if (k === K.platform) art = 'platform';
      else if (k === K.ladder) art = 'ladder';
      else if (k === K.spikes) art = 'spikes';
      else if (k === K.water) { waters.push([c, r]); continue; }
      else if (k === K.door) {
        const kk = key(c, r);
        if (w.openDoors.has(kk)) {
          const f = this.doorFade.get(kk);
          if (f) { g.globalAlpha = f / 0.3; g.drawImage(tileImg('door'), x, y - 30 * (1 - f / 0.3), T, T); g.globalAlpha = 1; }
          continue;
        }
        art = 'door';
      } else if (k === K.trampoline) {
        const sq = this.trampSquash.has(key(c, r));
        const t = A.trampolineTex(sq);
        g.drawImage(t.img, x + T / 2 - t.w / 2, y + T - t.h, t.w, t.h);
        continue;
      } else continue;   // Geheimwände werden später über der Figur gezeichnet
      g.drawImage(tileImg(art), x, y, T + 0.5, T + 0.5);
    }

    // Bossarena-Barriere
    if (this.boss && this.barrierAlpha > 0) {
      g.globalAlpha = this.barrierAlpha;
      for (const c of [this.lv.arenaLeft, this.lv.arenaRight]) for (let r = r0; r <= r1; r++) {
        const k = w.raw(c, r);
        if (k === K.empty || k === K.platform) g.drawImage(tileImg('barrier'), this.sx(c * T), this.sy((r + 1) * T), T, T);
      }
      g.globalAlpha = 1;
    }

    // Plattformen, Ziel, Checkpoints
    for (const p of this.platforms) { const t = A.movingPlatformTex(P); g.drawImage(t.img, this.sx(p.x), this.sy(p.y + p.h) - 2, t.w, t.h); }
    if (this.exitVisible) {
      const e = this.lv.exit, sc = this.exitPop ? 1 - this.exitPop * 2 : 1;
      this.spr(A.exitTex(), (e.col + 0.3) * T, e.row * T - 2, 0.2, 0, false, 1, Math.max(0.1, sc));
    }
    for (const cp of this.checkpoints) this.spr(A.checkpointTex(cp.active), (cp.col + 0.5) * T, cp.row * T, 0.3, 0, false, 1, 1, 1 + cp.pop * 0.6);

    // Sammelobjekte
    for (const p of this.pickups) {
      if (p.taken) continue;
      const t = this.pickupTex(p);
      if (p.glow > 0) { const sc = A.softCircle(40, A.C.yellow); g.globalAlpha = Math.min(1, p.glow) * 0.9; g.drawImage(sc.img, this.sx(p.x) - 40, this.sy(p.y) - 40, 80, 80); g.globalAlpha = 1; }
      if (p.kind === 'coin') {
        const ph = (p.t + (p.col % 5) * 0.12) % 1.3, sx = ph < 0.7 ? Math.abs(Math.cos(ph / 0.7 * Math.PI)) : 1;
        this.spr(t, p.x, p.y, 0.5, 0.5, false, 1, Math.max(0.15, sx), 1);
      } else {
        const bob = Math.sin(p.t * 2.2) * 4, rot = p.kind === 'key' ? 0 : Math.sin(p.t * 2.2) * 0.12;
        this.spr(t, p.x, p.y + bob, 0.5, 0.5, false, 1, 1, 1, rot);
      }
    }

    // Käseköder
    if (this.decoy) this.spr(A.cheeseTex(), this.decoy.x, this.decoy.y, 0.5, 0, false, Math.min(1, this.decoy.t * 2));

    // Gegner
    for (const e of this.enemies) {
      if (!e.alive && e.dying <= 0) continue;
      const t = A.enemyTex(e.kind, e.frame(), e.firing > 0);
      const flip = (e.kind === 'walker' || e.kind === 'shooter') && e.facing < 0;
      if (e.dying > 0) {
        const k = 1 - e.dying / 0.4;
        this.spr(t, midX(e.box), e.box.y - 2 + k * 40, 0.5, 0, flip, 1 - k, 1, Math.max(0.3, 1 - k * 2), k * 2 * e.facing);
        continue;
      }
      this.spr(t, midX(e.box), e.box.y - 2, 0.5, 0, flip);
      if (e.distracted > 0) this.text('?', this.sx(midX(e.box)), this.sy(e.box.y + t.h + 12), 30, A.C.yellow);
      if (e.revealT > 0) this.text('!', this.sx(midX(e.box)), this.sy(e.box.y + t.h + 14), 34, A.C.red);
    }

    // Boss
    if (this.boss && (this.boss.fade > 0)) {
      const b = this.boss, t = A.bossTex(b.kind, b.pose());
      const flip = b.kind === 'brummbaron' && b.facing < 0;
      const dead = b.defeated ? 1 - b.fade : 0;
      const blink = b.defeated && b.fade > 0.55 ? (Math.floor(b.fade * 25) % 2 ? 0.35 : 1) : 1;
      this.spr(t, midX(b.box) + b.jitter, b.box.y - 4, 0.5, 0, flip, b.fade * blink, 1 - dead * 0.9, 1 - dead * 0.9, dead * 6);
    }

    // Spieler
    const pl = this.player, pt = A.heroTex(pl.id, pl.anim, pl.frame);
    const blink = pl.invul > 0 && !pl.cheering && Math.floor(pl.invul * 12) % 2 === 0 ? 0.35 : 1;
    this.spr(pt, midX(pl.box), pl.box.y - 2, 0.5, 0, pl.facing < 0, blink);

    // Geschosse
    for (const h of this.hazards) {
      const t = A.projectileTex(h.kind);
      if (h.kind === 'shockwave') this.spr(t, midX(h.box), h.box.y, 0.5, 0, h.vx < 0);
      else this.spr(t, midX(h.box), midY(h.box), 0.5, 0.5, false, 1, 1, 1, h.rot);
    }

    // Geheimwände über der Figur
    const blockImg = tileImg('block');
    for (const [k, a] of this.secretAlpha) {
      const [c, r] = k.split(',').map(Number);
      if (c < c0 || c > c1) continue;
      g.globalAlpha = a; g.drawImage(blockImg, this.sx(c * T), this.sy((r + 1) * T), T + 0.5, T + 0.5);
    }
    g.globalAlpha = 1;

    // Wasser über allem in der Welt
    for (const [c, r] of waters) {
      const top = w.raw(c, r + 1) !== K.water;
      g.drawImage(tileImg(top ? 'waterTop' : 'waterBody'), this.sx(c * T), this.sy((r + 1) * T), T + 0.5, T + 0.5);
    }

    // Effekte
    for (const f of this.fx) {
      const k = f.life / f.max;
      if (f.kind === 'dust') this.spr(A.dustTex(), f.x, f.y, 0.5, 0.5, false, k, f.s * (1 + (1 - k) * 0.6));
      else if (f.kind === 'spark') this.spr(A.sparkleTex(), f.x, f.y, 0.5, 0.5, false, k, 1, 1, f.rot);
      else if (f.kind === 'pickup') this.spr(f.tex, f.x, f.y, 0.5, 0.5, false, k, 1 + (1 - k) * 0.4);
      else if (f.kind === 'ring') { const sc = A.softCircle(80, A.C.yellow); const s = 1 + (1 - k) * 8; g.globalAlpha = k; g.drawImage(sc.img, this.sx(f.x) - 80 * s, this.sy(f.y) - 80 * s, 160 * s, 160 * s); g.globalAlpha = 1; }
    }
    this.renderTop();
  }

  /** Alles über der Spielwelt: Comic-Wörter, Wetter, Blitz, Anzeige, Knöpfe. */
  renderTop() {
    const g = this.g, VW = this.VW;
    for (const wd of this.words) this.drawWord(wd);
    if (this.P.style === 'storm' || this.P.style === 'sewer') this.rain();
    if (this.flash > 0) { g.fillStyle = `rgba(255,255,255,${Math.min(0.7, this.flash)})`; g.fillRect(0, 0, VW, VH); }
    this.hud();
    if (!this.finished) this.controls();
    if (this.settings.showFps) this.text(`${this.fps} FPS`, 60, VH - 16, 16, '#fff');
  }

  parallax(t, factor, y) {
    const camLeft = this.cam.x - this.VW / 2;
    let off = (camLeft * factor) % t.w;
    if (off < 0) off += t.w;
    for (let x = -off; x < this.VW; x += t.w) this.g.drawImage(t.img, x, y, t.w, t.h);
  }

  rain() {
    const g = this.g, n = this.P.style === 'storm' ? 60 : 14, tt = performance.now() / 1000;
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const sp = this.P.style === 'storm' ? 700 : 300;
      const x = ((i * 97.3 + tt * (this.P.style === 'storm' ? 170 : 0)) % (this.VW + 100)) - 50;
      const y = ((i * 53.7 + tt * sp) % (VH + 40)) - 20;
      g.moveTo(x, y); g.lineTo(x - (this.P.style === 'storm' ? 6 : 0), y + 22);
    }
    g.stroke();
  }

  pickupTex(p) {
    return p.kind === 'coin' ? A.coinTex() : p.kind === 'star' ? A.starTex() : p.kind === 'key' ? A.keyTex() : A.secretTex();
  }

  text(str, x, y, size, fill, align = 'center', stroke = A.INK) {
    const g = this.g;
    g.font = `bold ${size}px ${A.FONT}`;
    g.textAlign = align; g.textBaseline = 'middle';
    g.lineJoin = 'round';
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = Math.max(3, size * 0.16); g.strokeText(str, x, y); }
    g.fillStyle = fill; g.fillText(str, x, y);
  }

  drawWord(wd) {
    const g = this.g, k = wd.t, sc = k < 0.1 ? 0.2 + k * 9 : k < 0.16 ? 1.1 - (k - 0.1) : 1;
    const a = k > 0.55 ? 1 - (k - 0.55) / 0.25 : 1;
    const x = this.sx(wd.x), y = this.sy(wd.y) - (k > 0.55 ? (k - 0.55) * 120 : 0);
    const b = A.burstTex(Math.round(wd.size * 3.2), Math.round(wd.size * 2.1), wd.fill);
    g.save(); g.globalAlpha = Math.max(0, a); g.translate(x, y); g.rotate(wd.rot); g.scale(sc, sc);
    g.drawImage(b.img, -b.w / 2, -b.h / 2, b.w, b.h);
    this.text(wd.text, 0, 0, wd.size, '#fff');
    g.restore();
  }

  hud() {
    const g = this.g, p = this.player;
    for (let i = 0; i < p.maxHearts; i++) {
      const t = A.heartTex(i < p.hearts), s = i === p.hearts && this.heartPulse ? 1.5 : 1;
      g.drawImage(t.img, 40 + i * 42 - 20 * s, 36 - 18 * s, 40 * s, 36 * s);
    }
    const coin = A.coinTex();
    g.drawImage(coin.img, 23, 65, 34, 34);
    this.text(String(this.coins), 64, 83, this.coinBump ? 34 : 28, A.C.yellow, 'left');
    if (this.keys > 0) { const kt = A.keyTex(); g.drawImage(kt.img, 130, 69, 44, 28); if (this.keys > 1) this.text(`×${this.keys}`, 190, 83, 22, '#fff'); }
    const cx = this.VW / 2;
    for (let i = 0; i < 3; i++) {
      const t = A.starIcon(this.stars[i]), s = this.starPop && this.starPop[0] === i ? 1 + this.starPop[1] * 2.5 : 1;
      g.drawImage(t.img, cx - 44 + i * 44 - 20 * s, 36 - 20 * s, 40 * s, 40 * s);
    }
    const sec = Math.floor(this.elapsed);
    this.text(`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`, cx, 82, 26, '#fff');

    if (this.bossBar && this.boss) {
      const s = this.bossBar.show, w = 410 * s, y = 150;
      g.fillStyle = A.INK; g.fill(A.rr(cx - w / 2, y - 15, w, 30, 10));
      g.fillStyle = A.C.red; g.fillRect(cx - w / 2 + 6, y - 9, (w - 12) * this.boss.hp / this.boss.maxHp, 18);
      if (s > 0.9) this.text(BOSS_NAMES[this.boss.kind], cx, y - 34, 24, '#fff');
    }

    if (this.message) {
      const m = this.message, a = Math.min(1, (m.max - m.t) / 0.15, m.t / 0.25);
      g.save(); g.globalAlpha = Math.max(0, a);
      g.font = `bold 26px ${A.FONT}`;
      const w = Math.min(this.VW - 80, g.measureText(m.text).width + 60), y = 226;
      g.fillStyle = 'rgba(31,26,41,.45)'; g.fill(A.rr(cx - w / 2 + 5, y - 32 + 6, w, 64, 16));
      A.ink(g, A.rr(cx - w / 2, y - 32, w, 64, 16), A.C.blue, 4);
      this.text(m.text, cx, y, 26, '#fff');
      g.restore();
    }
  }

  controls() {
    const g = this.g;
    for (const [name, b] of Object.entries(this.buttons)) {
      const t = A.buttonTex(b.r, b.color, b.icon);
      const held = (name === 'left' && this.tLeft) || (name === 'right' && this.tRight) || (name === 'jump' && this.tJump) || (name === 'action' && this.tAction);
      const s = held || b.press ? 0.88 : 1;
      let a = name === 'pause' ? 0.9 : held ? 1 : 0.75;
      if (name === 'special' && this.player.specialCd > 0) a = 0.45;
      g.globalAlpha = a;
      g.drawImage(t.img, b.x - t.w / 2 * s, b.y - t.h / 2 * s, t.w * s, t.h * s);
      g.globalAlpha = 1;
      if (name === 'special' && this.player.specialCd > 0) {
        const f = this.player.specialCd / this.player.d.specialCd;
        g.beginPath(); g.arc(b.x, b.y, b.r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - f));
        g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke();
      }
    }
  }
}
