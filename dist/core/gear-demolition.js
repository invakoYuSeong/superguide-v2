// Gear (primaries, secondaries, throwables) as demolition profiles for core/demolition.js, shared by the demolition
// tab and the loadout check (moved from ui/views/demolition.js 2026-12-08, unchanged).
import { personalWeapons } from '../data/personal-weapons.js';
import { personalProfiles, personalUnsupported } from '../data/personal-profiles.js';
import { L } from './i18n.js';
import { supplyOf } from './demolition.js';

// Gear (primaries, secondaries, throwables) as demolition profiles: each combat mode of personal-profiles.js with the
// demolition force of its datamine record (personal-weapons.js `demolition` direct, `splashDemolition` blast). A mode
// without a matching record takes the highest force among the weapon's records, as the gear browser's bug hole tag
// does; a weapon without combat modes keeps its force with no structure damage. Both forces unknown = unverified.
const records = w => w.variants?.length ? w.variants : [w];
const maxOf = (list, key) => list.some(r => r[key] != null) ? Math.max(...list.map(r => r[key] ?? 0)) : null;
// Gear that destroys the Grounded Warp Ship even with its shield up: the wiki page names the Thermite and the
// Ultimatum (they reach the hull through the shield); the Breacher fires the same sticky thermite charge (user, 2026-11-23).
const SHIELD_BYPASS = new Set(['thermite', 'ultimatum', 'breacher']);
const gearMode = (w, mode) => {
  const list = records(w);
  const record = list.find(r => r.name === mode?.record) ?? (list.length === 1 ? list[0] : null);
  // A charge that sticks and explodes later (the Breacher) is its own explosion record and mode.explosions entry.
  const delayed = mode?.explosions ?? [];
  const blastRecords = delayed.length ? list.filter(r => r.delivery === 'explosion') : [];
  const direct = record ? record.demolition ?? null : maxOf(list, 'demolition');
  const explosion = record ? maxOf([record, ...blastRecords], 'splashDemolition') : maxOf(list, 'splashDemolition');
  const blast = [{ standard: mode?.explosion ?? 0, ap: mode?.explosionAp ?? 0, durable: mode?.explosionDurable ?? mode?.explosion ?? 0 }, ...delayed.map(e => ({ standard: e.standard, ap: e.ap, durable: e.durable ?? e.standard }))]
    .reduce((best, e) => e.standard > best.standard ? e : best);
  // The blast's radii for its reach (core/demolition.js blastReach): the mode's, else its record's; gear blasts are standard.
  const radii = [mode, record].find(r => r?.radius != null && r?.innerRadius != null);
  return {
    id: mode?.id || 'standard', name: mode?.name || L('기본 공격', 'Basic attack'), direct, explosion, forceUnknown: direct == null && explosion == null,
    ...(radii && explosion > 0 && { blast: { inner: radii.innerRadius, outer: radii.radius, wide: false } }),
    damage: mode ? { standard: mode.standard ?? 0, durable: mode.durable ?? 0, ap: mode.ap ?? 0, explosion: blast.standard, explosionAp: blast.ap, explosionDurable: blast.durable } : null,
    unit: mode?.unit || (w.category === 'throwable' ? '개' : '발'), ...(supplyOf(w) && { supply: supplyOf(w) }), ...(SHIELD_BYPASS.has(w.id) && { shieldBypass: true }),
    ...(mode?.hitCondition && gearHits(w, mode)),
  };
};
// Pellets and arcs (each is the mode's own hit, after a grenade that lets out the arcs), fragments and bomblets (the main
// shot or blast once, then each fragment): counted by the hit rate (user request 2026-11-27).
const gearHits = (w, mode) => {
  const c = mode.hitCondition, own = { standard: mode.standard, durable: mode.durable, ap: mode.ap, explosion: mode.explosion ?? 0, explosionAp: mode.explosionAp ?? 0, explosionDurable: mode.explosionDurable };
  const spread = ['pellets', 'arcs'].includes(c.kind);
  return { hitKey: `gear:${w.id}/${mode.id}`, hits: { kind: c.kind, min: c.min, max: c.max, defaultPct: c.defaultPct ?? HIT_KINDS[c.kind].pct,
    each: spread ? own : { explosion: 0, explosionAp: 0, ...mode.bomblet }, base: spread ? mode.carrier ?? null : own } };
};
// The hit rate's words and defaults, as on the enemy pages.
export const HIT_KINDS = {
  pellets: { noun: L('펠릿', 'pellets'), unit: L('개', ''), pct: 50 },
  arcs: { noun: L('아크', 'arcs'), unit: L('회', ''), pct: 100 },
  bomblets: { noun: L('자탄', 'bomblets'), unit: L('개', ''), pct: 20 },
  shrapnel: { noun: L('파편', 'fragments'), unit: L('개', ''), pct: 20 },
};
const shotModes = w => (personalProfiles[w.id]?.modes ?? []).filter(mode => !mode.stream);
// Beams and flame streams wear health down in seconds, after a beam's warm-up, as the stratagems do (user request
// 2026-11-27); the Immolation's fire pool is not counted on structures.
const streamModes = w => (personalProfiles[w.id]?.modes ?? []).filter(mode => mode.stream && !mode.stream.burnOnly);
const streamMode = (w, mode) => ({ ...gearMode(w, null), id: mode.id, name: mode.name, unit: '초',
  damage: { standard: mode.standard, durable: mode.durable, ap: mode.ap, explosion: 0, explosionAp: 0, perSecond: true, ...(mode.stream.warmUp && { warmUp: mode.stream.warmUp }) } });
// Gear that deals no damage (personal-profiles.js personalUnsupported says so), and why the others have no health path.
const NO_DAMAGE = new Set(['stun', 'urchin', 'smoke', 'smokescreen', 'shield', 'stim-pistol']);
const POOL_NOTE = L('불 웅덩이는 시설 체력 계산을 하지 않습니다.', 'The fire pool is left out of the structure health math.');
const unshot = w => ({ ...gearMode(w, null), ...(NO_DAMAGE.has(w.id) ? { damage: { none: true } }
  : { healthNote: personalProfiles[w.id]?.modes.some(mode => mode.stream?.burnOnly) ? POOL_NOTE : personalUnsupported[w.id] }) });
// Grenades that fly to an enemy by themselves: no structure can be aimed at (as the gear tab's bug hole note says).
const HOMING = new Set(['seeker', 'anti-tank-seeker']);
const HOMING_NOTE = L('적에게 유도되는 수류탄이라 시설을 직접 겨냥할 수 없습니다. 시설 가까이 있는 적에게 날아가 터질 때만 해당합니다.', 'It homes in on enemies, so no structure can be aimed at: this holds only when it flies to an enemy by the structure and explodes there.');
export const gearProfiles = Object.fromEntries(personalWeapons.map(w => [w.id, {
  ...(HOMING.has(w.id) && { conditionalAim: true, note: HOMING_NOTE }),
  source: w.source, modes: [...shotModes(w).map(mode => gearMode(w, mode)), ...streamModes(w).map(mode => streamMode(w, mode))].concat(shotModes(w).length || streamModes(w).length ? [] : [unshot(w)]),
}]));
