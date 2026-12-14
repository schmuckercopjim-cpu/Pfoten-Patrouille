// Animierte Comic-Einführung: Wie die Pfoten-Patrouille entstand (9 Bilder, ca. 1½ Minuten).
import * as A from './art.js';
import * as audio from './audio.js';

const PW = 960, PH = 620, GROUND = -PH / 2 + 88;

export class Intro {
  constructor(root, onDone) {
    this.root = root;
    this.onDone = onDone;
    this.timers = [];
    this.sprites = [];
    this.index = -1;
    this.busy = false;
    this.stage = root.querySelector('.intro-stage');
    this.pageLabel = root.querySelector('.intro-page');
    this.onTap = () => this.next();
    this.stage.addEventListener('click', this.onTap);
    this.fit = () => {
      const s = Math.min(window.innerWidth / (PW + 40), (window.innerHeight - 70) / (PH + 40));
      this.stage.style.transform = `translate(-50%, -50%) scale(${s})`;
    };
    window.addEventListener('resize', this.fit);
    this.fit();
    this.panels = [this.town, this.lab, this.lightning, this.chaos, this.sniff, this.firstCatch, this.badges, this.practice, this.mission];
  }

  start() { audio.playMusic('intro'); this.next(); }

  stop() {
    this.clear();
    this.stage.removeEventListener('click', this.onTap);
    window.removeEventListener('resize', this.fit);
    this.stage.innerHTML = '';
  }

  clear() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.sprites.forEach((s) => clearInterval(s.iv));
    this.sprites = [];
  }

  at(sec, fn) { this.timers.push(setTimeout(fn, sec * 1000)); }

  next() {
    if (this.busy) return;
    this.index++;
    if (this.index >= this.panels.length) { this.onDone(); return; }
    this.busy = true;
    audio.play('page');
    this.clear();
    const old = this.stage.querySelector('.panel');
    if (old) {
      old.animate([{ transform: 'translateX(0) rotate(0)' }, { transform: 'translateX(-130%) rotate(4deg)' }], { duration: 350, easing: 'ease-in', fill: 'forwards' });
      setTimeout(() => old.remove(), 360);
    }
    const panel = document.createElement('div');
    panel.className = 'panel';
    this.stage.appendChild(panel);
    panel.animate([{ transform: 'translateX(130%) rotate(-3deg)' }, { transform: 'translateX(0) rotate(0)' }], { duration: 350, easing: 'ease-out' });
    this.panel = panel;
    const dur = this.panels[this.index].call(this);
    this.pageLabel.textContent = `${this.index + 1} / ${this.panels.length}`;
    this.at(0.4, () => { this.busy = false; });
    this.at(dur + 0.35, () => this.next());
  }

  // ------------------------------------------------------------ Bausteine
  /** Panel-Koordinaten: Ursprung in der Mitte, y nach oben. */
  place(el, x, y, ax = 0.5, ay = 0) {
    el.style.position = 'absolute';
    el.style.left = `${PW / 2 + x}px`;
    el.style.bottom = `${PH / 2 + y}px`;
    el.style.transform = `translate(${-ax * 100}%, ${ay * 100}%)`;
    this.panel.appendChild(el);
    return el;
  }

  background(theme, tint) {
    const P = A.palette(theme);
    const c = document.createElement('canvas');
    c.width = PW; c.height = PH;
    c.className = 'bg';
    const g = c.getContext('2d');
    g.drawImage(A.skyTex(P).img, 0, 0, PW, PH);
    const far = A.farTex(P);
    g.drawImage(far.img, (PW - far.w) / 2, PH - 40 - far.h, far.w, far.h);
    g.fillStyle = P.groundTop; g.fillRect(0, PH - 90, PW, 90);
    g.fillStyle = A.INK; g.fillRect(0, PH - 92, PW, 5);
    if (tint) { g.globalAlpha = 0.25; g.fillStyle = tint; g.fillRect(0, 0, PW, PH); }
    this.panel.appendChild(c);
  }

  caption(text) {
    const d = document.createElement('div');
    d.className = 'caption';
    d.textContent = text;
    this.panel.appendChild(d);
  }

  /** Animierte Figur. frames: Liste von Texturen. */
  sprite(frames, x, y, scale = 1.6, flip = false, frameTime = 0.45) {
    const t0 = frames[0];
    const c = document.createElement('canvas');
    c.width = Math.ceil(t0.w * 2); c.height = Math.ceil(t0.h * 2);
    c.style.width = `${t0.w * scale}px`; c.style.height = `${t0.h * scale}px`;
    const wrap = document.createElement('div');
    wrap.className = 'spr';
    wrap.appendChild(c);
    if (flip) c.style.transform = 'scaleX(-1)';
    this.place(wrap, x, y);
    const s = { el: wrap, canvas: c, frames, i: 0, iv: null };
    const draw = () => {
      const t = s.frames[s.i % s.frames.length];
      const g = c.getContext('2d');
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(t.img, 0, 0, c.width, c.height);
    };
    draw();
    s.set = (fr, ft = 0.45) => {
      clearInterval(s.iv); s.frames = fr; s.i = 0; draw();
      if (fr.length > 1) s.iv = setInterval(() => { s.i++; draw(); }, ft * 1000);
    };
    s.set(frames, frameTime);
    this.sprites.push(s);
    return s;
  }

  hero(id, anim, x, scale = 1.6, flip = false) {
    return this.sprite(A.heroFrames(id, anim), x, GROUND, scale, flip, A.HERO_ANIMS[anim].t);
  }
  enemy(kind, x, y = GROUND, scale = 1.6, flip = false) {
    return this.sprite([A.enemyTex(kind, 0), A.enemyTex(kind, 1)], x, y, scale, flip, 0.18);
  }
  still(t, x, y = GROUND, scale = 1.5) { return this.sprite([t], x, y, scale); }

  move(s, dx, dy, ms, delay = 0, easing = 'linear') {
    const el = s.el;
    this.at(delay, () => {
      const base = el.style.transform;
      const anim = el.animate([{ transform: base }, { transform: `${base} translate(${dx}px, ${-dy}px)` }], { duration: ms, easing, fill: 'forwards' });
      s.anim = anim;
    });
  }

  loop(s, keyframes, ms, delay = 0) {
    this.at(delay, () => s.canvas.animate(keyframes, { duration: ms, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }));
  }

  bubble(text, x, y, delay, width = 300, tailLeft = true) {
    const d = document.createElement('div');
    d.className = `bubble ${tailLeft ? 'left' : 'right'}`;
    d.style.width = `${width}px`;
    d.textContent = text;
    d.style.opacity = '0';
    this.place(d, x, y);
    this.at(delay, () => {
      audio.play('pop');
      d.style.opacity = '1';
      d.animate([{ transform: `${d.style.transform} scale(0)` }, { transform: `${d.style.transform} scale(1.1)` }, { transform: `${d.style.transform} scale(1)` }], { duration: 220 });
    });
  }

  word(text, x, y, delay, color = A.C.yellow, sfx) {
    this.at(delay, () => {
      if (sfx) audio.play(sfx);
      const d = document.createElement('div');
      d.className = 'soundword';
      const b = A.burstTex(130, 84, color);
      const c = A.toCanvas(b, 1);
      d.appendChild(c);
      const s = document.createElement('span');
      s.textContent = text;
      d.appendChild(s);
      this.place(d, x, y, 0.5, -0.5);
      const rot = (Math.random() - 0.5) * 25;
      d.animate([
        { transform: `translate(-50%, 50%) rotate(${rot}deg) scale(0.2)`, opacity: 1 },
        { transform: `translate(-50%, 50%) rotate(${rot}deg) scale(1.15)`, opacity: 1, offset: 0.15 },
        { transform: `translate(-50%, 50%) rotate(${rot}deg) scale(1)`, opacity: 1, offset: 0.25 },
        { transform: `translate(-50%, 50%) rotate(${rot}deg) scale(1)`, opacity: 1, offset: 0.75 },
        { transform: `translate(-50%, 20%) rotate(${rot}deg) scale(1)`, opacity: 0 },
      ], { duration: 1200, fill: 'forwards' });
    });
  }

  flash(delay, color = '#fff') {
    this.at(delay, () => {
      const d = document.createElement('div');
      d.className = 'flash';
      d.style.background = color;
      this.panel.appendChild(d);
      d.animate([{ opacity: 0.9 }, { opacity: 0.2 }, { opacity: 0.8 }, { opacity: 0 }], { duration: 700, fill: 'forwards' });
    });
  }

  // ------------------------------------------------------------ Die neun Bilder
  town() {
    this.background('stadt');
    this.caption('Klosterneuburg bei Wien – eine ganz normale Stadt. Fast.');
    this.hero('bello', 'idle', -250);
    const m = this.hero('mieze', 'idle', 0);
    this.hero('piep', 'idle', 230, 2.0);
    const cheese = this.still(A.cheeseTex(), 285, GROUND + 30, 1.2);
    this.loop(cheese, [{ transform: 'rotate(-12deg)' }, { transform: 'rotate(12deg)' }], 300);
    this.loop(m, [{ transform: 'scaleY(1)' }, { transform: 'scaleY(0.96)' }], 500, 3);
    this.bubble('Was für ein herrlicher Tag!', -170, GROUND + 180, 0.8);
    this.bubble('Zzz … nur noch fünf Minuten …', 60, GROUND + 175, 3.2, 280);
    this.bubble('Mmh, Käse!', 280, GROUND + 120, 5.6, 180);
    return 9;
  }

  lab() {
    this.background('fabrik');
    this.caption('In seiner Fabrik in der Au baut Professor Zahnrad Roboter, die aufräumen sollen.');
    const prof = this.still(A.professorTex(false), -260);
    this.loop(prof, [{ transform: 'translateY(0)' }, { transform: 'translateY(-8px)' }], 300);
    for (let i = 0; i < 3; i++) {
      const e = this.enemy('walker', 60 + i * 130, GROUND, 1.4, true);
      this.loop(e, [{ transform: 'scaleX(-1) translateX(0)' }, { transform: 'scaleX(-1) translateX(30px)' }], 600, i * 0.2);
    }
    this.bubble('Meine Spinnenbots räumen die ganze Stadt auf! HA-HA!', -170, GROUND + 220, 0.8, 380);
    this.bubble('PIEP. AUFRÄUMEN.', 260, GROUND + 100, 4.6, 230, false);
    return 9;
  }

  lightning() {
    this.background('gewitter');
    this.caption('Doch in der Nacht schlägt ein Blitz in die Fabrik ein …');
    const bolt = this.still(A.projectileTex('bolt'), 120, 0, 6);
    bolt.el.style.opacity = '0';
    this.at(1.6, () => { bolt.el.style.opacity = '1'; audio.play('thunder'); });
    this.at(2.5, () => { bolt.el.style.opacity = '0'; });
    this.flash(1.6);
    this.word('KRAWUMM!', -150, 80, 1.7);
    for (let i = 0; i < 3; i++) {
      const e = this.enemy('walker', -260 + i * 220, GROUND, 1.5);
      this.loop(e, [{ transform: 'rotate(-9deg)', filter: 'none' }, { transform: 'rotate(9deg)', filter: 'sepia(1) saturate(4) hue-rotate(-40deg)' }], 60, 2);
    }
    this.bubble('AUFRÄUMEN … ALLES … EINSAMMELN!!', 120, GROUND + 120, 3.6, 360);
    return 9;
  }

  chaos() {
    this.background('stadt', A.C.orange);
    this.caption('Am Morgen sammeln die Roboter am Stadtplatz ALLES ein: Hüte, Eiswaffeln, sogar Fahrräder!');
    const chief = this.still(A.chiefTex(false), -290, GROUND, 1.4);
    this.loop(chief, [{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }], 150);
    for (let i = 0; i < 4; i++) {
      const kind = i % 2 ? 'flyer' : 'walker';
      const e = this.enemy(kind, 560 + i * 160, kind === 'flyer' ? GROUND + 170 : GROUND, 1.3, kind === 'walker');
      const loot = document.createElement('canvas');
      e.el.appendChild(A.toCanvas(i % 2 ? A.starTex() : A.coinTex(), 1));
      loot.remove();
      e.el.lastChild.className = 'loot';
      this.move(e, -1500, 0, 9000);
    }
    this.bubble('Hilfe! Meine ganze Stadtwache ist im Urlaub!', -190, GROUND + 230, 1.0, 340);
    this.word('KLAPPER!', 200, 40, 3.5, A.C.orange, 'hit');
    return 9.5;
  }

  sniff() {
    this.background('stadt');
    this.caption('Zum Glück haben drei Freunde die Spur schon aufgenommen …');
    const b = this.hero('bello', 'run', -300);
    this.move(b, 180, 0, 1400);
    this.at(1.4, () => { b.set(A.heroFrames('bello', 'idle')); audio.play('sniff'); });
    this.hero('mieze', 'idle', 90, 1.6, true);
    this.hero('piep', 'idle', 300, 2.0, true);
    this.bubble('Schnüff … schnüff … Hier riecht\'s nach Schmieröl!', -110, GROUND + 190, 1.6, 330);
    this.bubble('Und nach Ärger.', 100, GROUND + 175, 4.2, 200, false);
    this.bubble('Und nach Käse?', 300, GROUND + 115, 6.0, 200, false);
    this.bubble('Nein, Piep.', -180, GROUND + 300, 7.6, 170);
    return 10;
  }

  firstCatch() {
    this.background('stadt');
    this.caption('Ein Spinnenbot! Zeit für Teamarbeit.');
    const e = this.enemy('walker', 350, GROUND, 1.6, true);
    this.move(e, -260, 0, 2500);
    const b = this.hero('bello', 'run', -340);
    this.move(b, 220, 0, 1200);
    this.at(1.2, () => { b.set(A.heroFrames('bello', 'hurt')); audio.play('bark'); b.canvas.style.transform = 'rotate(28deg)'; });
    this.word('STOLPER!', -120, GROUND + 160, 1.3, A.C.orange);
    const pi = this.hero('piep', 'run', -420, 2.0);
    pi.el.style.opacity = '0';
    this.at(2.2, () => { pi.el.style.opacity = '1'; });
    this.move(pi, 300, 0, 1000, 2.2);
    this.at(3.2, () => { pi.set(A.heroFrames('piep', 'idle')); audio.play('decoy'); });
    const cheese = this.still(A.cheeseTex(), -20, GROUND, 1.2);
    cheese.el.style.opacity = '0';
    this.at(3.3, () => { cheese.el.style.opacity = '1'; });
    this.bubble('Psst, Roboter! Lecker Käse!', -110, GROUND + 110, 3.4, 280);
    const m = this.sprite(A.heroFrames('mieze', 'jump'), 200, GROUND + 420, 1.6);
    m.el.style.opacity = '0';
    this.at(5.0, () => { m.el.style.opacity = '1'; });
    this.move(m, -100, -380, 500, 5.0, 'ease-in');
    this.at(5.5, () => {
      m.set(A.heroFrames('mieze', 'cheer'), 0.22); audio.play('meow');
      e.canvas.animate([{ transform: 'scaleX(-1) scaleY(1)' }, { transform: 'scaleX(-1) scaleY(0.5)', opacity: 0.6 }], { duration: 150, fill: 'forwards' });
    });
    this.word('ZACK!', 100, GROUND + 200, 5.5, A.C.yellow, 'stomp');
    return 9.5;
  }

  badges() {
    this.background('stadt', A.C.yellow);
    this.caption('Kommissarin Klecks staunt nicht schlecht.');
    this.still(A.chiefTex(true), -300, GROUND, 1.5);
    const list = [['bello', -40, 1.6], ['mieze', 130, 1.6], ['piep', 290, 2.0]];
    list.forEach(([id, x, sc], i) => {
      const s = this.hero(id, 'idle', x, sc, true);
      this.at(4.2 + i * 0.3, () => s.set(A.heroFrames(id, 'cheer'), 0.22));
      const badge = this.still(A.secretTex(), -230, GROUND + 150, 1);
      badge.el.style.opacity = '0';
      this.at(3 + i * 0.35, () => { badge.el.style.opacity = '1'; });
      this.move(badge, x + 230, (id === 'piep' ? -90 : -50), 500, 3 + i * 0.35, 'ease-out');
      this.at(3.6 + i * 0.35, () => { audio.play('star'); badge.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' }); });
    });
    this.bubble('Ihr seid mutig, flink und schlau. Ab heute seid ihr …', -200, GROUND + 250, 0.6, 400);
    this.at(4.4, () => {
      const t = document.createElement('div');
      t.className = 'bigtitle';
      t.textContent = 'DIE PFOTEN-PATROUILLE!';
      this.place(t, 0, 40);
      t.animate([{ transform: 'translate(-50%,0) scale(0.1)' }, { transform: 'translate(-50%,0) scale(1.15)' }, { transform: 'translate(-50%,0) scale(1)' }], { duration: 300, fill: 'forwards' });
      audio.play('fanfare');
    });
    return 10;
  }

  practice() {
    this.background('stadt');
    this.caption('Die ersten Übungen laufen … nun ja … ganz okay.');
    const b = this.hero('bello', 'run', -260);
    this.loop(b, [{ transform: 'scaleX(1) translateX(0)' }, { transform: 'scaleX(-1) translateX(60px)' }], 400);
    this.bubble('Ich krieg dich, Schwanz!', -250, GROUND + 175, 0.8, 260);
    this.hero('mieze', 'idle', 60, 1.6).canvas.style.filter = 'brightness(1.05)';
    this.word('Zzz', 130, GROUND + 200, 2.5, A.C.lightBlue);
    const pi = this.hero('piep', 'climb', 290, 2.0);
    this.loop(pi, [{ transform: 'translateY(0)' }, { transform: 'translateY(-60px)' }], 700);
    this.bubble('Wir üben noch!', 280, GROUND + 200, 4.6, 220, false);
    return 8.5;
  }

  mission() {
    this.background('stadt', A.C.red);
    this.caption('Da kommt der erste echte Auftrag!');
    const alarm = document.createElement('div');
    alarm.className = 'flash';
    alarm.style.background = A.C.red;
    this.panel.appendChild(alarm);
    alarm.animate([{ opacity: 0 }, { opacity: 0.25 }], { duration: 300, iterations: Infinity, direction: 'alternate' });
    this.word('ALARM!', 260, 120, 0.4, A.C.red, 'boss_roar');
    this.still(A.chiefTex(false), -320, GROUND, 1.4);
    this.bubble('Die Spielzeugfabrik! Professor Zahnrads Roboter sind los!', -220, GROUND + 225, 1.0, 380);
    const list = [['bello', -60, 1.6], ['mieze', 80, 1.6], ['piep', 210, 2.0]];
    const heroes = list.map(([id, x, sc]) => this.hero(id, 'idle', x, sc));
    this.bubble('Los geht\'s, Patrouille!', 20, GROUND + 175, 4.4, 280);
    this.at(6.6, () => {
      audio.play('whoosh');
      heroes.forEach((s, i) => { s.set(A.heroFrames(list[i][0], 'run'), 0.07); this.move(s, 900, 0, 1400); });
    });
    return 9;
  }
}
