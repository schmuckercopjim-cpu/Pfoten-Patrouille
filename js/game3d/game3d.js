// Spiel in 2.5D: dieselbe Spiellogik wie die 2D-Version, aber mit 3D-Darstellung.
import { Game } from '../game/game.js';
import { World3D } from './world3d.js';
import * as A from '../art.js';

const VH = 768;

export class Game3D extends Game {
  constructor(overlay, glCanvas, opts) {
    super(overlay, opts);
    this.world3d = new World3D(this, glCanvas);
    this.resize();
  }

  resize() {
    super.resize();
    if (!this.world3d) return;
    const r = this.canvas.getBoundingClientRect();
    const dpr = this.settings.quality === 'schnell' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    this.world3d.resize(Math.max(1, r.width), Math.max(1, r.height), dpr, this.VW);
  }

  frame(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    super.frame(now);
    if (!this.paused) this.world3d.update(dt);
  }

  render() {
    const g = this.g;
    this.shakeX = this.shake ? (Math.random() - 0.5) * this.shake : 0;
    this.shakeY = this.shake ? (Math.random() - 0.5) * this.shake : 0;
    if (this.world3d) this.world3d.render(this.cam, this.shakeX, this.shakeY);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    // Effekte (Staub, Funken, Einsammeln) über der 3D-Welt
    for (const f of this.fx) {
      const k = f.life / f.max;
      if (f.kind === 'dust') this.spr(A.dustTex(), f.x, f.y, 0.5, 0.5, false, k, f.s * (1 + (1 - k) * 0.6));
      else if (f.kind === 'spark') this.spr(A.sparkleTex(), f.x, f.y, 0.5, 0.5, false, k, 1, 1, f.rot);
      else if (f.kind === 'pickup') this.spr(f.tex, f.x, f.y, 0.5, 0.5, false, k, 1 + (1 - k) * 0.4);
      else if (f.kind === 'ring') {
        const sc = A.softCircle(80, A.C.yellow), s = 1 + (1 - k) * 8;
        g.globalAlpha = k; g.drawImage(sc.img, this.sx(f.x) - 80 * s, this.sy(f.y) - 80 * s, 160 * s, 160 * s); g.globalAlpha = 1;
      }
    }
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.distracted > 0) this.text('?', this.sx(midXb(e.box)), this.sy(e.box.y + e.box.h + 26), 30, A.C.yellow);
      if (e.revealT > 0) this.text('!', this.sx(midXb(e.box)), this.sy(e.box.y + e.box.h + 28), 34, A.C.red);
    }
    this.renderTop();
    void VH;
  }

  destroy() {
    super.destroy();
    this.world3d?.dispose();
    this.world3d = null;
  }
}

const midXb = (b) => b.x + b.w / 2;
