// Combat profiles for the stratagems that are not support weapons (user request 2026-12-08: the loadout check counts
// them, with assumptions), built from the demolition data's attacks (data/demolition-data.js), which carry each
// stratagem's damage, penetration and blast radii. Counted per projectile: a bomb, a shell, a rocket, a sentry's
// bullet; a held beam in seconds. Submunitions and fragments (cluster bombs, airburst) use the gear's hit rate
// (20 % by default), pellets 50 %.
// Left out: stratagems whose purpose is not damage (smoke, gas, stun; their data holds only the shell's impact) and
// attacks with no damage data (flame sprays). Only the loadout check uses these (core/loadout.js resolveLoadoutAttack).
import { demolitionProfiles } from '../data/demolition-data.js';
import { stratagems } from './catalog.js';

export const NOT_DAMAGE = new Set(['orbital-gas', 'orbital-ems', 'orbital-smoke', 'eagle-smoke', 'eagle-gas', 'ems-mortar', 'gas-mortar', 'gas-mines']);
const DEFAULT_PCT = { pellets: 50, bomblets: 20, shrapnel: 20, arcs: 100 };

function combatMode(mode) {
  const d = mode.damage;
  if (!d || d.none) return null;
  const base = {
    id: mode.id, name: mode.name, standard: d.standard ?? 0, durable: d.durable ?? d.standard ?? 0, ap: d.ap ?? 0,
    explosion: d.explosion ?? 0, explosionAp: d.explosionAp ?? 0, explosionDurable: d.explosionDurable ?? d.explosion ?? 0, unit: mode.unit || '발',
  };
  if (d.perSecond) return { ...base, explosion: 0, explosionAp: 0, explosionDurable: 0, unit: '초', delivery: 'beam', stream: d.warmUp ? { warmUp: d.warmUp } : {} };
  const radii = mode.blast ? { innerRadius: mode.blast.inner, radius: mode.blast.outer } : {};
  const h = mode.hits;
  if (!h) return { ...base, ...(base.explosion > 0 && radii), ...(!base.standard && !base.durable && { delivery: 'explosive' }) };
  const pct = h.defaultPct ?? DEFAULT_PCT[h.kind] ?? 20;
  const hitCondition = { kind: h.kind === 'shrapnel' ? 'bomblets' : h.kind, min: h.min, max: h.max, defaultPct: pct, default: Math.max(h.min, Math.round(h.max * pct / 100)) };
  const each = { standard: h.each?.standard ?? 0, durable: h.each?.durable ?? h.each?.standard ?? 0, ap: h.each?.ap ?? 0, explosion: h.each?.explosion ?? 0, explosionAp: h.each?.explosionAp ?? 0, explosionDurable: h.each?.explosionDurable ?? h.each?.explosion ?? 0 };
  // Pellets: the mode is one pellet. Submunitions: the carrier (often nothing) and each bomblet with the blast's radii.
  if (h.kind === 'pellets') return { ...base, ...each, hitCondition };
  const carrier = h.base ? { standard: h.base.standard ?? 0, durable: h.base.durable ?? h.base.standard ?? 0, ap: h.base.ap ?? 0, explosion: h.base.explosion ?? 0, explosionAp: h.base.explosionAp ?? 0, explosionDurable: h.base.explosionDurable ?? h.base.explosion ?? 0 }
    : { standard: 0, durable: 0, ap: 0, explosion: 0, explosionAp: 0, explosionDurable: 0 };
  return { ...base, ...carrier, delivery: 'cluster', hitCondition, bomblet: { ...each, ...radii } };
}

export const stratagemCombatProfiles = Object.fromEntries(stratagems
  .filter(item => item.category !== 'support' && !NOT_DAMAGE.has(item.id) && demolitionProfiles[item.id])
  .map(item => [item.id, { source: demolitionProfiles[item.id].source, modes: demolitionProfiles[item.id].modes.map(combatMode).filter(Boolean) }])
  .filter(([, profile]) => profile.modes.length));
