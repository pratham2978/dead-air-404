const LOG_STORAGE_KEY = 'dead-air-station-log-v1';
const MAX_LOG_ENTRIES = 50;

export function loadStationLog() {
  try {
    const raw = localStorage.getItem(LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.callsign === 'string' && typeof item.seedId === 'string')
      .map((item) => ({
        callsign: item.callsign.slice(0, 16),
        seedId: item.seedId.slice(0, 12),
        frequency: typeof item.frequency === 'string' ? item.frequency.slice(0, 8) : '',
      }))
      .slice(0, MAX_LOG_ENTRIES);
  } catch {
    return [];
  }
}

export function saveStationLog(entries) {
  try {
    localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_LOG_ENTRIES)));
  } catch {
    // Ignore storage errors in private mode or blocked storage
  }
}

// Records ONLY callsign, seedId, and frequency — never raw URL text.
export function recordLostStation(station) {
  const entries = loadStationLog();
  const filtered = entries.filter(
    (item) => !(item.callsign === station.callsign && item.seedId === station.seedId),
  );
  const next = [
    {
      callsign: station.callsign,
      seedId: station.seedId,
      frequency: station.frequency,
    },
    ...filtered,
  ].slice(0, MAX_LOG_ENTRIES);
  saveStationLog(next);
  return next;
}

export function clearStationLog() {
  try {
    localStorage.removeItem(LOG_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  return [];
}
