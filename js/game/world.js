// Level-Parser und Kollisionsgitter (eigene AABB-Physik, y zeigt nach OBEN, Reihe 0 = unten).
import { PHYS } from '../config.js';

export const T = PHYS.tile;
export const K = {
  empty: 0, ground: 1, block: 2, platform: 3, ladder: 4, water: 5, spikes: 6, trampoline: 7, door: 8, secret: 9, barrier: 10,
};
const SPAWN = { o: 'coin', '*': 'star', K: 'key', $: 'secret', P: 'checkpoint', g: 'walker', j: 'jumper', f: 'flyer', k: 'shooter' };
const TILE = { '#': K.ground, '%': K.block, '=': K.platform, H: K.ladder, '~': K.water, '^': K.spikes, T: K.trampoline, D: K.door, x: K.secret };

export const key = (c, r) => `${c},${r}`;

export function parseLevel(lines) {
  if (!lines.length || !lines[0].length) throw new Error('leeres Level');
  const W = lines[0].length, H = lines.length;
  if (lines.some((l) => l.length !== W)) throw new Error('ungleiche Zeilen');
  const lv = { cols: W, rows: H, tiles: new Uint8Array(W * H), spawns: [], platforms: [], start: null, exit: null, arenaLeft: null, arenaRight: null, bossSpawn: null };
  const ch = (c, i) => (i >= 0 && i < H && c >= 0 && c < W ? lines[i][c] : '.');
  for (let i = 0; i < H; i++) {
    const row = H - 1 - i;
    for (let c = 0; c < W; c++) {
      const x = lines[i][c];
      const pos = { col: c, row };
      if (TILE[x] !== undefined) lv.tiles[row * W + c] = TILE[x];
      else if (x === 'S') lv.start = pos;
      else if (x === 'E') lv.exit = pos;
      else if (x === 'R') lv.bossSpawn = pos;
      else if (x === '[') lv.arenaLeft = c;
      else if (x === ']') lv.arenaRight = c;
      else if (x === 'M') {
        let lo = c, hi = c;
        while (ch(lo - 1, i) === '-') lo--;
        while (ch(hi + 1, i) === '-') hi++;
        lv.platforms.push({ horizontal: true, start: pos, min: lo, max: Math.max(lo, hi - 1) });
      } else if (x === 'V') {
        let top = i, bot = i;
        while (ch(c, top - 1) === '|') top--;
        while (ch(c, bot + 1) === '|') bot++;
        lv.platforms.push({ horizontal: false, start: pos, min: H - 1 - bot, max: H - 1 - top });
      } else if (SPAWN[x]) {
        lv.spawns.push({ kind: SPAWN[x], col: c, row });
        if (ch(c - 1, i) === '~' && ch(c + 1, i) === '~') lv.tiles[row * W + c] = K.water;
      }
    }
  }
  if (!lv.start) throw new Error('Start fehlt');
  if (!lv.exit) throw new Error('Ziel fehlt');
  lv.spawns.sort((a, b) => a.col - b.col);
  return lv;
}

export class World {
  constructor(level) {
    this.lv = level;
    this.openDoors = new Set();
    this.barrier = false;
  }
  get width() { return this.lv.cols * T; }
  get height() { return this.lv.rows * T; }
  raw(c, r) {
    if (c < 0 || c >= this.lv.cols || r < 0 || r >= this.lv.rows) return K.empty;
    return this.lv.tiles[r * this.lv.cols + c];
  }
  kind(c, r) {
    if (c < 0 || c >= this.lv.cols) return K.ground;
    if (r < 0 || r >= this.lv.rows) return K.empty;
    const k = this.lv.tiles[r * this.lv.cols + c];
    if (k === K.door && this.openDoors.has(key(c, r))) return K.empty;
    if (this.barrier && (c === this.lv.arenaLeft || c === this.lv.arenaRight) && (k === K.empty || k === K.platform)) return K.barrier;
    return k;
  }
  solid(c, r) { const k = this.kind(c, r); return k === K.ground || k === K.block || k === K.door || k === K.barrier; }
  oneWay(c, r) {
    const k = this.kind(c, r);
    return k === K.platform || k === K.trampoline || (k === K.ladder && this.kind(c, r + 1) !== K.ladder);
  }
  col(x) { return Math.floor(x / T); }
  row(y) { return Math.floor(y / T); }

  openDoor(c, r) {
    const out = [];
    let y = r;
    while (this.raw(c, y) === K.door) y--;
    y++;
    while (this.raw(c, y) === K.door) {
      const k = key(c, y);
      if (!this.openDoors.has(k)) { this.openDoors.add(k); out.push({ col: c, row: y }); }
      y++;
    }
    return out;
  }

  /** Bewegt Box horizontal, true bei Wandkontakt. */
  moveX(b, dx) {
    if (!dx) return false;
    const e = 0.01, r0 = this.row(b.y + e), r1 = this.row(b.y + b.h - e);
    const nx = b.x + dx;
    if (dx > 0) {
      const c = this.col(nx + b.w - e);
      for (let r = r0; r <= r1; r++) if (this.solid(c, r)) { b.x = c * T - b.w; return true; }
    } else {
      const c = this.col(nx + e);
      for (let r = r0; r <= r1; r++) if (this.solid(c, r)) { b.x = (c + 1) * T; return true; }
    }
    b.x = nx;
    return false;
  }

  /** Bewegt Box vertikal; einseitige Plattformen tragen nur beim Fallen von oben. */
  moveY(b, dy, drop = false) {
    const res = { landed: false, ceiling: false, tramp: null };
    if (!dy) return res;
    const e = 0.01, c0 = this.col(b.x + e), c1 = this.col(b.x + b.w - e), ny = b.y + dy;
    if (dy < 0) {
      const prev = b.y, r = this.row(ny + e), top = (r + 1) * T;
      for (let c = c0; c <= c1; c++) {
        if (this.solid(c, r) || (!drop && this.oneWay(c, r) && prev >= top - 0.5)) {
          b.y = top; res.landed = true;
          if (this.kind(c, r) === K.trampoline) res.tramp = { col: c, row: r };
          return res;
        }
      }
    } else {
      const r = this.row(ny + b.h - e);
      for (let c = c0; c <= c1; c++) if (this.solid(c, r)) { b.y = r * T - b.h; res.ceiling = true; return res; }
    }
    b.y = ny;
    return res;
  }

  standing(b) {
    const e = 0.01, r = this.row(b.y - 1);
    if (Math.abs(b.y - (r + 1) * T) > 1.5) return false;
    for (let c = this.col(b.x + e); c <= this.col(b.x + b.w - e); c++) if (this.solid(c, r) || this.oneWay(c, r)) return true;
    return false;
  }

  first(b, kind) {
    const e = 0.01;
    for (let r = this.row(b.y + e); r <= this.row(b.y + b.h - e); r++)
      for (let c = this.col(b.x + e); c <= this.col(b.x + b.w - e); c++) if (this.kind(c, r) === kind) return { col: c, row: r };
    return null;
  }

  free(b) {
    const e = 0.01;
    for (let r = this.row(b.y + e); r <= this.row(b.y + b.h - e); r++)
      for (let c = this.col(b.x + e); c <= this.col(b.x + b.w - e); c++) if (this.solid(c, r)) return false;
    return true;
  }

  water(x, y) { return this.kind(this.col(x), this.row(y)) === K.water; }
  groundAt(x, y) { const c = this.col(x), r = this.row(y - 2); return this.solid(c, r) || this.oneWay(c, r); }
}

export const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
export const inset = (b, dx, dy) => ({ x: b.x + dx, y: b.y + dy, w: b.w - dx * 2, h: b.h - dy * 2 });
export const midX = (b) => b.x + b.w / 2;
export const midY = (b) => b.y + b.h / 2;
