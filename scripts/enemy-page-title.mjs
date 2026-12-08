// Wiki page title of an enemy on the enemy view (its `source` link, without the section anchor).
export const pageTitle = enemy => decodeURIComponent(enemy.source.split('/wiki/')[1].split('#')[0]).replaceAll('_', ' ');
// A wiki infobox value that is not a plain number ("1.5 (body)") counts as unverified, never an error.
export const infoboxNumber = value => value != null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
// How an enemy calls reinforcements, read from its wiki Behavior/Spawning text: Terminid pheromones that
// cause a Bug Breach, an Automaton flare that calls a Bot Drop, an Illuminate holographic flare that calls
// Warp Ships. null when the page says none of these (or says it cannot call reinforcements).
// tactics: the summary lines of its Tactical Information ({ ko, en }), for pages whose Behavior leaves it out.
// pages: every enemy page by title, for a page whose Behavior says it acts like another ('behaves identically to normal
// [[Scavenger]]'): that enemy's call (user request 2026-12-08: the Spore Burst Scavenger, Hunter and Warrior).
export function reinforcementOf(page, tactics = [], pages = {}) {
  const text = `${page?.behavior ?? ''}\n${page?.spawning ?? ''}`;
  if (/release a cloud of pheromones[^.]*Bug Breach/i.test(text)) return 'breach';
  if (/fire a flare to call in/i.test(text)) return 'dropship';
  if (/flares that call in \[\[Warp Ship/i.test(text)) return 'warp';
  // The Jet Brigade's Behavior only says 'almost the same as the normal one'; its Tactical Information names the flare
  // launcher that calls a Bot Drop (user request 2026-12-08).
  if (tactics.some(line => /flare launcher[^.]*call in a Bot Drop/i.test(line.en))) return 'dropship';
  const base = /behaves? identically to (?:the )?(?:normal|natural|regular)?\s*\[\[([^\]|#]+)/i.exec(page?.behavior ?? '')?.[1];
  if (base && pages[base] && pages[base] !== page) return reinforcementOf(pages[base], [], pages);
  return null;
}
