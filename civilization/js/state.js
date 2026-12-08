// Single shared mutable game state. Modules read and write it directly.
export const G = {
  // world (set by generateWorld)
  N: 0, H: 0, seed: 0,
  tile: null, elev: null, corner: null, island: null, islands: [], waterDist: null,
  explored: null, occ: null, road: null, bridge: null, comp: null, compDirty: true,
  start: { x: 0, z: 0 },
  // entities
  nodes: [], buildings: [], villagers: [], deer: [],
  nextId: 1, nameI: 0,
  center: null,
  // economy & society
  inv: {}, knowledge: 0, culture: 0, cultureTotal: 0,
  techs: new Set(), laws: new Set(), gov: 'council', tax: 0, rations: 'normal', hours: 'normal',
  traditions: [], pendingTradition: -1,
  mods: [],               // temporary mood modifiers {name, mood, until}
  // time
  hours0: 6.5, time: 6.5, speed: 1, lastSpeed: 1,
  // meta
  name: 'New Haven', started: false, over: false,
  stats: { births: 0, deaths: 0, arrivals: 0, departures: 0, built: 0 },
  history: [], chronicle: [],
  nextEvent: 2.6, ship: null, nextShip: 0, weather: { rain: 0, until: 0, next: 1.5 },
  bonus: {},              // effects from events
  pathBudget: 0,
  rand: Math.random,
};
