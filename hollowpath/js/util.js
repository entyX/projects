'use strict';
// ---------- math ----------
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const hyp = Math.hypot;
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(x, y, s) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, s) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash2(ix, iy, s), hash2(ix + 1, iy, s), u), lerp(hash2(ix, iy + 1, s), hash2(ix + 1, iy + 1, s), u), v);
}
const fbm = (x, y, s) => vnoise(x, y, s) * 0.6 + vnoise(x * 2.1, y * 2.1, s + 7) * 0.3 + vnoise(x * 4.3, y * 4.3, s + 13) * 0.1;
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l ? clamp(((px - ax) * dx + (py - ay) * dy) / l, 0, 1) : 0;
  return hyp(px - ax - dx * t, py - ay - dy * t);
}

// ---------- input ----------
const Input = {
  keys: Object.create(null), pressed: Object.create(null), mx: innerWidth / 2, my: innerHeight / 2, m0: false, m2: false,
  endFrame() { for (const k in this.pressed) delete this.pressed[k]; },
  hit(...codes) { return codes.some((c) => this.pressed[c]); },
  down(...codes) { return codes.some((c) => this.keys[c]); },
};
addEventListener('keydown', (e) => {
  if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (!Input.keys[e.code]) Input.pressed[e.code] = true;
  Input.keys[e.code] = true;
  Sfx.init();
});
addEventListener('keyup', (e) => { Input.keys[e.code] = false; });
addEventListener('mousemove', (e) => { Input.mx = e.clientX; Input.my = e.clientY; });
addEventListener('mousedown', (e) => {
  Sfx.init();
  if (e.target.id !== 'c') return;
  if (e.button === 0) { Input.m0 = true; Input.pressed.M0 = true; }
  if (e.button === 2) { Input.m2 = true; Input.pressed.M2 = true; }
});
addEventListener('mouseup', (e) => { if (e.button === 0) Input.m0 = false; if (e.button === 2) Input.m2 = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('blur', () => { for (const k in Input.keys) Input.keys[k] = false; Input.m0 = Input.m2 = false; });

// ---------- audio (synthesized) ----------
const Sfx = (() => {
  let ctx = null, master = null, nbuf = null, drone = null;
  const last = {};
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    master = ctx.createGain(); master.gain.value = 0.32; master.connect(ctx.destination);
    nbuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function tone(f1, f2, dur, type = 'sine', vol = 0.2, delay = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.03);
  }
  function noise(dur, vol, freq = 2000, ftype = 'lowpass', delay = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = nbuf; f.type = ftype; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.03);
  }
  const defs = {
    swing: () => { noise(0.12, 0.22, 2600, 'bandpass'); tone(320, 120, 0.1, 'triangle', 0.06); },
    hit: () => { tone(190, 55, 0.13, 'square', 0.1); noise(0.08, 0.3, 1600); },
    gather: () => { tone(520, 300, 0.07, 'triangle', 0.13); noise(0.05, 0.12, 3200, 'highpass'); },
    hurt: () => { tone(230, 70, 0.28, 'sawtooth', 0.2); noise(0.22, 0.35, 900); },
    dodge: () => { noise(0.18, 0.2, 1100, 'bandpass'); },
    shoot: () => { tone(760, 300, 0.08, 'sine', 0.04); },
    throw: () => { tone(950, 480, 0.08, 'triangle', 0.09); },
    boom: () => { noise(0.7, 0.55, 380); tone(95, 28, 0.55, 'sine', 0.45); },
    pickup: () => { tone(880, 1320, 0.07, 'sine', 0.06); },
    craft: () => { tone(520, 520, 0.08, 'triangle', 0.12); tone(780, 780, 0.14, 'triangle', 0.12, 0.08); },
    heal: () => { tone(400, 820, 0.45, 'sine', 0.14); },
    roar: () => { tone(120, 38, 1.3, 'sawtooth', 0.22); noise(1.1, 0.32, 320); tone(60, 30, 1.3, 'square', 0.1); },
    death: () => { tone(300, 40, 1.4, 'sawtooth', 0.22); noise(1.0, 0.2, 500); },
    warn: () => { tone(1250, 1250, 0.05, 'square', 0.035); },
    laser: () => { noise(0.35, 0.18, 4200, 'highpass'); tone(200, 180, 0.35, 'sawtooth', 0.06); },
    rest: () => { tone(330, 330, 0.5, 'sine', 0.12); tone(495, 495, 0.6, 'sine', 0.1, 0.15); tone(660, 660, 0.8, 'sine', 0.08, 0.3); },
    deny: () => { tone(160, 120, 0.12, 'square', 0.07); },
    slam: () => { noise(0.4, 0.5, 260); tone(70, 30, 0.35, 'sine', 0.4); },
  };
  function play(name, gap = 0.03) {
    if (!ctx || !defs[name]) return;
    const now = ctx.currentTime;
    if (last[name] && now - last[name] < gap) return;
    last[name] = now; defs[name]();
  }
  function setDrone(on) {
    if (!ctx) return;
    if (on && !drone) {
      const g = ctx.createGain(); g.gain.value = 0; g.connect(master);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 240; f.connect(g);
      const oscs = [55, 55.6, 82.4, 110.3].map((fr, i) => { const o = ctx.createOscillator(); o.type = i < 2 ? 'sawtooth' : 'triangle'; o.frequency.value = fr; o.connect(f); o.start(); return o; });
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.9; lg.gain.value = 120; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
      g.gain.linearRampToValueAtTime(0.22, ctx.currentTime + 2);
      drone = { g, oscs: [...oscs, lfo] };
    } else if (!on && drone) {
      const d = drone; drone = null;
      d.g.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.5);
      setTimeout(() => d.oscs.forEach((o) => o.stop()), 1700);
    }
  }
  return { init, play, setDrone };
})();

// ---------- glow sprites (cached) ----------
const Sprites = (() => {
  const cache = new Map();
  function glow(color) {
    let c = cache.get(color);
    if (c) return c;
    c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, color); gr.addColorStop(0.25, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 1; g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    cache.set(color, c); return c;
  }
  const light = document.createElement('canvas'); light.width = light.height = 256;
  { const g = light.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.65)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
  return { glow, light };
})();
