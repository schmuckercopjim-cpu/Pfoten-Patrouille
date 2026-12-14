// Spielfigur, Gegner, Bosse, Geschosse und bewegliche Plattformen.
import { PHYS, HEROES } from '../config.js';
import { T, K, midX, midY } from './world.js';
import { HERO_ANIMS, ENEMY } from '../art.js';
import * as audio from '../audio.js';

const approach = (v, t, a) => (v < t ? Math.min(v + a, t) : Math.max(v - a, t));

// ================================================================ Spieler
export class Player {
  constructor(heroId, x, y) {
    this.d = HEROES[heroId];
    this.id = heroId;
    this.box = { x: x - this.d.w / 2, y, w: this.d.w, h: this.d.h };
    this.vx = 0; this.vy = 0; this.facing = 1;
    this.grounded = false; this.inWater = false; this.climbing = false; this.wallSide = 0;
    this.sliding = false; this.hurtT = 0; this.invul = 0; this.attackT = 0; this.attackCd = 0; this.specialCd = 0;
    this.cheering = false; this.jumps = 0; this.coyote = 0; this.buffer = 0; this.wallLock = 0; this.slideT = 0;
    this.dashT = 0; this.stepT = 0; this.platform = null; this.animT = 0; this.anim = 'idle'; this.frame = 0;
    this.hearts = 3; this.maxHearts = 3; this.sens = 1;
  }
  get attacking() { return this.attackT > 0; }

  step(dt, inp, w, plats, ev) {
    this.hurtT = Math.max(0, this.hurtT - dt); this.invul = Math.max(0, this.invul - dt);
    this.attackT = Math.max(0, this.attackT - dt); this.attackCd = Math.max(0, this.attackCd - dt);
    this.specialCd = Math.max(0, this.specialCd - dt); this.wallLock = Math.max(0, this.wallLock - dt);
    this.coyote = Math.max(0, this.coyote - dt); this.buffer = Math.max(0, this.buffer - dt); this.dashT = Math.max(0, this.dashT - dt);
    if (inp.jumpPressed) this.buffer = 0.12;
    const b = this.box, d = this.d;

    if (this.cheering) { this.vx = 0; this.gravity(dt); this.move(dt, w, plats, ev, false); return; }
    if (this.platform) { b.x += this.platform.dx; b.y += this.platform.dy; }

    const wasWater = this.inWater;
    this.inWater = w.water(midX(b), b.y + b.h * 0.45);
    if (this.inWater && !wasWater && this.vy < -200) ev.push({ t: 'splash' });

    // Leiter
    const core = { x: b.x + b.w * 0.3, y: b.y + 2, w: b.w * 0.4, h: b.h - 4 };
    const onLadder = !!w.first(core, K.ladder);
    const ladderBelow = w.kind(w.col(midX(b)), w.row(b.y - 4)) === K.ladder;
    if (!this.climbing && !this.sliding && (onLadder || (this.grounded && ladderBelow))) {
      if ((inp.jumpHeld && onLadder && !this.grounded) || (inp.jumpPressed && onLadder) || (inp.actionHeld && ladderBelow && this.grounded)) {
        this.climbing = true; this.buffer = 0; this.vx = 0; this.vy = 0;
        b.x = (w.col(midX(b)) + 0.5) * T - b.w / 2;
      }
    }
    if (this.climbing) {
      const still = !!w.first({ x: b.x + b.w * 0.3, y: b.y, w: b.w * 0.4, h: b.h }, K.ladder) || w.kind(w.col(midX(b)), w.row(b.y - 4)) === K.ladder;
      if (!still || (inp.h !== 0 && !inp.jumpHeld && !inp.actionHeld)) {
        this.climbing = false;
        if (!still && this.vy > 0) this.vy = 260;
      } else {
        this.vx = 0;
        this.vy = inp.jumpHeld ? 190 : inp.actionHeld ? -210 : 0;
        this.move(dt, w, plats, ev, inp.actionHeld, true);
        if (this.grounded && !inp.actionHeld && w.kind(w.col(midX(b)), w.row(b.y - 4)) !== K.ladder) this.climbing = false;
        this.stepT -= dt;
        if (this.vy && this.stepT <= 0) { this.stepT = 0.25; ev.push({ t: 'step' }); }
        return;
      }
    }

    if (this.sliding) {
      this.slideT -= dt;
      this.vx = this.facing * 560;
      if (this.slideT <= 0) {
        if (w.free({ x: b.x, y: b.y, w: b.w, h: d.h })) { this.sliding = false; b.h = d.h; } else this.slideT = 0.05;
      }
    } else if (this.dashT > 0) {
      this.vx = this.facing * 560;
    } else {
      const dir = this.wallLock > 0 ? 0 : inp.h;
      if (dir) this.facing = dir;
      const max = d.run * (this.inWater ? 0.65 : 1);
      const acc = d.accel * this.sens * (this.grounded ? 1 : d.air);
      if (dir) this.vx = approach(this.vx, dir * max, acc * dt);
      else if (this.wallLock <= 0) this.vx = approach(this.vx, 0, (this.grounded ? 3200 : 900) * dt);
    }

    if (this.buffer > 0) {
      if (this.inWater) { this.vy = PHYS.swimStroke; this.buffer = 0; ev.push({ t: 'jump' }); }
      else if (this.wallSide && !this.grounded && d.wall) {
        this.vy = d.jump * 0.85; this.vx = -this.wallSide * 380; this.facing = -this.wallSide;
        this.wallLock = 0.16; this.wallSide = 0; this.buffer = 0; ev.push({ t: 'jump' });
      } else if (this.grounded || this.coyote > 0) {
        this.vy = d.jump; this.jumps = 1; this.grounded = false; this.coyote = 0; this.buffer = 0; this.platform = null;
        ev.push({ t: 'jump' });
      } else if (this.jumps > 0 && this.jumps < d.jumps && inp.jumpPressed) {
        this.vy = d.jump * 0.88; this.jumps++; this.buffer = 0; ev.push({ t: 'jump', double: true });
      }
    }
    if (!inp.jumpHeld && this.vy > 300 && !this.inWater) this.vy -= 3800 * dt;

    if (d.wall && this.wallSide && !this.grounded && inp.h === this.wallSide) {
      this.vy = inp.jumpHeld ? 230 : Math.max(this.vy, -70);
      this.jumps = 0;
    }

    if (inp.actionPressed && this.attackCd <= 0 && !this.sliding) {
      this.attackT = 0.2; this.attackCd = d.attackCd; this.animT = 0;
      if (d.attack === 'bite') this.dashT = 0.14;
      ev.push({ t: 'attack' });
    }

    if (inp.specialPressed && this.specialCd <= 0) {
      if (d.special === 'slide') {
        if (this.grounded) { this.sliding = true; this.slideT = 0.55; b.h = 40; this.specialCd = d.specialCd; ev.push({ t: 'special', s: 'slide' }); }
      } else { this.specialCd = d.specialCd; ev.push({ t: 'special', s: d.special }); }
    }

    this.gravity(dt, d.glide && inp.jumpHeld);
    this.move(dt, w, plats, ev, false);

    if (this.grounded && Math.abs(this.vx) > 60) {
      this.stepT -= dt;
      if (this.stepT <= 0) { this.stepT = 0.28; ev.push({ t: 'step' }); }
    }
  }

  gravity(dt, glide = false) {
    if (this.inWater) {
      this.vy -= PHYS.gravity * PHYS.waterGravity * dt;
      this.vy = Math.min(Math.max(this.vy, -PHYS.waterMaxFall), PHYS.swimStroke);
    } else {
      this.vy = Math.max(this.vy - PHYS.gravity * dt, -PHYS.maxFall);
      if (glide && this.vy < -110) this.vy = -110;
    }
  }

  move(dt, w, plats, ev, drop, climb = false) {
    const b = this.box, fall = this.vy, was = this.grounded;
    if (w.moveX(b, this.vx * dt)) {
      this.wallSide = this.vx > 0 ? 1 : -1; this.vx = 0;
      if (this.sliding) this.slideT = Math.min(this.slideT, 0);
    } else if (Math.abs(this.vx) > 1) {
      const probe = { ...b };
      this.wallSide = w.moveX(probe, this.facing * 2) ? this.facing : 0;
    }
    const prev = b.y;
    const res = w.moveY(b, this.vy * dt, drop);
    let landed = res.landed;
    this.platform = null;
    if (res.ceiling) this.vy = Math.min(0, this.vy);
    if (this.vy <= 0 && !drop) {
      for (const p of plats) {
        const top = p.y + p.h;
        if (b.x + b.w > p.x + 2 && b.x < p.x + p.w - 2 && prev >= top - 6 && b.y <= top + 1) {
          b.y = top; landed = true; this.platform = p; break;
        }
      }
    }
    if (res.tramp && !drop) {
      this.vy = PHYS.trampoline; this.jumps = 1; this.grounded = false;
      ev.push({ t: 'tramp', pos: res.tramp });
      return;
    }
    if (landed) {
      if (!was && !climb) ev.push({ t: 'land', hard: fall < -800 });
      this.vy = 0; this.grounded = true; this.jumps = 0; this.wallSide = 0;
    } else {
      if (was && this.vy <= 0 && !climb) { this.coyote = 0.09; this.jumps = 1; }
      this.grounded = w.standing(b) && this.vy <= 0;
      if (this.grounded) { this.vy = 0; this.jumps = 0; }
    }
    if (this.grounded || this.inWater) this.wallSide = 0;
  }

  attackBox() {
    const b = this.box, r = this.d.range;
    if (this.d.attack === 'squeak') return { x: midX(b) - r, y: b.y - 10, w: r * 2, h: b.h + 40 };
    const x = this.facing > 0 ? b.x + b.w - 6 : b.x - r + 6;
    return { x, y: b.y + 6, w: r, h: b.h - 6 };
  }

  hurt(fromX) {
    if (this.invul > 0 || this.cheering) return false;
    this.hearts--; this.invul = 1.4; this.hurtT = 0.35;
    this.vx = (midX(this.box) < fromX ? -1 : 1) * 320; this.vy = 520;
    this.climbing = false; this.grounded = false;
    return true;
  }

  bounce(hold) { this.vy = hold ? 880 : 620; this.jumps = 1; this.grounded = false; }

  respawn(x, y, refill) {
    if (this.sliding) { this.sliding = false; this.box.h = this.d.h; }
    this.box.x = x - this.box.w / 2; this.box.y = y;
    this.vx = 0; this.vy = 0; this.climbing = false; this.platform = null; this.hurtT = 0;
    if (refill || this.hearts <= 0) this.hearts = this.maxHearts;
    this.invul = 1.5;
  }

  cheer() { this.cheering = true; this.vx = 0; this.animT = 0; }

  updateAnim(dt) {
    let a;
    if (this.cheering) a = 'cheer';
    else if (this.hurtT > 0) a = 'hurt';
    else if (this.sliding) a = 'slide';
    else if (this.attackT > 0) a = 'attack';
    else if (this.climbing || (this.wallSide && this.d.wall && !this.grounded && Math.abs(this.vy) < 260)) a = 'climb';
    else if (!this.grounded && !this.inWater) a = this.d.glide && this.vy > -120 && this.vy < -90 ? 'glide' : this.vy > 0 ? 'jump' : 'fall';
    else if (Math.abs(this.vx) > 30 || this.inWater) a = 'run';
    else a = 'idle';
    if (a !== this.anim) { this.anim = a; this.animT = 0; }
    this.animT += dt;
    const info = HERO_ANIMS[a];
    let ft = info.t;
    if (a === 'run' && this.inWater) ft *= 1.8;
    if (a === 'climb' && Math.abs(this.vy) < 1 && !this.wallSide) ft = 1000;
    this.frame = a === 'attack' ? Math.min(1, Math.floor(this.animT / ft)) : Math.floor(this.animT / ft) % info.n;
  }
}

// ================================================================ Geschosse
export class Hazard {
  constructor(kind, cx, cy, vx, vy) {
    const size = { ball: [18, 18], bolt: [24, 24], bomb: [26, 26], shockwave: [44, 26] }[kind];
    this.kind = kind; this.vx = vx; this.vy = vy; this.dead = false; this.rot = 0;
    this.box = { x: cx - size[0] / 2, y: cy - size[1] / 2, w: size[0], h: size[1] };
    this.life = kind === 'shockwave' ? 3.5 : 5;
  }
  /** true = gerade zerplatzt */
  update(dt, w) {
    this.life -= dt;
    if (this.life <= 0) { this.dead = true; return false; }
    const b = this.box;
    if (this.kind === 'ball' || this.kind === 'bolt') {
      b.x += this.vx * dt; b.y += this.vy * dt; this.rot += 8 * dt;
      if (!w.free(b)) { this.dead = true; return true; }
    } else if (this.kind === 'bomb') {
      this.vy -= PHYS.gravity * 0.6 * dt; b.x += this.vx * dt;
      if (w.moveY(b, this.vy * dt).landed) { this.dead = true; return true; }
    } else if (w.moveX(b, this.vx * dt) || !w.groundAt(midX(b), b.y)) { this.dead = true; return true; }
    return false;
  }
}

// ================================================================ Bewegliche Plattform
export class MovingPlatform {
  constructor(s) {
    this.h = 20; this.w = T * 2; this.horizontal = s.horizontal;
    this.x = s.start.col * T; this.y = (s.start.row + 1) * T - this.h;
    if (s.horizontal) { this.min = s.min * T; this.max = s.max * T; }
    else { this.min = (s.min + 1) * T - this.h; this.max = (s.max + 1) * T - this.h; this.y = this.min; }
    this.dir = 1; this.pause = 0; this.dx = 0; this.dy = 0;
  }
  update(dt) {
    const bx = this.x, by = this.y;
    if (this.pause > 0) this.pause -= dt;
    else {
      const m = 95 * dt * this.dir;
      if (this.horizontal) {
        this.x += m;
        if (this.x >= this.max) { this.x = this.max; this.dir = -1; this.pause = 0.6; }
        if (this.x <= this.min) { this.x = this.min; this.dir = 1; this.pause = 0.6; }
      } else {
        this.y += m;
        if (this.y >= this.max) { this.y = this.max; this.dir = -1; this.pause = 0.9; }
        if (this.y <= this.min) { this.y = this.min; this.dir = 1; this.pause = 0.9; }
      }
    }
    this.dx = this.x - bx; this.dy = this.y - by;
  }
}

// ================================================================ Gegner
export class Enemy {
  constructor(kind, x, y) {
    const [w, h] = ENEMY[kind].size;
    this.kind = kind;
    this.box = { x: x - w / 2, y: kind === 'flyer' ? y + 12 : y, w, h };
    this.home = { x: midX(this.box), y: this.box.y };
    this.vx = 0; this.vy = 0; this.facing = -1; this.alive = true; this.timer = Math.random() * 1.5;
    this.animT = 0; this.firing = 0; this.distracted = 0; this.decoyX = 0; this.grounded = false; this.revealT = 0;
    this.dying = 0;
  }
  get harmful() { return this.alive && this.distracted <= 0; }
  distract(x, d) { this.distracted = d; this.decoyX = x; }

  update(dt, w, px, py, fire) {
    if (!this.alive) return;
    this.timer += dt; this.animT += dt; this.firing = Math.max(0, this.firing - dt); this.revealT = Math.max(0, this.revealT - dt);
    if (this.distracted > 0) this.distracted -= dt;
    const b = this.box;
    if (this.kind === 'walker') {
      const sp = this.distracted > 0 ? 55 : 72;
      if (this.distracted > 0) { const dx = this.decoyX - midX(b); this.facing = dx < 0 ? -1 : 1; this.vx = Math.abs(dx) < 20 ? 0 : this.facing * sp; }
      else this.vx = this.facing * sp;
      this.grav(dt, w);
      if (w.moveX(b, this.vx * dt)) this.facing = -this.facing;
      if (this.grounded && this.distracted <= 0) {
        const ax = this.facing > 0 ? b.x + b.w + 2 : b.x - 2;
        if (!w.groundAt(ax, b.y)) this.facing = -this.facing;
      }
    } else if (this.kind === 'jumper') {
      this.grav(dt, w);
      if (this.grounded) {
        this.vx = 0;
        if (this.timer > 1.5) {
          this.timer = 0;
          const tx = this.distracted > 0 ? this.decoyX : px;
          const near = Math.abs(tx - midX(b)) < 8 * T;
          this.facing = near ? (tx < midX(b) ? -1 : 1) : (Math.random() < 0.5 ? 1 : -1);
          if (this.distracted > 0 && Math.abs(tx - midX(b)) < 24) this.vy = 380;
          else { this.vy = 720; this.vx = this.facing * 130; }
          this.grounded = false;
        }
      }
      if (w.moveX(b, this.vx * dt)) { this.vx = -this.vx; this.facing = -this.facing; }
    } else if (this.kind === 'flyer') {
      let tx, ty;
      if (this.distracted > 0) { tx = this.decoyX; ty = this.home.y; }
      else { tx = this.home.x + Math.sin(this.timer * 0.9) * T * 3; ty = this.home.y + Math.sin(this.timer * 2.1) * T * 0.6; }
      const k = Math.min(1, 4 * dt), dx = (tx - midX(b)) * k, dy = (ty - b.y) * k;
      if (Math.abs(dx) > 0.2) this.facing = dx < 0 ? -1 : 1;
      b.x += dx; b.y += dy;
    } else {
      this.grav(dt, w);
      const dx = px - midX(b), dy = py - midY(b);
      if (this.distracted <= 0 && Math.abs(dx) < 10 * T && Math.abs(dy) < 4 * T) {
        this.facing = dx < 0 ? -1 : 1;
        if (this.timer > 2.4) {
          this.timer = 0; this.firing = 0.3;
          fire(new Hazard('ball', midX(b) + this.facing * 34, b.y + 32, this.facing * 300, 0));
        }
      }
    }
  }

  grav(dt, w) {
    this.vy = Math.max(this.vy - PHYS.gravity * dt, -PHYS.maxFall);
    const r = w.moveY(this.box, this.vy * dt);
    if (r.landed) { this.vy = 0; this.grounded = true; } else if (this.vy) this.grounded = false;
    if (r.ceiling) this.vy = 0;
    if (this.box.y < -200) this.alive = false;
  }

  frame() {
    if (this.kind === 'walker') return Math.floor(this.animT / 0.18) % 2;
    if (this.kind === 'flyer') return Math.floor(this.animT / 0.06) % 2;
    if (this.kind === 'jumper') return this.grounded ? 0 : 1;
    return 0;
  }
  defeat() { if (this.alive) { this.alive = false; this.dying = 0.4; } }
}

// ================================================================ Bosse
export class Boss {
  constructor(kind, x, y, minX, maxX) {
    this.kind = kind; this.minX = minX; this.maxX = maxX; this.groundY = y;
    const [w, h] = kind === 'roborumpel' ? [140, 190] : [170, 110];
    this.box = { x: x - w / 2, y: kind === 'brummbaron' ? y + 6 * T : y, w, h };
    this.vx = 0; this.vy = 0; this.hp = 6; this.maxHp = 6; this.state = 'intro'; this.timer = 0; this.actT = 0;
    this.facing = -1; this.animT = 0; this.jitter = 0; this.fade = 1;
    this.onLand = null;
  }
  get phase() { return this.hp > 4 ? 1 : this.hp > 2 ? 2 : 3; }
  get defeated() { return this.state === 'defeated'; }
  get vulnerable() { return this.state === 'stunned'; }
  get harmful() { return !['defeated', 'stunned', 'hurt', 'intro'].includes(this.state); }
  get weak() {
    const b = this.box;
    return this.kind === 'roborumpel' ? { x: b.x + 20, y: b.y + b.h - 60, w: b.w - 40, h: 80 } : { x: b.x - 6, y: b.y - 10, w: b.w + 12, h: b.h + 20 };
  }
  start() { this.state = this.kind === 'roborumpel' ? 'walk' : 'hover'; this.timer = 0; audio.play('boss_roar'); }

  update(dt, w, px, py, spawn, summon) {
    this.timer += dt; this.animT += dt; this.jitter = 0;
    if (this.state === 'defeated') { this.fade = Math.max(0, this.fade - dt * 0.9); return; }
    if (this.kind === 'roborumpel') this.robo(dt, px, py, spawn); else this.brumm(dt, px, spawn, summon);
  }

  hmove(dt) {
    let nx = this.box.x + this.vx * dt, hit = false;
    if (nx < this.minX) { nx = this.minX; hit = true; }
    if (nx + this.box.w > this.maxX) { nx = this.maxX - this.box.w; hit = true; }
    this.box.x = nx;
    return hit;
  }

  robo(dt, px, py, spawn) {
    const bonus = (this.phase - 1) * 30, b = this.box;
    switch (this.state) {
      case 'walk':
        this.facing = px < midX(b) ? -1 : 1;
        this.vx = this.facing * (80 + bonus); this.hmove(dt);
        this.actT += dt;
        if (this.phase >= 3 && this.actT > 1.9) {
          this.actT = 0;
          const ox = midX(b) + this.facing * 60, oy = b.y + 130, dx = px - ox, dy = py - oy, l = Math.max(1, Math.hypot(dx, dy));
          spawn(new Hazard('bolt', ox, oy, dx / l * 280, dy / l * 280)); audio.play('shoot');
        }
        if (this.timer > 2.6) {
          this.timer = 0; this.vx = 0;
          if (this.phase >= 2 && Math.random() < 0.5) { this.state = 'hop'; this.vy = 760; } else this.state = 'windup';
        }
        break;
      case 'windup':
        this.jitter = (Math.random() - 0.5) * 6;
        if (this.timer > 0.7) { this.timer = 0; this.facing = px < midX(b) ? -1 : 1; this.state = 'charge'; audio.play('whoosh'); }
        break;
      case 'charge':
        this.vx = this.facing * (520 + bonus * 2);
        if (this.hmove(dt)) {
          this.state = 'stunned'; this.timer = 0; this.vx = 0; audio.play('hit');
          this.onLand?.(this.facing > 0 ? b.x + b.w : b.x, midY(b));
        }
        break;
      case 'stunned': if (this.timer > 2.6 - (this.phase - 1) * 0.3) { this.state = 'walk'; this.timer = 0; } break;
      case 'hurt': if (this.timer > 0.6) { this.state = 'walk'; this.timer = 0; } break;
      case 'hop':
        this.vy -= PHYS.gravity * dt; b.y += this.vy * dt;
        if (b.y <= this.groundY) {
          b.y = this.groundY; this.vy = 0; this.state = 'walk'; this.timer = 0; audio.play('stomp');
          this.onLand?.(midX(b), b.y);
          for (const d of [-1, 1]) spawn(new Hazard('shockwave', midX(b) + d * (b.w / 2 + 24), this.groundY + 13, d * 330, 0));
        }
        break;
    }
  }

  brumm(dt, px, spawn, summon) {
    const b = this.box, hoverY = this.groundY + 6 * T;
    switch (this.state) {
      case 'hover': {
        const span = (this.maxX - this.minX - b.w) / 2;
        const cx = this.minX + b.w / 2 + span + Math.sin(this.timer * (0.8 + this.phase * 0.15)) * span;
        this.facing = cx < midX(b) ? -1 : 1;
        const k = Math.min(1, 3 * dt);
        b.x += (cx - midX(b)) * k;
        b.y += (hoverY + Math.sin(this.timer * 3) * 14 - b.y) * k;
        this.actT += dt;
        if (this.actT > (this.phase === 1 ? 1.2 : 0.8)) { this.actT = 0; spawn(new Hazard('bomb', midX(b) - 10, b.y, this.facing * 40, 0)); }
        if (this.timer > 4.2) { this.state = 'aim'; this.timer = 0; }
        break;
      }
      case 'aim':
        b.x += (px - midX(b)) * Math.min(1, 4 * dt);
        this.facing = px < midX(b) ? -1 : 1;
        this.jitter = (Math.random() - 0.5) * 4;
        if (this.timer > 0.8) { this.state = 'swoop'; this.timer = 0; this.vy = -200; audio.play('whoosh'); }
        break;
      case 'swoop':
        this.vy -= 1800 * dt; b.y += this.vy * dt;
        if (b.y <= this.groundY) { b.y = this.groundY; this.vy = 0; this.state = 'stunned'; this.timer = 0; audio.play('stomp'); this.onLand?.(midX(b), b.y); }
        break;
      case 'stunned':
        if (this.timer > 2.4 - (this.phase - 1) * 0.3) { this.state = 'rise'; this.timer = 0; if (this.phase >= 3) summon(midX(b), b.y + b.h + 30); }
        break;
      case 'hurt':
        if (this.timer > 0.5) { this.state = 'rise'; this.timer = 0; if (this.phase >= 3) summon(midX(b), b.y + b.h + 30); }
        break;
      case 'rise':
        b.y += 260 * dt;
        if (b.y >= hoverY) { b.y = hoverY; this.state = 'hover'; this.timer = 0; }
        break;
    }
    b.x = Math.min(Math.max(b.x, this.minX), this.maxX - b.w);
  }

  takeHit() {
    if (this.state !== 'stunned') return false;
    this.hp--; audio.play('boss_hit');
    if (this.hp <= 0) { this.state = 'defeated'; this.timer = 0; } else { this.state = 'hurt'; this.timer = 0; }
    return true;
  }

  pose() {
    const s = this.state;
    if (s === 'stunned' || s === 'defeated') return 'stunned';
    if (s === 'hurt') return Math.floor(this.animT * 14) % 2 ? 'stunned' : 'hurt';
    if (s === 'charge' || s === 'swoop') return 'charge';
    if (s === 'windup' || s === 'aim') return Math.floor(this.animT * 10) % 2 ? 'charge' : 'move1';
    return Math.floor(this.animT / (this.kind === 'brummbaron' ? 0.07 : 0.25)) % 2 ? 'move2' : 'move1';
  }
}
