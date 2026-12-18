// Island generation, terrain queries, fog of war and pathfinding. No rendering here.
import { G } from './state.js';

export const T = { DEEP: 0, SHALLOW: 1, SAND: 2, GRASS: 3, HILL: 4, MOUNT: 5 };
export const WATER_Y = 0;

export function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function makeNoise(rand) {
  const S = 256, p = new Float32Array(S * S); for (let i = 0; i < S * S; i++) p[i] = rand();
  const at = (x, y) => p[(y & 255) * S + (x & 255)], sm = t => t * t * (3 - 2 * t);
  return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf; };
}

export const idx = (x, z) => z * G.N + x;
export const inB = (x, z) => x >= 0 && z >= 0 && x < G.N && z < G.N;
export const tw = t => t - G.H + 0.5;                 // tile → world
export const wt = w => Math.floor(w + G.H);           // world → tile
export const isLand = t => t >= T.SAND && t <= T.MOUNT;
export const isWater = t => t <= T.SHALLOW;
export const walk = i => (G.tile[i] >= T.SAND && G.tile[i] <= T.HILL && (!G.occ[i] || G.occ[i].passable)) || G.bridge[i] === 1;
export const ch = (i, j) => G.corner[j * (G.N + 1) + i];

export function groundY(wx, wz) {
  const N = G.N, gx = Math.min(N - 0.001, Math.max(0, wx + G.H)), gz = Math.min(N - 0.001, Math.max(0, wz + G.H));
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
  const a = ch(i, j), b = ch(i + 1, j), c = ch(i, j + 1), d = ch(i + 1, j + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
// Height a villager stands at: bridges sit above water.
export function standY(wx, wz) {
  const x = wt(wx), z = wt(wz);
  if (inB(x, z) && G.bridge[idx(x, z)]) return 0.22;
  return Math.max(groundY(wx, wz), -0.3);
}

// ───────────── generation
export function generateWorld(seed, N) {
  const rand = mulberry32(seed);
  const rr = (a, b) => a + rand() * (b - a), pick = a => a[(rand() * a.length) | 0];
  const nA = makeNoise(rand), nB = makeNoise(rand), nC = makeNoise(rand);
  G.N = N; G.H = N / 2; G.seed = seed;
  const H = N / 2, NN = N * N;
  const fbm = (x, z) => nA(x * 0.06, z * 0.06) * 0.5 + nA(x * 0.13 + 50, z * 0.13) * 0.3 + nA(x * 0.29, z * 0.29 + 70) * 0.2;

  // island layout: a home island with others chained off it. Each island is a cluster of rotated
  // elliptical lobes (peninsulas, bays, crescents), sampled through a domain-warped field so the
  // coastline comes out ragged instead of round.
  const nW = makeNoise(rand), nV = makeNoise(rand), nR = makeNoise(rand), nL = makeNoise(rand);
  const ridged = (x, z) => 1 - Math.abs(nR(x, z) * 2 - 1);
  const mkIsland = (x, z, r, biome, extra = {}) => {
    const n = biome === 'islet' ? 1 + (rand() < 0.6) : biome === 'meadow' ? 2 + ((rand() * 2) | 0) : 3 + ((rand() * 3) | 0);
    const lobes = [{ x, z, rx: r * rr(0.6, 0.85), rz: r * rr(0.42, 0.72), rot: rr(0, Math.PI) }];
    for (let k = 1; k < n; k++) {
      const a = rr(0, Math.PI * 2), d = r * rr(0.35, 0.72), s = rr(0.28, 0.55);
      lobes.push({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, rx: r * s * rr(1, 1.7), rz: r * s * rr(0.45, 0.95), rot: rr(0, Math.PI) });
    }
    for (const l of lobes) { l.c = Math.cos(l.rot); l.s = Math.sin(l.rot); }
    const mt = { temperate: [0.5, 0.25], highland: [0.85, 0.35], tropical: [0.15, 0.8], meadow: [0.08, 0], islet: [0, 0] }[biome];
    return { x, z, r, biome, lobes, rough: rr(0.7, 1.35), ridge: mt[0] * rr(0.6, 1.3), cone: mt[1] * rr(0.7, 1.2),
      peak: { x: x + rr(-0.35, 0.35) * r, z: z + rr(-0.35, 0.35) * r }, ...extra };
  };
  const home = mkIsland(H + rr(-N * 0.05, N * 0.05), H + rr(-N * 0.05, N * 0.05), N * 0.18, 'temperate', { home: true });
  const isl = [home];
  const want = Math.round(4 + N / 40);
  for (let t = 0; t < 900 && isl.length < want; t++) {
    const p = pick(isl), r = rr(N * 0.07, N * 0.135), a = rr(0, Math.PI * 2), gap = rr(3, 7);
    const d = (p.r + r) * 1.05 + gap, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
    if (x - r < 8 || z - r < 8 || x + r > N - 8 || z + r > N - 8) continue;
    if (isl.some(o => Math.hypot(o.x - x, o.z - z) < (o.r + r) * 1.05 + 3)) continue;
    isl.push(mkIsland(x, z, r, pick(['temperate', 'tropical', 'highland', 'highland', 'meadow']), { parent: p }));
  }
  for (let t = 0; t < 400 && isl.length < want + 10; t++) {
    const r = rr(2.5, 5), x = rr(10, N - 10), z = rr(10, N - 10);
    if (isl.some(o => Math.hypot(o.x - x, o.z - z) < o.r * 1.1 + r + 4)) continue;
    isl.push(mkIsland(x, z, r, 'islet'));
  }
  G.islands = isl;

  const lobeField = (o, x, z) => {
    let best = -9;
    for (const l of o.lobes) {
      const dx = x - l.x, dz = z - l.z, u = (dx * l.c + dz * l.s) / l.rx, v = (dz * l.c - dx * l.s) / l.rz;
      const f = 1 - Math.pow(u * u + v * v, 0.8); if (f > best) best = f;
    }
    return best;
  };
  const tile = new Uint8Array(NN), elev = new Float32Array(NN), island = new Int16Array(NN).fill(-1), shape = new Float32Array(NN);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const px = x + 0.5, pz = z + 0.5, i = z * N + x;
    // warp strength fades near the landing site so the home clearing stays solid ground
    const W = 10 * Math.min(1, Math.max(0.15, (Math.hypot(px - home.x, pz - home.z) - 4) / 9));
    const wx = px + (nW(px * 0.034, pz * 0.034) - 0.5) * 2 * W + (nV(px * 0.09, pz * 0.09) - 0.5) * 0.7 * W;
    const wz = pz + (nW(px * 0.034 + 37, pz * 0.034 + 19) - 0.5) * 2 * W + (nV(px * 0.09 + 41, pz * 0.09 + 7) - 0.5) * 0.7 * W;
    let best = -9, bi = -1;
    for (let k = 0; k < isl.length; k++) {
      const o = isl[k], lim = o.r * 1.9 + 6;
      if (Math.abs(wx - o.x) > lim || Math.abs(wz - o.z) > lim) continue;
      const v = lobeField(o, wx, wz) + ((fbm(x, z) - 0.5) * 0.45 + (nV(px * 0.21, pz * 0.21) - 0.5) * 0.2 + (nC(px * 0.43, pz * 0.43) - 0.5) * 0.1) * o.rough;
      if (v > best) { best = v; bi = k; }
    }
    const edge = Math.min(x, z, N - 1 - x, N - 1 - z);
    const e = best - Math.max(0, (9 - edge) / 9) * 1.5;
    shape[i] = e;
    if (e <= 0) { tile[i] = T.DEEP; elev[i] = e; continue; }
    const o = isl[bi], inland = Math.min(1, e / 0.5);
    const roll = (nA(x * 0.05 + 9, z * 0.05) - 0.5) * 0.3;
    const rid = Math.pow(ridged(px * 0.05, pz * 0.05), 3) * 0.75 + Math.pow(ridged(px * 0.12 + 7, pz * 0.12), 3) * 0.3;
    const pk = Math.max(0, 1 - Math.hypot(px - o.peak.x, pz - o.peak.z) / (o.r * 0.38));
    elev[i] = 0.15 + Math.min(1, e) * 0.42 + roll + inland * (rid * o.ridge + pk * pk * o.cone);
    island[i] = bi; tile[i] = T.GRASS;
  }
  // flat clearing at the start
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const d = Math.hypot(x + 0.5 - home.x, z + 0.5 - home.z);
    if (d < 6.5) { const i = z * N + x; tile[i] = T.GRASS; island[i] = 0; elev[i] = Math.min(0.55, Math.max(elev[i], 0.35)); shape[i] = Math.max(shape[i], 0.4); }
  }
  // hills, mountains and the odd inland lake
  for (let i = 0; i < NN; i++) {
    if (!tile[i]) continue;
    const x = i % N, z = (i / N) | 0, hd = Math.hypot(x + 0.5 - home.x, z + 0.5 - home.z), o = isl[island[i]];
    if (hd < 9) { elev[i] = Math.min(elev[i], 0.6); continue; }
    if (o.biome !== 'islet' && shape[i] > 0.28 && hd > 15 && elev[i] < 0.75 && nL(x * 0.075, z * 0.075) > 0.82) { tile[i] = T.DEEP; island[i] = -1; continue; }
    if (elev[i] > 0.92) tile[i] = T.MOUNT;
    else if (elev[i] > 0.7) tile[i] = T.HILL;
  }
  // beaches
  const beach = new Uint8Array(NN);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const i = z * N + x; if (!tile[i]) continue;
    const wide = isl[island[i]].biome === 'tropical' || isl[island[i]].biome === 'islet' ? 2 : 1;
    let coast = false;
    for (let dz = -wide; dz <= wide && !coast; dz++) for (let dx = -wide; dx <= wide; dx++) {
      const a = x + dx, b = z + dz; if (a < 0 || b < 0 || a >= N || b >= N || tile[b * N + a] === T.DEEP) { coast = true; break; }
    }
    if (coast && tile[i] !== T.MOUNT) beach[i] = 1;
  }
  for (let i = 0; i < NN; i++) if (beach[i]) tile[i] = T.SAND;

  // water depth by distance from land, then make sure every island can be reached through shallows
  const waterDist = new Uint8Array(NN);
  const computeDist = () => {
    waterDist.fill(255); const q = [];
    for (let i = 0; i < NN; i++) if (isLand(tile[i])) { waterDist[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % N, z = (i / N) | 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = x + dx, b = z + dz; if (a < 0 || b < 0 || a >= N || b >= N) continue;
        const j = b * N + a; if (waterDist[j] !== 255) continue; waterDist[j] = Math.min(250, waterDist[i] + 1); q.push(j);
      }
    }
  };
  computeDist();
  for (let i = 0; i < NN; i++) if (!isLand(tile[i])) tile[i] = waterDist[i] <= 3 ? T.SHALLOW : T.DEEP;
  const reach = () => { const s = new Uint8Array(NN), st = [Math.floor(home.z) * N + Math.floor(home.x)]; s[st[0]] = 1;
    while (st.length) { const i = st.pop(), x = i % N, z = (i / N) | 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = z + dz; if (a < 0 || b < 0 || a >= N || b >= N) continue;
        const j = b * N + a; if (!s[j] && tile[j] !== T.DEEP && tile[j] !== T.MOUNT) { s[j] = 1; st.push(j); } } }
    return s; };
  // islands sorted nearest-first; each unreachable one gets a reef from its closest tile to the
  // closest tile we can already reach
  const reps = isl.map((o, k) => {
    let bx = -1, bd = 1e9;
    for (let i = 0; i < NN; i++) if (island[i] === k && isLand(tile[i]) && tile[i] !== T.MOUNT) {
      const d = Math.hypot(i % N + 0.5 - o.x, ((i / N) | 0) + 0.5 - o.z); if (d < bd) { bd = d; bx = i; }
    }
    return bx;
  });
  const order = isl.map((o, k) => k).filter(k => k > 0 && isl[k].biome !== 'islet' && reps[k] >= 0)
    .sort((a, b) => Math.hypot(isl[a].x - home.x, isl[a].z - home.z) - Math.hypot(isl[b].x - home.x, isl[b].z - home.z));
  for (const k of order) {
    const s = reach(); if (s[reps[k]]) continue;
    let a = -1, ad = 1e9; const rx = reps[k] % N, rz = (reps[k] / N) | 0;
    let b = -1, bd = 1e9;
    for (let i = 0; i < NN; i++) if (s[i] && isLand(tile[i])) { const d = Math.hypot(i % N - rx, ((i / N) | 0) - rz); if (d < bd) { bd = d; b = i; } }
    if (b < 0) continue;
    const bx = b % N, bz = (b / N) | 0;
    for (let i = 0; i < NN; i++) if (island[i] === k && isLand(tile[i]) && tile[i] !== T.MOUNT) { const d = Math.hypot(i % N - bx, ((i / N) | 0) - bz); if (d < ad) { ad = d; a = i; } }
    const ax = a % N, az = (a / N) | 0, steps = Math.ceil(Math.hypot(bx - ax, bz - az) * 2);
    for (let t = 0; t <= steps; t++) {
      const x = Math.floor(ax + 0.5 + (bx - ax) * t / steps), z = Math.floor(az + 0.5 + (bz - az) * t / steps);
      for (const [dx, dz] of [[0, 0], [1, 0], [0, 1]]) { const xx = x + dx, zz = z + dz; if (xx >= N || zz >= N) continue; const j = zz * N + xx; if (tile[j] === T.DEEP) tile[j] = T.SHALLOW; }
    }
  }
  // distance again for shading, but keep the reef shallows we carved
  computeDist();

  // tile heights → corner heights
  const tH = i => {
    const t = tile[i], x = i % N, z = (i / N) | 0;
    if (t === T.DEEP) return -1.6;
    if (t === T.SHALLOW) return -0.42 - Math.min(waterDist[i], 4) * 0.12;
    if (t === T.SAND) return 0.12;
    if (t === T.GRASS) return 0.2 + Math.min(0.45, Math.max(0, elev[i] - 0.1) * 0.55);
    if (t === T.HILL) return 0.62 + Math.max(0, elev[i] - 0.5) * 0.8 + nB(x * 0.3, z * 0.3) * 0.15;
    return 1.2 + Math.min(4.2, Math.max(0, elev[i] - 0.6) * 4.5) + nC(x * 0.35, z * 0.35) * 0.9;
  };
  const th = new Float32Array(NN); for (let i = 0; i < NN; i++) th[i] = tH(i);
  const corner = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    let ls = 0, L = 0, ws = 0, W = 0;
    for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
      const a = i + dx, b = j + dz;
      if (a < 0 || b < 0 || a >= N || b >= N) { ws += -1.6; W++; continue; }
      const k = b * N + a; if (isLand(tile[k])) { ls += th[k]; L++; } else { ws += th[k]; W++; }
    }
    const la = L ? ls / L : 0, wa = W ? ws / W : 0;
    corner[j * (N + 1) + i] = L === 4 ? la : L === 3 ? la - 0.04 : L === 2 ? 0.03 : L === 1 ? -0.22 : wa;
  }

  Object.assign(G, { tile, elev, island, corner, waterDist });
  G.explored = new Uint8Array(NN); G.occ = new Array(NN).fill(null); G.road = new Uint8Array(NN); G.bridge = new Uint8Array(NN);
  G.comp = new Int32Array(NN); G.compDirty = true;
  G.start = { x: Math.floor(home.x), z: Math.floor(home.z) };

  // resource spawns (also seeded, so a save only needs the seed for terrain)
  const spawns = [], used = new Uint8Array(NN);
  const sx = G.start.x, sz = G.start.z, far = (x, z) => Math.hypot(x - sx, z - sz);
  const nearMount = (x, z) => { for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const a = x + dx, b = z + dz; if (a >= 0 && b >= 0 && a < N && b < N && tile[b * N + a] === T.MOUNT) return true; } return false; };
  const add = (kind, x, z, v = 0) => { const i = z * N + x; if (used[i] || !walkTile(tile[i])) return false; used[i] = 1; spawns.push({ kind, x, z, v }); return true; };
  for (let z = 1; z < N - 1; z++) for (let x = 1; x < N - 1; x++) {
    const i = z * N + x, t = tile[i]; if (!walkTile(t) || far(x, z) < 4.5) continue;
    const b = isl[island[i]]?.biome || 'islet', f = nB(x * 0.11, z * 0.11), m = nearMount(x, z);
    if (t === T.HILL || m) {
      if (m && rand() < (b === 'highland' ? 0.22 : 0.14)) { add('ore', x, z); continue; }
      if (m && b === 'highland' && island[i] !== 0 && rand() < 0.07) { add('gold', x, z); continue; }
      if (rand() < 0.14) { add('rock', x, z); continue; }
      if (b === 'highland' && f > 0.5 && rand() < 0.3) add('tree', x, z, 0);
      continue;
    }
    if (b === 'tropical' || b === 'islet') {
      if (t === T.SAND && rand() < (b === 'islet' ? 0.2 : 0.09)) add('tree', x, z, 2);
      else if (t === T.GRASS && f > 0.45 && rand() < 0.4) add('tree', x, z, rand() < 0.6 ? 2 : 1);
      else if (t === T.GRASS && rand() < 0.05) add('bush', x, z);
      continue;
    }
    if (t !== T.GRASS) { if (rand() < 0.006) add('rock', x, z); continue; }
    if (b === 'meadow') {
      if (rand() < 0.07) add('bush', x, z); else if (f > 0.6 && rand() < 0.25) add('tree', x, z, 1); else if (rand() < 0.008) add('rock', x, z);
      continue;
    }
    if (f > 0.55 && rand() < 0.55) add('tree', x, z, b === 'highland' || rand() < 0.6 ? 0 : 1);
    else if (rand() < 0.025) add('tree', x, z, rand() < 0.5 ? 0 : 1);
    else if (f > 0.3 && f < 0.58 && rand() < 0.06) add('bush', x, z);
    else if (rand() < 0.012) add('bush', x, z);
    else if (rand() < 0.006) add('rock', x, z);
  }
  const ring = (kind, want, r0, r1, v = 0) => {
    let have = spawns.filter(s => s.kind === kind && far(s.x, s.z) <= r1 && island[s.z * N + s.x] === 0).length;
    for (let t = 0; t < 800 && have < want; t++) {
      const a = rr(0, 6.283), d = rr(r0, r1), x = Math.floor(sx + Math.cos(a) * d), z = Math.floor(sz + Math.sin(a) * d);
      if (x > 0 && z > 0 && x < N - 1 && z < N - 1 && tile[z * N + x] === T.GRASS && add(kind, x, z, kind === 'tree' ? (rand() < 0.6 ? 0 : 1) : 0)) have++;
    }
  };
  ring('bush', 12, 4, 10); ring('rock', 6, 6, 15); ring('tree', 30, 5, 14); ring('ore', 3, 10, 22); ring('bush', 30, 6, 20);
  G.spawns = spawns;

  // deer herds on bigger islands
  G.deerSpawns = [];
  for (let k = 0; k < isl.length; k++) {
    if (isl[k].biome === 'islet') continue;
    const n = Math.round(isl[k].r * (isl[k].biome === 'meadow' ? 0.9 : 0.5));
    for (let c = 0; c < n; c++) for (let t = 0; t < 30; t++) {
      const a = rr(0, 6.283), d = rr(0, isl[k].r * 0.8), x = Math.floor(isl[k].x + Math.cos(a) * d), z = Math.floor(isl[k].z + Math.sin(a) * d);
      if (x > 0 && z > 0 && x < N && z < N && tile[z * N + x] === T.GRASS && !used[z * N + x] && far(x, z) > 8) { G.deerSpawns.push({ x, z, island: k }); break; }
    }
  }
}
const walkTile = t => t >= T.SAND && t <= T.HILL;

// ───────────── fog of war
let fogChanged = false;
export const fogDirty = () => { const c = fogChanged; fogChanged = false; return c; };
export const onReveal = [];
export function reveal(cx, cz, r) {
  const N = G.N, r2 = r * r, x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(N - 1, Math.ceil(cx + r)), z0 = Math.max(0, Math.floor(cz - r)), z1 = Math.min(N - 1, Math.ceil(cz + r));
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const dx = x + 0.5 - cx, dz = z + 0.5 - cz; if (dx * dx + dz * dz > r2) continue;
    const i = z * N + x; if (G.explored[i]) continue;
    G.explored[i] = 1; fogChanged = true;
    for (const f of onReveal) f(i);
  }
}

// ───────────── connectivity (component labels, so we never search for unreachable goals)
export function compOf(i) {
  if (G.compDirty) {
    const N = G.N, NN = N * N, comp = G.comp; comp.fill(-1); let c = 0; const st = [];
    for (let s = 0; s < NN; s++) {
      if (comp[s] !== -1 || !walk(s)) continue;
      comp[s] = c; st.push(s);
      while (st.length) {
        const i = st.pop(), x = i % N, z = (i / N) | 0;
        for (const [dx, dz] of DIRS) {
          const a = x + dx, b = z + dz; if (a < 0 || b < 0 || a >= N || b >= N) continue;
          const j = b * N + a; if (comp[j] !== -1 || !walk(j)) continue;
          if (dx && dz && (!walk(z * N + a) || !walk(b * N + x))) continue;
          comp[j] = c; st.push(j);
        }
      }
      c++;
    }
    G.compDirty = false;
  }
  return G.comp[i];
}
// the component a villager standing on tile i belongs to (handles standing on a now-blocked tile)
export function compAt(i) {
  if (walk(i)) return compOf(i);
  const N = G.N, x = i % N, z = (i / N) | 0;
  for (const [dx, dz] of DIRS) { const a = x + dx, b = z + dz; if (inB(a, b) && walk(b * N + a)) return compOf(b * N + a); }
  return -2;
}

// ───────────── A*
class Heap {
  constructor() { this.i = []; this.f = []; }
  clear() { this.i.length = 0; this.f.length = 0; }
  get size() { return this.i.length; }
  push(i, f) { const I = this.i, F = this.f; let n = I.length; I.push(i); F.push(f); while (n > 0) { const p = (n - 1) >> 1; if (F[p] <= f) break; I[n] = I[p]; F[n] = F[p]; n = p; } I[n] = i; F[n] = f; }
  pop() { const I = this.i, F = this.f, top = I[0], li = I.pop(), lf = F.pop(), len = I.length;
    if (len) { let n = 0; for (;;) { let l = 2 * n + 1; if (l >= len) break; const r = l + 1; if (r < len && F[r] < F[l]) l = r; if (F[l] >= lf) break; I[n] = I[l]; F[n] = F[l]; n = l; } I[n] = li; F[n] = lf; }
    return top; }
}
export const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
const heap = new Heap();
let gS, came, seenS, closedS, stamp = 0;
export function initPathing() { const NN = G.N * G.N; gS = new Float32Array(NN); came = new Int32Array(NN); seenS = new Uint32Array(NN); closedS = new Uint32Array(NN); }
const stepCost = j => G.road[j] === 2 ? 0.48 : G.road[j] === 1 ? 0.62 : G.bridge[j] ? 0.72 : 1;

export function findPath(start, goals, hx, hz) {
  if (goals.has(start)) return [start];
  const sc = compAt(start); let ok = false;
  for (const g of goals) if (compOf(g) === sc) { ok = true; break; }
  if (!ok) return null;
  const N = G.N; stamp++; heap.clear();
  const heur = (x, z) => { const dx = Math.abs(x - hx), dz = Math.abs(z - hz); return Math.max(0, Math.max(dx, dz) + 0.414 * Math.min(dx, dz) - 1.5) * 0.6; };
  seenS[start] = stamp; gS[start] = 0; heap.push(start, 0);
  let iter = 0;
  while (heap.size && iter++ < 40000) {
    const i = heap.pop(); if (closedS[i] === stamp) continue; closedS[i] = stamp;
    if (goals.has(i)) { const p = [i]; let c = i; while (c !== start) { c = came[c]; p.push(c); } return p.reverse(); }
    const x = i % N, z = (i / N) | 0;
    for (const [dx, dz, c] of DIRS) {
      const a = x + dx, b = z + dz; if (a < 0 || b < 0 || a >= N || b >= N) continue;
      const j = b * N + a; if (closedS[j] === stamp || !walk(j)) continue;
      if (dx && dz && (!walk(z * N + a) || !walk(b * N + x))) continue;
      const g = gS[i] + c * stepCost(j);
      if (seenS[j] !== stamp || g < gS[j]) { seenS[j] = stamp; gS[j] = g; came[j] = i; heap.push(j, g + heur(a, b)); }
    }
  }
  return null;
}
// Walkable tiles from which an entity can be worked on.
export function goalsFor(e) {
  const s = new Set(), N = G.N;
  if (e.passable) { for (let j = e.z; j < e.z + e.h; j++) for (let i = e.x; i < e.x + e.w; i++) { const k = j * N + i; if (walk(k)) s.add(k); } return s; }
  for (let j = e.z - 1; j <= e.z + e.h; j++) for (let i = e.x - 1; i <= e.x + e.w; i++) {
    if (i >= e.x && i < e.x + e.w && j >= e.z && j < e.z + e.h) continue;
    if (!inB(i, j)) continue; const k = j * N + i; if (walk(k)) s.add(k);
  }
  return s;
}
