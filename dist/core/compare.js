import { stratagemById, isCarried } from './catalog.js';
import { personalWeapons } from '../data/personal-weapons.js';
import { personalProfiles, personalUnsupported } from './personal-combat.js';
import { weaponProfiles, unsupportedWeapons } from '../data/support-profiles.js';
import { solveMatchup, withHitAssumption, isFatal, spearCannotLock, NO_LOCK } from './combat.js';
import { solveAccumulation, noFatalPart } from './accumulate.js';
import { assumptionSummary } from './explain.js';
import { reachAt, reachText } from './reach.js';
import { L } from './i18n.js';

const personalById = new Map(personalWeapons.map(weapon => [weapon.id, weapon]));
const own = (object, id) => Object.hasOwn(object, id) ? object[id] : null;
export function resolveAttack(weaponId) {
  const weapon = personalById.get(weaponId) || stratagemById.get(weaponId) || null;
  const kind = personalById.has(weaponId) ? 'personal' : weapon ? 'support' : null;
  const profile = kind === 'personal' ? own(personalProfiles, weaponId) : isCarried(weapon) ? own(weaponProfiles, weaponId) : null;
  const unsupported = profile ? null : kind === 'personal' ? own(personalUnsupported, weaponId)
    : own(unsupportedWeapons, weaponId) || (weapon ? L('지원 무기 외 스트라타젬은 전투 계산 대상이 아닙니다.', 'Only support weapon stratagems are combat-calculated.') : L('알 수 없는 무기 ID입니다.', 'Unknown weapon ID.'));
  return { weapon, kind, profile, unsupported };
}

// Immutable source objects identify the cache. Per-profile option caches are
// bounded so arbitrary user hit-count inputs cannot grow memory indefinitely.
const cache = new WeakMap();
// A deep copy of plain data (objects, arrays, primitives), faster than structuredClone. Nothing inside a
// cached result may be shared with a caller, however deep (route.stages[].part, row.target, events, notes).
function deepClone(value) {
  if (Array.isArray(value)) return value.map(deepClone);
  if (value && typeof value === 'object') {
    const copy = {};
    for (const key of Object.keys(value)) copy[key] = deepClone(value[key]);
    return copy;
  }
  return value;
}
function cloneMatchup(cached) {
  const rows = cached.rows.map(deepClone);
  // best is one of the rows; keep that identity in the copy like structuredClone did.
  const best = cached.bestIndex >= 0 ? rows[cached.bestIndex] : cached.best ? deepClone(cached.best) : null;
  return { mode: deepClone(cached.mode), rows, best, accumulation: deepClone(cached.accumulation) };
}
function matchup(enemy, rawMode, options, readonly = false) {
  let modes = cache.get(enemy);
  if (!modes) cache.set(enemy, modes = new WeakMap());
  let values = modes.get(rawMode);
  if (!values) modes.set(rawMode, values = new Map());
  const assume = options.assume || {};
  // Keep mode-specific delivery defaults distinct from explicit user overrides.
  // distance: shooting range in metres for projectile falloff (0 = full damage).
  const distance = options.distance > 0 ? options.distance : 0;
  // fireMult and ignition: the enemy's wiki fire damage multiplier and ignition threshold, for a held beam or
  // flame stream (combat.js solveStream).
  const fireMult = Number.isFinite(options.fireMult) ? options.fireMult : null;
  const ignition = Number.isFinite(options.ignition?.value) ? { value: options.ignition.value, estimated: Boolean(options.ignition.estimated) } : null;
  // A per-part count function (position count) caches under its own key (blastPartsKey).
  // A fixed count (1 replays one piece per blast) or none (the game's part positions, combat.js positionPieces);
  // blastRoutes false leaves out the blast routes (the checks' one-part-at-a-time cases).
  const blastParts = typeof options.blastParts === 'function' ? options.blastParts : Number.isInteger(options.blastParts) && options.blastParts > 0 ? options.blastParts : null;
  const blastRoutes = options.blastRoutes !== false;
  const blastKey = typeof blastParts === 'function' ? options.blastPartsKey ?? 'fn' : blastParts;
  // The several-parts-in-turn fallback only where no part is fatal, as the enemy view offers it (the loadout check too,
  // user decision 2026-12-22); accumulation false switches it off altogether.
  const accumulation = options.accumulation !== false && noFatalPart(enemy);
  const key = JSON.stringify([options.shieldCleared === true, distance, fireMult, ignition, blastKey, blastRoutes, accumulation, assume.hitCount ?? '',
    assume.primaryHit === undefined ? rawMode.hitCondition?.defaultPrimaryHit ?? 'blast' : assume.primaryHit,
    assume.bombletDirect === undefined ? rawMode.hitCondition?.defaultBombletDirect ?? false : assume.bombletDirect]);
  let cached = values.get(key);
  if (!cached) {
    if (values.size >= 64) values.delete(values.keys().next().value);
    const mode = withHitAssumption(rawMode, assume);
    const combatOptions = { shieldCleared: options.shieldCleared === true, distance, fireMult, ignition, ...(blastParts != null && { blastParts }), ...(!blastRoutes && { blastRoutes: false }) };
    const single = solveMatchup(enemy, mode, combatOptions);
    const accumulated = single.best || !accumulation ? null : solveAccumulation(enemy, mode, combatOptions);
    // A synthetic target distinguishes a sequence from any single hitbox.
    const sequence = accumulated ? { ...accumulated,
      target: { id: 'accumulation', name: L('여러 부위 순차 타격', 'Several parts in turn') }, stages: [],
      via: 'main', conditional: false } : null;
    cached = { mode, ...single, bestIndex: single.best ? single.rows.indexOf(single.best) : -1, accumulation: sequence };
    values.set(key, cached);
  }
  // Cached route objects must not be mutable through a caller's previous result.
  return readonly ? cached : cloneMatchup(cached);
}

/** Returns { entries, parts }. hits counts firing events, not pellets/fragments.
 * magazinesNeeded = ceil(hits / floor(magazine / ammoPerShot)); a multi-barrel
 * event consumes all its loaded barrels even when fewer pellets are assumed hit.
 * Null magazine (including heat weapons and throwables) stays null.
 * assume may be a shared assumption or a map keyed by "weaponId:modeId".
 */
export function compareAttacks(enemy, entries = [], options = {}) {
  options ||= {};
  const readonly = options._readonly === true;
  const parts = readonly ? null : (enemy?.parts || []).map(part => ({ id: part.id, name: part.name, conditional: Boolean(part.prerequisite) }));
  const results = entries.map(entry => {
    const { weaponId, modeId } = entry;
    // options.resolve: the loadout check's resolver, which also knows the non-support stratagems (core/loadout.js).
    const resolved = (options.resolve || resolveAttack)(weaponId);
    const rawMode = modeId ? resolved.profile?.modes.find(mode => mode.id === modeId) : resolved.profile?.modes[0];
    const base = {
      ...resolved, weaponId, modeId: rawMode?.id ?? modeId ?? null,
      // A personal weapon keeps its own English name: its Korean name can
      // also name an enemy (스토커 is both the Stoker and the Stalker).
      weaponLabel: (resolved.kind === 'personal' ? L(resolved.weapon.name || resolved.weapon.en, resolved.weapon.en || resolved.weapon.name) : resolved.weapon?.name || resolved.weapon?.en) || weaponId,
      modeLabel: rawMode?.name || null, mode: rawMode || null,
      status: 'unsupported', reason: resolved.unsupported || rawMode?.unsupported || null,
      route: null, best: null, rows: [], hits: null, outcome: null, part: null,
      accumulated: false, steps: [], summary: null,
      conditional: false, assumption: null, lowerBound: false, shieldCleared: options.shieldCleared === true,
      defaulted: false, defaultAssumed: null, fragmentsExcluded: false, allPelletsAssumed: false,
      shieldAssumed: Boolean(enemy?.shield && options.shieldCleared), verified: false, oneShot: false, magazinesNeeded: null,
    };
    if (!rawMode || rawMode.unsupported || !resolved.profile) return { ...base, reason: base.reason || L('선택한 발사 모드를 찾을 수 없습니다.', 'The selected firing mode was not found.') };
    if (!enemy?.parts?.length || !enemy.main) return { ...base, reason: L('적의 부위·본체 수치가 없어 계산하지 못합니다.', 'No part or main values for this enemy, so it cannot be calculated.') };
    if (options.partId && !(enemy.parts || []).some(part => part.id === options.partId)) return { ...base, status: 'none', reason: L('선택한 부위를 찾을 수 없습니다.', 'The selected part was not found.') };
    const reach = reachAt(weaponId, rawMode, options.distance);
    if (!reach.ok) return { ...base, status: 'far', reason: reachText(reach) };
    if (spearCannotLock(enemy, rawMode)) return { ...base, reason: NO_LOCK };
    const requested = options.assume?.[`${weaponId}:${rawMode.id}`] || options.assume || {};
    const defaulted = (requested.hitCount == null || requested.hitCount === '') && Number.isFinite(rawMode.hitCondition?.default);
    const assume = defaulted ? { ...requested, hitCount: rawMode.hitCondition.default } : requested;
    const result = matchup(enemy, rawMode, { ...options, assume }, readonly);
    const best = result.best || result.accumulation;
    const route = options.partId ? result.rows.find(row => row.target.id === options.partId) : best;
    // Zero fragments removes an unverified damage component. It is not a
    // positive hit-count assumption and can be a verified conservative route.
    // Keep the underlying count=0 object so the UI can explain the exclusion.
    const fragmentsExcluded = !defaulted && rawMode.hitCondition?.kind === 'shrapnel' && result.mode.assumption?.count === 0;
    // A configured default is accepted whether selected automatically or by
    // an explicit count. It remains an assumption, never measured accuracy.
    const condition = rawMode.hitCondition;
    const defaultAssumed = condition && Number.isFinite(condition.default) && result.mode.assumption?.count === condition.default
      ? { kind: condition.kind, count: condition.default, max: condition.max, pct: condition.defaultPct } : null;
    // Full pellet hits are an explicit product default, not a guarantee of
    // real-world accuracy. Carry the flag even when max was selected manually.
    const allPelletsAssumed = rawMode.hitCondition?.kind === 'pellets'
      && rawMode.hitCondition.default === rawMode.hitCondition.max
      && result.mode.assumption?.count === rawMode.hitCondition.max;
    const needsAssumption = Boolean(rawMode.hitCondition) && !fragmentsExcluded && !defaultAssumed;
    const status = needsAssumption ? 'assume' : route?.hits != null ? 'route' : 'none';
    const reason = needsAssumption ? result.mode.assumption ? L('선택한 명중 수 가정에 따른 결과입니다.', 'Result for the chosen hit assumption.') : L('부위에 맞는 탄체·펠릿·파편 수를 먼저 선택하세요.', 'First pick how many projectiles, pellets or fragments hit the part.')
      : route?.reason ? route.detail || L('부위 조건 또는 일부 수치가 미확인입니다.', 'A part condition or some values are unverified.')
        : !route ? result.rows.find(row => row.detail)?.detail || L('확인된 처치 경로가 없습니다.', 'No verified kill route.')
          : route.accumulated ? route.summary
          : fragmentsExcluded ? L(`파편 피해를 제외한 ${rawMode.delivery === 'explosive' ? '폭발' : '직격·폭발'}만으로 계산합니다.`, `Calculated from the ${rawMode.delivery === 'explosive' ? 'explosion' : 'impact and explosion'} only, without shrapnel damage.`)
            : defaultAssumed ? assumptionSummary(result.mode) : null;
    const magazine = Object.hasOwn(rawMode, 'magazine') ? rawMode.magazine : resolved.weapon?.magazine;
    const shotsPerMagazine = Number.isFinite(magazine) && magazine > 0 ? Math.floor(magazine / (rawMode.ammoPerShot || 1)) : null;
    const verified = Boolean(route && isFatal(route) && !route.lowerBound && !needsAssumption);
    return {
      ...base, mode: result.mode, status, reason, reasonCode: route?.reason || null,
      route: route || null, best, rows: result.rows,
      accumulated: Boolean(route?.accumulated), steps: route?.steps || [], summary: route?.summary || null,
      hits: route?.hits ?? null, outcome: route?.outcome ?? null, part: route?.target ?? null,
      conditional: Boolean(route?.conditional), assumption: result.mode.assumption || null, lowerBound: Boolean(route?.lowerBound),
      defaulted, defaultAssumed, fragmentsExcluded, allPelletsAssumed,
      // A held stream counts seconds, never shots.
      verified, oneShot: verified && route.hits === 1 && !rawMode.stream,
      magazinesNeeded: route?.hits != null && shotsPerMagazine > 0 ? Math.ceil(route.hits / shotsPerMagazine) : null,
    };
  });
  return { entries: results, parts };
}
