// Small icons for the firing mode tabs: the game's own weapon wheel icons where the HD2 project's icon catalog has them
// (GAME below, user request 2026-12-21), else redrawn after the in-game HUD (the Railgun's Unsafe, the vehicles' and the
// Patriot's and Lumberer's weapons, user screenshots 2026-11-27). One colour (currentColor), so they follow the button's
// text in both themes and when picked. No icon where neither is at hand (Emancipator, Breakthrough, SEAF Artillery) or
// where the wheel shows none (Epoch). The Airburst Rocket Launcher's, the W.A.S.P.'s and the Shield Piercer's wheel modes
// mark their firing mode block, not their stat tabs.
import { raw } from './dom.js';

// A round pointing right: body from x, w long, h tall, with a half-ellipse nose of length n.
const round = (x, y, w, h, n = h) => `M${x} ${y}h${w - n}a${n} ${h / 2} 0 0 1 0 ${h}H${x}z`;

const fill = d => `<path d="${d}"/>`;
const ICONS = {
  // Vehicle HUD (TD-220 Bastion Main WW, TD-110 Maelstrom Gunner WW): a standing shell for the main gun or missile,
  // three standing rounds for the machine guns, each over a base line.
  shellUp: fill('M9.5 7.5L12 3l2.5 4.5V19h-5zM8.5 20.5h7V22h-7z'),
  roundsUp: fill(['M4.5 9L6.5 5l2 4v10h-4z', 'M10 9l2-4 2 4v10h-4z', 'M15.5 9l2-4 2 4v10h-4z'].join('') + 'M4 20.5h16V22H4z'),
  // Exosuit HUD (EXO-45 Patriot, EXO-51 Lumberer): a standing rocket with fins and a split tail, and an angular
  // flame with a diamond on a stem cut out of its foot.
  rocketUp: fill('M9.5 5.5L12 2l2.5 3.5V21h-1.8v-6.5h-1.4V21H9.5zM8.7 14.5L5 21h3.7zM15.3 14.5L19 21h-3.7z'),
  flameHud: fill('M9.6 2.5l5.1 7 1.2-.7 2.6 4.7V17l-4.7 4.5H13v-3.3l2-1.9-2.8-2.9-2.8 2.9 2 1.9v3.3h-.8L5.4 16.5V13l4.2-4z'),
  // Total (Variable): two columns of rounds; firemode_triple was not its icon (user 2026-12-21), the game's is still sought.
  total: fill([0, 1, 2, 3].flatMap(i => [round(1, 2 + i * 5.3, 10, 3.4, 3.5), round(13, 4.6 + i * 5.3, 10, 3.4, 3.5)]).slice(0, 7).join('')),
  // Unsafe: a round with speed lines behind it.
  unsafe: fill(`M1.5 8.5h1.4v7H1.5zM4.2 8.5h1.4v7H4.2zM6.9 8.5h1.4v7H6.9z${round(9.5, 9, 13, 6, 6)}`),
};

// The game's own weapon wheel icons (user request 2026-12-21; scripts/tools/mode-icons.py from the HD2 project's icon
// catalog, assets/mode-icons/<name>.png), painted in the text colour through a mask. The drawn icons above stay only
// where the catalog has none or its icon is not known (the Railgun's Unsafe, the Variable's Total, the vehicles' and
// exosuits' weapons).
const GAME = new Set(['firemode_single', 'firemode_auto', 'firemode_all_barrels', 'firemode_volley',
  'firemode_underbarrel', 'firemode_underbarrel_shotgun', 'firemode_underbarrel_flamer', 'ammo_flechettes', 'ammo_stun',
  'ammo_aphet', 'ammo_flak', 'ammo_he', 'ammo_heat', 'ammo_frag', 'guidance_off', 'guidance_on', 'burst_fire', 'airstrike']);

// The icon of each mode tab, by item key ('gear/<id>' or 'arsenal/<id>') and mode id.
const MODES = {
  'gear/arbitrator': { standard: 'firemode_single', underbarrel: 'firemode_underbarrel_shotgun' },
  'gear/one-two': { standard: 'firemode_single', underbarrel: 'firemode_underbarrel' },
  'gear/stoker': { standard: 'firemode_single', underbarrel: 'firemode_underbarrel_flamer' },
  'gear/halt': { flechette: 'ammo_flechettes', stun: 'ammo_stun' },
  'gear/double-freedom': { standard: 'firemode_single', 'all-barrels': 'firemode_all_barrels' },
  'gear/bushwhacker': { standard: 'firemode_single', 'all-barrels': 'firemode_all_barrels' },
  'gear/variable': { standard: 'firemode_auto', volley: 'firemode_volley', total: 'total' },
  'gear/missile-pistol': { unguided: 'guidance_off', guided: 'guidance_on' },
  'gear/warrant': { unguided: 'guidance_off', guided: 'guidance_on' },
  'arsenal/autocannon': { aphet: 'ammo_aphet', flak: 'ammo_flak' },
  'arsenal/recoilless': { heat: 'ammo_heat', he: 'ammo_he' },
  'arsenal/railgun': { safe: 'firemode_single', 'unsafe-max': 'unsafe' },
  'arsenal/bastion': { main: 'shellUp', coax: 'roundsUp' },
  'arsenal/patriot': { rocket: 'rocketUp', mg: 'roundsUp' },
  'arsenal/lumberer': { cannon: 'shellUp', flame: 'flameHud' },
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
