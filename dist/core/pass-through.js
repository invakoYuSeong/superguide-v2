// Shots that go through several parts of one enemy (user request 2026-12-16: 'shots when it passes through', and for
// every enemy and weapon by the line the round takes). The lines themselves are traced ahead of time from the game's part
// shapes (scripts/build-pass-through.mjs, data/pass-through.js); this is the damage along one line.
// - A round goes on from a part when its AP beats the armor before and after paying for the pass (combat.js apAfterPass).
//   Parts of one enemy do not each take their cost, so every part is checked against the round's full AP.
// - Each part it passes takes the round's slow share off its speed, and with it damage (ballistics.js): 67, 49 and 38%
//   after one, two and three parts for a share of 25% (game measurement 2026-12-16). Parts met within one game tick
//   (about 0.005 s of flight) all take the same damage; the passes tell from the next tick on. Where a tick begins is
//   not known, so parts closer than half a tick's flight count as one tick, the likelier case.
// - A layer under a standing plate the round came through is left to the plate.
import { apAfterPass, directAtShare, passOn } from './combat.js';
import { ballisticsOf, fallsWithRange, speedAt, timeAt } from './ballistics.js';
import { passLines } from '../data/pass-through.js';

/** Whether pass-through shots are counted for this attack: one round a shot that does not go off where it hits (whether
 * a shell that does goes on is not known). A blast set off later (the Speargun's gas) is left out of the count. */
export const passesThrough = attack => {
  const b = ballisticsOf(attack);
  return Boolean(b && !b.bursts && attack.ap >= 2 && b.slow < 1 && b.pellets === 1 && !attack.hitCondition && !attack.events && !attack.beam
    && !attack.stream && !attack.extraDirect && (attack.standard > 0 || attack.durable > 0));
};

const TICK = 0.005; // s
const BODY = main => ({ id: null, armor: main.armor, durability: main.durability, toMain: 100, mainOnly: true });

/** What one round does along `line` ([{zone, gap}], gap: metres after the first part) with the zones `gone` broken. */
export function roundAlong(line, main, attack, distance, gone = new Set()) {
  const b = ballisticsOf(attack), hits = [], through = new Set();
  let kept = 1, passed = 0, tickAt = null;
  for (const { zone: met, gap = 0 } of line) {
    const zone = met ?? BODY(main);
    if (met && (gone.has(met.id) || met.under && through.has(met.under))) continue;
    const flight = fallsWithRange(attack) ? speedAt(b, distance + gap) / b.velocity : 1;
    if (tickAt == null) tickAt = gap;
    else if (gap - tickAt >= b.velocity * flight * kept * TICK / 2) { kept *= (1 - b.slow) ** passed; passed = 0; tickAt = gap; }
    const speed = flight * kept;
    hits.push({ zone, damage: directAtShare(attack, zone, 0.25 + 0.75 * speed ** 2) });
    if (apAfterPass(attack.ap, zone) == null) break;
    through.add(zone.id);
    passed++;
  }
  return hits;
}

/** Rounds along one line until the enemy dies or goes down, or its first part ends the count as the matchup does.
 * Returns { hits, how, by } (how: kill | bleed | down | break) or null. onePart: the first part only. */
export function shotsAlong(line, main, attack, distance, { onePart = false, max = 60 } = {}) {
  const b = ballisticsOf(attack);
  if (b.lifetime > 0 && distance > 0 && timeAt(b, distance) > b.lifetime) return null;
  const gone = new Set(), state = new Map();
  let mainLeft = main.hp;
  for (let n = 1; n <= max; n++) {
    const hits = roundAlong(line, main, attack, distance, gone).slice(0, onePart ? 1 : undefined);
    if (!hits.some(h => h.damage > 0)) return null;
    for (const [i, { zone, damage }] of hits.entries()) {
      if (!(damage > 0)) continue;
      if (!state.has(zone.id)) state.set(zone.id, { hp: zone.mainOnly || zone.immortal ? Infinity : zone.hp, cap: zone.cap ?? Infinity });
      const s = state.get(zone.id), pass = passOn([damage], zone.toMain, s.cap < Infinity, s.cap);
      s.cap = pass.left; mainLeft -= pass.transfer; s.hp -= damage;
      if (zone.fatal && s.hp <= (zone.bleed ? 0 : -(zone.con || 0))) return { hits: n, how: 'kill', by: zone.id };
      if (mainLeft <= 0) return { hits: n, how: main.con && mainLeft > -main.con ? 'bleed' : 'kill', by: null };
      if (zone.down && s.hp <= 0) return { hits: n, how: 'down', by: zone.id };
      if (zone.bleed && s.hp <= 0) return { hits: n, how: 'bleed', by: zone.id };
      if (s.hp <= -(zone.con || 0)) {
        if (i === 0 && !line.some(l => l.zone?.under === zone.id)) return { hits: n, how: 'break', by: zone.id };
        gone.add(zone.id);
      }
    }
  }
  return null;
}

/** For a matchup row: the rounds that end it when each goes through `partId` along its line at this distance, when that
 * is fewer than `hits`, the count for the part alone: { hits, how, share, names } (share: of the rounds that hit the part
 * from behind, the % on this line) or null. */
export function passThroughShots(enemyId, partId, attack, distance, hits) {
  const entry = passLines[enemyId]?.[partId], at = entry?.at[distance];
  if (!at || hits == null || !passesThrough(attack)) return null;
  const line = entry.line.map((zone, i) => ({ zone, gap: at.gaps[i] }));
  const result = shotsAlong(line, entry.main, attack, distance);
  if (!result || result.hits >= hits) return null;
  return { hits: result.hits, how: result.how, share: at.share, names: roundAlong(line, entry.main, attack, distance).map(h => h.zone.name) };
}
