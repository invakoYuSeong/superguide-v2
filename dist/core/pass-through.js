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
import { arcTo, ballisticsOf, fallsWithRange, MUZZLE_HEIGHT, speedAt, timeAt } from './ballistics.js';
import { boundsOf, distanceTo, shapePoints } from './blast-zones.js';
import { zonesAlong } from './pass-geometry.js';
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

const NEAREST = 10; // m
// For the matchup simulation (user request 2026-12-16): the round that lands at p, fired from a standing Helldiver's weapon
// height `distance` metres out, from the side of the enemy p lies on, toward its middle. The line starts 10 m out at
// least: 0 m stands for no falloff, and from right under a Charger every round goes up into its back armor. Returns
// { dir, behind }: behind(zone, gone) is what the round hits after the part it strikes, [{ zone (null: the body outside
// every part), damage, at }], at: metres past p.
export function shotThrough(enemy, attack, distance, p) {
  const { mn, mx } = boundsOf(enemy), out = [p.x - (mn[0] + mx[0]) / 2, p.y - (mn[1] + mx[1]) / 2], far = Math.hypot(...out);
  const [ux, uy] = far < 0.2 ? [0, 1] : out.map(v => v / far), from = Math.max(NEAREST, distance);
  const line = [-ux * from, -uy * from, p.z - MUZZLE_HEIGHT], length = Math.hypot(...line), dir = line.map(v => v / length);
  const met = zonesAlong(enemy, [p.x, p.y, p.z], dir);
  return { dir, behind(struck, gone = new Set()) {
    const start = met.find(m => m.zone === struck)?.at ?? 0, rest = met.filter(m => m.zone !== struck && !gone.has(m.zone));
    const hits = roundAlong([{ zone: struck }, ...rest.map(m => ({ zone: m.zone, gap: Math.max(0, m.at - start) }))], enemy.main, attack, distance);
    return hits.slice(1).map(({ zone, damage }) => ({ zone: zone.id == null ? null : zone, damage, at: rest.find(m => (m.zone?.id ?? null) === zone.id).at }));
  } };
}

// How a round lands at p, for the matchup simulation's 3D view (user request 2026-12-16): { side, dir, fall, blocked }.
// side: the way from the enemy's middle to the Helldiver, level, on the side p lies on, as in shotThrough. dir: the way
// the round flies as it lands, with its drop over `distance` metres (NEAREST at least); fall: how steeply it comes down
// (degrees, negative: climbing). blocked: it would meet the enemy before p. No dir without a flight (`b` null: what is
// thrown, guided or struck) or where the round does not get there.
export function landing(enemy, b, distance, p) {
  const { mn, mx } = boundsOf(enemy), out = [p.x - (mn[0] + mx[0]) / 2, p.y - (mn[1] + mx[1]) / 2], far = Math.hypot(...out);
  const side = far < 0.2 ? [0, 1] : out.map(v => v / far), arc = b && arcTo(b, Math.max(NEAREST, distance), p.z - MUZZLE_HEIGHT);
  if (!arc) return { side };
  const a = arc.fall * Math.PI / 180, dir = [-side[0] * Math.cos(a), -side[1] * Math.cos(a), -Math.sin(a)];
  // Back along that way to outside the enemy: anything met before p is in the way (p itself lies a little off the surface).
  const back = Math.hypot(...mx.map((v, i) => v - mn[i])), from = [p.x, p.y, p.z].map((v, i) => v - dir[i] * back);
  const shapes = [...enemy.zones.flatMap(z => z.sh), ...enemy.base], clear = back - 0.3;
  let at = 0, gap = Infinity;
  for (let i = 0; i < 200 && at < clear && gap > 0.005; i++) {
    const [x, y, z] = from.map((v, k) => v + dir[k] * at);
    gap = Math.min(...shapes.map(s => distanceTo(s, { x, y, z })));
    at += gap;
  }
  return { side, dir, fall: arc.fall, blocked: at < clear };
}

/** Where a standing Helldiver's round aimed at the middle of a part lands, fired from the side the part is on, or null when
 * it meets another part first (the simulation then takes impactPoint). */
export function aimedPoint(enemy, zone, distance) {
  const { mn, mx } = boundsOf(enemy), pts = zone.sh.flatMap(shapePoints), c = [0, 1, 2].map(i => pts.reduce((sum, q) => sum + q[i], 0) / pts.length);
  const out = [c[0] - (mn[0] + mx[0]) / 2, c[1] - (mn[1] + mx[1]) / 2], far = Math.hypot(...out), [ux, uy] = far < 0.2 ? [0, 1] : out.map(v => v / far);
  const reach = Math.max(NEAREST, distance) + Math.hypot(mx[0] - mn[0], mx[1] - mn[1]) / 2, from = [c[0] + ux * reach, c[1] + uy * reach, MUZZLE_HEIGHT];
  const line = c.map((v, i) => v - from[i]), length = Math.hypot(...line), dir = line.map(v => v / length);
  const first = zonesAlong(enemy, from, dir)[0];
  if (first?.zone !== zone) return null;
  const [x, y, z] = from.map((v, i) => v + dir[i] * (first.at - 0.05));
  return { x, y, z: Math.max(0, z) };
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
