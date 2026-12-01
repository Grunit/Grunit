const MAX_CONTEXT_CHARS = 12000;
const MAX_RESULTS = 20;

function tokenize(text) {
  return String(text).toLowerCase().match(/[a-zа-яё0-9_$.-]+/giu) || [];
}

function scoreDocument(queryTokens, doc) {
  const pathTokens = tokenize(doc.path);
  const symbolTokens = tokenize((doc.symbols || []).join(" "));
  const contentTokens = tokenize(doc.content || "");
  let score = 0;
  for (const token of queryTokens) {
    if (pathTokens.includes(token)) score += 5;
    if (symbolTokens.includes(token)) score += 4;
    const occurrences = contentTokens.filter((candidate) => candidate === token).length;
    score += Math.min(occurrences, 6);
  }
  return score;
}

export function retrieveProjectContext(query, documents, options = {}) {
  if (typeof query !== "string" || !query.trim()) throw new Error("Query required");
  if (!Array.isArray(documents)) throw new Error("Documents must be an array");
  const maxResults = Math.min(MAX_RESULTS, Math.max(1, options.maxResults ?? 8));
  const maxChars = Math.min(MAX_CONTEXT_CHARS, Math.max(500, options.maxChars ?? 6000));
  const tokens = [...new Set(tokenize(query))];
  if (!tokens.length) return Object.freeze({ query, selected: Object.freeze([]), context: "", chars: 0 });
  const ranked = documents.map((doc) => {
    if (!doc || typeof doc.path !== "string" || typeof doc.content !== "string") throw new Error("Invalid document");
    return { path: doc.path, content: doc.content, symbols: doc.symbols || [], score: scoreDocument(tokens, doc) };
  }).filter((doc) => doc.score > 0).sort((a, b) => b.score - a.score || a.path.localeCompare(b.path)).slice(0, maxResults);
  const selected = [];
  let remaining = maxChars;
  for (const doc of ranked) {
    if (remaining <= 0) break;
    const header = `FILE: ${doc.path} (score ${doc.score})\\n`;
    const available = Math.max(0, remaining - header.length);
    if (!available) break;
    const snippet = doc.content.slice(0, available);
    selected.push(Object.freeze({ path: doc.path, score: doc.score, symbols: Object.freeze([...doc.symbols]), snippet }));
    remaining -= header.length + snippet.length;
  }
  const context = selected.map((doc) => `FILE: ${doc.path}\\n${doc.snippet}`).join("\\n\\n");
  return Object.freeze({ query, selected: Object.freeze(selected), context, chars: context.length });
}
