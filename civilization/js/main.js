// Boot, input, camera, main loop, save/load.
import * as THREE from 'three';
import { G } from './state.js';
import * as D from './data.js';
import * as S from './sim.js';
import * as X from './gfx.js';
import * as UI from './ui.js';
import { tw, wt, inB, idx, fogDirty } from './world.js';

const $ = s => document.querySelector(s);
const SAVE_KEY = 'isle-save-v3';
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem(k); } catch { } } };
const validSave = s => s && s.v === 3 && s.game === 'isle' && Number.isFinite(s.seed) && [112, 144, 176].includes(s.size) && Array.isArray(s.nodes) && Array.isArray(s.buildings) && Array.isArray(s.villagers) && typeof s.explored === 'string';

// ───────────── modes & speed (used by ui.js)
let mode = null, rot = 0, ghostAt = null;
export const getMode = () => mode;
export function setMode(m) {
  mode = m; ghostAt = null;
  X.setGhost(m && m.kind === 'bld' ? m.type : null, 0, rot);
  X.controls.mouseButtons.LEFT = m && m.kind === 'tile' ? null : THREE.MOUSE.PAN;
  const h = $('#modehint');
  if (m) {
    const d = m.kind === 'bld' ? D.BLD[m.type] : m.kind === 'tile' ? D.TILES[m.type] : null;
    h.textContent = m.kind === 'demolish' ? 'Demolish: click a building, path or bridge · Esc to stop' : `${m.kind === 'bld' ? d.levels[0].name : d.name}: ${m.kind === 'tile' ? 'click and drag to lay' : 'click to place, R to rotate'} · Esc to stop`;
    h.classList.add('on'); if (G.sel.length) { G.sel.length = 0; G.selChanged = true; }
  } else { h.classList.remove('on'); X.hideGhost(); }
  if (UI.drawerOpen() === 'build') UI.renderDrawer(true);
}
export function setSpeed(s) {
  G.speed = s; if (s) G.lastSpeed = s;
  document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', +b.dataset.s === s));
}
export function focusOn(x, z) { const t = X.controls.target, dx = x - t.x, dz = z - t.z; t.x += dx; t.z += dz; X.camera.position.x += dx; X.camera.position.z += dz; }

// ───────────── boot
function boot() {
  let pending = null;
  try { if (sessionStorage.getItem('isle-boot') === 'load') { sessionStorage.removeItem('isle-boot'); pending = JSON.parse(store.get(SAVE_KEY)); } } catch { }
  if (validSave(pending)) return start({ save: pending, seed: pending.seed, size: pending.size, name: pending.name });
  let prev = null; try { prev = JSON.parse(store.get(SAVE_KEY)); } catch { }
  const t = $('#title'); t.classList.remove('hidden');
  if (validSave(prev)) { const c = $('#t-continue'); c.classList.remove('hidden'); c.innerHTML = `Continue <small>${prev.name} · Day ${prev.day} · ${prev.summary?.population ?? '?'} people</small>`; c.onclick = () => start({ save: prev, seed: prev.seed, size: prev.size }); }
  $('#t-name').value = D.TOWN_NAMES[(Math.random() * D.TOWN_NAMES.length) | 0];
  $('#t-begin').onclick = () => {
    const seedTxt = $('#t-seed').value.trim();
    const seed = seedTxt ? (/^\d+$/.test(seedTxt) ? +seedTxt % 2147483647 : [...seedTxt].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) >>> 0) : (Math.random() * 2147483647) | 0;
    start({ seed, size: +$('#t-size').value, name: $('#t-name').value.trim() || undefined });
  };
}
function start(opts) {
  $('#title').classList.add('hidden'); $('#loading').classList.remove('hidden');
  if (store.get('isle-quality') === 'low') { X.Q.shadows = false; X.Q.pr = 1; }
  setTimeout(() => {
    S.newGame(opts);
    $('#loading').classList.add('hidden');
    UI.initUI(); bindInput(); G.started = true; setSpeed(1);
    if (!opts.save) {
      setTimeout(() => UI.toast('Open Jobs (J) and put your ten castaways to work', 'tip'), 600);
      setTimeout(() => UI.toast('Build huts (B) before evening so nobody sleeps outside', 'tip'), 6000);
      setTimeout(() => UI.toast('A School produces knowledge for Research (R)', 'tip'), 14000);
      saveGame(false);
    } else UI.toast(`Welcome back to ${G.name}`, 'good');
    requestAnimationFrame(loop);
  }, 30);
}

// ───────────── input
let down = null, painting = false, lastPaint = null, box = null, mouse = { x: 0, y: 0, moved: true }, overUI = false;
const keys = new Set();
function bindInput() {
  const cv = X.renderer.domElement;
  cv.addEventListener('pointerdown', e => {
    down = { x: e.clientX, y: e.clientY, b: e.button };
    if (e.button === 0 && e.shiftKey && !mode) { box = { x0: e.clientX, y0: e.clientY }; X.controls.enabled = false; }
    if (e.button === 0 && mode && mode.kind === 'tile') { painting = true; lastPaint = null; paintAt(e); }
  });
  cv.addEventListener('pointermove', e => { mouse = { x: e.clientX, y: e.clientY, moved: true }; overUI = false; if (box) drawBox(e); if (painting) paintAt(e); });
  cv.addEventListener('pointerleave', () => { overUI = true; UI.tooltip(); });
  addEventListener('pointerup', e => {
    if (box) { finishBox(e); box = null; X.controls.enabled = true; down = null; return; }
    const wasPaint = painting; painting = false;
    if (!down) return; const d = down; down = null;
    if (e.target !== cv || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
    if (d.b === 0) leftClick(e, wasPaint); else if (d.b === 2) rightClick(e);
  });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', onKey);
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
}
function leftClick(e, wasPaint) {
  if (mode) {
    if (mode.kind === 'bld') tryPlace();
    else if (mode.kind === 'tile') { if (!wasPaint) paintAt(e); }
    else demolishAt(e);
    return;
  }
  const p = X.pick(e.clientX, e.clientY), ent = p && p.ent;
  if (e.shiftKey && ent && ent.cls === 'vil') { const k = G.sel.indexOf(ent); if (k >= 0) G.sel.splice(k, 1); else G.sel = G.sel.filter(s => s.cls === 'vil').concat(ent); }
  else G.sel = ent ? [ent] : [];
  if (G.follow && !G.sel.includes(G.follow)) G.follow = null;
  G.selChanged = true;
}
function rightClick(e) {
  if (mode) { setMode(null); return; }
  const vs = G.sel.filter(s => s.cls === 'vil'); if (!vs.length) return;
  const p = X.pick(e.clientX, e.clientY, { units: !!0 }) || null;
  const p2 = X.pick(e.clientX, e.clientY);
  const target = p2 && p2.ent && p2.ent.cls === 'deer' ? p2 : p;
  S.orderTo(vs, target);
  if (target) pulse(target.point);
}
function pulse(pt) { const s = X.worldToScreen(pt.x, pt.y, pt.z), el = document.createElement('div'); el.className = 'pulse'; el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; document.body.appendChild(el); setTimeout(() => el.remove(), 600); }
function footprint(p, type) { const d = D.BLD[type]; return { x: Math.round(p.x + G.H - d.w / 2), z: Math.round(p.z + G.H - d.h / 2), w: d.w, h: d.h }; }
function updateGhost() {
  if (!mode || mode.kind === 'demolish') return;
  const p = X.pick(mouse.x, mouse.y, { units: false }); if (!p) { X.hideGhost(); ghostAt = null; return; }
  if (mode.kind === 'bld') {
    const f = footprint(p.point, mode.type), d = D.BLD[mode.type], err = S.canPlace(mode.type, f.x, f.z), cost = d.levels[0].cost;
    const ok = !err && S.afford(cost);
    const r = d.coastal && !err ? S.coastRot(f.x, f.z, f.w, f.h) : rot;
    ghostAt = { ...f, err: err || (S.afford(cost) ? '' : 'Not enough resources'), rot: r };
    X.placeGhost(mode.type, f.x, f.z, f.w, f.h, ok, r, (d.levels[0].aura || d.aura)?.r || d.levels[0].reveal);
  } else {
    const err = S.canTile(mode.type, p.tx, p.tz), ok = !err && S.afford(D.TILES[mode.type].cost);
    ghostAt = { x: p.tx, z: p.tz }; X.placeGhost(null, p.tx, p.tz, 1, 1, ok, 0, 0);
  }
}
function tryPlace() {
  updateGhost(); if (!ghostAt) return;
  if (ghostAt.err) { UI.toast(ghostAt.err, 'warn'); return; }
  const d = D.BLD[mode.type];
  S.pay(d.levels[0].cost);
  S.placeBuilding(mode.type, ghostAt.x, ghostAt.z, d.coastal ? {} : { rot: ghostAt.rot });
  UI.minimapDirty();
  if (!G.villagers.some(v => v.job === 'builder')) UI.toast('Assign a Builder in Jobs to construct it', 'warn');
  if (d.unique) setMode(null);
}
function paintAt(e) {
  const p = X.pick(e.clientX, e.clientY, { units: false }); if (!p) return;
  const pts = []; const a = lastPaint || { x: p.tx, z: p.tz };
  const n = Math.max(Math.abs(p.tx - a.x), Math.abs(p.tz - a.z));
  for (let k = 0; k <= n; k++) pts.push({ x: Math.round(a.x + (p.tx - a.x) * (n ? k / n : 0)), z: Math.round(a.z + (p.tz - a.z) * (n ? k / n : 0)) });
  lastPaint = { x: p.tx, z: p.tz };
  const cost = D.TILES[mode.type].cost;
  for (const q of pts) {
    if (S.canTile(mode.type, q.x, q.z)) continue;
    if (!S.afford(cost)) { UI.toast('Not enough resources', 'warn'); painting = false; break; }
    S.pay(cost); S.placeTile(mode.type, q.x, q.z);
  }
  UI.minimapDirty();
}
function demolishAt(e) {
  const p = X.pick(e.clientX, e.clientY, { units: false }); if (!p) return;
  if (p.ent && p.ent.cls === 'bld') { if (p.ent.type === 'center') UI.toast("The town center can't be demolished", 'warn'); else S.demolish(p.ent); }
  else if (inB(p.tx, p.tz)) S.removeTile(idx(p.tx, p.tz));
  UI.minimapDirty();
}
function drawBox(e) {
  const el = $('#boxsel'), x = Math.min(e.clientX, box.x0), y = Math.min(e.clientY, box.y0);
  Object.assign(el.style, { display: 'block', left: x + 'px', top: y + 'px', width: Math.abs(e.clientX - box.x0) + 'px', height: Math.abs(e.clientY - box.y0) + 'px' });
}
function finishBox(e) {
  $('#boxsel').style.display = 'none';
  const x0 = Math.min(e.clientX, box.x0), x1 = Math.max(e.clientX, box.x0), y0 = Math.min(e.clientY, box.y0), y1 = Math.max(e.clientY, box.y0);
  if (x1 - x0 < 5 && y1 - y0 < 5) return;
  G.sel = G.villagers.filter(v => { if (!v.visible) return false; const s = X.worldToScreen(v.x, 0.3, v.z); return s.front && s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1; });
  G.selChanged = true;
}
function onKey(e) {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
  const k = e.key.toLowerCase(); keys.add(k);
  if (UI.eventOpen()) return;
  if (k === 'escape') { if (mode) setMode(null); else if (UI.drawerOpen()) UI.toggleDrawer(null); else if (G.sel.length) { G.sel = []; G.selChanged = true; } else UI.toggleDrawer('menu'); return; }
  if (k === ' ') { e.preventDefault(); setSpeed(G.speed ? 0 : G.lastSpeed || 1); return; }
  if (k === '1') setSpeed(1); if (k === '2') setSpeed(2); if (k === '3') setSpeed(4);
  if (k === 'r' && mode && mode.kind === 'bld') { rot = (rot + 1) % 4; X.setGhost(mode.type, 0, rot); updateGhost(); return; }
  const dr = { b: 'build', j: 'jobs', i: 'stock', r: 'research', g: 'govern', c: 'culture', t: 'trade' }[k];
  if (dr) { UI.toggleDrawer(dr); return; }
  if (k === 'f' && G.sel[0] && G.sel[0].cls === 'vil') G.follow = G.follow ? null : G.sel[0];
  if (k === 'h' && G.center) { const c = S.centerOf(G.center); focusOn(c.x, c.z); }
  if (k === 'm') { const m = $('#minimap'); m.style.display = m.style.display === 'none' ? '' : 'none'; }
  if ((k === 'delete' || k === 'backspace') && G.sel[0] && G.sel[0].cls === 'bld') S.demolish(G.sel[0]);
}
const fw = new THREE.Vector3(), rt = new THREE.Vector3();
function cameraKeys(dt) {
  let f = 0, r = 0, turn = 0;
  if (keys.has('w') || keys.has('arrowup')) f++; if (keys.has('s') || keys.has('arrowdown')) f--;
  if (keys.has('d') || keys.has('arrowright')) r++; if (keys.has('a') || keys.has('arrowleft')) r--;
  if (keys.has('q')) turn--; if (keys.has('e')) turn++;
  const t = X.controls.target, cam = X.camera;
  if (f || r) {
    G.follow = null; cam.getWorldDirection(fw); fw.y = 0; fw.normalize(); rt.set(-fw.z, 0, fw.x);
    const s = cam.position.distanceTo(t) * 0.9 * dt, d = fw.multiplyScalar(f * s).add(rt.multiplyScalar(r * s));
    cam.position.add(d); t.add(d);
  }
  if (turn) { const off = cam.position.clone().sub(t); off.applyAxisAngle(new THREE.Vector3(0, 1, 0), turn * dt * 1.6); cam.position.copy(t).add(off); }
  if (G.follow) { if (G.follow.dead) G.follow = null; else { const dx = (G.follow.x - t.x) * Math.min(1, dt * 4), dz = (G.follow.z - t.z) * Math.min(1, dt * 4); t.x += dx; t.z += dz; cam.position.x += dx; cam.position.z += dz; } }
  const lim = G.H - 2, cx = Math.max(-lim, Math.min(lim, t.x)), cz = Math.max(-lim, Math.min(lim, t.z));
  if (cx !== t.x || cz !== t.z) { cam.position.x += cx - t.x; cam.position.z += cz - t.z; t.x = cx; t.z = cz; }
}
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), rc = new THREE.Raycaster();
function camCorners() {
  const out = [];
  for (const [x, y] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { rc.setFromCamera({ x, y: y * 0.98 }, X.camera); const p = new THREE.Vector3(); if (!rc.ray.intersectPlane(ground, p)) { const t = X.controls.target; p.set(t.x + x * 60, 0, t.z - y * 60); } out.push({ x: Math.max(-G.H, Math.min(G.H, p.x)), z: Math.max(-G.H, Math.min(G.H, p.z)) }); }
  return out;
}

// ───────────── loop
let last = performance.now(), uiT = 0, mmT = 0, hoverT = 0, saveT = 60, lastDay = 0, overShown = false;
function loop(now) {
  const rdt = Math.min(0.1, (now - last) / 1000); last = now;
  G.pathBudget = 14;
  if (G.started && !G.over && G.speed && !UI.eventOpen()) { let s = rdt * G.speed; while (s > 0) { const st = Math.min(s, 0.05); S.sim(st); s -= st; } }
  S.tickNodeAnims(rdt);
  if (fogDirty()) { X.fogUpload(); UI.minimapDirty(); }
  cameraKeys(rdt); X.controls.update();
  X.drawVillagers(rdt); X.drawDeer(rdt);
  if (G.selChanged) { G.selChanged = false; X.showSelection(G.sel); UI.renderCard(true); }
  X.updateSelectionMarkers(G.sel);
  X.renderFrame(rdt, rdt * (UI.eventOpen() ? 0 : G.speed));
  hoverT -= rdt;
  if (hoverT <= 0 && mouse.moved && !overUI) {
    hoverT = 0.07; mouse.moved = false;
    if (mode) updateGhost();
    else if (!down) { const p = X.pick(mouse.x, mouse.y); UI.tooltip(mouse.x, mouse.y, p && p.ent ? UI.entityLabel(p.ent) : ''); X.renderer.domElement.style.cursor = p && p.ent ? 'pointer' : ''; }
  }
  uiT -= rdt; if (uiT <= 0) { uiT = 0.25; UI.updateHUD(); UI.renderCard(); if (!(document.activeElement && document.activeElement.dataset && document.activeElement.dataset.tax !== undefined)) UI.renderDrawer(); }
  mmT -= rdt; if (mmT <= 0) { mmT = 0.4; UI.drawMinimap(camCorners()); }
  saveT -= rdt; const day = S.dayNum();
  if (!G.over && (saveT <= 0 || day !== lastDay)) { if (lastDay) saveGame(false); saveT = 60; lastDay = day; }
  if (G.over && !overShown) { overShown = true; gameOver(); }
  requestAnimationFrame(loop);
}
function gameOver() {
  store.del(SAVE_KEY); setSpeed(0);
  const m = $('#modal'); m.classList.remove('hidden');
  m.innerHTML = `<div class="ev glass"><small>Day ${S.dayNum()}</small><h2>${G.name} has fallen silent</h2><p>Your people endured ${S.dayNum() - 1} days. ${G.stats.births} were born, ${G.stats.built} buildings were raised.</p><div class="choices"><button class="btn primary" id="go-new">Try a new island</button></div></div>`;
  $('#go-new').onclick = () => location.reload();
}

// ───────────── save, load, export
export function saveGame(manual) {
  if (!G.started || G.over) return;
  const ok = store.set(SAVE_KEY, JSON.stringify(S.serialize()));
  if (manual) UI.toast(ok ? 'Game saved' : 'Could not save: browser storage unavailable', ok ? 'good' : 'bad');
}
export function loadGame() {
  let s = null; try { s = JSON.parse(store.get(SAVE_KEY)); } catch { }
  if (!validSave(s)) { UI.toast('No save found', 'warn'); return; }
  if (G.started && !confirm('Load your last save? Unsaved progress will be lost.')) return;
  try { sessionStorage.setItem('isle-boot', 'load'); } catch { UI.toast('Browser storage unavailable', 'bad'); return; }
  location.reload();
}
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
const slug = () => G.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'isle';
export function exportSave() { const s = S.serialize(); download(`${slug()}-day-${s.day}.json`, JSON.stringify(s), 'application/json'); UI.toast('Save exported', 'good'); }
export function exportStats() {
  const cols = ['day', 'pop', 'mood', 'food', 'wood', 'stone', 'coins', 'knowledge', 'culture'];
  const rows = [cols.join(',')].concat(G.history.map(h => cols.map(c => h[c] ?? '').join(',')));
  download(`${slug()}-stats.csv`, rows.join('\n'), 'text/csv'); UI.toast('Stats exported', 'good');
}
export function importSave() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return; let s = null; try { s = JSON.parse(await f.text()); } catch { }
    if (!validSave(s)) { UI.toast("That file isn't an Isle save", 'bad'); return; }
    if (!store.set(SAVE_KEY, JSON.stringify(s))) { UI.toast('Browser storage unavailable', 'bad'); return; }
    try { sessionStorage.setItem('isle-boot', 'load'); } catch { } location.reload();
  };
  inp.click();
}
export function newIsland() { if (confirm('Start a new island? Your current save stays until the new game autosaves over it.')) location.reload(); }

boot();
