'use strict';
const cv = $('#c'), ctx = cv.getContext('2d');
const lightC = document.createElement('canvas'), lctx = lightC.getContext('2d');
let DPR = 1, VW = 0, VH = 0;
const Cam = { x: 0, y: 0, zoom: 1 };

function resize() {
  DPR = Math.min(2, devicePixelRatio || 1); VW = innerWidth; VH = innerHeight;
  cv.width = VW * DPR; cv.height = VH * DPR;
  lightC.width = Math.ceil(VW / 2); lightC.height = Math.ceil(VH / 2);
}
addEventListener('resize', resize); resize();
const screenToWorld = (sx, sy) => ({ x: (sx - VW / 2) / Cam.zoom + Cam.x, y: (sy - VH / 2) / Cam.zoom + Cam.y });

// ---------- world population ----------
function resetWild() {
  G.mobs = World.mobSpawns.map((s) => makeMob(s.type, s.x, s.y));
  G.nodes = World.nodeSpawns.map((s) => ({ ...s, def: NODES[s.type], hp: NODES[s.type].hp, broken: false, shake: 0, denyT: 0, ph: rnd(TAU) }));
  G.bullets = []; G.pbullets = []; G.bombs = []; G.hazards = []; G.drops = [];
  Boss.reset();
}
function startGame(slot, fresh) {
  const s = fresh ? null : Saves.read(slot);
  const cont = !!s;
  G.slot = slot;
  G.inv = s ? { ...s.inv } : { bandage: 1 }; G.weapon = s ? s.weapon : 'fists'; G.armor = s ? s.armor : null;
  G.checkpoint = s ? s.cp : 0; G.bossDead = s ? s.bossDead : false; G.deaths = s ? s.deaths : 0; G.playTime = s ? s.time : 0;
  World.bonfires.forEach((b, i) => (b.lit = s ? s.lit[i] : i === 0));
  resetWild();
  const b = World.bonfires[G.checkpoint];
  G.player = makePlayer(b.x, b.y - 50);
  if (s && s.pos) { G.player.x = s.pos.x; G.player.y = s.pos.y; G.player.hp = G.player.ghostHp = Math.min(maxHp(), s.hp); }
  Cam.x = G.player.x; Cam.y = G.player.y;
  G.mode = 'play'; G.fight = false; G.paused = false; G.slow = 1; G.slowT = 0; G.hitstop = 0; UI.dirty = true; UI.zone = -1; UI.zoneInit = false;
  $('#title').classList.add('hidden'); $('#hud').classList.remove('hidden');
  UI.banner(cont ? ZONES[zoneIndexAt(G.player.x)].name.toUpperCase() : 'HOLLOWPATH', '#f0c27a', cont ? `Slot ${slot + 1} · Deaths: ${G.deaths}` : 'The path leads east. Only east.');
  if (!cont) { setTimeout(() => UI.toast('Strike trees & bushes to gather', '#cfe8e0'), 1800); setTimeout(() => UI.toast('Tab — inventory & crafting · P — pause & save', '#cfe8e0'), 3800); }
  Saves.save();
}
function respawn() {
  $('#death').classList.add('hidden');
  G.fight = false; Sfx.setDrone(false);
  resetWild();
  const b = World.bonfires[G.checkpoint];
  G.player = makePlayer(b.x, b.y - 50);
  G.slow = 1; G.slowT = 0; UI.dirty = true;
  Saves.save();
}
function rest(b) {
  const P = G.player;
  if (!b.lit) { b.lit = true; UI.banner('BONFIRE KINDLED', '#ffb35a'); }
  G.checkpoint = b.i; P.hp = maxHp(); P.st = 100;
  resetWild();
  ring(b.x, b.y, 200, '#ffb35a', 0.8, 6); burst(b.x, b.y, 50, '#ffb35a', 300, 4, 1, { grav: -60 });
  Sfx.play('rest'); UI.toast('Rested. The wild stirs anew.', '#ffb35a');
  Saves.save();
}
function startFight() {
  G.fight = true; Boss.start(); Sfx.setDrone(true);
  UI.banner(Boss.name, '#c792ff', Boss.title);
  G.bullets = [];
}

// ---------- update ----------
function update(dt) {
  G.t += dt; G.playTime += dt;
  const P = G.player;
  updatePlayer(dt);
  // interact
  G.nearFire = World.bonfires.find((b) => b.lit && hyp(b.x - P.x, b.y - P.y) < 170) || null;
  if (Input.hit('KeyE') && !P.dead && !G.fight) {
    const b = World.bonfires.find((b) => hyp(b.x - P.x, b.y - P.y) < 75);
    if (b) {
      if (G.mobs.some((m) => !m.dead && m.aggro && hyp(m.x - P.x, m.y - P.y) < 600)) { UI.toast('You cannot rest while hunted', '#ff8080'); Sfx.play('deny'); }
      else rest(b);
    }
  }
  if (!G.bossDead && !G.fight && !P.dead && hyp(P.x - World.arena.x, P.y - World.arena.y) < World.arena.r - 70) startFight();
  for (const m of G.mobs) if (!m.dead && (m.aggro || hyp(m.x - P.x, m.y - P.y) < 1300)) updateMob(m, dt);
  // mob separation
  for (let i = 0; i < G.mobs.length; i++) { const a = G.mobs[i]; if (a.dead || !a.aggro) continue; for (let j = i + 1; j < G.mobs.length; j++) { const b = G.mobs[j]; if (b.dead) continue; const dx = b.x - a.x, dy = b.y - a.y, d = hyp(dx, dy), m = a.r + b.r; if (d < m && d > 0.01) { const p = (m - d) / 2; a.x -= (dx / d) * p; a.y -= (dy / d) * p; b.x += (dx / d) * p; b.y += (dy / d) * p; } } }
  G.mobs = G.mobs.filter((m) => !m.dead || !m.arena);
  if (G.fight || Boss.state === 'dying') Boss.update(dt);
  for (const n of G.nodes) { n.shake = Math.max(0, n.shake - dt); n.denyT -= dt; }
  updateBullets(dt); updateHazards(dt); updateFx(dt);
  // ambient motes
  const inA = hyp(Cam.x - World.arena.x, Cam.y - World.arena.y) < World.arena.r + 300;
  while (G.motes.length < 45) G.motes.push({ x: Cam.x + rnd(-VW, VW) / Cam.zoom * 0.6, y: Cam.y + rnd(-VH, VH) / Cam.zoom * 0.6, vx: rnd(-12, 12), vy: rnd(-18, 4), life: rnd(3, 7), max: 7, ph: rnd(TAU), c: inA ? pick(['#b36bff', '#ff6ad5']) : pick(['#7fffd4', '#b8ff9c', '#ffe9a0']) });
  for (let i = G.motes.length - 1; i >= 0; i--) { const m = G.motes[i]; m.life -= dt; m.x += (m.vx + Math.sin(G.t + m.ph) * 10) * dt; m.y += m.vy * dt; if (m.life <= 0 || Math.abs(m.x - Cam.x) > VW / Cam.zoom) G.motes.splice(i, 1); }
}

// ---------- render ----------
function render(dt) {
  const P = G.player;
  // camera
  let tx, ty, tz = VH / 700;
  if (G.mode === 'title') {
    const t = performance.now() / 1000, path = World.pts, L = path.length - 3;
    const f = ((t * 0.018) % 1) * (L - 1), i = Math.floor(f), k = f - i;
    tx = lerp(path[i].x, path[i + 1].x, k) * TILE; ty = lerp(path[i].y, path[i + 1].y, k) * TILE; tz = VH / 900;
    Cam.x = lerp(Cam.x || tx, tx, 0.05); Cam.y = lerp(Cam.y || ty, ty, 0.05);
  } else {
    const m = screenToWorld(Input.mx, Input.my), lead = 0.16;
    tx = P.x + clamp((m.x - P.x) * lead, -140, 140); ty = P.y + clamp((m.y - P.y) * lead, -110, 110);
    if (G.fight) { tz = Math.min(VH / 1080, VW / 1700); tx = lerp(tx, World.arena.x, 0.25); ty = lerp(ty, World.arena.y, 0.25); }
    const k = 1 - Math.pow(0.0008, dt);
    Cam.x = lerp(Cam.x, tx, k); Cam.y = lerp(Cam.y, ty, k);
  }
  Cam.zoom = lerp(Cam.zoom, clamp(tz, 0.55, 1.6), 1 - Math.pow(0.05, dt));
  G.shake = Math.max(0, G.shake - dt * 2.2);
  G.hurtFlash = Math.max(0, G.hurtFlash - dt * 2.5);
  const sh = G.shake * G.shake * 18, sx = rnd(-sh, sh), sy = rnd(-sh, sh);
  const z = Cam.zoom, ox = VW / 2 - (Cam.x + sx) * z, oy = VH / 2 - (Cam.y + sy) * z;

  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#03050a'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.setTransform(DPR * z, 0, 0, DPR * z, DPR * ox, DPR * oy);
  ctx.imageSmoothingEnabled = true;
  const vx0 = Cam.x - VW / 2 / z - 60, vx1 = Cam.x + VW / 2 / z + 60, vy0 = Cam.y - VH / 2 / z - 60, vy1 = Cam.y + VH / 2 / z + 60;
  const inView = (x, y, m = 0) => x > vx0 - m && x < vx1 + m && y > vy0 - m && y < vy1 + m;
  // terrain
  const S = CH * TILE;
  for (let cy = Math.max(0, Math.floor(vy0 / S)); cy <= Math.min(Math.ceil(HT / CH) - 1, Math.floor(vy1 / S)); cy++)
    for (let cx = Math.max(0, Math.floor(vx0 / S)); cx <= Math.min(Math.ceil(WT / CH) - 1, Math.floor(vx1 / S)); cx++)
      ctx.drawImage(getChunk(cx, cy), cx * S, cy * S, S + 0.5, S + 0.5);
  const A = World.arena;
  if (inView(A.x, A.y, A.r)) drawArena(ctx);
  drawGates(ctx);
  // hazards
  for (const h of G.hazards) drawHazard(ctx, h);
  // y-sorted entities
  const list = [];
  for (const n of G.nodes) if (inView(n.x, n.y)) list.push([n.y, 0, n]);
  for (const m of G.mobs) if (!m.dead && inView(m.x, m.y)) list.push([m.y, 1, m]);
  for (const b of World.bonfires) if (inView(b.x, b.y)) list.push([b.y, 2, b]);
  if (P && G.mode === 'play') list.push([P.y, 3, P]);
  list.sort((a, b) => a[0] - b[0]);
  for (const [, k, e] of list) { if (k === 0) drawNode(ctx, e); else if (k === 1) drawMob(ctx, e); else if (k === 2) drawBonfire(ctx, e); else drawPlayer(ctx, e); }
  if (G.mode === 'play' && inView(World.door.x, World.door.y, 200)) drawDoor(ctx);
  Boss.draw(ctx);
  // drops
  ctx.globalCompositeOperation = 'lighter';
  for (const d of G.drops) { const c = ITEMS[d.id].color, s = 16 + Math.sin(G.t * 6 + d.x) * 3; ctx.drawImage(Sprites.glow(c), d.x - s, d.y - s - 4, s * 2, s * 2); }
  ctx.globalCompositeOperation = 'source-over';
  for (const d of G.drops) { ctx.fillStyle = ITEMS[d.id].color; ctx.beginPath(); ctx.arc(d.x, d.y - 4, 3.5, 0, TAU); ctx.fill(); }
  // bombs & knives
  for (const b of G.bombs) {
    const blink = b.t > b.fly && Math.floor(b.t * 14) % 2;
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(b.x, b.y, 8, 4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = blink ? '#fff' : '#2a3a2c'; ctx.beginPath(); ctx.arc(b.x, b.y - (b.z || 0) - 6, 8, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#9cff6e'; ctx.lineWidth = 2; ctx.stroke();
    if (b.t > b.fly) { ctx.strokeStyle = `rgba(156,255,110,${0.3 + 0.3 * Math.sin(b.t * 30)})`; ctx.beginPath(); ctx.arc(b.tx, b.ty, 105, 0, TAU); ctx.stroke(); }
  }
  for (const b of G.pbullets) { ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.ang); ctx.fillStyle = '#e8eef6'; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -3); ctx.lineTo(-6, 3); ctx.closePath(); ctx.fill(); ctx.restore(); }
  // bullets + particles (additive)
  ctx.globalCompositeOperation = 'lighter';
  for (const b of G.bullets) { if (!inView(b.x, b.y)) continue; const s = b.r * 3.4; ctx.drawImage(Sprites.glow(b.color), b.x - s, b.y - s, s * 2, s * 2); }
  for (const p of G.particles) {
    const k = p.life / p.max;
    if (p.ring) { ctx.globalAlpha = k; ctx.strokeStyle = p.color; ctx.lineWidth = p.w * k + 0.5; ctx.beginPath(); ctx.arc(p.x, p.y, lerp(p.r, p.r0, k * k), 0, TAU); ctx.stroke(); continue; }
    if (!inView(p.x, p.y)) continue;
    const s = p.size * (0.5 + k) * 2.2; ctx.globalAlpha = Math.min(1, k * 1.5);
    ctx.drawImage(Sprites.glow(p.color), p.x - s, p.y - s, s * 2, s * 2);
  }
  ctx.globalAlpha = 1;
  for (const m of G.motes) { const a = Math.min(1, m.life, (m.max - m.life)) * (0.5 + 0.5 * Math.sin(G.t * 3 + m.ph)); ctx.globalAlpha = a * 0.8; ctx.drawImage(Sprites.glow(m.c), m.x - 6, m.y - 6, 12, 12); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  for (const b of G.bullets) { if (!inView(b.x, b.y)) continue; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.55, 0, TAU); ctx.fill(); }
  if (P && P.swing) drawSwing(ctx, P);

  // lighting
  drawLighting(z, ox, oy);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(lightC, 0, 0, cv.width, cv.height);
  ctx.setTransform(DPR * z, 0, 0, DPR * z, DPR * ox, DPR * oy);
  // colored glows on top
  ctx.globalCompositeOperation = 'lighter';
  for (const b of World.bonfires) if (inView(b.x, b.y, 200)) { const f = b.lit ? 0.32 + Math.sin(G.t * 9 + b.x) * 0.04 : 0.06; ctx.globalAlpha = f; ctx.drawImage(Sprites.glow('#ff8a2a'), b.x - 180, b.y - 190, 360, 360); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  // texts
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const t of G.texts) {
    ctx.globalAlpha = Math.min(1, t.life * 2.5);
    ctx.font = `700 ${t.size}px Inter, system-ui, sans-serif`;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(t.txt, t.x, t.y);
    ctx.fillStyle = t.color; ctx.fillText(t.txt, t.x, t.y);
  }
  ctx.globalAlpha = 1;
  // mob hp bars
  for (const m of G.mobs) if (!m.dead && m.hurtT > 0 && inView(m.x, m.y)) {
    const w = m.r * 2.4, x = m.x - w / 2, y = m.y - m.r - 14;
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 1, y - 1, w + 2, 5);
    ctx.fillStyle = m.def.color; ctx.fillRect(x, y, w * Math.max(0, m.hp / m.maxHp), 3);
  }
  // cursor reticle
  if (G.mode === 'play' && P && !P.dead && !G.invOpen) {
    const w = screenToWorld(Input.mx, Input.my);
    ctx.strokeStyle = 'rgba(255,240,210,.7)'; ctx.lineWidth = 1.5 / z;
    ctx.beginPath(); ctx.arc(w.x, w.y, 9 / z, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(w.x, w.y, 1.5 / z, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill();
  }
}

function drawLighting(z, ox, oy) {
  const P = G.player, A = World.arena;
  const dA = P && G.mode === 'play' ? hyp(P.x - A.x, P.y - A.y) : hyp(Cam.x - A.x, Cam.y - A.y);
  const ak = clamp(1 - (dA - A.r) / 500, 0, 1);
  const dark = lerp(0.87, G.fight ? 0.5 : 0.66, ak);
  const g = lctx, s = 0.5;
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, lightC.width, lightC.height);
  g.fillStyle = `rgba(${lerp(3, 10, ak) | 0},${lerp(5, 4, ak) | 0},${lerp(12, 22, ak) | 0},${dark})`;
  g.fillRect(0, 0, lightC.width, lightC.height);
  g.globalCompositeOperation = 'destination-out';
  const L = (x, y, r, a = 1) => { const px = (x * z + ox) * s, py = (y * z + oy) * s, pr = r * z * s; if (px < -pr || py < -pr || px > lightC.width + pr || py > lightC.height + pr) return; g.globalAlpha = a; g.drawImage(Sprites.light, px - pr, py - pr, pr * 2, pr * 2); };
  if (P && G.mode === 'play' && !P.dead) { L(P.x, P.y, 360, 1); L(P.x, P.y, 160, 1); }
  if (G.mode === 'title') L(Cam.x, Cam.y, 700, 0.9);
  for (const b of World.bonfires) if (b.lit) L(b.x, b.y, 330 + Math.sin(G.t * 9 + b.x) * 12, 1); else L(b.x, b.y, 90, 0.6);
  for (const n of G.nodes) if (!n.broken && (n.type === 'crystal' || n.type === 'bloom')) L(n.x, n.y, n.type === 'crystal' ? 120 : 70, 0.7);
  for (const b of G.bullets) L(b.x, b.y, b.r * 7, 0.55);
  for (const h of G.hazards) L(h.x, h.y, h.r * 1.6, h.type === 'fire' ? 0.6 : 0.35);
  for (const m of G.mobs) if (!m.dead && m.state === 'wind') L(m.x, m.y, 90, 0.5);
  if (Boss.alive && ak > 0) L(Boss.x, Boss.y, 420 + Boss.charge * 150, 0.8);
  if (Boss.alive) for (const tl of Boss.tele) if (tl.type === 'beam') for (let d = 80; d < 1400; d += 120) L(Boss.x + Math.cos(tl.ang) * d, Boss.y + Math.sin(tl.ang) * d, 110, 0.8);
  let n = 0; for (const p of G.particles) if (!p.ring && (n++ & 3) === 0) L(p.x, p.y, p.size * 8, 0.35 * (p.life / p.max));
  if (G.bossDead && hyp(World.door.x - Cam.x, World.door.y - Cam.y) < 1200) L(World.door.x, World.door.y, 260, 0.8);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}

function drawArena(g) {
  const A = World.arena, t = G.t, col = G.bossDead ? '#f0c27a' : Boss.col || '#b36bff';
  g.save(); g.translate(A.x, A.y);
  g.globalCompositeOperation = 'lighter';
  const pulse = G.fight ? 0.5 + 0.2 * Math.sin(t * 2) : 0.22;
  g.strokeStyle = col; g.globalAlpha = pulse;
  g.lineWidth = 3; g.beginPath(); g.arc(0, 0, A.r - 30, 0, TAU); g.stroke();
  g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, A.r - 46, 0, TAU); g.stroke();
  g.beginPath(); g.arc(0, 0, A.r * 0.42, 0, TAU); g.stroke();
  g.globalAlpha = pulse * 0.7;
  g.rotate(t * 0.08);
  for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; g.beginPath(); g.moveTo(Math.cos(a) * (A.r - 46), Math.sin(a) * (A.r - 46)); g.lineTo(Math.cos(a) * (A.r - (i % 4 ? 58 : 78)), Math.sin(a) * (A.r - (i % 4 ? 58 : 78))); g.stroke(); }
  g.rotate(-t * 0.2);
  g.beginPath(); for (let i = 0; i <= 7; i++) { const a = ((i * 3) / 7) * TAU; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * A.r * 0.42, Math.sin(a) * A.r * 0.42); } g.stroke();
  g.restore();
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
function drawGates(g) {
  const t = G.t, W = World, A = W.arena;
  const wall = (x, col) => {
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) { const yy = A.y - 100 + i * 25, a = 0.25 + 0.15 * Math.sin(t * 3 + i); g.globalAlpha = a; g.drawImage(Sprites.glow(col), x - 40 + Math.sin(t * 2 + i) * 8, yy - 40, 80, 80); }
    g.globalAlpha = 0.8; g.strokeStyle = col; g.lineWidth = 2;
    g.beginPath(); for (let yy = -100; yy <= 100; yy += 8) g.lineTo(x + Math.sin(yy * 0.08 + t * 6) * 6, A.y + yy); g.stroke();
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  };
  if (G.fight) wall(W.gateX, Boss.col);
  if (!G.bossDead) wall(W.exitX, '#7a6aa0');
}
function drawDoor(g) {
  const d = World.door, t = G.t;
  g.fillStyle = '#0d0b14'; g.fillRect(d.x - 18, d.y - 90, 40, 180);
  g.strokeStyle = G.bossDead ? '#f0c27a' : '#554a70'; g.lineWidth = 3; g.strokeRect(d.x - 18, d.y - 90, 40, 180);
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5 + 0.3 * Math.sin(t * 2);
  g.drawImage(Sprites.glow(G.bossDead ? '#f0c27a' : '#554a70'), d.x - 60, d.y - 60, 120, 120);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.strokeStyle = '#ffe2a8'; g.lineWidth = 2; g.beginPath(); g.arc(d.x + 2, d.y, 12, 0, TAU); g.moveTo(d.x + 2, d.y - 30); g.lineTo(d.x + 2, d.y + 30); g.stroke();
}
function drawHazard(g, h) {
  if (h.type === 'blast') {
    const k = 1 - h.warn / h.max;
    g.fillStyle = `rgba(255,60,120,${0.06 + k * 0.12})`; g.beginPath(); g.arc(h.x, h.y, h.r, 0, TAU); g.fill();
    g.strokeStyle = h.color; g.globalAlpha = 0.5 + 0.5 * k; g.lineWidth = 2; g.beginPath(); g.arc(h.x, h.y, h.r, 0, TAU); g.stroke();
    g.fillStyle = h.color; g.globalAlpha = 0.25 + k * 0.3; g.beginPath(); g.arc(h.x, h.y, h.r * k, 0, TAU); g.fill(); g.globalAlpha = 1;
  } else {
    const k = Math.min(1, h.life / 0.4, (h.max - h.life) / 0.15 + 0.3);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.55 * k;
    g.drawImage(Sprites.glow(h.color), h.x - h.r * 1.5, h.y - h.r * 1.5, h.r * 3, h.r * 3);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
}
function drawShadow(g, x, y, r) { g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x + 2, y + r * 0.55, r * 1.1, r * 0.5, 0, 0, TAU); g.fill(); }

function drawNode(g, n) {
  const sx = n.shake > 0 ? Math.sin(G.t * 90) * n.shake * 14 : 0, x = n.x + sx, y = n.y;
  const r = n.def.r;
  if (n.broken) {
    if (n.type === 'tree') { g.fillStyle = '#3a2817'; g.beginPath(); g.arc(x, y, 7, 0, TAU); g.fill(); g.fillStyle = '#6a4a2c'; g.beginPath(); g.arc(x, y, 4, 0, TAU); g.fill(); }
    return;
  }
  if (n.type === 'tree') {
    drawShadow(g, x + 4, y - 2, r * 1.05);
    g.fillStyle = '#3a2817'; g.fillRect(x - 4, y - 6, 8, 14);
    const sway = Math.sin(G.t * 1.2 + n.ph) * 2;
    for (const [dx, dy, rr, l] of [[0, -18, 1.25, 12], [-8, -12, 0.9, 15], [9, -13, 0.9, 16], [1, -24, 0.8, 19]]) {
      const gr = g.createRadialGradient(x + dx - 5 + sway, y + dy - 6, 2, x + dx + sway, y + dy, r * rr);
      gr.addColorStop(0, `hsl(150,38%,${l + 8}%)`); gr.addColorStop(1, `hsl(165,40%,${l - 6}%)`);
      g.fillStyle = gr; g.beginPath(); g.arc(x + dx + sway, y + dy, r * rr, 0, TAU); g.fill();
    }
  } else if (n.type === 'bush') {
    drawShadow(g, x, y + 2, r);
    for (const [dx, dy, rr] of [[-6, 0, 0.75], [6, 1, 0.75], [0, -5, 0.8]]) { g.fillStyle = '#2f6b3a'; g.beginPath(); g.arc(x + dx, y + dy, r * rr, 0, TAU); g.fill(); g.fillStyle = '#4b9a55'; g.beginPath(); g.arc(x + dx - 2, y + dy - 2, r * rr * 0.5, 0, TAU); g.fill(); }
    g.fillStyle = '#a8e090'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(x - 6 + i * 6, y - 3 + (i % 2) * 5, 1.5, 0, TAU); g.fill(); }
  } else if (n.type === 'rock') {
    drawShadow(g, x + 3, y, r);
    g.fillStyle = '#585d68'; g.beginPath(); g.moveTo(x - r, y + 6); g.lineTo(x - r * 0.6, y - r * 0.8); g.lineTo(x + r * 0.4, y - r); g.lineTo(x + r, y - 2); g.lineTo(x + r * 0.6, y + r * 0.6); g.lineTo(x - r * 0.5, y + r * 0.65); g.closePath(); g.fill();
    g.fillStyle = '#8a909c'; g.beginPath(); g.moveTo(x - r * 0.6, y - r * 0.8); g.lineTo(x + r * 0.4, y - r); g.lineTo(x + r * 0.1, y - 2); g.lineTo(x - r * 0.4, y - 1); g.closePath(); g.fill();
  } else if (n.type === 'crystal') {
    drawShadow(g, x, y, r);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5 + 0.2 * Math.sin(G.t * 2 + n.ph);
    g.drawImage(Sprites.glow('#3fd8ff'), x - 50, y - 60, 100, 100); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    for (const [dx, h, w, a] of [[-9, 26, 7, -0.3], [8, 22, 6, 0.35], [0, 36, 8, 0]]) {
      g.save(); g.translate(x + dx, y + 6); g.rotate(a);
      g.fillStyle = '#1d6f86'; g.beginPath(); g.moveTo(-w, 0); g.lineTo(-w, -h + w); g.lineTo(0, -h); g.lineTo(w, -h + w); g.lineTo(w, 0); g.closePath(); g.fill();
      g.fillStyle = '#7ff6ff'; g.beginPath(); g.moveTo(0, -h); g.lineTo(w, -h + w); g.lineTo(w, 0); g.lineTo(0, 0); g.closePath(); g.fill();
      g.restore();
    }
  } else if (n.type === 'bloom') {
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.6 + 0.25 * Math.sin(G.t * 3 + n.ph);
    g.drawImage(Sprites.glow('#ff5ac8'), x - 26, y - 30, 52, 52); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.strokeStyle = '#2f6b3a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + 6); g.lineTo(x, y - 4); g.stroke();
    g.fillStyle = '#ff7ad9'; for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + G.t * 0.3; g.beginPath(); g.ellipse(x + Math.cos(a) * 5, y - 6 + Math.sin(a) * 5, 5, 3, a, 0, TAU); g.fill(); }
    g.fillStyle = '#fff3a0'; g.beginPath(); g.arc(x, y - 6, 2.5, 0, TAU); g.fill();
  }
}

function drawMob(g, m) {
  const t = G.t, P = G.player;
  let x = m.x, y = m.y;
  const wind = m.state === 'wind';
  if (wind) { x += rnd(-1.5, 1.5); y += rnd(-1.5, 1.5); }
  if (m.spawnT > 0) { g.globalAlpha = 1 - m.spawnT / 0.6; }
  drawShadow(g, x, y, m.r);
  const flash = m.flash > 0.5;
  const fa = m.face;
  // telegraphs
  if (wind && m.type === 'husk') {
    g.fillStyle = `rgba(255,60,60,${0.15 + (1 - m.t / 0.42) * 0.25})`;
    g.save(); g.translate(m.x, m.y); g.rotate(m.aim); g.fillRect(0, -m.r * 0.8, 130, m.r * 1.6); g.restore();
  }
  if (wind && m.type === 'brute') {
    const k = 1 - m.t / 0.85;
    g.fillStyle = `rgba(255,140,40,${0.08 + k * 0.15})`; g.beginPath(); g.arc(m.sx, m.sy, 105, 0, TAU); g.fill();
    g.strokeStyle = `rgba(255,170,80,${0.4 + k * 0.6})`; g.lineWidth = 2; g.beginPath(); g.arc(m.sx, m.sy, 105, 0, TAU); g.stroke();
    g.fillStyle = `rgba(255,170,80,${0.2 + k * 0.2})`; g.beginPath(); g.arc(m.sx, m.sy, 105 * k, 0, TAU); g.fill();
  }
  if (m.type === 'husk') {
    const hunch = m.state === 'lunge' ? 1.25 : wind ? 0.85 : 1 + Math.sin(m.bob) * 0.05;
    g.save(); g.translate(x, y); g.rotate(fa);
    g.fillStyle = flash ? '#fff' : '#1a1418';
    g.beginPath(); g.ellipse(0, 0, m.r * hunch, m.r * 0.85, 0, 0, TAU); g.fill();
    g.strokeStyle = flash ? '#fff' : wind ? '#ff6060' : '#3a2428'; g.lineWidth = 2;
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(-m.r * 0.6, i * 4); g.lineTo(-m.r * 1.25, i * 6 + Math.sin(t * 8 + i) * 2); g.stroke(); }
    g.restore();
    const ex = x + Math.cos(fa) * m.r * 0.55, ey = y + Math.sin(fa) * m.r * 0.55, px = -Math.sin(fa) * 4, py = Math.cos(fa) * 4;
    g.globalCompositeOperation = 'lighter';
    g.drawImage(Sprites.glow('#ff3030'), ex - 12, ey - 12, 24, 24);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#ffb0a0'; g.beginPath(); g.arc(ex + px, ey + py, 1.8, 0, TAU); g.arc(ex - px, ey - py, 1.8, 0, TAU); g.fill();
  } else if (m.type === 'spitter') {
    const puff = wind ? 1 + (1 - m.t / 0.5) * 0.35 : 1 + Math.sin(m.bob * 0.7) * 0.06;
    g.fillStyle = flash ? '#fff' : '#141a16'; g.beginPath(); g.arc(x, y, m.r, 0, TAU); g.fill();
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = wind ? 0.9 : 0.5;
    g.drawImage(Sprites.glow('#5dff70'), x - m.r * 1.8 * puff, y - m.r * 1.8 * puff - 3, m.r * 3.6 * puff, m.r * 3.6 * puff);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.fillStyle = flash ? '#fff' : '#2c7a38'; g.beginPath(); g.arc(x - Math.cos(fa) * 3, y - Math.sin(fa) * 3 - 2, m.r * 0.62 * puff, 0, TAU); g.fill();
    g.fillStyle = '#d0ffd0'; g.beginPath(); g.arc(x + Math.cos(fa) * m.r * 0.75, y + Math.sin(fa) * m.r * 0.75, 3.5, 0, TAU); g.fill();
  } else if (m.type === 'brute') {
    g.save(); g.translate(x, y); g.rotate(fa);
    const raise = wind ? (1 - m.t / 0.85) : 0;
    g.fillStyle = flash ? '#fff' : '#18120e';
    g.beginPath(); g.roundRect(-m.r, -m.r * 0.9, m.r * 1.8, m.r * 1.8, 10); g.fill();
    g.strokeStyle = flash ? '#fff' : '#ff8a30'; g.lineWidth = 2; g.globalAlpha = 0.6 + raise * 0.4;
    g.beginPath(); g.moveTo(-m.r * 0.6, -m.r * 0.5); g.lineTo(-m.r * 0.1, -m.r * 0.1); g.lineTo(-m.r * 0.5, m.r * 0.4); g.moveTo(m.r * 0.1, -m.r * 0.6); g.lineTo(m.r * 0.3, 0); g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = flash ? '#fff' : '#2a1f18';
    for (const s of [-1, 1]) { g.beginPath(); g.arc(m.r * 0.6 + raise * 10, s * m.r * (1.05 - raise * 0.4), m.r * 0.42, 0, TAU); g.fill(); }
    g.restore();
    const ex = x + Math.cos(fa) * m.r * 0.6, ey = y + Math.sin(fa) * m.r * 0.6;
    g.globalCompositeOperation = 'lighter'; g.drawImage(Sprites.glow('#ff9a3c'), ex - 16, ey - 16, 32, 32); g.globalCompositeOperation = 'source-over';
  }
  g.globalAlpha = 1;
}

function drawBonfire(g, b) {
  const t = G.t;
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; g.fillStyle = '#3a3a44'; g.beginPath(); g.arc(b.x + Math.cos(a) * 16, b.y + Math.sin(a) * 10, 5, 0, TAU); g.fill(); }
  g.strokeStyle = '#3a2614'; g.lineWidth = 5; g.beginPath(); g.moveTo(b.x - 11, b.y + 5); g.lineTo(b.x + 11, b.y - 5); g.moveTo(b.x - 11, b.y - 5); g.lineTo(b.x + 11, b.y + 5); g.stroke();
  // a blade planted in the fire
  g.fillStyle = '#9aa0ab'; g.fillRect(b.x - 1.5, b.y - 34, 3, 30); g.fillStyle = '#4a3a2a'; g.fillRect(b.x - 6, b.y - 36, 12, 3);
  if (!b.lit) { g.fillStyle = 'rgba(255,120,40,.4)'; g.beginPath(); g.arc(b.x, b.y, 4, 0, TAU); g.fill(); return; }
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const f = Math.sin(t * 11 + i * 1.7), h = 22 + f * 5 + i * 2;
    g.globalAlpha = 0.5; g.drawImage(Sprites.glow(i < 2 ? '#ff6a1a' : '#ffc060'), b.x - 12 + i * 2 + Math.sin(t * 7 + i) * 3, b.y - h, 22 - i * 2, h + 4);
  }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  if (Math.random() < 0.3) G.particles.push({ x: b.x + rnd(-8, 8), y: b.y - 10, vx: rnd(-15, 15), vy: rnd(-90, -40), life: rnd(0.6, 1.2), max: 1.2, size: 2.5, color: '#ff9a40', drag: 0.5, grav: -20 });
}

function drawPlayer(g, P) {
  const t = G.t;
  if (P.dead) return;
  for (const tr of P.trail) { g.globalAlpha = tr.life * 1.6; g.fillStyle = '#6fb8ff'; g.beginPath(); g.arc(tr.x, tr.y, P.r, 0, TAU); g.fill(); }
  g.globalAlpha = P.iframe > 0 && P.dodgeT <= 0 && Math.floor(t * 20) % 2 ? 0.4 : 1;
  drawShadow(g, P.x, P.y, P.r);
  const f = P.face, bob = Math.sin(P.step) * 1.5;
  // cloak
  g.save(); g.translate(P.x, P.y + bob * 0.3); g.rotate(f);
  g.fillStyle = '#1c2230'; g.beginPath(); g.moveTo(-P.r * 1.3, -P.r * 0.9 + bob); g.quadraticCurveTo(-P.r * 0.2, 0, -P.r * 1.3, P.r * 0.9 - bob); g.lineTo(0, P.r); g.lineTo(0, -P.r); g.closePath(); g.fill();
  g.fillStyle = '#2b3446'; g.beginPath(); g.arc(0, 0, P.r, 0, TAU); g.fill();
  g.strokeStyle = '#f0c27a'; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, P.r, -1.1, 1.1); g.stroke();
  // weapon at rest
  const w = weapon();
  if (!P.swing) {
    g.strokeStyle = w.color; g.lineWidth = w.tier >= 3 ? 3 : 4; g.lineCap = 'round';
    const L = w.range * 0.42;
    g.beginPath(); g.moveTo(4, P.r * 0.8); g.lineTo(4 + L * 0.8, P.r * 0.8 + L * 0.35); g.stroke();
  }
  // head/hood
  g.fillStyle = '#d9cbb0'; g.beginPath(); g.arc(3, 0, P.r * 0.55, 0, TAU); g.fill();
  g.fillStyle = '#12151d'; g.beginPath(); g.arc(1, 0, P.r * 0.55, Math.PI * 0.5, Math.PI * 1.5); g.fill();
  g.restore();
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.18; g.drawImage(Sprites.glow('#ffe0a0'), P.x - 30, P.y - 30, 60, 60); g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
}
function drawSwing(g, P) {
  const s = P.swing, w = s.w, k = s.t / s.dur;
  const a0 = s.ang - (w.arc / 2) * s.dir, a1 = s.ang + (w.arc / 2) * s.dir;
  const cur = lerp(a0, a1, Math.min(1, k * 1.4));
  const R = w.range + P.r;
  g.save(); g.translate(P.x, P.y);
  g.globalCompositeOperation = 'lighter';
  const n = 10;
  for (let i = 0; i < n; i++) {
    const ta = lerp(a0, cur, i / n), tb = lerp(a0, cur, (i + 1) / n);
    g.globalAlpha = (1 - k) * (i / n) * 0.9;
    g.strokeStyle = w.color; g.lineWidth = 10 * (i / n) + 2;
    g.beginPath(); g.arc(0, 0, R * 0.82, Math.min(ta, tb), Math.max(ta, tb)); g.stroke();
  }
  g.globalAlpha = 1 - k; g.strokeStyle = '#ffffff'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(Math.cos(cur) * P.r, Math.sin(cur) * P.r); g.lineTo(Math.cos(cur) * R, Math.sin(cur) * R); g.stroke();
  g.restore();
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}

// ---------- loop ----------
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  if (G.mode === 'play') {
    if (Input.hit('KeyP')) Pause.toggle();
    else if (Input.hit('Escape')) { if (G.invOpen) UI.toggleInv(false); else Pause.toggle(); }
    if (!G.paused && Input.hit('Tab', 'KeyI')) UI.toggleInv();
    if (G.player.dead && G.player.deadT > 1.3 && Input.hit('Enter', 'KeyR') && !$('#death').classList.contains('hidden')) respawn();
    if (G.slowT > 0) { G.slowT -= dt; if (G.slowT <= 0) G.slow = 1; }
    if (!G.invOpen && !G.paused) {
      if (G.hitstop > 0) G.hitstop -= dt;
      else update(dt * G.slow);
    }
    UI.hud();
  } else { G.t += dt; updateFx(dt); }
  render(dt);
  Input.endFrame();
  requestAnimationFrame(frame);
}

genWorld(7331);
Boss.reset();
G.nodes = World.nodeSpawns.map((s) => ({ ...s, def: NODES[s.type], hp: 1, broken: false, shake: 0, denyT: 0, ph: rnd(TAU) }));
G.mobs = World.mobSpawns.map((s) => makeMob(s.type, s.x, s.y));
UI.init();
SlotUI.init();
Pause.init();
requestAnimationFrame(frame);
