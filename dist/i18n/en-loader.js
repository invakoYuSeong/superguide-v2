// Per-view English dictionary loader for the English edition (lang === 'en').
// Loads only the dictionary slices and data names needed for the active screen,
// avoiding downloading every tab's data files before the first screen renders.
// Every dynamic import uses a literal relative path so scripts/version-assets.mjs
// assigns content-hash cache keys to every slice.
import { addEnglish } from '../core/i18n.js';
import {
  pairsOf, fromWarbonds, fromArmor, fromBoosters, fromObjectives, fromPlanets,
  fromEnemyPages, fromSuperstore, fromAttachments, fromShipModules, fromEnemyWeapons, fromVehicles,
} from './en-extract.js';

const done = new Map();
const loadSlice = (key, loader) => {
  if (!done.has(key)) done.set(key, loader().catch(err => { done.delete(key); throw err; }));
  return done.get(key);
};

// Reversed order matches en.js's last-write-wins Object.assign semantics under addEnglish's first-write-wins Map.
const addArea = async mod => addEnglish(Object.entries((await mod).default));
const addPairs = pairs => addEnglish([...pairs].reverse());

const SLICES = {
  // Static dictionary files (loaded first so area overrides take precedence over officialNames).
  'area:warbonds': () => addArea(import('./en/warbonds.js')),
  'area:stratagems': () => addArea(import('./en/stratagems.js')),
  'area:enemies': () => addArea(import('./en/enemies.js')),
  'area:gear': () => addArea(import('./en/gear.js')),
  'area:demolition': () => addArea(import('./en/demolition.js')),
  'area:factions': () => addArea(import('./en/factions.js')),
  'area:armor': () => addArea(import('./en/armor.js')),
  // Data-derived official names (only loaded alongside views that already need those files).
  'names:warbonds': async () => addPairs(fromWarbonds((await import('../data/warbonds.js')).warbonds)),
  'names:superstore': async () => addPairs(fromSuperstore((await import('../data/superstore.js')).superstorePages)),
  'names:stratagems': async () => addPairs(pairsOf((await import('../core/catalog.js')).stratagems)),
  'names:personal': async () => addPairs(pairsOf((await import('../data/personal-weapons.js')).personalWeapons)),
  'names:armor': async () => { const m = await import('../data/armor.js'); addPairs(fromArmor(m.armors, m.armorPassives)); },
  'names:attachments': async () => addPairs(fromAttachments((await import('../data/weapon-attachments.js')).attachmentParts)),
  'names:ship-modules': async () => addPairs(pairsOf((await import('../data/ship-modules.js')).shipModules)),
  'names:ship-upgrades': async () => addPairs(fromShipModules((await import('../data/ship-module-upgrades.js')).shipModuleSections)),
  'names:boosters': async () => addPairs(fromBoosters((await import('../data/boosters.js')).boosters)),
  'names:objectives': async () => addPairs(fromObjectives((await import('../data/structure-objectives.js')).structureObjectives)),
  'names:planets': async () => addPairs(fromPlanets(await import('../data/planets.js'))),
  'names:factions': async () => addPairs(pairsOf((await import('../data/faction-data.js')).factionGuides)),
  'names:enemy-pages': async () => { const m = await import('../data/enemy-pages.js'); addPairs(fromEnemyPages(m.enemyPages, m.difficultyNames)); },
  'names:enemy-weapons': async () => addPairs(fromEnemyWeapons((await import('../data/enemy-weapons.js')).enemyWeapons)),
  'names:vehicles': async () => addPairs(fromVehicles((await import('../data/vehicle-durability.js')).vehicleDurability)),
};

const VIEW_SLICES = {
  warbonds: { areas: ['area:warbonds'], names: ['names:warbonds'] },
  'warbond-sheet': { areas: ['area:warbonds'], names: ['names:warbonds', 'names:personal', 'names:stratagems', 'names:armor'] },
  superstore: { areas: ['area:warbonds'], names: ['names:superstore', 'names:warbonds', 'names:personal'] },
  arsenal: { areas: ['area:stratagems', 'area:warbonds', 'area:demolition'], names: ['names:stratagems', 'names:ship-modules', 'names:ship-upgrades', 'names:vehicles', 'names:warbonds'] },
  gear: { areas: ['area:gear', 'area:warbonds', 'area:stratagems'], names: ['names:personal', 'names:attachments', 'names:warbonds'] },
  'gear-armor': { areas: ['area:armor', 'area:warbonds'], names: ['names:armor', 'names:warbonds'] },
  'gear-boosters': { areas: ['area:warbonds'], names: ['names:boosters', 'names:warbonds'] },
  'gear-loadout': { areas: ['area:enemies', 'area:gear', 'area:stratagems', 'area:factions'], names: ['names:stratagems', 'names:personal', 'names:factions'] },
  enemy: { areas: ['area:enemies', 'area:gear', 'area:stratagems', 'area:factions'], names: ['names:stratagems', 'names:personal', 'names:factions', 'names:enemy-pages'] },
  'enemy-extra': { areas: ['area:enemies'], names: ['names:enemy-weapons'] },
  demolition: { areas: ['area:demolition', 'area:stratagems', 'area:gear', 'area:enemies'], names: ['names:stratagems', 'names:personal', 'names:objectives'] },
  factions: { areas: ['area:factions', 'area:enemies', 'area:stratagems', 'area:gear'], names: ['names:stratagems', 'names:personal', 'names:factions'] },
  planets: { areas: [], names: ['names:planets'] },
};

export async function loadEnglishFor(view) {
  const plan = VIEW_SLICES[view];
  if (!plan) return loadAllEnglish();
  // Areas load first so editorial translations override officialNames just as en.js does.
  if (plan.areas.length) await Promise.all(plan.areas.map(key => loadSlice(key, SLICES[key])));
  if (plan.names.length) await Promise.all(plan.names.map(key => loadSlice(key, SLICES[key])));
}

export async function loadAllEnglish() {
  return loadSlice('all', async () => {
    const { english } = await import('./en.js');
    addEnglish(Object.entries(english));
  });
}
