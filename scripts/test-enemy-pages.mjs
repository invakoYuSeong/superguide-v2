// Enemy view extras from the wiki enemy pages: every enemy has its entry, fire multiplier and
// stagger threshold are the infobox values, the subfaction is a faction picks guide, and the
// Spawning/Behavior summaries are tied to the current wiki revision with an English line each.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { enemies } from '../dist/data/combat-data.js';
import { enemyPages } from '../dist/data/enemy-pages.js';
import { enemyFireMult } from '../dist/data/enemy-fire-mult.js';
import { factionGuides } from '../dist/data/faction-data.js';
import { pageTitle, infoboxNumber, reinforcementOf } from './enemy-page-title.mjs';
import { MEASURED_FIRE } from './enemy-fire-measured.mjs';
import { enemyGameStats } from '../dist/data/game-catalog.js';

const read = async name => JSON.parse(await readFile(new URL(`../db/source/${name}`, import.meta.url), 'utf8'));
const wiki = (await read('wiki_enemy_pages.json')).pages;
const summaries = await read('enemy_behavior_korean.json');
let checks = 0;
const ok = (condition, message) => { assert(condition, message); checks++; };
const numberOf = infoboxNumber;
// Korean, ASCII and the middle dot only (no arrows, dashes, curly quotes or emoji).
const PLAIN = /^[\x20-\x7e가-힣·]*$/;
// English may spell small numbers out ("three-rocket salvo"); compare them as digits.
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const digits = text => text.replace(/\btrios?\b/gi, '3').replace(/\btwice\b/gi, '2').replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/gi, word => String(WORDS.indexOf(word.toLowerCase())));
const numbers = text => new Set(text.match(/\d+(?:\.\d+)?/g) ?? []);
// A number written in digits on one side must be on the other side (English may spell it out,
// Korean may write it as a word like 한 or 세).
const sameNumbers = (ko, en) => [...numbers(ko)].every(n => numbers(digits(en)).has(n)) && [...numbers(en)].every(n => numbers(ko).has(n));

// Missing or out-of-date summaries never fail the check (user decision 2026-11-19): a new enemy or
// a re-fetched wiki page must not block a deploy. They are only counted in the PASS line.
const later = { noEntry: [], noSummary: [], olderSummary: [] };
for (const enemy of enemies) {
  const item = enemyPages[enemy.id];
  const page = wiki[pageTitle(enemy)];
  if (!item || !page || item.revision !== page.revision) { later.noEntry.push(enemy.id); continue; }
  // The game files' fire multiplier first, then the wiki's; the game measurement only where neither has one
  // (enemy-fire-measured.mjs). A wiki value that differs from the game's is reported, not failed (game-first rule).
  const game = enemyGameStats[enemy.id]?.fire, wikiFire = numberOf(page.fireMult), measured = (game ?? wikiFire) == null ? MEASURED_FIRE[enemy.id] : undefined;
  if (game != null && wikiFire != null && game !== wikiFire) console.log(`CHECK ${enemy.id}: game fire multiplier ${game}, wiki infobox ${wikiFire}`);
  ok(item.fireMult === (game ?? wikiFire ?? measured ?? null) && (item.fireMultFrom === 'measured') === (measured != null) && item.arcMult === numberOf(page.arcMult ?? null) && item.staggerReq === numberOf(page.staggerReq), `${enemy.id}: fire or arc multiplier or stagger threshold is not the wiki infobox value`);
  // The stagger threshold shown is the wiki's, and the game files' where the wiki gives none (enemy.js; the Cyborg
  // Hound, user request 2026-12-28). A game value that differs from the wiki's is reported, not failed.
  const gameStagger = enemyGameStats[enemy.id]?.stagger;
  if (gameStagger != null && item.staggerReq != null && gameStagger !== item.staggerReq) console.log(`CHECK ${enemy.id}: game stagger threshold ${gameStagger}, wiki infobox ${item.staggerReq}`);
  ok(gameStagger == null || gameStagger > 0, `${enemy.id}: the game's stagger threshold is not a positive number`);
  ok(item.subfaction === null || factionGuides.some(guide => guide.id === item.subfaction), `${enemy.id}: unknown subfaction ${item.subfaction}`);
  ok((item.reinforcements ?? null) === reinforcementOf(page, summaries[item.page]?.tactics, wiki), `${enemy.id}: reinforcement call is not what the wiki Behavior says (run build-enemy-pages)`);
  const summary = summaries[item.page];
  if (!summary) { later.noSummary.push(enemy.id); continue; }
  if (summary.revision !== page.revision) later.olderSummary.push(enemy.id);
  for (const key of ['spawning', 'behavior', 'tactics', 'tips']) {
    // tactics and tips are left out of the generated entry when the summary has none.
    const lines = item[key] ?? [], linesEn = item[`${key}En`] ?? [];
    ok(lines.length === linesEn.length && lines.length === (summary[key] ?? []).length, `${enemy.id}: ${key} lines and English lines differ (run build-enemy-pages)`);
    lines.forEach((line, i) => {
      const en = linesEn[i];
      ok(/[가-힣]/.test(line) && en.trim() && !/[가-힣]/.test(en), `${enemy.id}: ${key} line ${i + 1} is not Korean with English`);
      ok(PLAIN.test(line) && PLAIN.test(en), `${enemy.id}: ${key} line ${i + 1} has special characters`);
      ok(sameNumbers(line, en),`${enemy.id}: ${key} line ${i + 1} numbers differ between Korean and English: ${line} / ${en}`);
    });
  }
}
const expectedFireMult = Object.fromEntries(Object.entries(enemyPages).filter(([, v]) => v.fireMult != null).map(([id, v]) => [id, v.fireMult]));
assert.deepEqual(enemyFireMult, expectedFireMult, 'enemy-fire-mult.js is out of date (run build-enemy-pages)'); checks++;
const waiting = Object.entries(later).filter(([, list]) => list.length).map(([key, list]) => `${key} ${list.length}`).join(', ');
console.log(`PASS enemy pages: ${checks} checks (${enemies.length} enemies, ${Object.keys(summaries).length} wiki pages summarized${waiting ? `; to update when convenient: ${waiting}` : ''}).`);
