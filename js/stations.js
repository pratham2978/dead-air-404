export const BAND_MIN_TENTHS = 876;
export const BAND_MAX_TENTHS = 1079;
export const MIN_STATION_SEPARATION_TENTHS = 8; // 0.8 MHz minimum clearance (satisfies > 0.7 MHz)
export const MIN_STATION_SEPARATION_MHZ = (MIN_STATION_SEPARATION_TENTHS / 10).toFixed(1);
export const BLEED_RADIUS_TENTHS = 8; // 0.8 MHz adjacent-channel bleed

export const REAL_STATIONS = Object.freeze([
  {
    id: 'index',
    callsign: 'WDAX-FM',
    freqTenths: 881,
    frequency: '88.1',
    path: '/',
    aliases: ['/', '/index.html', '/home'],
    nameKey: 'station.index.name',
    defaultName: 'Station Index',
    descKey: 'station.index.desc',
    defaultDesc: 'Directory of all working station frequencies.',
    tokens: [
      'home', 'index', 'main', 'start', 'root', 'station', 'stations',
      'directory', 'hub', 'lobby', 'dead', 'air', 'way', 'back', 'return',
    ],
  },
  {
    id: 'guide',
    callsign: 'KFDG-FM',
    freqTenths: 945,
    frequency: '94.5',
    path: '/guide.html',
    aliases: ['/guide.html', '/guide', '/manual', '/help'],
    nameKey: 'station.guide.name',
    defaultName: 'Operator Field Guide',
    descKey: 'station.guide.desc',
    defaultDesc: 'Dial tuning, phosphor scope notes, and Morse key chart.',
    tokens: [
      'guide', 'manual', 'help', 'faq', 'morse', 'key', 'how', 'tune',
      'tuning', 'oscilloscope', 'scope', 'dial', 'docs', 'reference', 'map',
    ],
  },
  {
    id: 'about',
    callsign: 'WNTE-FM',
    freqTenths: 1013,
    frequency: '101.3',
    path: '/about.html',
    aliases: ['/about.html', '/about', '/readme', '/lore'],
    nameKey: 'station.about.name',
    defaultName: 'Night Watch Log',
    descKey: 'station.about.desc',
    defaultDesc: 'Station lore, seeded synthesis, offline 404, and credits.',
    tokens: [
      'about', 'readme', 'lore', 'story', 'credits', 'info', 'log',
      'history', 'notes', 'dispatch', 'author', 'disclosure', 'night',
    ],
  },
]);

export const REAL_ROUTES = Object.freeze([
  '/',
  '/index.html',
  '/guide.html',
  '/about.html',
]);
