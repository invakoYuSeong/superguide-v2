// Fire damage multipliers measured in the game where the wiki infobox gives none (user decision 2026-12-02): the HD2
// analysis project's live test range runs (game build 25480438, a test copy; burn ticks that took only main health,
// main health taken / event damage, two runs each, the same with any flame source). 0: burn events came but did no
// damage. The wiki value always wins once the infobox has one (build-enemy-pages.mjs).
export const MEASURED_FIRE = {
  'rupture-spewer': 1, overseer: 1, 'elevated-overseer': 1, watcher: 1, obtruder: 1, stingray: 1, gunship: 1,
  'aa-emplacement': 1, 'bunker-turret': 1, leviathan: 0,
};
