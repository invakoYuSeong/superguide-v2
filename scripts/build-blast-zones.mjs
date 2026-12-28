// Builds dist/data/blast-zones.js, the inputs of the blast part simulation on the enemy matchup (ui/blast-sim.js):
// for each site enemy that the game data sheets name, its main health and every damage zone with its values
// (db/source/game_sheets/enemies.json) and its shapes in the default pose (enemy_zones.json, compacted from
// 적_부위위치.json by scripts/tools/import-game-sheets.mjs). Ported from the HD2 project's blast part simulator,
// version 1 (도구/폭발부위_시뮬레이터/build.py, user decision 2026-11-29); the damage itself is the site's combat.js.
// - Enemies pair by the Korean name and the main health, armor and durable share (as compare-game-sheets.mjs).
// - Zones take the sheet's values. A zone with health -1 has no pool of its own and shares the main health
//   (mainOnly); a site part with the same values gives the zone its name, otherwise it keeps the sheet's name.
// - `est`: a zone with a shape that is only an estimate (a ragdoll body, the sheet's 추정, or a mesh's bounding box),
//   so a result it takes part in is an estimate.
// Also writes dist/data/blast-zone-ids.js (the enemy ids only), dist/data/enemy-model-parts.js (each enemy's 3D model
// and its zones [id, site part, zone it lies under], for the 3D model in the Part info sheets, ui/views/enemy-extra.js)
// and dist/data/blast-pieces.js (the engine's piece counts).
// And keeps dist/assets/enemy-models light (user request 2026-12-01, the site's load): it removes the models no site
// enemy uses (the HD2 set has more units than the site pairs) and writes a shape-only copy of each one used
// (enemy-models/shape/, shapeOnly below: the game colour texture, about three quarters of the file, taken out) for the
// matchup simulation, which paints by part and never shows that texture; the enemy page's 3D model fold loads the
// coloured file.
// Usage: node scripts/build-blast-zones.mjs [--data-only]. When updating part data
// without importing models, --data-only leaves all model files untouched.
import { readFile, writeFile, readdir, rm, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = new URL('../', import.meta.url);
const read = async name => JSON.parse(await readFile(new URL(`db/source/game_sheets/${name}`, root), 'utf8'));
const pct = v => Math.round((v ?? 0) * 100);
// los: where a blast needs a clear line to the zone (the game's ExplosionVerificationMode per damage zone, 적.json
// 폭발_시야, user request 2026-11-30; the wiki Damage page: 'All' inner and outer radius need line of sight, 'Outer
// Radius' only the outer, 'None' neither). Kept only when it is not 'all' (o: outer only, n: none).
const losOf = z => (z.폭발_시야 === '바깥만' ? { los: 'o' } : z.폭발_시야 === '없음' ? { los: 'n' } : z.폭발_시야 === '모두' ? {} : (() => { throw new Error(`unknown 폭발_시야 ${z.폭발_시야}`); })());

// Bodies whose part split is held back: the site keeps its previous copy of these files, the importer leaves them
// alone, and their assembled models are not used. None since the HD2 project's rebake of 2026-12-02 split the Stalker,
// the Wretch, the War Strider and the Rocket Devastator again (held from 2026-12-01, most faces on one or two parts).
export const HOLD = new Set();
// A part shown on another assembled model of the same body: the Factory Strider's Stratagem Scrambler on the jammer
// Factory Strider, which carries it in place of the cannon turret (user request 2026-12-03).
const ROW_MODELS = { 'factory-strider': { scrambler: 'assembled/cyborg_spawner_jammer.glb' } };
// A wiki row with no site part shown on another model, with what to paint there (user request 2026-12-07): the
// Harvester's Shield on its bare model, which keeps the shield bubble (an effect piece, hidden by default) that the
// assembled one lacks. Only shown, never simulated.
const ROW_LOOKS = { harvester: { Shield: { file: 'cha_tripod.glb', paint: ['효과:보호막'] } } };
// Other looks of an enemy, beside its own model in the Part info sheets' 3D view (user decision 2026-12-07): the Stalker
// cloaked, the Watcher having spotted you, the Agitator and the Crusher with their helmets broken.
const VARIANTS = {
  stalker: ['cha_stalker_cloak.glb'],
  watcher: ['cha_observer_alert.glb'],
  agitator: ['assembled/cha_cyborg_elite_helmet_broken.glb'],
  crusher: ['assembled/cha_bodyhorror_helmetguy_helmet_broken.glb'],
};
// A shield an assembled model carries (material '<shield unit>:<part>'): the site's Shield part, though the shield is not
// one of the body's zones (user request 2026-12-01: the Devastators' shields were never painted in the part info).
const shieldOf = name => /^[^:]*shield[^:]*:/.test(name);
// The other equipment an assembled model carries, by the material's name, to the wiki part rows that include it (user
// request 2026-12-01: the Jetpack, Fuel Tanks and Backpack rows were empty, the Arms rows stopped short of the weapon):
// packs to their row, arm-mounted weapons (a Hulk's, a Devastator's gun arm, a Berserker's chainsaws, as the wiki's
// Arms pictures show them) to the arms, turrets and guns to their row. Held rifles, pistols and blades stay out (the
// wiki's Arms rows do not include them, and the game's hit shapes are the body's, not the weapon's: HD2 2026-12-07).
// Highlight only: these never become zones of the matchup.
const EQUIPMENT = [
  [/jumppack|jetpack/, ['Jetpack']], [/backpack_flamer/, ['Fuel Tanks']], [/backpack/, ['Backpack']],
  // Not the Crusher's cleaver, a weapon it holds (user request 2026-12-03: the weapon was painted with its arms).
  [/^(lieutenant_(cannon|launcher|saw)|0x08886d27a6f6db8c|soldier_(machinegun|standard_rifle|chainsaw))/, ['Arms', 'Arm']],
  // Held weapons left unpainted, now baked on the arm zone (HD2 2026-12-06, 12-07): the Crusher's cleaver, the Raiders' and
  // Troopers' guns and flamethrower, the Rocket Raider's rocket launcher (on its chest), and the Commissar's sword and
  // pistol, the Assault Raider's blade and the Brawler's claws (user decision 2026-12-07).
  [/^(helmetguy_cleaver|conscript_(lmg|smg|flamer|cannon|handgun|melee_claw)(_\d+)?(:|$))/, []],
  // A tank turret's back part is the game's turret zone 'back' (750/3), the wiki's Turret Heatsink (HD2 2026-12-03).
  // The Annihilator's turret top and barrel (its turret's default part) are not the Turret Front (user request 2026-12-03).
  [/^cyborg_tank_turret_rocketlauncher/, ['Launch Tubes']], [/^cyborg_tank_turret[^:]*:back$/, ['Turret Heatsink']], [/^cyborg_tank_turret_cannon:default$/, []], [/^cyborg_tank_turret/, ['Turret Front', 'Turret Front and Sides']],
  [/^cyborg_spawner_jammer/, ['Stratagem Scrambler']], [/^cyborg_big_walker_turret_cannon/, ['Cannon Turret', 'Cannons']], [/^cyborg_top_turret_mg/, ['Fusion Gatling Guns', 'Miniguns']],
  [/^wep_scoutwalker_hmg/, ['HMG']], [/^wep_scoutwalker_rocket.*:rail/, ['Rocket Rails']], [/^wep_scoutwalker_rocket/, ['Rockets']],
  [/^illuminate_turret_wm_cannon/, ['Turrets']],
  // The War Strider's two guns, units named only by hash, at its attach_right_gun and attach_left_gun (2026-12-02).
  [/^0x(9ab036439f74c115|8372619b2702d743)/, ['Fusion Cannons']],
  // The Scout Strider's front plate (350/4) and the Reinforced Strider's faceplate (400/4): plates of their own, entities
  // with their own health named only by hash (HD2 2026-12-03, from their health tables).
  // The Reinforced Strider's faceplate is the whole cockpit unit in the game; only its front face is painted, as the wiki's
  // Faceplate picture shows it (its sides, back and top split off as ':rest', HD2 2026-12-07, user decision 2026-12-07).
  [/^0xd3cd6f0ca83bb51e:rest$/, []],
  [/^0xee00bfe8ff769f70/, ['Front Plate']], [/^0xd3cd6f0ca83bb51e/, ['Faceplate']],
];
// Zones the name match gives to the wrong one of several site parts with the same values, set by where they sit on
// the model against the wiki anatomy photos (user request 2026-12-02): the Leviathan's second and third segments (their
// vertebrae, the third's fins), the Harvester's middle upper thigh and lower leg plates (lower thigh, shin, foot) and
// the Warp Ship's hull (its two halves, the bow fin, the middle and rear fin pairs), the Spore Burst Bile Titan's rear
// sac (its Lower Sac). Then the parts whose rows had no green (user request 2026-12-02): the Bile Titans' legs other
// than the front left one (their Leg Armor and Leg Flesh rows), the Dragonroach's rear sac (Abdomen Sac), the Impaler's
// rearmost torso plate (Rear Armor Plates), the Agitator's shoulder plates (Pauldrons) and the Factory Strider's front
// plate, the game's front_armor (Front Armor); the Leviathan's fourth segment, seg3_center, went to a forward fin and
// left Rear Vertebra unpainted (12-08). Only a part with the zone's values
// is taken, so the blast sim's numbers stay the game's.
const OTHER_LEGS = Object.fromEntries(['right_front_leg_armor', 'db99c998', '38f96f03', 'left_back_leg_armor', '67b95a64', 'd67bf0be', 'right_back_leg_armor', 'cd333e30', '56d79ff0'].map(zone => [zone, 'leg']));
const ZONE_PART = {
  leviathan: { seg1_center: 'forward-middle-vertebra', seg2_center: 'rearward-middle-vertebra', '3e5d3605': 'rearward-middle-fin', '26e83243': 'rearward-middle-fin',
    seg3_center: 'rear-vertebra' },
  harvester: { back_upper_leg_top: 'middle-upper-thigh', left_upper_leg: 'lower-thigh', right_upper_leg: 'lower-thigh', back_upper_leg: 'lower-thigh',
    '39241507': 'shin-armor', ff9a5522: 'shin-armor', e3f951e2: 'shin-armor', right_lower_leg: 'foot-armor', back_lower_leg: 'foot-armor' },
  'spore-burst-bile-titan': { '01479078': 'lower-sac', ...OTHER_LEGS, d4890690: 'leg-flesh', '11091c35': 'leg-flesh', '4929bf22': 'leg-flesh' },
  'bile-titan': OTHER_LEGS,
  dragonroach: { '01479078': 'abdomen-sac' },
  impaler: { c98ebc56: 'rear-armor' },
  agitator: { '698cf267': 'pauldron', f3c6b261: 'pauldron' },
  'factory-strider': { front_armor: 'front-armor' },
  // The Hive Lord's dorsal and sterna plates have the same values since the site took the game's explosive resistance
  // (user decision 2026-12-22): spine0-5 are the sterna plates, the _back zones the dorsal ones.
  'hive-lord': Object.fromEntries([0, 1, 2, 3, 4, 5].map(i => [`spine${i}`, 'sterna-armor'])),
  // The Veracitor's two back_leg zones: the first is its rear hip (actor c_hip_back), the second its rear leg (HD2
  // 2026-12-03). The Reinforced Strider's torso is its Waist under the turret, as on the Scout Strider.
  veracitor: { back_leg: 'rear-hip', 'back_leg#24': 'rear-leg' }, 'reinforced-strider': { torso: 'waist' },
  'warp-ship': { body_left: 'front-fuselage', body_right: 'front-fuselage', fin_front: 'bow', fin_middle_left: 'rear-fuselage', fin_middle_right: 'rear-fuselage', fin_bottom_left: 'stern', fin_bottom_right: 'stern' },
};

// Zones painted otherwise than their site part, for the 3D model only (the blast sim keeps its own match); 0 leaves a
// zone unpainted. The Rocket Devastator's two small right_hip zones (armor 1) sit on its Pelvis, which follows the
// game sheet's pelvis zone at armor 2 (user decision 2026-12-02). The Bile Titan's rear sac is the wiki's Lower Sac (a
// row the matchup leaves out here, painted by its name); the front one stays the Upper Sac. The Hive Lord's plates and crown
// were set here while they matched no site part (the wiki's explosive resistance 25 and crown share against the game's 0,
// taken by the site 2026-12-22), and its body segments are the Inner Flesh under the dorsal plates, not the Mouth (user
// request 2026-12-02).
const HIVE_PLATES = Object.fromEntries([0, 1, 2, 3, 4, 5].flatMap(i => [[`spine${i}`, 'sterna-armor'], [`body_spine${i}`, 0]]));
const PAINT = {
  'rocket-devastator': { right_hip: 'pelvis', 'right_hip#9': 'pelvis' },
  // The Warp Ship's default material is almost all its rear engine (the game's c_back_engine, HD2 2026-12-03).
  'warp-ship': { default: 'engine' },
  // The Harvester's Chassis is the face plates round its eye (the model's default, the game's c_head_face), not the
  // whole head shell (body_default), as the wiki's Chassis pictures show it (HD2 2026-12-07, user decision 2026-12-07).
  harvester: { default: 'chassis', body_default: 0 },
  // The Impaler's belly under its torso (no site part of its own) is the wiki's Underside, with the zone that bears the
  // name (user request 2026-12-07: its Underside row barely showed).
  impaler: { torso_underside: 'underside' },
  // The Hulks' Heatsink is the vent grid on their back, as the wiki's pictures show it (user request 2026-12-07): the
  // glowing vent effect piece covered only its lower half, the back weak spot zone the whole 3 x 3 grid (HD2 2026-12-07),
  // so both.
  ...Object.fromEntries(['hulk', 'hulk-bruiser', 'hulk-obliterator', 'hulk-firebomber'].map(id => [id, { c_back_weakspot: 'heatsink', '효과:hulk_vent': 'heatsink' }])),
  // Model zones the game unit's sheet does not list (its assembled body brings them): the Brawler's head, the Assault
  // Raider's right leg (its left is leg_left).
  brawler: { head: 'head' }, 'assault-raider': { leg_right: 'leg' },
  // Pieces the HD2 project split off by the wiki pictures (2026-12-07 rebake, user principle 2026-12-07): the
  // Berserker's shoulder lumps, the Scavengers' left hind leg, the Vox Engine's undercarriage and back hatch, and the
  // Barrager Tank's turret body (its launch tubes are the turret's default material, the box's front and back).
  berserker: { right_shoulder: 'shoulder', left_shoulder: 'shoulder' },
  ...Object.fromEntries(['scavenger', 'spore-burst-scavenger', 'noxious-scavenger', 'bile-spitter', 'pouncer'].map(id => [id, { 'hitzone_limbs_left#2': 'leg' }])),
  'vox-engine': { undercarriage: 'undercarriage', hatch: 'hatch' },
  'barrager-tank': { 'cyborg_tank_turret_rocketlauncher:turret': 'turret' },
  // Rows that had no green, whose zones differ from the site part in a value (user request 2026-12-02): the Alpha
  // Warrior's head, claws and legs (the wiki's 50% to main against the game's 100% and 40%), the Factory Strider's
  // front top plate (explosive resistance), the Dragonroach's leg plates (durability) and innards (the body's inner
  // zone as the Thorax Innards, its main-health inner zone as the Abdomen Innards), the Gatekeeper's legs (the row the
  // matchup leaves out; they match its hips), and the Scout Strider's rider (its pilot rows).
  'alpha-warrior': { face: 'head', r_claw: 'claw', l_claw: 'claw', hitzone_l_rear_leg: 'leg', hitzone_r_rear_leg: 'leg', hitzone_r_front_leg: 'leg', hitzone_l_front_leg: 'leg' },
  // The Rupture Warrior's rear legs, whose values differ from its front ones (user request 2026-12-03: its Legs row
  // painted only two of the four).
  'rupture-warrior': { hitzone_l_rear_leg: 'leg', hitzone_r_rear_leg: 'leg' },
  // The elite Automatons' left leg (c7624c9c, the model's -x side) is the wiki's Pelvis and Left Leg, not the Right Leg
  // (both legs have the same values); the Radical's head shell (armor_head_zone) is its Head, its armor_torso_zone (the
  // belt) not its Pauldron (user request 2026-12-03).
  radical: { c7624c9c: 'pelvis-left-leg', armor_head_zone: 'head', armor_torso_zone: 0 }, agitator: { c7624c9c: 'pelvis-left-leg' },
  // The Anti-Air Emplacement's turret back, as a tank turret's back the heatsink (its row had no green, user request 2026-12-03).
  'aa-emplacement': { back: 'heatsink' },
  'factory-strider': { front_top_armor: 'front-top-armor' },
  dragonroach: { ...Object.fromEntries(['left_front_leg_armor', '285c6f3c', '6d6924fa', 'right_front_leg_armor', 'db99c998', '38f96f03', 'left_back_leg_armor', '67b95a64', 'd67bf0be', 'right_back_leg_armor', 'cd333e30', '56d79ff0'].map(zone => [zone, 'leg-armor'])),
    inner_body: 'thorax-innards', inner_torso: 'abdomen-innards' },
  gatekeeper: { left_leg: 'legs', right_leg: 'legs', back_leg: 'legs' },
  'scout-strider': { 'cha_conscript_탑승자:head': 'pilot-head', 'cha_conscript_탑승자:chest': 'pilot-torso', 'cha_conscript_탑승자:left_arm': 'pilot-arm',
    'cha_conscript_탑승자:right_arm': 'pilot-arm', 'cha_conscript_탑승자:leg_left': 'pilot-leg', 'cha_conscript_탑승자:leg_right': 'pilot-leg' },
  'bile-titan': { '01479078': 'lower sac' },
  'hive-lord': { ...HIVE_PLATES, spine1_back: 'dorsal-armor', spine3_back: 'dorsal-armor', spine4_back: 'dorsal-armor', spine5_back: 'dorsal-armor',
    defeat_arrowhead: 'dorsal-armor', boss_back: 'dorsal-armor', crown: 'crown' },
};
// Zones painted as the flesh under the nearest zone of a part (ui/views/enemy-extra.js shows them in that part's
// flesh row): the Hive Lord's body segments under its dorsal plates.
const PAINT_UNDER = { 'hive-lord': [/^body_spine\d$/, 'dorsal-armor'] };
// Zones drawn see-through in the row of a zone they hide (user request 2026-12-02: the green of these rows lay behind
// them): by default the zone a part's zone lies under (the Factory Strider's neck under its neck armor), and these,
// set by where the zones sit on the model (an empty list: none, the Hive Lord's mouth, which is not under a plate).
const PAINT_GLASS = {
  'factory-strider': { engine_rear_weakspot: ['engine_rear', 'back_body', 'left_body', 'right_body'] },
  // The Bile Titans' innards also under their sacs, which hide them from below (user request 2026-12-07: the 3D view now
  // turns below the ground, and the Underside row showed a speck).
  'bile-titan': { inner_body: ['torso_left', 'torso_right', 'butt_lower', '568a1dbe', '01479078'] }, 'spore-burst-bile-titan': { inner_body: ['torso_left', 'torso_right', 'butt_lower', '568a1dbe', '01479078'] },
  veracitor: { pilot: ['pilot_seat', 'pilot_seat_weakspot', 'left_lower_arm', 'left_arm_weakspot', 'shield'] },
  // The Gatekeeper's pilot inside its cockpit and shield, and the Dragonroach's innards under its carapace, abdomen
  // armor and sacs (user request 2026-12-07: their rows showed no green).
  gatekeeper: { boss_weakspot_left: ['boss_armor_left', '6c40f976'], boss_weakspot_right: ['boss_armor_right', '6c40f976'], left_arm: ['left_collar_armor'], right_arm: ['right_collar_armor'], pilot: ['pilot_seat', 'pilot_seat_weakspot', 'shield'] },
  dragonroach: { inner_body: ['torso_left', 'torso_right', '568a1dbe'], inner_torso: ['butt_lower', '01479078', 'torso_left', 'torso_right'] },
  leviathan: { rotator: ['seg0_center'] },
  'hive-lord': { body_head: [] },
};
const glassOf = (id, z) => PAINT_GLASS[id]?.[z.id] ?? (z.part && z.under ? [z.under] : []);
// Exposed zones that match a part's inner layer as well as a part of their own: not hidden under the nearest zone of
// that part (the Harvester's Exposed Leg Internals, which the Lower Thigh Armor's internals share values with).
// The most parts one blast wears down, where the game showed a limit (HD2 measurement 2026-12-02: every grenade,
// grenade launcher and Leveller blast on a Fleshmob took exactly two parts and the main body; a Leveller took about 26
// parts of a Factory Strider and four of a Charger Behemoth, so other enemies have none).
const PART_CAP = { fleshmob: 2 };
const EXPOSED = { harvester: /^(e5abc38d|daec5c1a|1169970e|7f762a37)$/ };
// Units an enemy carries that take hits of their own, as zones of the simulation (user request 2026-12-28, the Vox
// Engine first, then the others: its cannons and miniguns were not among the simulation's parts, which held the body's
// own zones only): the carried model's name (enemy_models/장비_붙이기.json, its seats on the body) to what it is.
// - part: the site part the unit is. The unit has its own health and passes nothing on to the enemy's main health
//   (blastZones units). Its body's shapes, and those of its zones that share its health, are one zone of that part: a
//   blast counts once for the unit, at the nearest of them, and the direct hit meets the same armor on each (checked).
//   Its health, armor and durability must be the site part's; a blast goes by the unit's own armor and explosive
//   resistance in the sheet (a tank turret's front is immune and passes blasts to the turret's own health).
//   From the site part: the main damage when the unit breaks (destroyMainDamage, `breaks`), the kill where the part
//   kills (`kills`) or where the site has a part for the last of its kind ('<part>-both', `lastKills`: its name).
// - zones: the unit's zones with health of their own, each to its site part (a tank turret's heatsink): it passes its
//   share to the unit's health (`toUnit`) and ends the unit when the sheet says so (`ends`). mats: the model's
//   materials it is, where none bears its name.
// - skip: zones of the unit left out, with the model's materials they are (none now). The Barrager Tank's launch
//   tubes were, as a part whose count the site leaves out (its unknownReason); they are in by the user's decision of
//   2026-12-28, so the simulation and the blast routes count through them while the part's own card stays uncounted.
// - unit: the game unit with the values and shapes where the model is another's (the Vox Engine's cannons wear the
//   Factory Strider's cannon turret; the tank turret's unit is named otherwise than its model).
// - front: turned at its seat to point forward, as the assembled model shows it (the Vox Engine's track miniguns' bind
//   pose points outward).
// - own: a pack whose zones the site lists as the enemy's own parts (the Troopers' jetpacks, the Pyro Trooper's fuel
//   tanks: health, bleed and share to main as any body zone): zones like the body's, seated.
// Left out: units the sheet has no values or shapes for (the War Strider's guns, the Scout Striders' plates and rider,
// the MG Raider's power pack), those whose values are not the site part's (the Incendiary MG Devastator's shield, the
// Reinforced Strider's rocket rails), and the Leviathan's turrets, which hang below the height the simulation takes
// for the ground (its shapes are centred on its body, as its Warp Disc already is).
const TANK_TURRET = 'content/fac_cyborgs/turrets/cyborg_tank_turret_cannon/cyborg_tank_turret_heavycannon';
const JETPACK = { conscript_jumppack: { own: true } }, HULK_JETPACK = { lieutenant_jetpack: { part: 'jetpack' } };
const CARRIED = {
  'vox-engine': { cyborg_big_walker_turret_cannon: { part: 'cannon', unit: 'content/fac_cyborgs/turrets/cyborg_siege_engine_turret/cyborg_siege_engine_turret' },
    cyborg_top_turret_mg: { part: 'minigun', front: true } },
  'factory-strider': { cyborg_big_walker_turret_cannon: { part: 'cannon' }, cyborg_top_turret_mg: { part: 'gatling' } },
  'scout-strider': { wep_scoutwalker_hmg: { part: 'hmg' } }, 'reinforced-strider': { wep_scoutwalker_hmg: { part: 'hmg' } },
  'jet-brigade-devastator': { soldier_jumppack: { part: 'jetpack' } },
  'jet-brigade-hulk-scorcher': HULK_JETPACK, 'jet-brigade-hulk-bruiser': HULK_JETPACK,
  'conflagration-devastator': { soldier_shield_ivory_legion: { part: 'shield' } },
  'annihilator-tank': { cyborg_tank_turret_cannon: { part: 'turret-front', unit: TANK_TURRET, zones: { back: { part: 'heatsink' } } } },
  'shredder-tank': { cyborg_tank_turret_autocannons: { part: 'turret', zones: { back: { part: 'turret-heatsink' } } } },
  'barrager-tank': { cyborg_tank_turret_rocketlauncher: { part: 'turret', zones: { ab418822: { part: 'launch-tubes', mats: ['default'] } } } },
  'jet-brigade-trooper': JETPACK, 'jet-brigade-commissar': JETPACK, 'assault-raider': JETPACK, 'jet-brigade-mg-raider': JETPACK,
  'pyro-trooper': { conscript_backpack_flamer: { own: true } },
};
// Shapes of a carried unit at its seat: the seat's matrix takes the unit's glTF coordinates to the body's (row-major);
// sheet (x, y, z) = glTF (x, -z, y). front: first a turn about the unit's up axis (glTF Y) that brings its forward
// (glTF -Z) to the body's.
function seated(shapes, M, front) {
  const turn = Math.hypot(M[8], M[10]);
  if (front && Math.abs(turn - 1) > 1e-3) throw new Error('a seat whose up axis is not the body\'s cannot be turned to the front');
  const s = front ? M[8] : 0, c = front ? M[10] : 1;
  const at = p => {
    const g = [p[0], p[2], -p[1]], t = [c * g[0] + s * g[2], g[1], c * g[2] - s * g[0]];
    const o = [0, 1, 2].map(i => M[4 * i] * t[0] + M[4 * i + 1] * t[1] + M[4 * i + 2] * t[2] + M[4 * i + 3]);
    return [o[0], -o[2], o[1]].map(v => Math.round(v * 1000) / 1000);
  };
  return shapes.map(sh => (sh.t === 's' ? { ...sh, c: at(sh.c) } : sh.t === 'c' ? { ...sh, a: at(sh.a), b: at(sh.b) } : { ...sh, v: sh.v.map(at) }));
}

// The part id a row name stands for on this enemy (its site part), else the row name itself (a row the matchup leaves
// out, which ui/views/enemy-extra.js matches by name).
function equipmentPart(name, site, rows) {
  const names = EQUIPMENT.find(([test]) => test.test(name))?.[1];
  if (!names) return null;
  if (!names.length) return false; // left unpainted, even on a body zone ('<equipment>:<zone id>')
  const key = text => String(text).replace(/\s*\(\d+\)$/, '').toLowerCase();
  const part = site.parts.find(p => p.sourcePart && names.some(n => key(p.sourcePart) === n.toLowerCase()));
  if (part) return part.id;
  const row = rows.find(r => names.some(n => key(r.name) === n.toLowerCase()));
  return row ? key(row.name) : null;
}

// A part or zone name as words, singular, with the game's and the wiki's synonyms folded (face = head, limb = leg...).
const SYNONYM = { face: 'head', limbs: 'leg', limb: 'leg', legs: 'leg', claws: 'claw', arms: 'arm', chest: 'torso', shoulderplate: 'shoulder', shoulders: 'shoulder', collar: 'shoulder', chunks: 'chunk' };
const GENERIC = new Set(['zone', 'hitzone', 'left', 'right', 'front', 'back', 'rear', 'upper', 'lower', 'armor', 'armour', 'top', 'bottom', 'inner', 'outer', 'side']);
const sidesOf = name => String(name).toLowerCase().replace(/(^|_)([lr])(?=_)/g, (m, pre, c) => `${pre}${c === 'l' ? 'left' : 'right'}`).split(/[^a-z]+/).filter(w => ['left', 'right', 'front', 'back', 'rear'].includes(w)).map(w => (w === 'rear' ? 'back' : w));
const wordsOf = name => String(name).toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2 && !GENERIC.has(w)).map(w => SYNONYM[w] ?? w.replace(/s$/, ''));

// Where a zone sits on its enemy, as words a part name may use (sheet coordinates: x right, y forward, z up): its
// shapes' centre against the box of all the enemy's shapes, a third of the way out from the middle (a quarter across).
const pointsOf = shapes => shapes.flatMap(sh => (sh.t === 's' ? [sh.c] : sh.t === 'c' ? [sh.a, sh.b] : sh.v ?? []));
function placer(all) {
  const pts = pointsOf(all), lo = [0, 1, 2].map(i => Math.min(...pts.map(p => p[i]))), hi = [0, 1, 2].map(i => Math.max(...pts.map(p => p[i])));
  return shapes => {
    const p = pointsOf(shapes), c = [0, 1, 2].map(i => p.reduce((sum, q) => sum + q[i], 0) / (p.length || 1));
    const f = c.map((v, i) => (v - (lo[i] + hi[i]) / 2) / ((hi[i] - lo[i]) / 2 || 1)), at = new Set();
    if (f[1] > 1 / 3) at.add('front'); if (f[1] < -1 / 3) at.add('back');
    if (f[0] > 1 / 4) at.add('right'); if (f[0] < -1 / 4) at.add('left');
    if (Math.abs(f[0]) > 1 / 4) at.add('side'); else at.add('middle');
    if (f[2] > 1 / 3) at.add('top'); if (f[2] < -1 / 3) at.add('bottom');
    return at;
  };
}
// The places a part name speaks of.
const PLACE = { front: 'front', bow: 'front', frontal: 'front', faceplate: 'front', rear: 'back', back: 'back', stern: 'back', butt: 'back', engine: 'back',
  side: 'side', left: 'left', right: 'right', pauldron: 'side', shoulder: 'side', arm: 'side', leg: 'side', claw: 'side', wing: 'side',
  top: 'top', upper: 'top', crest: 'top', helmet: 'top', chassis: 'top', carapace: 'top', bottom: 'bottom', under: 'bottom', underside: 'bottom', belly: 'bottom', lower: 'bottom', foot: 'bottom', shin: 'bottom',
  head: 'middle', neck: 'middle', torso: 'middle', chest: 'middle', fuselage: 'middle', hull: 'middle', crotch: 'middle', pelvis: 'middle', stomach: 'middle' };
const placeWords = name => [...new Set(String(name).toLowerCase().split(/[^a-z]+/).map(w => PLACE[w] ?? PLACE[w.replace(/s$/, '')]).filter(Boolean))];

// Site enemies named otherwise than in the game sheet (user request 2026-12-01: 21 enemies had no 3D model or shapes):
// their game unit, still checked against the sheet's health, armor and durability below. The Alpha Warrior is the
// Alpha Commander's guard warrior and the Incendiary Rocket Raider the Incendiary Corps body with the raider cannon
// (ASSEMBLY, an assembled model with no unit name of its own) [both by the sheet's values and the HD2 assembly list].
export const UNIT = {
  'alpha-warrior': 'cha_warrior_tier_2_guard', 'spore-burst-bile-titan': 'cha_strider_gloom', 'hive-lord': 'cha_hive_lord',
  devastator: 'cha_soldier', 'jet-brigade-trooper': 'cha_conscript_jump', 'jet-brigade-commissar': 'cha_conscript_commander_jump',
  'jet-brigade-mg-raider': 'cha_conscript_machinegunner_jump', 'jet-brigade-devastator': 'cha_soldier_jumppack',
  'jet-brigade-hulk-scorcher': 'cha_lieutenant_assault_jumppack', 'jet-brigade-hulk-bruiser': 'cha_lieutenant_suppressor_jumppack',
  'incendiary-rocket-raider': 'cha_conscript_ivory_legion_tier_2', 'shredder-tank': 'cyborg_tank_autocannons',
  'mortar-emplacement': 'cyborg_turret_mortar', 'voteless-light': 'cha_corrupted', 'voteless-medium': 'cha_corrupted_v2',
  'voteless-heavy': 'cha_corrupted_v3', overseer: 'cha_illuminate_guy_staff', 'elevated-overseer': 'cha_jet_champion',
  'warp-ship': 'illuminate_dropship',
};
/** Keep name/path matching independent of the numbers being audited. */
export function gameUnitCandidates(sheet) {
  const byName = new Map();
  for (const e of sheet.적) if (e.ko) (byName.get(e.ko) ?? byName.set(e.ko, []).get(e.ko)).push(e);
  return s => UNIT[s.id] ? sheet.적.filter(e => e.경로.split('/').at(-1) === UNIT[s.id]) : byName.get(s.name) ?? [];
}
/** Find the candidate with the site's health, armor and durability, if any. */
export function gameUnitFinder(sheet) {
  const candidates = gameUnitCandidates(sheet);
  return s => {
    const m = s.main;
    return candidates(s).find(e => e.체력 === m.hp && e.기본_부위.장갑 === m.armor && pct(e.기본_부위.내구) === m.durability);
  };
}

export async function blastZonesText() {
  const [sheet, shapes] = await Promise.all([read('enemies.json'), read('enemy_zones.json')]);
  const shapeOf = new Map(shapes.적.map(e => [e.경로, e]));
  // Enemy 3D models the site has (dist/assets/enemy-models; the assembled ones in assembled/) and which one each game
  // unit wears, from the HD2 notes (user request 2026-12-01: fill in the enemies without one): the assembled model
  // (the body with its weapons, turrets and shields) named after the unit first, then the body model whose notes list
  // the unit (one body serves its tiers: the Behemoth wears cha_charger_bull, the hardened Hunter cha_hunter), then a
  // body named after the unit. SAME: the HD2 project made no Annihilator Tank of its own, the same shape as the
  // heavy cannon tank assembly but the turret height (its 모델_제외.json, user decision there 2026-12-01).
  const modelDir = new URL('dist/assets/enemy-models/', root), notes = new URL('db/source/game_sheets/enemy_models/', root);
  const models = new Set([...await readdir(modelDir).catch(() => []), ...(await readdir(new URL('assembled/', modelDir)).catch(() => [])).map(f => `assembled/${f}`)]);
  const assembled = JSON.parse(await readFile(new URL('assembled.json', notes), 'utf8').catch(() => '{"조립":{}}')).조립;
  const bodyOf = new Map();
  for (const file of (await readdir(notes)).filter(f => f.endsWith('_zones.json')).sort()) {
    const note = JSON.parse(await readFile(new URL(file, notes), 'utf8'));
    for (const unit of note.적 ?? []) if (!bodyOf.has(unit.경로)) bodyOf.set(unit.경로, note.glb);
  }
  const SAME = { cyborg_tank_base: 'cyborg_tank_heavycannon' };
  const seats = JSON.parse(await readFile(new URL('장비_붙이기.json', notes), 'utf8')).몸;
  const ASSEMBLY = { 'incendiary-rocket-raider': 'cha_conscript_ivory_legion__0x09dfb04b2e578bc3' };
  const modelOf = path => {
    const unit = path.split('/').at(-1), whole = assembled[SAME[unit] ?? unit];
    return [whole && !HOLD.has(`${whole.몸}.glb`) && `assembled/${whole.glb}`, bodyOf.get(path), `${unit}.glb`].find(file => file && models.has(file));
  };
  const modules = await Promise.all(['combat-data.js', 'combat-enemies-expanded.js', 'combat-enemies-additional.js'].map(f => import(new URL(`dist/data/${f}`, root))));
  const site = modules.flatMap(m => Object.values(m).filter(v => Array.isArray(v) && v[0]?.main && v[0]?.parts).flat());
  const siteById = new Map(site.map(e => [e.id, e])), { enemyAnatomy } = await import(new URL('dist/data/enemy-anatomy.js', root));
  const unitOf = gameUnitFinder(sheet);
  const out = {}, bare = {}, carriedZones = new WeakSet();
  for (const s of site) {
    const m = s.main, game = unitOf(s);
    if (UNIT[s.id] && !game) throw new Error(`${s.id}: ${UNIT[s.id]} is not in the game sheet with the site's health, armor and durability`);
    const geo = game && shapeOf.get(game.경로);
    if (!geo) continue;
    const geoZone = new Map(geo.부위.map(z => [z.이름, z]));
    const placeOf = placer(geo.부위.flatMap(z => z.모양 ?? []));
    const zones = [];
    // One zone of the sheet as a zone of the simulation (null: no shape, only painted on the model).
    const zoneOf = (z, id, sh) => {
      const mainOnly = z.체력 === -1;
      const same = s.parts.filter(p => (p.hp === z.체력 || (mainOnly && (p.mainOnly || p.hp === m.hp))) && p.armor === z.장갑
        && p.durability === pct(z.내구) && p.toMain === pct(z.본체_전달) && (p.exdr == null || p.exdr === z.폭발_저항));
      // Several site parts with the zone's values (a Warrior's claws and legs, a Fleshmob's chunks, arms and legs): the one
      // whose name shares the most words with the zone's (user request 2026-12-01: the legs were painted as claws), else the
// first. Generic words (armor...) do not count; a side (left, right...) only settles a tie (the Elevated Overseer's
// left arm went to its right arm), and where the zone sits settles what is left: a zone named by a hash only (a tank's
// hull plates) goes to the part whose name says that place (front, side, top...).
      const at = sh.length ? placeOf(sh) : new Set(), score = p => 100 * wordsOf(`${p.id} ${p.sourcePart ?? ''}`).filter(w => wordsOf(z.이름).includes(w)).length
        + 10 * sidesOf(`${p.id} ${p.sourcePart ?? ''}`).filter(w => sidesOf(z.이름).includes(w)).length
        + placeWords(`${p.id} ${p.sourcePart ?? ''}`).filter(w => at.has(w)).length;
      const part = same.find(p => p.id === ZONE_PART[s.id]?.[id]) ?? (same.length > 1 ? same.reduce((best, p) => (score(p) > score(best) ? p : best)) : same[0]);
      // A zone with no shape in the sheet (the Leviathan's tail, the Brawler's head) still has its triangles in the
      // model: painted by its part, kept out of the blast sim (user request 2026-12-02).
      if (!sh.length) { (bare[s.id] ??= []).push([id, part?.id ?? 0]); return null; }
      // con: the zone's bleed health past its own (체질). What the zone can pass to the main body over its life
      // (combat.js transferCap) is its health and bleed health where the site part has that cap (overflowCap), no cap
      // where it has none; a zone without a site part is assumed capped, the less favourable side (user decision
      // 2026-11-30: never the best case everywhere).
      const con = mainOnly ? 0 : z.체질 || 0;
      const cap = mainOnly ? null : part ? (part.overflowCap ? z.체력 + con + (part.staticConstitution || 0) + (part.transferExtraHealth || 0) : null) : z.체력 + con;
      // What destroying it does (적.json): kill (파괴시_처치), knock down (파괴시_쓰러짐, the matchup's 'down'), bleed out
      // once the bleed health runs out too (출혈), or nothing for a zone that cannot be destroyed (불사).
      const ends = z.불사 ? {} : { ...(z.파괴시_처치 && { fatal: true }), ...(z.파괴시_쓰러짐 && { down: true }), ...(z.출혈 && { bleed: true }) };
      return { id, ...(part && { part: part.id, name: part.name }), hp: mainOnly ? m.hp : z.체력, ...(con && { con }), ...(mainOnly && { mainOnly: true }), ...(cap != null && { cap }),
        ...(z.불사 && { immortal: true }), ...(part?.prerequisite && { cond: true }), ...losOf(z), armor: z.장갑, durability: pct(z.내구), toMain: pct(z.본체_전달), exdr: z.폭발_저항, ...ends,
        ...(sh.some(x => x.est) && { est: true }), sh: sh.map(({ est, ...x }) => x) };
    };
    for (const [i, z] of game.부위.entries()) {
      // A zone whose name an earlier zone of the unit has (the Veracitor's rear hip and rear leg, both back_leg): its
      // own shape, at its place in the sheet, and its own material in the model, '<name>#<its place>' (HD2 bake rule
      // 2026-12-03); the first keeps the name.
      const id = game.부위.findIndex(o => o.이름 === z.이름) < i ? `${z.이름}#${i}` : z.이름;
      const zone = zoneOf(z, id, (geo.부위[i]?.이름 === z.이름 ? geo.부위[i] : geoZone.get(z.이름))?.모양 ?? []);
      if (zone) zones.push(zone);
    }
    if (!zones.length) continue;
    // under: a zone that is a site part's inner layer (the flesh under a Charger's leg armor) is hidden until the
    // zone covering it is destroyed, as the matchup counts the layers one after another (user request 2026-11-30: a
    // grenade reached the fatal leg flesh past AP 4 armor in the game's shapes, where it pokes out a little). Its
    // cover is the nearest zone of a site part with that inner layer.
    const { nearest } = await import(new URL('dist/core/blast-zones.js', root));
    const same = (z, layer) => z.hp === layer.hp && z.armor === layer.armor && z.durability === layer.durability && z.toMain === layer.toMain;
    for (const zone of zones) {
      if (EXPOSED[s.id]?.test(zone.id)) continue;
      const parents = s.parts.filter(part => { for (let layer = part.next; layer; layer = layer.next) if (same(zone, layer)) return true; return false; });
      const covers = zones.filter(z => z !== zone && parents.some(part => z.part === part.id));
      if (!covers.length) continue;
      const pts = zone.sh.flatMap(sh => (sh.t === 's' ? [sh.c] : sh.t === 'c' ? [sh.a, sh.b] : sh.v)), c = [0, 1, 2].map(i => pts.reduce((a, q) => a + q[i], 0) / pts.length);
      const at = { x: c[0], y: c[1], z: c[2] };
      zone.under = covers.reduce((best, z) => (nearest(z.sh, at) < nearest(best.sh, at) ? z : best)).id;
    }
    // con: the main body's bleed health (체질): at 0 health it bleeds out, as the matchup counts it.
    const whole = ASSEMBLY[s.id] && assembled[ASSEMBLY[s.id]], model = whole && models.has(`assembled/${whole.glb}`) ? `assembled/${whole.glb}` : modelOf(game.경로);
    // The units it carries (CARRIED), after the body's zones: seated as the assembly its model shows (the Annihilator
    // Tank's model is the heavy cannon tank's, SAME above, whose turret sits half a metre lower than its own).
    const units = [];
    if (CARRIED[s.id]) {
      const name = game.경로.split('/').at(-1), row = seats.find(r => r.조립 === (ASSEMBLY[s.id] ?? SAME[name] ?? name));
      if (!row) throw new Error(`${s.id}: no seats in 장비_붙이기.json`);
      const materials = model ? await materialsOf(model) : [], count = new Map(), found = new Set();
      const clean = sh => ({ ...(sh.some(x => x.est) && { est: true }), sh: sh.map(({ est, ...x }) => x) });
      for (const gear of row.장비) for (const seat of gear.자리) {
        const carried = CARRIED[s.id][gear.장비];
        if (!carried) continue;
        found.add(gear.장비);
        const path = carried.unit ?? gear.unit, unit = sheet.적.find(e => e.경로 === path), unitGeo = shapeOf.get(path);
        if (!unit || !unitGeo) throw new Error(`${s.id}: ${gear.장비} has no sheet unit or shapes`);
        const n = (count.get(gear.장비) ?? 0) + 1, id = n > 1 ? `${gear.장비}_${n}` : gear.장비;
        count.set(gear.장비, n);
        const shapesOf = z => seated(unitGeo.부위.find(g => g.이름 === z.이름)?.모양 ?? [], seat.행렬, carried.front);
        if (carried.own) {
          for (const z of unit.부위) {
            const zone = zoneOf(z, `${id}:${z.이름}`, shapesOf(z));
            if (!zone?.part) throw new Error(`${s.id}: ${gear.장비} ${z.이름} has no shape or is no site part`);
            zones.push(zone); carriedZones.add(zone);
          }
          continue;
        }
        const own = unit.기본_부위, part = s.parts.find(p => p.id === carried.part), mapped = carried.zones ?? {}, skipped = carried.skip ?? {};
        if (!part) throw new Error(`${s.id}: no site part ${carried.part}`);
        // The zones that share the unit's health: no health of their own, or all of the unit's passed on in full (the
        // Devastator shield's one zone).
        const sharing = unit.부위.filter(z => !mapped[z.이름] && !skipped[z.이름]), body = unitGeo.기본_부위, hit = body.length ? own : sharing[0];
        if (sharing.some(z => !(z.체력 === -1 || z.체력 === unit.체력 && z.본체_전달 === 1 && !z.체질) || z.장갑 !== hit.장갑 || z.내구 !== hit.내구) || !hit || hit.장갑 !== own.장갑) throw new Error(`${s.id}: ${gear.장비} has zones with values of their own`);
        if (unit.체력 !== part.hp || hit.장갑 !== part.armor || pct(hit.내구) !== part.durability) throw new Error(`${s.id}: ${gear.장비} is not the site's ${part.id} (health, armor, durability)`);
        const both = s.parts.find(p => p.id === `${part.id}-both` && p.effect === 'kill'), kills = part.effect === 'kill';
        const index = units.push({ part: part.id, name: part.name, hp: unit.체력, ...(part.destroyMainDamage && { breaks: part.destroyMainDamage }), ...(kills && { kills: true }), ...(both && { lastKills: both.name }) });
        const taken = new Set([...Object.entries(mapped).map(([zoneName, to]) => [zoneName, ...(to.mats ?? [])]), ...Object.entries(skipped).map(([zoneName, its]) => [zoneName, ...its])].flat().map(mat => `${id}:${mat}`));
        const mats = materials.filter(mat => mat.startsWith(`${id}:`) && !taken.has(mat));
        const zone = { id, part: part.id, name: part.name, hp: unit.체력, unit: index, shares: true, ...(mats.length && { mats }), ...(kills && { fatal: true }),
          ...losOf(own), armor: own.장갑, durability: pct(hit.내구), toMain: 0, exdr: own.폭발_저항, ...clean(seated([...body, ...sharing.flatMap(z => unitGeo.부위.find(g => g.이름 === z.이름)?.모양 ?? [])], seat.행렬, carried.front)) };
        if (!zone.sh.length) throw new Error(`${s.id}: ${gear.장비} has no shape`);
        zones.push(zone); carriedZones.add(zone);
        for (const [zoneName, to] of Object.entries(mapped)) {
          const z = unit.부위.find(item => item.이름 === zoneName), zonePart = s.parts.find(p => p.id === to.part);
          if (!z || !zonePart) throw new Error(`${s.id}: ${gear.장비} has no zone ${zoneName} or no site part ${to.part}`);
          if (!(z.체력 > 0) || z.체질 || z.폭발_저항 === 100 || z.체력 !== zonePart.hp || z.장갑 !== zonePart.armor || pct(z.내구) !== zonePart.durability || pct(z.본체_전달) !== zonePart.toMain) throw new Error(`${s.id}: ${gear.장비} ${zoneName} is not the site's ${zonePart.id}`);
          const zoneMats = (to.mats ?? []).map(mat => `${id}:${mat}`), piece = { id: `${id}:${zoneName}`, part: zonePart.id, name: zonePart.name, hp: z.체력, unit: index, ...(zoneMats.length && { mats: zoneMats }),
            ...(z.파괴시_처치 && { ends: true, ...(kills && { fatal: true }) }), ...losOf(z), armor: z.장갑, durability: pct(z.내구), toMain: 0, toUnit: pct(z.본체_전달), exdr: z.폭발_저항, ...clean(shapesOf(z)) };
          if (!piece.sh.length) throw new Error(`${s.id}: ${gear.장비} ${zoneName} has no shape`);
          zones.push(piece); carriedZones.add(piece);
        }
      }
      for (const name of Object.keys(CARRIED[s.id])) if (!found.has(name)) throw new Error(`${s.id}: ${name} is not among its seats`);
    }
    out[s.id] = { path: game.경로, ...(model && { model }), main: { hp: m.hp, ...(game.체질 && { con: game.체질 }), armor: game.기본_부위.장갑, durability: pct(game.기본_부위.내구), exdr: game.기본_부위.폭발_저항, ...losOf(game.기본_부위) },
      ...(PART_CAP[s.id] && { maxParts: PART_CAP[s.id] }), ...(units.length && { units }),
      base: geo.기본_부위.map(({ est, ...x }) => x), zones };
  }
  const head = `// Generated by scripts/build-blast-zones.mjs from db/source/game_sheets (game build ${sheet.game_build}). Do not edit.\n`;
  // Parts shown on another model (ROW_MODELS), and rows shown on one with their paint (ROW_LOOKS: [file, [], paint]).
  const rowModels = Object.fromEntries(await Promise.all(Object.entries(ROW_MODELS).filter(([id]) => out[id])
      .map(async ([id, rows]) => [id, Object.fromEntries(await Promise.all(Object.entries(rows).map(async ([part, file]) => [part, await partsOf(id, out[id], file)])))])));
  for (const [id, rows] of Object.entries(ROW_LOOKS)) if (out[id]) for (const [row, look] of Object.entries(rows)) (rowModels[id] ??= {})[row] = [look.file, [], look.paint];
  return {
    zones: `${head}export const blastZonesBuild = ${JSON.stringify(String(sheet.game_build))};\nexport const blastZones = ${JSON.stringify(out)};\n`,
    // Which enemies have zone shapes, so the enemy page shows the block without loading the shapes.
    ids: `${head}export const blastZoneIds = ${JSON.stringify(Object.keys(out))};\n`,
    modelParts: `${head}export const enemyModelParts = ${JSON.stringify(Object.fromEntries(await Promise.all(Object.entries(out).filter(([, e]) => e.model)
      .map(async ([id, e]) => [id, await partsOf(id, e, e.model)]))))};
// Parts shown on another model of the enemy (ROW_MODELS): enemy id -> site part -> [file, zones] as above.
export const enemyRowModels = ${JSON.stringify(rowModels)};\n// Other looks of an enemy (VARIANTS): enemy id -> [file...], painted as its own model.\nexport const enemyModelVariants = ${JSON.stringify(Object.fromEntries(Object.entries(VARIANTS).filter(([id]) => out[id]?.model)))};\n`,
    pieces: `${head}${await piecesText(out)}`,
  };

  // A model's zones and materials with the site part each paints: [file, [[zone or material, part or 0, the zone it
  // lies under or 0, the zones hiding it]...]].
  async function partsOf(id, e, file) {
    return [file, [...e.zones.filter(z => !carriedZones.has(z)).map(z => { const glass = glassOf(id, z); return [z.id, PAINT[id]?.[z.id] ?? z.part ?? 0, paintUnder(id, e.zones, z) || z.under || 0, ...(glass.length ? [glass] : [])]; }), ...(await materialsOf(file)).filter(name => !e.zones.some(z => !carriedZones.has(z) && z.id === name)).flatMap(name => { const part = PAINT[id]?.[name] ?? bare[id]?.find(([zone]) => zone === name)?.[1] ?? (shieldOf(name) ? 'shield' : equipmentPart(name, siteById.get(id), enemyAnatomy[id]?.rows ?? [])) ?? onZone(id, e.zones, name); return part ? [[name, part, 0]] : []; })]];
  }
}

// Equipment on a body zone (material '<equipment>:<zone id>', the HD2 bake of 2026-12-03: the elite Automatons'
// weapon forearms on 44e01906) paints as that zone.
function onZone(id, zones, name) {
  const zone = name.includes(':') ? zones.find(z => z.id === name.split(':').at(-1)) : null;
  return zone ? PAINT[id]?.[zone.id] ?? zone.part ?? null : null;
}

// The zone a PAINT_UNDER zone lies under: the nearest, by its shapes' centre, of the zones painted as that part.
function paintUnder(id, zones, zone) {
  const [test, part] = PAINT_UNDER[id] ?? [];
  if (!test?.test(zone.id)) return 0;
  const centre = sh => { const pts = sh.flatMap(x => (x.t === 's' ? [x.c] : x.t === 'c' ? [x.a, x.b] : x.v)); return [0, 1, 2].map(i => pts.reduce((a, q) => a + q[i], 0) / pts.length); };
  const at = centre(zone.sh), far = z => Math.hypot(...centre(z.sh).map((v, i) => v - at[i]));
  const over = zones.filter(z => (PAINT[id]?.[z.id] ?? z.part) === part);
  return over.length ? over.reduce((best, z) => (far(z) < far(best) ? z : best)).id : 0;
}

// A model's material names, from its glTF JSON.
async function materialsOf(file) {
  const glb = await readFile(new URL(`dist/assets/enemy-models/${file}`, root));
  return JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12))).materials.map(material => material.name);
}

// The engine's position piece counts (combat.js positionPieces; user request 2026-11-30, always by position): for every
// enemy with shapes and every explosive mode of every weapon profile, core/blast-zones.js pieceCounts, keyed by the
// mode's blasts (combat.js blastSignature). Only counts above 1 are kept (1 is the default).
async function piecesText(zones) {
  const { weaponProfiles } = await import(new URL('dist/data/combat-data.js', root));
  const { personalProfiles } = await import(new URL('dist/core/personal-combat.js', root));
  const { blastSignature, routeSignature, explosionsOf, atDistance, ROUTE_DISTANCES } = await import(new URL('dist/core/combat.js', root));
  const { pieceCounts, blastAt, impactPoint } = await import(new URL('dist/core/blast-zones.js', root));
  const modes = new Map(), routes = new Map();
  for (const profile of Object.values({ ...weaponProfiles, ...personalProfiles })) for (const mode of profile.modes ?? []) {
    const key = blastSignature(mode);
    if (key && !modes.has(key)) modes.set(key, mode);
    // Blast routes, keyed with the direct damage too (combat.js routeSignature); only modes the engine gives a route.
    const blasts = explosionsOf(mode).filter(b => b.radius > 0 && b.durable > 0);
    // At each shooting distance the matchup offers, the direct hit after its falloff (combat.js atDistance).
    if (key && blasts.length === 1 && !mode.hitCondition) for (const distance of ROUTE_DISTANCES) {
      const far = atDistance(mode, distance);
      if (!routes.has(routeSignature(far))) routes.set(routeSignature(far), far);
    }
  }
  const out = {}, kills = {};
  for (const [id, enemy] of Object.entries(zones)) {
    // Blast kills (user request 2026-11-30: the matchup counted one part per blast, so a Fleshmob took 13 grenades):
    // for each site part, a shot aimed at each of its pieces goes off on the surface (impactPoint) and blasts there
    // until the enemy dies, every part the blast reaches counted (blastAt). The part's count is the lower middle over
    // its pieces, not the best spot; written as hits plus k (kill), b (bleeds out) or d (knocked down).
    const aims = new Map(enemy.zones.filter(z => z.part).map(z => [z, impactPoint(enemy, z)]));
    for (const [key, mode] of modes) {
      const counts = Object.fromEntries(Object.entries(pieceCounts(enemy, mode)).filter(([, n]) => n > 1));
      if (Object.keys(counts).length) (out[id] ??= {})[key] = counts;
    }
    for (const [key, mode] of routes) {
      const attack = { standard: mode.standard || 0, durable: mode.durable || 0, ap: mode.ap || 0, ...(mode.extraDirect ? { extraDirect: mode.extraDirect } : {}), explosions: explosionsOf(mode).filter(b => b.radius > 0 && b.durable > 0) };
      const byPart = new Map();
      for (const [zone, p] of aims) (byPart.get(zone.part) ?? byPart.set(zone.part, []).get(zone.part)).push(blastAt(enemy, attack, p, { skipCond: true }).kill);
      const parts = {};
      for (const [part, results] of byPart) {
        const sorted = results.map(k => (k ? k.hits : Infinity)).sort((a, b) => a - b), n = sorted[Math.floor((sorted.length - 1) / 2)];
        if (!Number.isFinite(n) || n > 99) continue;
        const how = results.find(k => k?.hits === n)?.how;
        parts[part] = `${n}${how === 'bleed' ? 'b' : how === 'down' ? 'd' : 'k'}`;
      }
      if (Object.keys(parts).length) (kills[id] ??= {})[key] = parts;
    }
  }
  // Packed (core/blast-data.js unpacks it): every key once in blastKeys, and per enemy its distinct values with
  // [key index, value index] pairs, since the routes at each shooting distance mostly repeat the close one.
  const keys = [...new Set([...Object.values(out), ...Object.values(kills)].flatMap(Object.keys))].sort();
  const index = new Map(keys.map((key, i) => [key, i]));
  const pack = table => Object.fromEntries(Object.entries(table).map(([id, byKey]) => {
    const values = [], seen = new Map(), pairs = [];
    for (const [key, value] of Object.entries(byKey)) {
      const text = JSON.stringify(value);
      if (!seen.has(text)) { seen.set(text, values.length); values.push(value); }
      pairs.push(index.get(key), seen.get(text));
    }
    return [id, [values, pairs]];
  }));
  return `export const blastKeys = ${JSON.stringify(keys)};\nexport const blastPieces = ${JSON.stringify(pack(out))};\nexport const blastKills = ${JSON.stringify(pack(kills))};\n`;
}

// A glb (glTF binary) without its images: the images, textures and samplers go, the materials lose their texture
// slots, and the binary chunk keeps only the other buffer views, each 4-byte aligned, every bufferView index renumbered.
export function shapeOnly(glb) {
  const jsonLength = glb.readUInt32LE(12), json = JSON.parse(glb.toString('utf8', 20, 20 + jsonLength));
  const bin = glb.subarray(20 + jsonLength + 8, 20 + jsonLength + 8 + glb.readUInt32LE(20 + jsonLength));
  const dropped = new Set((json.images ?? []).map(image => image.bufferView));
  delete json.images; delete json.textures; delete json.samplers;
  for (const key of ['extensionsUsed', 'extensionsRequired']) {
    if (json[key]) json[key] = json[key].filter(name => !['EXT_texture_webp', 'KHR_texture_transform'].includes(name));
    if (json[key]?.length === 0) delete json[key];
  }
  for (const material of json.materials ?? []) {
    for (const slot of ['normalTexture', 'occlusionTexture', 'emissiveTexture']) delete material[slot];
    if (material.pbrMetallicRoughness) { delete material.pbrMetallicRoughness.baseColorTexture; delete material.pbrMetallicRoughness.metallicRoughnessTexture; }
  }
  const renumber = new Map(), parts = [];
  let offset = 0;
  json.bufferViews = json.bufferViews.filter((view, i) => {
    if (dropped.has(i)) return false;
    const bytes = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength), pad = (4 - (bytes.length % 4)) % 4;
    renumber.set(i, renumber.size); parts.push(bytes, Buffer.alloc(pad));
    view.byteOffset = offset; offset += bytes.length + pad;
    return true;
  });
  const walk = node => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === 'object') for (const [key, value] of Object.entries(node)) key === 'bufferView' && typeof value === 'number' ? node[key] = renumber.get(value) : walk(value);
  };
  for (const [key, value] of Object.entries(json)) if (key !== 'bufferViews') walk(value);
  json.buffers = [{ byteLength: offset }];
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const body = Buffer.concat(parts), head = Buffer.alloc(12);
  head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + text.length + 8 + body.length, 8);
  const chunk = (data, type) => { const c = Buffer.alloc(8); c.writeUInt32LE(data.length, 0); c.write(type, 4); return Buffer.concat([c, data]); };
  return Buffer.concat([head, chunk(text, 'JSON'), chunk(body, 'BIN\0')]);
}

async function refreshModels(all) {
  // The enemy models: only those used, and their shape-only copies (above).
  const dir = new URL('dist/assets/enemy-models/', root), shapeDir = new URL('shape/', dir), looks = new Set([...Object.values(VARIANTS).flat(), ...Object.values(ROW_LOOKS).flatMap(rows => Object.values(rows).map(look => look.file))]), used = new Set([...all.map(e => e.model), ...Object.values(ROW_MODELS).flatMap(Object.values), ...looks].filter(Boolean));
  // (The coloured files serve the Part info sheets' 3D model, the shape copies the matchup simulation.)
  let removed = 0, saved = 0;
  for (const sub of ['', 'assembled/']) {
    await mkdir(new URL(sub, dir), { recursive: true }); await mkdir(new URL(sub, shapeDir), { recursive: true });
    for (const file of await readdir(new URL(sub, dir))) if (file.endsWith('.glb') && !used.has(sub + file)) { await rm(new URL(sub + file, dir)); removed++; }
    for (const file of await readdir(new URL(sub, shapeDir))) if (file.endsWith('.glb') && (!used.has(sub + file) || looks.has(sub + file))) await rm(new URL(sub + file, shapeDir));
  }
  for (const file of [...used].filter(file => !looks.has(file))) { // the other looks are only shown, never simulated
    const glb = await readFile(new URL(file, dir)), shape = shapeOnly(glb);
    await writeFile(new URL(file, shapeDir), shape); saved += glb.length - shape.length;
  }
  console.log(`Enemy models: ${used.size} used (${removed} unused removed), shape-only copies ${Math.round(saved / 1024)} KB lighter in all`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== '--data-only')) throw new Error('Usage: node scripts/build-blast-zones.mjs [--data-only]');
  const text = await blastZonesText();
  await writeFile(new URL('dist/data/blast-zones.js', root), text.zones);
  await writeFile(new URL('dist/data/blast-zone-ids.js', root), text.ids);
  await writeFile(new URL('dist/data/enemy-model-parts.js', root), text.modelParts);
  await writeFile(new URL('dist/data/blast-pieces.js', root), text.pieces);
  const { blastZones } = await import(new URL('dist/data/blast-zones.js', root));
  const all = Object.values(blastZones), zones = all.flatMap(e => e.zones);
  console.log(`Wrote dist/data/blast-zones.js: ${all.length} enemies, ${zones.length} zones (${zones.filter(z => z.name).length} named after a site part, ${zones.filter(z => z.est).length} estimates), ${Math.round(text.zones.length / 1024)} KB`);
  if (!args.includes('--data-only')) await refreshModels(all);
}
