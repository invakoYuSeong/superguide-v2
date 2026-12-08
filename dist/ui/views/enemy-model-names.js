// The model tabs of an enemy's pictures and 3D model (user requests 2026-12-08): what changes between the models,
// else 'Type n'. Shared by the large pictures (enemy.js) and the parts' 3D models (enemy-extra.js).
import { L } from '../../core/i18n.js';

const BASE = L('기본', 'Normal');
const NAMES = {
  stalker: [BASE, L('은신', 'Cloaked')], watcher: [BASE, L('탐지', 'Spotted you')],
  agitator: [BASE, L('헬멧 파괴', 'Helmet destroyed')], crusher: [BASE, L('헬멧 파괴', 'Helmet destroyed')],
  overseer: [BASE, L('방패', 'Shield up')], harvester: [BASE, L('보호막', 'Shielded')],
  veracitor: [BASE, L('보호막 파괴', 'Shield destroyed')], gatekeeper: [BASE, L('보호막 파괴', 'Shield destroyed')],
  'warp-ship': [BASE, L('보호막', 'Shielded')], wretch: [BASE, L('공격', 'Attacking')], impaler: [BASE, L('공격', 'Attacking')],
  // Armored from difficulty 6, plain below (user request 2026-12-08).
  'bile-spewer-armored': [L('난이도 6 이상', 'Difficulty 6+'), L('난이도 1~5', 'Difficulty 1-5')],
};
export const modelTabName = (enemyId, i) => NAMES[enemyId]?.[i] ?? L(`타입 ${i + 1}`, `Type ${i + 1}`);
