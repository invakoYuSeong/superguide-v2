// The English dictionary: Korean data text → English. Official names come straight
// from the data's own English fields; everything else is in one file per data area
// under en/. Runtime views load only their slices via en-loader.js; this barrel
// builds the full dictionary for global search and scripts/test-i18n.mjs.
// A Korean string edited in dist/data needs its English updated here too —
// `npm run check` lists any string that has no English.
import { stratagems } from '../core/catalog.js';
import { personalWeapons } from '../data/personal-weapons.js';
import { factionGuides } from '../data/faction-data.js';
import { warbonds } from '../data/warbonds.js';
import { armors, armorPassives } from '../data/armor.js';
import { attachmentParts } from '../data/weapon-attachments.js';
import { shipModules } from '../data/ship-modules.js';
import { boosters } from '../data/boosters.js';
import { structureObjectives } from '../data/structure-objectives.js';
import * as planets from '../data/planets.js';
import { enemyPages, difficultyNames } from '../data/enemy-pages.js';
import { superstorePages } from '../data/superstore.js';
import { shipModuleSections } from '../data/ship-module-upgrades.js';
import { enemyWeapons } from '../data/enemy-weapons.js';
import { vehicleDurability } from '../data/vehicle-durability.js';
import stratagemText from './en/stratagems.js';
import enemyText from './en/enemies.js';
import gearText from './en/gear.js';
import demolitionText from './en/demolition.js';
import factionText from './en/factions.js';
import warbondText from './en/warbonds.js';
import armorText from './en/armor.js';
import {
  pairsOf, fromWarbonds, fromArmor, fromBoosters, fromObjectives, fromPlanets,
  fromEnemyPages, fromSuperstore, fromAttachments, fromShipModules, fromEnemyWeapons, fromVehicles,
} from './en-extract.js';

// Warbond tile names are listed before warbonds in fromWarbonds so a shared name
// (자유의 종복 is a warbond and a title) keeps the warbond's meaning.
const warbondPairs = fromWarbonds(warbonds);
const warbondTileCount = warbondPairs.length - pairsOf(warbonds).length;
export const officialNames = [
  ...warbondPairs.slice(0, warbondTileCount),
  ...fromAttachments(attachmentParts),
  ...pairsOf(stratagems),
  ...pairsOf(personalWeapons),
  ...pairsOf(factionGuides),
  ...warbondPairs.slice(warbondTileCount),
  ...fromArmor(armors, armorPassives),
  ...pairsOf(shipModules),
  ...fromBoosters(boosters),
  ...fromObjectives(structureObjectives),
  ...fromPlanets(planets),
  ...fromEnemyPages(enemyPages, difficultyNames),
  ...fromSuperstore(superstorePages),
  ...fromShipModules(shipModuleSections),
  ...fromEnemyWeapons(enemyWeapons),
  ...fromVehicles(vehicleDurability),
];
export const areas = { stratagems: stratagemText, enemies: enemyText, gear: gearText, demolition: demolitionText, factions: factionText, warbonds: warbondText, armor: armorText };
export const english = Object.assign(Object.fromEntries(officialNames), ...Object.values(areas));
