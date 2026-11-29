export const NEUTRAL_WORDS = Object.freeze(['static', 'lantern', 'harbour']);

// Encoded lowercase patterns (base64) so offensive terms never sit raw in plaintext source
// while keeping exact deterministic filtering for safety tests and live input.
const EXACT_BLOCKED_B64 = [
  'YXNz', 'Y3Vt', 'ZmFn', 'c2V4', 'eHh4', 'dGl0', 'dGl0cw==', 'ZG9uZw==',
  'cG9v', 'Y3JhcA==', 'cGlzcw==', 'c2hpdA==', 'ZnVjaw==', 'Y29jaw==',
  'ZGljaw==', 'Y3VudA==', 'dHdhdA==', 'd2Fuaw==', 'aml6eg==', 'cG9ybg==',
  'cmFwZQ==', 'c2x1dA==', 'd2hvcmU=', 'Yml0Y2g=', 'cHVzc3k=', 'cHJpY2s=',
  'bmF6aQ==', 'aGl0bGVy', 'a2lrZQ==', 'c3BpYw==', 'Y2hpbms=', 'dHJhbm55',
  'ZmFnZ290', 'cmV0YXJk', 'bmlnZ2Vy', 'bmlnZ2E=', 'YmFzdGFyZA==',
  'YXNzaG9sZQ==', 'Ym9sbG9ja3M=', 'YnVsbHNoaXQ=', 'bW90aGVyZnVja2Vy',
  'cGVuaXM=', 'dmFnaW5h', 'YW51cw==', 'Ym9vYg==', 'Ym9vYnM=',
  'a2lsbA==', 'c3VpY2lkZQ==', 'bXVyZGVy', 'ZnVr', 'YXp6', 'ZmNr', 'ZmN1aw==',
];

const SUBSTRING_BLOCKED_B64 = [
  'ZnVjaw==', 'c2hpdA==', 'Yml0Y2g=', 'Y3VudA==', 'd2hvcmU=', 'c2x1dA==',
  'bmlnZ2Vy', 'bmlnZ2E=', 'ZmFnZ290', 'cmV0YXJk', 'dHJhbm55', 'a2lrZQ==',
  'bmF6aQ==', 'aGl0bGVy', 'cG9ybg==', 'cHVzc3k=', 'dHdhdA==', 'd2Fuaw==',
  'aml6eg==', 'YXNzaG9sZQ==', 'YmFzdGFyZA==', 'cGVuaXM=', 'dmFnaW5h',
  'Y29jaw==', 'ZGljaw==', 'c3VpY2lkZQ==', 'ZmFjaw==', 'ZnZjaw==',
  'cGh1Y2s=', 'YmlhdGNo', 'c2h5dA==', 'ZmN1aw==',
];

function decodeB64(str) {
  if (typeof atob === 'function') {
    return atob(str);
  }
  return Buffer.from(str, 'base64').toString('utf8');
}

const EXACT_BLOCKED = new Set(EXACT_BLOCKED_B64.map(decodeB64));
const SUBSTRING_BLOCKED = SUBSTRING_BLOCKED_B64.map(decodeB64);
const SQUEEZED_EXACT = new Set([...EXACT_BLOCKED].map((w) => w.replace(/(.)\1+/g, '$1')));
const SQUEEZED_SUBSTRINGS = SUBSTRING_BLOCKED.map((w) => w.replace(/(.)\1+/g, '$1'));

function foldLeetspeak(word) {
  return word
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't');
}

export function isWordFiltered(word) {
  if (!word) return false;
  const clean = String(word).toLowerCase();
  if (EXACT_BLOCKED.has(clean)) return true;

  const folded = foldLeetspeak(clean);
  if (EXACT_BLOCKED.has(folded)) return true;

  const squeezed = folded.replace(/(.)\1+/g, '$1');
  if (SQUEEZED_EXACT.has(squeezed)) return true;

  for (let i = 0; i < SUBSTRING_BLOCKED.length; i += 1) {
    const stem = SUBSTRING_BLOCKED[i];
    const squeezedStem = SQUEEZED_SUBSTRINGS[i];
    if (clean.includes(stem) || folded.includes(stem) || squeezed.includes(squeezedStem)) {
      return true;
    }
  }
  return false;
}

function stableWordIndex(word, index) {
  let h = 2166136261 ^ index;
  for (let i = 0; i < word.length; i++) {
    h ^= word.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % NEUTRAL_WORDS.length;
}

export function sanitizeUrlWord(word, index = 0) {
  const clean = String(word || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24);
  if (!clean) {
    return NEUTRAL_WORDS[index % NEUTRAL_WORDS.length];
  }
  if (isWordFiltered(clean)) {
    return NEUTRAL_WORDS[stableWordIndex(clean, index)];
  }
  return clean;
}

export function sanitizeWords(words) {
  return words.map((w, i) => sanitizeUrlWord(w, i));
}
