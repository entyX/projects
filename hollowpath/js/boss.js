'use strict';
// KAELITH, THE SHATTERED ORBIT — a hovering core wrapped in rotating plates.
const PHASE_COL = ['', '#b36bff', '#ff4fd8', '#ff3048'];
const Boss = {
  name: 'KAELITH', title: 'The Shattered Orbit',
  reset() {
    const A = World.arena;
    Object.assign(this, {
      x: A.x + 160, y: A.y, r: 44, maxHp: 3400, hp: 3400, ghost: 3400, phase: 1, state: 'dormant', t: 0, atk: null,
      rot: 0, rot2: 0, eye: Math.PI, flash: 0, inv: false, charge: 0, last: '', gap: 1.4, summonCd: 8, alive: !G.bossDead, active: false,
      tele: [], col: PHASE_COL[1], mx: A.x, my: A.y, dieT: 0, hover: 0, rage: 0,
    });
  },
  start() { this.state = 'intro'; this.t = 0; this.active = true; },
  hurt(dmg, ang) {
    if (!this.alive || this.state === 'dying' || this.state === 'intro') return;
    if (this.inv) { burst(this.x + Math.cos(ang + Math.PI) * this.r, this.y + Math.sin(ang + Math.PI) * this.r, 4, '#ffffff', 160, 3, 0.25); floatText(this.x, this.y - 60, 'IMMUNE', '#bbb', 12); return; }
    this.hp -= dmg; this.flash = 1;
    floatText(this.x + rnd(-20, 20), this.y - this.r - 10, Math.round(dmg), '#fff2c8', 17);
    burst(this.x - Math.cos(ang) * this.r * 0.6, this.y - Math.sin(ang) * this.r * 0.6, 7, this.col, 260, 3.5, 0.4, { ang: ang + Math.PI, spread: 1.6 });
    Sfx.play('hit');
    if (this.phase === 1 && this.hp <= this.maxHp * 0.66) this.transition(2);
    else if (this.phase === 2 && this.hp <= this.maxHp * 0.33) this.transition(3);
    if (this.hp <= 0) this.die();
  },
  transition(p) {
    this.phase = p; this.atk = { name: 'trans', t: 0, done: [] }; this.state = 'attack'; this.inv = true; this.tele = [];
    G.hazards.length = 0;
  },
  die() {
    this.hp = 0; this.state = 'dying'; this.dieT = 0; this.inv = true; this.tele = [];
    for (const b of G.bullets) burst(b.x, b.y, 2, b.color, 80, 3, 0.4);
    G.bullets.length = 0; G.hazards.length = 0;
    for (const m of G.mobs) if (m.arena && !m.dead) hurtMob(m, 9999, 0, 0);
    G.slow = 0.3; G.slowT = 2.2; Sfx.setDrone(false); Sfx.play('roar');
  },
  pickAttack() {
    const p = this.phase;
    let pool = ['nova', 'spiral', 'lunge', 'rain'];
    if (p >= 2) pool.push('snipe', 'orbit', 'lunge');
    if (p >= 2 && this.summonCd <= 0) pool.push('summon');
    if (p >= 3) pool.push('lasers', 'lasers', 'snipe');
    pool = pool.filter((a) => a !== this.last);
    const name = pick(pool);
    this.last = name;
    this.atk = { name, t: 0, i: 0, sub: 'start' };
    this.state = 'attack';
  },
  end() { this.atk = null; this.state = 'idle'; this.t = 0; this.tele = []; this.charge = 0; this.gap = [0, 1.15, 0.8, 0.55][this.phase] + rnd(0, 0.3); this.newMove(); },
  newMove() { const A = World.arena, a = rnd(TAU), r = rnd(0, A.r * 0.45); this.mx = A.x + Math.cos(a) * r; this.my = A.y + Math.sin(a) * r; },
  ring(n, off, spd, dmg = 18, r = 9, col = this.col, extra) { for (let i = 0; i < n; i++) fireBullet(this.x, this.y, off + (i / n) * TAU, spd, dmg, col, r, extra); Sfx.play('shoot', 0.05); },
  aimAt(lead = 0.35, spd = 500) {
    const P = G.player, d = hyp(P.x - this.x, P.y - this.y), t = (d / spd) * lead;
    return Math.atan2(P.y + P.vy * t - this.y, P.x + P.vx * t - this.x);
  },
  update(dt) {
    if (!this.alive) return;
    const P = G.player, A = World.arena, ph = this.phase;
    this.flash = Math.max(0, this.flash - dt * 7);
    this.ghost = this.ghost > this.hp ? Math.max(this.hp, this.ghost - this.maxHp * 0.12 * dt) : this.hp;
    this.col = PHASE_COL[ph];
    this.rot += dt * (0.6 + ph * 0.35) * (this.state === 'dormant' ? 0.3 : 1);
    this.rot2 -= dt * (1.1 + ph * 0.4);
    this.hover += dt;
    this.summonCd -= dt;
    const toP = Math.atan2(P.y - this.y, P.x - this.x);
    this.eye += angDiff(this.eye, toP) * Math.min(1, dt * 8);
    for (const t of this.tele) t.t += dt;
    if (this.state === 'dormant') return;

    if (this.state === 'intro') {
      this.t += dt;
      if (this.t > 0.9 && !this.roared) { this.roared = true; Sfx.play('roar'); addShake(0.8); ring(this.x, this.y, 400, this.col, 0.9, 10); burst(this.x, this.y, 60, this.col, 500, 5, 1); }
      if (this.t > 2.2) { this.roared = false; this.end(); this.gap = 0.6; }
      return;
    }
    if (this.state === 'dying') {
      this.dieT += dt;
      if (Math.random() < dt * 14) { const a = rnd(TAU), r = rnd(this.r * 1.5); burst(this.x + Math.cos(a) * r, this.y + Math.sin(a) * r, 14, pick([this.col, '#fff', '#ffd0ff']), 300, 5, 0.6); Sfx.play('boom', 0.12); addShake(0.12); }
      if (this.dieT > 2.6) {
        this.alive = false; G.bossDead = true; G.fight = false;
        burst(this.x, this.y, 160, this.col, 900, 7, 1.4); burst(this.x, this.y, 80, '#ffffff', 600, 5, 0.9);
        ring(this.x, this.y, 700, '#ffffff', 1.2, 14); ring(this.x, this.y, 420, this.col, 0.9, 10);
        addShake(1.2); Sfx.play('boom');
        spawnDrops(this.x, this.y, 'core', 1); spawnDrops(this.x, this.y, 'crystal', 6); spawnDrops(this.x, this.y, 'ichor', 4); spawnDrops(this.x, this.y, 'bone', 4);
        UI.victory();
      }
      return;
    }
    // contact
    if (hyp(P.x - this.x, P.y - this.y) < this.r + P.r) hurtPlayer(22, this.x, this.y, 600);

    if (this.state === 'idle') {
      this.t += dt;
      const dm = hyp(this.mx - this.x, this.my - this.y), spd = 120 + ph * 45;
      if (dm > 10) { this.x += ((this.mx - this.x) / dm) * spd * dt; this.y += ((this.my - this.y) / dm) * spd * dt; } else this.newMove();
      if (ph === 3 && Math.random() < dt * 1.4) fireBullet(this.x, this.y, this.aimAt(0.3, 330), 330, 16, '#ff8a8a', 7);
      if (this.t > this.gap) this.pickAttack();
      return;
    }
    const a = this.atk;
    a.t += dt;
    switch (a.name) {
      case 'trans': {
        this.charge = Math.min(1, a.t);
        if (a.t > 0.25 && !a.done[0]) {
          a.done[0] = 1; Sfx.play('roar'); addShake(1);
          for (const b of G.bullets) burst(b.x, b.y, 2, b.color, 80, 3, 0.3);
          G.bullets.length = 0;
          const pa = Math.atan2(P.y - this.y, P.x - this.x); P.kbx = Math.cos(pa) * 1100; P.kby = Math.sin(pa) * 1100;
          ring(this.x, this.y, 600, '#ffffff', 0.8, 12); burst(this.x, this.y, 90, this.col, 700, 6, 1);
          UI.banner(this.phase === 2 ? 'THE ORBIT FRACTURES' : 'KAELITH BURNS', this.col);
        }
        if (a.t > 1.1 && !a.done[1]) { a.done[1] = 1; this.ring(36, rnd(TAU), 230); }
        if (a.t > 1.45 && !a.done[2]) { a.done[2] = 1; this.ring(36, rnd(TAU), 180); }
        if (a.t > 2.0) { this.inv = false; this.end(); }
        break;
      }
      case 'nova': {
        const waves = 2 + ph, n = 14 + ph * 5, gap = 0.44 - ph * 0.05;
        if (a.sub === 'start') { this.charge = Math.min(1, a.t / 0.5); if (a.t >= 0.5) { a.sub = 'fire'; a.next = a.t; a.base = rnd(TAU); } }
        else if (a.t >= a.next) {
          this.ring(n, a.base + (a.i % 2) * (Math.PI / n), 200 + ph * 25);
          if (ph >= 2 && a.i % 2) this.ring(Math.floor(n / 2), a.base, 120 + ph * 20, 18, 12);
          a.i++; a.next += gap; this.charge = 0.4;
          if (a.i >= waves) this.end();
        }
        break;
      }
      case 'spiral': {
        if (a.sub === 'start') { a.sub = 'go'; a.dir = Math.random() < 0.5 ? 1 : -1; a.base = rnd(TAU); a.next = 0.35; this.charge = 0.6; }
        const arms = 2 + ph, spin = 1.7 + ph * 0.35, dur = 2.6 + ph * 0.4;
        while (a.t >= a.next && a.t < dur) {
          for (let k = 0; k < arms; k++) fireBullet(this.x, this.y, a.base + a.next * spin * a.dir + (k / arms) * TAU, 175 + ph * 15, 16, this.col, 8);
          if (ph === 3 && Math.floor(a.next / 0.075) % 3 === 0) for (let k = 0; k < 2; k++) fireBullet(this.x, this.y, a.base - a.next * spin * 1.3 * a.dir + k * Math.PI, 150, 16, '#ffb0b0', 7);
          Sfx.play('shoot', 0.06);
          a.next += 0.075;
        }
        if (a.t > dur + 0.2) this.end();
        break;
      }
      case 'lunge': {
        const count = 1 + ph, aimT = 0.62 - ph * 0.07;
        if (a.sub === 'start') { a.sub = 'aim'; a.st = a.t; }
        if (a.sub === 'aim') {
          a.ang = this.aimAt(ph === 3 ? 0.5 : 0.15, 1300);
          this.tele = [{ type: 'line', ang: a.ang, len: 1400, w: this.r * 1.6, t: a.t - a.st, max: aimT }];
          if (a.t - a.st > aimT * 0.6) Sfx.play('warn', 0.1);
          if (a.t - a.st >= aimT) { a.sub = 'dash'; a.travel = 0; a.lastFire = 0; this.tele = []; addShake(0.2); }
        } else if (a.sub === 'dash') {
          const spd = 1250 + ph * 130, step = spd * dt;
          this.x += Math.cos(a.ang) * step; this.y += Math.sin(a.ang) * step; a.travel += step;
          burst(this.x, this.y, 3, this.col, 120, 5, 0.4);
          if (a.travel - a.lastFire > 42) { a.lastFire = a.travel; addFire(this.x, this.y, 26, 1.8 + ph * 0.5, 12, ph === 3 ? '#ff5a3c' : '#d580ff'); }
          const ad = hyp(this.x - A.x, this.y - A.y);
          if (ad > A.r - this.r - 6 || a.travel > 1250) {
            if (ad > A.r - this.r - 6) {
              this.x = A.x + ((this.x - A.x) / ad) * (A.r - this.r - 6); this.y = A.y + ((this.y - A.y) / ad) * (A.r - this.r - 6);
              this.ring(8 + ph * 3, rnd(TAU), 210); addShake(0.55); Sfx.play('slam'); ring(this.x, this.y, 160, this.col, 0.4, 6);
            }
            a.sub = 'rec'; a.st = a.t;
          }
        } else if (a.sub === 'rec') {
          if (a.t - a.st > 0.32 - ph * 0.04) { a.i++; if (a.i >= count) this.end(); else { a.sub = 'aim'; a.st = a.t; } }
        }
        break;
      }
      case 'rain': {
        const n = 4 + ph * 2, gap = 0.17;
        if (a.sub === 'start') { a.sub = 'go'; a.next = 0.2; this.charge = 0.5; }
        while (a.i < n && a.t >= a.next) {
          const lead = 0.55, off = a.i === 0 ? 0 : rnd(40, 140), oa = rnd(TAU);
          addBlast(P.x + P.vx * lead + Math.cos(oa) * off, P.y + P.vy * lead + Math.sin(oa) * off, 72, 0.95 - ph * 0.08, 28, this.col);
          Sfx.play('warn', 0.05);
          a.i++; a.next += gap;
        }
        if (ph >= 2 && a.t > 0.3 && Math.floor(a.t / 0.5) !== a.lastS) { a.lastS = Math.floor(a.t / 0.5); fireBullet(this.x, this.y, this.aimAt(0.4, 360), 360, 16, '#ffd0ff', 7); }
        if (a.i >= n && a.t > a.next + 0.5) this.end();
        break;
      }
      case 'snipe': {
        const bursts = ph === 3 ? 4 : 3;
        if (a.sub === 'start') { a.sub = 'aim'; a.st = a.t; }
        if (a.sub === 'aim') {
          const ang = this.aimAt(0.6, 560);
          this.tele = [{ type: 'thin', ang, len: 1500, t: a.t - a.st, max: 0.42 }];
          if (a.t - a.st >= 0.42) {
            this.tele = [];
            for (let k = -2; k <= 2; k++) fireBullet(this.x + Math.cos(ang) * this.r, this.y + Math.sin(ang) * this.r, ang + k * 0.075, 560, 20, '#ffe6ff', 6);
            Sfx.play('throw'); addShake(0.12);
            a.i++; a.sub = 'wait'; a.st = a.t;
          }
        } else if (a.sub === 'wait' && a.t - a.st > 0.16) { if (a.i >= bursts) this.end(); else { a.sub = 'aim'; a.st = a.t; } }
        break;
      }
      case 'orbit': {
        const rings = ph === 3 ? 3 : 2;
        if (a.sub === 'start') { a.sub = 'go'; a.next = 0.3; a.dir = 1; }
        while (a.i < rings && a.t >= a.next) {
          const n = 14 + ph * 2, base = rnd(TAU);
          for (let k = 0; k < n; k++) fireBullet(this.x, this.y, 0, 0, 18, ph === 3 ? '#ff7a7a' : '#ff9cf0', 10, { orbit: true, cx: this.x, cy: this.y, ang: base + (k / n) * TAU, rad: 50, angV: 1.25 * a.dir, radV: 115 + a.i * 12, life: 6 });
          Sfx.play('shoot'); a.dir *= -1; a.i++; a.next += 0.6;
        }
        if (a.i >= rings && a.t > a.next + 0.4) this.end();
        break;
      }
      case 'summon': {
        if (a.sub === 'start') {
          a.sub = 'go'; this.summonCd = 22; this.charge = 1;
          const kinds = ph === 3 ? ['husk', 'husk', 'spitter'] : ['husk', 'husk'];
          kinds.forEach((k, i) => { const ang = toP + Math.PI + (i - (kinds.length - 1) / 2) * 0.9, r = A.r * 0.75; const m = makeMob(k, A.x + Math.cos(ang) * r, A.y + Math.sin(ang) * r, true); G.mobs.push(m); ring(m.x, m.y, 80, this.col, 0.6, 5); burst(m.x, m.y, 30, this.col, 250, 4, 0.6); });
          Sfx.play('roar', 0.5);
        }
        if (a.t > 0.9) this.end();
        break;
      }
      case 'lasers': {
        if (a.sub === 'start') { a.sub = 'move'; }
        if (a.sub === 'move') {
          const dc = hyp(A.x - this.x, A.y - this.y);
          if (dc > 12) { this.x += ((A.x - this.x) / dc) * 520 * dt; this.y += ((A.y - this.y) / dc) * 520 * dt; }
          else { a.sub = 'tele'; a.st = a.t; a.base = toP + Math.PI / 3; a.dir = Math.random() < 0.5 ? 1 : -1; }
        } else if (a.sub === 'tele') {
          const k = a.t - a.st;
          this.charge = Math.min(1, k);
          this.tele = [0, 1, 2].map((i) => ({ type: 'thin', ang: a.base + (i / 3) * TAU, len: 1500, t: k, max: 1.0, laser: true }));
          if (k > 0.5) Sfx.play('warn', 0.12);
          if (k >= 1.0) { a.sub = 'fire'; a.st = a.t; a.lastN = 0; Sfx.play('laser'); addShake(0.4); }
        } else if (a.sub === 'fire') {
          const k = a.t - a.st, dur = 3.4;
          const ang0 = a.base + a.dir * k * 0.62;
          this.tele = [0, 1, 2].map((i) => ({ type: 'beam', ang: ang0 + (i / 3) * TAU, len: 1500, t: k, max: dur }));
          for (const tl of this.tele) {
            const ca = Math.cos(tl.ang), sa = Math.sin(tl.ang), px = P.x - this.x, py = P.y - this.y;
            const proj = px * ca + py * sa, perp = Math.abs(-px * sa + py * ca);
            if (proj > 0 && perp < 16 + P.r) hurtPlayer(26, P.x - ca * 20 - sa * 20, P.y - sa * 20 + ca * 20, 300);
          }
          if (Math.floor(k / 1.1) > a.lastN) { a.lastN = Math.floor(k / 1.1); this.ring(14, rnd(TAU), 170, 16, 8, '#ff9a9a'); }
          Sfx.play('laser', 0.3); addShake(0.03);
          if (k >= dur) this.end();
        }
        break;
      }
    }
    // keep inside arena
    const ad = hyp(this.x - A.x, this.y - A.y);
    if (ad > A.r - this.r - 6) { this.x = A.x + ((this.x - A.x) / ad) * (A.r - this.r - 6); this.y = A.y + ((this.y - A.y) / ad) * (A.r - this.r - 6); }
  },

  draw(g) {
    if (!this.alive) return;
    const t = G.t, ph = this.phase, col = this.col;
    const dying = this.state === 'dying', shake = dying ? rnd(-4, 4) : ph === 3 ? rnd(-1.2, 1.2) : 0;
    const x = this.x + shake, y = this.y + shake - 14 - Math.sin(this.hover * 2) * 5;
    // telegraphs (under)
    for (const tl of this.tele) {
      const ca = Math.cos(tl.ang), sa = Math.sin(tl.ang), k = Math.min(1, tl.t / tl.max);
      g.save(); g.translate(this.x, this.y); g.rotate(tl.ang);
      if (tl.type === 'line') {
        g.fillStyle = `rgba(255,60,90,${0.08 + k * 0.18})`; g.fillRect(0, -tl.w / 2, tl.len, tl.w);
        g.fillStyle = `rgba(255,120,140,${0.3 + k * 0.5})`; g.fillRect(0, -tl.w / 2, tl.len * k, 2); g.fillRect(0, tl.w / 2 - 2, tl.len * k, 2);
      } else if (tl.type === 'thin') {
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = tl.laser ? `rgba(255,70,70,${0.2 + k * 0.5 * (0.6 + 0.4 * Math.sin(t * 40))})` : `rgba(255,200,255,${0.15 + k * 0.45})`;
        g.fillRect(0, -1 - k * 1.5, tl.len, 2 + k * 3);
      } else if (tl.type === 'beam') {
        g.globalCompositeOperation = 'lighter';
        const w = 30 + Math.sin(t * 50) * 3;
        const gr = g.createLinearGradient(0, -w, 0, w);
        gr.addColorStop(0, 'rgba(255,40,60,0)'); gr.addColorStop(0.35, 'rgba(255,40,60,.55)'); gr.addColorStop(0.5, 'rgba(255,240,240,1)'); gr.addColorStop(0.65, 'rgba(255,40,60,.55)'); gr.addColorStop(1, 'rgba(255,40,60,0)');
        g.fillStyle = gr; g.fillRect(0, -w, tl.len, w * 2);
        if (Math.random() < 0.5) { const d = rnd(60, 900); G.particles.push({ x: this.x + ca * d, y: this.y + sa * d, vx: rnd(-80, 80), vy: rnd(-80, 80), life: 0.3, max: 0.3, size: 4, color: '#ff6a6a', drag: 3, grav: 0 }); }
      }
      g.restore();
    }
    // shadow
    g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.ellipse(this.x, this.y + 26, this.r * 1.3, this.r * 0.45, 0, 0, TAU); g.fill();
    // aura
    g.globalCompositeOperation = 'lighter';
    const auraR = this.r * (3.2 + this.charge * 1.6 + Math.sin(t * 3) * 0.2);
    g.globalAlpha = 0.35 + this.charge * 0.3; g.drawImage(Sprites.glow(col), x - auraR, y - auraR, auraR * 2, auraR * 2); g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    // outer plates
    const plates = 8;
    for (let i = 0; i < plates; i++) {
      const a = this.rot + (i / plates) * TAU, rr = this.r * 1.45 + Math.sin(t * 2 + i) * 4 + (ph >= 2 ? 6 : 0) + this.charge * 10;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.92;
      g.save(); g.translate(px, py); g.rotate(a + Math.PI / 2);
      if (ph >= 2 && i % 3 === 0) g.translate(0, Math.sin(t * 6 + i) * 4);
      g.beginPath(); g.moveTo(0, -16); g.lineTo(12, 10); g.lineTo(-12, 10); g.closePath();
      g.fillStyle = '#120a1c'; g.fill();
      g.lineWidth = 2; g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = 14; g.stroke(); g.shadowBlur = 0;
      g.restore();
    }
    // body hexagon
    g.save(); g.translate(x, y); g.rotate(this.rot2);
    g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * this.r, Math.sin(a) * this.r); } g.closePath();
    const bg = g.createRadialGradient(0, 0, 4, 0, 0, this.r); bg.addColorStop(0, '#2a1840'); bg.addColorStop(1, '#0a0612');
    g.fillStyle = bg; g.fill();
    g.lineWidth = 3; g.strokeStyle = this.flash > 0 ? '#ffffff' : col; g.shadowColor = col; g.shadowBlur = 20; g.stroke();
    g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + Math.PI / 6; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * this.r * 0.62, Math.sin(a) * this.r * 0.62); } g.closePath();
    g.lineWidth = 1.5; g.globalAlpha = 0.6; g.stroke(); g.globalAlpha = 1; g.shadowBlur = 0;
    g.restore();
    // core + eye
    g.globalCompositeOperation = 'lighter';
    const cr = 18 + this.charge * 6 + Math.sin(t * 8) * 1.5;
    g.drawImage(Sprites.glow(col), x - cr * 2.2, y - cr * 2.2, cr * 4.4, cr * 4.4);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = this.flash > 0 ? '#fff' : '#f6e8ff'; g.beginPath(); g.arc(x, y, cr * 0.7, 0, TAU); g.fill();
    g.fillStyle = ph === 3 ? '#5a0010' : '#1a0630';
    g.beginPath(); g.ellipse(x + Math.cos(this.eye) * cr * 0.28, y + Math.sin(this.eye) * cr * 0.28, cr * 0.22, cr * 0.42, this.eye, 0, TAU); g.fill();
    if (this.flash > 0) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = this.flash * 0.6; g.drawImage(Sprites.glow('#ffffff'), x - this.r * 1.6, y - this.r * 1.6, this.r * 3.2, this.r * 3.2); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  },
};
