import {
  BAND_MAX_TENTHS,
  BAND_MIN_TENTHS,
  BLEED_RADIUS_TENTHS,
  REAL_STATIONS,
} from './stations.js';
import { generateDeadStation } from './generator.js';
import { suggestRealStations } from './did-you-mean.js';
import { AtmosphereField, PhosphorScope } from './scope.js';
import { RadioAudioEngine } from './audio.js';
import { MorseController } from './morse.js';
import { clearStationLog, loadStationLog, recordLostStation } from './station-log.js';
import { applyTranslations, getSavedLang, saveLang, translate } from './i18n.js';

const GARBLE_POOL = ['#', '*', '/', '-', ':', '+'];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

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
  const candidates = [899, 917, 975, 1039, 991, 931];
  for (const cand of candidates) {
    const nearDead = Math.abs(cand - deadStation.freqTenths) < 20;
    const nearReal = REAL_STATIONS.some((st) => Math.abs(cand - st.freqTenths) < 15);
    if (!nearDead && !nearReal) return cand;
  }
  return 901;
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

function populateTranscriptDom(deadStation, decodeRatio = 1) {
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
    const total = deadStation.lines.length;
    if (txLines.childElementCount !== total) {
      txLines.textContent = '';
      for (let i = 0; i < total; i += 1) {
        const p = document.createElement('p');
        txLines.appendChild(p);
      }
    }

    for (let i = 0; i < total; i += 1) {
      const line = deadStation.lines[i];
      const p = txLines.children[i];
      if (decodeRatio >= 0.999) {
        if (p.textContent !== line) p.textContent = line;
      } else {
        const start = (i / Math.max(1, total)) * 0.65;
        const progress = clamp((decodeRatio - start) / 0.35, 0, 1);
        const revealed = Math.floor(line.length * progress);
        let out = '';
        for (let c = 0; c < line.length; c += 1) {
          if (c < revealed || line[c] === ' ') {
            out += line[c];
          } else {
            out += GARBLE_POOL[(c + i + Math.floor(decodeRatio * 18)) % GARBLE_POOL.length];
          }
        }
        p.textContent = out;
      }
    }
  }
}

function updateMagicEyeSvg(wedgeEl, glowEl, signal) {
  if (!wedgeEl) return;
  // Shadow gap narrows from 106 deg (static) down to 4 deg (locked)
  const halfAngleDeg = 53 - clamp(signal, 0, 1) * 51;
  const rad1 = ((-90 - halfAngleDeg) * Math.PI) / 180;
  const rad2 = ((-90 + halfAngleDeg) * Math.PI) / 180;
  const r = 27;
  const x1 = (32 + r * Math.cos(rad1)).toFixed(2);
  const y1 = (32 + r * Math.sin(rad1)).toFixed(2);
  const x2 = (32 + r * Math.cos(rad2)).toFixed(2);
  const y2 = (32 + r * Math.sin(rad2)).toFixed(2);
  wedgeEl.setAttribute('d', `M 32 32 L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`);
  if (glowEl) {
    glowEl.setAttribute('fill-opacity', (0.42 + signal * 0.52).toFixed(2));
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
  const atmoCanvas = document.getElementById('atmosphere-canvas');
  const atmosphere = atmoCanvas
    ? new AtmosphereField(atmoCanvas, {
        reducedMotion: isReducedMotion,
        lowQuality: scope?.lowQuality || false,
      })
    : null;
  const audio = new RadioAudioEngine();

  // DOM references
  const cabinetEl = document.querySelector('.cabinet');
  const rootStyle = cabinetEl ? cabinetEl.style : document.documentElement.style;
  let lastLampStr = '';
  let lastFilStr = '';
  let lastGlowStr = '';
  let lastPxStr = '';
  let lastPyStr = '';
  const setCabinetVar = (name, val, prev) => {
    if (val === prev) return prev;
    rootStyle.setProperty(name, val);
    return val;
  };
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
  const dialNeedleCarriage = document.getElementById('dial-needle-carriage');
  const freqDisplay = document.getElementById('freq-display');
  const signalBar = document.getElementById('signal-meter-bar');
  const signalPct = document.getElementById('signal-percent');
  const magicEyeWedge = document.getElementById('magic-eye-wedge');
  const magicEyeGlow = document.getElementById('magic-eye-glow');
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
  const wayHomeLink = document.getElementById('way-home-link');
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
  populateTranscriptDom(deadStation, 1);

  let currentLang = applyTranslations(getSavedLang());
  let stationLogEntries = loadStationLog();
  let currentTenths = pickInitialFreqTenths(deadStation);
  let needlePos = currentTenths;
  let needleVel = 0;

  // Flywheel & mechanical backlash state
  let knobFloatTenths = currentTenths;
  let knobVelocity = 0;
  let isDraggingKnob = false;
  let lastDialDirection = 0;
  let backlashAccum = 0;

  // Cinematic state
  let coldOpenProgress = isReducedMotion ? 1 : 0;
  let coldOpenElapsed = isReducedMotion ? 3.2 : 0;
  let powerDownProgress = 0;
  let isPoweringDown = false;
  let decodeProgress = 1;
  let focusPull = 0;
  let ghostPlayed = false;
  let ghostEnvelope = 0;
  let flickerDip = 0;
  let syncGlitch = 0;
  let nextGlitchAt = 3.5;

  // Idle & parallax
  let lastUserInputAt = performance.now();
  let idleActive = false;
  let idleBaseTenths = currentTenths;
  let idleTime = 0;
  let targetParallaxX = 0;
  let targetParallaxY = 0;
  let currentParallaxX = 0;
  let currentParallaxY = 0;

  let glideTimer = null;
  let liveAnnounceTimer = null;
  let lastAnnouncement = '';
  let deadRevealedOnce = false;
  let deadLoggedThisVisit = false;
  let lastEvalState = null;
  let wasDeadLocked = false;
  let lastExactDeadLock = false;

  // Frame loop & adaptive performance
  let rafId = null;
  let lastTimestamp = performance.now();
  let simTimeSec = 0;
  let frameSamples = [];
  let slowStreak = 0;

  function markUserInput() {
    lastUserInputAt = performance.now();
    if (idleActive) {
      idleActive = false;
    }
    if (coldOpenProgress < 1) {
      coldOpenProgress = 1;
      coldOpenElapsed = 3.2;
      if (cabinetEl) cabinetEl.classList.remove('is-cold-dim');
    }
  }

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

  let lastRenderedNeedle = null;
  function renderNeedleTransform() {
    const rounded = needlePos.toFixed(3);
    if (rounded === lastRenderedNeedle) return;
    lastRenderedNeedle = rounded;
    const span = BAND_MAX_TENTHS - BAND_MIN_TENTHS;
    const frac = clamp((needlePos - BAND_MIN_TENTHS) / span, 0, 1);
    if (dialNeedleCarriage) {
      dialNeedleCarriage.style.setProperty('--needle-frac', frac.toFixed(5));
    }
    if (knob) {
      const deg = (needlePos - BAND_MIN_TENTHS) * 18;
      knob.style.transform = `rotate(${deg.toFixed(2)}deg)`;
    }
  }

  let lastEyeKey = '';
  let lastBleedVisible = null;
  let lastRealVisible = null;
  let lastOpVisible = null;
  let lastLampState = '';
  let lastStatusLabel = '';
  let lastStickerLabel = '';
  let lastBleedLabel = '';

  function updateUI(fromUser = false) {
    const freqText = (currentTenths / 10).toFixed(1);
    if (freqDisplay && freqDisplay.textContent !== freqText) freqDisplay.textContent = freqText;
    if (slider && slider.value !== freqText) slider.value = freqText;

    const evalState = computeSignalEvaluation(currentTenths, deadStation);
    lastEvalState = evalState;
    const signalPercent = Math.round(evalState.signal * 100);

    if (signalBar) {
      signalBar.style.transform = `scaleX(${clamp(evalState.signal, 0, 1).toFixed(3)})`;
    }
    if (signalPct) {
      const pctText = `${signalPercent}%`;
      if (signalPct.textContent !== pctText) signalPct.textContent = pctText;
    }

    const eyeKey = String(Math.round(evalState.signal * 100));
    if (eyeKey !== lastEyeKey) {
      lastEyeKey = eyeKey;
      updateMagicEyeSvg(magicEyeWedge, magicEyeGlow, evalState.signal);
    }

    // Reactive CSS light level
    const scopeGlow = evalState.locked ? 0.95 : (0.18 + evalState.signal * 0.6);
    lastGlowStr = setCabinetVar('--scope-glow', scopeGlow.toFixed(2), lastGlowStr);

    if (bleedIndicator && bleedCallsign) {
      const showBleed = Boolean(evalState.bleed && evalState.mode !== 'real' && !evalState.locked);
      if (lastBleedVisible !== showBleed) {
        bleedIndicator.hidden = !showBleed;
        lastBleedVisible = showBleed;
      }
      if (showBleed) {
        const bleedStr = `${evalState.bleed.station.callsign} (${evalState.bleed.station.frequency} MHz)`;
        if (lastBleedLabel !== bleedStr) {
          bleedCallsign.textContent = bleedStr;
          lastBleedLabel = bleedStr;
        }
      }
    }

    const nowDeadLocked = evalState.mode === 'dead' && evalState.locked;
    if (nowDeadLocked && !wasDeadLocked) {
      if (!isReducedMotion) {
        decodeProgress = 0;
        focusPull = 1;
      } else {
        decodeProgress = 1;
        focusPull = 0;
      }
      if (cabinetEl) cabinetEl.classList.add('is-locked-zoom');
    } else if (!nowDeadLocked && wasDeadLocked) {
      decodeProgress = 1;
      focusPull = 0;
      flickerDip = isReducedMotion ? 0 : 1;
      populateTranscriptDom(deadStation, 1);
      if (cabinetEl) cabinetEl.classList.remove('is-locked-zoom');
    }
    wasDeadLocked = nowDeadLocked;

    // One-time haunting ghost voice envelope at exact frequency
    const isExactDead = currentTenths === deadStation.freqTenths;
    if (isExactDead && !lastExactDeadLock && !ghostPlayed && !isReducedMotion) {
      ghostPlayed = true;
      ghostEnvelope = 0.02;
    }
    lastExactDeadLock = isExactDead;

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
        locked: evalState.locked,
        deadStation,
        realStation: evalState.realStation,
        bleed: evalState.bleed,
        coldOpenProgress,
        powerDownProgress,
        decodeProgress,
        focusPull,
        ghostEnvelope,
        syncGlitch,
      });
    }

    if (fromUser && isReducedMotion) {
      renderNeedleTransform();
    }

    audio.update({
      mode: evalState.mode,
      signal: evalState.signal,
      locked: evalState.locked,
      bleed: evalState.bleed,
      detuneTenths: currentTenths - deadStation.freqTenths,
    });
  }

  function setFrequencyTenths(tenths, { cancelGlide = true, tactile = false, fromUser = true } = {}) {
    if (fromUser) markUserInput();
    if (cancelGlide && glideTimer) {
      window.clearInterval(glideTimer);
      glideTimer = null;
    }
    const clamped = clampTenths(tenths);
    if (clamped === currentTenths) return;

    currentTenths = clamped;
    knobFloatTenths = clamped;
    if (isReducedMotion) {
      needlePos = clamped;
      needleVel = 0;
    }
    if (tactile) {
      audio.playDetentTick();
      if (typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(5);
        } catch {
          // Ignore unsupported vibrate errors
        }
      }
    }
    updateUI(fromUser);
  }

  function glideToTenths(targetTenths) {
    markUserInput();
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
        knobFloatTenths = dest;
        window.clearInterval(glideTimer);
        glideTimer = null;
        audio.playDetentTick();
        updateUI(false);
        return;
      }
      const step = Math.sign(diff) * Math.max(1, Math.round(Math.abs(diff) * 0.25));
      currentTenths = clampTenths(currentTenths + step);
      knobFloatTenths = currentTenths;
      audio.playDetentTick();
      updateUI(false);
    }, 28);
  }

  // Unified single requestAnimationFrame loop
  function frameTick(now) {
    rafId = window.requestAnimationFrame(frameTick);
    const dtMs = Math.max(1, now - lastTimestamp);
    lastTimestamp = now;
    const dtSec = Math.min(0.05, dtMs / 1000);
    simTimeSec += dtSec;

    // Adaptive quality check (downgrade quickly if avg frame time > 22ms)
    frameSamples.push(dtMs);
    if (frameSamples.length >= 8) {
      const avg = frameSamples.reduce((a, b) => a + b, 0) / frameSamples.length;
      frameSamples = [];
      if (avg > 22 && scope && !scope.lowQuality) {
        scope.setLowQuality(true);
        atmosphere?.setLowQuality(true);
      }
    }

    if (coldOpenProgress < 1) {
      coldOpenElapsed += dtSec;
      coldOpenProgress = clamp(coldOpenElapsed / 2.9, 0, 1);
      const lampWarm = clamp(coldOpenElapsed / 1.1, 0.12, 1);
      const filWarm = clamp((coldOpenElapsed - 0.3) / 1.2, 0.05, 1);
      lastLampStr = setCabinetVar('--lamp-level', lampWarm.toFixed(2), lastLampStr);
      lastFilStr = setCabinetVar('--filament-warmth', filWarm.toFixed(2), lastFilStr);
      if (coldOpenElapsed > 0.35 && cabinetEl) {
        cabinetEl.classList.remove('is-cold-dim');
      }
      if (coldOpenProgress >= 1) {
        audio.playRelayClunk();
      }
    } else if (!isPoweringDown) {
      const breath = idleActive ? 0.88 + Math.sin(simTimeSec * 1.4) * 0.12 : 1;
      const lamp = 1 - flickerDip * 0.24;
      lastLampStr = setCabinetVar('--lamp-level', lamp.toFixed(2), lastLampStr);
      lastFilStr = setCabinetVar('--filament-warmth', breath.toFixed(2), lastFilStr);
    }

    // 2. Power-down transition on WAY HOME click
    if (isPoweringDown && powerDownProgress < 1) {
      powerDownProgress = clamp(powerDownProgress + dtSec / 0.52, 0, 1);
      lastLampStr = setCabinetVar('--lamp-level', (1 - powerDownProgress * 0.85).toFixed(2), lastLampStr);
    }

    // 3. Flywheel inertia coasting after knob release
    if (!isDraggingKnob && Math.abs(knobVelocity) > 0.25) {
      knobFloatTenths = clamp(knobFloatTenths + knobVelocity * dtSec, BAND_MIN_TENTHS, BAND_MAX_TENTHS);
      knobVelocity *= Math.exp(-5.4 * dtSec);
      const rounded = clampTenths(knobFloatTenths);
      if (rounded !== currentTenths) {
        setFrequencyTenths(rounded, { cancelGlide: true, tactile: true, fromUser: false });
      }
    } else if (!isDraggingKnob) {
      knobVelocity = 0;
    }

    // 4. Idle life drift after 25s with no user input
    if (!isDraggingKnob && !glideTimer && !isPoweringDown && coldOpenProgress >= 1) {
      const idleMs = now - lastUserInputAt;
      if (idleMs > 25000) {
        if (!idleActive) {
          idleActive = true;
          idleBaseTenths = currentTenths;
          idleTime = 0;
        }
        idleTime += dtSec;
        const driftOffset = Math.sin(idleTime * 0.9) * 3.0;
        needlePos = clamp(idleBaseTenths + driftOffset, BAND_MIN_TENTHS, BAND_MAX_TENTHS);
      }
    }

    // 5. Spring-damper physical needle
    if (!idleActive) {
      const force = (currentTenths - needlePos) * 210 - needleVel * 18.5;
      needleVel += force * dtSec;
      needlePos += needleVel * dtSec;
      if (Math.abs(currentTenths - needlePos) < 0.01 && Math.abs(needleVel) < 0.05) {
        needlePos = currentTenths;
        needleVel = 0;
      }
    }
    renderNeedleTransform();

    // 6. Smooth layer parallax (clamped +-6px, quantize to 0.5px to avoid excess style churn)
    currentParallaxX += (targetParallaxX - currentParallaxX) * Math.min(1, dtSec * 8);
    currentParallaxY += (targetParallaxY - currentParallaxY) * Math.min(1, dtSec * 8);
    lastPxStr = setCabinetVar('--parallax-x', `${(Math.round(currentParallaxX * 2) / 2).toFixed(1)}px`, lastPxStr);
    lastPyStr = setCabinetVar('--parallax-y', `${(Math.round(currentParallaxY * 2) / 2).toFixed(1)}px`, lastPyStr);

    // 7. Progressive decode reveal, focus pull, ghost envelope, flicker & rare sync glitch
    if (decodeProgress < 1) {
      decodeProgress = clamp(decodeProgress + dtSec / 0.92, 0, 1);
      if ((transcriptPanel && !transcriptPanel.hidden) || decodeProgress >= 1) {
        populateTranscriptDom(deadStation, decodeProgress);
      }
    }
    if (focusPull > 0) {
      focusPull = Math.max(0, focusPull - dtSec / 0.7);
    }
    if (ghostEnvelope > 0) {
      ghostEnvelope += dtSec / 1.05;
      if (ghostEnvelope >= 1) ghostEnvelope = 0;
    }
    if (flickerDip > 0) {
      flickerDip = Math.max(0, flickerDip - dtSec / 0.4);
    }
    if (simTimeSec > nextGlitchAt) {
      nextGlitchAt = simTimeSec + 4.5 + Math.random() * 6;
      if (lastEvalState && lastEvalState.mode === 'dead' && !lastEvalState.locked) {
        syncGlitch = 1;
      }
    }
    if (syncGlitch > 0) {
      syncGlitch = Math.max(0, syncGlitch - dtSec / 0.14);
    }

    // 8. Push dynamic frame state to scope & atmosphere
    if (scope) {
      scope.phase += 0.045 * (dtSec * 60);
      scope.state.coldOpenProgress = coldOpenProgress;
      scope.state.powerDownProgress = powerDownProgress;
      scope.state.decodeProgress = decodeProgress;
      scope.state.focusPull = focusPull;
      scope.state.ghostEnvelope = ghostEnvelope;
      scope.state.syncGlitch = syncGlitch;
      scope.renderFrame(scope.phase);
    }

    if (atmosphere) {
      atmosphere.renderFrame(dtSec, simTimeSec, {
        lampLevel: Number(lastLampStr || 1),
        flickerDip,
      });
    }
  }

  function startFrameLoop() {
    if (isReducedMotion || rafId) return;
    lastTimestamp = performance.now();
    rafId = window.requestAnimationFrame(frameTick);
  }

  function stopFrameLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  // Skip cold open on any immediate user click/key
  const skipColdOpenOnce = () => {
    markUserInput();
  };
  window.addEventListener('pointerdown', skipColdOpenOnce, { passive: true });
  window.addEventListener('keydown', skipColdOpenOnce, { passive: true });

  // Pointer & optional orientation parallax (<= 6px)
  window.addEventListener('pointermove', (e) => {
    if (isReducedMotion) return;
    const nx = ((e.clientX / Math.max(1, window.innerWidth)) - 0.5) * 2;
    const ny = ((e.clientY / Math.max(1, window.innerHeight)) - 0.5) * 2;
    targetParallaxX = clamp(nx * 5.5, -6, 6);
    targetParallaxY = clamp(ny * 4.5, -6, 6);
  }, { passive: true });

  window.addEventListener('deviceorientation', (e) => {
    if (isReducedMotion || e.gamma == null || e.beta == null) return;
    targetParallaxX = clamp((e.gamma / 30) * 5, -6, 6);
    targetParallaxY = clamp(((e.beta - 35) / 30) * 4, -6, 6);
  }, { passive: true });

  // Visibility & focus pause
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopFrameLoop();
      audio.setBackgroundPaused(true);
    } else {
      audio.setBackgroundPaused(false);
      startFrameLoop();
    }
  });

  window.addEventListener('blur', () => {
    stopFrameLoop();
    audio.setBackgroundPaused(true);
  });

  window.addEventListener('focus', () => {
    if (!document.hidden) {
      audio.setBackgroundPaused(false);
      startFrameLoop();
    }
  });

  // Debounced resize & cross-monitor DPR rescaling
  let resizeTimer = null;
  const handleCanvasScale = () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      scope?.resize();
      atmosphere?.resize();
      if (isReducedMotion && scope) scope.renderFrame(0);
    }, 150);
  };
  window.addEventListener('resize', handleCanvasScale);

  const watchDprChange = () => {
    const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    mq.addEventListener('change', () => {
      handleCanvasScale();
      watchDprChange();
    }, { once: true });
  };
  if (typeof window.matchMedia === 'function') {
    watchDprChange();
  }

  // Range slider & keyboard tuning (Left/Right, Shift=fine 0.1, PageUp/PageDown=1.0)
  if (slider) {
    slider.addEventListener('input', () => {
      setFrequencyTenths(Math.round(Number(slider.value) * 10), { tactile: true });
    });

    slider.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault();
        setFrequencyTenths(currentTenths - (e.shiftKey ? 1 : 2), { tactile: true });
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault();
        setFrequencyTenths(currentTenths + (e.shiftKey ? 1 : 2), { tactile: true });
      } else if (e.key === 'PageUp') {
        e.preventDefault();
        setFrequencyTenths(currentTenths + 10, { tactile: true });
      } else if (e.key === 'PageDown') {
        e.preventDefault();
        setFrequencyTenths(currentTenths - 10, { tactile: true });
      }
    });
  }

  // Step buttons
  const stepButtons = document.querySelectorAll('.btn--step[data-step]');
  for (const btn of stepButtons) {
    btn.addEventListener('click', () => {
      const delta = Math.round(Number(btn.dataset.step) * 10);
      setFrequencyTenths(currentTenths + delta, { tactile: true });
    });
  }

  // Rotary knob drag with backlash, flywheel velocity, and multi-touch guard
  if (knob) {
    let lastX = 0;
    let lastMoveTime = 0;
    let activePointerId = null;

    knob.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || activePointerId !== null) return;
      markUserInput();
      activePointerId = e.pointerId;
      isDraggingKnob = true;
      knobVelocity = 0;
      lastX = e.clientX;
      lastMoveTime = performance.now();
      knobFloatTenths = currentTenths;
      try {
        knob.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture fails
      }
    });

    knob.addEventListener('pointermove', (e) => {
      if (!isDraggingKnob || e.pointerId !== activePointerId) return;
      const now = performance.now();
      const dx = e.clientX - lastX;
      const dt = Math.max(4, now - lastMoveTime) / 1000;
      lastX = e.clientX;
      lastMoveTime = now;
      if (dx === 0) return;

      const dir = Math.sign(dx);
      let delta = dx / 3.5;

      // Mechanical backlash (~0.06 MHz play) when reversing direction
      if (lastDialDirection !== 0 && dir !== lastDialDirection) {
        backlashAccum += Math.abs(delta);
        if (backlashAccum < 0.6) {
          return;
        }
        delta -= dir * 0.6;
      }
      lastDialDirection = dir;
      backlashAccum = 0;

      knobFloatTenths = clamp(knobFloatTenths + delta, BAND_MIN_TENTHS, BAND_MAX_TENTHS);
      knobVelocity = clamp(delta / dt, -55, 55);
      const rounded = clampTenths(knobFloatTenths);
      if (rounded !== currentTenths) {
        setFrequencyTenths(rounded, { cancelGlide: true, tactile: true, fromUser: true });
      }
    });

    const endDrag = (e) => {
      if (activePointerId !== null && e.pointerId !== undefined && e.pointerId !== activePointerId) {
        return;
      }
      activePointerId = null;
      isDraggingKnob = false;
    };
    knob.addEventListener('pointerup', endDrag);
    knob.addEventListener('pointercancel', endDrag);
    knob.addEventListener('lostpointercapture', endDrag);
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

  // WAY HOME power-down transition (plain left click only)
  if (wayHomeLink) {
    wayHomeLink.addEventListener('click', (e) => {
      if (isReducedMotion || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      e.preventDefault();
      markUserInput();
      isPoweringDown = true;
      powerDownProgress = 0.02;
      if (cabinetEl) cabinetEl.classList.add('is-powering-down');
      audio.playRelayClunk();
      window.setTimeout(() => {
        window.location.assign(wayHomeLink.href);
      }, 540);
    });
  }

  window.addEventListener('pageshow', () => {
    if (isPoweringDown) {
      isPoweringDown = false;
      powerDownProgress = 0;
      if (cabinetEl) cabinetEl.classList.remove('is-powering-down');
      rootStyle.setProperty('--lamp-level', '1');
      updateUI(false);
    }
  });

  // Transcript drawer toggle
  if (transcriptToggle && transcriptPanel) {
    transcriptToggle.addEventListener('click', () => {
      markUserInput();
      const nextOpen = transcriptPanel.hidden;
      transcriptPanel.hidden = !nextOpen;
      transcriptToggle.setAttribute('aria-expanded', String(nextOpen));
    });
  }

  if (audioToggleBtn) {
    audioToggleBtn.addEventListener('click', async () => {
      markUserInput();
      const active = await audio.toggle();
      audioToggleBtn.setAttribute('aria-pressed', String(active));
      audioToggleBtn.textContent = translate(currentLang, active ? 'audio.mute' : 'audio.unmute');
      if (active) audio.playRelayClunk();
    });
  }

  if (screenshotBtn && scope) {
    screenshotBtn.addEventListener('click', async () => {
      markUserInput();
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
      markUserInput();
      const nextOpen = stationLogPanel.hidden;
      stationLogPanel.hidden = !nextOpen;
      logToggleBtn.setAttribute('aria-expanded', String(nextOpen));
    });
  }

  if (logClearBtn) {
    logClearBtn.addEventListener('click', () => {
      markUserInput();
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
    lampEl: document.getElementById('morse-lamp'),
    paperStripEl: document.getElementById('morse-tape-strip'),
    audio,
    onUnlock: () => markUserInput(),
  });

  function refreshLanguageUI(nextLang) {
    markUserInput();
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
    updateUI(false);
  }

  for (const btn of langButtons) {
    btn.addEventListener('click', () => {
      refreshLanguageUI(btn.dataset.lang || 'en');
    });
  }

  function applyReducedMotionState(reduced) {
    isReducedMotion = Boolean(reduced);
    scope?.setReducedMotion(isReducedMotion);
    atmosphere?.setReducedMotion(isReducedMotion);
    if (reducedMotionBar) reducedMotionBar.hidden = !isReducedMotion;
    if (knobRow) {
      const knobShell = knobRow.querySelector('.knob-shell');
      if (knobShell) knobShell.hidden = isReducedMotion;
    }
    if (isReducedMotion) {
      stopFrameLoop();
      if (glideTimer) {
        window.clearInterval(glideTimer);
        glideTimer = null;
      }
      coldOpenProgress = 1;
      decodeProgress = 1;
      focusPull = 0;
      ghostEnvelope = 0;
      flickerDip = 0;
      targetParallaxX = 0;
      targetParallaxY = 0;
      currentParallaxX = 0;
      currentParallaxY = 0;
      rootStyle.setProperty('--lamp-level', '1');
      rootStyle.setProperty('--filament-warmth', '1');
      rootStyle.setProperty('--parallax-x', '0px');
      rootStyle.setProperty('--parallax-y', '0px');
      if (cabinetEl) {
        cabinetEl.classList.remove('is-cold-dim', 'is-locked-zoom', 'is-powering-down');
      }
      needlePos = currentTenths;
      renderNeedleTransform();
      populateTranscriptDom(deadStation, 1);
    } else {
      startFrameLoop();
    }
  }

  if (reducedRevealBtn) {
    reducedRevealBtn.addEventListener('click', () => {
      setFrequencyTenths(deadStation.freqTenths, { tactile: true });
      if (transcriptPanel && transcriptToggle) {
        transcriptPanel.hidden = false;
        transcriptToggle.setAttribute('aria-expanded', 'true');
      }
    });
  }

  // Start dimmed only on the cabinet (truth panel stays 100% visible immediately)
  if (!isReducedMotion && cabinetEl) {
    cabinetEl.classList.add('is-cold-dim');
    rootStyle.setProperty('--lamp-level', '0.12');
    rootStyle.setProperty('--filament-warmth', '0.05');
  }

  applyReducedMotionState(isReducedMotion);
  reducedMotionQuery.addEventListener('change', (e) => {
    applyReducedMotionState(e.matches);
    updateUI(false);
  });

  renderDidYouMean(dymList, targetPath, currentLang, (targetTenths) => {
    glideToTenths(targetTenths);
  });
  renderStationLog(stationLogEntries, currentLang, {
    countEl: logCountText,
    summaryEl: logSummaryText,
    listEl: stationLogList,
  });

  updateUI(true);
  renderNeedleTransform();

  // Gentle discovery nudge after cold open settles (skipped on reduced motion / user input)
  if (!isReducedMotion) {
    const startPos = currentTenths;
    window.setTimeout(() => {
      if (glideTimer || isDraggingKnob || currentTenths !== startPos) return;
      setFrequencyTenths(startPos + 6, { cancelGlide: false, fromUser: false });
      window.setTimeout(() => {
        if (!glideTimer && !isDraggingKnob && currentTenths === startPos + 6) {
          setFrequencyTenths(startPos, { cancelGlide: false, fromUser: false });
        }
      }, 420);
    }, 3150);
  }

  // Test-only read hook gated strictly behind ?test=1 (never exposed to normal visitors)
  if (new URLSearchParams(window.location.search).get('test') === '1') {
    window.__deadAirTest = Object.freeze({
      targetFreqTenths: deadStation.freqTenths,
      targetFreq: deadStation.frequency,
      callsign: deadStation.callsign,
      seedId: deadStation.seedId,
      realStations: REAL_STATIONS,
      getCurrentFreqTenths: () => currentTenths,
      getAudioCreated: () => Boolean(audio.ctx),
      getAnimationRunning: () => Boolean(rafId),
    });
  }
}

initApp();
