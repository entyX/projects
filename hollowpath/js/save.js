'use strict';
// ---------- save slots (localStorage) + JSON import/export + pause menu ----------
const SLOT_COUNT = 4;
const SLOT_KEY = (i) => `hollowpath-slot-${i}`;
const LEGACY_KEY = 'hollowpath-save-v1';
const SAVE_VERSION = 1;

const Saves = {
  read(i) {
    try { const raw = localStorage.getItem(SLOT_KEY(i)); return raw ? this.sanitize(JSON.parse(raw)) : null; } catch (e) { return null; }
  },
  write(i, data) {
    try { localStorage.setItem(SLOT_KEY(i), JSON.stringify(data)); return true; }
    catch (e) { UI.toast('Could not save — browser storage is full or blocked', '#ff8080'); return false; }
  },
  remove(i) { localStorage.removeItem(SLOT_KEY(i)); },
  migrate() {
    const old = localStorage.getItem(LEGACY_KEY);
    if (!old) return;
    if (!localStorage.getItem(SLOT_KEY(0))) { try { this.write(0, this.sanitize(JSON.parse(old))); } catch (e) {} }
    localStorage.removeItem(LEGACY_KEY);
  },
  // Build a save from the live game.
  capture() {
    const P = G.player;
    const data = {
      game: 'hollowpath', version: SAVE_VERSION, savedAt: Date.now(),
      inv: { ...G.inv }, weapon: G.weapon, armor: G.armor, cp: G.checkpoint, bossDead: G.bossDead,
      deaths: G.deaths, time: Math.round(G.playTime), lit: World.bonfires.map((b) => !!b.lit),
    };
    // Position is kept unless you're dead or mid boss fight (then you return to the bonfire).
    if (P && !P.dead && !G.fight) { data.pos = { x: Math.round(P.x), y: Math.round(P.y) }; data.hp = Math.ceil(P.hp); }
    return data;
  },
  // Validate anything that comes from storage or an imported file. Throws on garbage.
  sanitize(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('This file is not a Hollowpath save.');
    if (d.game !== undefined && d.game !== 'hollowpath') throw new Error('This file is a save for a different game.');
    if (!d.inv || typeof d.inv !== 'object') throw new Error('Save is missing its inventory.');
    if (d.version > SAVE_VERSION) throw new Error('Save is from a newer version of Hollowpath.');
    const int = (v, lo, hi, def) => { v = Math.floor(Number(v)); return Number.isFinite(v) ? clamp(v, lo, hi) : def; };
    const inv = {};
    for (const k of Object.keys(d.inv)) if (Object.prototype.hasOwnProperty.call(ITEMS, k)) { const n = int(d.inv[k], 0, 9999, 0); if (n > 0) inv[k] = n; }
    const owns = (id) => (inv[id] || 0) > 0;
    const weapon = ITEMS[d.weapon] && ITEMS[d.weapon].kind === 'weapon' && (d.weapon === 'fists' || owns(d.weapon)) ? d.weapon : 'fists';
    const armor = d.armor && ITEMS[d.armor] && ITEMS[d.armor].kind === 'armor' && owns(d.armor) ? d.armor : null;
    const nb = World.bonfires.length;
    const cp = int(d.cp, 0, nb - 1, 0);
    const lit = World.bonfires.map((_, i) => i === 0 || i === cp || (Array.isArray(d.lit) && !!d.lit[i]));
    const out = {
      game: 'hollowpath', version: SAVE_VERSION, savedAt: int(d.savedAt, 0, 8.64e15, Date.now()),
      inv, weapon, armor, cp, bossDead: d.bossDead === true, deaths: int(d.deaths, 0, 1e7, 0), time: int(d.time, 0, 1e9, 0), lit,
    };
    if (d.pos && Number.isFinite(+d.pos.x) && Number.isFinite(+d.pos.y)) {
      const x = +d.pos.x, y = +d.pos.y, A = World.arena;
      const inBounds = x > TILE && y > TILE && x < (WT - 1) * TILE && y < (HT - 1) * TILE;
      const inArena = hyp(x - A.x, y - A.y) < A.r + 2 * TILE;
      if (inBounds && !tileSolidRaw(Math.floor(x / TILE), Math.floor(y / TILE)) && (out.bossDead || !inArena)) {
        out.pos = { x, y };
        out.hp = int(d.hp, 1, 9999, 9999);
      }
    }
    return out;
  },
  save() {
    if (G.slot === undefined || G.slot === null || !G.player) return false;
    return this.write(G.slot, this.capture());
  },
  download(data, slot) {
    const stamp = new Date(data.savedAt || Date.now()).toISOString().slice(0, 16).replace(/[:T]/g, '-');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `hollowpath-slot${slot + 1}-${stamp}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  importInto(slot) { this.importSlot = slot; const f = $('#file-in'); f.value = ''; f.click(); },
  async onFile(file) {
    const slot = this.importSlot;
    if (!file || slot === undefined) return;
    let data;
    try {
      if (file.size > 512 * 1024) throw new Error('That file is too large to be a save.');
      let parsed;
      try { parsed = JSON.parse(await file.text()); } catch (e) { throw new Error('That file is not valid JSON.'); }
      data = this.sanitize(parsed);
    } catch (e) { SlotUI.msg(e.message, true); return; }
    if (this.read(slot) && !confirm(`Slot ${slot + 1} already has a journey. Overwrite it with "${file.name}"?`)) return;
    if (this.write(slot, data)) SlotUI.msg(`Imported "${file.name}" into slot ${slot + 1}.`);
    SlotUI.render();
  },
};

const fmtTime = (s) => { s = Math.floor(s || 0); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(s % 60).padStart(2, '0')}s`; };
const fmtDate = (t) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

// ---------- title-screen slot picker ----------
const SlotUI = {
  init() {
    Saves.migrate();
    $('#file-in').addEventListener('change', (e) => Saves.onFile(e.target.files[0]));
    $('#slots-row').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-act]');
      if (!b) return;
      Sfx.init();
      const i = +b.dataset.slot, act = b.dataset.act;
      if (act === 'new') startGame(i, true);
      else if (act === 'play') startGame(i, false);
      else if (act === 'export') { const d = Saves.read(i); if (d) { Saves.download(d, i); this.msg(`Exported slot ${i + 1}.`); } }
      else if (act === 'import') Saves.importInto(i);
      else if (act === 'delete') { if (confirm(`Delete the journey in slot ${i + 1}? This cannot be undone (export it first if you want a backup).`)) { Saves.remove(i); this.msg(`Slot ${i + 1} cleared.`); this.render(); } }
    });
    this.render();
  },
  msg(t, bad) { const m = $('#slot-msg'); m.textContent = t; m.classList.toggle('bad', !!bad); clearTimeout(this.mt); this.mt = setTimeout(() => (m.textContent = ''), 5000); },
  render() {
    const row = $('#slots-row');
    row.innerHTML = '';
    for (let i = 0; i < SLOT_COUNT; i++) {
      const d = Saves.read(i), el = document.createElement('div');
      el.className = 'scard' + (d ? '' : ' vacant');
      if (d) {
        const zx = d.pos ? d.pos.x : World.bonfires[d.cp].x;
        const zone = ZONES[zoneIndexAt(zx)].name;
        el.innerHTML = `
          <div class="sh"><span>SLOT ${i + 1}</span><button class="x" data-act="delete" data-slot="${i}" title="Delete">✕</button></div>
          <div class="sz">${zone}</div>
          <div class="sg"><img src="${Icons.get(d.weapon)}" alt=""><span>${ITEMS[d.weapon].name}</span></div>
          <div class="sg"><img src="${d.armor ? Icons.get(d.armor) : Icons.get('fiber')}" alt="" style="${d.armor ? '' : 'opacity:.2'}"><span>${d.armor ? ITEMS[d.armor].name : 'No armor'}</span></div>
          <div class="sstats"><span>${fmtTime(d.time)}</span><span>${d.deaths} death${d.deaths === 1 ? '' : 's'}</span><span class="${d.bossDead ? 'slain' : ''}">${d.bossDead ? 'Kaelith slain' : 'Kaelith lives'}</span></div>
          <div class="sd">Saved ${fmtDate(d.savedAt)}</div>
          <button class="btn sm" data-act="play" data-slot="${i}">CONTINUE</button>
          <div class="srow"><button class="lnk" data-act="export" data-slot="${i}">Export JSON</button><button class="lnk" data-act="import" data-slot="${i}">Import</button></div>`;
      } else {
        el.innerHTML = `
          <div class="sh"><span>SLOT ${i + 1}</span></div>
          <div class="se">Empty</div>
          <button class="btn sm" data-act="new" data-slot="${i}">NEW JOURNEY</button>
          <div class="srow"><button class="lnk" data-act="import" data-slot="${i}">Import JSON</button></div>`;
      }
      row.appendChild(el);
    }
  },
};

// ---------- pause menu ----------
const Pause = {
  init() {
    $('#p-resume').onclick = () => this.toggle(false);
    $('#p-save').onclick = () => { if (Saves.save()) { Sfx.play('craft'); this.note(G.fight ? 'Saved. Mid-fight saves return you to your bonfire.' : 'Game saved.'); } };
    $('#p-export').onclick = () => { if (Saves.save()) { Saves.download(Saves.capture(), G.slot); this.note('Saved and exported as JSON.'); } };
    $('#p-quit').onclick = () => { Saves.save(); this.toggle(false); quitToTitle(); };
    addEventListener('blur', () => { if (G.mode === 'play' && !G.player.dead && !G.paused) this.toggle(true); });
  },
  toggle(v) {
    if (G.mode !== 'play' || G.player.dead) return;
    G.paused = v === undefined ? !G.paused : v;
    if (G.paused && G.invOpen) UI.toggleInv(false);
    $('#pause').classList.toggle('hidden', !G.paused);
    if (G.paused) {
      const P = G.player;
      $('#pause .psub').textContent = `Slot ${G.slot + 1} · ${ZONES[zoneIndexAt(P.x)].name} · ${fmtTime(G.playTime)} · ${G.deaths} deaths`;
      $('#p-note').textContent = G.fight ? 'You are mid-fight: saving keeps your gear, but you will wake at your bonfire.' : '';
      Sfx.setDrone(false);
    } else if (G.fight && Boss.alive) Sfx.setDrone(true);
  },
  note(t) { $('#p-note').textContent = t; },
};

function quitToTitle() {
  G.mode = 'title'; G.paused = false; G.fight = false; G.invOpen = false;
  Sfx.setDrone(false);
  resetWild();
  G.particles = []; G.texts = []; G.player.swing = null;
  $('#hud').classList.add('hidden'); $('#inv').classList.add('hidden'); $('#pause').classList.add('hidden'); $('#death').classList.add('hidden');
  $('#title').classList.remove('hidden');
  SlotUI.render();
}
