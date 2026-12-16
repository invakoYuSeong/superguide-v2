// Reads the {{Enemy Loadout Box}} templates of an enemy wiki page and the numbers in them.
// Shared by fetch-enemy-weapons.mjs, build-enemy-weapons.mjs and test-enemy-weapons.mjs.

// Every {{Enemy Loadout Box ...}} as its raw parameters ({ title, damage, ap, ... }).
export function loadoutBoxes(text) {
  const boxes = [];
  const start = /\{\{\s*Enemy Loadout Box/gi;
  for (let match; (match = start.exec(text));) {
    let depth = 0, i = match.index;
    for (; i < text.length; i++) {
      if (text.startsWith('{{', i)) { depth++; i++; } else if (text.startsWith('}}', i)) { depth--; i++; if (depth === 0) break; }
    }
    boxes.push(params(text.slice(match.index + 2, i - 1)));
    start.lastIndex = i;
  }
  return boxes;
}

// Top-level "| key = value" pairs; pipes inside {{...}} and [[...]] belong to the value.
function params(body) {
  const parts = [];
  let depth = 0, last = 0;
  for (let i = 0; i < body.length; i++) {
    const two = body.slice(i, i + 2);
    if (two === '{{' || two === '[[') { depth++; i++; } else if (two === '}}' || two === ']]') { depth--; i++; } else if (body[i] === '|' && depth === 0) { parts.push(body.slice(last, i)); last = i + 1; }
  }
  parts.push(body.slice(last));
  const out = {};
  for (const part of parts.slice(1)) {
    const eq = part.indexOf('=');
    if (eq > 0) out[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
  }
  return out;
}

// "{{damage|35 Ballistic Damage}}", "{{damage|melee|80 Melee Damage|notext}}" -> [{ value, type }].
export function damages(value) {
  return [...String(value ?? '').matchAll(/(\d[\d,.]*)\s*([A-Za-z]+)?\s*Damage/g)].map(m => ({ value: Number(m[1].replace(/,/g, '')), type: (m[2] || '').toLowerCase() || null }));
}

// "2/2/1/0" -> 2 (the direct-hit value); a lone number stays itself.
export const directAp = value => { const m = /^\s*(\d+)/.exec(String(value ?? '').replace(/\{\{[^}]*\}\}/g, '')); return m ? Number(m[1]) : null; };

// Plain leading number of a field ("25 ({{damage|stagger|Ragdolls|notext}})" -> 25).
export const leadingNumber = value => { const m = /^\s*(\d[\d,.]*)/.exec(String(value ?? '')); return m ? Number(m[1].replace(/,/g, '')) : null; };

// Helldiver health and armor-rating damage factors from Template:Armor Ratings.
export function armorRatings(text) {
  const health = Number(/#vardefine:health\|\{\{\{health\|(\d+)\}\}\}/.exec(text)?.[1]);
  const factors = {};
  for (const m of text.matchAll(/#vardefine:armor_(\d+)\|\{\{\{armor_\d+\|([\d.]+)\}\}\}/g)) factors[m[1]] = Number(m[2]);
  const part = key => Number(new RegExp(`#vardefine:${key}\\|\\{\\{\\{${key}\\|([\\d.]+)\\}\\}\\}`).exec(text)?.[1]);
  // explosion: the share of explosion damage a Helldiver takes (the wiki Damage and Helldiver pages: 50%).
  return { health, factors, head: part('head'), chest: part('chest'), arm: part('arm'), leg: part('leg'), explosion: part('explosion'), fortified: part('fortified'), vitality: part('vitality') };
}

// Damage types whose number is one hit (bullet, punch, claw, impact). Beams keep hitting while the
// Helldiver stays in them and the wiki gives their damage per second (Beam DPS), so they count in seconds.
// Fire, acid, splash and webs keep hitting too, but the wiki does not say what their number is per (a
// second, a particle, a glob): no count (user decision 2026-12-07).
const HIT_TYPES = new Set(['ballistic', 'melee', 'slash', 'strike', 'eviscerate', 'eviserate', 'impact']);
const STREAM_TYPES = new Set(['beam']);
const UNCOUNTED_TYPES = new Set(['fire', 'corrosive', 'splash', 'web']);
export const ARMOR_RATINGS = [50, 100, 150];
// "400 Blast", "400 Fire Blast Damage", "350 Shockwave Damage", "15 Web" -> { value, type }.
const blast = value => { const m = /(\d[\d,]*)\s*(?:Fire\s+)?(Blast|Shockwave|Web)\b/i.exec(String(value ?? '')); return m ? { value: Number(m[1].replace(/,/g, '')), type: m[2].toLowerCase() === 'web' ? 'web' : null } : null; };
// The direct damage values of a box: plain "N Type Damage", "N Impact", "N Beam DPS"; pellets and arcs
// ("10/100 Ballistic Damage (1x Pellet/ 10x Pellets)") as the whole volley.
function directValues(value) {
  const text = String(value ?? '');
  const volley = /(\d[\d,]*)\s*\/\s*(\d[\d,]*)\s*([A-Za-z]+)\s*Damage/.exec(text);
  if (volley) { const count = /(\d+)x\s*(Pellets|Arcs)/i.exec(text); return { values: [{ value: Number(volley[2].replace(/,/g, '')), type: volley[3].toLowerCase() }], pellets: count ? { count: Number(count[1]), arc: /arc/i.test(count[2]) } : null }; }
  const values = [...damages(text), ...[...text.matchAll(/(\d[\d,]*)\s*Impact/g)].map(m => ({ value: Number(m[1].replace(/,/g, '')), type: 'impact' })),
    ...[...text.matchAll(/(\d[\d,]*)\s*Beam DPS/g)].map(m => ({ value: Number(m[1].replace(/,/g, '')), type: 'beam' }))].filter(item => item.value > 0);
  return { values, pellets: null };
}
// A stagger or push field as its values (user request 2026-12-07): "40 ({{damage|stagger|Ragdolls|notext}})" -> [{ value: 40 }],
// "35 (Warhead), 30 (Blast) <br> (...)" -> [{ value: 35, part: 'Warhead' }, { value: 30, part: 'Blast' }]. The wiki's own
// ragdoll notes are dropped (the site judges ragdolls by the stagger value); a part that names every hit (Both, All,
// Impact + Blast) is no part. "N/A" or nothing -> null.
const WHOLE = /^(both|all|both impact and aoe|impact \+ blast)$/i;
export function forces(value) {
  const text = String(value ?? '').replace(/\{\{[^{}]*\}\}/g, '').replace(/\([^()]*ragdoll[^()]*\)/gi, '').replace(/\((?:both|all)\s*\(\s*\)?\)?/gi, '');
  const found = text.split(/<br\s*\/?>|,|\.\s/i).map(piece => /^\s*(\d+)\s*(?:\(([^()]*)\))?/.exec(piece)).filter(Boolean)
    .map(m => ({ value: Number(m[1]), part: m[2]?.trim() || null }));
  if (!found.length) return null;
  return found.map(item => (item.part && !WHOLE.test(item.part) ? item : { value: item.value }));
}
const counts = (ratings, perHit) => Object.fromEntries(ARMOR_RATINGS.map(rating => [rating, Math.ceil(ratings.health / (perHit * ratings.chest * ratings.factors[rating]) - 1e-9)]));
const seconds = (ratings, perSecond) => Object.fromEntries(ARMOR_RATINGS.map(rating => [rating, Math.ceil(ratings.health / (perSecond * ratings.chest * ratings.factors[rating]) * 10 - 1e-9) / 10]));

/**
 * One loadout box as the enemy view shows it. `hits` is the torso hits a Helldiver takes before dying,
 * per armor rating (user decision 2026-12-07 for the attacks that are not one plain hit):
 * - one plain hit: its damage (no `hitsKind`);
 * - an explosion, pellets or arcs, or several values: an exact direct hit at its most, the strongest
 *   direct value plus the explosion at its center, of which a Helldiver takes half (`hitsKind: 'max'`);
 * - beams: the seconds in the beam (`hitsKind: 'seconds'`, one decimal, rounded up);
 * - fire, acid, splash and webs with no explosion: no count (`hits` null), the wiki's number being per
 *   something unconfirmed.
 * Enemy AP against Helldiver armor is left out: the wiki gives no rule for it.
 */
export function enemyAttack(box, ratings) {
  const en = String(box.title).replace(/<br\s*\/?>/gi, ' ').replace(/\s+/g, ' ').trim();
  const { values, pellets } = directValues(box.damage);
  const strongest = values.reduce((best, item) => (!best || item.value > best.value ? item : best), null);
  const several = values.length > 1;
  const aoe = blast(box.aoe_damage);
  const explosion = aoe?.value || null;
  const kind = !strongest && !explosion ? null
    : !explosion && !several && !pellets && HIT_TYPES.has(strongest.type) ? 'hit'
    : !explosion && !several && !pellets && STREAM_TYPES.has(strongest.type) ? 'seconds'
    : !explosion && !several && !pellets && UNCOUNTED_TYPES.has(strongest.type) ? 'uncounted' : 'max';
  const hits = kind === 'hit' ? counts(ratings, strongest.value)
    : kind === 'seconds' ? seconds(ratings, strongest.value)
    : kind === 'max' ? counts(ratings, (strongest?.value ?? 0) + (explosion ?? 0) * ratings.explosion) : null;
  return {
    en, damage: strongest?.value ?? null, damageType: strongest?.type ?? (aoe?.type ?? null), ap: strongest ? directAp(box.ap) : null,
    ...(several ? { damageMin: Math.min(...values.map(item => item.value)) } : {}), ...(pellets ? { pellets } : {}),
    explosion, explosionAp: explosion ? directAp(box.aoe_ap) : null, hits,
    ...(kind === 'max' || kind === 'seconds' ? { hitsKind: kind } : {}), ...(kind ? {} : { noDamage: true }),
    stagger: forces(box.stagger), push: forces(box.push),
  };
}
