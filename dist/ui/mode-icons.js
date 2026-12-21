// Small icons for the firing mode tabs: the game's own weapon wheel icons where the HD2 project's icon catalog has them
// (GAME below, user request 2026-12-21), else redrawn after the in-game HUD (the vehicles' weapons, user screenshots
// 2026-11-27). One colour (currentColor), so they follow the button's
// text in both themes and when picked. No icon where neither is at hand (Emancipator, Breakthrough, SEAF Artillery) or
// where the wheel shows none (Epoch). The Airburst Rocket Launcher's, the W.A.S.P.'s and the Shield Piercer's wheel modes
// mark their firing mode block, not their stat tabs.
import { raw } from './dom.js';

const fill = d => `<path d="${d}"/>`;
const ICONS = {
  // Vehicle HUD (TD-220 Bastion Main WW, TD-110 Maelstrom Gunner WW): a standing shell for the main gun or missile,
  // three standing rounds for the machine guns, each over a base line.
  shellUp: fill('M9.5 7.5L12 3l2.5 4.5V19h-5zM8.5 20.5h7V22h-7z'),
  roundsUp: fill(['M4.5 9L6.5 5l2 4v10h-4z', 'M10 9l2-4 2 4v10h-4z', 'M15.5 9l2-4 2 4v10h-4z'].join('') + 'M4 20.5h16V22H4z'),
};

// The game's own weapon wheel icons (user request 2026-12-21; scripts/tools/mode-icons.py from the HD2 project's icon
// catalog, assets/mode-icons/<name>.png), painted in the text colour through a mask. The drawn icons above stay only
// where the catalog has none (the vehicles' weapons).
const GAME = new Set(['firemode_single', 'firemode_auto', 'firemode_all_barrels', 'firemode_volley', 'firemode_burst',
  'firemode_underbarrel', 'firemode_underbarrel_shotgun', 'firemode_underbarrel_flamer', 'ammo_flechettes', 'ammo_stun',
  'ammo_aphet', 'ammo_flak', 'ammo_he', 'ammo_heat', 'ammo_frag', 'guidance_off', 'guidance_on', 'burst_fire', 'airstrike',
  'icon_combat_walker_rocket', 'icon_combat_walker_gatling', 'icon_combat_walker_cannon', 'icon_combat_walker_flamethrower']);

// The icon of each mode tab, by item key ('gear/<id>' or 'arsenal/<id>') and mode id.
const MODES = {
  'gear/arbitrator': { standard: 'firemode_single', underbarrel: 'firemode_underbarrel_shotgun' },
  'gear/one-two': { standard: 'firemode_single', underbarrel: 'firemode_underbarrel' },
  'gear/stoker': { standard: 'firemode_single', underbarrel: 'firemode_underbarrel_flamer' },
  'gear/halt': { flechette: 'ammo_flechettes', stun: 'ammo_stun' },
  'gear/double-freedom': { standard: 'firemode_single', 'all-barrels': 'firemode_all_barrels' },
  'gear/bushwhacker': { standard: 'firemode_single', 'all-barrels': 'firemode_all_barrels' },
  'gear/variable': { standard: 'firemode_auto', volley: 'firemode_volley', total: 'firemode_all_barrels' },
  'gear/missile-pistol': { unguided: 'guidance_off', guided: 'guidance_on' },
  'gear/warrant': { unguided: 'guidance_off', guided: 'guidance_on' },
  'arsenal/autocannon': { aphet: 'ammo_aphet', flak: 'ammo_flak' },
  'arsenal/recoilless': { heat: 'ammo_heat', he: 'ammo_he' },
  'arsenal/railgun': { safe: 'firemode_single', 'unsafe-max': 'firemode_burst' },
  'arsenal/bastion': { main: 'shellUp', coax: 'roundsUp' },
  'arsenal/patriot': { rocket: 'icon_combat_walker_rocket', mg: 'icon_combat_walker_gatling' },
  'arsenal/lumberer': { cannon: 'icon_combat_walker_cannon', flame: 'icon_combat_walker_flamethrower' },
  // Firing mode blocks (item.firingModes).
  'arsenal/airburst-launcher': { cluster: 'ammo_frag', flak: 'ammo_flak' },
  'arsenal/wasp': { burst: 'burst_fire', artillery: 'airstrike' },
  'arsenal/shield-piercer': { unguided: 'guidance_off', guided: 'guidance_on' },
  'arsenal/maelstrom': { missile: 'shellUp', gatling: 'roundsUp' },
};

export const modeIconKeys = MODES;
export const modeIconNames = [...Object.keys(ICONS), ...GAME];

// The icon for a mode tab, or '' when the weapon has none.
export function modeIcon(key, mode) {
  const name = MODES[key]?.[mode];
  if (!name) return '';
  // The picture goes on the element itself: a url() passed in a CSS variable resolves against app.css (ui/), not the page.
  if (GAME.has(name)) return raw(`<span class="mode-icon" data-game style="-webkit-mask-image:url(./assets/mode-icons/${name}.png);mask-image:url(./assets/mode-icons/${name}.png)" aria-hidden="true"></span>`);
  return raw(`<svg class="mode-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONS[name]}</svg>`);
}
