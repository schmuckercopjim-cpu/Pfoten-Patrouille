// Musik und Effekte über Web Audio (lokale Dateien, offline im Cache).
// iPadOS erlaubt Ton erst nach der ersten Berührung → unlock() beim ersten Tippen.
import * as store from './storage.js';

const SFX = ['jump', 'jump2', 'coin', 'star', 'key', 'door', 'stomp', 'hit', 'hurt', 'bark', 'meow', 'squeak', 'sniff',
  'click', 'checkpoint', 'splash', 'boing', 'boss_hit', 'boss_roar', 'shoot', 'step', 'decoy', 'whoosh', 'page',
  'thunder', 'secret', 'fanfare', 'pop'];
export const MUSIC = ['menu', 'intro', 'level_a', 'level_b', 'boss', 'sieg'];

let ctx = null;
let sfxGain, musicGain;
const buffers = new Map();
const loading = new Map();
let music = null;           // { name, src }
let wanted = null;          // gewünschte Musik (auch vor dem Entsperren)
const last = new Map();

function file(name) {
  return MUSIC.includes(name) ? `assets/audio/musik_${name}.m4a` : `assets/audio/sfx_${name}.m4a`;
}

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    sfxGain = ctx.createGain();
    musicGain = ctx.createGain();
    sfxGain.connect(ctx.destination);
    musicGain.connect(ctx.destination);
    applyVolumes();
    SFX.forEach(load);
    if (wanted) playMusic(wanted.name, wanted.loop);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

function load(name) {
  if (buffers.has(name)) return Promise.resolve(buffers.get(name));
  if (loading.has(name)) return loading.get(name);
  const p = fetch(file(name))
    .then((r) => r.arrayBuffer())
    .then((b) => new Promise((ok, err) => ctx.decodeAudioData(b, ok, err)))
    .then((buf) => { buffers.set(name, buf); return buf; })
    .catch(() => null);
  loading.set(name, p);
  return p;
}

export function applyVolumes() {
  if (!ctx) return;
  const s = store.get().settings;
  sfxGain.gain.value = s.sfx;
  musicGain.gain.value = s.music * 0.7;
}

export function play(name, volume = 1, vary = false) {
  if (!ctx || store.get().settings.sfx < 0.01) return;
  const now = performance.now();
  if (now - (last.get(name) || 0) < 40) return;
  last.set(name, now);
  const buf = buffers.get(name);
  if (!buf) { load(name); return; }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  if (vary) src.playbackRate.value = 0.92 + Math.random() * 0.16;
  const g = ctx.createGain();
  g.gain.value = volume;
  src.connect(g).connect(sfxGain);
  src.start();
}

export function playMusic(name, loop = true) {
  wanted = { name, loop };
  if (!ctx) return;
  if (music && music.name === name) return;
  stopMusic(0.3);
  const token = {};
  music = { name, src: null, token };
  load(name).then((buf) => {
    if (!buf || !music || music.token !== token) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = loop;
    const g = ctx.createGain();
    g.gain.value = 1;
    src.connect(g).connect(musicGain);
    src.start();
    music.src = src;
    music.gain = g;
  });
}

export function currentMusic() { return music?.name || null; }

export function stopMusic(fade = 0.3) {
  if (!music) return;
  const m = music;
  music = null;
  wanted = null;
  if (m.src && ctx) {
    m.gain.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
    m.src.stop(ctx.currentTime + fade + 0.05);
  }
}

export function duck(on) {
  if (music?.gain && ctx) music.gain.gain.setTargetAtTime(on ? 0.3 : 1, ctx.currentTime, 0.05);
}

export function context() { return ctx; }
export function outputs() { return { sfx: sfxGain, music: musicGain }; }

export function suspend() { ctx?.suspend(); }
export function resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); }
