'use strict';
// World: a single winding path east through three zones to the boss arena.
const TILE = 40, WT = 200, HT = 72, CH = 16;
const K = { WALL: 0, GROUND: 1, PATH: 2, ARENA: 3, ROCK: 4 };
const World = { seed: 0 };
const ZONES = [
  { name: 'Ashwood Verge', until: 58, obj: 'Follow the path east. Strike trees and bushes for materials — Tab to craft.' },
  { name: 'The Bone Hollows', until: 108, obj: 'Hunt husks for bone. Spitters bleed ichor. Blooms heal.' },
  { name: 'Shardglass Reach', until: 152, obj: 'Crystal needs a Flint Axe or better. The Cradle lies ahead.' },
  { name: "Kaelith's Cradle", until: 999, obj: 'Something vast turns in the dark.' },
];
const zoneIndexAt = (x) => { const tx = x / TILE; for (let i = 0; i < ZONES.length; i++) if (tx < ZONES[i].until) return i; return 3; };

function genWorld(seed) {
  const R = mulberry32(seed), W = World;
  W.seed = seed;
  W.solid = new Uint8Array(WT * HT); W.kind = new Uint8Array(WT * HT); W.lock = new Uint8Array(WT * HT);
  const mid = HT / 2;
  const A = { tx: 170, ty: mid, r: 16 };
  W.arena = { x: A.tx * TILE, y: A.ty * TILE, r: A.r * TILE };

  // path waypoints (tile units)
  const pts = [{ x: 5, y: mid }];
  let y = mid;
  for (let x = 16; x <= 138; x += 11) { y = clamp(y + (R() - 0.5) * 24, 12, HT - 12); pts.push({ x, y }); }
  pts.push({ x: 143, y: lerp(y, mid, 0.6) });
  pts.push({ x: A.tx - A.r - 1, y: mid });
  pts.push({ x: A.tx, y: mid });
  pts.push({ x: WT - 5, y: mid });
  W.pts = pts;

  // clearings
  const cl = [{ x: 5, y: mid, r: 7.5 }];
  for (let i = 1; i < pts.length - 3; i++) if (i % 2 === 0 || R() < 0.35) cl.push({ x: pts[i].x + (R() - 0.5) * 3, y: pts[i].y + (R() - 0.5) * 4, r: 5 + R() * 3.5 });
  const pre = pts[pts.length - 4]; cl.push({ x: pre.x, y: pre.y, r: 6.5 });
  W.clearings = cl;

  // bonfires: start, middle, pre-boss
  let midC = cl[1]; for (const c of cl) if (Math.abs(c.x - 82) < Math.abs(midC.x - 82)) midC = c;
  W.bonfires = [cl[0], midC, cl[cl.length - 1]].map((c, i) => ({ x: (c.x + 0.5) * TILE, y: (c.y + 2.2) * TILE, i, lit: i === 0 }));

  const s = seed % 9973;
  for (let ty = 0; ty < HT; ty++) for (let tx = 0; tx < WT; tx++) {
    const cx = tx + 0.5, cy = ty + 0.5, i = ty * WT + tx;
    let d = 1e9;
    for (let k = 0; k < pts.length - 1; k++) d = Math.min(d, segDist(cx, cy, pts[k].x, pts[k].y, pts[k + 1].x, pts[k + 1].y));
    const n = fbm(tx * 0.15, ty * 0.15, s);
    let walk = d < 2.4 + n * 2.6;
    for (const c of cl) if (hyp(cx - c.x, cy - c.y) < c.r * (0.75 + n * 0.5)) walk = true;
    const da = hyp(cx - A.tx, cy - A.ty), inArena = da < A.r - 0.2;
    const rockZone = cx > A.tx - A.r - 4;
    if (rockZone) walk = inArena || (Math.abs(cy - mid) < 2.1 && (cx < A.tx || cx < WT - 4));
    if (tx < 1 || ty < 1 || tx >= WT - 1 || ty >= HT - 1) walk = false;
    W.solid[i] = walk ? 0 : 1;
    W.kind[i] = walk ? (inArena ? K.ARENA : d < 1.0 + n * 0.7 ? K.PATH : K.GROUND) : rockZone ? K.ROCK : K.WALL;
    if (walk && !inArena) {
      if (cx > A.tx - A.r - 3.2 && cx < A.tx - A.r - 0.6) W.lock[i] = 1; // fog gate (locked during fight)
      if (cx > A.tx + A.r + 0.4 && cx < A.tx + A.r + 2.6) W.lock[i] = 2; // exit seal (until boss dies)
    }
  }
  W.gateX = (A.tx - A.r - 1.9) * TILE; W.exitX = (A.tx + A.r + 1.5) * TILE;
  W.door = { x: (WT - 4.6) * TILE, y: mid * TILE };

  // distance-to-wall helper for spawning
  const nearWall = (tx, ty, rad) => { for (let yy = -rad; yy <= rad; yy++) for (let xx = -rad; xx <= rad; xx++) if (tileSolidRaw(tx + xx, ty + yy)) return true; return false; };
  const farFromFires = (x, y, m) => W.bonfires.every((b) => hyp(b.x - x, b.y - y) > m * TILE);

  // resource nodes
  W.nodeSpawns = [];
  const occ = new Uint8Array(WT * HT);
  const tables = [
    [['tree', 0.45], ['bush', 0.35], ['rock', 0.2]],
    [['tree', 0.18], ['bush', 0.24], ['rock', 0.3], ['bloom', 0.28]],
    [['rock', 0.22], ['crystal', 0.38], ['bloom', 0.16], ['bush', 0.24]],
  ];
  for (let ty = 2; ty < HT - 2; ty++) for (let tx = 2; tx < 148; tx++) {
    const i = ty * WT + tx;
    if (W.solid[i] || W.kind[i] === K.PATH || occ[i]) continue;
    const x = (tx + 0.5) * TILE, y = (ty + 0.5) * TILE, z = zoneIndexAt(x);
    if (R() > (tx < 12 ? 0.3 : 0.2) || nearWall(tx, ty, 0) || !farFromFires(x, y, 2.6)) continue;
    let r = R(), type = 'tree';
    for (const [t, w] of tables[Math.min(2, z)]) { if ((r -= w) <= 0) { type = t; break; } }
    W.nodeSpawns.push({ type, x: x + (R() - 0.5) * 14, y: y + (R() - 0.5) * 14 });
    for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) occ[(ty + yy) * WT + tx + xx] = 1;
  }

  // mobs
  W.mobSpawns = [];
  const mobT = [[['husk', 1]], [['husk', 0.55], ['spitter', 0.45]], [['husk', 0.3], ['spitter', 0.35], ['brute', 0.35]]];
  for (let ty = 2; ty < HT - 2; ty++) for (let tx = 16; tx < 150; tx++) {
    const i = ty * WT + tx;
    if (W.solid[i]) continue;
    const x = (tx + 0.5) * TILE, y = (ty + 0.5) * TILE, z = Math.min(2, zoneIndexAt(x));
    if (R() > [0.03, 0.042, 0.048][z] || nearWall(tx, ty, 1) || !farFromFires(x, y, 9)) continue;
    if (W.mobSpawns.some((m) => hyp(m.x - x, m.y - y) < 3.6 * TILE)) continue;
    let r = R(), type = 'husk';
    for (const [t, w] of mobT[z]) { if ((r -= w) <= 0) { type = t; break; } }
    W.mobSpawns.push({ type, x, y });
  }
}

function tileSolidRaw(tx, ty) { if (tx < 0 || ty < 0 || tx >= WT || ty >= HT) return true; return World.solid[ty * WT + tx] === 1; }
function tileSolid(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= WT || ty >= HT) return true;
  const i = ty * WT + tx;
  if (World.solid[i]) return true;
  const l = World.lock[i];
  return (l === 1 && G.fight) || (l === 2 && !G.bossDead);
}
const solidAt = (x, y) => tileSolid(Math.floor(x / TILE), Math.floor(y / TILE));
const kindAt = (tx, ty) => (tx < 0 || ty < 0 || tx >= WT || ty >= HT ? K.WALL : World.kind[ty * WT + tx]);

function collide(e) {
  const r = e.r; let hit = false;
  const tx0 = Math.floor((e.x - r) / TILE), tx1 = Math.floor((e.x + r) / TILE);
  const ty0 = Math.floor((e.y - r) / TILE), ty1 = Math.floor((e.y + r) / TILE);
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    if (!tileSolid(tx, ty)) continue;
    const rx = tx * TILE, ry = ty * TILE;
    const cx = clamp(e.x, rx, rx + TILE), cy = clamp(e.y, ry, ry + TILE);
    const dx = e.x - cx, dy = e.y - cy, d = hyp(dx, dy);
    if (d < r) {
      if (d < 1e-4) { e.y -= r; } else { e.x += (dx / d) * (r - d); e.y += (dy / d) * (r - d); }
      hit = true;
    }
  }
  return hit;
}

// ---------- terrain chunks (pre-rendered, LRU cached) ----------
const chunkCache = new Map();
function getChunk(cx, cy) {
  const k = cx + ',' + cy;
  let c = chunkCache.get(k);
  if (c) { chunkCache.delete(k); chunkCache.set(k, c); return c; }
  c = renderChunk(cx, cy); chunkCache.set(k, c);
  if (chunkCache.size > 30) chunkCache.delete(chunkCache.keys().next().value);
  return c;
}
function renderChunk(cx, cy) {
  const S = CH * TILE, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d'), ox = cx * CH, oy = cy * CH, s = World.seed;
  const isWall = (tx, ty) => { const k = kindAt(tx, ty); return k === K.WALL || k === K.ROCK; };

  // floor
  for (let ty = oy; ty < oy + CH; ty++) for (let tx = ox; tx < ox + CH; tx++) {
    const k = kindAt(tx, ty), px = (tx - ox) * TILE, py = (ty - oy) * TILE;
    const n = fbm(tx * 0.3, ty * 0.3, s + 3), h = hash2(tx, ty, s);
    if (k === K.GROUND || k === K.PATH) g.fillStyle = `hsl(${196 + n * 18},${16 + n * 8}%,${8.5 + n * 4}%)`;

    else if (k === K.ARENA) g.fillStyle = `hsl(${252 + n * 10},${12}%,${9 + n * 3 + (((tx + ty) & 1) ? 0.8 : 0)}%)`;
    else g.fillStyle = k === K.ROCK ? '#0b0a10' : '#05090b';
    g.fillRect(px, py, TILE + 1, TILE + 1);
    if (k === K.WALL || k === K.ROCK) continue;
    // speckles
    for (let j = 0; j < 7; j++) {
      const a = hash2(tx * 7 + j, ty * 13, s + j);
      g.fillStyle = a > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.12)';
      g.fillRect(px + hash2(tx, ty * 3 + j, s) * TILE, py + hash2(tx * 5 + j, ty, s) * TILE, 2 + a * 3, 2 + a * 2);
    }
    if (k === K.GROUND && h < 0.5) { // grass tufts
      g.strokeStyle = `hsla(${165 + h * 30},40%,${18 + h * 10}%,.7)`; g.lineWidth = 1.4;
      const gx = px + h * 2 * TILE * 0.8 + 4, gy = py + hash2(ty, tx, s + 1) * TILE;
      for (let b = -2; b <= 2; b++) { g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx + b * 2.4, gy - 6 - Math.abs(b === 0 ? 3 : 0)); g.stroke(); }
    }
    if (k === K.PATH && h < 0.35) { // pebbles
      g.fillStyle = 'rgba(180,160,130,.14)';
      g.beginPath(); g.ellipse(px + h * 3 * TILE * 0.9, py + hash2(ty, tx, s + 9) * TILE, 3, 2, h * 6, 0, TAU); g.fill();
    }
    if (k === K.ARENA) {
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1;
      if ((tx & 1) === 0) { g.beginPath(); g.moveTo(px, py); g.lineTo(px, py + TILE); g.stroke(); }
      if ((ty & 1) === 0) { g.beginPath(); g.moveTo(px, py); g.lineTo(px + TILE, py); g.stroke(); }
      if (h < 0.12) { g.strokeStyle = 'rgba(160,120,255,.08)'; g.beginPath(); g.moveTo(px + 5, py + 8); g.lineTo(px + 20, py + 22); g.lineTo(px + 34, py + 18); g.stroke(); }
    }
  }

  // worn trail: smooth stroke along the path polyline
  {
    const P = World.pts, A = World.arena, T = TILE;
    g.save(); g.translate(-ox * T, -oy * T); g.lineCap = 'round'; g.lineJoin = 'round';
    const trace = (arr) => { g.beginPath(); g.moveTo(arr[0].x * T, arr[0].y * T); for (let i = 1; i < arr.length - 1; i++) { const mx = (arr[i].x + arr[i + 1].x) / 2, my = (arr[i].y + arr[i + 1].y) / 2; g.quadraticCurveTo(arr[i].x * T, arr[i].y * T, mx * T, my * T); } const l = arr[arr.length - 1]; g.lineTo(l.x * T, l.y * T); };
    const ax = A.x / T, ar = A.r / T, ay = A.y / T;
    const segs = [P.slice(0, P.length - 2).map((p) => (p.x > ax - ar ? { x: ax - ar + 0.5, y: ay } : p)), [{ x: ax + ar - 0.5, y: ay }, { x: P[P.length - 1].x, y: ay }]];
    for (const seg of segs) for (const [w, a] of [[3.6, 0.22], [2.6, 0.32], [1.6, 0.4], [0.7, 0.25]]) { g.strokeStyle = `rgba(${w < 1 ? '70,58,44' : '52,42,32'},${a})`; g.lineWidth = w * T; trace(seg); g.stroke(); }
    g.restore();
  }
  for (let ty = oy; ty < oy + CH; ty++) for (let tx = ox; tx < ox + CH; tx++) {
    const k = kindAt(tx, ty), px = (tx - ox) * TILE, py = (ty - oy) * TILE;
    if (k === K.WALL || k === K.ROCK) continue;
    // ambient occlusion along walls
    const ao = 16;
    g.fillStyle = 'rgba(0,0,0,.34)';
    if (isWall(tx, ty - 1)) { const gr = g.createLinearGradient(0, py, 0, py + ao); gr.addColorStop(0, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(px, py, TILE, ao); }
    if (isWall(tx, ty + 1)) { const gr = g.createLinearGradient(0, py + TILE, 0, py + TILE - ao); gr.addColorStop(0, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(px, py + TILE - ao, TILE, ao); }
    if (isWall(tx - 1, ty)) { const gr = g.createLinearGradient(px, 0, px + ao, 0); gr.addColorStop(0, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(px, py, ao, TILE); }
    if (isWall(tx + 1, ty)) { const gr = g.createLinearGradient(px + TILE, 0, px + TILE - ao, 0); gr.addColorStop(0, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(px + TILE - ao, py, ao, TILE); }
  }

  // walls: canopy blobs (forest) or angular rock (arena), rendered with margin so seams match
  const M = 2, blobs = [], rocks = [];
  for (let ty = oy - M; ty < oy + CH + M; ty++) for (let tx = ox - M; tx < ox + CH + M; tx++) {
    const k = kindAt(tx, ty);
    if (k !== K.WALL && k !== K.ROCK) continue;
    let edge = false;
    for (let yy = -1; yy <= 1 && !edge; yy++) for (let xx = -1; xx <= 1; xx++) if (!isWall(tx + xx, ty + yy)) { edge = true; break; }
    const px = (tx - ox) * TILE, py = (ty - oy) * TILE;
    const cnt = edge ? 3 : 1;
    for (let j = 0; j < cnt; j++) {
      const h1 = hash2(tx * 3 + j, ty * 5 - j, s + 21), h2 = hash2(tx * 11 - j, ty * 7 + j, s + 33), h3 = hash2(tx + j * 17, ty - j * 13, s + 41);
      const item = { x: px + TILE / 2 + (h1 - 0.5) * TILE * 0.9, y: py + TILE / 2 + (h2 - 0.5) * TILE * 0.9, r: TILE * (edge ? 0.42 + h3 * 0.32 : 0.75 + h3 * 0.2), h: h3, edge };
      (k === K.ROCK ? rocks : blobs).push(item);
    }
  }
  blobs.sort((a, b) => a.y - b.y); rocks.sort((a, b) => a.y - b.y);
  // shadows
  g.fillStyle = 'rgba(0,0,0,.5)';
  for (const b of blobs) { g.beginPath(); g.arc(b.x + 7, b.y + 10, b.r * 1.02, 0, TAU); g.fill(); }
  for (const b of rocks) { g.beginPath(); g.arc(b.x + 6, b.y + 9, b.r, 0, TAU); g.fill(); }
  // canopy
  for (const b of blobs) {
    const gr = g.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.1, b.x, b.y, b.r);
    const hue = 168 + b.h * 22;
    gr.addColorStop(0, `hsl(${hue},38%,${b.edge ? 17 : 10}%)`);
    gr.addColorStop(0.7, `hsl(${hue},36%,${b.edge ? 9.5 : 6}%)`);
    gr.addColorStop(1, `hsl(${hue + 10},40%,4%)`);
    g.fillStyle = gr; g.beginPath(); g.arc(b.x, b.y, b.r, 0, TAU); g.fill();
    if (b.edge) { g.strokeStyle = `hsla(${hue - 6},50%,32%,.35)`; g.lineWidth = 1.5; g.beginPath(); g.arc(b.x, b.y, b.r - 1, Math.PI * 1.05, Math.PI * 1.7); g.stroke(); }
  }
  // rock
  for (const b of rocks) {
    const n = 6, pts = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + b.h * 2, rr = b.r * (0.75 + hash2(i, b.x | 0, s) * 0.35); pts.push([b.x + Math.cos(a) * rr, b.y + Math.sin(a) * rr]); }
    g.fillStyle = `hsl(255,10%,${b.edge ? 13 : 8}%)`;
    g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill();
    g.fillStyle = `hsl(258,12%,${b.edge ? 20 : 11}%)`;
    g.beginPath(); g.moveTo(pts[3][0], pts[3][1]); g.lineTo(pts[4][0], pts[4][1]); g.lineTo(pts[5][0], pts[5][1]); g.lineTo(b.x, b.y); g.closePath(); g.fill();
    if (b.edge) { g.strokeStyle = 'rgba(170,130,255,.18)'; g.lineWidth = 1.2; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.stroke(); }
  }
  return cv;
}
