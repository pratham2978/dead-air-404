import {
  BAND_MAX_TENTHS,
  BAND_MIN_TENTHS,
  BLEED_RADIUS_TENTHS,
  REAL_STATIONS,
} from './stations.js';
import { generateDeadStation } from './generator.js';
import { suggestRealStations } from './did-you-mean.js';
import { PhosphorScope } from './scope.js';
import { RadioAudioEngine } from './audio.js';
import { MorseController } from './morse.js';
import { clearStationLog, loadStationLog, recordLostStation } from './station-log.js';
import { applyTranslations, getSavedLang, saveLang, translate } from './i18n.js';

function getTargetPath() {
  if (window.location.pathname === '/_preview.html') {
    const params = new URLSearchParams(window.location.search);
    return params.get('path') || '/deep/lost/page';
  }
  return window.location.pathname || '/';
}

function clampTenths(t) {
  return Math.max(BAND_MIN_TENTHS, Math.min(BAND_MAX_TENTHS, Math.round(t)));
}

function pickInitialFreqTenths(deadStation) {
  // Start safely off-station so the visitor discovers the broadcast on the dial
  const candidates = [899, 917, 975, 1039, 991, 931];
  for (const cand of candidates) {
    const nearDead = Math.abs(cand - deadStation.freqTenths) < 20;
    const nearReal = REAL_STATIONS.some((st) => Math.abs(cand - st.freqTenths) < 15);
    if (!nearDead && !nearReal) return cand;
  }
  return 901;
}

function computeSignalEvaluation(freqTenths, deadStation) {
  let activeReal = null;
  let realDist = Infinity;
  for (const st of REAL_STATIONS) {
    const d = Math.abs(freqTenths - st.freqTenths);
    if (d < realDist) {
      realDist = d;
      activeReal = st;
    }
  }

  const deadDist = Math.abs(freqTenths - deadStation.freqTenths);

  // Check real station capture (<= 0.1 MHz = 1 tenth)
  if (realDist <= 1) {
    const strength = realDist === 0 ? 1 : 0.9;
    return {
      mode: 'real',
      signal: strength,
      locked: true,
      realStation: activeReal,
      bleed: findBleed(freqTenths, deadStation, activeReal.id),
    };
  }

  // Check dead station region (<= 0.7 MHz = 7 tenths)
  if (deadDist <= 7) {
    const strength = Math.exp(-((deadDist / 3.1) ** 2));
    const locked = deadDist <= 1;
    return {
      mode: 'dead',
      signal: locked ? Math.max(0.94, strength) : strength,
      locked,
      realStation: null,
      bleed: locked ? null : findBleed(freqTenths, deadStation, 'dead'),
    };
  }

  // Noise / static band with possible bleed from nearby real or dead channel
  const bleed = findBleed(freqTenths, deadStation, null);
  const baseNoise = bleed ? Math.min(0.45, bleed.strength * 0.45) : 0.08;
  return {
    mode: 'static',
    signal: baseNoise,
    locked: false,
    realStation: null,
    bleed,
  };
}

function findBleed(freqTenths, deadStation, excludeId) {
  let nearest = null;
  let minD = Infinity;

  if (excludeId !== 'dead') {
    const dDead = Math.abs(freqTenths - deadStation.freqTenths);
    if (dDead > 1 && dDead <= BLEED_RADIUS_TENTHS && dDead < minD) {
      minD = dDead;
      nearest = {
        station: {
          id: 'dead',
          callsign: deadStation.callsign,
          frequency: deadStation.frequency,
        },
        distance: dDead,
      };
    }
  }

  for (const st of REAL_STATIONS) {
    if (st.id === excludeId) continue;
    const d = Math.abs(freqTenths - st.freqTenths);
    if (d > 1 && d <= BLEED_RADIUS_TENTHS && d < minD) {
      minD = d;
      nearest = { station: st, distance: d };
    }
  }

  if (!nearest) return null;
  return {
    ...nearest,
    strength: Math.max(0.08, 1 - nearest.distance / (BLEED_RADIUS_TENTHS + 1)),
  };
}

function buildDialScale(ticksEl, markersEl) {
  if (!ticksEl || !markersEl) return;
  const span = BAND_MAX_TENTHS - BAND_MIN_TENTHS;

  for (let mhz = 88; mhz <= 108; mhz += 1) {
    const tenths = mhz * 10;
    if (tenths < BAND_MIN_TENTHS || tenths > BAND_MAX_TENTHS) continue;
    const pct = ((tenths - BAND_MIN_TENTHS) / span) * 100;

    const tick = document.createElement('span');
    const isMajor = mhz % 2 === 0;
    tick.className = isMajor ? 'dial-tick dial-tick--major' : 'dial-tick';
    tick.style.left = `${pct}%`;
    ticksEl.appendChild(tick);

    if (isMajor) {
      const label = document.createElement('span');
      label.className = 'dial-tick-label';
      label.style.left = `${pct}%`;
      label.textContent = String(mhz);
      ticksEl.appendChild(label);
    }
  }

  for (const st of REAL_STATIONS) {
    const pct = ((st.freqTenths - BAND_MIN_TENTHS) / span) * 100;
    const pip = document.createElement('span');
    pip.className = 'dial-station-pip';
    pip.style.left = `${pct}%`;
    pip.title = `${st.frequency} MHz — ${st.defaultName}`;
    markersEl.appendChild(pip);
  }
}

function populateTranscriptDom(deadStation) {
  const txCallsign = document.getElementById('tx-callsign');
  const txFreq = document.getElementById('tx-freq');
  const txTown = document.getElementById('tx-town');
  const txYear = document.getElementById('tx-year');
  const txOperator = document.getElementById('tx-operator');
  const txLines = document.getElementById('tx-lines');
  const txNote = document.getElementById('tx-note');

  if (txCallsign) txCallsign.textContent = deadStation.callsign;
  if (txFreq) txFreq.textContent = `${deadStation.frequency} MHz`;
  if (txTown) txTown.textContent = deadStation.town;
  if (txYear) txYear.textContent = String(deadStation.yearSilent);
  if (txOperator) txOperator.textContent = deadStation.operator;
  if (txNote) txNote.textContent = deadStation.finalNote;

  if (txLines) {
    txLines.textContent = '';
    for (const line of deadStation.lines) {
      const p = document.createElement('p');
      p.textContent = line;
      txLines.appendChild(p);
    }
  }
}

function renderDidYouMean(listEl, rawPath, lang, onSelectFreq) {
  if (!listEl) return;
  const suggestions = suggestRealStations(rawPath, REAL_STATIONS, 3);
  listEl.textContent = '';

  for (const station of suggestions) {
    const li = document.createElement('li');
    li.className = 'dym-item';

    const info = document.createElement('div');
    info.className = 'dym-info';

    const freq = document.createElement('span');
    freq.className = 'dym-freq';
    freq.textContent = `${station.frequency} MHz · ${station.callsign}`;

    const link = document.createElement('a');
    link.href = station.path;
    link.textContent = translate(lang, station.nameKey);

    info.appendChild(freq);
    info.appendChild(link);

    const actions = document.createElement('div');
    actions.className = 'dym-actions';

    const tuneBtn = document.createElement('button');
    tuneBtn.type = 'button';
    tuneBtn.className = 'btn btn--step';
    tuneBtn.textContent = translate(lang, 'dym.tune_btn');
    tuneBtn.addEventListener('click', () => onSelectFreq(station.freqTenths));

    const openLink = document.createElement('a');
    openLink.className = 'btn btn--step';
    openLink.href = station.path;
    openLink.textContent = translate(lang, 'dym.open_btn');

    actions.appendChild(tuneBtn);
    actions.appendChild(openLink);

    li.appendChild(info);
    li.appendChild(actions);
    listEl.appendChild(li);
  }
}

function renderStationLog(entries, lang, { countEl, summaryEl, listEl }) {
  if (countEl) {
    countEl.textContent = translate(lang, 'log.found_count', { n: entries.length });
  }
  if (summaryEl) {
    summaryEl.textContent = entries.length > 0
      ? translate(lang, 'log.summary', { n: entries.length })
      : translate(lang, 'log.empty');
  }
  if (listEl) {
    listEl.textContent = '';
    for (const item of entries) {
      const li = document.createElement('li');
      const callSpan = document.createElement('strong');
      callSpan.textContent = item.frequency ? `${item.callsign} · ${item.frequency}` : item.callsign;
      const seedSpan = document.createElement('span');
      seedSpan.className = 'log-seed';
      seedSpan.textContent = `#${item.seedId}`;
      li.appendChild(callSpan);
      li.appendChild(seedSpan);
      listEl.appendChild(li);
    }
  }
}

function initApp() {
  const targetPath = getTargetPath();
  const deadStation = generateDeadStation(targetPath);

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let isReducedMotion = reducedMotionQuery.matches;

  const canvas = document.getElementById('scope-canvas');
  const scope = canvas ? new PhosphorScope(canvas, { reducedMotion: isReducedMotion }) : null;
  if (scope && !isReducedMotion) {
    scope.start();
  }
  const audio = new RadioAudioEngine();

  // DOM references
  const goBackBtn = document.getElementById('go-back-btn');
  const audioToggleBtn = document.getElementById('audio-toggle');
  const reducedMotionBar = document.getElementById('reduced-motion-bar');
  const reducedRevealBtn = document.getElementById('reduced-reveal-btn');
  const knobRow = document.querySelector('.knob-row');
  const slider = document.getElementById('freq-slider');
  const knob = document.getElementById('tuning-knob');
  const dialScale = document.getElementById('dial-scale');
  const dialTicks = document.getElementById('dial-ticks');
  const dialMarkers = document.getElementById('dial-markers');
  const dialNeedle = document.getElementById('dial-needle');
  const freqDisplay = document.getElementById('freq-display');
  const signalBar = document.getElementById('signal-meter-bar');
  const signalPct = document.getElementById('signal-percent');
  const statusLamp = document.getElementById('status-lamp');
  const statusText = document.getElementById('status-text');
  const callsignSticker = document.getElementById('callsign-sticker');
  const bleedIndicator = document.getElementById('bleed-indicator');
  const bleedCallsign = document.getElementById('bleed-callsign');
  const realCard = document.getElementById('real-station-card');
  const realTitle = document.getElementById('real-station-title');
  const realDesc = document.getElementById('real-station-desc');
  const realLink = document.getElementById('real-station-link');
  const operatorNote = document.getElementById('operator-note');
  const operatorNoteText = document.getElementById('operator-note-text');
  const liveStatus = document.getElementById('live-status');
  const transcriptToggle = document.getElementById('transcript-toggle');
  const transcriptPanel = document.getElementById('transcript-panel');
  const screenshotBtn = document.getElementById('screenshot-btn');
  const logToggleBtn = document.getElementById('log-toggle-btn');
  const stationLogPanel = document.getElementById('station-log-panel');
  const logCountText = document.getElementById('log-count-text');
  const logSummaryText = document.getElementById('log-summary-text');
  const stationLogList = document.getElementById('station-log-list');
  const logClearBtn = document.getElementById('log-clear-btn');
  const langButtons = document.querySelectorAll('#lang-switcher .lang-btn');
  const dymList = document.getElementById('dym-list');

  if (goBackBtn) {
    goBackBtn.addEventListener('click', () => {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.location.assign('/');
      }
    });
  }

  buildDialScale(dialTicks, dialMarkers);
  populateTranscriptDom(deadStation);

  let currentLang = applyTranslations(getSavedLang());
  let stationLogEntries = loadStationLog();
  let currentTenths = pickInitialFreqTenths(deadStation);
  let glideTimer = null;
  let liveAnnounceTimer = null;
  let lastAnnouncement = '';
  let deadRevealedOnce = false;
  let deadLoggedThisVisit = false;
  let lastEvalState = null;

  function announcePolite(message, immediate = false) {
    if (!liveStatus || !message || message === lastAnnouncement) return;
    window.clearTimeout(liveAnnounceTimer);
    const emit = () => {
      lastAnnouncement = message;
      liveStatus.textContent = message;
    };
    if (immediate) {
      emit();
    } else {
      liveAnnounceTimer = window.setTimeout(emit, 420);
    }
  }

  function updateUI() {
    const freqText = (currentTenths / 10).toFixed(1);
    const pct = ((currentTenths - BAND_MIN_TENTHS) / (BAND_MAX_TENTHS - BAND_MIN_TENTHS)) * 100;

    if (freqDisplay) freqDisplay.textContent = freqText;
    if (dialNeedle) dialNeedle.style.left = `${pct}%`;
    if (knob) {
      const deg = (currentTenths - BAND_MIN_TENTHS) * 18;
      knob.style.transform = `rotate(${deg}deg)`;
    }
    if (slider) {
      slider.value = freqText;
    }

    const evalState = computeSignalEvaluation(currentTenths, deadStation);
    lastEvalState = evalState;
    const signalPercent = Math.round(evalState.signal * 100);

    if (signalBar) signalBar.style.width = `${signalPercent}%`;
    if (signalPct) signalPct.textContent = `${signalPercent}%`;

    // Bleed indicator
    if (bleedIndicator && bleedCallsign) {
      if (evalState.bleed && evalState.mode !== 'real' && !evalState.locked) {
        bleedIndicator.hidden = false;
        bleedCallsign.textContent = `${evalState.bleed.station.callsign} (${evalState.bleed.station.frequency} MHz)`;
      } else {
        bleedIndicator.hidden = true;
      }
    }

    // Status lamp & mode cards
    let ariaCondition = 'static';
    if (evalState.mode === 'real' && evalState.realStation) {
      const stationName = translate(currentLang, evalState.realStation.nameKey);
      const stationDesc = translate(currentLang, evalState.realStation.descKey);
      ariaCondition = `live relay ${evalState.realStation.defaultName}`;
      if (statusLamp) statusLamp.dataset.state = 'live';
      if (statusText) statusText.textContent = translate(currentLang, 'status.live');
      if (callsignSticker) callsignSticker.textContent = `${evalState.realStation.callsign} · LIVE`;
      if (realCard && realTitle && realDesc && realLink) {
        realCard.hidden = false;
        const kicker = document.getElementById('real-station-kicker');
        if (kicker) kicker.textContent = translate(currentLang, 'real.kicker');
        realTitle.textContent = stationName;
        realDesc.textContent = stationDesc;
        realLink.href = evalState.realStation.path;
        realLink.textContent = translate(currentLang, 'real.tune_in', { name: stationName });
      }
      if (operatorNote) operatorNote.hidden = true;
      announcePolite(
        `Tuned to ${evalState.realStation.frequency} megahertz, live station ${evalState.realStation.defaultName}.`,
      );
    } else if (evalState.mode === 'dead') {
      if (realCard) realCard.hidden = true;
      if (evalState.locked) {
        ariaCondition = `locked on dead station ${deadStation.callsign}`;
        if (statusLamp) statusLamp.dataset.state = 'locked';
        if (statusText) statusText.textContent = translate(currentLang, 'status.locked');
        if (callsignSticker) callsignSticker.textContent = `${deadStation.callsign} · ${deadStation.yearSilent}`;
        if (operatorNote && operatorNoteText) {
          operatorNote.hidden = false;
          operatorNoteText.textContent = deadStation.finalNote;
        }
        if (!deadLoggedThisVisit) {
          deadLoggedThisVisit = true;
          stationLogEntries = recordLostStation(deadStation);
          renderStationLog(stationLogEntries, currentLang, {
            countEl: logCountText,
            summaryEl: logSummaryText,
            listEl: stationLogList,
          });
        }
        const fullBroadcastAnnouncement = `${deadStation.callsign} at ${deadStation.frequency} megahertz from ${deadStation.town}, silent ${deadStation.yearSilent}. ${deadStation.lines.join(' ')} Operator note: ${deadStation.finalNote}`;
        announcePolite(fullBroadcastAnnouncement, !deadRevealedOnce);
        deadRevealedOnce = true;
      } else {
        ariaCondition = 'weak signal';
        if (statusLamp) statusLamp.dataset.state = 'weak';
        if (statusText) statusText.textContent = translate(currentLang, 'status.weak');
        if (callsignSticker) callsignSticker.textContent = 'SIGNAL RISING...';
        if (operatorNote) operatorNote.hidden = true;
        announcePolite(`${freqText} megahertz, weak carrier signal rising.`);
      }
    } else {
      if (realCard) realCard.hidden = true;
      if (operatorNote) operatorNote.hidden = true;
      if (evalState.bleed) {
        ariaCondition = `adjacent bleed from ${evalState.bleed.station.callsign}`;
        if (statusLamp) statusLamp.dataset.state = 'bleed';
        if (statusText) statusText.textContent = translate(currentLang, 'status.bleed');
      } else {
        if (statusLamp) statusLamp.dataset.state = 'static';
        if (statusText) statusText.textContent = translate(currentLang, 'status.dead_air');
      }
      if (callsignSticker) callsignSticker.textContent = 'SEARCHING...';
    }

    if (slider) {
      slider.setAttribute('aria-valuetext', `${freqText} megahertz, ${ariaCondition}`);
    }

    if (scope) {
      scope.setState({
        freqText,
        signal: evalState.signal,
        mode: evalState.mode,
        deadStation,
        realStation: evalState.realStation,
        bleed: evalState.bleed,
      });
    }

    audio.update({
      mode: evalState.mode,
      signal: evalState.signal,
      locked: evalState.locked,
      bleed: evalState.bleed,
      detuneTenths: currentTenths - deadStation.freqTenths,
    });
  }

  function setFrequencyTenths(tenths, cancelGlide = true) {
    if (cancelGlide && glideTimer) {
      window.clearInterval(glideTimer);
      glideTimer = null;
    }
    const clamped = clampTenths(tenths);
    if (clamped === currentTenths) return;
    currentTenths = clamped;
    updateUI();
  }

  function glideToTenths(targetTenths) {
    const dest = clampTenths(targetTenths);
    if (isReducedMotion) {
      setFrequencyTenths(dest);
      return;
    }
    if (glideTimer) window.clearInterval(glideTimer);
    glideTimer = window.setInterval(() => {
      const diff = dest - currentTenths;
      if (Math.abs(diff) <= 1) {
        currentTenths = dest;
        window.clearInterval(glideTimer);
        glideTimer = null;
        updateUI();
        return;
      }
      const step = Math.sign(diff) * Math.max(1, Math.round(Math.abs(diff) * 0.25));
      currentTenths = clampTenths(currentTenths + step);
      updateUI();
    }, 28);
  }

  // Range slider & keyboard tuning (Left/Right, Shift=fine 0.1, PageUp/PageDown=1.0)
  if (slider) {
    slider.addEventListener('input', () => {
      setFrequencyTenths(Math.round(Number(slider.value) * 10));
    });

    slider.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault();
        setFrequencyTenths(currentTenths - (e.shiftKey ? 1 : 2));
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault();
        setFrequencyTenths(currentTenths + (e.shiftKey ? 1 : 2));
      } else if (e.key === 'PageUp') {
        e.preventDefault();
        setFrequencyTenths(currentTenths + 10);
      } else if (e.key === 'PageDown') {
        e.preventDefault();
        setFrequencyTenths(currentTenths - 10);
      }
    });
  }

  // Step buttons
  const stepButtons = document.querySelectorAll('.btn--step[data-step]');
  for (const btn of stepButtons) {
    btn.addEventListener('click', () => {
      const delta = Math.round(Number(btn.dataset.step) * 10);
      setFrequencyTenths(currentTenths + delta);
    });
  }

  // Rotary knob drag
  if (knob) {
    let dragging = false;
    let startX = 0;
    let startTenths = currentTenths;

    knob.addEventListener('pointerdown', (e) => {
      dragging = true;
      startX = e.clientX;
      startTenths = currentTenths;
      knob.setPointerCapture(e.pointerId);
    });

    knob.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const deltaTenths = Math.round(dx / 3.5);
      setFrequencyTenths(startTenths + deltaTenths);
    });

    const endDrag = () => {
      dragging = false;
    };
    knob.addEventListener('pointerup', endDrag);
    knob.addEventListener('pointercancel', endDrag);
  }

  // Click on glass scale to jump-tune
  if (dialScale) {
    dialScale.addEventListener('pointerdown', (e) => {
      const rect = dialScale.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const target = BAND_MIN_TENTHS + ratio * (BAND_MAX_TENTHS - BAND_MIN_TENTHS);
      glideToTenths(Math.round(target));
    });
  }

  // Transcript drawer toggle
  if (transcriptToggle && transcriptPanel) {
    transcriptToggle.addEventListener('click', () => {
      const nextOpen = transcriptPanel.hidden;
      transcriptPanel.hidden = !nextOpen;
      transcriptToggle.setAttribute('aria-expanded', String(nextOpen));
    });
  }

  if (audioToggleBtn) {
    audioToggleBtn.addEventListener('click', async () => {
      const active = await audio.toggle();
      audioToggleBtn.setAttribute('aria-pressed', String(active));
      audioToggleBtn.textContent = translate(currentLang, active ? 'audio.mute' : 'audio.unmute');
    });
  }

  if (screenshotBtn && scope) {
    screenshotBtn.addEventListener('click', async () => {
      const freqText = (currentTenths / 10).toFixed(1);
      const isDeadLocked = Boolean(lastEvalState && lastEvalState.mode === 'dead' && lastEvalState.locked);
      const isReal = Boolean(lastEvalState && lastEvalState.mode === 'real' && lastEvalState.realStation);
      const callsign = isDeadLocked
        ? deadStation.callsign
        : isReal
          ? lastEvalState.realStation.callsign
          : 'DEAD-AIR';
      const saved = await scope.exportScreenshot({
        callsign,
        frequency: freqText,
        town: deadStation.town,
        yearSilent: deadStation.yearSilent,
        isDeadLocked,
      });
      if (saved) {
        announcePolite(`Saved oscilloscope PNG for ${callsign} at ${freqText} megahertz.`, true);
      }
    });
  }

  if (logToggleBtn && stationLogPanel) {
    logToggleBtn.addEventListener('click', () => {
      const nextOpen = stationLogPanel.hidden;
      stationLogPanel.hidden = !nextOpen;
      logToggleBtn.setAttribute('aria-expanded', String(nextOpen));
    });
  }

  if (logClearBtn) {
    logClearBtn.addEventListener('click', () => {
      stationLogEntries = clearStationLog();
      deadLoggedThisVisit = false;
      renderStationLog(stationLogEntries, currentLang, {
        countEl: logCountText,
        summaryEl: logSummaryText,
        listEl: stationLogList,
      });
    });
  }

  new MorseController({
    panelEl: document.getElementById('morse-panel'),
    keyBtn: document.getElementById('morse-key-btn'),
    clearBtn: document.getElementById('morse-clear-btn'),
    tapeEl: document.getElementById('morse-tape'),
    decodedEl: document.getElementById('morse-decoded'),
    liveEl: document.getElementById('morse-live'),
    secretEl: document.getElementById('operator-log-secret'),
    audio,
  });

  function refreshLanguageUI(nextLang) {
    currentLang = applyTranslations(nextLang);
    saveLang(currentLang);
    if (audioToggleBtn) {
      audioToggleBtn.textContent = translate(currentLang, audio.enabled ? 'audio.mute' : 'audio.unmute');
    }
    renderDidYouMean(dymList, targetPath, currentLang, (targetTenths) => {
      glideToTenths(targetTenths);
    });
    renderStationLog(stationLogEntries, currentLang, {
      countEl: logCountText,
      summaryEl: logSummaryText,
      listEl: stationLogList,
    });
    updateUI();
  }

  for (const btn of langButtons) {
    btn.addEventListener('click', () => {
      refreshLanguageUI(btn.dataset.lang || 'en');
    });
  }

  function applyReducedMotionState(reduced) {
    isReducedMotion = Boolean(reduced);
    if (scope) scope.setReducedMotion(isReducedMotion);
    if (reducedMotionBar) reducedMotionBar.hidden = !isReducedMotion;
    if (knobRow) {
      const knobShell = knobRow.querySelector('.knob-shell');
      if (knobShell) knobShell.hidden = isReducedMotion;
    }
  }

  if (reducedRevealBtn) {
    reducedRevealBtn.addEventListener('click', () => {
      setFrequencyTenths(deadStation.freqTenths);
      if (transcriptPanel && transcriptToggle) {
        transcriptPanel.hidden = false;
        transcriptToggle.setAttribute('aria-expanded', 'true');
      }
    });
  }

  applyReducedMotionState(isReducedMotion);
  reducedMotionQuery.addEventListener('change', (e) => {
    applyReducedMotionState(e.matches);
    updateUI();
  });

  renderDidYouMean(dymList, targetPath, currentLang, (targetTenths) => {
    glideToTenths(targetTenths);
  });
  renderStationLog(stationLogEntries, currentLang, {
    countEl: logCountText,
    summaryEl: logSummaryText,
    listEl: stationLogList,
  });

  updateUI();

  // Gentle mechanical needle nudge on load (skipped under reduced motion)
  if (!isReducedMotion) {
    const startPos = currentTenths;
    window.setTimeout(() => {
      if (glideTimer) return;
      setFrequencyTenths(startPos + 6, false);
      window.setTimeout(() => {
        if (!glideTimer) setFrequencyTenths(startPos, false);
      }, 360);
    }, 350);
  }
}

initApp();
