// A stratagem's way of closing a bug hole, for the stratagem details and the loadout check's chips (moved out of
// arsenal.js, user request 2026-12-08). The callers pass the demolition data, which arsenal.js loads lazily.
import { L } from '../core/i18n.js';

// Stratagems that pass the bug hole's inner route on paper but cannot be aimed into a hole: barrages that only
// land in one by chance (the community guide counts them as practically unable), sentries that pick their own
// targets, and mines that go off when an enemy steps on them (user decision 2026-11-20).
export const HOLE_CONDITIONS = {
  'orbital-gatling': L('폭발탄이 우연히 굴 안에 떨어질 때만 닫혀, 굴을 닫는 데는 사실상 쓰기 어렵습니다.', 'Closes a bug hole only when a shell happens to land inside, so it is practically unusable for closing holes.'),
  'orbital-napalm': L('폭발탄이 우연히 굴 안에 떨어질 때만 닫혀, 굴을 닫는 데는 사실상 쓰기 어렵습니다.', 'Closes a bug hole only when a shell happens to land inside, so it is practically unusable for closing holes.'),
  'eagle-strafing': L('폭발탄이 우연히 굴 안에 떨어질 때만 닫혀, 굴을 닫는 데는 사실상 쓰기 어렵습니다.', 'Closes a bug hole only when a shell happens to land inside, so it is practically unusable for closing holes.'),
  'autocannon-sentry': L('센트리가 굴 근처의 적을 쏘다가 탄이 굴 안에서 터질 때만 닫힙니다. 굴을 직접 겨누게 할 수 없습니다.', 'Closes a bug hole only when the sentry fires at an enemy by the hole and a round explodes inside; you cannot make it aim at the hole.'),
  'rocket-sentry': L('센트리가 굴 근처의 적을 쏘다가 탄이 굴 안에서 터질 때만 닫힙니다. 굴을 직접 겨누게 할 수 없습니다.', 'Closes a bug hole only when the sentry fires at an enemy by the hole and a round explodes inside; you cannot make it aim at the hole.'),
  'mortar-sentry': L('센트리가 굴 근처의 적을 쏘다가 탄이 굴 안에서 터질 때만 닫힙니다. 굴을 직접 겨누게 할 수 없습니다.', 'Closes a bug hole only when the sentry fires at an enemy by the hole and a round explodes inside; you cannot make it aim at the hole.'),
  'ems-mortar': L('센트리가 굴 근처의 적을 쏘다가 탄이 굴 안에서 터질 때만 닫힙니다. 굴을 직접 겨누게 할 수 없습니다.', 'Closes a bug hole only when the sentry fires at an enemy by the hole and a round explodes inside; you cannot make it aim at the hole.'),
  'gas-mortar': L('센트리가 굴 근처의 적을 쏘다가 탄이 굴 안에서 터질 때만 닫힙니다. 굴을 직접 겨누게 할 수 없습니다.', 'Closes a bug hole only when the sentry fires at an enemy by the hole and a round explodes inside; you cannot make it aim at the hole.'),
  'personnel-mines': L('굴 입구에 깔아 두고 적이 밟아 굴 안쪽에서 터질 때만 닫힙니다.', 'Closes a bug hole only when laid at its mouth and an enemy steps on one, exploding inside.'),
  'incendiary-mines': L('굴 입구에 깔아 두고 적이 밟아 굴 안쪽에서 터질 때만 닫힙니다.', 'Closes a bug hole only when laid at its mouth and an enemy steps on one, exploding inside.'),
  'gas-mines': L('굴 입구에 깔아 두고 적이 밟아 굴 안쪽에서 터질 때만 닫힙니다.', 'Closes a bug hole only when laid at its mouth and an enemy steps on one, exploding inside.'),
};
export const HOLE_TAGS = {
  outer: [L('굴 파괴', 'Closes bug holes'), L('철거력이 충분해 굴 밖에 맞혀도 버그 구멍이 닫힙니다.', 'Enough demolition force to close a bug hole even hitting outside it.')],
  inner: [L('굴 안쪽 파괴', 'Bug holes from inside'), L('폭발을 굴 안쪽에 넣어야 버그 구멍이 닫힙니다.', 'Closes a bug hole when the explosion goes inside it.')],
  conditional: [L('굴 안쪽 파괴 · 조건부', 'Bug holes from inside · conditional'), ''],
};
// The bug hole's two routes, as on the Demolition tab: outer (any hit of enough force) or inner (an explosion).
export function stratagemHoleTier(id, profiles, hole, solve) {
  const profile = profiles[id];
  if (!profile) return null;
  let outer = false, inner = false;
  // A vehicle's own death explosion (the Incinerator FRV's fuel tank) is not a way to close a hole.
  for (const mode of profile.modes.filter(item => !item.selfDestruct)) for (const result of solve(hole, profile, mode).routes) {
    if (!result.parts.some(part => part.verdict === 'pass')) continue;
    if (result.route.explosiveOnly) inner = true; else outer = true;
  }
  return outer ? 'outer' : inner ? (HOLE_CONDITIONS[id] ? 'conditional' : 'inner') : null;
}
