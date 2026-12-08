// Writes dist/data/search-data.js, the global search's slim data (scripts/search-data.mjs).
// Usage: node scripts/build-search-data.mjs (after any change to the weapon, armor, warbond or superstore data)
import { writeFile } from 'node:fs/promises';
import { searchDataSource, searchMoreSource } from './search-data.mjs';

const text = searchDataSource();
await writeFile(new URL('../dist/data/search-data.js', import.meta.url), text, 'utf8');
console.log(`search-data.js: ${Math.round(text.length / 1024)} KB`);
const more = searchMoreSource();
await writeFile(new URL('../dist/data/search-more.js', import.meta.url), more, 'utf8');
console.log(`search-more.js: ${Math.round(Buffer.byteLength(more) / 1024)} KB`);
