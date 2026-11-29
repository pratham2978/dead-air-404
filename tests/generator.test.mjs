import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BROADCAST_TEMPLATES,
  OPERATORS,
  TOWNS,
  generateDeadStation,
  normalizePath,
} from '../js/generator.js';
import { REAL_STATIONS, MIN_STATION_SEPARATION_TENTHS } from '../js/stations.js';
import { NEUTRAL_WORDS, isWordFiltered } from '../js/filter.js';
import { suggestRealStations } from '../js/did-you-mean.js';
import { VECTOR_GLYPHS } from '../js/vector-font.js';
import {
  DOT_THRESHOLD_MS,
  LETTER_GAP_MS,
  WORD_GAP_MS,
  decodeMorseSequence,
} from '../js/morse.js';
import { TRANSLATIONS } from '../js/i18n.js';
import fs from 'node:fs';
import path from 'node:path';

test('content pool minimums are met', () => {
  assert.ok(OPERATORS.length >= 30, `expected >= 30 operators, got ${OPERATORS.length}`);
  assert.ok(TOWNS.length >= 30, `expected >= 30 towns, got ${TOWNS.length}`);
  assert.ok(
    BROADCAST_TEMPLATES.length >= 40,
    `expected >= 40 broadcast templates, got ${BROADCAST_TEMPLATES.length}`,
  );
  assert.equal(new Set(OPERATORS).size, OPERATORS.length, 'operator names must be unique');
  assert.equal(new Set(TOWNS).size, TOWNS.length, 'town names must be unique');
});

test('all broadcast templates generate 3 to 5 non-empty lines', () => {
  const ctx = {
    words: ['deep', 'lost', 'page'],
    callsign: 'KWRX-404',
    freq: '97.3',
    year: 1984,
    operator: 'MAREN HALVORSEN',
    opLast: 'HALVORSEN',
    town: 'ALDER HOLLOW, OR',
    townShort: 'ALDER HOLLOW',
    clock: '02:14',
    seedShort: 'A4F9',
    homeFreq: '88.1',
    guideFreq: '94.5',
    aboutFreq: '101.3',
  };
  for (let i = 0; i < BROADCAST_TEMPLATES.length; i += 1) {
    const lines = BROADCAST_TEMPLATES[i](ctx);
    assert.ok(
      lines.length >= 3 && lines.length <= 5,
      `template ${i} produced ${lines.length} lines`,
    );
    for (const line of lines) {
      assert.ok(typeof line === 'string' && line.trim().length > 0);
    }
  }
});

test('path normalization collapses variants into identical stations', () => {
  const variants = [
    '/Ghost',
    '/ghost/',
    '/ghost?x=1',
    '/ghost/?x=1#section',
    '//ghost///',
    '/%67host',
    '/Ｇｈｏｓｔ', // fullwidth via NFKC
  ];
  const baseline = generateDeadStation(variants[0]);
  for (const variant of variants) {
    assert.equal(normalizePath(variant), '/ghost');
    const st = generateDeadStation(variant);
    assert.deepEqual(st, baseline);
  }
});

test('different paths produce distinct stations and safe frequencies', () => {
  const seenCallsigns = new Set();
  for (let i = 0; i < 400; i += 1) {
    const station = generateDeadStation(`/lost/channel/${i}/signal`);
    assert.ok(station.freqTenths >= 876 && station.freqTenths <= 1079);
    for (const real of REAL_STATIONS) {
      const sep = Math.abs(station.freqTenths - real.freqTenths);
      assert.ok(
        sep >= MIN_STATION_SEPARATION_TENTHS,
        `dead station ${station.frequency} collided within 0.7 MHz of ${real.frequency}`,
      );
    }
    assert.ok(station.lines.length >= 3 && station.lines.length <= 5);
    seenCallsigns.add(station.callsign);
  }
  assert.ok(seenCallsigns.size > 350, 'callsigns should vary widely across distinct URLs');
});

test('profanity and offensive words are filtered to neutral pool', () => {
  const rudePaths = [
    '/fuck/ass',
    '/shitpost',
    '/f4ck/sh1t',
    '/fuuuuck/shiiiit',
    '/b111tch/fcuk',
    '/f\u0430ck',
    '/bitch/cunt/whore',
  ];
  for (const p of rudePaths) {
    const station = generateDeadStation(p);
    for (const word of station.pathWords) {
      assert.ok(
        NEUTRAL_WORDS.includes(word),
        `expected filtered word in neutral pool, got "${word}" for ${p}`,
      );
      assert.equal(isWordFiltered(word), false);
    }
    const joined = station.lines.join('\n').toLowerCase();
    for (const bad of ['fuck', 'shit', 'bitch', 'cunt', 'whore']) {
      assert.equal(joined.includes(bad), false, `broadcast leaked blocked word ${bad}`);
    }
  }

  const mixed = generateDeadStation('/fuck/lanterns');
  assert.ok(NEUTRAL_WORDS.includes(mixed.pathWords[0]));
  assert.equal(mixed.pathWords[1], 'lanterns');
});

test('hostile and weird paths never inject markup or break generation', () => {
  const hostilePaths = [
    '/<script>alert(1)</script>',
    '/%3Cimg%20onerror%3Dalert(1)%3E',
    '/"onmouseover="alert(1)//',
    `/${'a'.repeat(5000)}/${'b'.repeat(5000)}/${'c'.repeat(5000)}`,
    '/%ZZ/%E0%A4%A/broken',
    '/../../../etc/passwd',
    '/ghost\0\0/page',
    '/ghost/%00/page',
    '/👻/📻/🕯️',
    '/🔥/🌊',
    '/مرحبا/שלום/\u202Ertloverride',
    '///...---///',
  ];

  const emojiStations = [];
  for (const raw of hostilePaths) {
    const station = generateDeadStation(raw);
    assert.ok(station.callsign.length > 0);
    assert.ok(station.lines.length >= 3 && station.lines.length <= 5);
    assert.ok(station.pathWords.length >= 1 && station.pathWords.length <= 6);

    for (const w of station.pathWords) {
      assert.match(w, /^[a-z0-9]{1,24}$/, `unsafe word format: ${w}`);
    }

    const fullText = [
      station.callsign,
      station.operator,
      station.town,
      station.finalNote,
      ...station.lines,
    ].join('\n');

    assert.equal(/[<>`\0\u202E\u202D\u202A\u202B\u202C]/.test(fullText), false);
    if (raw === '/👻/📻/🕯️' || raw === '/🔥/🌊') {
      assert.deepEqual(station.pathWords, ['static']);
      emojiStations.push(station.seedId);
    }
  }

  assert.notEqual(emojiStations[0], emojiStations[1], 'distinct emoji fallback paths should yield distinct seeds');
});

test('did-you-mean ranks matching real routes cleanly', () => {
  const guideMatch = suggestRealStations('/guidd/morse');
  assert.equal(guideMatch[0].id, 'guide');
  assert.ok(guideMatch.length >= 1 && guideMatch.length <= 3);

  const aboutMatch = suggestRealStations('/readme');
  assert.equal(aboutMatch[0].id, 'about');

  const homeMatch = suggestRealStations('/hom');
  assert.equal(homeMatch[0].id, 'index');
});

test('all broadcast characters are covered by VECTOR_GLYPHS', () => {
  for (let i = 0; i < 60; i += 1) {
    const st = generateDeadStation(`/vector/check/${i}`);
    const texts = [
      st.callsign,
      st.town,
      ...st.lines,
      ...REAL_STATIONS.map((r) => r.defaultName.toUpperCase()),
      ...REAL_STATIONS.map((r) => r.callsign),
    ];
    for (const line of texts) {
      for (const ch of line) {
        assert.ok(
          Object.hasOwn(VECTOR_GLYPHS, ch),
          `missing vector glyph for character "${ch}" in "${line}"`,
        );
      }
    }
  }
});

test('no unsafe DOM sinks exist in client scripts', () => {
  const jsDir = path.resolve(process.cwd(), 'js');
  for (const file of fs.readdirSync(jsDir)) {
    if (!file.endsWith('.js')) continue;
    const src = fs.readFileSync(path.join(jsDir, file), 'utf8');
    assert.equal(/\b(innerHTML|outerHTML|insertAdjacentHTML|eval)\b/.test(src), false, `unsafe sink in ${file}`);
  }
});

test('morse decoder resolves HOME and SOS sequences and exact timing constants', () => {
  assert.equal(DOT_THRESHOLD_MS, 200);
  assert.equal(LETTER_GAP_MS, 600);
  assert.equal(WORD_GAP_MS, 1400);
  assert.equal(decodeMorseSequence('.... --- -- .'), 'HOME');
  assert.equal(decodeMorseSequence('... --- ...'), 'SOS');
  assert.equal(decodeMorseSequence('.... --- -- . / ... --- ...'), 'HOME SOS');
});

test('translations share identical keys across en, hi, mr', () => {
  const enKeys = Object.keys(TRANSLATIONS.en).sort();
  assert.deepEqual(Object.keys(TRANSLATIONS.hi).sort(), enKeys);
  assert.deepEqual(Object.keys(TRANSLATIONS.mr).sort(), enKeys);
});

test('determinism across repeated runs and low collision rate over 5,000 paths', () => {
  const seen = new Set();
  for (let i = 0; i < 5000; i += 1) {
    const p = `/sector-${i % 37}/relay-${i}/echo-${(i * 13) % 997}`;
    const a = generateDeadStation(p);
    const b = generateDeadStation(p);
    const c = generateDeadStation(p);
    assert.deepEqual(a, b);
    assert.deepEqual(b, c);
    seen.add(`${a.callsign}@${a.freqTenths}`);
  }
  const uniqueRate = seen.size / 5000;
  assert.ok(uniqueRate > 0.99, `expected >99% unique callsign@freq across 5000 paths, got ${(uniqueRate * 100).toFixed(2)}%`);
});

test('fuzz 10,000 random and hostile paths without throwing or leaking unsafe chars', () => {
  const hostilePayloads = [
    '<script>alert(1)</script>',
    '%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E',
    '../../../etc/passwd',
    '\0\0\0',
    '%E0%A4%A',
    '👻📻🕯️',
    'مرحبا/שלום/\u202E',
    'f4ck/fuuuuck/shiiiit/b111tch',
    'a'.repeat(5000),
    '/'.repeat(2000),
  ];

  const start = Date.now();
  for (let i = 0; i < 10000; i += 1) {
    const raw = i < hostilePayloads.length
      ? `/${hostilePayloads[i]}`
      : `/${hostilePayloads[i % hostilePayloads.length]}/${i}/${(i * 7919).toString(36)}`;
    const st = generateDeadStation(raw);

    assert.ok(st.freqTenths >= 876 && st.freqTenths <= 1079);
    for (const real of REAL_STATIONS) {
      assert.ok(Math.abs(st.freqTenths - real.freqTenths) >= MIN_STATION_SEPARATION_TENTHS);
    }

    for (const word of st.pathWords) {
      assert.match(word, /^[a-z0-9]{1,24}$/);
      assert.equal(isWordFiltered(word), false);
    }

    const displayJoined = [st.callsign, st.town, st.operator, ...st.lines].join('\n');
    assert.equal(/[<>&\0\u0001-\u0009\u000b-\u001f\u007f\u202E]/.test(displayJoined), false);
  }
  const elapsedMs = Date.now() - start;
  assert.ok(elapsedMs < 8000, `10k fuzz too slow: ${elapsedMs}ms`);
});
