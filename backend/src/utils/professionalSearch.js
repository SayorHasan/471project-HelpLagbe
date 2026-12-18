// Local fuzzy search: no external API or extra package is required.
export function searchWords(text = "") {
  return String(text).normalize("NFKD").toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .match(/[\p{L}\p{N}\p{M}]+/gu) || [];
}

// Levenshtein distance: the number of insertions, deletions or substitutions
// needed to turn one word into another.
export function editDistance(a, b) {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);

  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    previous = current;
  }
  return previous[b.length];
}

function wordScore(query, word) {
  if (query === word) return 4;
  if (word.startsWith(query)) return 3;
  if (word.includes(query)) return 2;
  // Short words must match directly: fuzzy matching them is too broad.
  if (query.length < 4) return 0;

  const limit = query.length >= 7 ? 2 : 1;
  const shortest = Math.max(1, query.length - limit);
  const longest = Math.min(word.length, query.length + limit);

  // Compare with a prefix as well as a complete word so misspelled partial
  // searches (e.g. "elctric" and "electro") match "Electrical".
  for (let length = shortest; length <= longest; length++) {
    if (editDistance(query, word.slice(0, length)) <= limit) return 1;
  }
  return 0;
}

export function professionalSearchScore(provider, terms) {
  if (!terms.length) return 0;
  const values = [
    provider.name,
    ...(provider.skills || []),
    ...(provider.serviceCategories || []),
    ...(provider.serviceAreas || []),
  ];
  const words = [...new Set(values.flatMap((value) => searchWords(value || "")))];
  let total = 0;

  // Every entered word must match, but can match a different profile field.
  for (const term of terms) {
    const score = words.reduce((best, word) => Math.max(best, wordScore(term, word)), 0);
    if (!score) return 0;
    total += score;
  }
  return total;
}

export function rankProfessionals(providers, keyword) {
  if (!keyword?.trim()) return providers;
  const terms = searchWords(keyword);
  if (!terms.length) return [];
  return providers
    .map((provider) => ({ provider, score: professionalSearchScore(provider, terms) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ provider }) => provider);
}
