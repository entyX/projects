'use strict';
const $ = (s) => document.querySelector(s);
const Icons = (() => {
  const cache = {};
  function draw(g, id) {
    const it = ITEMS[id], c = it.color;
    g.save(); g.translate(32, 32); g.lineCap = 'round'; g.lineJoin = 'round';
    const glow = (col, b = 10) => { g.shadowColor = col; g.shadowBlur = b; };
    switch (id) {
      case 'wood':
        for (const [dx, dy] of [[-6, 6], [6, -4]]) { g.save(); g.translate(dx, dy); g.rotate(-0.5); g.fillStyle = '#7a4f2a'; g.fillRect(-18, -6, 36, 12); g.fillStyle = '#c89260'; g.beginPath(); g.ellipse(18, 0, 4, 6, 0, 0, TAU); g.fill(); g.strokeStyle = '#7a4f2a'; g.lineWidth = 1; g.beginPath(); g.ellipse(18, 0, 2, 3, 0, 0, TAU); g.stroke(); g.restore(); }
        break;
      case 'stone': g.fillStyle = '#7d838e'; g.beginPath(); g.moveTo(-16, 8); g.lineTo(-10, -12); g.lineTo(8, -15); g.lineTo(17, 2); g.lineTo(6, 15); g.lineTo(-12, 14); g.closePath(); g.fill(); g.fillStyle = '#b3b9c4'; g.beginPath(); g.moveTo(-10, -12); g.lineTo(8, -15); g.lineTo(2, -2); g.lineTo(-8, 0); g.closePath(); g.fill(); break;
      case 'fiber': g.strokeStyle = c; g.lineWidth = 3; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 4, 18); g.quadraticCurveTo(i * 9, 0, i * 3 + 6, -18); g.stroke(); } break;
      case 'bone': g.rotate(-0.7); g.fillStyle = c; g.fillRect(-14, -4, 28, 8); for (const [x, y] of [[-15, -5], [-15, 5], [15, -5], [15, 5]]) { g.beginPath(); g.arc(x, y, 6, 0, TAU); g.fill(); } break;
      case 'ichor': glow(c, 14); g.fillStyle = c; g.beginPath(); g.moveTo(0, -18); g.quadraticCurveTo(15, 4, 0, 16); g.quadraticCurveTo(-15, 4, 0, -18); g.fill(); g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(-4, 2, 3, 0, TAU); g.fill(); break;
      case 'crystal': glow(c, 16); g.fillStyle = '#3fb7d0'; g.beginPath(); g.moveTo(0, -20); g.lineTo(10, -6); g.lineTo(7, 18); g.lineTo(-7, 18); g.lineTo(-10, -6); g.closePath(); g.fill(); g.fillStyle = c; g.beginPath(); g.moveTo(0, -20); g.lineTo(10, -6); g.lineTo(0, 0); g.closePath(); g.fill(); break;
      case 'bloom': glow(c, 14); g.fillStyle = c; for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; g.beginPath(); g.ellipse(Math.cos(a) * 9, Math.sin(a) * 9, 8, 5, a, 0, TAU); g.fill(); } g.shadowBlur = 0; g.fillStyle = '#fff3a0'; g.beginPath(); g.arc(0, 0, 4, 0, TAU); g.fill(); break;
      case 'core': glow(c, 20); g.fillStyle = c; g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.ellipse(0, 0, 20, 7, -0.4, 0, TAU); g.stroke(); break;
      case 'bandage': g.fillStyle = c; g.beginPath(); g.arc(0, 0, 14, 0, TAU); g.fill(); g.fillStyle = '#b8a888'; g.beginPath(); g.arc(0, 0, 5, 0, TAU); g.fill(); g.fillStyle = '#d6403c'; g.fillRect(-3, -14, 6, 7); break;
      case 'draught': g.fillStyle = '#2a2030'; g.fillRect(-4, -18, 8, 8); glow(c, 14); g.fillStyle = c; g.beginPath(); g.arc(0, 4, 13, 0, TAU); g.fill(); g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(-5, 0, 3, 0, TAU); g.fill(); break;
      case 'knife': g.rotate(-0.8); g.fillStyle = c; g.beginPath(); g.moveTo(-2, -20); g.lineTo(4, -2); g.lineTo(-4, -2); g.closePath(); g.fill(); g.fillStyle = '#5a3a24'; g.fillRect(-3, -2, 6, 16); break;
      case 'bomb': g.fillStyle = '#26302a'; g.beginPath(); g.arc(0, 4, 14, 0, TAU); g.fill(); glow(c, 12); g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); g.arc(0, 4, 14, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(6, -8); g.quadraticCurveTo(10, -18, 16, -16); g.stroke(); g.fillStyle = '#fff6a0'; g.beginPath(); g.arc(16, -16, 3, 0, TAU); g.fill(); break;
      case 'fists': g.fillStyle = c; g.beginPath(); g.roundRect(-12, -10, 24, 22, 7); g.fill(); g.strokeStyle = '#8a7a60'; g.lineWidth = 1.5; for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(i * 6, -10); g.lineTo(i * 6, -2); g.stroke(); } break;
      default:
        if (it.kind === 'weapon') {
          g.rotate(-Math.PI / 4); glow(c, id === 'crystaledge' ? 16 : 4);
          if (id === 'club') { g.fillStyle = '#6a4424'; g.fillRect(-3, 2, 6, 20); g.fillStyle = c; g.beginPath(); g.roundRect(-7, -22, 14, 26, 6); g.fill(); }
          else if (id === 'axe') { g.fillStyle = '#6a4424'; g.fillRect(-2.5, -20, 5, 42); g.fillStyle = c; g.beginPath(); g.moveTo(2, -18); g.quadraticCurveTo(20, -14, 16, 2); g.lineTo(2, -6); g.closePath(); g.fill(); }
          else { g.fillStyle = c; g.beginPath(); g.moveTo(0, -24); g.lineTo(5, -16); g.lineTo(4, 8); g.lineTo(-4, 8); g.lineTo(-5, -16); g.closePath(); g.fill(); g.shadowBlur = 0; g.fillStyle = '#3a2a24'; g.fillRect(-9, 8, 18, 4); g.fillRect(-2.5, 12, 5, 10); }
        } else if (it.kind === 'armor') {
          glow(c, id === 'crystalplate' ? 16 : 4); g.fillStyle = c;
          g.beginPath(); g.moveTo(-16, -14); g.lineTo(-6, -18); g.quadraticCurveTo(0, -12, 6, -18); g.lineTo(16, -14); g.lineTo(14, 4); g.quadraticCurveTo(10, 16, 0, 20); g.quadraticCurveTo(-10, 16, -14, 4); g.closePath(); g.fill();
          g.shadowBlur = 0; g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -12); g.lineTo(0, 18); g.stroke();
        }
    }
    g.restore();
  }
  return { get(id) { if (!cache[id]) { const c = document.createElement('canvas'); c.width = c.height = 64; draw(c.getContext('2d'), id); cache[id] = c.toDataURL(); } return cache[id]; } };
})();

const UI = {
  dirty: true, toasts: [],
  init() {
    $('#btn-rise').onclick = () => respawn();
    $('#inv').addEventListener('mousedown', (e) => { if (e.target.id === 'inv') this.toggleInv(false); });
  },
  toast(txt, color = '#fff', id) {
    const box = $('#toasts');
    const m = txt.match(/^\+(\d+) (.+)$/);
    if (m && id) {
      const ex = this.toasts.find((t) => t.id === id && t.add && performance.now() - t.at < 2200);
      if (ex) { ex.n += +m[1]; ex.el.querySelector('span').textContent = `+${ex.n} ${ITEMS[id].name}`; ex.at = performance.now(); ex.el.style.animation = 'none'; void ex.el.offsetWidth; ex.el.style.animation = ''; return; }
    }
    const el = document.createElement('div'); el.className = 'toast';
    el.innerHTML = (id ? `<img src="${Icons.get(id)}">` : '') + `<span></span>`;
    el.querySelector('span').textContent = txt; el.style.setProperty('--c', color);
    box.prepend(el);
    const t = { el, id, n: m ? +m[1] : 0, add: !!m, at: performance.now() };
    this.toasts.push(t);
    while (box.children.length > 6) box.lastChild.remove();
    const check = () => { if (performance.now() - t.at > 2400) { el.classList.add('out'); setTimeout(() => el.remove(), 400); this.toasts = this.toasts.filter((x) => x !== t); } else setTimeout(check, 300); };
    setTimeout(check, 2400);
  },
  banner(txt, color = '#f0c27a', sub = '') {
    const b = $('#banner');
    b.innerHTML = `<div class="b1"></div><div class="b2"></div>`;
    b.querySelector('.b1').textContent = txt; b.querySelector('.b2').textContent = sub;
    b.style.setProperty('--c', color);
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  },
  flashStamina() { const s = $('#st'); s.classList.remove('deny'); void s.offsetWidth; s.classList.add('deny'); },
  showDeath() {
    $('#death .dstat').textContent = `Deaths: ${G.deaths}`;
    $('#death .dtip').textContent = pick([
      'Dodging grants a brief moment of invulnerability. Dodge through attacks, not away from them.',
      'Healing slows you. Find a gap before you drink.',
      'Resting at a bonfire restores the wild — mobs and resources return.',
      'Husks stagger if struck hard mid-windup.',
      'Kaelith telegraphs everything. Watch the lines.',
      'Better armor raises max HP. Craft at a bonfire.',
      'Throwing knives keep pressure on while you reposition.',
    ]);
    $('#death').classList.remove('hidden');
  },
  victory() {
    this.banner('KAELITH SHATTERED', '#f0c27a', 'The seal to the east has broken.');
    Saves.save();
  },
  toggleInv(v) {
    if (G.mode !== 'play' || G.player.dead || G.paused) return;
    G.invOpen = v === undefined ? !G.invOpen : v;
    $('#inv').classList.toggle('hidden', !G.invOpen);
    if (G.invOpen) this.renderInv();
  },
  renderInv() {
    const grid = $('#inv-grid'); grid.innerHTML = '';
    const ids = Object.keys(ITEMS).filter((k) => (G.inv[k] || 0) > 0);
    if (!ids.length) grid.innerHTML = '<div class="empty">Your satchel is empty. Strike trees and bushes.</div>';
    for (const id of ids) {
      const it = ITEMS[id], el = document.createElement('div');
      const eq = G.weapon === id || G.armor === id;
      el.className = 'cell' + (eq ? ' eq' : '') + (it.kind === 'weapon' || it.kind === 'armor' ? ' clickable' : '');
      el.innerHTML = `<img src="${Icons.get(id)}"><b>${G.inv[id]}</b>`;
      el.onmouseenter = () => this.detail(id);
      el.onclick = () => { if (it.kind === 'weapon') G.weapon = id; else if (it.kind === 'armor') equipArmor(id); else return; Sfx.play('craft'); this.renderInv(); };
      grid.appendChild(el);
    }
    const w = weapon(), a = armor();
    $('#eq-w').innerHTML = `<img src="${Icons.get(G.weapon)}"><div><div class="n">${w.name}</div><div class="s">${w.dmg} dmg · ${(1 / w.cd).toFixed(1)}/s · reach ${w.range}</div></div>`;
    $('#eq-a').innerHTML = a ? `<img src="${Icons.get(G.armor)}"><div><div class="n">${a.name}</div><div class="s">+${a.hp} HP${a.red ? ` · ${a.red * 100}% guard` : ''}</div></div>` : `<div class="slot-empty"></div><div><div class="n dim">No armor</div><div class="s">Craft a Bark Vest</div></div>`;
    $('#eq-stats').textContent = `HP ${Math.ceil(G.player.hp)} / ${maxHp()}`;
    $('#fire-note').innerHTML = G.nearFire ? '<span class="lit">● Bonfire nearby — all recipes available</span>' : '<span>○ Recipes marked with a flame need a bonfire</span>';
    const list = $('#craft-list'); list.innerHTML = '';
    for (const r of RECIPES) {
      const it = ITEMS[r.out], ok = canCraft(r), el = document.createElement('div');
      const owned = (it.kind === 'weapon' || it.kind === 'armor') && (G.inv[r.out] || 0) > 0;
      el.className = 'recipe' + (ok ? ' ok' : '') + (owned ? ' owned' : '');
      const cost = Object.entries(r.cost).map(([k, n]) => `<span class="cost ${(G.inv[k] || 0) >= n ? 'have' : ''}"><img src="${Icons.get(k)}">${G.inv[k] || 0}/${n}</span>`).join('');
      el.innerHTML = `<img class="ri" src="${Icons.get(r.out)}"><div class="rm"><div class="n">${it.name}${r.n > 1 ? ' ×' + r.n : ''}${r.fire ? ' <i class="flame" title="Needs bonfire">▲</i>' : ''}${owned ? ' <i class="own">owned</i>' : ''}</div><div class="costs">${cost}</div></div><button ${ok ? '' : 'disabled'}>Craft</button>`;
      el.onmouseenter = () => this.detail(r.out);
      el.querySelector('button').onclick = () => { craft(r); this.renderInv(); };
      list.appendChild(el);
    }
  },
  detail(id) {
    const it = ITEMS[id];
    $('#inv-detail').innerHTML = `<img src="${Icons.get(id)}"><div><div class="n" style="color:${it.color}">${it.name}</div><div class="s">${it.desc}</div></div>`;
  },
  hud() {
    const P = G.player;
    if (!P) return;
    const mh = maxHp();
    $('#hp .fill').style.width = (Math.max(0, P.hp) / mh) * 100 + '%';
    $('#hp .ghost').style.width = (Math.max(0, P.ghostHp) / mh) * 100 + '%';
    $('#hp span').textContent = `${Math.ceil(Math.max(0, P.hp))} / ${mh}`;
    $('#st .fill').style.width = P.st + '%';
    $('#hud').classList.toggle('low', P.hp / mh < 0.3 && !P.dead);
    if (P.healT > 0) { $('#cast').classList.remove('hidden'); $('#cast i').style.width = (1 - P.healT / P.healMax) * 100 + '%'; } else $('#cast').classList.add('hidden');
    if (this.dirty) {
      this.dirty = false;
      const set = (sel, id, n) => { const el = $(sel); el.querySelector('img').src = Icons.get(id); el.querySelector('b').textContent = n; el.classList.toggle('none', !n); };
      const heal = (G.inv.draught || 0) > 0 ? 'draught' : 'bandage';
      set('#s-heal', heal, (G.inv.bandage || 0) + (G.inv.draught || 0));
      set('#s-knife', 'knife', G.inv.knife || 0);
      set('#s-bomb', 'bomb', G.inv.bomb || 0);
      $('#s-wpn img').src = Icons.get(G.weapon); $('#s-wpn b').textContent = weapon().name;
      if (G.invOpen) this.renderInv();
    }
    const z = zoneIndexAt(P.x);
    if (z !== this.zone) {
      this.zone = z;
      $('#zone .zn').textContent = ZONES[z].name;
      if (this.zoneInit) this.banner(ZONES[z].name.toUpperCase(), z === 3 ? '#c792ff' : '#cfe8e0');
      this.zoneInit = true;
    }
    $('#zone .zo').textContent = G.bossDead ? 'Kaelith is shattered. The sealed door lies east.' : ZONES[z].obj;
    // boss bar
    const showB = G.fight && Boss.alive;
    $('#bossbar').classList.toggle('hidden', !showB);
    if (showB) {
      $('#bossbar .fill').style.width = (Math.max(0, Boss.hp) / Boss.maxHp) * 100 + '%';
      $('#bossbar .ghost').style.width = (Math.max(0, Boss.ghost) / Boss.maxHp) * 100 + '%';
      $('#bossbar').style.setProperty('--c', Boss.col);
    }
    // prompt
    let pr = '';
    const bf = World.bonfires.find((b) => hyp(b.x - P.x, b.y - P.y) < 75);
    if (bf && !G.fight) pr = bf.lit ? '<kbd>E</kbd> Rest at bonfire' : '<kbd>E</kbd> Kindle bonfire';
    else if (G.bossDead && hyp(World.door.x - P.x, World.door.y - P.y) < 160) pr = 'The door is sealed by a second, older ward. <em>Another guardian awaits — coming soon.</em>';
    if (pr !== this.lastPr) { this.lastPr = pr; $('#prompt').innerHTML = pr; $('#prompt').classList.toggle('hidden', !pr); }
    // hurt overlay
    $('#hurt').style.opacity = G.hurtFlash;
  },
};
