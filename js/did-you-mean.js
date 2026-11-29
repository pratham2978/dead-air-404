import { REAL_STATIONS } from './stations.js';
import { extractPathSegments, normalizePath } from './generator.js';
import { sanitizeWords } from './filter.js';

export function levenshtein(a, b) {
  const s = String(a);
  const t = String(b);
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;

  const prev = new Array(t.length + 1);
  const curr = new Array(t.length + 1);

  for (let j = 0; j <= t.length; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= s.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= t.length; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost,
      );
    }
    for (let j = 0; j <= t.length; j += 1) {
      prev[j] = curr[j];
    }
  }

  return prev[t.length];
}

export function suggestRealStations(rawPath, stations = REAL_STATIONS, limit = 3) {
  const normalized = normalizePath(rawPath);
  const rawSegments = extractPathSegments(normalized);
  const safeSegments = rawSegments.length ? sanitizeWords(rawSegments) : [];

  const scored = stations.map((station, index) => {
    let bestScore = 0;
    const candidateTokens = new Set([
      ...station.tokens,
      station.id.toLowerCase(),
      ...station.path.replace(/\.html$/, '').split('/').filter(Boolean),
    ]);

    for (const seg of safeSegments) {
      if (!seg) continue;
      for (const tok of candidateTokens) {
        if (seg === tok) {
          bestScore = Math.max(bestScore, 100);
        } else if (tok.startsWith(seg) || seg.startsWith(tok)) {
          bestScore = Math.max(bestScore, 75);
        } else if (tok.includes(seg) || seg.includes(tok)) {
          bestScore = Math.max(bestScore, 55);
        } else {
          const dist = levenshtein(seg, tok);
          const maxLen = Math.max(seg.length, tok.length);
          const sim = Math.max(0, 1 - dist / maxLen);
          if (sim >= 0.45) {
            bestScore = Math.max(bestScore, Math.round(sim * 60));
          }
        }
      }
    }

    // Prefer Station Index (index 0) slightly on ties so visitors always have a clear primary route
    return {
      station,
      score: bestScore,
      tieOrder: index,
    };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.tieOrder - b.tieOrder;
  });

  return scored.slice(0, Math.max(1, Math.min(3, limit))).map((entry) => ({
    ...entry.station,
    matchScore: entry.score,
  }));
}
