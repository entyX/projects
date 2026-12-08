// Simulation: villagers, economy, buildings, time, society, events, trade, saving.
import { G } from './state.js';
import * as D from './data.js';
import { T, idx, inB, tw, wt, walk, groundY, reveal, compAt, compOf, findPath, goalsFor, isLand, generateWorld, initPathing, onReveal } from './world.js';
import * as X from './gfx.js';
import { toast, chronicle, openEvent } from './ui.js';

const rnd = () => G.rand(), rr = (a, b) => a + rnd() * (b - a), pick = a => a[(rnd() * a.length) | 0];
const hsh = (x, z, k = 0) => { let h = (x * 374761393 + z * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ───────────── time & helpers
export const hour = () => G.time % 24;
export const dayNum = () => Math.floor(G.time / 24) + 1;
export const season = () => Math.floor((dayNum() - 1) / D.SEASON_DAYS) % 4;
export const year = () => Math.floor((dayNum() - 1) / (D.SEASON_DAYS * 4)) + 1;
export const isWorkTime = () => { const h = hour(), c = D.HOURS[G.hours]; return h >= c.wake && h < c.sleep; };
export const isFestival = () => G.laws.has('festivals') && dayNum() % 5 === 0;
export const has = t => !t || G.techs.has(t);
export const trad = id => G.traditions.includes(id);
export const bonus = k => (G.bonus[k] && G.bonus[k].until > G.time) ? G.bonus[k].mult : 1;
const center = e => ({ x: tw(e.x + (e.w - 1) / 2), z: tw(e.z + (e.h - 1) / 2) });
export const centerOf = center;

// ───────────── inventory
export function storageCap() { let s = 0; for (const b of G.buildings) if (b.built) s += D.BLD[b.type].levels[b.level].storage || 0; return s; }
export const foodTotal = () => D.FOODS.reduce((s, k) => s + (G.inv[k] || 0), 0);
export function addItem(k, n) {
  if (k === 'knowledge') { G.knowledge += n; return; }
  if (k === 'culture') { addCulture(n); return; }
  const cap = k === 'coins' ? 1e9 : storageCap();
  G.inv[k] = Math.max(0, Math.min(Math.max(cap, G.inv[k] || 0), (G.inv[k] || 0) + n));
}
export const afford = c => Object.entries(c || {}).every(([k, v]) => (G.inv[k] || 0) >= v);
export const pay = (c, m = 1) => { for (const [k, v] of Object.entries(c || {})) G.inv[k] = (G.inv[k] || 0) - Math.round(v * m); };
export function addCulture(n) {
  n *= (D.GOVS[G.gov].culture || 1) * (has('philosophy') ? 1.5 : 1);
  G.culture += n; G.cultureTotal += n;
  const next = D.TRADITIONS[G.traditions.length];
  if (next && G.pendingTradition < 0 && G.cultureTotal >= next.at) { G.pendingTradition = G.traditions.length; toast('Your culture has grown: choose a new tradition', 'culture'); }
}
const knowMult = () => (D.GOVS[G.gov].know || 1) * (trad('lore') ? 1.15 : 1) * (trad('scholars') ? 1.25 : 1);
export function addMod(name, mood, hours) { G.mods = G.mods.filter(m => m.name !== name); G.mods.push({ name, mood, until: G.time + hours }); }

// ───────────── multipliers
const skillLvl = (v, job = v.job) => Math.min(5, Math.floor(Math.sqrt((v.xp[job] || 0) / 60)));
export { skillLvl };
function workMult(v, kind) {
  let m = (D.TRAITS[v.trait].work || 1) * (0.72 + v.mood / 100 * 0.56) * (1 + skillLvl(v) * 0.08);
  if (v.energy < 20) m *= 0.7;
  if (v.age >= 60) m *= 0.75;
  if (v.tool > 0) m *= 1.4;
  m *= D.GOVS[G.gov].work || 1;
  if (trad('golden')) m *= 1.1;
  if (G.techs.has('toolmaking') && ['wood', 'quarry', 'mine', 'gather', 'hunt'].includes(kind)) m *= 1.15;
  if (kind === 'workshop') { if (trad('craft')) m *= 1.15; if (G.laws.has('guilds')) m *= 1.2; }
  if (['gather', 'farm', 'fish'].includes(kind) && trad('harvest')) m *= 1.15;
  if (kind === 'fish' && trad('seafarers')) m *= 1.25;
  if ((kind === 'quarry' || kind === 'mine') && trad('stonewrights')) m *= 1.2;
  if (kind === 'wood' && G.laws.has('stewardship')) m *= 0.85;
  if (kind === 'build' && G.laws.has('corvee')) m *= 1.4;
  return m * bonus(kind);
}
const carryCap = v => 6 + (D.TRAITS[v.trait].carry || 0);

// ───────────── nodes
const NODE_AMT = { tree: 15, rock: 40, ore: 30, gold: 20, bush: 12 };
export function addNode(s, grow = false) {
  const i = idx(s.x, s.z); if (!inB(s.x, s.z) || G.occ[i] || G.road[i]) return null;
  const k = s.kind, h = hsh(s.x, s.z, 1);
  const n = { id: G.nextId++, cls: 'node', kind: k, v: s.v || 0, x: s.x, z: s.z, w: 1, h: 1, amount: s.amount ?? NODE_AMT[k], max: NODE_AMT[k], workers: 0,
    cap: k === 'tree' || k === 'bush' ? 1 : 2, dead: false, shake: 0, grow: s.grow ?? (grow ? 0 : 1), y: 0,
    scale: k === 'tree' ? 0.82 + h * 0.5 : 0.8 + h * 0.4, rot: hsh(s.x, s.z, 2) * 6.28, ox: (hsh(s.x, s.z, 3) - 0.5) * 0.25, oz: (hsh(s.x, s.z, 4) - 0.5) * 0.25 };
  G.occ[i] = n; G.nodes.push(n); X.nodeVisualAdd(n); G.compDirty = true;
  if (n.grow < 1) animNodes.add(n);
  return n;
}
export const animNodes = new Set();
export function removeNode(n) {
  n.dead = true; X.nodeVisualRemove(n); G.occ[idx(n.x, n.z)] = null;
  const k = G.nodes.indexOf(n); if (k >= 0) { G.nodes[k] = G.nodes[G.nodes.length - 1]; G.nodes.pop(); }
  animNodes.delete(n); G.compDirty = true; unselect(n);
}
export function tickNodeAnims(dt) {
  for (const n of animNodes) {
    if (n.shake > 0) n.shake = Math.max(0, n.shake - dt);
    X.nodeVisualUpdate(n);
    if (n.shake <= 0 && n.grow >= 1) animNodes.delete(n);
  }
}

// ───────────── buildings
export function canPlace(type, x, z) {
  const d = D.BLD[type], N = G.N;
  if (d.unique && G.buildings.some(b => b.type === type)) return 'Only one allowed';
  let lo = 9, hi = -9;
  for (let j = z; j < z + d.h; j++) for (let i = x; i < x + d.w; i++) {
    if (!inB(i, j)) return 'Out of bounds';
    const k = j * N + i, t = G.tile[k];
    if (!G.explored[k]) return 'Unexplored';
    if (t < T.SAND || t > T.HILL) return t === T.MOUNT ? 'Too steep' : 'Must be on land';
    if (G.occ[k]) return 'Something is in the way';
    if (G.road[k]) return 'A path is in the way';
  }
  for (let j = z; j <= z + d.h; j++) for (let i = x; i <= x + d.w; i++) { const c = G.corner[j * (N + 1) + i]; lo = Math.min(lo, c); hi = Math.max(hi, c); }
  if (hi - lo > 0.75) return 'Too steep';
  if (d.coastal) {
    let wet = false;
    for (let j = z - 1; j <= z + d.h && !wet; j++) for (let i = x - 1; i <= x + d.w; i++) if (inB(i, j) && G.tile[j * N + i] <= T.SHALLOW) { wet = true; break; }
    if (!wet) return 'Must touch water';
  }
  return '';
}
function flatten(x, z, w, h) {
  const N = G.N; let s = 0, c = 0;
  for (let j = z; j <= z + h; j++) for (let i = x; i <= x + w; i++) { s += G.corner[j * (N + 1) + i]; c++; }
  const avg = Math.max(0.1, s / c);
  for (let j = z; j <= z + h; j++) for (let i = x; i <= x + w; i++) G.corner[j * (N + 1) + i] = avg;
  X.updateTerrain(x - 1, z - 1, x + w, z + h);
  for (let j = z - 1; j <= z + h; j++) for (let i = x - 1; i <= x + w; i++) { if (!inB(i, j)) continue; const e = G.occ[j * N + i]; if (e && e.cls === 'node') X.nodeVisualUpdate(e); }
  return avg;
}
export function coastRot(x, z, w, h) {
  // face the side with the most water
  const N = G.N, score = [0, 0, 0, 0];
  for (let j = z - 2; j <= z + h + 1; j++) for (let i = x - 2; i <= x + w + 1; i++) {
    if (!inB(i, j) || G.tile[j * N + i] > T.SHALLOW) continue;
    const dx = i - (x + (w - 1) / 2), dz = j - (z + (h - 1) / 2);
    if (dz > 0) score[0] += dz; if (dx > 0) score[1] += dx; if (dz < 0) score[2] -= dz; if (dx < 0) score[3] -= dx;
  }
  const best = score.indexOf(Math.max(...score));
  return [0, 1, 2, 3][best];
}
export function placeBuilding(type, x, z, o = {}) {
  const d = D.BLD[type];
  const y = flatten(x, z, d.w, d.h);
  const b = { id: G.nextId++, cls: 'bld', type, x, z, w: d.w, h: d.h, rot: o.rot || 0, level: o.level || 0, built: !!o.built, progress: o.built ? 1 : (o.progress || 0),
    upgrading: !!o.upgrading, upProgress: o.upProgress || 0, builders: 0, jobbers: [], passable: !!d.passable, residents: [], crop: o.crop || 0, y, dead: false, bounce: 0, stocked: 0 };
  // coastal buildings face the water; 1×1 rot maps directly, 2×2 too
  if (d.coastal && o.rot === undefined) b.rot = coastRot(x, z, d.w, d.h);
  for (let j = z; j < z + d.h; j++) for (let i = x; i < x + d.w; i++) G.occ[idx(i, j)] = b;
  G.buildings.push(b); X.buildingVisual(b); G.compDirty = true; G.auraDirty = true;
  if (b.built) onBuilt(b, false);
  return b;
}
const fmtCost = c => Object.entries(c).map(([k, v]) => `${v} ${D.ITEMS[k]?.name.toLowerCase() || k}`).join(', ');
export { fmtCost };
function onBuilt(b, announce) {
  const d = D.BLD[b.type], c = center(b);
  b.built = true; b.progress = 1; b.body.scale.y = 1; X.setScaffold(b, b.upgrading);
  reveal(c.x + G.H, c.z + G.H, d.levels[b.level].reveal || 7);
  if (b.type === 'farm') X.farmCrops(b);
  if (b.type === 'house') assignHomes();
  if (d.job) fillWorkplaces();
  G.auraDirty = true;
  if (announce) {
    b.bounce = 1; G.stats.built++;
    toast(`${d.levels[b.level].name} built`, 'good');
    if (G.buildings.filter(o => o.type === b.type && o.built).length === 1 && b.type !== 'house') chronicle(`The first ${d.levels[b.level].name.toLowerCase()} was raised.`);
  }
}
export function startUpgrade(b) {
  const d = D.BLD[b.type], nx = d.levels[b.level + 1];
  if (!nx || b.upgrading || !b.built) return 'No upgrade';
  if (!has(nx.tech)) return `Needs ${D.TECHS[nx.tech].name}`;
  if (!afford(nx.cost)) return 'Not enough resources';
  pay(nx.cost); b.upgrading = true; b.upProgress = 0; X.setScaffold(b, true);
  if (!G.villagers.some(v => v.job === 'builder')) toast('Assign a builder to carry out the upgrade', 'warn');
  return '';
}
function finishUpgrade(b) {
  const d = D.BLD[b.type];
  b.level++; b.upgrading = false; b.upProgress = 0; X.buildingVisual(b); b.bounce = 1;
  if (b.type === 'farm') { b.crops && X.removeBuildingVisual({ crops: b.crops }); b.crops = null; X.farmCrops(b); }
  if (b.type === 'house') assignHomes();
  if (d.job) fillWorkplaces();
  G.auraDirty = true;
  toast(`Upgraded to ${d.levels[b.level].name}`, 'good');
  if (b.type === 'center') chronicle(`The camp grew into a ${d.levels[b.level].name}.`);
}
export function demolish(b) {
  if (b.type === 'center') return;
  const d = D.BLD[b.type];
  pay(d.levels[0].cost, b.built ? -0.5 : -1);
  b.dead = true; X.removeBuildingVisual(b);
  for (let j = b.z; j < b.z + b.h; j++) for (let i = b.x; i < b.x + b.w; i++) G.occ[idx(i, j)] = null;
  G.buildings.splice(G.buildings.indexOf(b), 1);
  for (const v of [...b.residents]) { v.home = null; if (v.state === 'sleeping' && v.target === b) decide(v); }
  for (const v of [...b.jobbers]) { v.workplace = null; if (v.target === b) decide(v); }
  b.residents.length = 0; b.jobbers.length = 0;
  G.compDirty = true; G.auraDirty = true; assignHomes(); fillWorkplaces(); unselect(b);
  toast(`${d.levels[b.level].name} demolished`);
}
export const beds = () => G.buildings.reduce((s, b) => s + (b.type === 'house' && b.built ? D.BLD.house.levels[b.level].beds : 0), 0);
export const builtCount = t => G.buildings.filter(b => b.type === t && b.built).length;
export function assignHomes() {
  for (const v of G.villagers) if (!v.home) {
    let best = null, bd = 1e9;
    for (const b of G.buildings) if (b.type === 'house' && b.built && b.residents.length < D.BLD.house.levels[b.level].beds) { const c = center(b), d = Math.hypot(c.x - v.x, c.z - v.z); if (d < bd) { bd = d; best = b; } }
    if (best) { best.residents.push(v); v.home = best; }
  }
}
export const slots = b => b.built ? (D.BLD[b.type].levels[b.level].slots || 0) : 0;
function fillWorkplaces() {
  for (const v of G.villagers) if (!v.child && D.JOBS[v.job].bld && !v.workplace) attachWorkplace(v);
}
function attachWorkplace(v) {
  const type = D.JOBS[v.job].bld; let best = null, bd = 1e9;
  for (const b of G.buildings) if (b.type === type && b.built && b.jobbers.length < slots(b)) { const c = center(b), d = Math.hypot(c.x - v.x, c.z - v.z); if (d < bd) { bd = d; best = b; } }
  if (best) { best.jobbers.push(v); v.workplace = best; return true; }
  return false;
}
export function jobCapacity(job) {
  const J = D.JOBS[job]; if (!J.bld) return Infinity;
  return G.buildings.reduce((s, b) => s + (b.type === J.bld ? slots(b) : 0), 0);
}
export function jobUnlocked(job) {
  const J = D.JOBS[job]; if (J.tech && !has(J.tech)) return false;
  if (J.bld) return has(D.BLD[J.bld].tech);
  return true;
}
export function setJob(v, job) {
  if (v.child || v.job === job) return true;
  if (D.JOBS[job].bld && G.villagers.filter(o => o.job === job).length >= jobCapacity(job)) return false;
  if (v.workplace) { const w = v.workplace.jobbers; w.splice(w.indexOf(v), 1); v.workplace = null; }
  v.job = job; v.forced = null; X.villagerColor(v);
  if (D.JOBS[job].bld) attachWorkplace(v);
  if (v.state !== 'sleeping' && v.task !== 'sleep') decide(v);
  return true;
}

// ───────────── tiles: paths, roads, bridges
export function canTile(kind, x, z) {
  if (!inB(x, z)) return 'Out of bounds';
  const i = idx(x, z), t = G.tile[i];
  if (!G.explored[i]) return 'Unexplored';
  if (kind === 'bridge') { if (t !== T.SHALLOW) return 'Bridges need shallow water'; if (G.bridge[i]) return 'Already a bridge'; return ''; }
  if (t < T.SAND || t > T.HILL) return 'Must be on land';
  if (G.occ[i]) return 'Something is in the way';
  if (kind === 'path' && G.road[i]) return 'Already paved';
  if (kind === 'road' && G.road[i] === 2) return 'Already a road';
  return '';
}
export function placeTile(kind, x, z) {
  const i = idx(x, z);
  if (kind === 'bridge') { G.bridge[i] = 1; X.bridgeAdd(i); G.compDirty = true; return; }
  G.road[i] = kind === 'road' ? 2 : 1; X.repaintTile(i);
}
export function removeTile(i) {
  if (G.bridge[i]) { G.bridge[i] = 0; X.bridgeRemove(i); G.compDirty = true; pay(D.TILES.bridge.cost, -0.5); return true; }
  if (G.road[i]) { pay(D.TILES[G.road[i] === 2 ? 'road' : 'path'].cost, -0.5); G.road[i] = 0; X.repaintTile(i); return true; }
  return false;
}

// ───────────── villagers
export function addVillager(x, z, o = {}) {
  const age = o.age ?? rr(18, 34);
  const v = { id: G.nextId++, cls: 'vil', name: o.name || D.NAMES[G.nameI++ % D.NAMES.length], look: o.look ?? ((rnd() * 256) | 0), trait: o.trait || pick(Object.keys(D.TRAITS)),
    x, z, ti: idx(wt(x), wt(z)), yaw: 0, face: rnd() * 6, anim: rnd() * 6, age, child: age < 12, job: 'idle', workplace: null, home: null,
    energy: o.energy ?? rr(70, 95), full: o.full ?? rr(65, 90), health: o.health ?? 100, mood: o.mood ?? 60, moodParts: [], sick: !!o.sick, cold: false, tool: o.tool || 0,
    xp: o.xp || {}, ate: o.ate || {}, lowMood: 0, state: 'wait', task: 'none', timer: rnd() * 1.5, path: null, wps: null, pathI: 0, target: null, reserved: false,
    after: null, carry: o.carry || { type: null, amt: 0 }, cool: 0, visible: true, lying: false, revT: 0, workT: 0, born: o.born ?? G.time, forced: null, thought: '' };
  X.villagerVisualAdd(v); G.villagers.push(v);
  return v;
}
function release(v) {
  const t = v.target;
  if (v.prey && v.prey.hunted === v) v.prey.hunted = null;
  v.prey = null;
  if (v.reserved && t) { if (t.cls === 'node') t.workers = Math.max(0, t.workers - 1); else if (t.cls === 'bld') t.builders = Math.max(0, t.builders - 1); else if (t.cls === 'deer' && t.hunted === v) t.hunted = null; }
  v.reserved = false;
}
function goTo(v, e, after, goals) {
  G.pathBudget--;
  goals = goals || goalsFor(e);
  const c = center(e), start = v.ti, path = findPath(start, goals, c.x + G.H - 0.5, c.z + G.H - 0.5);
  if (!path) return false;
  const N = G.N, last = path.length - 1;
  v.path = path; v.pathI = 1; v.target = e; v.after = after; v.state = 'walk';
  const jx = ((v.id * 37) % 10 - 5) * 0.035, jz = ((v.id * 53) % 10 - 5) * 0.035;
  v.wps = path.map((k, n) => ({ x: tw(k % N) + (n === last ? 0 : jx), z: tw((k / N) | 0) + (n === last ? 0 : jz) }));
  const L = v.wps[last];
  if (e.cls && !e.passable) { const dx = c.x - L.x, dz = c.z - L.z, d = Math.hypot(dx, dz) || 1, off = Math.max(0, Math.min(0.32, d - (e.w > 1 ? e.w * 0.5 : 0.3))); L.x += dx / d * off; L.z += dz / d * off; }
  else { L.x += rr(-0.3, 0.3); L.z += rr(-0.3, 0.3); }
  if (path.length === 1) v.wps.push(L);
  return true;
}
export function nearestDrop(v) {
  let best = null, bd = 1e9; const vc = compAt(v.ti);
  for (const b of G.buildings) if (b.built && D.BLD[b.type].drop) {
    const c = center(b), d = Math.hypot(c.x - v.x, c.z - v.z) + (reachable(b, vc) ? 0 : 1e5);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
function reachable(e, comp) { for (const g of goalsFor(e)) if (compOf(g) === comp) return true; return false; }
export function decide(v) {
  release(v);
  v.visible = true; v.lying = false; v.path = null; v.state = 'wait'; v.timer = 0.3; v.task = 'none';
  if (G.pathBudget <= 0) { v.timer = 0.1 + rnd() * 0.2; return; }
  const work = isWorkTime();
  if (!work || v.energy < 8 || (v.sick && v.health < 70)) { if (goSleep(v)) return; }
  if (v.full < 40 && foodTotal() >= 1) { const d = nearestDrop(v); if (d && goTo(v, d, 'eat')) { v.task = 'eat'; return; } }
  if (v.carry.amt > 0) { const d = nearestDrop(v); if (d && goTo(v, d, 'drop')) { v.task = 'drop'; return; } }
  if (isFestival() || (G.bonus.rest && G.bonus.rest.until > G.time)) { if (goCelebrate(v)) return; }
  if (v.child) {
    if (G.laws.has('schooling')) { const s = G.buildings.find(b => b.type === 'school' && b.built); if (s && goTo(v, s, 'study')) { v.task = 'study'; return; } }
    goWander(v); return;
  }
  if (v.job !== 'idle' && goWork(v)) return;
  goWander(v);
}
function goSleep(v) {
  if (!v.home) assignHomes();
  const dest = v.home || G.center;
  if (dest && goTo(v, dest, 'sleep')) { v.task = 'sleep'; return true; }
  return false;
}
function goCelebrate(v) {
  const c = G.center; if (!c) return false;
  for (let t = 0; t < 4; t++) { const x = c.x + Math.floor(rr(-3, 5)), z = c.z + Math.floor(rr(-3, 5)); if (!inB(x, z) || !walk(idx(x, z))) continue;
    if (goTo(v, { x, z, w: 1, h: 1, passable: true }, 'celebrate', new Set([idx(x, z)]))) { v.task = 'celebrate'; return true; } }
  return false;
}
function nearestList(list, v, n = 4) {
  const out = [];
  for (const e of list) { const c = e.cls === 'deer' ? e : center(e), d = (c.x - v.x) ** 2 + (c.z - v.z) ** 2;
    if (out.length < n) { out.push([d, e]); out.sort((a, b) => a[0] - b[0]); } else if (d < out[n - 1][0]) { out[n - 1] = [d, e]; out.sort((a, b) => a[0] - b[0]); } }
  return out.map(a => a[1]);
}
function equipTool(v) { if (v.tool <= 0 && (G.inv.tools || 0) >= 1) { G.inv.tools--; v.tool = 1; } }
function goWork(v) {
  const J = D.JOBS[v.job], vc = compAt(v.ti);
  if (v.job === 'builder') {
    const sites = G.buildings.filter(b => (!b.built || b.upgrading) && (b.builders < 4 || b === v.forced));
    const cands = nearestList(sites, v, 3); if (v.forced && sites.includes(v.forced)) cands.unshift(v.forced);
    for (const b of cands) if (goTo(v, b, 'build')) { b.builders++; v.reserved = true; v.task = 'build'; equipTool(v); return true; }
    return false;
  }
  if (J.node) {
    const list = G.nodes.filter(n => J.node.includes(n.kind) && G.explored[n.z * G.N + n.x] && (n.kind !== 'bush' || n.amount >= 1) && n.workers < n.cap);
    const cands = nearestList(list, v, 4);
    if (v.forced && !v.forced.dead && J.node.includes(v.forced.kind)) cands.unshift(v.forced);
    for (const n of cands) if (goTo(v, n, 'work')) { n.workers++; v.reserved = true; v.task = 'work'; equipTool(v); return true; }
    return false;
  }
  if (J.deer) {
    const list = G.deer.filter(d => !d.hunted && G.explored[d.ti]);
    for (const d of nearestList(list, v, 3)) {
      const x = wt(d.x), z = wt(d.z), goals = goalsFor({ x, z, w: 1, h: 1 }); if (walk(idx(x, z))) goals.add(idx(x, z));
      if (goTo(v, { x, z, w: 1, h: 1, passable: true }, 'hunt', goals)) { d.hunted = v; v.prey = d; v.task = 'hunt'; equipTool(v); return true; }
    }
    return false;
  }
  if (J.bld) {
    if (!v.workplace && !attachWorkplace(v)) { v.thought = 'No free workplace'; return false; }
    const b = v.workplace;
    if (b.type === 'farm' && season() === 3) { v.thought = 'Nothing grows in winter'; return false; }
    if (goTo(v, b, 'work')) { v.task = 'work'; equipTool(v); return true; }
  }
  return false;
}
function goWander(v) {
  v.task = 'wander';
  const base = v.home && v.child ? v.home : G.center;
  if (base) for (let t = 0; t < 4; t++) {
    const x = base.x + Math.floor(rr(-3, 5)), z = base.z + Math.floor(rr(-3, 5));
    if (!inB(x, z) || !walk(idx(x, z))) continue;
    if (goTo(v, { x, z, w: 1, h: 1, passable: true }, 'wander', new Set([idx(x, z)]))) return true;
  }
  v.state = 'wait'; v.timer = 1.5; return false;
}
function eatNow(v) {
  const target = G.rations === 'meager' ? 70 : 82, mult = D.RATIONS[G.rations].mult;
  let guard = 0;
  while (v.full < target && guard++ < 8) {
    const avail = D.FOODS.filter(k => (G.inv[k] || 0) >= 1); if (!avail.length) break;
    avail.sort((a, b) => (v.ate[a] || -99) - (v.ate[b] || -99));
    const k = avail[0]; G.inv[k]--; v.full = Math.min(100, v.full + D.ITEMS[k].nut * mult); v.ate[k] = G.time;
  }
}
function arrive(v) {
  const t = v.target, a = v.after; v.path = null;
  switch (a) {
    case 'work': case 'build': case 'study':
      if (!t || t.dead || (a === 'build' && t.built && !t.upgrading)) { decide(v); return; }
      v.state = a === 'build' ? 'building' : 'working'; v.workT = 0; break;
    case 'hunt': { const d = v.prey; if (!d || d.dead) { decide(v); return; } v.state = 'working'; v.workT = 0; break; }
    case 'drop': if (t.dead) { decide(v); return; } addItem(v.carry.type, v.carry.amt); v.carry = { type: null, amt: 0 }; if (v.full < 60) eatNow(v); decide(v); break;
    case 'eat': if (!t.dead) eatNow(v); decide(v); break;
    case 'sleep': if (t.dead) { decide(v); return; } v.state = 'sleeping'; if (t.type === 'house') v.visible = false; else v.lying = true; break;
    case 'celebrate': v.state = 'celebrate'; v.timer = rr(3, 7); break;
    case 'wander': v.state = 'wait'; v.timer = rr(1.5, 4); break;
    case 'hold': v.state = 'wait'; v.timer = 10; break;
    default: decide(v);
  }
}
const NODE_RATE = { tree: 1.1, rock: 1.6, ore: 2.2, gold: 3, bush: 0.8 };
const NODE_KIND = { tree: 'wood', rock: 'quarry', ore: 'mine', gold: 'mine', bush: 'gather' };
const NODE_YIELD = { tree: 'wood', rock: 'stone', ore: 'ore', gold: 'gold', bush: 'berries' };
export { NODE_YIELD };
export function die(v, why) {
  v.dead = true; release(v);
  if (v.home) { const r = v.home.residents; r.splice(r.indexOf(v), 1); }
  if (v.workplace) { const r = v.workplace.jobbers; r.splice(r.indexOf(v), 1); }
  X.villagerVisualRemove(v); G.villagers.splice(G.villagers.indexOf(v), 1); unselect(v);
  if (why) { toast(`${v.name} ${why}`, 'bad'); chronicle(`${v.name} ${why}, aged ${Math.floor(v.age)}.`); G.stats.deaths++; addMod('Mourning', -6, 30); }
  if (!G.villagers.length) G.over = true;
}
function unselect(e) { const k = G.sel.indexOf(e); if (k >= 0) { G.sel.splice(k, 1); G.selChanged = true; } }

function tickVillager(v, dt, hd) {
  // needs
  const busy = v.state === 'working' || v.state === 'building';
  if (v.state === 'sleeping') { const t = v.target, inHouse = t && t.type === 'house'; v.energy = Math.min(100, v.energy + (inHouse ? [15, 17, 20][t.level] : 9) * hd); }
  else v.energy = Math.max(0, v.energy - (busy ? 6.4 : 4.4) * hd);
  v.full = Math.max(0, v.full - 85 / 24 * hd * (D.TRAITS[v.trait].hunger || 1) * (v.child ? 0.7 : 1));
  let dh = 0;
  if (v.full <= 0) dh -= 4;
  if (v.sick) dh -= 4 * (G.laws.has('healthcare') ? 0.6 : 1) * (D.TRAITS[v.trait].hardy ? 0.5 : 1);
  if (v.cold) dh -= 1.5;
  if (v.full > 30 && !v.sick) dh += 2 + (G.rations === 'generous' ? 1 : 0) + (G.laws.has('healthcare') ? 1.5 : 0);
  v.health = Math.min(100, v.health + dh * hd);
  if (v.health <= 0) { die(v, v.full <= 0 ? 'starved to death' : v.sick ? 'died of fever' : 'died'); return; }
  if (v.tool > 0 && busy) v.tool -= hd / 45;
  // reveal fog around them
  v.revT -= dt; if (v.revT <= 0) { v.revT = 0.6; reveal(v.x + G.H, v.z + G.H, 5.5); }
  // interrupts
  v.cool -= dt;
  if (v.state !== 'sleeping' && v.cool <= 0) {
    const work = isWorkTime(), fest = isFestival();
    if ((!work && v.task !== 'sleep') || (v.energy < 5 && v.task !== 'sleep') || (v.full < 20 && foodTotal() >= 1 && v.task !== 'eat' && v.task !== 'drop')
      || (fest && work && (v.task === 'work' || v.task === 'build' || v.task === 'hunt'))) { v.cool = 1.5; decide(v); return; }
  }
  if (v.state !== 'sleeping') v.anim += dt;
  switch (v.state) {
    case 'walk': {
      const i = v.ti, rf = G.road[i] === 2 ? D.TILES.road.speed : G.road[i] === 1 ? D.TILES.path.speed : G.bridge[i] ? D.TILES.bridge.speed : 1;
      let step = 1.5 * rf * (D.TRAITS[v.trait].speed || 1) * (v.energy < 20 ? 0.8 : 1) * (v.child ? 0.85 : v.age > 60 ? 0.85 : 1) * dt;
      while (step > 0 && v.pathI < v.wps.length) {
        const w = v.wps[v.pathI], dx = w.x - v.x, dz = w.z - v.z, d = Math.hypot(dx, dz);
        if (d > 1e-4) v.face = Math.atan2(dx, dz);
        if (d <= step) { v.x = w.x; v.z = w.z; step -= d; v.pathI++; } else { v.x += dx / d * step; v.z += dz / d * step; step = 0; }
      }
      v.ti = idx(Math.min(G.N - 1, Math.max(0, wt(v.x))), Math.min(G.N - 1, Math.max(0, wt(v.z))));
      if (v.pathI >= v.wps.length) arrive(v);
      break;
    }
    case 'working': workTick(v, dt, hd); break;
    case 'building': {
      const b = v.target; if (!b || b.dead || (b.built && !b.upgrading)) { decide(v); break; }
      const c = center(b); v.face = Math.atan2(c.x - v.x, c.z - v.z);
      const m = workMult(v, 'build'); v.xp.builder = (v.xp.builder || 0) + dt;
      if (!b.built) { b.progress += dt / D.BLD[b.type].levels[0].work * m; b.body.scale.y = Math.max(0.03, Math.min(1, b.progress)); if (b.progress >= 1) { onBuilt(b, true); decide(v); } }
      else { b.upProgress += dt / D.BLD[b.type].levels[b.level + 1].work * m; if (b.upProgress >= 1) { finishUpgrade(b); decide(v); } }
      break;
    }
    case 'sleeping':
      if (isWorkTime() && v.energy >= 40 && !(v.sick && v.health < 70)) decide(v);
      break;
    case 'celebrate': case 'wait':
      v.timer -= dt; if (v.timer <= 0) decide(v);
      break;
  }
}
function workTick(v, dt, hd) {
  const t = v.target;
  if (v.task === 'hunt') {
    const d = v.prey; if (!d || d.dead) { decide(v); return; }
    v.face = Math.atan2(d.x - v.x, d.z - v.z);
    v.workT += dt * workMult(v, 'hunt');
    if (v.workT >= 1.8) { removeDeer(d); v.prey = null; v.carry = { type: 'meat', amt: 6 + (D.TRAITS[v.trait].carry || 0) }; v.xp.hunter = (v.xp.hunter || 0) + 12; decide(v); }
    return;
  }
  if (!t || t.dead) { decide(v); return; }
  const c = center(t); v.face = Math.atan2(c.x - v.x, c.z - v.z);
  if (v.task === 'study') { v.workT += dt; if (v.workT > 6) { v.workT = 0; addItem('knowledge', 0.5 * knowMult()); } return; }
  if (t.cls === 'node') {
    const rate = NODE_RATE[t.kind], m = workMult(v, NODE_KIND[t.kind]); v.workT += dt * m; v.xp[v.job] = (v.xp[v.job] || 0) + dt;
    while (v.workT >= rate && v.carry.amt < carryCap(v)) {
      v.workT -= rate; if (t.amount < 1) break; t.amount--; t.shake = 0.35; animNodes.add(t);
      v.carry.type = NODE_YIELD[t.kind]; v.carry.amt++;
    }
    if (t.kind !== 'bush' && t.amount < 1) removeNode(t);
    else if (t.kind === 'bush') X.nodeVisualUpdate(t);
    if (v.carry.amt >= carryCap(v) || t.dead || t.amount < 1) decide(v);
    return;
  }
  // workplaces
  const lv = D.BLD[t.type].levels[t.level];
  if (t.type === 'farm') {
    if (season() === 3) { decide(v); return; }
    const m = workMult(v, 'farm') * D.SEASONS[season()].grow * (G.weather.rain > 0.3 ? 1.3 : 1);
    t.crop += dt * m / 12; v.xp.farmer = (v.xp.farmer || 0) + dt;
    if (Math.random() < dt * 2) X.farmCrops(t);
    if (t.crop >= 1) { t.crop = 0; X.farmCrops(t); v.carry = { type: 'grain', amt: lv.yield }; decide(v); }
    return;
  }
  if (t.type === 'fishery') {
    v.workT += dt * workMult(v, 'fish'); v.xp.fisher = (v.xp.fisher || 0) + dt;
    if (v.workT >= lv.rate) { v.workT = 0; v.carry.type = 'fish'; v.carry.amt++; if (v.carry.amt >= carryCap(v) + 1) decide(v); }
    return;
  }
  if (t.type === 'healer') {
    v.workT += dt * workMult(v, 'workshop');
    if (v.workT >= lv.rate) { v.workT = 0;
      const p = G.villagers.filter(o => (o.sick || o.health < 90) && Math.hypot(o.x - c.x, o.z - c.z) < 16).sort((a, b) => a.health - b.health)[0];
      if (p) { p.health = Math.min(100, p.health + 25); if (p.sick && rnd() < 0.5) { p.sick = false; toast(`${p.name} was cured`, 'good'); } v.xp.healer = (v.xp.healer || 0) + 4; }
    }
    return;
  }
  const r = lv.recipe; if (!r) return;
  const m = workMult(v, 'workshop') * (v.job === 'scholar' ? (D.TRAITS[v.trait].research || 1) : v.job === 'priest' ? (D.TRAITS[v.trait].culture || 1) : 1);
  v.workT += dt * m;
  if (v.workT >= lv.rate) {
    if (r.in && !afford(r.in)) { v.workT = lv.rate; v.thought = `Waiting for ${Object.keys(r.in).map(k => D.ITEMS[k].name.toLowerCase()).join(' and ')}`; return; }
    v.workT = 0; v.thought = ''; v.xp[v.job] = (v.xp[v.job] || 0) + lv.rate;
    if (r.in) pay(r.in);
    if (t.type === 'tavern') t.stocked = G.time + 8;
    for (const [k, n] of Object.entries(r.out || {})) addItem(k, n * (k === 'knowledge' ? knowMult() : 1));
  }
}

// ───────────── player orders
const NODE_JOB = { tree: 'woodcutter', rock: 'quarrier', ore: 'miner', gold: 'miner', bush: 'gatherer' };
function switchJob(v, job) {
  if (v.job === job) return true;
  if (!jobUnlocked(job)) { toast(`${D.JOBS[job].name}s need ${D.JOBS[job].tech ? D.TECHS[D.JOBS[job].tech].name : 'a workplace'}`, 'warn'); return false; }
  if (v.workplace) { const w = v.workplace.jobbers; w.splice(w.indexOf(v), 1); v.workplace = null; }
  v.job = job; X.villagerColor(v); return true;
}
export function orderTo(vs, p) {
  if (!p) return;
  const e = p.ent; let moved = 0;
  for (const v of vs) {
    if (v.child) continue;
    if (e && e.cls === 'node') { if (!switchJob(v, NODE_JOB[e.kind])) continue; v.forced = e; }
    else if (e && e.cls === 'deer') { if (!switchJob(v, 'hunter')) continue; v.forced = null; }
    else if (e && e.cls === 'bld') {
      if (!e.built || e.upgrading) { if (!switchJob(v, 'builder')) continue; v.forced = e; }
      else if (e.type === 'house') {
        if (v.home === e) continue;
        if (e.residents.length >= D.BLD.house.levels[e.level].beds) { toast('That house is full', 'warn'); continue; }
        if (v.home) { const r = v.home.residents; r.splice(r.indexOf(v), 1); }
        e.residents.push(v); v.home = e; toast(`${v.name} moved house`); continue;
      } else if (D.BLD[e.type].job) {
        const job = D.BLD[e.type].job; if (v.workplace === e) continue;
        if (e.jobbers.length >= slots(e)) { toast('That workplace is full', 'warn'); continue; }
        if (!switchJob(v, job)) continue;
        if (v.workplace) { const w = v.workplace.jobbers; w.splice(w.indexOf(v), 1); }
        e.jobbers.push(v); v.workplace = e;
      } else { if (commandMove(v, p.tx, p.tz)) moved++; continue; }
    } else { if (commandMove(v, p.tx, p.tz)) moved++; continue; }
    if (v.state !== 'sleeping') decide(v);
  }
}
export function commandMove(v, x, z) {
  if (!inB(x, z) || !walk(idx(x, z))) return false;
  release(v); v.visible = true; v.lying = false;
  if (goTo(v, { x, z, w: 1, h: 1, passable: true }, 'hold', new Set([idx(x, z)]))) { v.task = 'move'; return true; }
  return false;
}

// ───────────── deer
export function addDeer(x, z) {
  const d = { id: G.nextId++, cls: 'deer', x: tw(x) + rr(-0.3, 0.3), z: tw(z) + rr(-0.3, 0.3), ti: idx(x, z), yaw: 0, face: rnd() * 6, anim: rnd() * 6, moving: false, tx: 0, tz: 0, s: 0.9 + rnd() * 0.3, hunted: null, dead: false, island: G.island[idx(x, z)] };
  X.deerVisualAdd(d); G.deer.push(d); return d;
}
export function removeDeer(d) { d.dead = true; X.deerVisualRemove(d); G.deer.splice(G.deer.indexOf(d), 1); unselect(d); }
function tickDeer(d, dt) {
  d.anim += dt;
  if (d.hunted) { d.moving = false; return; }
  if (!d.moving) {
    if (rnd() < dt * 0.3) {
      const x = wt(d.x) + Math.round(rr(-3, 3)), z = wt(d.z) + Math.round(rr(-3, 3));
      if (inB(x, z) && walk(idx(x, z)) && G.island[idx(x, z)] === d.island && !G.road[idx(x, z)]) { d.tx = tw(x) + rr(-0.3, 0.3); d.tz = tw(z) + rr(-0.3, 0.3); d.moving = true; }
    }
    // shy: run from nearby villagers
    return;
  }
  const dx = d.tx - d.x, dz = d.tz - d.z, dist = Math.hypot(dx, dz), st = 0.9 * dt;
  if (dist < st) { d.x = d.tx; d.z = d.tz; d.moving = false; } else { d.x += dx / dist * st; d.z += dz / dist * st; d.face = Math.atan2(dx, dz); }
  d.ti = idx(wt(d.x), wt(d.z));
}

// ───────────── mood
function auraFor(b) {
  const out = []; if (!b) return out;
  const c = center(b), best = {};
  for (const o of G.buildings) {
    if (!o.built) continue;
    const d = D.BLD[o.type], a = d.levels[o.level].aura || d.aura; if (!a) continue;
    if (a.staffed && !o.jobbers.length) continue;
    if (o.type === 'tavern' && o.stocked < G.time) continue;
    const oc = center(o); if (Math.hypot(oc.x - c.x, oc.z - c.z) > a.r) continue;
    const name = d.levels[o.level].name; if (!best[o.type] || best[o.type][1] < a.mood) best[o.type] = [name, a.mood];
  }
  for (const k in best) out.push(best[k]);
  return out;
}
function computeMood(v) {
  const p = [], add = (l, x) => { if (x) p.push([l, Math.round(x)]); };
  if (!v.home) add('No home', -15); else { const c = D.BLD.house.levels[v.home.level].comfort; if (c) add(D.BLD.house.levels[v.home.level].name, c); }
  const kinds = D.FOODS.filter(k => v.ate[k] !== undefined && G.time - v.ate[k] < 36).length;
  if (kinds > 1) add('Varied meals', (kinds - 1) * 4);
  if (v.full < 25) add('Hungry', -15);
  if (v.energy < 20) add('Exhausted', -8);
  if (v.sick) add('Sick', -12);
  if (v.cold) add('Cold home', -12);
  add(D.RATIONS[G.rations].name + ' rations', D.RATIONS[G.rations].mood);
  add(D.HOURS[G.hours].name, D.HOURS[G.hours].mood);
  if (G.tax > 0) add('Taxes', -G.tax * 60);
  add(D.GOVS[G.gov].name, D.GOVS[G.gov].mood || 0);
  if (v.home) { let s = 0; for (const [n, m] of v.home.amen || []) { const q = Math.min(m, 25 - s); if (q > 0) { add(n + ' nearby', q); s += q; } } }
  if (G.laws.has('corvee')) add('Corvée labor', -6);
  if (G.laws.has('guilds')) add('Guild wages', 3);
  if (trad('kinship')) add('Kinship', 5);
  if (trad('flame')) add('Eternal Flame', 10);
  add(D.TRAITS[v.trait].name, D.TRAITS[v.trait].mood || 0);
  if (isFestival()) add('Festival!', 12);
  if (G.weather.rain > 0.5) add('Rainy', -2);
  if (G.villagers.length > beds()) add('Crowded', -4);
  for (const m of G.mods) if (m.until > G.time) add(m.name, m.mood);
  const sum = p.reduce((s, x) => s + x[1], 0), target = Math.max(0, Math.min(100, 50 + sum));
  v.mood += (target - v.mood) * 0.3; v.moodParts = p.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
}
export const avgMood = () => G.villagers.length ? G.villagers.reduce((s, v) => s + v.mood, 0) / G.villagers.length : 0;

// ───────────── periodic ticks
function hourly() {
  if (G.auraDirty) { for (const b of G.buildings) if (b.type === 'house') b.amen = auraFor(b); G.auraDirty = false; }
  G.mods = G.mods.filter(m => m.until > G.time);
  for (const v of [...G.villagers]) {
    computeMood(v);
    if (v.mood < 15 && !v.child) { v.lowMood++; if (v.lowMood > 14) { toast(`${v.name} was so unhappy they sailed away`, 'bad'); chronicle(`${v.name} left the island in despair.`); G.stats.departures++; die(v); continue; } }
    else v.lowMood = Math.max(0, v.lowMood - 1);
  }
  const sb = D.SEASONS[season()].berry * bonus('berry');
  for (const n of G.nodes) if (n.kind === 'bush' && n.amount < n.max && sb > 0) { const was = Math.floor(n.amount); n.amount = Math.min(n.max, n.amount + 0.15 * sb); if (Math.floor(n.amount) !== was) X.nodeVisualUpdate(n); }
  const c = G.center; if (c) addItem('knowledge', D.BLD.center.levels[c.level].know / 24 * knowMult());
  if (G.laws.has('schooling')) {}
  for (const b of G.buildings) if (b.built && (b.type === 'garden' || b.type === 'statue')) addItem('culture', D.BLD[b.type].levels[0].culture / 24);
  // weather
  const w = G.weather;
  if (w.until > G.time) w.target = 1; else { w.target = 0; if (rnd() < (season() === 0 ? 0.05 : season() === 1 ? 0.02 : 0.035)) { w.until = G.time + rr(3, 9); } }
  for (const b of G.buildings) if (b.type === 'farm' && b.built) X.farmCrops(b);
}
function midnight() {
  const pop = G.villagers.length, adults = G.villagers.filter(v => !v.child).length, free = beds() - pop;
  for (const v of [...G.villagers]) {
    v.age += v.child ? 2 : 1;
    if (v.child && v.age >= 12) { v.child = false; v.job = 'idle'; X.villagerColor(v); toast(`${v.name} has come of age`, 'good'); if (G.laws.has('schooling')) v.xp.builder = 240; }
    if (v.age >= 60 && v.age < 62) X.villagerHair(v);
    if (v.age >= 68 && rnd() < 0.08 + (v.age - 68) * 0.03) die(v, 'passed away peacefully');
  }
  // births
  const need = 10 + pop * 2, mood = avgMood();
  if (adults >= 2 && free > 0 && foodTotal() >= need && mood >= 40) {
    const tries = Math.min(free, 1 + Math.floor(adults / 6));
    const p = 0.4 * Math.min(1.4, mood / 60) * (has('medicine') ? 1.25 : 1) * (trad('fertility') ? 1.4 : 1) * bonus('births');
    for (let k = 0; k < tries; k++) if (rnd() < p) {
      const hut = G.buildings.find(b => b.type === 'house' && b.built && b.residents.length < D.BLD.house.levels[b.level].beds); if (!hut) break;
      const c = center(hut), v = addVillager(c.x, c.z + 0.45, { age: 0, energy: 100, full: 80 });
      hut.residents.push(v); v.home = hut; v.target = hut; v.task = 'sleep'; v.state = 'sleeping'; v.visible = false;
      const kinds = D.FOODS.filter(k => (G.inv[k] || 0) >= 5); if (kinds.length) G.inv[kinds[0]] -= 5;
      G.stats.births++; toast(`${v.name} was born`, 'good');
      if (G.stats.births === 1) chronicle(`${v.name} became the first child born on the island.`);
    }
  }
  G.history.push({ day: dayNum() - 1, pop: G.villagers.length, mood: Math.round(avgMood()), food: Math.round(foodTotal()), wood: Math.round(G.inv.wood || 0), stone: Math.round(G.inv.stone || 0), coins: Math.round(G.inv.coins || 0), knowledge: Math.round(G.knowledge), culture: Math.round(G.cultureTotal) });
  if (G.history.length > 400) G.history.shift();
}
function dawn() {
  const day = dayNum(), si = season();
  if ((day - 1) % D.SEASON_DAYS === 0) { toast(`${D.SEASONS[si].name} has arrived`, 'season'); if (si === 3) toast('Winter: farms stop and homes burn firewood', 'warn'); }
  // firewood
  for (const b of G.buildings) if (b.type === 'house' && b.built) {
    const need = si === 3 && b.residents.length ? D.BLD.house.levels[b.level].fire : 0;
    const warm = need === 0 || (G.inv.wood || 0) >= need; if (need && warm) G.inv.wood -= need;
    for (const r of b.residents) r.cold = !warm;
  }
  for (const v of G.villagers) if (!v.home) v.cold = si === 3;
  // taxes and upkeep
  const adults = G.villagers.filter(v => !v.child).length;
  if (G.tax > 0) {
    let inc = adults * G.tax * 12 * (D.GOVS[G.gov].tax || 1) * Math.max(0.5, Math.min(1.3, avgMood() / 60));
    if (G.laws.has('tithe')) { addItem('culture', inc * 0.2); inc *= 0.8; }
    addItem('coins', Math.round(inc));
  }
  let upkeep = 0;
  if (G.laws.has('healthcare')) upkeep += Math.ceil(G.villagers.length / 5);
  if (G.laws.has('guilds')) upkeep += G.villagers.filter(v => ['sawyer', 'smith', 'baker'].includes(v.job)).length;
  if (upkeep) { if ((G.inv.coins || 0) >= upkeep) G.inv.coins -= upkeep; else { G.inv.coins = 0; addMod('Unpaid upkeep', -5, 24); toast('Not enough coins for law upkeep', 'warn'); } }
  // sickness
  for (const v of G.villagers) {
    if (v.sick) { if (rnd() < (D.TRAITS[v.trait].hardy ? 0.6 : 0.3)) v.sick = false; continue; }
    let p = 0.02 * (G.laws.has('healthcare') ? 0.5 : 1) * (D.TRAITS[v.trait].hardy ? 0.25 : 1) * (G.rations === 'meager' ? 1.5 : 1) * (v.cold ? 2 : 1);
    if (v.home && (v.home.amen || []).some(a => a[0] === 'Well')) p *= 0.6;
    if (rnd() < p) { v.sick = true; toast(`${v.name} has fallen ill`, 'warn'); }
  }
  // nature
  const trees = G.nodes.filter(n => n.kind === 'tree');
  const sprouts = (G.laws.has('stewardship') ? 18 : 6) * (si === 3 ? 0 : 1);
  for (let k = 0; k < sprouts && trees.length; k++) {
    const t = pick(trees), x = t.x + Math.round(rr(-2, 2)), z = t.z + Math.round(rr(-2, 2));
    if (inB(x, z) && G.tile[idx(x, z)] === T.GRASS && Math.hypot(x - G.start.x, z - G.start.z) > 5) addNode({ kind: 'tree', x, z, v: t.v }, true);
  }
  const deerBy = {}; for (const d of G.deer) deerBy[d.island] = (deerBy[d.island] || 0) + 1;
  for (const s of G.deerSpawns) if ((deerBy[s.island] || 0) < G.islands[s.island].r * 0.5 && rnd() < 0.15) { addDeer(s.x, s.z); deerBy[s.island] = (deerBy[s.island] || 0) + 1; }
  // settlers
  const free = beds() - G.villagers.length;
  if (G.laws.has('openBorders') && free >= 2 && avgMood() >= 60 && rnd() < 0.6) arrivals(Math.min(free, 1 + ((rnd() * 3) | 0)), 'Settlers arrived, drawn by tales of a happy island');
  if (isFestival()) { toast('Festival day! No work today.', 'culture'); addItem('culture', 20); }
}
export function arrivals(n, msg) {
  const c = G.center; if (!c) return;
  // land on the nearest beach to the town
  let spot = null, bd = 1e9; const N = G.N;
  for (let z = Math.max(0, c.z - 25); z < Math.min(N, c.z + 25); z++) for (let x = Math.max(0, c.x - 25); x < Math.min(N, c.x + 25); x++) {
    const i = z * N + x; if (G.tile[i] !== T.SAND || !walk(i) || compAt(i) !== compAt(idx(c.x - 1, c.z))) continue;
    const d = Math.hypot(x - c.x, z - c.z); if (d < bd) { bd = d; spot = [x, z]; }
  }
  if (!spot) spot = [c.x - 1, c.z - 1];
  for (let k = 0; k < n; k++) { const v = addVillager(tw(spot[0]) + rr(-0.3, 0.3), tw(spot[1]) + rr(-0.3, 0.3)); v.mood = 65; }
  G.stats.arrivals += n; assignHomes();
  if (msg) { toast(`${msg} (+${n})`, 'good'); chronicle(`${n} newcomers settled on the island.`); }
}

// ───────────── ships & trade
export function tradeOpen() { return !!G.buildings.find(b => b.type === 'market' && b.built && b.jobbers.length) || (G.ship && G.ship.phase === 'docked'); }
export function price(k, buy) {
  const ship = G.ship && G.ship.phase === 'docked', v = D.ITEMS[k].value;
  return Math.max(1, Math.round(v * (ship ? (buy ? 1.15 : 0.95) : (buy ? 1.45 : 0.7)) * 10)) / 10;
}
export function trade(k, qty, buy) {
  const p = price(k, buy) * qty;
  if (buy) { if ((G.inv.coins || 0) < Math.ceil(p)) return 'Not enough coins'; G.inv.coins -= Math.ceil(p); addItem(k, qty); }
  else { if ((G.inv[k] || 0) < qty) return `Not enough ${D.ITEMS[k].name.toLowerCase()}`; G.inv[k] -= qty; addItem('coins', Math.floor(p)); }
  return '';
}
function tickShip(dt) {
  const dock = G.buildings.find(b => b.type === 'dock' && b.built);
  if (!G.ship) {
    if (dock && G.time >= G.nextShip) {
      const c = center(dock); let best = 0, bdir = [0, 1];
      for (let a = 0; a < 16; a++) { const dx = Math.cos(a / 16 * 6.283), dz = Math.sin(a / 16 * 6.283); let n = 0;
        for (let s = 2; s < 80; s++) { const x = wt(c.x + dx * s), z = wt(c.z + dz * s); if (!inB(x, z)) { n += 80 - s; break; } if (G.tile[idx(x, z)] !== T.DEEP && s > 4) break; n++; }
        if (n > best) { best = n; bdir = [dx, dz]; } }
      const ex = c.x + bdir[0] * 2.6, ez = c.z + bdir[1] * 2.6;
      G.ship = { phase: 'in', x: c.x + bdir[0] * 70, z: c.z + bdir[1] * 70, sx: c.x + bdir[0] * 70, sz: c.z + bdir[1] * 70, ex, ez, yaw: Math.atan2(-bdir[0], -bdir[1]), until: 0 };
      toast('A trade ship has been sighted', 'trade');
    }
    X.setShip(null); return;
  }
  const s = G.ship, sp = 3 * dt;
  const go = (tx, tz) => { const dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz); if (d < sp) { s.x = tx; s.z = tz; return true; } s.x += dx / d * sp; s.z += dz / d * sp; s.yaw = Math.atan2(dx, dz); return false; };
  if (s.phase === 'in' && go(s.ex, s.ez)) { s.phase = 'docked'; s.until = G.time + 24; toast('The trade ship has docked: open Trade to deal', 'trade'); }
  else if (s.phase === 'docked' && (G.time > s.until || !dock)) { s.phase = 'out'; toast('The trade ship sets sail'); }
  else if (s.phase === 'out' && go(s.sx, s.sz)) { G.ship = null; G.nextShip = G.time + 24 * (trad('seafarers') ? 3 : 4.5); X.setShip(null); return; }
  X.setShip(s);
}

// ───────────── events
const takeFood = n => { for (const k of D.FOODS) { const t = Math.min(n, G.inv[k] || 0); G.inv[k] = (G.inv[k] || 0) - t; n -= t; if (n <= 0) break; } };
const EVENTS = [
  { w: 3, make: () => { const n = 2 + ((rnd() * 3) | 0); return { title: 'Castaways', text: `A battered raft washes ashore carrying ${n} survivors. They ask to stay.`, choices: [
    { label: `Welcome them (+${n} people, −${n * 8} food)`, act: () => { takeFood(n * 8); arrivals(n, 'The castaways joined you'); } },
    { label: 'Give them supplies and wish them well (−15 food, +15 culture)', act: () => { takeFood(15); addItem('culture', 15); } },
    { label: 'Turn them away', act: () => addMod('Turned away castaways', -4, 24) }] }; } },
  { w: 2, ok: () => season() < 2, make: () => ({ title: 'Bountiful Season', text: 'The berry bushes are heavy with fruit this year.', choices: [{ label: 'Wonderful (berries regrow twice as fast for 3 days)', act: () => { G.bonus.berry = { mult: 2, until: G.time + 72 }; } }] }) },
  { w: 2, make: () => ({ title: 'Storm Clouds', text: 'A violent storm is rolling in from the sea.', choices: [
    { label: 'Everyone shelters and rests for the day', act: () => { G.bonus.rest = { mult: 1, until: G.time + 10 }; G.weather.until = G.time + 10; } },
    { label: 'Keep working through it (risk of injury)', act: () => { G.weather.until = G.time + 10; for (const v of G.villagers) if (!v.child && rnd() < 0.2) { v.health -= 35; } toast('Several villagers were hurt in the storm', 'bad'); } }] }) },
  { w: 2, ok: () => G.villagers.length > 6, make: () => ({ title: 'Fever', text: 'A fever is spreading through the village.', choices: [
    { label: 'Brew a herbal remedy (−20 berries, fewer fall ill)', act: () => { G.inv.berries = Math.max(0, (G.inv.berries || 0) - 20); sicken(1); } },
    { label: 'Let it run its course', act: () => sicken(3) }] }) },
  { w: 2, make: () => ({ title: 'Carved Stones', text: 'Explorers found stones carved with strange symbols near the shore.', choices: [
    { label: 'Study them (+30 knowledge)', act: () => addItem('knowledge', 30) },
    { label: 'Build a shrine around them (+25 culture)', act: () => addItem('culture', 25) }] }) },
  { w: 2, make: () => { const give = pick(['wood', 'stone', 'berries']), get = pick(['tools', 'planks', 'fish', 'ore']), n = give === 'stone' ? 30 : 40, m = get === 'tools' ? 3 : 15;
    return { title: 'Wandering Trader', text: `A trader in a small boat offers ${m} ${D.ITEMS[get].name.toLowerCase()} for ${n} ${D.ITEMS[give].name.toLowerCase()}.`, choices: [
      { label: 'Deal', act: () => { if ((G.inv[give] || 0) < n) { toast(`You don't have ${n} ${give}`, 'bad'); return; } G.inv[give] -= n; addItem(get, m); } },
      { label: 'No thanks', act: () => {} }] }; } },
  { w: 2, ok: () => foodTotal() > 40, make: () => ({ title: 'A Feast?', text: 'The villagers ask for a feast to lift their spirits.', choices: [
    { label: 'Hold a feast (−30 food, +10 mood for 2 days, +15 culture)', act: () => { takeFood(30); addMod('Great feast', 10, 48); addItem('culture', 15); } },
    { label: 'Not now', act: () => addMod('Feast refused', -4, 24) }] }) },
  { w: 1, make: () => ({ title: 'Glittering Rocks', text: 'A fisher swears they saw rocks glittering on a distant island.', choices: [{ label: 'Mark it on the map', act: () => {
    const g = G.nodes.filter(n => n.kind === 'gold' && !G.explored[idx(n.x, n.z)]); if (g.length) { const n = pick(g); reveal(n.x + 0.5, n.z + 0.5, 6); toast('A gold vein has been charted', 'good'); } else addItem('knowledge', 15); } }] }) },
  { w: 1, ok: () => season() === 1, make: () => ({ title: 'Drought', text: 'Weeks without rain are withering the crops.', choices: [
    { label: 'Dig irrigation ditches (−25 stone)', act: () => { if ((G.inv.stone || 0) >= 25) G.inv.stone -= 25; else G.bonus.farm = { mult: 0.5, until: G.time + 72 }; } },
    { label: 'Pray for rain', act: () => { G.bonus.farm = { mult: 0.5, until: G.time + 72 }; addItem('culture', 5); } }] }) },
  { w: 1, make: () => ({ title: 'Shoals of Fish', text: 'Huge shoals have been seen near the coast.', choices: [{ label: 'Great news (fishing +60% for 2 days)', act: () => { G.bonus.fish = { mult: 1.6, until: G.time + 48 }; } }] }) },
  { w: 1, ok: () => G.villagers.length >= 8, make: () => ({ title: 'Love is in the Air', text: 'Spring romance is blooming across the village.', choices: [{ label: 'How lovely (births more likely for 3 days)', act: () => { G.bonus.births = { mult: 2, until: G.time + 72 }; } }] }) },
  { w: 1, make: () => ({ title: 'A Comet', text: 'A bright comet streaks across the night sky. The people look to you for meaning.', choices: [
    { label: 'Declare it a good omen (+8 mood for 2 days)', act: () => addMod('Good omen', 8, 48) },
    { label: 'Have scholars chart it (+25 knowledge)', act: () => addItem('knowledge', 25) }] }) },
];
function sicken(n) { const pool = G.villagers.filter(v => !v.sick); for (let k = 0; k < n && pool.length; k++) { const v = pool.splice((rnd() * pool.length) | 0, 1)[0]; v.sick = true; } toast(`${n} villager${n > 1 ? 's' : ''} fell ill`, 'warn'); }
function maybeEvent() {
  if (G.time / 24 < G.nextEvent || !isWorkTime()) return;
  G.nextEvent = G.time / 24 + rr(2.2, 4);
  const opts = EVENTS.filter(e => !e.ok || e.ok()), tot = opts.reduce((s, e) => s + e.w, 0);
  let r = rnd() * tot; for (const e of opts) { r -= e.w; if (r <= 0) { openEvent(e.make()); return; } }
}

// ───────────── main sim step
const crossed = (a, b, h) => Math.floor((a - h) / 24) !== Math.floor((b - h) / 24);
export function sim(dt) {
  const hd = dt * 24 / D.DAY_SEC, before = G.time; G.time += hd;
  if (Math.floor(before) !== Math.floor(G.time)) hourly();
  if (crossed(before, G.time, 0)) midnight();
  if (crossed(before, G.time, 6)) dawn();
  const c = D.HOURS[G.hours];
  if (crossed(before, G.time, c.sleep)) toast('Evening: everyone heads home');
  for (const v of [...G.villagers]) if (!v.dead) tickVillager(v, dt, hd);
  for (const d of G.deer) tickDeer(d, dt);
  tickShip(dt);
  const w = G.weather; w.rain += ((w.target || 0) - w.rain) * Math.min(1, dt * 0.3);
  maybeEvent();
}

// ───────────── setup, save, load
export function newGame(opts) {
  G.rand = Math.random;
  generateWorld(opts.seed, opts.size); initPathing();
  onReveal.push(i => { X.fogReveal(i); const e = G.occ[i]; if (e && e.cls === 'node') X.nodeVisualUpdate(e); });
  X.initGfx();
  G.name = opts.name || D.TOWN_NAMES[(rnd() * D.TOWN_NAMES.length) | 0];
  G.sel = []; G.inv = { wood: 25, stone: 10, berries: 40, meat: 10, coins: 0 };
  for (const k in D.ITEMS) if (G.inv[k] === undefined) G.inv[k] = 0;
  if (opts.save) return loadState(opts.save);
  G.nameI = (rnd() * D.NAMES.length) | 0;
  reveal(G.start.x + 0.5, G.start.z + 0.5, 20);
  G.center = placeBuilding('center', G.start.x - 1, G.start.z - 1, { built: true });
  for (const s of G.spawns) addNode(s);
  for (const s of G.deerSpawns) addDeer(s.x, s.z);
  for (let k = 0; k < 10; k++) {
    let x, z, t = 0; do { x = G.start.x + Math.floor(rr(-3, 4)); z = G.start.z + Math.floor(rr(-3, 4)); t++; } while (!walk(idx(x, z)) && t < 60);
    addVillager(tw(x) + rr(-0.2, 0.2), tw(z) + rr(-0.2, 0.2));
  }
  G.nextShip = 24 * 2; G.nextEvent = 2.6;
  chronicle(`Ten castaways came ashore and founded ${G.name}.`);
}
const KINDS = ['tree', 'rock', 'ore', 'gold', 'bush'];
function packBits(a) { let s = ''; for (let i = 0; i < a.length; i += 8) { let b = 0; for (let k = 0; k < 8; k++) if (a[i + k]) b |= 1 << k; s += String.fromCharCode(b); } return btoa(s); }
function unpackBits(str, n) { const s = atob(str), a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = (s.charCodeAt(i >> 3) >> (i & 7)) & 1; return a; }
export function serialize() {
  const r2 = x => Math.round(x * 100) / 100, roads = [], bridges = [];
  for (let i = 0; i < G.N * G.N; i++) { if (G.road[i]) roads.push(i * 4 + G.road[i]); if (G.bridge[i]) bridges.push(i); }
  return {
    v: 2, game: 'isle', savedAt: new Date().toISOString(), seed: G.seed, size: G.N, name: G.name, time: r2(G.time), day: dayNum(),
    summary: { population: G.villagers.length, mood: Math.round(avgMood()), food: Math.round(foodTotal()), buildings: G.buildings.length, techs: G.techs.size, culture: Math.round(G.cultureTotal), year: year(), season: D.SEASONS[season()].name },
    inv: Object.fromEntries(Object.entries(G.inv).map(([k, v]) => [k, r2(v)])), knowledge: r2(G.knowledge), culture: r2(G.culture), cultureTotal: r2(G.cultureTotal),
    techs: [...G.techs], laws: [...G.laws], gov: G.gov, tax: G.tax, rations: G.rations, hours: G.hours, traditions: G.traditions, pendingTradition: G.pendingTradition,
    mods: G.mods, bonus: G.bonus, stats: G.stats, history: G.history, chronicle: G.chronicle, nextEvent: G.nextEvent, nextShip: G.nextShip, nameI: G.nameI, weather: { until: G.weather.until },
    explored: packBits(G.explored), roads, bridges,
    nodes: G.nodes.map(n => [KINDS.indexOf(n.kind), n.x, n.z, n.v, r2(n.amount), r2(n.grow)]),
    buildings: G.buildings.map(b => ({ t: b.type, x: b.x, z: b.z, r: b.rot, l: b.level, b: b.built, p: r2(b.progress), u: b.upgrading, up: r2(b.upProgress), c: r2(b.crop) })),
    villagers: G.villagers.map(v => ({ name: v.name, look: v.look, trait: v.trait, x: r2(v.x), z: r2(v.z), age: r2(v.age), job: v.job, energy: r2(v.energy), full: r2(v.full), health: r2(v.health), mood: r2(v.mood),
      sick: v.sick, tool: r2(v.tool), xp: v.xp, ate: v.ate, carry: v.carry, born: v.born, home: v.home ? G.buildings.indexOf(v.home) : -1, work: v.workplace ? G.buildings.indexOf(v.workplace) : -1 })),
    deer: G.deer.map(d => [wt(d.x), wt(d.z)]),
  };
}
function loadState(s) {
  Object.assign(G, { name: s.name, time: s.time, knowledge: s.knowledge, culture: s.culture, cultureTotal: s.cultureTotal, gov: s.gov, tax: s.tax, rations: s.rations, hours: s.hours,
    traditions: s.traditions || [], pendingTradition: s.pendingTradition ?? -1, mods: s.mods || [], bonus: s.bonus || {}, stats: s.stats, history: s.history || [], chronicle: s.chronicle || [],
    nextEvent: s.nextEvent, nextShip: s.nextShip, nameI: s.nameI || 0 });
  G.weather.until = s.weather?.until || 0;
  Object.assign(G.inv, s.inv); G.techs = new Set(s.techs); G.laws = new Set(s.laws);
  const ex = unpackBits(s.explored, G.N * G.N); for (let i = 0; i < ex.length; i++) if (ex[i]) { G.explored[i] = 1; X.fogReveal(i); }
  for (const r of s.roads) { const i = r >> 2; G.road[i] = r & 3; X.repaintTile(i, true); }
  X.repaintTile(0);
  for (const i of s.bridges) { G.bridge[i] = 1; X.bridgeAdd(i); }
  const bl = s.buildings.map(b => { const o = placeBuilding(b.t, b.x, b.z, { rot: b.r, level: b.l, built: b.b, progress: b.p, upgrading: b.u, upProgress: b.up, crop: b.c }); if (b.t === 'center') G.center = o; return o; });
  for (const n of s.nodes) addNode({ kind: KINDS[n[0]], x: n[1], z: n[2], v: n[3], amount: n[4], grow: n[5] });
  for (const d of s.deer) addDeer(d[0], d[1]);
  for (const o of s.villagers) {
    const v = addVillager(o.x, o.z, o); v.job = D.JOBS[o.job] ? o.job : 'idle'; v.child = v.age < 12; X.villagerColor(v);
    const h = bl[o.home]; if (h && h.type === 'house' && h.residents.length < D.BLD.house.levels[h.level].beds) { h.residents.push(v); v.home = h; }
    const w = bl[o.work]; if (w && w.jobbers.length < slots(w)) { w.jobbers.push(v); v.workplace = w; }
    if (v.age >= 60) X.villagerHair(v);
  }
  assignHomes(); G.auraDirty = true;
}
