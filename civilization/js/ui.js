// HUD, drawers, selection card, minimap, toasts, events.
import { G } from './state.js';
import * as D from './data.js';
import * as S from './sim.js';
import * as X from './gfx.js';
import { T, tw, wt } from './world.js';
import { setMode, getMode, saveGame, loadGame, exportSave, exportStats, importSave, newIsland, focusOn, setSpeed } from './main.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = n => n >= 10000 ? (n / 1000).toFixed(1) + 'k' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(Math.floor(n));
const dot = c => `<i class="dot" style="background:${c}"></i>`;
const costHTML = c => Object.entries(c || {}).map(([k, v]) => `<span class="${(G.inv[k] || 0) >= v ? '' : 'short'}">${dot(D.ITEMS[k].color)}${v}</span>`).join('');
const ICON = {
  build: '<path d="M14.5 4.5l5 5-2.5 2.5-5-5zM12 7l-8.5 8.5a1.8 1.8 0 0 0 2.5 2.5L14.5 9.5"/>',
  jobs: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.3"/><path d="M15.5 14.2A4.5 4.5 0 0 1 21 18.5"/>',
  stock: '<path d="M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M3.5 7.5L12 11.5l8.5-4M12 11.5v9"/>',
  research: '<path d="M9.5 3.5h5M10.5 3.5v6L5 18.5a1.6 1.6 0 0 0 1.4 2.4h11.2a1.6 1.6 0 0 0 1.4-2.4L13.5 9.5v-6"/><path d="M7.5 15h9"/>',
  govern: '<path d="M3.5 20.5h17M5 10h14M12 3.5l8 4.5H4zM6.5 10v8M10 10v8M14 10v8M17.5 10v8"/>',
  culture: '<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  trade: '<circle cx="9" cy="9" r="5.5"/><path d="M14.8 9.6a5.5 5.5 0 1 1-5.2 5.2"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
};
const svg = k => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;
const DRAWERS = [['build', 'Build', 'B'], ['jobs', 'Jobs', 'J'], ['stock', 'Stock', 'I'], ['research', 'Research', 'R'], ['govern', 'Govern', 'G'], ['culture', 'Culture', 'C'], ['trade', 'Trade', 'T'], ['menu', 'Menu', 'Esc']];
let open = null, buildTab = 'Living';

// ───────────── init
export function initUI() {
  $('#hud').classList.remove('hidden');
  $('#dockBtns').innerHTML = DRAWERS.map(([k, n, key]) => `<button data-drawer="${k}" title="${n} (${key})">${svg(k)}<span>${n}</span><b class="badge"></b></button>`).join('');
  $('#dockBtns').addEventListener('click', e => { const b = e.target.closest('[data-drawer]'); if (b) toggleDrawer(b.dataset.drawer); });
  document.querySelectorAll('#speed button').forEach(b => b.onclick = () => setSpeed(+b.dataset.s));
  $('#drawer').addEventListener('pointerdown', drawerAction);
  $('#drawer').addEventListener('input', drawerInput);
  $('#card').addEventListener('pointerdown', cardAction);
  $('#card').addEventListener('change', cardChange);
  $('#town').onclick = renameTown;
  initMinimap();
}
function renameTown() { const n = prompt('Name your settlement', G.name); if (n && n.trim()) { G.name = n.trim().slice(0, 32); chronicle(`The settlement was renamed ${G.name}.`); } }
export function toggleDrawer(k) {
  if (open === k || !k) { open = null; $('#drawer').classList.add('hidden'); }
  else { open = k; $('#drawer').classList.remove('hidden'); $('#drawer').dataset.kind = k; renderDrawer(true); }
  document.querySelectorAll('[data-drawer]').forEach(b => b.classList.toggle('on', b.dataset.drawer === open));
}
export const drawerOpen = () => open;

// ───────────── HUD
let invHist = [], lastHour = -1;
export function updateHUD() {
  const h = S.hour();
  $('#d-day').textContent = 'Day ' + S.dayNum(); $('#d-season').textContent = D.SEASONS[S.season()].name; $('#d-year').textContent = 'Year ' + S.year();
  $('#d-time').textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 6) * 10).padStart(2, '0')}`;
  $('#town').textContent = G.name;
  const dayF = X.skyState.dayF; $('#sunicon').style.background = dayF > 0.6 ? '#f4c542' : dayF > 0.15 ? '#f08a4b' : '#8ea2d6';
  $('#seasonDot').style.background = ['#8fd16a', '#f2c94c', '#e0873a', '#cfe3f2'][S.season()];
  const pop = G.villagers.length, beds = S.beds(), mood = S.avgMood();
  const chips = [
    ['Food', fmt(S.foodTotal()), '#d4564a', foodTip()], ['Wood', fmt(G.inv.wood), D.ITEMS.wood.color], ['Stone', fmt(G.inv.stone), D.ITEMS.stone.color],
  ];
  if (G.techs.has('carpentry') || G.inv.planks > 0) chips.push(['Planks', fmt(G.inv.planks), D.ITEMS.planks.color]);
  if (G.techs.has('mining') || G.inv.ore > 0) chips.push(['Ore', fmt(G.inv.ore), D.ITEMS.ore.color]);
  if (G.techs.has('metalworking') || G.inv.tools > 0) chips.push(['Tools', fmt(G.inv.tools), D.ITEMS.tools.color]);
  if (G.techs.has('currency') || G.inv.coins > 0) chips.push(['Coins', fmt(G.inv.coins), D.ITEMS.coins.color]);
  chips.push(['Knowledge', fmt(G.knowledge), '#7a5fc0'], ['Culture', fmt(G.culture), '#d06a9a']);
  const moodC = mood >= 65 ? '#5fb37a' : mood >= 40 ? '#e0b44a' : '#d4564a';
  const html = chips.map(([n, v, c, tip]) => `<div class="chip" title="${tip || n}">${dot(c)}<span>${v}</span></div>`).join('') +
    `<div class="chip" title="Population / beds"><i class="dot pop"></i><span>${pop}</span><small class="${beds < pop ? 'bad' : ''}">/${beds}</small></div>` +
    `<div class="chip" title="Average mood"><i class="dot" style="background:${moodC};border-radius:50%"></i><span>${Math.round(mood)}%</span></div>`;
  if ($('#chips').innerHTML !== html) $('#chips').innerHTML = html;
  // badges
  const canResearch = Object.entries(D.TECHS).some(([k, t]) => !G.techs.has(k) && t.req.every(r => G.techs.has(r)) && G.knowledge >= t.cost);
  badge('research', canResearch); badge('culture', G.pendingTradition >= 0); badge('trade', G.ship && G.ship.phase === 'docked');
  badge('jobs', G.villagers.some(v => !v.child && v.job === 'idle'));
  document.querySelector('[data-drawer="trade"]').classList.toggle('dim', !S.tradeOpen());
  if (Math.floor(G.time) !== lastHour) { lastHour = Math.floor(G.time); invHist.push({ t: G.time, inv: { ...G.inv }, food: S.foodTotal() }); if (invHist.length > 26) invHist.shift(); }
}
function badge(k, on) { const b = document.querySelector(`[data-drawer="${k}"] .badge`); if (b) b.classList.toggle('on', !!on); }
const dailyFood = () => G.villagers.reduce((s, v) => s + 85 * (D.TRAITS[v.trait].hunger || 1) * (v.child ? 0.7 : 1), 0) / (38 * D.RATIONS[G.rations].mult);
function foodTip() { const d = dailyFood(); return `Food: ${D.FOODS.map(k => `${D.ITEMS[k].name} ${Math.floor(G.inv[k] || 0)}`).join(', ')}\nEating about ${Math.round(d)} a day (${d ? (S.foodTotal() / d).toFixed(1) : '∞'} days left)`; }
function trend(k) {
  if (invHist.length < 3) return '';
  const a = invHist[0], dtd = (G.time - a.t) / 24; if (dtd < 0.1) return '';
  const now = k === 'food' ? S.foodTotal() : (G.inv[k] || 0), was = k === 'food' ? a.food : (a.inv[k] || 0), r = (now - was) / dtd;
  if (Math.abs(r) < 0.5) return '<em class="flat">±0</em>';
  return `<em class="${r > 0 ? 'up' : 'down'}">${r > 0 ? '+' : ''}${Math.round(r)}/day</em>`;
}

// ───────────── drawers
let lastDrawer = '';
export function renderDrawer(force) {
  if (!open) return;
  const html = DRAW[open]();
  if (force || html !== lastDrawer) { $('#drawer').innerHTML = html; lastDrawer = html; }
}
const DRAW = {
  build() {
    const items = BUILDS().filter(([, d]) => (d.cat || 'Paths') === buildTab);
    const m = getMode();
    return `<div class="dh"><h2>Build</h2><div class="tabs">${D.BUILD_CATS.map(c => `<button data-tab="${c}" class="${c === buildTab ? 'on' : ''}">${c}</button>`).join('')}</div></div>
      <div class="grid">${items.map(([k, d, tile]) => {
        const lv = tile ? d : d.levels[0], tech = tile ? d.tech : d.tech, locked = tech && !G.techs.has(tech);
        const on = m && m.type === k;
        return `<button class="bcard ${locked ? 'locked' : ''} ${on ? 'on' : ''}" data-build="${k}" data-tile="${tile ? 1 : ''}" ${locked ? 'disabled' : ''}>
          <b>${tile ? d.name : d.levels[0].name}</b><span class="cost">${costHTML(lv.cost)}</span>
          <small>${locked ? `Needs ${D.TECHS[tech].name}` : esc(lv.desc || d.desc || '')}</small></button>`;
      }).join('')}
      ${buildTab === 'Paths' ? `<button class="bcard demo ${m && m.kind === 'demolish' ? 'on' : ''}" data-build="demolish"><b>Demolish</b><small>Click a building, path or bridge. Refunds half (all, if unfinished).</small></button>` : ''}</div>
      <p class="hint">Left-click to place · R to rotate · Right-click or Esc to stop</p>`;
  },
  jobs() {
    const adults = G.villagers.filter(v => !v.child), cnt = {}; for (const v of adults) cnt[v.job] = (cnt[v.job] || 0) + 1;
    const row = j => { const J = D.JOBS[j], cap = S.jobCapacity(j), lock = !S.jobUnlocked(j);
      return `<div class="jrow ${lock ? 'locked' : ''}" title="${esc(J.desc || '')}"><i class="jdot" style="background:${J.color}"></i><span class="name">${J.name}</span>
        ${lock ? `<small>${J.tech ? D.TECHS[J.tech].name : 'Locked'}</small>` : J.bld && cap === 0 ? `<small>Build a ${D.BLD[J.bld].levels[0].name}</small>` :
        `<button data-job="${j}" data-d="-1">−</button><b>${cnt[j] || 0}${J.bld ? `<small>/${cap}</small>` : ''}</b><button data-job="${j}" data-d="1">+</button>`}</div>`; };
    const kids = G.villagers.filter(v => v.child).length, elders = adults.filter(v => v.age >= 60).length;
    return `<div class="dh"><h2>Jobs</h2><span class="sub">${adults.length} adults · ${kids} children · ${elders} elders</span></div>
      <div class="jrow idle"><i class="jdot" style="background:${D.JOBS.idle.color}"></i><span class="name">Idle</span><b>${cnt.idle || 0}</b></div>
      <div class="cols"><div><h3>Gathering</h3>${D.FREE_JOBS.map(row).join('')}</div><div><h3>Workplaces</h3>${D.BLD_JOBS.map(row).join('')}</div></div>`;
  },
  stock() {
    const cap = S.storageCap(), cats = {};
    for (const [k, d] of Object.entries(D.ITEMS)) (cats[d.cat] = cats[d.cat] || []).push(k);
    const fd = dailyFood();
    return `<div class="dh"><h2>Stock</h2><span class="sub">Storage ${fmt(cap)} per good</span></div>
      <div class="cols3">${Object.entries(cats).map(([c, ks]) => `<div><h3>${c}</h3>${ks.map(k => {
        const v = G.inv[k] || 0, full = k !== 'coins' && v >= cap * 0.98;
        return `<div class="irow"><span>${dot(D.ITEMS[k].color)}${D.ITEMS[k].name}</span><b class="${full ? 'bad' : ''}">${fmt(v)}</b>${trend(k)}</div>${k !== 'coins' ? `<div class="mini"><i style="width:${Math.min(100, v / cap * 100)}%;background:${D.ITEMS[k].color}"></i></div>` : ''}`;
      }).join('')}</div>`).join('')}
      <div><h3>Overview</h3>
        <div class="irow"><span>${dot('#d4564a')}All food</span><b>${fmt(S.foodTotal())}</b>${trend('food')}</div>
        <div class="irow"><span>Eaten per day</span><b>${Math.round(fd)}</b></div>
        <div class="irow"><span>Days of food</span><b class="${fd && S.foodTotal() / fd < 2 ? 'bad' : ''}">${fd ? (S.foodTotal() / fd).toFixed(1) : '—'}</b></div>
        <div class="irow"><span>${dot('#7a5fc0')}Knowledge</span><b>${fmt(G.knowledge)}</b></div>
        <div class="irow"><span>${dot('#d06a9a')}Culture</span><b>${fmt(G.culture)}</b></div>
        <div class="irow"><span>Tools in use</span><b>${G.villagers.filter(v => v.tool > 0).length}</b></div>
        <p class="hint">Variety matters: villagers are happier eating several kinds of food. In winter each home burns wood.</p></div></div>`;
  },
  research() {
    const cols = [0, 1, 2, 3, 4];
    return `<div class="dh"><h2>Research</h2><span class="sub">${dot('#7a5fc0')}<b>${fmt(G.knowledge)}</b> knowledge</span></div>
      <div class="tree">${cols.map(c => `<div class="tcol">${Object.entries(D.TECHS).filter(([, t]) => t.col === c).map(([k, t]) => {
        const own = G.techs.has(k), avail = t.req.every(r => G.techs.has(r)), can = avail && G.knowledge >= t.cost;
        return `<button class="tech ${own ? 'own' : avail ? (can ? 'can' : 'avail') : 'lock'}" data-tech="${k}" ${own || !can ? 'disabled' : ''}>
          <b>${t.name}</b><small>${esc(t.desc)}</small>
          <span class="tc">${own ? '✓ Known' : avail ? `${t.cost} knowledge` : 'Needs ' + t.req.filter(r => !G.techs.has(r)).map(r => D.TECHS[r].name).join(', ')}</span></button>`;
      }).join('')}</div>`).join('')}</div>
      <p class="hint">Knowledge comes from your Town Center and from Scholars at a School.</p>`;
  },
  govern() {
    const g = D.GOVS[G.gov], lawsMax = g.laws, lvl = G.center ? G.center.level : 0;
    const mood = {}; for (const v of G.villagers) for (const [n, x] of v.moodParts) mood[n] = (mood[n] || 0) + x;
    const top = Object.entries(mood).map(([n, x]) => [n, x / Math.max(1, G.villagers.length)]).filter(a => Math.abs(a[1]) >= 0.5).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 8);
    const seg = (key, obj, cur) => `<div class="seg">${Object.entries(obj).map(([k, o]) => `<button data-set="${key}" data-val="${k}" class="${cur === k ? 'on' : ''}" title="${esc(o.desc || '')}">${o.name}</button>`).join('')}</div>`;
    return `<div class="dh"><h2>Government</h2><span class="sub">Mood ${Math.round(S.avgMood())}%</span></div>
      <div class="cols"><div>
        <h3>Form of government</h3>
        <div class="govs">${Object.entries(D.GOVS).map(([k, o]) => { const lock = (o.tech && !G.techs.has(o.tech)) || (o.center && lvl < o.center) || (o.needs && !S.builtCount(o.needs));
          return `<button class="gov ${G.gov === k ? 'on' : ''} ${lock ? 'locked' : ''}" data-gov="${k}" ${lock || G.gov === k ? 'disabled' : ''}><b>${o.name}</b><small>${esc(o.desc)}</small></button>`; }).join('')}</div>
        <p class="hint">Changing government costs 30 culture and causes a day of unrest.</p>
        <h3>Taxes ${G.techs.has('currency') ? `<span class="val">${Math.round(G.tax * 100)}%</span>` : ''}</h3>
        ${G.techs.has('currency') ? `<input type="range" min="0" max="30" step="1" value="${Math.round(G.tax * 100)}" data-tax><p class="hint">Daily income ≈ ${Math.round(G.villagers.filter(v => !v.child).length * G.tax * 12 * (g.tax || 1))} coins · −${Math.round(G.tax * 60)} mood</p>` : '<p class="hint">Research Currency to collect taxes.</p>'}
        <h3>Rations</h3>${seg('rations', D.RATIONS, G.rations)}
        <h3>Working hours</h3>${seg('hours', D.HOURS, G.hours)}
      </div><div>
        <h3>Laws <span class="val">${G.laws.size}/${lawsMax}</span></h3>
        ${Object.entries(D.LAWS).map(([k, l]) => { const on = G.laws.has(k), lock = l.tech && !G.techs.has(l.tech);
          return `<button class="law ${on ? 'on' : ''} ${lock ? 'locked' : ''}" data-law="${k}" ${lock ? 'disabled' : ''}><i class="tog"></i><span><b>${l.name}</b><small>${lock ? 'Needs ' + D.TECHS[l.tech].name : esc(l.desc)}</small></span></button>`; }).join('')}
        <h3>What people feel</h3><div class="feel">${top.map(([n, x]) => `<span class="${x > 0 ? 'up' : 'down'}">${esc(n)} ${x > 0 ? '+' : ''}${Math.round(x)}</span>`).join('') || '<span>Nothing yet</span>'}</div>
      </div></div>`;
  },
  culture() {
    const next = D.TRADITIONS[G.traditions.length], prev = G.traditions.length ? D.TRADITIONS[G.traditions.length - 1].at : 0;
    const pend = G.pendingTradition >= 0 ? D.TRADITIONS[G.pendingTradition] : null;
    const all = D.TRADITIONS.flatMap(t => t.opts);
    return `<div class="dh"><h2>Culture</h2><span class="sub">${dot('#d06a9a')}<b>${fmt(G.culture)}</b> to spend · ${fmt(G.cultureTotal)} earned</span></div>
      <div class="cols"><div>
        ${pend ? `<h3>Choose a tradition</h3><div class="trads">${pend.opts.map(o => `<button class="trad" data-trad="${o.id}"><b>${o.name}</b><small>${o.desc}</small></button>`).join('')}</div>`
          : next ? `<h3>Next tradition at ${next.at} culture</h3><div class="mini big"><i style="width:${Math.min(100, (G.cultureTotal - prev) / (next.at - prev) * 100)}%;background:#d06a9a"></i></div>` : '<h3>All traditions chosen</h3>'}
        <h3>Traditions</h3><div class="feel">${G.traditions.map(id => { const o = all.find(a => a.id === id); return `<span class="up" title="${esc(o.desc)}">${o.name}</span>`; }).join('') || '<span>None yet</span>'}</div>
        <p class="hint">Culture comes from Shrines, festivals, gardens and statues.</p>
        <h3>${esc(G.name)}</h3>
        <div class="stats"><span>Founded<b>Year 1</b></span><span>Born<b>${G.stats.births}</b></span><span>Died<b>${G.stats.deaths}</b></span><span>Arrived<b>${G.stats.arrivals}</b></span><span>Left<b>${G.stats.departures}</b></span><span>Built<b>${G.stats.built}</b></span></div>
        <button class="btn" data-act="rename">Rename settlement</button>
      </div><div><h3>Chronicle</h3><div class="chron">${G.chronicle.slice().reverse().map(c => `<p><em>Day ${c.d}</em>${esc(c.t)}</p>`).join('')}</div></div></div>`;
  },
  trade() {
    if (!S.tradeOpen()) return `<div class="dh"><h2>Trade</h2></div><p class="empty">Build a <b>Market</b> (Currency) and staff it with a merchant to trade at any time, or a <b>Dock</b> (Sailing) to receive trade ships with better prices.</p>`;
    const ship = G.ship && G.ship.phase === 'docked';
    return `<div class="dh"><h2>Trade</h2><span class="sub">${ship ? 'Trade ship docked: good prices' : 'Market prices'} · ${dot(D.ITEMS.coins.color)}<b>${fmt(G.inv.coins || 0)}</b></span></div>
      <table class="trade"><tr><th></th><th>Have</th><th>Sell</th><th></th><th>Buy</th><th></th></tr>
      ${Object.entries(D.ITEMS).filter(([k]) => k !== 'coins').map(([k, d]) => { const q = d.value >= 10 ? 1 : 10;
        return `<tr><td>${dot(d.color)}${d.name}</td><td>${fmt(G.inv[k] || 0)}</td><td>${S.price(k, false)}</td><td><button data-trade="${k}" data-q="${q}" data-buy="">Sell ${q}</button></td><td>${S.price(k, true)}</td><td><button data-trade="${k}" data-q="${q}" data-buy="1">Buy ${q}</button></td></tr>`; }).join('')}</table>`;
  },
  menu() {
    let save = null; try { save = JSON.parse(localStorage.getItem('isle-save-v2')); } catch { }
    return `<div class="dh"><h2>${esc(G.name)}</h2><span class="sub">${save ? `Last save: Day ${save.day}, ${new Date(save.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Not saved yet'}</span></div>
      <div class="menu">
        <button class="btn" data-act="save">Save</button><button class="btn" data-act="load">Load last save</button>
        <button class="btn" data-act="export">Export save (.json)</button><button class="btn" data-act="stats">Export stats (.csv)</button>
        <button class="btn" data-act="import">Import save…</button><button class="btn" data-act="new">New island</button>
        <button class="btn" data-act="quality">Graphics: ${X.Q.shadows ? 'High' : 'Low'}</button><button class="btn" data-act="help">Controls</button>
      </div>
      <p class="hint">Autosaves every minute and at sunrise, in this browser.</p>
      <div class="help ${showHelp ? '' : 'hidden'}"><p><b>Mouse</b> Left-drag pan · Right-drag rotate · Wheel zoom · Shift-drag to select many</p>
        <p><b>Orders</b> Select villagers, then right-click a tree, rock, bush, deer, site, workplace, house or open ground.</p>
        <p><b>Keys</b> WASD move · Q/E turn · Space pause · 1/2/3 speed · B J I R G C T drawers · F follow · H home · M minimap · Del demolish selected</p></div>`;
  },
};
let showHelp = false;
function BUILDS() {
  const out = Object.entries(D.BLD).filter(([, d]) => !d.noBuild).map(([k, d]) => [k, d, false]);
  for (const [k, d] of Object.entries(D.TILES)) out.push([k, { ...d, cat: 'Paths' }, true]);
  return out;
}
function drawerAction(e) {
  const t = e.target.closest('button,[data-tab]'); if (!t || t.disabled) return;
  const ds = t.dataset;
  if (ds.tab) { buildTab = ds.tab; renderDrawer(true); return; }
  if (ds.build) { const m = getMode(); if (m && m.type === ds.build) setMode(null); else setMode(ds.build === 'demolish' ? { kind: 'demolish', type: 'demolish' } : { kind: ds.tile ? 'tile' : 'bld', type: ds.build }); renderDrawer(true); return; }
  if (ds.job) {
    const j = ds.job, d = +ds.d;
    if (d > 0) { const v = G.villagers.filter(v => !v.child && v.job === 'idle').sort((a, b) => (a.state === 'sleeping') - (b.state === 'sleeping'))[0];
      if (!v) toast('No idle villagers', 'warn'); else if (!S.setJob(v, j)) toast('No free workplace: build or upgrade one', 'warn'); }
    else { const v = G.villagers.filter(v => v.job === j).sort((a, b) => a.carry.amt - b.carry.amt)[0]; if (v) S.setJob(v, 'idle'); }
    renderDrawer(true); return;
  }
  if (ds.tech) { const t = D.TECHS[ds.tech]; if (G.knowledge >= t.cost) { G.knowledge -= t.cost; G.techs.add(ds.tech); toast(`Discovered ${t.name}`, 'good'); chronicle(`Scholars mastered ${t.name}.`); } renderDrawer(true); return; }
  if (ds.gov) { if (G.culture < 30) { toast('Need 30 culture to change government', 'warn'); return; } G.culture -= 30; G.gov = ds.gov; const max = D.GOVS[G.gov].laws; while (G.laws.size > max) G.laws.delete([...G.laws].pop());
    S.addMod('Change of government', -8, 24); toast(`${D.GOVS[G.gov].name} established`, 'good'); chronicle(`${G.name} became a ${D.GOVS[G.gov].name}.`); renderDrawer(true); return; }
  if (ds.set) { G[ds.set] = ds.val; renderDrawer(true); return; }
  if (ds.law) { const k = ds.law; if (G.laws.has(k)) G.laws.delete(k); else { if (G.laws.size >= D.GOVS[G.gov].laws) { toast('Law limit reached for this government', 'warn'); return; } G.laws.add(k); chronicle(`The law of ${D.LAWS[k].name} was enacted.`); } renderDrawer(true); return; }
  if (ds.trad) { const id = ds.trad; G.traditions.push(id); G.pendingTradition = -1; const o = D.TRADITIONS.flatMap(t => t.opts).find(a => a.id === id); toast(`Tradition adopted: ${o.name}`, 'culture'); chronicle(`The people embraced the tradition of ${o.name}.`); S.addCulture(0); renderDrawer(true); return; }
  if (ds.trade) { const err = S.trade(ds.trade, +ds.q, !!ds.buy); if (err) toast(err, 'warn'); renderDrawer(true); return; }
  if (ds.act) {
    const a = ds.act;
    if (a === 'save') saveGame(true); else if (a === 'load') loadGame(); else if (a === 'export') exportSave(); else if (a === 'stats') exportStats();
    else if (a === 'import') importSave(); else if (a === 'new') newIsland(); else if (a === 'rename') renameTown();
    else if (a === 'quality') { X.setQuality(!X.Q.shadows); try { localStorage.setItem('isle-quality', X.Q.shadows ? 'high' : 'low'); } catch { } }
    else if (a === 'help') showHelp = !showHelp;
    renderDrawer(true);
  }
}
function drawerInput(e) { if (e.target.dataset.tax !== undefined) { G.tax = +e.target.value / 100; const v = e.target.closest('div').querySelector('.val'); if (v) v.textContent = e.target.value + '%'; } }

// ───────────── selection card
let lastCard = '';
export function renderCard(force) {
  const el = $('#card'), sel = G.sel;
  if (!sel.length) { el.classList.add('hidden'); lastCard = ''; return; }
  el.classList.remove('hidden');
  const html = sel.length > 1 ? multiCard(sel) : sel[0].cls === 'vil' ? vilCard(sel[0]) : sel[0].cls === 'bld' ? bldCard(sel[0]) : sel[0].cls === 'deer' ? deerCard() : nodeCard(sel[0]);
  if (force || html !== lastCard) { const focused = document.activeElement && el.contains(document.activeElement) && document.activeElement.tagName === 'SELECT'; if (!focused || force) { el.innerHTML = html; lastCard = html; } }
}
const bar = (l, v, c) => `<div class="bar"><span>${l}</span><div><i style="width:${Math.max(0, Math.min(100, v))}%;background:${c}"></i></div></div>`;
function jobOptions(cur) { return ['idle', ...D.FREE_JOBS, ...D.BLD_JOBS].filter(j => S.jobUnlocked(j)).map(j => `<option value="${j}" ${j === cur ? 'selected' : ''}>${D.JOBS[j].name}${D.JOBS[j].bld ? ` (${G.villagers.filter(v => v.job === j).length}/${S.jobCapacity(j)})` : ''}</option>`).join(''); }
function describe(v) {
  if (v.state === 'sleeping') return v.target && v.target.type === 'house' ? (v.sick ? 'Resting at home, ill' : 'Asleep at home') : 'Asleep by the fire';
  const w = v.state === 'walk', t = v.target;
  switch (v.task) {
    case 'work': {
      if (t && t.cls === 'node') { const a = { tree: ['chop wood', 'Chopping wood'], rock: ['cut stone', 'Cutting stone'], ore: ['mine ore', 'Mining ore'], gold: ['mine gold', 'Mining gold'], bush: ['pick berries', 'Picking berries'] }[t.kind]; return w ? `Heading out to ${a[0]}` : a[1]; }
      if (t && t.cls === 'bld') return (w ? 'Heading to the ' : 'Working at the ') + D.BLD[t.type].levels[t.level].name.toLowerCase() + (v.thought && !w ? ` · ${v.thought}` : '');
      return 'Working';
    }
    case 'hunt': return w ? 'Stalking a deer' : 'Hunting';
    case 'build': return t ? (w ? 'Heading to build' : `Building · ${Math.floor((t.built ? t.upProgress : t.progress) * 100)}%`) : 'Building';
    case 'drop': return `Carrying ${v.carry.amt} ${D.ITEMS[v.carry.type]?.name.toLowerCase()} to storage`;
    case 'eat': return 'Going to eat';
    case 'sleep': return 'Going to bed';
    case 'celebrate': return 'Celebrating!';
    case 'study': return 'At school';
    case 'move': return w ? 'Walking' : 'Waiting';
    default: return v.child ? 'Playing' : v.job === 'idle' ? 'Idle: give them a job' : (v.thought || 'Looking for work');
  }
}
function vilCard(v) {
  const stage = v.child ? 'Child' : v.age >= 60 ? 'Elder' : 'Adult', tr = D.TRAITS[v.trait], sk = S.skillLvl(v);
  const moodC = v.mood >= 65 ? '#5fb37a' : v.mood >= 40 ? '#e0b44a' : '#d4564a';
  return `<div class="ch"><div><b>${esc(v.name)}</b><span class="sub">${stage} · age ${Math.floor(v.age)} · <span title="${esc(tr.desc)}">${tr.name}</span></span></div><button class="x" data-act="close">×</button></div>
    <div class="state">${esc(describe(v))}</div>
    ${bar('Mood', v.mood, moodC)}${bar('Energy', v.energy, '#6aa3e0')}${bar('Food', v.full, '#e0905a')}${bar('Health', v.health, v.sick ? '#c08ad0' : '#5fb37a')}
    <div class="tags">${v.sick ? '<span class="down">Sick</span>' : ''}${v.cold ? '<span class="down">Cold</span>' : ''}${v.tool > 0 ? '<span class="up">Has tools</span>' : ''}${sk ? `<span>Skill ${'★'.repeat(sk)}</span>` : ''}${v.home ? `<span>${D.BLD.house.levels[v.home.level].name}</span>` : '<span class="down">Homeless</span>'}</div>
    <div class="feel small">${v.moodParts.slice(0, 6).map(([n, x]) => `<span class="${x > 0 ? 'up' : 'down'}">${esc(n)} ${x > 0 ? '+' : ''}${x}</span>`).join('')}</div>
    ${v.child ? '' : `<label class="sel">Job <select data-jobsel>${jobOptions(v.job)}</select></label>`}
    <div class="row"><button class="btn" data-act="follow">Follow</button>${v.home ? '<button class="btn" data-act="home">Home</button>' : ''}</div>`;
}
function multiCard(sel) {
  const vs = sel.filter(s => s.cls === 'vil');
  return `<div class="ch"><div><b>${vs.length} villagers</b><span class="sub">Right-click to give an order</span></div><button class="x" data-act="close">×</button></div>
    <div class="names">${vs.slice(0, 18).map(v => `<span style="border-color:${D.JOBS[v.child ? 'idle' : v.job].color}">${esc(v.name)}</span>`).join('')}${vs.length > 18 ? `<span>+${vs.length - 18}</span>` : ''}</div>
    <label class="sel">Set job <select data-jobsel="all"><option value="">Choose…</option>${jobOptions('')}</select></label>`;
}
function bldCard(b) {
  const d = D.BLD[b.type], lv = d.levels[b.level], nx = d.levels[b.level + 1];
  let st = '';
  if (!b.built) st = `${bar('Building', b.progress * 100, '#4f86c6')}<div class="hint">${b.builders ? `${b.builders} builder${b.builders > 1 ? 's' : ''} at work` : 'Waiting for a builder'}</div>`;
  else if (b.upgrading) st = `${bar('Upgrading', b.upProgress * 100, '#4f86c6')}<div class="hint">${b.builders ? 'Builders at work' : 'Waiting for a builder'}</div>`;
  let info = '';
  if (b.built && b.type === 'house') info = `<div class="hint">Beds ${b.residents.length}/${lv.beds}${lv.comfort ? ` · +${lv.comfort} comfort` : ''}</div><div class="names">${b.residents.map(r => `<span>${esc(r.name)}</span>`).join('')}</div>${(b.amen || []).length ? `<div class="feel small">${b.amen.map(([n, m]) => `<span class="up">${n} +${m}</span>`).join('')}</div>` : ''}`;
  if (b.built && d.job) info = `<div class="hint">${D.JOBS[d.job].name}s ${b.jobbers.length}/${lv.slots}${lv.recipe ? ` · ${recipeText(lv.recipe)}` : ''}</div><div class="names">${b.jobbers.map(r => `<span>${esc(r.name)}</span>`).join('')}</div>${b.jobbers.length < lv.slots && S.jobUnlocked(d.job) ? `<button class="btn" data-act="hire">Hire an idle villager</button>` : ''}`;
  if (b.built && lv.storage) info += `<div class="hint">Adds ${lv.storage} storage</div>`;
  if (b.type === 'farm' && b.built) info += bar('Crop', b.crop * 100, '#d9a92e');
  const up = b.built && !b.upgrading && nx ? `<div class="up-box"><div><b>Upgrade to ${nx.name}</b><small>${esc(nx.desc || '')}</small><span class="cost">${costHTML(nx.cost)}</span></div>
    <button class="btn primary" data-act="upgrade" ${nx.tech && !G.techs.has(nx.tech) ? 'disabled' : ''}>${nx.tech && !G.techs.has(nx.tech) ? 'Needs ' + D.TECHS[nx.tech].name : 'Upgrade'}</button></div>` : '';
  return `<div class="ch"><div><b>${lv.name}</b><span class="sub">${d.levels.length > 1 ? `Level ${b.level + 1}/${d.levels.length}` : d.cat || ''}</span></div><button class="x" data-act="close">×</button></div>
    <div class="state">${esc(lv.desc || '')}</div>${st}${info}${up}
    ${b.type !== 'center' ? `<div class="row"><button class="btn danger" data-act="demolish">Demolish</button></div>` : ''}`;
}
const recipeText = r => (r.in ? Object.entries(r.in).map(([k, n]) => `${n} ${D.ITEMS[k].name.toLowerCase()}`).join(' + ') + ' → ' : '') + (r.out ? Object.entries(r.out).map(([k, n]) => `${n} ${k === 'knowledge' || k === 'culture' ? k : D.ITEMS[k].name.toLowerCase()}`).join(', ') : 'happiness');
function nodeCard(n) {
  const nm = { tree: 'Tree', rock: 'Rock', ore: 'Iron vein', gold: 'Gold vein', bush: 'Berry bush' }[n.kind];
  return `<div class="ch"><div><b>${nm}</b><span class="sub">${D.ITEMS[S.NODE_YIELD[n.kind]].name}</span></div><button class="x" data-act="close">×</button></div>
    <div class="state">${Math.floor(n.amount)} left${n.workers ? ` · ${n.workers} working` : ''}</div>
    <div class="hint">${n.kind === 'bush' ? 'Regrows over time, but not in winter.' : n.kind === 'tree' ? 'Woodcutters fell trees; forests slowly spread.' : n.kind === 'rock' ? 'Quarriers cut stone here.' : 'Miners dig here (needs Mining).'}</div>`;
}
const deerCard = () => `<div class="ch"><div><b>Deer</b><span class="sub">Wildlife</span></div><button class="x" data-act="close">×</button></div><div class="hint">Hunters bring back meat. Herds slowly recover.</div>`;
function cardAction(e) {
  const t = e.target.closest('[data-act]'); if (!t || t.disabled) return;
  const a = t.dataset.act, s = G.sel[0];
  if (a === 'close') { G.sel.length = 0; G.selChanged = true; return; }
  if (a === 'follow') { G.follow = s; return; }
  if (a === 'home' && s.home) { const c = S.centerOf(s.home); focusOn(c.x, c.z); return; }
  if (a === 'upgrade') { const err = S.startUpgrade(s); if (err) toast(err, 'warn'); renderCard(true); return; }
  if (a === 'demolish') { S.demolish(s); return; }
  if (a === 'hire') { const job = D.BLD[s.type].job, v = G.villagers.find(v => !v.child && v.job === 'idle'); if (!v) { toast('No idle villagers', 'warn'); return; }
    if (v.workplace) {} S.setJob(v, job); if (v.workplace !== s && s.jobbers.length < S.slots(s)) { const w = v.workplace; if (w) w.jobbers.splice(w.jobbers.indexOf(v), 1); s.jobbers.push(v); v.workplace = s; S.decide(v); } renderCard(true); }
}
function cardChange(e) {
  if (e.target.dataset.jobsel === undefined) return;
  const job = e.target.value; if (!job) return;
  const vs = e.target.dataset.jobsel === 'all' ? G.sel.filter(s => s.cls === 'vil' && !s.child) : [G.sel[0]];
  let fail = 0; for (const v of vs) if (!S.setJob(v, job)) fail++;
  if (fail) toast(`${fail} could not be assigned: no free workplace`, 'warn');
  renderCard(true);
}

// ───────────── toasts, chronicle, events
export function toast(msg, kind = '') {
  const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = msg;
  const box = $('#toasts'); box.prepend(el); while (box.children.length > 4) box.lastChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 500); }, 5200);
}
export function chronicle(t) { G.chronicle.push({ d: S.dayNum(), t }); if (G.chronicle.length > 300) G.chronicle.shift(); }
let evQueue = [], speedBefore = 1;
export function openEvent(ev) {
  evQueue.push(ev); if (evQueue.length > 1) return;
  showEvent();
}
function showEvent() {
  const ev = evQueue[0]; if (!ev) return;
  speedBefore = G.speed || G.lastSpeed || 1; setSpeed(0);
  const m = $('#modal'); m.classList.remove('hidden');
  m.innerHTML = `<div class="ev glass"><small>Day ${S.dayNum()} · ${D.SEASONS[S.season()].name}</small><h2>${esc(ev.title)}</h2><p>${esc(ev.text)}</p><div class="choices">${ev.choices.map((c, i) => `<button class="btn ${i === 0 ? 'primary' : ''}" data-ch="${i}">${esc(c.label)}</button>`).join('')}</div></div>`;
  m.onclick = e => { const b = e.target.closest('[data-ch]'); if (!b) return; ev.choices[+b.dataset.ch].act(); chronicle(`${ev.title}: ${ev.choices[+b.dataset.ch].label.replace(/\s*\(.*\)$/, '')}.`);
    evQueue.shift(); m.classList.add('hidden'); m.onclick = null; setSpeed(speedBefore); if (evQueue.length) showEvent(); };
}
export const eventOpen = () => evQueue.length > 0;

// ───────────── tooltip
export function tooltip(x, y, text) {
  const el = $('#tip'); if (!text) { el.style.display = 'none'; return; }
  el.style.display = 'block'; el.textContent = text; el.style.left = (x + 14) + 'px'; el.style.top = (y + 14) + 'px';
}
export function entityLabel(e) {
  if (!e) return '';
  if (e.cls === 'vil') return `${e.name} · ${e.child ? 'Child' : D.JOBS[e.job].name}`;
  if (e.cls === 'deer') return 'Deer';
  if (e.cls === 'node') return `${{ tree: 'Tree', rock: 'Rock', ore: 'Iron vein', gold: 'Gold vein', bush: 'Berry bush' }[e.kind]} · ${Math.floor(e.amount)}`;
  if (e.cls === 'bld') { const n = D.BLD[e.type].levels[e.level].name; return !e.built ? `${n} · ${Math.floor(e.progress * 100)}% built` : e.upgrading ? `${n} · upgrading` : n; }
  return '';
}

// ───────────── minimap
let mm, mctx, mimg, mDirty = true, mScale = 1;
const TILE_RGB = { [T.DEEP]: [26, 74, 112], [T.SHALLOW]: [64, 160, 180], [T.SAND]: [232, 214, 162], [T.GRASS]: [120, 180, 92], [T.HILL]: [150, 158, 112], [T.MOUNT]: [150, 146, 140] };
function initMinimap() {
  mm = $('#minimap'); const N = G.N; mm.width = N; mm.height = N; mctx = mm.getContext('2d'); mimg = mctx.createImageData(N, N);
  const go = e => { const r = mm.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width * N - G.H, z = (e.clientY - r.top) / r.height * N - G.H; focusOn(x, z); };
  let drag = false;
  mm.addEventListener('pointerdown', e => { drag = true; mm.setPointerCapture(e.pointerId); go(e); });
  mm.addEventListener('pointermove', e => { if (drag) go(e); });
  mm.addEventListener('pointerup', () => drag = false);
}
export const minimapDirty = () => { mDirty = true; };
export function drawMinimap(camCorners) {
  if (!mm || mm.style.display === 'none') return;
  const N = G.N, d = mimg.data;
  if (mDirty) {
    for (let i = 0; i < N * N; i++) {
      const o = i * 4; if (!G.explored[i]) { d[o] = 24; d[o + 1] = 32; d[o + 2] = 46; d[o + 3] = 255; continue; }
      const c = G.road[i] ? [214, 191, 140] : G.bridge[i] ? [176, 138, 92] : TILE_RGB[G.tile[i]];
      const e = G.occ[i]; let r = c[0], g = c[1], b = c[2];
      if (e && e.cls === 'node') { if (e.kind === 'tree') { r = 62; g = 120; b = 60; } else if (e.kind === 'bush') { r = 170; g = 80; b = 70; } else if (e.kind === 'gold') { r = 240; g = 200; b = 70; } else { r = 120; g = 120; b = 118; } }
      if (e && e.cls === 'bld') { r = 250; g = 246; b = 236; }
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
    }
    mDirty = false;
  }
  mctx.putImageData(mimg, 0, 0);
  mctx.fillStyle = '#ffd24a';
  for (const v of G.villagers) mctx.fillRect(v.x + G.H - 0.5, v.z + G.H - 0.5, 1.4, 1.4);
  if (G.ship) { mctx.fillStyle = '#fff'; mctx.fillRect(G.ship.x + G.H - 1, G.ship.z + G.H - 1, 2.5, 2.5); }
  if (camCorners) { mctx.strokeStyle = 'rgba(255,255,255,.9)'; mctx.lineWidth = 0.8; mctx.beginPath(); camCorners.forEach((p, i) => i ? mctx.lineTo(p.x + G.H, p.z + G.H) : mctx.moveTo(p.x + G.H, p.z + G.H)); mctx.closePath(); mctx.stroke(); }
}
