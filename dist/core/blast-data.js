// The blast data the matchup engine reads (data/blast-pieces.js: pieces a blast catches and blast-route kill counts,
// about 250 KB before compression), kept out of the engine's static imports so the first screen does not wait for it
// (user request 2026-11-30, after PR #19's lazy loading). The screens that solve matchups load it in parallel with
// their own module (ui/main.js, gear.js, method); every other screen fetches it in the background once the browser is
// idle. Until it arrives the engine counts one piece per blast and no blast routes. Node (the checks) loads it up
// front, so every script sees the same results.
export const blastData = { pieces: {}, kills: {}, ready: false };
let task = null;
export const loadBlastData = () => (task ||= import('../data/blast-pieces.js').then(module => {
  blastData.pieces = module.blastPieces;
  blastData.kills = module.blastKills;
  blastData.ready = true;
}, error => { task = null; throw error; }));
if (typeof window === 'undefined') await loadBlastData();
