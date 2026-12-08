// The global search's slim data matches the data it is made from (run scripts/build-search-data.mjs when it does not).
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { searchDataSource, searchMoreSource } from './search-data.mjs';

const saved = await readFile(new URL('../dist/data/search-data.js', import.meta.url), 'utf8');
assert.ok(saved === searchDataSource(), 'dist/data/search-data.js is out of date (run node scripts/build-search-data.mjs)');
const savedMore = await readFile(new URL('../dist/data/search-more.js', import.meta.url), 'utf8');
assert.ok(savedMore === searchMoreSource(), 'dist/data/search-more.js is out of date (run node scripts/build-search-data.mjs)');
const { searchData } = await import('../dist/data/search-data.js');
console.log(`PASS search data: ${searchData.gear.length} weapons, ${searchData.armor.length} armor, ${searchData.warbondItems.length} warbond tiles, ${searchData.storeItems.length} superstore tiles.`);
