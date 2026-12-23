// Korean-friendly fuzzy search.
// Players type names loosely, so a query matches when it is
//   - a prefix or substring of a name or alias,
//   - the initial consonants of a name ("ㄱㄷㅈㅁ" → 궤도 정밀 타격),
//   - the same characters in any order ("도밀타" → 궤도 정밀 타격),
//   - or a phrase in the code, summary or tags.
const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const JAMO = /^[ㄱ-ㅎ]+$/;

// NFKC folds full-width characters but also turns typed consonants (ㄱ, U+3131)
// into conjoining jamo (U+1100); map those back so initial search keeps working.
// A Korean keyboard joins two consonants typed in a row into one double final (ㄹ + ㅌ -> ㄾ), so 'ㅇㄹㅌ' arrives
// as 'ㅇㄾ'; split those back for initial search (user request 2026-11-26). ㄲ ㄸ ㅃ ㅆ ㅉ are initials and stay.
const SPLIT_FINALS = { ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ' };
const MAX_CACHE = 8000;
const normCache = new Map();
const initCache = new Map();
const cacheSet = (map, key, val) => {
  if (map.size >= MAX_CACHE) map.clear();
  map.set(key, val);
  return val;
};
export const normalize = value => {
  const raw = String(value ?? '');
  if (!raw) return '';
  if (raw.length <= 400) {
    const hit = normCache.get(raw);
    if (hit !== undefined) return hit;
  }
  const out = raw.replace(/[ㄳㄵㄶㄺㄻㄼㄽㄾㄿㅀㅄ]/g, char => SPLIT_FINALS[char]).normalize('NFKC').toLowerCase()
    .replace(/[ᄀ-ᄒ]/g, char => INITIALS[char.charCodeAt(0) - 0x1100])
    .replace(/[\s\-·"'()/]/g, '');
  return raw.length <= 400 ? cacheSet(normCache, raw, out) : out;
};
export const initials = value => {
  const n = normalize(value);
  if (!n) return '';
  if (n.length <= 400) {
    const hit = initCache.get(n);
    if (hit !== undefined) return hit;
  }
  let out = '';
  for (let i = 0; i < n.length; i++) {
    const code = n.charCodeAt(i) - 0xac00;
    out += code >= 0 && code < 11172 ? INITIALS[Math.floor(code / 588)] : n[i];
  }
  return n.length <= 400 ? cacheSet(initCache, n, out) : out;
};

// A query that names a collab keyword outright beats every other match, so those items list first.
const KEYWORD = 7;

/** Returns a scorer: 0 = no match, higher = better. keywords: collab game names (COLLAB_KEYWORDS). */
export function scorer(query) {
  const q = normalize(query);
  if (!q) return () => 1;
  const chars = [...new Set(q)];
  const jamo = JAMO.test(q);
  const multiHangul = /^[가-힣]{2,}$/.test(q);
  // Any-order matching is for scrambled Korean syllables; on digits and
  // Latin letters it only adds noise ("500" would match "M-105").
  const anyOrder = chars.length > 1 && /[가-힣]/.test(q);
  // The whole keyword, its full initials ('ㅇㅎㅁ' for 워해머) or a start of two or more Korean syllables ('워해').
  // One consonant names no keyword: 'ㄷ' alone is not 듄.
  const namesKeyword = word => {
    const n = normalize(word);
    return n === q || (jamo ? q.length > 1 && initials(word) === q : multiHangul && n.startsWith(q));
  };
  return ({ names, text = [], keywords = [] }) => {
    if (keywords.length && keywords.some(namesKeyword)) return KEYWORD;
    let best = 0;
    for (let i = 0; i < names.length; i++) {
      const name = names[i];
      if (!name) continue;
      const n = normalize(name);
      if (n.startsWith(q)) return 6;
      if (n.includes(q)) { if (best < 5) best = 5; }
      // Initials from the start of a name ('ㄷㄱ' for 둔기 충격 완화) rank above initials found mid-name.
      else if (jamo) {
        const ini = initials(name);
        if (ini.includes(q)) {
          const rank = ini.startsWith(q) ? 4.5 : 4;
          if (best < rank) best = rank;
        }
      } else if (anyOrder && best < 3 && chars.every(char => n.includes(char))) best = 3;
    }
    if (best) return best;
    // Part of a keyword ('해머', '40k') still finds the collab items, as a phrase would.
    let joined = '';
    for (let i = 0; i < text.length; i++) if (text[i]) joined += (joined ? ' ' : '') + text[i];
    for (let i = 0; i < keywords.length; i++) if (keywords[i]) joined += (joined ? ' ' : '') + keywords[i];
    return joined && normalize(joined).includes(q) ? 1 : 0;
  };
}

/** Filters and ranks; ties keep their original order. A query naming a collab game puts that collab's items
 *  first ('ㅇㅎㅁ': the Warhammer gear, then names with 위험물 in them). */
export function search(items, query, fields) {
  const score = scorer(query);
  return items.map((item, index) => ({ item, index, score: score(fields(item)) }))
    .filter(entry => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(entry => entry.item);
}

// Legendary warbonds made with another game: that game's name also finds the warbond and its weapons, stratagems and
// armor, in their own lists and in the search palette (the keywords field), keyed by warbond id (user decisions
// 2026-11-23; the palette lists the items too since 2026-12-23).
export const COLLAB_KEYWORDS = {
  'castellans-creed': ['워해머', '워해머 40K', 'Warhammer', 'Warhammer 40,000'],
  'righteous-revenants': ['킬존', 'Killzone'],
  'obedient-democracy-support-troopers': ['헤일로', 'Halo', 'ODST'],
  'desert-legionnaires': ['듄', 'Dune'],
};
export const collabKeywords = warbondId => COLLAB_KEYWORDS[warbondId] ?? [];
/** Whether a query names a collab game outright (the word, its full initials or its first syllables), as the scorer's KEYWORD. */
export function namesCollab(query) {
  const score = scorer(query);
  return !!normalize(query) && Object.values(COLLAB_KEYWORDS).some(keywords => score({ names: [], keywords }) === KEYWORD);
}

/** Searchable names of a primary, secondary or throwable: Korean, English with and without its code, the code, and aliases. */
export const personalNames = item => [item.name, item.en, item.en?.replace(/^\S+\s/, ''), item.code, ...(item.aliases || [])].filter(Boolean);

export const stratagemFields = item => ({ names: [item.name, item.en, ...(item.aliases || [])], text: [item.code, item.summary, ...(item.tags || []), ...(item.variants || []).map(variant => variant.name)] });
