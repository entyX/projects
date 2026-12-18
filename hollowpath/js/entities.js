'use strict';
// ---------- items & recipes ----------
const ITEMS = {
  wood: { name: 'Wood', kind: 'res', color: '#b07a45', desc: 'Struck from trees.' },
  fiber: { name: 'Fiber', kind: 'res', color: '#6fbf6a', desc: 'Torn from bushes.' },
  stone: { name: 'Stone', kind: 'res', color: '#9aa0ab', desc: 'Broken from rock. Needs a weapon.' },
  bone: { name: 'Bone', kind: 'res', color: '#ece3cf', desc: 'Dropped by husks and brutes.' },
  ichor: { name: 'Ichor', kind: 'res', color: '#7dff8a', desc: 'Bled by spitters and brutes.' },
  bloom: { name: 'Glowbloom', kind: 'res', color: '#ff7ad9', desc: 'A soft, luminous flower.' },
  crystal: { name: 'Shardglass', kind: 'res', color: '#7ff6ff', desc: 'Needs a Flint Axe or better to mine.' },
  core: { name: 'Orbit Core', kind: 'res', color: '#c792ff', desc: "Kaelith's still-warm heart. Its use is yet unknown." },
  bandage: { name: 'Bandage', kind: 'use', heal: 30, color: '#e8dcc0', desc: 'Restores 30 HP. Takes time to apply — you are slowed.' },
  draught: { name: 'Bloom Draught', kind: 'use', heal: 75, color: '#ff4f7b', desc: 'Restores 75 HP. Takes time to drink.' },
  knife: { name: 'Throwing Knife', kind: 'throw', color: '#cfd6e0', desc: 'Right-click to throw. 18 damage.' },
  bomb: { name: 'Ichor Bomb', kind: 'throw', color: '#9cff6e', desc: 'F to lob at the cursor. 85 damage in a wide blast.' },
  fists: { name: 'Bare Hands', kind: 'weapon', tier: 0, dmg: 7, cd: 0.34, range: 48, arc: 1.7, tool: 0, color: '#f3e6c8', desc: 'Better than nothing. Barely.' },
  club: { name: 'Ashwood Club', kind: 'weapon', tier: 1, dmg: 13, cd: 0.44, range: 62, arc: 2.0, tool: 1, color: '#e09a55', desc: 'Heavy. Breaks stone.' },
  axe: { name: 'Flint Axe', kind: 'weapon', tier: 2, dmg: 19, cd: 0.42, range: 66, arc: 1.9, tool: 2, color: '#d3cbbd', desc: 'Bites deep. Mines shardglass.' },
  boneblade: { name: 'Marrow Blade', kind: 'weapon', tier: 3, dmg: 27, cd: 0.32, range: 74, arc: 2.1, tool: 2, color: '#fff3dc', desc: 'Fast, cruel, light.' },
  crystaledge: { name: 'Shardsong Edge', kind: 'weapon', tier: 4, dmg: 40, cd: 0.3, range: 84, arc: 2.3, tool: 3, color: '#7ff6ff', desc: 'It hums when it cuts.' },
  barkvest: { name: 'Bark Vest', kind: 'armor', tier: 1, hp: 25, red: 0, color: '#a0703f', desc: '+25 max HP.' },
  bonemail: { name: 'Ossuary Mail', kind: 'armor', tier: 2, hp: 60, red: 0.05, color: '#e6dcc4', desc: '+60 max HP, 5% damage reduction.' },
  crystalplate: { name: 'Prism Plate', kind: 'armor', tier: 3, hp: 100, red: 0.12, color: '#8ff0ff', desc: '+100 max HP, 12% damage reduction.' },
};
const RECIPES = [
  { out: 'bandage', n: 1, cost: { fiber: 3 } },
  { out: 'knife', n: 4, cost: { wood: 1, stone: 1 } },
  { out: 'club', n: 1, cost: { wood: 5 } },
  { out: 'barkvest', n: 1, cost: { wood: 6, fiber: 4 } },
  { out: 'axe', n: 1, cost: { wood: 3, stone: 4 } },
  { out: 'bomb', n: 1, cost: { stone: 2, ichor: 1, fiber: 1 } },
  { out: 'draught', n: 1, cost: { bloom: 2, ichor: 1 }, fire: true },
  { out: 'boneblade', n: 1, cost: { bone: 6, stone: 3, wood: 2 }, fire: true },
  { out: 'bonemail', n: 1, cost: { bone: 8, stone: 4, fiber: 4 }, fire: true },
  { out: 'crystaledge', n: 1, cost: { crystal: 5, bone: 4, ichor: 3 }, fire: true },
  { out: 'crystalplate', n: 1, cost: { crystal: 6, bone: 5, ichor: 4 }, fire: true },
];
const NODES = {
  tree: { hp: 4, r: 17, solid: true, tool: 0, drop: ['wood', 2, 4] },
  bush: { hp: 2, r: 14, solid: false, tool: 0, drop: ['fiber', 2, 3] },
  rock: { hp: 5, r: 19, solid: true, tool: 1, drop: ['stone', 2, 3] },
  bloom: { hp: 1, r: 10, solid: false, tool: 0, drop: ['bloom', 1, 2] },
  crystal: { hp: 6, r: 17, solid: true, tool: 2, drop: ['crystal', 2, 3] },
};
const MOBS = {
  husk: { hp: 46, r: 14, spd: 128, aggro: 400, drops: [['bone', 1, 2]], color: '#ff4848' },
  spitter: { hp: 34, r: 14, spd: 110, aggro: 470, drops: [['ichor', 1, 2]], color: '#7dff8a' },
  brute: { hp: 170, r: 26, spd: 78, aggro: 380, drops: [['bone', 2, 4], ['ichor', 1, 2]], color: '#ff9a3c', heavy: true },
};

// ---------- global state ----------
const G = {
  mode: 'title', t: 0, playTime: 0, paused: false, invOpen: false,
  player: null, mobs: [], nodes: [], bullets: [], pbullets: [], bombs: [], hazards: [], particles: [], drops: [], texts: [], motes: [],
  inv: {}, weapon: 'fists', armor: null, checkpoint: 0, deaths: 0,
  fight: false, bossDead: false, hitstop: 0, shake: 0, slow: 1, slowT: 0, hurtFlash: 0, nearFire: null,
};
const weapon = () => ITEMS[G.weapon] || ITEMS.fists;
const armor = () => (G.armor ? ITEMS[G.armor] : null);
const maxHp = () => 100 + (armor() ? armor().hp : 0);

function addItem(id, n = 1, quiet) {
  G.inv[id] = (G.inv[id] || 0) + n;
  if (!quiet) UI.toast(`+${n} ${ITEMS[id].name}`, ITEMS[id].color, id);
  autoEquip(id);
  UI.dirty = true;
}
function autoEquip(id) {
  const it = ITEMS[id];
  if (it.kind === 'weapon' && it.tier > weapon().tier) { G.weapon = id; UI.toast(`Equipped ${it.name}`, it.color); }
  if (it.kind === 'armor' && (!armor() || it.tier > armor().tier)) equipArmor(id);
}
function equipArmor(id) {
  const P = G.player, before = maxHp();
  G.armor = id;
  if (P) P.hp = Math.min(maxHp(), P.hp + Math.max(0, maxHp() - before));
}
function canCraft(r) {
  for (const k in r.cost) if ((G.inv[k] || 0) < r.cost[k]) return false;
  if (r.fire && !G.nearFire) return false;
  return true;
}
function craft(r) {
  if (!canCraft(r)) { Sfx.play('deny'); return; }
  for (const k in r.cost) G.inv[k] -= r.cost[k];
  addItem(r.out, r.n, true);
  UI.toast(`Crafted ${ITEMS[r.out].name}${r.n > 1 ? ' ×' + r.n : ''}`, ITEMS[r.out].color, r.out);
  Sfx.play('craft');
  UI.dirty = true;
}

// ---------- fx ----------
function burst(x, y, n, color, spd = 200, size = 4, life = 0.5, opts = {}) {
  for (let i = 0; i < n; i++) {
    const a = opts.ang !== undefined ? opts.ang + (Math.random() - 0.5) * (opts.spread || 1) : Math.random() * TAU;
    const s = spd * (0.3 + Math.random() * 0.7);
    G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: life * (0.6 + Math.random() * 0.6), max: life, size: size * (0.6 + Math.random() * 0.7), color, drag: opts.drag ?? 4, grav: opts.grav || 0 });
  }
}
function ring(x, y, r, color, life = 0.4, w = 4) { G.particles.push({ ring: true, x, y, r0: r * 0.2, r, life, max: life, color, w }); }
function floatText(x, y, txt, color = '#fff', size = 15) { G.texts.push({ x: x + rnd(-8, 8), y, txt, color, size, life: 0.85, vy: -70 }); }
function addShake(v) { G.shake = Math.min(1.2, G.shake + v); }

// ---------- player ----------
function makePlayer(x, y) {
  return { x, y, r: 12, vx: 0, vy: 0, kbx: 0, kby: 0, hp: maxHp(), st: 100, face: 0, atkCd: 0, throwCd: 0, swing: null, swingDir: 1,
    dodgeT: 0, dodgeCd: 0, dvx: 0, dvy: 0, iframe: 0, stDelay: 0, healT: 0, healItem: null, dead: false, deadT: 0, trail: [], ghostHp: maxHp(), step: 0 };
}

function updatePlayer(dt) {
  const P = G.player;
  if (P.dead) { P.deadT += dt; return; }
  P.iframe -= dt; P.dodgeCd -= dt; P.atkCd -= dt; P.throwCd -= dt;
  P.ghostHp = P.ghostHp > P.hp ? Math.max(P.hp, P.ghostHp - 60 * dt) : P.hp;
  const w = screenToWorld(Input.mx, Input.my);
  P.face = Math.atan2(w.y - P.y, w.x - P.x);
  let ix = (Input.down('KeyD', 'ArrowRight') ? 1 : 0) - (Input.down('KeyA', 'ArrowLeft') ? 1 : 0);
  let iy = (Input.down('KeyS', 'ArrowDown') ? 1 : 0) - (Input.down('KeyW', 'ArrowUp') ? 1 : 0);
  const il = hyp(ix, iy); if (il) { ix /= il; iy /= il; }

  if (P.swing) { P.swing.t += dt; if (P.swing.t > P.swing.dur) P.swing = null; }

  if (P.dodgeT > 0) {
    P.dodgeT -= dt;
    P.x += P.dvx * dt; P.y += P.dvy * dt;
    P.trail.push({ x: P.x, y: P.y, life: 0.25 });
    if (Math.random() < 0.6) burst(P.x, P.y, 1, '#9fd8ff', 40, 3, 0.35);
  } else {
    const spd = 235 * (P.healT > 0 ? 0.35 : 1) * (P.swing ? 0.6 : 1);
    const k = 1 - Math.pow(0.00005, dt);
    P.vx = lerp(P.vx, ix * spd, k); P.vy = lerp(P.vy, iy * spd, k);
    P.x += P.vx * dt; P.y += P.vy * dt;
    if (il) { P.step += dt * 9; }
  }
  P.x += P.kbx * dt; P.y += P.kby * dt;
  const kd = Math.pow(0.002, dt); P.kbx *= kd; P.kby *= kd;
  collide(P);
  for (const n of G.nodes) if (!n.broken && n.def.solid) pushOut(P, n.x, n.y, n.def.r);
  if (Boss.alive && Boss.active) pushOut(P, Boss.x, Boss.y, Boss.r);
  if (G.fight) { // keep inside arena
    const A = World.arena, d = hyp(P.x - A.x, P.y - A.y);
    if (d > A.r - P.r - 4) { P.x = A.x + ((P.x - A.x) / d) * (A.r - P.r - 4); P.y = A.y + ((P.y - A.y) / d) * (A.r - P.r - 4); }
  }
  for (let i = P.trail.length - 1; i >= 0; i--) if ((P.trail[i].life -= dt) <= 0) P.trail.splice(i, 1);

  // dodge
  if (Input.hit('Space', 'ShiftLeft', 'ShiftRight') && P.dodgeCd <= 0 && P.dodgeT <= 0) {
    if (P.st >= 24) {
      const dx = il ? ix : Math.cos(P.face), dy = il ? iy : Math.sin(P.face);
      P.dodgeT = 0.19; P.dvx = dx * 650; P.dvy = dy * 650; P.st -= 24; P.stDelay = 0.6; P.dodgeCd = 0.38;
      P.healT = 0; P.swing = null; P.iframe = Math.max(P.iframe, 0.24);
      Sfx.play('dodge');
    } else UI.flashStamina();
  }
  // melee (hold to keep swinging)
  if (Input.m0 && !G.invOpen && P.atkCd <= 0 && P.dodgeT <= 0 && P.healT <= 0) {
    if (P.st >= 7) startSwing(P); else if (Input.pressed.M0) UI.flashStamina();
  }
  // knife
  if (Input.pressed.M2 && P.throwCd <= 0 && P.dodgeT <= 0 && P.healT <= 0) {
    if ((G.inv.knife || 0) > 0) {
      G.inv.knife--; UI.dirty = true; P.throwCd = 0.22;
      const a = P.face;
      G.pbullets.push({ x: P.x + Math.cos(a) * 14, y: P.y + Math.sin(a) * 14, vx: Math.cos(a) * 950, vy: Math.sin(a) * 950, dmg: 18, life: 0.8, ang: a, r: 5 });
      Sfx.play('throw');
    } else { UI.toast('No throwing knives', '#ff8080'); Sfx.play('deny'); }
  }
  // bomb
  if (Input.hit('KeyF') && P.throwCd <= 0 && P.dodgeT <= 0 && P.healT <= 0) {
    if ((G.inv.bomb || 0) > 0) {
      G.inv.bomb--; UI.dirty = true; P.throwCd = 0.5;
      let tx = w.x, ty = w.y; const d = hyp(tx - P.x, ty - P.y);
      if (d > 360) { tx = P.x + ((tx - P.x) / d) * 360; ty = P.y + ((ty - P.y) / d) * 360; }
      G.bombs.push({ sx: P.x, sy: P.y, tx, ty, x: P.x, y: P.y, t: 0, fly: 0.42, fuse: 0.45 });
      Sfx.play('throw');
    } else { UI.toast('No bombs', '#ff8080'); Sfx.play('deny'); }
  }
  // heal
  if (Input.hit('KeyQ') && P.healT <= 0 && P.dodgeT <= 0) {
    const missing = maxHp() - P.hp;
    let it = null;
    if (missing > 0) {
      if ((G.inv.draught || 0) > 0 && (missing > 45 || !(G.inv.bandage > 0))) it = 'draught';
      else if ((G.inv.bandage || 0) > 0) it = 'bandage';
    }
    if (it) { P.healT = it === 'draught' ? 0.85 : 0.7; P.healItem = it; P.healMax = P.healT; }
    else { UI.toast(missing > 0 ? 'Nothing to heal with' : 'Already at full health', '#ff8080'); Sfx.play('deny'); }
  }
  if (P.healT > 0) {
    P.healT -= dt;
    if (Math.random() < 0.5) burst(P.x + rnd(-10, 10), P.y + rnd(-6, 10), 1, '#ff8fb0', 30, 3, 0.6, { grav: -80 });
    if (P.healT <= 0) {
      const it = ITEMS[P.healItem];
      if ((G.inv[P.healItem] || 0) > 0) {
        G.inv[P.healItem]--; UI.dirty = true;
        const before = P.hp; P.hp = Math.min(maxHp(), P.hp + it.heal);
        floatText(P.x, P.y - 24, '+' + Math.round(P.hp - before), '#7dff9a', 17);
        ring(P.x, P.y, 60, '#7dff9a', 0.5, 3); Sfx.play('heal');
      }
    }
  }
  // stamina
  if (P.stDelay > 0) P.stDelay -= dt; else P.st = Math.min(100, P.st + 58 * dt);
  if (P.hp > maxHp()) P.hp = maxHp();
}
function pushOut(e, x, y, r) {
  const dx = e.x - x, dy = e.y - y, d = hyp(dx, dy), m = e.r + r;
  if (d < m && d > 1e-4) { e.x = x + (dx / d) * m; e.y = y + (dy / d) * m; return true; }
  return false;
}

function startSwing(P) {
  const w = weapon();
  P.atkCd = w.cd; P.st -= 7; P.stDelay = 0.45; P.swingDir *= -1;
  P.swing = { t: 0, dur: 0.17, ang: P.face, dir: P.swingDir, w };
  P.vx += Math.cos(P.face) * 140; P.vy += Math.sin(P.face) * 140;
  Sfx.play('swing');
  const inArc = (x, y, r) => {
    const d = hyp(x - P.x, y - P.y) - r;
    if (d > w.range) return false;
    if (d < 6) return true;
    return Math.abs(angDiff(P.face, Math.atan2(y - P.y, x - P.x))) < w.arc / 2 + Math.atan2(r, d + r) * 0.6;
  };
  let hitAny = false;
  for (const m of G.mobs) if (!m.dead && inArc(m.x, m.y, m.r)) { hurtMob(m, w.dmg, P.face, 260); hitAny = true; }
  if (Boss.alive && Boss.active && inArc(Boss.x, Boss.y, Boss.r)) { Boss.hurt(w.dmg, P.face); hitAny = true; }
  for (const n of G.nodes) if (!n.broken && inArc(n.x, n.y, n.def.r)) { hitNode(n, w); hitAny = true; }
  if (hitAny) { G.hitstop = Math.max(G.hitstop, 0.045); addShake(0.12); }
}

function hurtPlayer(dmg, sx, sy, kb = 340) {
  const P = G.player;
  if (P.dead || P.iframe > 0 || P.dodgeT > 0 || G.mode !== 'play') return false;
  const a = armor();
  dmg = Math.max(1, Math.round(dmg * (1 - (a ? a.red : 0))));
  P.hp -= dmg; P.iframe = 0.6; P.healT = 0;
  const ang = Math.atan2(P.y - sy, P.x - sx);
  P.kbx = Math.cos(ang) * kb; P.kby = Math.sin(ang) * kb;
  addShake(0.45); G.hitstop = 0.08; G.hurtFlash = 1;
  floatText(P.x, P.y - 22, '-' + dmg, '#ff5a5a', 19);
  burst(P.x, P.y, 14, '#ff3d5a', 260, 4, 0.5);
  Sfx.play('hurt');
  if (P.hp <= 0) killPlayer();
  return true;
}
function killPlayer() {
  const P = G.player;
  P.hp = 0; P.dead = true; P.deadT = 0; G.deaths++;
  G.slow = 0.25; G.slowT = 1.2;
  burst(P.x, P.y, 50, '#ffd9a0', 380, 5, 1.1);
  ring(P.x, P.y, 160, '#ff3d5a', 0.8, 6);
  Sfx.play('death'); Sfx.setDrone(false);
  setTimeout(() => UI.showDeath(), 1300);
}

// ---------- nodes ----------
function hitNode(n, w) {
  const d = n.def;
  if (w.tool < d.tool) {
    if (n.denyT <= 0) { floatText(n.x, n.y - 20, d.tool >= 2 ? 'Needs a Flint Axe' : 'Needs a weapon', '#ffb080', 13); n.denyT = 0.8; }
    Sfx.play('deny'); n.shake = 0.15; return;
  }
  n.hp -= 1 + (w.tool > d.tool ? 1 : 0);
  n.shake = 0.2;
  const col = n.type === 'crystal' ? '#7ff6ff' : n.type === 'rock' ? '#9aa0ab' : n.type === 'bloom' ? '#ff7ad9' : n.type === 'tree' ? '#7a5a36' : '#5fae5a';
  burst(n.x, n.y, 6, col, 160, 3, 0.4);
  Sfx.play('gather');
  if (n.hp <= 0) {
    n.broken = true;
    const [id, a, b] = d.drop;
    spawnDrops(n.x, n.y, id, rndi(a, b));
    if (n.type === 'tree' && Math.random() < 0.35) spawnDrops(n.x, n.y, 'fiber', 1);
    burst(n.x, n.y, 16, col, 240, 4, 0.6);
  }
}
function spawnDrops(x, y, id, n) {
  for (let i = 0; i < n; i++) { const a = rnd(TAU), s = rnd(60, 180); G.drops.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, id, t: 0 }); }
}

// ---------- mobs ----------
function makeMob(type, x, y, arena) {
  const d = MOBS[type];
  return { type, def: d, x, y, r: d.r, hp: d.hp, maxHp: d.hp, home: { x, y }, state: 'idle', t: 0, cd: rnd(0.5, 1.5), aggro: !!arena, arena: !!arena,
    kbx: 0, kby: 0, flash: 0, face: rnd(TAU), dead: false, hurtT: 0, strafe: Math.random() < 0.5 ? 1 : -1, bob: rnd(TAU), spawnT: arena ? 0.6 : 0 };
}
function hurtMob(m, dmg, ang, kb) {
  if (m.dead) return;
  m.hp -= dmg; m.flash = 1; m.hurtT = 2.5; m.aggro = true;
  const k = m.def.heavy ? 0.25 : 1;
  m.kbx += Math.cos(ang) * kb * k; m.kby += Math.sin(ang) * kb * k;
  if (m.state === 'wind' && !m.def.heavy && dmg >= 12) { m.state = 'rec'; m.t = 0.35; } // stagger
  floatText(m.x, m.y - m.r - 8, Math.round(dmg), '#fff2c8', 15);
  burst(m.x, m.y, 8, m.def.color, 220, 3.5, 0.4, { ang, spread: 1.4 });
  Sfx.play('hit');
  if (m.hp <= 0) {
    m.dead = true;
    burst(m.x, m.y, 26, m.def.color, 300, 4.5, 0.7);
    burst(m.x, m.y, 12, '#222', 160, 6, 0.8);
    ring(m.x, m.y, m.r * 3.5, m.def.color, 0.4, 3);
    for (const [id, a, b] of m.def.drops) spawnDrops(m.x, m.y, id, rndi(a, b));
    addShake(0.15);
  }
}
function updateMob(m, dt) {
  const P = G.player;
  m.flash = Math.max(0, m.flash - dt * 6); m.hurtT -= dt; m.bob += dt * 6;
  if (m.spawnT > 0) { m.spawnT -= dt; return; }
  m.x += m.kbx * dt; m.y += m.kby * dt;
  const kd = Math.pow(0.003, dt); m.kbx *= kd; m.kby *= kd;
  const dx = P.x - m.x, dy = P.y - m.y, d = hyp(dx, dy), toP = Math.atan2(dy, dx);
  if (!m.aggro && d < m.def.aggro && !P.dead) { m.aggro = true; m.state = 'chase'; floatText(m.x, m.y - m.r - 14, '!', m.def.color, 20); }
  if (m.aggro && !m.arena && (P.dead || d > 950 || hyp(m.x - m.home.x, m.y - m.home.y) > 1100)) { m.aggro = false; m.state = 'idle'; }
  const move = (ang, spd) => { m.x += Math.cos(ang) * spd * dt; m.y += Math.sin(ang) * spd * dt; };
  if (!m.aggro) {
    const hd = hyp(m.home.x - m.x, m.home.y - m.y);
    if (hd > 30) { const a = Math.atan2(m.home.y - m.y, m.home.x - m.x); move(a, m.def.spd * 0.6); m.face = a; }
    if (m.hp < m.maxHp) m.hp = Math.min(m.maxHp, m.hp + 20 * dt);
  } else if (m.type === 'husk') {
    if (m.state === 'chase' || m.state === 'idle') {
      m.state = 'chase'; m.face = toP; move(toP, m.def.spd);
      if (d < 125) { m.state = 'wind'; m.t = 0.42; m.aim = toP; }
    } else if (m.state === 'wind') {
      m.t -= dt; if (m.t > 0.18) m.aim = toP; m.face = m.aim;
      if (m.t <= 0) { m.state = 'lunge'; m.t = 0.22; m.hit = false; }
    } else if (m.state === 'lunge') {
      m.t -= dt; move(m.aim, 560);
      if (!m.hit && d < m.r + P.r + 4) { if (hurtPlayer(16, m.x, m.y)) m.hit = true; }
      if (m.t <= 0) { m.state = 'rec'; m.t = 0.55; }
    } else if (m.state === 'rec') { m.t -= dt; if (m.t <= 0) m.state = 'chase'; }
  } else if (m.type === 'spitter') {
    m.face = toP; m.cd -= dt;
    if (m.state === 'wind') {
      m.t -= dt;
      if (m.t <= 0) {
        for (let k = -1; k <= 1; k++) fireBullet(m.x, m.y, toP + k * 0.24, 300, 14, '#7dff8a', 7);
        Sfx.play('shoot'); m.cd = rnd(1.5, 2.1); m.state = 'chase';
      }
    } else {
      m.state = 'chase';
      if (d > 350) move(toP, m.def.spd); else if (d < 230) move(toP + Math.PI, m.def.spd * 0.9);
      move(toP + (Math.PI / 2) * m.strafe, m.def.spd * 0.45);
      if (Math.random() < dt * 0.4) m.strafe *= -1;
      if (m.cd <= 0 && d < 540) { m.state = 'wind'; m.t = 0.5; }
    }
  } else if (m.type === 'brute') {
    if (m.state === 'chase' || m.state === 'idle') {
      m.state = 'chase'; m.face = toP; move(toP, m.def.spd);
      if (d < 165) { m.state = 'wind'; m.t = 0.85; m.sx = m.x + Math.cos(toP) * 70; m.sy = m.y + Math.sin(toP) * 70; m.face = toP; }
    } else if (m.state === 'wind') {
      m.t -= dt;
      if (m.t <= 0) {
        if (hyp(P.x - m.sx, P.y - m.sy) < 105 + P.r) hurtPlayer(34, m.sx, m.sy, 700);
        for (let k = 0; k < 10; k++) fireBullet(m.sx, m.sy, (k / 10) * TAU + m.face, 190, 14, '#ff9a3c', 7);
        burst(m.sx, m.sy, 30, '#ff9a3c', 360, 5, 0.6); ring(m.sx, m.sy, 110, '#ffb060', 0.45, 6);
        addShake(0.4); Sfx.play('slam'); m.state = 'rec'; m.t = 1.0;
      }
    } else if (m.state === 'rec') { m.t -= dt; if (m.t <= 0) m.state = 'chase'; }
  }
  collide(m);
  for (const n of G.nodes) if (!n.broken && n.def.solid) pushOut(m, n.x, n.y, n.def.r);
  if (m.arena) { const A = World.arena, ad = hyp(m.x - A.x, m.y - A.y); if (ad > A.r - m.r - 4) { m.x = A.x + ((m.x - A.x) / ad) * (A.r - m.r - 4); m.y = A.y + ((m.y - A.y) / ad) * (A.r - m.r - 4); } }
}

// ---------- projectiles / hazards ----------
function fireBullet(x, y, ang, spd, dmg, color, r = 8, extra) {
  const b = { x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r, dmg, color, life: 6, t: 0 };
  if (extra) Object.assign(b, extra);
  G.bullets.push(b); return b;
}
function updateBullets(dt) {
  const P = G.player;
  for (let i = G.bullets.length - 1; i >= 0; i--) {
    const b = G.bullets[i];
    b.t += dt; b.life -= dt;
    if (b.orbit) {
      b.ang += b.angV * dt; b.rad += b.radV * dt;
      b.x = b.cx + Math.cos(b.ang) * b.rad; b.y = b.cy + Math.sin(b.ang) * b.rad;
    } else {
      if (b.accel) { b.vx *= 1 + b.accel * dt; b.vy *= 1 + b.accel * dt; }
      b.x += b.vx * dt; b.y += b.vy * dt;
    }
    let dead = b.life <= 0;
    if (!dead && solidAt(b.x, b.y)) { dead = true; burst(b.x, b.y, 4, b.color, 120, 3, 0.25); }
    if (!dead && !P.dead && hyp(b.x - P.x, b.y - P.y) < b.r + P.r - 3) { if (hurtPlayer(b.dmg, b.x - b.vx, b.y - b.vy, 260)) dead = true; }
    if (dead) G.bullets.splice(i, 1);
  }
  for (let i = G.pbullets.length - 1; i >= 0; i--) {
    const b = G.pbullets[i];
    b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt;
    let dead = b.life <= 0 || solidAt(b.x, b.y);
    if (!dead) for (const m of G.mobs) if (!m.dead && hyp(m.x - b.x, m.y - b.y) < m.r + b.r) { hurtMob(m, b.dmg, b.ang, 140); dead = true; break; }
    if (!dead && Boss.alive && Boss.active && hyp(Boss.x - b.x, Boss.y - b.y) < Boss.r + b.r) { Boss.hurt(b.dmg, b.ang); dead = true; }
    if (dead) { burst(b.x, b.y, 5, '#dfe6f0', 140, 2.5, 0.25); G.pbullets.splice(i, 1); }
  }
  for (let i = G.bombs.length - 1; i >= 0; i--) {
    const b = G.bombs[i];
    b.t += dt;
    const k = Math.min(1, b.t / b.fly);
    b.x = lerp(b.sx, b.tx, k); b.y = lerp(b.sy, b.ty, k); b.z = Math.sin(k * Math.PI) * 60;
    if (b.t > b.fly + b.fuse) {
      const R = 105;
      for (const m of G.mobs) if (!m.dead && hyp(m.x - b.x, m.y - b.y) < R + m.r) hurtMob(m, 85, Math.atan2(m.y - b.y, m.x - b.x), 500);
      if (Boss.alive && Boss.active && hyp(Boss.x - b.x, Boss.y - b.y) < R + Boss.r) Boss.hurt(85, 0);
      for (const n of G.nodes) if (!n.broken && n.type !== 'crystal' && hyp(n.x - b.x, n.y - b.y) < R) { n.hp = 0; hitNode(n, { tool: 9 }); }
      burst(b.x, b.y, 50, '#9cff6e', 480, 6, 0.7); burst(b.x, b.y, 30, '#fff7c0', 300, 5, 0.4);
      ring(b.x, b.y, R * 1.2, '#c8ff9c', 0.45, 7);
      addShake(0.5); Sfx.play('boom'); G.hitstop = Math.max(G.hitstop, 0.05);
      G.bombs.splice(i, 1);
    }
  }
}
function addBlast(x, y, r, warn, dmg, color) { G.hazards.push({ type: 'blast', x, y, r, warn, max: warn, dmg, color }); }
function addFire(x, y, r, life, dmg, color) { G.hazards.push({ type: 'fire', x, y, r, life, max: life, dmg, color }); }
function updateHazards(dt) {
  const P = G.player;
  for (let i = G.hazards.length - 1; i >= 0; i--) {
    const h = G.hazards[i];
    if (h.type === 'blast') {
      h.warn -= dt;
      if (h.warn <= 0) {
        if (hyp(P.x - h.x, P.y - h.y) < h.r + P.r * 0.5) hurtPlayer(h.dmg, h.x, h.y, 420);
        burst(h.x, h.y, 22, h.color, 320, 5, 0.55); ring(h.x, h.y, h.r * 1.15, h.color, 0.35, 5);
        addShake(0.18); Sfx.play('boom', 0.08);
        G.hazards.splice(i, 1);
      }
    } else {
      h.life -= dt;
      if (Math.random() < dt * 10) burst(h.x + rnd(-h.r, h.r) * 0.6, h.y + rnd(-h.r, h.r) * 0.6, 1, h.color, 30, 4, 0.6, { grav: -90 });
      if (h.life > 0.15 && hyp(P.x - h.x, P.y - h.y) < h.r + P.r * 0.4) hurtPlayer(h.dmg, h.x, h.y, 200);
      if (h.life <= 0) G.hazards.splice(i, 1);
    }
  }
}
function updateFx(dt) {
  for (let i = G.particles.length - 1; i >= 0; i--) {
    const p = G.particles[i];
    p.life -= dt;
    if (p.life <= 0) { G.particles.splice(i, 1); continue; }
    if (p.ring) continue;
    const d = Math.exp(-p.drag * dt);
    p.vx *= d; p.vy *= d; p.vy += p.grav * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
  if (G.particles.length > 1800) G.particles.splice(0, G.particles.length - 1800);
  for (let i = G.texts.length - 1; i >= 0; i--) { const t = G.texts[i]; t.life -= dt; t.y += t.vy * dt; t.vy *= Math.exp(-3 * dt); if (t.life <= 0) G.texts.splice(i, 1); }
  const P = G.player;
  for (let i = G.drops.length - 1; i >= 0; i--) {
    const d = G.drops[i];
    d.t += dt;
    const e = Math.exp(-5 * dt); d.vx *= e; d.vy *= e;
    if (d.t > 0.35 && !P.dead) {
      const dx = P.x - d.x, dy = P.y - d.y, dd = hyp(dx, dy);
      if (dd < 130) { const s = 900 * (1 - dd / 160); d.vx += (dx / dd) * s * dt * 3; d.vy += (dy / dd) * s * dt * 3; }
      if (dd < 18) { addItem(d.id, 1); Sfx.play('pickup', 0.05); G.drops.splice(i, 1); continue; }
    }
    d.x += d.vx * dt; d.y += d.vy * dt;
  }
}
