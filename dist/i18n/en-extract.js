// Pure extractors turning each data module's Korean/English pairs into [ko, en] entries.
// Shared by en.js (full dictionary verified by scripts/test-i18n.mjs) and en-loader.js
// (per-view runtime loader so English visitors do not download every tab's data upfront).
export const pairsOf = list => list.filter(item => item?.name && item?.en).map(item => [item.name, item.en]);

export const fromWarbonds = warbonds => pairsOf([
  ...warbonds.flatMap(warbond => warbond.pages.flatMap(page => page.items)).filter(item => item.ko).map(item => ({ name: item.ko, en: item.name })),
  ...warbonds,
]);

export const fromArmor = (armors, armorPassives) => pairsOf([
  ...armors, ...armorPassives,
  ...armorPassives.flatMap(passive => passive.effects),
  ...armorPassives.flatMap(passive => passive.effects).filter(effect => effect.exact).map(effect => ({ name: effect.exact, en: effect.exactEn })),
  ...armorPassives.flatMap(passive => (passive.tips ?? []).map((line, i) => ({ name: line, en: passive.tipsEn[i] }))),
  ...armors.map(armor => armor.source),
]);

export const fromBoosters = boosters => pairsOf(
  boosters.flatMap(item => [item, { name: item.description, en: item.descriptionEn }, { name: item.detail, en: item.detailEn }, ...(item.tips ?? []).map((line, i) => ({ name: line, en: item.tipsEn[i] }))])
);

const titleCase = text => text === text.toUpperCase() ? text.toLowerCase().replace(/(^|[\s:(-])([a-z])/g, (_, gap, letter) => gap + letter.toUpperCase()) : text;
export const fromObjectives = structureObjectives => pairsOf(
  Object.values(structureObjectives).flat().map(item => ({ name: item.name, en: titleCase(item.en) }))
);

export const fromPlanets = ({ conditions, gloomLevels, specialEffects, operationModifiers, eventEffects, eventKinds, biomes, statusEffects, hazards }) => pairsOf(
  [...conditions, ...gloomLevels, ...specialEffects, ...operationModifiers, ...eventEffects].flatMap(item => [item, { name: item.description, en: item.descriptionEn }])
    .concat(specialEffects.flatMap(item => item.detail.map((line, i) => ({ name: line, en: item.detailEn[i] }))))
    .concat(eventKinds, eventKinds.flatMap(kind => kind.lines.map((line, i) => ({ name: line, en: kind.linesEn[i] }))))
    .concat([...conditions, ...operationModifiers].flatMap(item => [...(item.detail ?? []).map((line, i) => ({ name: line, en: item.detailEn[i] })), ...(item.tips ?? []).map((line, i) => ({ name: line, en: item.tipsEn[i] }))]))
    .concat(biomes.filter(biome => biome.archetypeName).map(biome => ({ name: biome.archetypeName, en: biome.archetype })), biomes)
    .concat(biomes.filter(biome => biome.description).map(biome => ({ name: biome.description, en: biome.descriptionEn })), biomes.flatMap(biome => biome.planets), biomes.flatMap(biome => biome.planets.map(planet => ({ name: planet.sector, en: planet.sectorEn }))))
    .concat(statusEffects.filter(item => item.name), statusEffects.flatMap(item => item.detail.map((line, i) => ({ name: line, en: item.detailEn[i] }))))
    .concat(hazards, hazards.flatMap(item => [...item.detail.map((line, i) => ({ name: line, en: item.detailEn[i] })), ...(item.tips ?? []).map((line, i) => ({ name: line, en: item.tipsEn[i] }))]))
);

export const fromEnemyPages = (enemyPages, difficultyNames) => pairsOf(
  Object.values(enemyPages).flatMap(item => [
    ...item.spawning.map((line, i) => ({ name: line, en: item.spawningEn[i] })),
    ...item.behavior.map((line, i) => ({ name: line, en: item.behaviorEn[i] })),
    ...(item.tactics ?? []).map((line, i) => ({ name: line, en: item.tacticsEn[i] })),
    ...(item.tips ?? []).map((line, i) => ({ name: line, en: item.tipsEn[i] })),
  ]).concat(difficultyNames)
);

export const fromSuperstore = superstorePages => pairsOf(
  superstorePages.flatMap(page => page.items).filter(item => item.ko).map(item => ({ name: item.ko, en: item.base }))
);

export const fromAttachments = attachmentParts => pairsOf(
  Object.values(attachmentParts).filter(part => part.ko).map(part => ({ name: part.ko, en: part.name }))
);

export const fromShipModules = shipModuleSections => pairsOf(
  shipModuleSections.flatMap(section => [section, ...section.modules.flatMap(module => [module, { name: module.effect, en: module.effectEn }])])
);

export const fromEnemyWeapons = enemyWeapons => pairsOf(
  Object.values(enemyWeapons).flatMap(item => item.attacks).map(attack => ({ name: attack.name, en: attack.en }))
);

export const fromVehicles = vehicleDurability => pairsOf(
  Object.values(vehicleDurability).flatMap(item => item.parts).map(part => ({ name: part.name, en: part.en }))
);
