// Static game definitions. Everything tunable lives here.

export const DAY_SEC = 140;          // real seconds per in-game day at 1×
export const SEASON_DAYS = 5;
export const SEASONS = [
  { name: 'Spring', grow: 1.15, berry: 1.2, tint: [0.92, 1.06, 0.88], leaf: '#5fae55', snow: 0 },
  { name: 'Summer', grow: 1.0, berry: 1.0, tint: [1.0, 1.0, 0.92], leaf: '#4f9a48', snow: 0 },
  { name: 'Autumn', grow: 0.8, berry: 0.7, tint: [1.12, 0.96, 0.74], leaf: '#d0873a', snow: 0 },
  { name: 'Winter', grow: 0, berry: 0, tint: [0.95, 0.98, 1.05], leaf: '#6f8f78', snow: 1 },
];

export const ITEMS = {
  wood:    { name: 'Wood',     color: '#b5763c', value: 1,   cat: 'Raw' },
  stone:   { name: 'Stone',    color: '#8d96a0', value: 1.5, cat: 'Raw' },
  ore:     { name: 'Iron ore', color: '#8a5a4e', value: 3,   cat: 'Raw' },
  gold:    { name: 'Gold',     color: '#e3b53b', value: 10,  cat: 'Raw' },
  berries: { name: 'Berries',  color: '#d4564a', value: 1,   cat: 'Food', nut: 30 },
  grain:   { name: 'Grain',    color: '#e2c06a', value: 1,   cat: 'Food', nut: 30 },
  fish:    { name: 'Fish',     color: '#5aa0c8', value: 1.5, cat: 'Food', nut: 40 },
  meat:    { name: 'Meat',     color: '#b8534a', value: 2,   cat: 'Food', nut: 50 },
  bread:   { name: 'Bread',    color: '#d79a4e', value: 2.5, cat: 'Food', nut: 60 },
  planks:  { name: 'Planks',   color: '#d2a26b', value: 3,   cat: 'Goods' },
  tools:   { name: 'Tools',    color: '#6f7f8f', value: 12,  cat: 'Goods' },
  coins:   { name: 'Coins',    color: '#f0c64a', value: 1,   cat: 'Wealth' },
};
export const FOODS = Object.keys(ITEMS).filter(k => ITEMS[k].nut);

export const JOBS = {
  idle:       { name: 'Idle',       color: '#b9b3a8' },
  builder:    { name: 'Builder',    color: '#4f86c6', desc: 'Constructs and upgrades buildings.' },
  woodcutter: { name: 'Woodcutter', color: '#a86a32', node: ['tree'], desc: 'Fells trees for wood.' },
  quarrier:   { name: 'Quarrier',   color: '#8792a0', node: ['rock'], desc: 'Cuts stone from rocks.' },
  miner:      { name: 'Miner',      color: '#6d4f47', node: ['ore', 'gold'], tech: 'mining', desc: 'Mines iron ore and gold veins.' },
  gatherer:   { name: 'Gatherer',   color: '#d4564a', node: ['bush'], desc: 'Picks berries. Bushes regrow, except in winter.' },
  hunter:     { name: 'Hunter',     color: '#7b8f3a', deer: true, desc: 'Hunts deer for meat.' },
  farmer:     { name: 'Farmer',     color: '#d9a92e', bld: 'farm' },
  fisher:     { name: 'Fisher',     color: '#3f8fbf', bld: 'fishery' },
  sawyer:     { name: 'Sawyer',     color: '#c48a4e', bld: 'sawmill' },
  smith:      { name: 'Smith',      color: '#4a4f57', bld: 'smithy' },
  baker:      { name: 'Baker',      color: '#e0a860', bld: 'bakery' },
  scholar:    { name: 'Scholar',    color: '#7a5fc0', bld: 'school' },
  priest:     { name: 'Priest',     color: '#ece6da', bld: 'temple' },
  merchant:   { name: 'Merchant',   color: '#2f9e8f', bld: 'market' },
  innkeeper:  { name: 'Innkeeper',  color: '#9c4a6a', bld: 'tavern' },
  healer:     { name: 'Healer',     color: '#5fbf8a', bld: 'healer' },
};
export const FREE_JOBS = ['builder', 'woodcutter', 'quarrier', 'miner', 'gatherer', 'hunter'];
export const BLD_JOBS = ['farmer', 'fisher', 'sawyer', 'smith', 'baker', 'scholar', 'priest', 'merchant', 'innkeeper', 'healer'];

export const TRAITS = {
  hardworking: { name: 'Hardworking', desc: 'Works 15% faster', work: 1.15 },
  lazy:        { name: 'Lazy', desc: 'Works 12% slower, but content', work: 0.88, mood: 3 },
  strong:      { name: 'Strong', desc: 'Carries 3 more', carry: 3 },
  nimble:      { name: 'Nimble', desc: 'Walks 15% faster', speed: 1.15 },
  glutton:     { name: 'Glutton', desc: 'Eats 25% more', hunger: 1.25, mood: 2 },
  cheerful:    { name: 'Cheerful', desc: '+8 mood', mood: 8 },
  gloomy:      { name: 'Gloomy', desc: '−6 mood', mood: -6 },
  curious:     { name: 'Curious', desc: '+30% research as a scholar', research: 1.3 },
  devout:      { name: 'Devout', desc: '+30% culture as a priest', culture: 1.3 },
  hardy:       { name: 'Hardy', desc: 'Rarely falls ill, heals fast', hardy: true },
};

export const NAMES = ['Ari','Bren','Cato','Dara','Eli','Fen','Gale','Hana','Ivo','Juno','Kai','Lio','Mira','Nell','Oren','Pia','Quin','Rhea','Sol','Tess',
  'Ula','Vale','Wren','Yara','Zed','Ada','Bo','Cyra','Dov','Ema','Finn','Gus','Isla','Jory','Kit','Lark','Moss','Nia','Odo','Pell','Rook','Sage','Tal',
  'Una','Vik','Wynn','Ash','Bee','Coll','Dune','Edda','Fox','Greer','Hale','Iris','Jules','Kestrel','Linden','Maren','Nico','Opal','Piper','Reed',
  'Saffi','Thorn','Ude','Vesna','Willa','Yuri','Zora','Alder','Briar','Corin','Delia','Esk','Flint','Gwen','Hollis','Idris','Jett','Kora','Lumen'];
export const TOWN_NAMES = ['New Haven','Saltmere','Driftwood','Greywater','Low Tide','Fernhold','Cinderbay','Marrow Point','Kestrel Cove','Amberly'];

// Buildings. `levels[0]` is the base building; upgrading moves to the next level.
// aura: mood bonus for homes within radius r. job: the workplace job type. rate: seconds per cycle per worker.
export const BLD = {
  center: { name: 'Town Center', w: 2, h: 2, unique: true, drop: true, noBuild: true, levels: [
    { name: 'Camp', storage: 300, know: 4, desc: 'Where it all began. Stores goods; the homeless sleep by its fire.' },
    { name: 'Village Hall', cost: { wood: 60, stone: 50 }, work: 30, storage: 600, know: 8, tech: 'masonry', desc: 'More storage and research. Unlocks Monarchy.' },
    { name: 'Town Hall', cost: { stone: 120, planks: 50, tools: 5, coins: 60 }, work: 45, storage: 1000, know: 14, tech: 'architecture', desc: 'The seat of a real town. Unlocks the Republic.' },
  ] },
  house: { name: 'House', w: 1, h: 1, cat: 'Living', levels: [
    { name: 'Hut', cost: { wood: 20 }, work: 10, beds: 3, comfort: 0, fire: 1, desc: 'Sleeps 3. A roof over their heads.' },
    { name: 'Cottage', cost: { wood: 10, planks: 12, stone: 10 }, work: 14, beds: 5, comfort: 8, fire: 1.5, tech: 'carpentry', desc: 'Sleeps 5, more comfortable.' },
    { name: 'Townhouse', cost: { stone: 30, planks: 20, tools: 2, coins: 15 }, work: 20, beds: 8, comfort: 15, fire: 2, tech: 'architecture', desc: 'Sleeps 8 in comfort.' },
  ] },
  storehouse: { name: 'Storehouse', w: 2, h: 2, cat: 'Industry', drop: true, levels: [
    { name: 'Storehouse', cost: { wood: 35, stone: 10 }, work: 16, storage: 250, desc: 'Drop-off point and +250 storage. Build near work sites.' },
    { name: 'Warehouse', cost: { planks: 30, stone: 30 }, work: 20, storage: 600, tech: 'carpentry', desc: '+600 storage.' },
  ] },
  farm: { name: 'Farm', w: 3, h: 3, cat: 'Food', passable: true, job: 'farmer', tech: 'agriculture', levels: [
    { name: 'Farm', cost: { wood: 25, stone: 5 }, work: 14, slots: 2, yield: 6, desc: 'Farmers grow grain. Nothing grows in winter.' },
    { name: 'Irrigated Farm', cost: { planks: 15, stone: 15 }, work: 16, slots: 3, yield: 9, tech: 'irrigation', desc: 'Bigger harvests, one more farmer.' },
    { name: 'Estate', cost: { planks: 20, tools: 2, coins: 20 }, work: 20, slots: 4, yield: 12, tech: 'irrigation', desc: 'A windmill-powered estate.' },
  ] },
  fishery: { name: 'Fishery', w: 1, h: 1, cat: 'Food', coastal: true, job: 'fisher', tech: 'fishing', levels: [
    { name: 'Fishing Hut', cost: { wood: 25 }, work: 10, slots: 2, rate: 2.4, desc: 'Fishers catch fish all year. Must touch water.' },
    { name: 'Fishing Wharf', cost: { planks: 20, stone: 10 }, work: 14, slots: 3, rate: 1.8, tech: 'sailing', desc: 'Faster catches, one more fisher.' },
  ] },
  sawmill: { name: 'Sawmill', w: 2, h: 2, cat: 'Industry', job: 'sawyer', tech: 'carpentry', levels: [
    { name: 'Sawpit', cost: { wood: 40, stone: 10 }, work: 16, slots: 2, rate: 3, recipe: { in: { wood: 2 }, out: { planks: 1 } }, desc: 'Turns 2 wood into 1 plank.' },
    { name: 'Sawmill', cost: { planks: 20, stone: 30, tools: 1 }, work: 20, slots: 3, rate: 2, recipe: { in: { wood: 2 }, out: { planks: 1 } }, tech: 'engineering', desc: 'Faster sawing.' },
  ] },
  smithy: { name: 'Smithy', w: 2, h: 2, cat: 'Industry', job: 'smith', tech: 'metalworking', levels: [
    { name: 'Smithy', cost: { wood: 30, stone: 40 }, work: 18, slots: 2, rate: 9, recipe: { in: { ore: 1, wood: 1 }, out: { tools: 1 } }, desc: 'Forges tools from ore and wood. Tools make workers 40% faster.' },
    { name: 'Forge', cost: { stone: 40, planks: 20, coins: 20 }, work: 22, slots: 3, rate: 6, recipe: { in: { ore: 1, wood: 1 }, out: { tools: 1 } }, tech: 'architecture', desc: 'Faster forging.' },
  ] },
  bakery: { name: 'Bakery', w: 1, h: 1, cat: 'Food', job: 'baker', tech: 'baking', levels: [
    { name: 'Bakery', cost: { wood: 30, stone: 20 }, work: 14, slots: 2, rate: 4, recipe: { in: { grain: 2 }, out: { bread: 2 } }, desc: 'Bakes grain into bread, which is twice as filling.' },
    { name: 'Grand Bakery', cost: { planks: 15, stone: 25 }, work: 16, slots: 3, rate: 3, recipe: { in: { grain: 2 }, out: { bread: 2 } }, tech: 'engineering', desc: 'Faster baking.' },
  ] },
  school: { name: 'School', w: 2, h: 2, cat: 'Civic', job: 'scholar', levels: [
    { name: 'School', cost: { wood: 30, stone: 15 }, work: 16, slots: 2, rate: 5, recipe: { out: { knowledge: 1 } }, desc: 'Scholars produce knowledge for research.' },
    { name: 'Library', cost: { planks: 25, stone: 30, coins: 10 }, work: 22, slots: 4, rate: 3.5, recipe: { out: { knowledge: 1 } }, tech: 'writing', desc: 'More scholars, faster study.' },
  ] },
  temple: { name: 'Shrine', w: 2, h: 2, cat: 'Civic', job: 'priest', tech: 'mysticism', aura: { mood: 6, r: 10, staffed: true }, levels: [
    { name: 'Shrine', cost: { wood: 20, stone: 30 }, work: 16, slots: 1, rate: 6, recipe: { out: { culture: 1 } }, desc: 'Priests produce culture. Nearby homes are happier.' },
    { name: 'Temple', cost: { stone: 60, planks: 20, gold: 10 }, work: 26, slots: 3, rate: 4, recipe: { out: { culture: 1 } }, tech: 'architecture', aura: { mood: 10, r: 14, staffed: true }, desc: 'A grand temple.' },
  ] },
  tavern: { name: 'Tavern', w: 2, h: 2, cat: 'Civic', job: 'innkeeper', tech: 'brewing', aura: { mood: 8, r: 11, staffed: true }, levels: [
    { name: 'Tavern', cost: { wood: 40, stone: 10 }, work: 16, slots: 1, rate: 12, recipe: { in: { grain: 1 } }, desc: 'Lifts the mood of nearby homes while staffed and stocked with grain.' },
  ] },
  market: { name: 'Market', w: 2, h: 2, cat: 'Civic', job: 'merchant', tech: 'currency', aura: { mood: 5, r: 12, staffed: true }, levels: [
    { name: 'Market', cost: { wood: 40, stone: 30, planks: 10 }, work: 18, slots: 2, rate: 5, recipe: { out: { coins: 1 } }, desc: 'Merchants earn coins. Lets you trade goods at any time.' },
    { name: 'Bazaar', cost: { planks: 30, stone: 30, gold: 5 }, work: 22, slots: 4, rate: 3.5, recipe: { out: { coins: 1 } }, tech: 'sailing', desc: 'Busier trade.' },
  ] },
  healer: { name: "Healer's Hut", w: 1, h: 1, cat: 'Civic', job: 'healer', tech: 'medicine', levels: [
    { name: "Healer's Hut", cost: { wood: 30, stone: 15 }, work: 12, slots: 1, rate: 4, desc: 'Healers cure the sick and restore health.' },
  ] },
  well: { name: 'Well', w: 1, h: 1, cat: 'Civic', tech: 'masonry', aura: { mood: 4, r: 8 }, levels: [
    { name: 'Well', cost: { stone: 20 }, work: 8, desc: 'Fresh water: nearby homes are happier and healthier.' },
  ] },
  watchtower: { name: 'Watchtower', w: 1, h: 1, cat: 'Civic', levels: [
    { name: 'Watchtower', cost: { wood: 30, stone: 10 }, work: 12, reveal: 16, desc: 'Reveals the land around it.' },
  ] },
  dock: { name: 'Dock', w: 2, h: 2, cat: 'Industry', coastal: true, tech: 'sailing', levels: [
    { name: 'Dock', cost: { wood: 40, planks: 20 }, work: 18, desc: 'Trade ships visit every few days with good prices.' },
  ] },
  garden: { name: 'Garden', w: 1, h: 1, cat: 'Decor', aura: { mood: 3, r: 6 }, levels: [
    { name: 'Garden', cost: { wood: 10, berries: 10 }, work: 6, culture: 0.5, desc: 'A little beauty. +mood nearby, +culture.' },
  ] },
  statue: { name: 'Statue', w: 1, h: 1, cat: 'Decor', tech: 'masonry', aura: { mood: 5, r: 8 }, levels: [
    { name: 'Statue', cost: { stone: 40, gold: 5 }, work: 14, culture: 2, desc: 'A monument to your people. +mood nearby, +culture.' },
  ] },
};
export const BUILD_CATS = ['Living', 'Food', 'Industry', 'Civic', 'Decor', 'Paths'];
export const TILES = {
  path:   { name: 'Path',   cost: { stone: 1 }, speed: 1.6, desc: 'Villagers walk 60% faster. Drag to lay.' },
  road:   { name: 'Road',   cost: { stone: 3 }, speed: 2.1, tech: 'masonry', desc: 'Paved road, twice the speed. Drag to lay, also upgrades paths.' },
  bridge: { name: 'Bridge', cost: { wood: 4, planks: 2 }, speed: 1.4, tech: 'engineering', desc: 'Crosses shallow water to reach other islands. Drag to lay.' },
};

export const TECHS = {
  toolmaking:   { name: 'Stone Tools', cost: 15, col: 0, req: [], desc: 'All gathering 15% faster.' },
  agriculture:  { name: 'Agriculture', cost: 20, col: 0, req: [], desc: 'Unlocks Farms.' },
  fishing:      { name: 'Fishing', cost: 15, col: 0, req: [], desc: 'Unlocks Fisheries.' },
  mysticism:    { name: 'Mysticism', cost: 30, col: 0, req: [], desc: 'Unlocks Shrines and the Festival Days law.' },
  carpentry:    { name: 'Carpentry', cost: 40, col: 1, req: ['toolmaking'], desc: 'Sawmills, planks, Cottages and Warehouses.' },
  masonry:      { name: 'Masonry', cost: 40, col: 1, req: ['toolmaking'], desc: 'Wells, Statues, roads and the Village Hall.' },
  brewing:      { name: 'Brewing', cost: 35, col: 1, req: ['agriculture'], desc: 'Unlocks the Tavern.' },
  baking:       { name: 'Baking', cost: 45, col: 1, req: ['agriculture'], desc: 'Unlocks the Bakery.' },
  writing:      { name: 'Writing', cost: 55, col: 1, req: ['mysticism'], desc: 'Libraries and the Compulsory Schooling law.' },
  mining:       { name: 'Mining', cost: 50, col: 2, req: ['masonry'], desc: 'Miners can dig iron ore and gold.' },
  engineering:  { name: 'Engineering', cost: 65, col: 2, req: ['carpentry', 'masonry'], desc: 'Bridges to other islands, better mills and bakeries.' },
  laws:         { name: 'Code of Laws', cost: 50, col: 2, req: ['writing'], desc: 'New forms of government and more laws.' },
  medicine:     { name: 'Medicine', cost: 70, col: 2, req: ['writing'], desc: "Healer's Huts, Public Healthcare, more births." },
  metalworking: { name: 'Metalworking', cost: 80, col: 3, req: ['mining'], desc: 'Smithies forge tools.' },
  currency:     { name: 'Currency', cost: 75, col: 3, req: ['laws'], desc: 'Markets, trading, taxes and Labor Guilds.' },
  sailing:      { name: 'Sailing', cost: 90, col: 3, req: ['fishing', 'carpentry'], desc: 'Docks, trade ships, Fishing Wharves, Bazaars.' },
  irrigation:   { name: 'Irrigation', cost: 90, col: 3, req: ['agriculture', 'engineering'], desc: 'Farm upgrades.' },
  architecture: { name: 'Architecture', cost: 150, col: 4, req: ['engineering', 'metalworking'], desc: 'Townhouses, Town Hall, Temples and Forges.' },
  philosophy:   { name: 'Philosophy', cost: 140, col: 4, req: ['laws', 'medicine'], desc: '+50% culture. Unlocks the Republic.' },
};

export const LAWS = {
  stewardship: { name: 'Forest Stewardship', desc: 'Trees regrow three times as fast; woodcutting is 15% slower.' },
  corvee:      { name: 'Corvée Labor', desc: 'Builders work 40% faster. −6 mood.' },
  openBorders: { name: 'Open Borders', desc: 'When the town is happy and has spare beds, settlers arrive by boat.' },
  festivals:   { name: 'Festival Days', tech: 'mysticism', desc: 'Every 5th day is a festival: no work, +12 mood, +20 culture.' },
  schooling:   { name: 'Compulsory Schooling', tech: 'writing', desc: 'Children study at schools and produce knowledge.' },
  healthcare:  { name: 'Public Healthcare', tech: 'medicine', desc: 'Faster healing and half the illness. Costs 1 coin per 5 people a day.' },
  guilds:      { name: 'Labor Guilds', tech: 'currency', desc: 'Workshops 20% faster, +3 mood. Costs 1 coin per workshop worker a day.' },
  tithe:       { name: 'Tithe', tech: 'currency', desc: 'A fifth of taxes go to the faith as culture.' },
};
export const GOVS = {
  council:   { name: 'Tribal Council', laws: 2, desc: 'Elders decide together. No bonuses, no penalties.' },
  chiefdom:  { name: 'Chiefdom', laws: 3, tech: 'laws', work: 1.1, mood: -4, desc: 'One strong leader. +10% work, −4 mood.' },
  monarchy:  { name: 'Monarchy', laws: 3, tech: 'laws', center: 1, tax: 1.3, mood: -3, desc: 'A crown. +30% taxes, −3 mood. Needs a Village Hall.' },
  theocracy: { name: 'Theocracy', laws: 3, tech: 'mysticism', needs: 'temple', culture: 1.5, know: 0.85, desc: '+50% culture, −15% knowledge. Needs a Shrine.' },
  republic:  { name: 'Republic', laws: 4, tech: 'philosophy', center: 2, mood: 6, know: 1.2, desc: 'Citizens vote. +6 mood, +20% knowledge, 4 laws. Needs a Town Hall.' },
};
export const RATIONS = {
  meager:   { name: 'Meager', mult: 1.35, mood: -10, desc: 'Food lasts longer. Unhappy, slower healing.' },
  normal:   { name: 'Normal', mult: 1, mood: 0, desc: '' },
  generous: { name: 'Generous', mult: 0.8, mood: 8, desc: 'More food eaten. Happier, healthier.' },
};
export const HOURS = {
  short:  { name: 'Short days', wake: 7, sleep: 19, mood: 6 },
  normal: { name: 'Normal days', wake: 6, sleep: 21, mood: 0 },
  long:   { name: 'Long days', wake: 5, sleep: 22.5, mood: -10 },
};

// Culture milestones: pick one of two at each.
export const TRADITIONS = [
  { at: 40,  opts: [{ id: 'lore', name: 'Oral Lore', desc: '+15% knowledge' }, { id: 'kinship', name: 'Kinship', desc: '+5 mood for everyone' }] },
  { at: 120, opts: [{ id: 'craft', name: 'Craft Pride', desc: '+15% workshop speed' }, { id: 'harvest', name: 'Harvest Rites', desc: '+15% food gathering, farming and fishing' }] },
  { at: 250, opts: [{ id: 'seafarers', name: 'Seafarers', desc: '+25% fishing; trade ships come more often' }, { id: 'stonewrights', name: 'Stonewrights', desc: '+20% quarrying and mining' }] },
  { at: 450, opts: [{ id: 'fertility', name: 'Hearth & Kin', desc: '+40% births' }, { id: 'scholars', name: 'Scholarly Tradition', desc: '+25% knowledge' }] },
  { at: 700, opts: [{ id: 'golden', name: 'Golden Age', desc: '+10% to all work' }, { id: 'flame', name: 'Eternal Flame', desc: '+10 mood for everyone' }] },
];
