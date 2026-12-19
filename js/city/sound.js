// Klangkulisse und Musik für „Stadt erkunden“ – alles live mit Web Audio erzeugt (keine Dateien, offline).
// Umgebung: Verkehr (nahe Motoren mit Richtung), ferner Stadtlärm, Busse (Türen, Haltewunsch-Gong),
// S-Bahn (Rollgeräusch, Schienenstöße, Bremsen, Bahnsteig-Gong), Vögel je nach Jahreszeit, Wind,
// Kierlingbach, Ampel-Tackern für Blinde, Glocken des Stifts zur vollen Stunde, Stimmengewirr auf Plätzen,
// Supermarkt-Summen und Kassenpiepser. Durchsagen mit der deutschen Systemstimme (falls vorhanden).
// Musik: eigene, ruhige Stücke (Tag / Abend-Nacht / Winter-Glitzern), die sich der Tageszeit anpassen.
import * as audio from '../audio.js';
import * as store from '../storage.js';
import * as MAP from './map.js';

const STIFT = { x: 20, z: 80 };     // Stiftskirche (ungefähr)
const rnd = Math.random;
const NOTE = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class CitySound {
  constructor(city) { this.c = city; this.ok = false; this.t = 0; }

  init() {
    const ctx = audio.context(); if (!ctx || ctx.state !== 'running') return false;
    const { sfx, music } = audio.outputs();
    this.ctx = ctx;
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(sfx);
    this.mus = ctx.createGain(); this.mus.gain.value = 0; this.mus.connect(music);
    // Rauschen (weiß + braun) als Puffer
    const n = ctx.sampleRate * 2, wb = ctx.createBuffer(1, n, ctx.sampleRate), bb = ctx.createBuffer(1, n, ctx.sampleRate);
    const w = wb.getChannelData(0), b = bb.getChannelData(0); let last = 0;
    for (let i = 0; i < n; i++) { w[i] = rnd() * 2 - 1; last = (last + 0.02 * w[i]) / 1.02; b[i] = last * 3.5; }
    this.white = wb; this.brown = bb;
    const loop = (buf, type, f, q, gain = 0) => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = rnd(); s.loopEnd = 2;
      const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = ctx.createGain(); g.gain.value = gain; const p = ctx.createStereoPanner();
      s.connect(fl).connect(g).connect(p).connect(this.out); s.start(ctx.currentTime + rnd() * 0.1);
      return { s, f: fl, g, p };
    };
    this.bed = loop(bb, 'lowpass', 320, 0.5);          // ferner Verkehr
    this.wind = loop(wb, 'bandpass', 500, 0.8);        // Wind
    this.creek = loop(wb, 'bandpass', 2600, 0.6);      // Bach
    this.crowd = loop(wb, 'bandpass', 700, 1.4);       // Stimmengewirr
    this.rail = loop(bb, 'lowpass', 180, 0.7);         // Zug rollt
    this.hum = loop(wb, 'lowpass', 140, 2);            // Kühlregale/Lüftung im Markt
    // drei Motor-Stimmen für die nächsten Fahrzeuge
    this.voices = [0, 1, 2].map(() => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 40;
      const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 20;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 1.5;
      const nz = loop(bb, 'bandpass', 900, 0.7);
      nz.g.disconnect(); const g = ctx.createGain(); g.gain.value = 0; const p = ctx.createStereoPanner();
      const og = ctx.createGain(); og.gain.value = 0.5;
      o.connect(f); o2.connect(og).connect(f); f.connect(g); nz.g.connect(g); nz.g.gain.value = 0.35; g.connect(p).connect(this.out);
      o.start(); o2.start();
      return { o, o2, f, g, p, nz };
    });
    this.nextBird = 1; this.nextTick = 0; this.nextBeep = 3; this.lastHour = null; this.railClack = 0;
    this.initMusic();
    this.ok = true;
    return true;
  }

  // ------------------------------------------------------------------ Hilfen
  pan(x, z) {
    const c = this.c, dx = x - c.camera.position.x, dz = z - c.camera.position.z, l = Math.hypot(dx, dz) || 1;
    return Math.max(-1, Math.min(1, (dx * Math.cos(c.camYaw) - dz * Math.sin(c.camYaw)) / l)) * 0.85;
  }
  dist(x, z) { const p = this.c.player; return Math.hypot(x - p.x, z - p.z); }
  set(param, v, tc = 0.15) { param.setTargetAtTime(v, this.ctx.currentTime, tc); }
  env(node, t, a, peak, d) { const g = node.gain; g.setValueAtTime(0.0001, t); g.exponentialRampToValueAtTime(peak, t + a); g.exponentialRampToValueAtTime(0.0001, t + a + d); }
  tone(type, f, t, a, peak, d, dest = this.out, pan = 0) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner();
    o.type = type; o.frequency.setValueAtTime(f, t); p.pan.value = pan;
    o.connect(g).connect(p).connect(dest); this.env(g, t, a, peak, d); o.start(t); o.stop(t + a + d + 0.05);
    return o;
  }
  burst(t, dur, type, f, q, peak, pan = 0, dest = this.out) {
    const ctx = this.ctx, s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
    s.buffer = this.white; fl.type = type; fl.frequency.value = f; fl.Q.value = q; p.pan.value = pan;
    s.connect(fl).connect(g).connect(p).connect(dest); this.env(g, t, 0.01, peak, dur); s.start(t, rnd()); s.stop(t + dur + 0.1);
    return fl;
  }
  bell(t, f, peak, pan) { // Kirchenglocke: unharmonische Teiltöne
    for (const [r, k, d] of [[0.5, 0.5, 6], [1, 1, 4.5], [1.19, 0.5, 3], [1.5, 0.35, 2.5], [2, 0.4, 2.2], [2.52, 0.2, 1.6], [3, 0.15, 1.2]]) this.tone('sine', f * r, t, 0.005, peak * k, d, this.out, pan);
  }
  say(text) { // Durchsage mit deutscher Systemstimme
    try {
      const s = window.speechSynthesis; if (!s || store.get().settings.sfx < 0.05) return;
      const u = new SpeechSynthesisUtterance(text); u.lang = 'de-AT';
      const v = s.getVoices().find((x) => x.lang?.startsWith('de-AT')) || s.getVoices().find((x) => x.lang?.startsWith('de')); if (v) u.voice = v;
      u.volume = Math.min(1, store.get().settings.sfx); u.rate = 0.95; s.cancel(); s.speak(u);
    } catch { /* keine Sprachausgabe */ }
  }
  gong(t, pan = 0) { [76, 72, 67].forEach((m, i) => this.tone('sine', NOTE(m), t + i * 0.45, 0.01, 0.16, 1.4, this.out, pan)); }

  // ------------------------------------------------------------------ Ereignisse aus der Stadt
  busArrive(b) {
    if (!this.ok) return; const p = b.mesh.position, d = this.dist(p.x, p.z), aboard = this.c.aboard?.veh === b;
    if (d > 45 && !aboard) return;
    const t = this.ctx.currentTime, k = aboard ? 0.5 : Math.max(0, 1 - d / 45) * 0.5, pan = aboard ? 0 : this.pan(p.x, p.z);
    this.burst(t + 0.2, 0.7, 'highpass', 2500, 0.7, 0.25 * k, pan);         // Druckluft „pssch“
    this.burst(t + 1.0, 0.35, 'bandpass', 1200, 3, 0.12 * k, pan);          // Türen
    this.tone('triangle', NOTE(84), t + 1.1, 0.005, 0.1 * k, 0.25, this.out, pan); this.tone('triangle', NOTE(84), t + 1.4, 0.005, 0.1 * k, 0.25, this.out, pan);
  }
  busDepart(b) {
    if (!this.ok || this.c.aboard?.veh !== b) return;
    const n = b.line.stops[b.stopI];
    const t = this.ctx.currentTime; this.tone('sine', NOTE(81), t, 0.01, 0.12, 0.6); this.tone('sine', NOTE(77), t + 0.35, 0.01, 0.12, 0.8);
    setTimeout(() => this.say(n ? `Nächste Haltestelle: ${n.c.name}` : 'Endstation. Bitte alle aussteigen.'), 900);
  }
  trainArrive() {
    if (!this.ok) return; const st = this.c.stationPlatform; if (!st) return;
    const d = this.dist(st.x, st.z), aboard = this.c.aboard?.type === 'train'; if (d > 120 && !aboard) return;
    const t = this.ctx.currentTime, k = aboard ? 0.6 : Math.max(0.15, 1 - d / 120);
    this.gong(t, 0); this.burst(t, 1.6, 'bandpass', 3400, 8, 0.05 * k, this.pan(st.x, st.z));
    const dir = this.c.trainState.dir < 0 ? 'Klosterneuburg-Weidling, Wien Franz-Josefs-Bahnhof' : 'Kritzendorf, Tulln';
    setTimeout(() => this.say(`Klosterneuburg-Kierling. S 40 nach ${dir}.`), 1400);
  }
  stepSound() { /* Schritte kommen aus den vorhandenen Effekten */ }

  // ------------------------------------------------------------------ Musik
  initMusic() {
    this.mLook = 0; this.mBar = 0; this.mBeat = 0; this.mNext = this.ctx.currentTime + 0.5; this.theme = null;
    const ctx = this.ctx;
    this.mFilter = ctx.createBiquadFilter(); this.mFilter.type = 'lowpass'; this.mFilter.frequency.value = 6000; this.mFilter.connect(this.mus);
    this.rev = ctx.createConvolver();
    const len = ctx.sampleRate * 2.2, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.rev.buffer = ir; const rg = ctx.createGain(); rg.gain.value = 0.28; this.rev.connect(rg).connect(this.mFilter);
    this.dry = ctx.createGain(); this.dry.connect(this.mFilter); this.dry.connect(this.rev);
    // feste Melodie-Motive (eigene Komposition), Stufen relativ zum Akkord-Grundton
    this.motifs = { day: [[7, -1, 9, 7, -1, 4, 2, -1], [4, 5, 7, -1, 9, 7, 4, -1], [12, -1, 11, 9, 7, -1, 4, 5], [7, -1, -1, 4, 2, 0, -1, -1]], night: [[7, -1, -1, -1, 10, -1, 9, -1], [-1, -1, 7, -1, 3, -1, -1, -1], [12, -1, -1, 10, -1, 7, -1, -1], [-1, -1, -1, -1, 5, -1, 3, -1]] };
  }

  themeNow() { const c = this.c; return (c.night || 0) > 0.5 ? 'night' : 'day'; }

  scheduleMusic() {
    const ctx = this.ctx;
    if (store.get().settings.music < 0.01) return;
    while (this.mNext < ctx.currentTime + 0.35) {
      if (this.mBeat === 0 && this.mBar % 4 === 0) this.theme = this.themeNow();
      const T = this.theme, day = T === 'day', bpm = day ? 96 : 70, beat = 60 / bpm, t = this.mNext;
      const prog = day ? [[53, [0, 4, 7, 11]], [50, [0, 3, 7, 10]], [55, [0, 3, 7, 10]], [48, [0, 4, 7, 10]]]   // F maj7 – Dm7 – Gm7 – C7
        : [[57, [0, 3, 7, 10, 14]], [53, [0, 4, 7, 11]], [48, [0, 4, 7, 11]], [55, [0, 4, 7, 9]]];            // Am9 – Fmaj7 – Cmaj7 – G6
      const [root, ch] = prog[this.mBar % 4], b = this.mBeat;
      const winter = this.c.season === 'winter';
      if (day) {
        if (b === 0 || b === 2) ch.forEach((iv, i) => this.ep(NOTE(root + 12 + iv), t + i * 0.012, b === 0 ? 0.05 : 0.035, beat * 1.6));
        this.bass(NOTE(root - 12 + (b === 2 ? 7 : 0)), t, 0.16, beat * 0.9);
        if (b === 3) this.bass(NOTE(root - 12 + 5), t + beat / 2, 0.1, beat * 0.4);
        this.hat(t + beat / 2, 0.025); if (b % 2 === 1) this.hat(t, 0.04, true);
        if (b === 0) this.kick(t, 0.12);
        const m = this.motifs.day[(this.mBar >> 2) % 4];
        for (const h of [0, 1]) { const st = m[b * 2 + h]; if (st >= 0 && this.mBar % 8 >= 4) this.lead(NOTE(root + 24 + st), t + h * beat / 2, 0.045, beat * 0.45); }
      } else {
        if (b === 0) ch.forEach((iv) => this.pad(NOTE(root + iv), t, 0.022, beat * 4));
        this.ep(NOTE(root + 12 + ch[(b + this.mBar) % ch.length]), t, 0.03, beat * 2);
        if (b === 0) this.bass(NOTE(root - 12), t, 0.12, beat * 3.5);
        const m = this.motifs.night[this.mBar % 4];
        for (const h of [0, 1]) { const st = m[b * 2 + h]; if (st >= 0) this.lead(NOTE(root + 24 + st), t + h * beat / 2, 0.03, beat * 1.2, true); }
      }
      if (winter && (b === 1 || b === 3) && rnd() < 0.7) this.tone('sine', NOTE(root + 36 + ch[(rnd() * ch.length) | 0]), t + beat / 2, 0.003, 0.025, 1.2, this.dry);
      this.mNext += beat; this.mBeat++;
      if (this.mBeat >= 4) { this.mBeat = 0; this.mBar++; }
    }
  }
  ep(f, t, v, d) { this.tone('sine', f, t, 0.008, v, d, this.dry); this.tone('sine', f * 2, t, 0.004, v * 0.25, d * 0.4, this.dry); this.tone('triangle', f * 0.999, t, 0.01, v * 0.3, d * 0.8, this.dry); }
  bass(f, t, v, d) { const ctx = this.ctx, o = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = 500; o.connect(fl).connect(g).connect(this.mFilter); this.env(g, t, 0.01, v, d); o.start(t); o.stop(t + d + 0.1); }
  lead(f, t, v, d, soft) { const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain(); o.type = soft ? 'sine' : 'triangle'; o.frequency.value = f; lfo.frequency.value = 5.5; lg.gain.value = f * 0.006; lfo.connect(lg).connect(o.frequency); o.connect(g).connect(this.dry); this.env(g, t, soft ? 0.06 : 0.02, v, d); o.start(t); lfo.start(t); o.stop(t + d + 0.2); lfo.stop(t + d + 0.2); }
  pad(f, t, v, d) { for (const det of [-6, 6]) { const ctx = this.ctx, o = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; fl.type = 'lowpass'; fl.frequency.value = 900; o.connect(fl).connect(g).connect(this.dry); const gg = g.gain; gg.setValueAtTime(0.0001, t); gg.linearRampToValueAtTime(v, t + d * 0.35); gg.linearRampToValueAtTime(0.0001, t + d * 1.05); o.start(t); o.stop(t + d * 1.1); } }
  hat(t, v, open) { this.burst(t, open ? 0.12 : 0.04, 'highpass', 7500, 0.7, v, 0.2, this.mFilter); }
  kick(t, v) { const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.15); o.connect(g).connect(this.mFilter); this.env(g, t, 0.004, v, 0.25); o.start(t); o.stop(t + 0.35); }

  // ------------------------------------------------------------------ pro Bild
  update(dt) {
    if (!this.ok && !this.init()) return;
    const c = this.c, ctx = this.ctx, now = ctx.currentTime, pl = c.player, S = store.get().settings;
    this.t += dt;
    const live = !c.paused && !c.dead;
    this.set(this.out.gain, live && S.sfx > 0.01 ? 1 : 0, 0.2);
    const aboard = c.aboard, inShop = !aboard && c.inShop?.(pl.x, pl.z);
    this.set(this.mus.gain, live ? (aboard ? 0.45 : inShop ? 0.6 : 0.85) : 0, 0.4);
    this.set(this.mFilter.frequency, inShop ? 2400 : aboard ? 3000 : 6500, 0.5);
    if (!live) return;
    this.scheduleMusic();
    const night = c.night || 0, season = c.season;
    // nahe Fahrzeuge → Motorstimmen
    const list = [];
    for (const v of c.vehicles || []) if (v.mesh.visible && v.kind !== 'bike') list.push(v);
    for (const b of c.buses || []) list.push(b);
    if (c.riding?.type === 'cabrio' || c.riding?.type === 'buggy') list.push({ mesh: { position: { x: pl.x, z: pl.z }, visible: true }, kind: c.riding.type === 'buggy' ? 'moto' : 'car', v: pl.speed, own: true });
    if (c.riding?.type === 'moto' || c.riding?.type === 'plane') list.push({ mesh: { position: { x: pl.x, z: pl.z }, visible: true }, kind: c.riding.type, v: c.riding.type === 'plane' ? Math.min(36, pl.speed * 0.5 + 6 + (c.fl?.mode || 0) * 8) : pl.speed, own: true });
    let busy = 0;
    for (const v of list) { const d = this.dist(v.mesh.position.x, v.mesh.position.z); v._d = d; if (d < 150) busy += (1 - d / 150) * (v.v > 0.5 ? 1 : 0.4); }
    list.sort((a, b) => a._d - b._d);
    this.voices.forEach((vc, i) => {
      const v = list[i];
      if (!v || v._d > 60) { this.set(vc.g.gain, 0, 0.3); return; }
      const ins = aboard?.veh === v || v.own, big = v.kind === 'bus' || v.kind === 'van', moto = v.kind === 'moto' || v.kind === 'plane';
      const sp = Math.max(0, v.v || 0), base = moto ? 55 : big ? 30 : 38, f = base + sp * (moto ? 9 : big ? 3 : 4.5);
      const k = ins ? 0.35 : Math.pow(1 - v._d / 60, 2) * (0.25 + Math.min(1, sp / 9) * 0.45) * (big ? 1.3 : 1);
      this.set(vc.o.frequency, f, 0.2); this.set(vc.o2.frequency, f / 2, 0.2);
      this.set(vc.f.frequency, 180 + sp * 30 + (moto ? 400 : 0), 0.2);
      this.set(vc.nz.f.frequency, 500 + sp * 60, 0.3); this.set(vc.nz.g.gain, 0.15 + sp * 0.05, 0.3);
      this.set(vc.g.gain, k * 0.22, 0.15);
      this.set(vc.p.pan, ins ? 0 : this.pan(v.mesh.position.x, v.mesh.position.z), 0.1);
    });
    // ferner Verkehr / Stadtlärm
    this.set(this.bed.g.gain, (0.05 + Math.min(1, busy / 6) * 0.12) * (1 - night * 0.5) * (inShop ? 0.3 : 1), 0.8);
    // Wind: im Winter und nachts stärker, langsam schwankend
    const gust = 0.5 + 0.5 * Math.sin(this.t * 0.23) * Math.sin(this.t * 0.071 + 1);
    this.set(this.wind.g.gain, inShop ? 0 : (season === 'winter' ? 0.06 : 0.02) * (0.4 + gust) * (1 + night * 0.5), 1);
    this.set(this.wind.f.frequency, 380 + gust * 420, 1);
    // Kierlingbach
    const cd = MAP.creekDist(pl.x, pl.z);
    this.set(this.creek.g.gain, inShop ? 0 : Math.max(0, 1 - cd / 35) * 0.09, 0.5);
    // Stimmengewirr bei Leuten in der Nähe
    let people = 0;
    for (const w of c.walkers || []) { const p = w.p.root.position; if (w.p.root.visible) { const d = Math.hypot(p.x - pl.x, p.z - pl.z); if (d < 25) people += 1 - d / 25; } }
    this.set(this.crowd.g.gain, Math.min(1, people / 5) * 0.05 * (1 - night * 0.6), 0.8);
    this.set(this.crowd.f.frequency, 600 + 250 * Math.sin(this.t * 3.1) * Math.sin(this.t * 1.7), 0.08);
    // Supermarkt
    this.set(this.hum.g.gain, inShop ? 0.08 : 0, 0.5);
    if (inShop && (this.nextBeep -= dt) < 0) { this.nextBeep = 1.5 + rnd() * 4; this.tone('square', 2350, now, 0.003, 0.025, 0.09, this.out, 0.4); }
    // S-Bahn: Rollgeräusch und Schienenstöße
    let td = Infinity, tp = 0;
    if (c.trainCars) for (const tc of c.trainCars) if (tc.visible) { const d = this.dist(tc.position.x, tc.position.z); if (d < td) { td = d; tp = this.pan(tc.position.x, tc.position.z); } }
    const tv = Math.abs(c.trainState?.v || 0), onTrain = aboard?.type === 'train';
    const tk = onTrain ? 0.6 : td < 250 ? Math.pow(1 - td / 250, 2) : 0;
    this.set(this.rail.g.gain, tk * Math.min(1, tv / 12) * 0.35, 0.3); this.set(this.rail.p.pan, onTrain ? 0 : tp, 0.2);
    this.railClack -= dt * tv;
    if (tk > 0.02 && tv > 2 && this.railClack < 0) { this.railClack = 13; for (const o of [0, 0.09]) this.burst(now + o, 0.05, 'lowpass', 400, 1, 0.25 * tk, onTrain ? 0 : tp); }
    if (tk > 0.05 && tv > 0.5 && tv < 5 && c.trainState?.stopped === 0 && !c.trainState.passed && rnd() < dt * 0.8) this.burst(now, 0.6, 'bandpass', 3800, 12, 0.03 * tk, tp); // Bremsen quietschen
    // Ampeln: akustisches Signal für Fußgänger (langsam = warten, schnell = gehen)
    let sg = null, sd = 20;
    for (const s of c.signals || []) { const d = this.dist(s.x, s.z); if (d < sd) { sd = d; sg = s; } }
    if (sg && !inShop && !aboard) {
      this.nextTick -= dt;
      if (this.nextTick < 0) { const walk = sg.state === 'red'; this.nextTick = walk ? 0.14 : 1.0; this.tone('square', walk ? 1500 : 900, now, 0.002, 0.05 * (1 - sd / 20), 0.025, this.out, this.pan(sg.x, sg.z)); }
    }
    // Vögel (Tag, nicht im Winter, mehr im Frühling, mehr im Grünen)
    if (!inShop && night < 0.4 && season !== 'winter') {
      this.nextBird -= dt;
      if (this.nextBird < 0) {
        this.nextBird = (season === 'fruehling' ? 1.2 : 2.5) + rnd() * 5;
        const a = rnd() * Math.PI * 2, pan = Math.sin(a) * 0.8, base = 2600 + rnd() * 2400, n = 2 + ((rnd() * 5) | 0), v = 0.012 + rnd() * 0.02;
        for (let i = 0; i < n; i++) { const t0 = now + i * (0.07 + rnd() * 0.06), o = this.tone('sine', base, t0, 0.005, v, 0.06, this.out, pan); o.frequency.exponentialRampToValueAtTime(base * (0.7 + rnd() * 0.8), t0 + 0.06); }
      }
    }
    // Glocken des Stifts zur vollen Stunde (echte Uhrzeit bzw. Spielzeit)
    const d = c.now(), h = d.getHours(), m = d.getMinutes();
    if (m === 0 && this.lastHour !== h && this.lastHour !== null) {
      const strikes = h % 12 || 12, sdist = this.dist(STIFT.x, STIFT.z), k = Math.max(0.08, 1 - sdist / 700) * 0.12, pan = this.pan(STIFT.x, STIFT.z);
      for (let i = 0; i < strikes; i++) this.bell(now + 0.5 + i * 2.4, 196, k, pan);
    }
    this.lastHour = h;
  }

  destroy() {
    if (!this.ok) return;
    this.ok = false;
    try { this.out.disconnect(); this.mus.disconnect(); window.speechSynthesis?.cancel(); } catch { /* egal */ }
  }
}
