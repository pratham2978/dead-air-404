import {
  BAND_MAX_TENTHS,
  BAND_MIN_TENTHS,
  MIN_STATION_SEPARATION_TENTHS,
  REAL_STATIONS,
} from './stations.js';
import { isWordFiltered, sanitizeWords } from './filter.js';

export const OPERATORS = Object.freeze([
  'MAREN HALVORSEN',
  'ARTHUR PENDELTON',
  'NADIA KOWALSKI',
  'HARLAN VANCE',
  'SORA TAKAHASHI',
  'CLARA VOSS',
  'DORIAN HALE',
  'ELEANOR MARSH',
  'TOMASZ ZIELINSKI',
  'RHEA CHATTERJEE',
  'GIDEON PIKE',
  'INES MOREAU',
  'CALEB MERCER',
  'LINNEA BERG',
  'OTIS REDFERN',
  'MIRIAM ALVEREZ',
  'JULIAN HOLLOWAY',
  'VERA LINDQVIST',
  'EZRA WHITMORE',
  'PRIYA DESHMUKH',
  'BRAMWELL CROSS',
  'TAMSIN FINCH',
  'KENJI WATANABE',
  'SYLVIA ROOK',
  'ANDERS SOLBERG',
  'NORA CASTELLANO',
  'ROWAN BELLAMY',
  'HANA NOVAK',
  'ALISTAIR CRANE',
  'FAYE GALLAGHER',
  'KIERAN OKAFOR',
  'ZELDA MORIMOTO',
  'SILAS THORNE',
  'MINA LINDHOLM',
  'CORIN ASHFORD',
  'BEATRIX HARLOW',
]);

export const TOWNS = Object.freeze([
  'ALDER HOLLOW, OR',
  'SALTMARSH POINT, ME',
  'CINDER CREEK, WA',
  'LANTERN BAY, NS',
  'FOGHORN REACH, AK',
  'JUNIPER FLATS, NM',
  'BELLWEATHER COVE, MA',
  'OAKHAVEN RIDGE, VT',
  'COPPER KETTLE, MT',
  'WHISPERING WEIR, MI',
  'BIRCHWATER BEND, MN',
  'GLASSHARBOR, NL',
  'DUSKFIELD CROSSING, IA',
  'THISTLEFORD, NY',
  'DRIFTWOOD NARROWS, BC',
  'MORROW CROSSING, PA',
  'SILTSTONE GAP, UT',
  'BRACKENRIDGE, NH',
  'COLDSPRING EDDY, WI',
  'KESTREL BLUFF, CA',
  'WRENWOOD STATION, ID',
  'PEBBLEGATE, RI',
  'STILLWATER BASIN, WY',
  'AMBERGRIS COVE, PE',
  'GALEWATCH POINT, MB',
  'RYEGRASS VALLEY, SD',
  'SILVERPINE SIDING, CO',
  'LOWTIDE LANDING, NB',
  'ASHBY MARSH, ON',
  'CROW LANTERN, KY',
  'HEARTHSTONE BEND, WV',
  'STARLIGHT SIDING, NV',
  'BARROWFORD LOCK, SK',
  'RAINBARREL RIDGE, NC',
  'MOSSLIGHT HARBOR, WA',
  'WINDWARD MILE, AK',
]);

export const OPERATOR_NOTES = Object.freeze([
  'Tape spool ran out at 03:12. Key HOME if you need the way home.',
  'I left the porch bulb burning on 88.1. Follow the tone back.',
  'Nobody lands on this frequency by chance. Send HOME on the brass key.',
  'Coffee is cold, tube filament is warm. Turn down toward 88.1.',
  'Logbook page missing since autumn. Key HOME to wake the station.',
  'Dead air is only quiet water. Tune toward 88.1 before dawn.',
  'Do not linger in the static. I will keep the dial lamp lit.',
  'Signal lamp still glows in the booth. Key HOME when ready.',
  'This frequency closed decades ago, yet the carrier never cooled.',
  'I marked the return path in Morse. Listen for the steady beacon.',
  'Wind took the south mast, not the schedule. 88.1 is still open.',
  'Keep your hand steady on the dial. Way home sits at 88.1.',
  'Thank you for listening through the hiss. Go gently back.',
  'Night watch never clocked out. Tap HOME on the brass key.',
  'The map stopped printing, not the beacon. Return to 88.1.',
  'Carrier holds steady in the rain. Tune 88.1 for Station Index.',
]);

// Helper to build 56 distinct 3-to-5 line broadcast templates (strict ASCII uppercase <= 36 chars/line).
function w(words, idx) {
  return words[idx % words.length].toUpperCase();
}

function trail(words) {
  const slice = words.slice(0, 3).map((s) => s.toUpperCase());
  const joined = `...${slice.join('... ')}...`;
  return joined.length <= 35 ? joined : `...${slice[0].slice(0, 26)}...`;
}

function twoWords(words) {
  if (words.length === 1) return words[0].toUpperCase();
  const text = `${words[0]} / ${words[1]}`.toUpperCase();
  return text.length <= 32 ? text : words[0].toUpperCase();
}

export const BROADCAST_TEMPLATES = Object.freeze([
  (ctx) => [
    `${ctx.clock} AM. CARRIER DRIFTING.`,
    `NO FILE FOR ${trail(ctx.words)}`,
    'IF YOU HEAR THIS THROUGH THE HISS,',
    `TUNE ${ctx.homeFreq} FOR THE PORCH LIGHT.`,
  ],
  (ctx) => [
    `LAST TAPE FROM ${ctx.townShort}.`,
    `YOU ASKED FOR ${w(ctx.words, 0)}.`,
    'THAT ROAD WASHED OUT IN',
    `THE AUTUMN OF ${ctx.year}.`,
    'TURN BACK TOWARD 88.1.',
  ],
  (ctx) => [
    'NIGHT DESK SPEAKING SOFTLY.',
    `CALLING FOR "${w(ctx.words, 0)}"`,
    'ONLY RAIN ON THE ROOF HERE.',
    'KEY HOME IF YOU LOST THE ROAD.',
  ],
  (ctx) => [
    `DEAD AIR LOG // ${ctx.callsign}`,
    `SEARCHING: ${twoWords(ctx.words)}`,
    'THE ARCHIVE DRAWER IS EMPTY.',
    'FOLLOW THE WARM WIRE HOME.',
  ],
  (ctx) => [
    'DO NOT BE FRIGHTENED OF THE STATIC.',
    `WE HEARD YOU SAY ${w(ctx.words, 0)}.`,
    'NO PAGE LIVES AT THIS MILEPOST.',
    `DRIFT BACK TO ${ctx.homeFreq} FM.`,
  ],
  (ctx) => [
    `RELAY ${ctx.callsign} WENT QUIET`,
    `SHORTLY AFTER ${ctx.year}.`,
    `STILL ECHOING: ${trail(ctx.words)}`,
    'ARE YOU STILL LISTENING OUT THERE?',
  ],
  (ctx) => [
    'TRANSCRIPTION ENDS MID-SENTENCE.',
    `UNINDEXED ROUTE: ${w(ctx.words, 0)}`,
    `IF ${w(ctx.words, 1)} WAS A DOOR,`,
    'SOMEONE LOCKED IT FROM INSIDE.',
  ],
  (ctx) => [
    `WEATHER FOR ${ctx.townShort}:`,
    'LOW FOG OVER SILENT TOWERS.',
    `NO SIGNAL AT ${w(ctx.words, 0)}.`,
    'STAY ON THE MAIN BAND TONIGHT.',
  ],
  (ctx) => [
    'SOMEONE LEFT THE RED LAMP ON.',
    `ASKING AGAIN FOR ${w(ctx.words, 0)}.`,
    'THE STACKS HOLD NO SUCH SHEET.',
    'LET ME WALK YOU TO INDEX.',
  ],
  (ctx) => [
    'FINAL REEL // TRACK TWO.',
    `ADDRESS HEARD: ${twoWords(ctx.words)}`,
    'ONLY CEDAR WIND AND VACUUM TUBES.',
    `STEP BACK TO ${ctx.homeFreq} FOR SHELTER.`,
  ],
  (ctx) => [
    `OPERATOR ${ctx.opLast} ON DUTY.`,
    `I CHECKED UNDER "${w(ctx.words, 0)}"`,
    'TWICE BEFORE SUNRISE.',
    'IT NEVER MADE IT TO PRINT.',
    'KEY HOME WHEN YOU ARE READY.',
  ],
  (ctx) => [
    'THIS IS NOT AN EMERGENCY.',
    `MERELY A MISSING PLACE: ${w(ctx.words, 0)}`,
    'EVEN GHOST STATIONS KEEP',
    'A LANTERN AT THE CROSSING.',
  ],
  (ctx) => [
    'STATION CLOCK STOPPED AT 02:47.',
    `NEEDLE CAUGHT ON ${w(ctx.words, 0)}.`,
    'TURN LEFT ACROSS THE GLASS',
    `UNTIL ${ctx.homeFreq} CLEARS.`,
  ],
  (ctx) => [
    `MEMO TO ANY LATE LISTENER:`,
    `THE DOOR MARKED ${w(ctx.words, 0)}`,
    'OPENS ONTO AN OLD FIELD.',
    'BETTER ROADS WAIT ON 88.1.',
  ],
  (ctx) => [
    'BETWEEN TWO REAL TRANSMITTERS',
    'LIES A POCKET OF OLD SNOW.',
    `YOU WHISPERED ${trail(ctx.words)}`,
    'WE KEPT YOUR SEAT WARM ANYWAY.',
  ],
  (ctx) => [
    `SIGNED OFF ${ctx.year} // ${ctx.townShort}`,
    `UNKNOWN REQUEST: ${w(ctx.words, 0)}`,
    'THE ARCHIVIST WENT FOR TEA',
    'AND NEVER CAME BACK DOWNSTAIRS.',
  ],
  (ctx) => [
    'MAGNETIC TAPE IS WEARING THIN.',
    `WORDS RECOVERED: ${twoWords(ctx.words)}`,
    'IF YOU NEED A REAL TOWN,',
    'TUNE 94.5 FOR THE FIELD GUIDE.',
  ],
  (ctx) => [
    'TAPE HISS OVER AN EMPTY BOOTH.',
    `NO RECORD OF ${w(ctx.words, 0)} HERE.`,
    'HOLD THE BRASS KEY DOWN FOR',
    'HOME AND I WILL ANSWER.',
  ],
  (ctx) => [
    `FREQUENCY ${ctx.freq} IS UNCHARTED.`,
    `DRIFTING WORD: ${w(ctx.words, 0)}`,
    `SECOND ECHO: ${w(ctx.words, 1)}`,
    'NOTHING LOST THAT CANNOT RETURN.',
  ],
  (ctx) => [
    'THREE LONG BEEPS AT MIDNIGHT.',
    `NO PAGE FILED AS ${w(ctx.words, 0)}.`,
    'KEEP YOUR COAT FASTENED.',
    `HEAD BACK TOWARD ${ctx.homeFreq}.`,
  ],
  (ctx) => [
    'ONLY HUM FROM THE TRANSFORMER.',
    `YOU LOOKED FOR ${trail(ctx.words)}`,
    'THE INK ON THAT LABEL FADED',
    `BEFORE ${ctx.year} ENDED.`,
  ],
  (ctx) => [
    'LISTENER MAILBAG IS EMPTY.',
    `WE READ "${w(ctx.words, 0)}" ALOUD`,
    'TO THE DARK PINE TREES.',
    'NONE OF THEM KNEW THAT PATH.',
  ],
  (ctx) => [
    `BEACON ${ctx.callsign} STANDING BY.`,
    `MISSING LINK: ${w(ctx.words, 0)}`,
    'NO TRAP, NO HURRY, NO HARM.',
    'JUST STATIC BETWEEN TOWNS.',
  ],
  (ctx) => [
    'THE ANTENNA STILL REMEMBERS',
    `NAMES LIKE ${twoWords(ctx.words)}.`,
    'EVEN WHEN THE HOUSE IS GONE,',
    'THE FOUNDATION STAYS KIND.',
  ],
  (ctx) => [
    `NIGHTLOG ENTRY #404-${ctx.seedShort}`,
    `ROUTE QUERY: ${w(ctx.words, 0)}`,
    'RESULT: SILENCE ON ALL LINES.',
    `TRY ${ctx.guideFreq} FOR THE MANUAL.`,
  ],
  (ctx) => [
    `TWILIGHT BAND CHECK FROM ${ctx.townShort}.`,
    `CANNOT REACH "${w(ctx.words, 0)}".`,
    'IF YOU ARE FAR FROM HOME,',
    'ANSWER HOME IN MORSE CODE.',
  ],
  (ctx) => [
    'WE FOUND A SLIP OF PAPER',
    `READING "${w(ctx.words, 0)}"`,
    'TAPED UNDER THE CONSOLE.',
    'NOBODY REMEMBERS WRITING IT.',
  ],
  (ctx) => [
    'ALL STUDIO LIGHTS ARE DIMMED.',
    `THIS AIRSPACE HELD ${w(ctx.words, 0)}`,
    'ONCE, FOR HALF A SEASON.',
    'ONLY MEMORY BROADCASTS NOW.',
  ],
  (ctx) => [
    'CARRIER WAVE TREMBLING AT',
    `${ctx.freq} MHZ IN ${ctx.townShort}.`,
    `GHOST TOKEN: ${w(ctx.words, 0)}`,
    'YOU MAY STEP BACK TO INDEX.',
  ],
  (ctx) => [
    'THIS IS THE QUIET SIDE OF THE DIAL.',
    `ECHOING BACK: ${trail(ctx.words)}`,
    'TURN SLOWLY. REAL STATIONS',
    'SHINING AT 88.1, 94.5, 101.3.',
  ],
  (ctx) => [
    `ZERO TRAFFIC ON ${ctx.callsign}.`,
    `FILED UNDER: ${twoWords(ctx.words)}`,
    `CLOSED IN ${ctx.year}.`,
    'DIAL BACK TO 88.1 BEFORE DAWN.',
  ],
  (ctx) => [
    'DIAL LAMP GLOWS PALE AMBER.',
    `NEEDLE STOPPED AT ${w(ctx.words, 0)}.`,
    'NOTHING IS WRONG WITH YOUR SET.',
    'JUST AN OLD GAP IN THE BAND.',
  ],
  (ctx) => [
    'WAIT ONE BREATH ON THE CARRIER.',
    `HEAR THAT? ${trail(ctx.words)}`,
    'IT MEANS THE RECEIVER WORKS.',
    `NOW SPIN BACK TO ${ctx.homeFreq}.`,
  ],
  (ctx) => [
    `REEL-TO-REEL LOOP ${ctx.seedShort}:`,
    `NO HARBOR AT "${w(ctx.words, 0)}".`,
    'SEA MIST COVERS THE PIER.',
    'HARBOR BELLS RING ON 88.1.',
  ],
  (ctx) => [
    'DEAR LATE-NIGHT TRAVELER,',
    `WE COULD NOT FIND ${w(ctx.words, 0)}.`,
    `BUT ${ctx.opLast} SAVED THE`,
    'RETURN FREQUENCY FOR YOU.',
  ],
  (ctx) => [
    'ANALOG NEEDLE RESTS IN DUST.',
    `PHRASE IN AIR: ${w(ctx.words, 0)}`,
    `SECOND TRACE: ${w(ctx.words, 1)}`,
    'BOTH ARE ONLY SHADOWS NOW.',
  ],
  (ctx) => [
    `TEST TONE FROM ${ctx.year}.`,
    `REQUESTED PATH: ${w(ctx.words, 0)}`,
    'NOT ON CURRENT CHARTS.',
    `CHECK ${ctx.aboutFreq} FOR LORE.`,
  ],
  (ctx) => [
    'NO ONE SCOLDED THE STATIC',
    `FOR SPELLING ${w(ctx.words, 0)}.`,
    'IT ONLY WANTED TO BE HEARD',
    'BEFORE RETURNING TO SLEEP.',
  ],
  (ctx) => [
    'PAPER TAPE CURLED IN THE TRAY.',
    `LAST WORDS: ${twoWords(ctx.words)}`,
    'OPERATOR STEPPED OUTSIDE TO',
    'WATCH THE AURORA AND THE LINE.',
  ],
  (ctx) => [
    `SHORTWAVE SKIP FROM ${ctx.townShort}`,
    'BROUGHT YOUR ADDRESS HERE.',
    `THERE IS NO ${w(ctx.words, 0)}.`,
    'FOLLOW HOME BACK TO SHORE.',
  ],
  (ctx) => [
    'HUM OF 60 CYCLES IN THE WOOD.',
    `FAINT CALL: ${trail(ctx.words)}`,
    'NOTHING HERE WILL HURT YOU.',
    'USE THE DIAL TO FIND THE WAY.',
  ],
  (ctx) => [
    `UNLISTED STATION ${ctx.callsign}.`,
    `MEMORY SLOT: ${w(ctx.words, 0)}`,
    'STILL WARM AFTER ALL THESE YEARS.',
    'PRESS HOME IF YOU WANT LIGHT.',
  ],
  (ctx) => [
    'BEFORE SIGN-OFF WE PROMISED:',
    `ANYONE LOST AT ${w(ctx.words, 0)}`,
    'WOULD ALWAYS BE POINTED BACK',
    `TO ${ctx.homeFreq} STATION INDEX.`,
  ],
  (ctx) => [
    `${ctx.clock} AM. DEAD AIR CLEARS`,
    `ONLY FOR ${w(ctx.words, 0)} ONCE.`,
    'READ IT, KEEP THE MEMORY,',
    'THEN TUNE HOME SAFELY.',
  ],
  (ctx) => [
    'BAKELITE CABINET STILL WARM.',
    `NO SHEET FILED AS ${w(ctx.words, 0)}.`,
    'ONLY THE DIAL CORD TURNS HERE.',
    `RETURN TO ${ctx.homeFreq} STATION INDEX.`,
  ],
  (ctx) => [
    `SOLDER JOINT COLD SINCE ${ctx.year}.`,
    `YET ${w(ctx.words, 0)} STILL HUMS.`,
    'A PHANTOM CARRIER ON THE GLASS.',
    'KEY HOME FOR THE WAY BACK.',
  ],
  (ctx) => [
    `NIGHT WATCH LOG // ${ctx.townShort}`,
    `UNKNOWN ADDRESS: ${w(ctx.words, 0)}`,
    'RAIN ON THE TIN ROOF OUTSIDE.',
    'NO ONE LIVES AT THIS FREQUENCY.',
  ],
  (ctx) => [
    'REEL SPLICE CLICKED PAST ZERO.',
    `RECOVERED WORD: ${w(ctx.words, 0)}`,
    `OPERATOR ${ctx.opLast} LEFT THE LAMP`,
    `BURNING ON ${ctx.homeFreq} FM.`,
  ],
  (ctx) => [
    'PHOSPHOR TRACE FADES SLOWLY.',
    `YOU ASKED FOR ${trail(ctx.words)}`,
    'THE LOGBOOK ENDS AT PAGE FOUR.',
    'TRY 94.5 FOR THE FIELD GUIDE.',
  ],
  (ctx) => [
    `TOWER BEACON DARK IN ${ctx.townShort}.`,
    `CALLING: ${twoWords(ctx.words)}`,
    'NO RESPONSE FROM THE VALLEY.',
    'ONLY TAPE HISS AND TIME.',
  ],
  (ctx) => [
    'BRASS KEY TAPPED ONCE AT 04:00.',
    `ECHO RETURNED: ${w(ctx.words, 0)}`,
    'SOME FREQUENCIES REMEMBER',
    'NAMES THE INDEX FORGOT.',
  ],
  (ctx) => [
    `DIAL CORD SLIPPED NEAR ${ctx.freq}.`,
    `FOUND ONLY ${w(ctx.words, 0)} IN DUST.`,
    'THREE WORKING STATIONS WAIT.',
    'TURN LEFT TOWARD 88.1 MHZ.',
  ],
  (ctx) => [
    'VACUUM TUBE GLOWS LOW ORANGE.',
    `THIS IS ${ctx.callsign}, OFF AIR.`,
    `NO FILE FOR ${w(ctx.words, 0)}`,
    'SINCE THE WINTER OF ' + ctx.year + '.',
  ],
  (ctx) => [
    'PAPER TAPE RAN OFF THE SPOOL.',
    `LAST LETTERS: ${twoWords(ctx.words)}`,
    'IF YOU ARE STILL LISTENING,',
    'ANSWER HOME ON THE KEY.',
  ],
  (ctx) => [
    'QUIET HOUR ON THE FM BAND.',
    `NO STATION AT ${w(ctx.words, 0)}.`,
    'THE NIGHT OPERATOR WAITS AT',
    `${ctx.homeFreq}, ${ctx.guideFreq}, AND ${ctx.aboutFreq}.`,
  ],
  (ctx) => [
    `${ctx.clock} AM. COFFEE GONE COLD.`,
    `CHECKED THE SHELF FOR ${w(ctx.words, 0)}.`,
    'ONLY CEDAR DUST AND STATIC.',
    'FOLLOW WAY HOME BACK TO INDEX.',
  ],
]);

export function xmur3(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i += 1) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function nextSeed() {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

export function mulberry32(a) {
  return function nextRand() {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizePath(rawPath) {
  const raw = String(rawPath ?? '/');
  // Drop query string and hash prior to decoding if unencoded, and again after decode
  const stripQueryHash = (s) => s.split('#')[0].split('?')[0];
  const pre = stripQueryHash(raw);

  let decoded;
  try {
    decoded = decodeURIComponent(pre);
  } catch {
    decoded = pre;
  }

  let clean = stripQueryHash(decoded)
    .normalize('NFKC')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\/+/g, '/');

  if (!clean.startsWith('/')) {
    clean = `/${clean}`;
  }
  if (clean.length > 1) {
    clean = clean.replace(/\/+$/, '') || '/';
  }
  return clean;
}

const HOMOGLYPH_MAP = {
  '\u0430': 'a', '\u0435': 'e', '\u0456': 'i', '\u043e': 'o',
  '\u0440': 'p', '\u0441': 'c', '\u0443': 'y', '\u0445': 'x',
  '\u043a': 'k', '\u0455': 's',
};

function foldMixedHomoglyphs(segment) {
  // Only fold Cyrillic lookalikes when mixed with ASCII letters/digits (evasion check),
  // leaving pure non-Latin paths to fall back cleanly to "static".
  if (!/[\u0430-\u0455]/.test(segment) || !/[a-z0-9]/.test(segment)) return segment;
  let out = '';
  for (const ch of segment) {
    out += HOMOGLYPH_MAP[ch] || ch;
  }
  return out;
}

export function extractPathSegments(normalizedPath) {
  const rawSegments = normalizedPath
    .split('/')
    .filter(Boolean)
    .slice(0, 6);

  const usable = [];
  for (const seg of rawSegments) {
    const folded = foldMixedHomoglyphs(seg);
    const lettersAndDigits = folded.replace(/[^a-z0-9]/g, '').slice(0, 24);
    if (lettersAndDigits.length > 0) {
      usable.push(lettersAndDigits);
    }
  }
  return usable;
}

export function getValidDeadFrequencies(realStations = REAL_STATIONS) {
  const valid = [];
  for (let f = BAND_MIN_TENTHS; f <= BAND_MAX_TENTHS; f += 1) {
    const tooClose = realStations.some(
      (st) => Math.abs(f - st.freqTenths) < MIN_STATION_SEPARATION_TENTHS,
    );
    if (!tooClose) {
      valid.push(f);
    }
  }
  return valid;
}

const DEFAULT_VALID_FREQS = Object.freeze(getValidDeadFrequencies(REAL_STATIONS));

function generateCallsign(rng) {
  const prefixes = ['K', 'W'];
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const p = prefixes[Math.floor(rng() * prefixes.length)];
    const c1 = alphabet[Math.floor(rng() * alphabet.length)];
    const c2 = alphabet[Math.floor(rng() * alphabet.length)];
    const c3 = alphabet[Math.floor(rng() * alphabet.length)];
    const stem = `${c1}${c2}${c3}`.toLowerCase();
    if (!isWordFiltered(stem) && !isWordFiltered(`${p.toLowerCase()}${stem}`)) {
      return `${p}${c1}${c2}${c3}-404`;
    }
  }
  return 'KWRX-404';
}

export function generateDeadStation(rawPath, realStations = REAL_STATIONS) {
  const rawString = String(rawPath ?? '/');
  const normalizedPath = normalizePath(rawString);
  const usableSegments = extractPathSegments(normalizedPath);
  const usedFallback = usableSegments.length === 0;

  const seedSource = usedFallback ? rawString : normalizedPath;
  const seedFn = xmur3(seedSource);
  const seedNum = seedFn();
  const seedId = seedNum.toString(16).toUpperCase().padStart(8, '0');
  const rng = mulberry32(seedNum);

  const pathWords = usedFallback ? ['static'] : sanitizeWords(usableSegments);

  const validFreqs = realStations === REAL_STATIONS
    ? DEFAULT_VALID_FREQS
    : getValidDeadFrequencies(realStations);
  const freqTenths = validFreqs[Math.floor(rng() * validFreqs.length)];
  const frequency = (freqTenths / 10).toFixed(1);

  const callsign = generateCallsign(rng);
  const yearSilent = 1968 + Math.floor(rng() * 37); // 1968..2004
  const operator = OPERATORS[Math.floor(rng() * OPERATORS.length)];
  const town = TOWNS[Math.floor(rng() * TOWNS.length)];
  const finalNote = OPERATOR_NOTES[Math.floor(rng() * OPERATOR_NOTES.length)];
  const template = BROADCAST_TEMPLATES[Math.floor(rng() * BROADCAST_TEMPLATES.length)];

  const hour = String(Math.floor(rng() * 5)).padStart(2, '0');
  const minute = String(Math.floor(rng() * 60)).padStart(2, '0');
  const clock = `${hour}:${minute}`;

  const opParts = operator.split(' ');
  const opLast = opParts[opParts.length - 1];
  const townShort = town.split(',')[0];

  const lines = template({
    words: pathWords,
    callsign,
    freq: frequency,
    year: yearSilent,
    operator,
    opLast,
    town,
    townShort,
    clock,
    seedShort: seedId.slice(0, 4),
    homeFreq: realStations[0]?.frequency || '88.1',
    guideFreq: realStations[1]?.frequency || '94.5',
    aboutFreq: realStations[2]?.frequency || '101.3',
  }).map((line) => String(line).toUpperCase().slice(0, 42));

  return Object.freeze({
    seedId,
    normalizedPath,
    usedFallback,
    pathWords: Object.freeze(pathWords),
    callsign,
    freqTenths,
    frequency,
    yearSilent,
    operator,
    town,
    finalNote,
    lines: Object.freeze(lines),
  });
}
