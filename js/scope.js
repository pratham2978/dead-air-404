import { getGlyphStrokes } from './vector-font.js';

const GARBLE_CHARS = ['#', '*', '/', '-', ':', '+'];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export class AtmosphereField {
  constructor(canvas, { reducedMotion = false, lowQuality = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.reducedMotion = reducedMotion;
    this.lowQuality = lowQuality;
    this.motes = [];
    this.dimMotes = [];
    this.brightMotes = [];
    this.width = 0;
    this.height = 0;
    this._skipFrame = false;

    if (this.canvas && this.ctx) {
      this.initMotes();
      this.resize();
    }
  }

  initMotes() {
    const count = this.lowQuality ? 16 : 48;
    this.motes = [];
    this.dimMotes = [];
    this.brightMotes = [];
    for (let i = 0; i < count; i += 1) {
      const m = {
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.008,
        vy: -0.004 - Math.random() * 0.012,
        r: 1.2 + Math.random() * 1.6,
        alpha: 0.14 + Math.random() * 0.3,
        phase: Math.random() * Math.PI * 2,
      };
      this.motes.push(m);
      if (m.alpha > 0.28) this.brightMotes.push(m);
      else this.dimMotes.push(m);
    }
  }

  setLowQuality(low) {
    if (this.lowQuality === Boolean(low)) return;
    this.lowQuality = Boolean(low);
    this.initMotes();
    this.resize();
  }

  setReducedMotion(reduced) {
    this.reducedMotion = Boolean(reduced);
    if (this.reducedMotion && this.ctx) {
      this.ctx.clearRect(0, 0, this.width, this.height);
    }
  }

  resize() {
    if (!this.canvas || !this.ctx) return;
    const dpr = this.lowQuality ? 0.5 : Math.min(window.devicePixelRatio || 1, 1);
    const w = Math.max(320, window.innerWidth || 1024);
    const h = Math.max(320, window.innerHeight || 768);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = w;
    this.height = h;
  }

  renderFrame(dtSec, timeSec, { lampLevel = 1, flickerDip = 0 } = {}) {
    if (!this.ctx || this.reducedMotion || !this.width || !this.height) return;
    if (this.lowQuality) {
      this._skipCounter = (this._skipCounter || 0) + 1;
      if (this._skipCounter % 4 !== 0) return;
    }
    const ctx = this.ctx;
    const { width, height } = this;
    const stepDt = this.lowQuality ? dtSec * 4 : dtSec;

    ctx.clearRect(0, 0, width, height);

    const effectiveLamp = clamp(lampLevel * (1 - flickerDip * 0.32), 0.08, 1);

    ctx.save();
    for (let i = 0; i < this.motes.length; i += 1) {
      const m = this.motes[i];
      m.x += (m.vx + Math.sin(timeSec * 0.35 + m.phase) * 0.004) * stepDt;
      m.y += m.vy * stepDt;
      if (m.y < -0.02) m.y = 1.02;
      if (m.x < -0.02) m.x = 1.02;
      if (m.x > 1.02) m.x = -0.02;
    }

    ctx.fillStyle = '#f1e0c3';
    ctx.globalAlpha = 0.16 * effectiveLamp;
    ctx.beginPath();
    for (let i = 0; i < this.dimMotes.length; i += 1) {
      const m = this.dimMotes[i];
      ctx.rect(m.x * width, m.y * height, m.r, m.r);
    }
    ctx.fill();

    ctx.globalAlpha = 0.32 * effectiveLamp;
    ctx.beginPath();
    for (let i = 0; i < this.brightMotes.length; i += 1) {
      const m = this.brightMotes[i];
      ctx.rect(m.x * width, m.y * height, m.r, m.r);
    }
    ctx.fill();
    ctx.restore();
  }
}

export class PhosphorScope {
  constructor(canvas, { reducedMotion = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.reducedMotion = reducedMotion;
    this.lowQuality = (navigator.hardwareConcurrency || 8) <= 4;
    this.phase = 0;

    this.persistCanvas = document.createElement('canvas');
    this.persistCtx = this.persistCanvas.getContext('2d');
    this.graticuleCanvas = document.createElement('canvas');
    this.graticuleCtx = this.graticuleCanvas.getContext('2d');

    this.state = {
      freqText: '89.5',
      signal: 0,
      mode: 'static',
      locked: false,
      deadStation: null,
      realStation: null,
      bleed: null,
      coldOpenProgress: 1,
      powerDownProgress: 0,
      decodeProgress: 1,
      focusPull: 0,
      ghostEnvelope: 0,
      syncGlitch: 0,
    };

    this.resize();
  }

  setLowQuality(low) {
    if (this.lowQuality === Boolean(low)) return;
    this.lowQuality = Boolean(low);
    this.resize();
  }

  setReducedMotion(reduced) {
    this.reducedMotion = Boolean(reduced);
    if (this.reducedMotion) {
      this.renderFrame(0);
    }
  }

  resize() {
    if (!this.canvas || !this.ctx) return;
    const maxDpr = this.lowQuality ? 1 : 1.5;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const logicalW = 560;
    const logicalH = 310;
    this.dpr = dpr;
    this.width = logicalW;
    this.height = logicalH;

    const pxW = Math.round(logicalW * dpr);
    const pxH = Math.round(logicalH * dpr);

    this.canvas.width = pxW;
    this.canvas.height = pxH;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.persistCanvas.width = pxW;
    this.persistCanvas.height = pxH;
    this.persistCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Pre-render CRT background & graticule once
    this.graticuleCanvas.width = pxW;
    this.graticuleCanvas.height = pxH;
    const gctx = this.graticuleCtx;
    if (gctx) {
      gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      gctx.fillStyle = '#060e06';
      gctx.fillRect(0, 0, logicalW, logicalH);
      gctx.strokeStyle = 'rgba(157, 255, 122, 0.08)';
      gctx.lineWidth = 1;
      gctx.beginPath();
      for (let i = 1; i < 8; i += 1) {
        const x = (logicalW / 8) * i;
        gctx.moveTo(x, 0);
        gctx.lineTo(x, logicalH);
      }
      for (let j = 1; j < 5; j += 1) {
        const y = (logicalH / 5) * j;
        gctx.moveTo(0, y);
        gctx.lineTo(logicalW, y);
      }
      gctx.stroke();
    }
  }

  setState(nextState) {
    this.state = { ...this.state, ...nextState };
    if (this.reducedMotion) {
      this.renderFrame(0);
    }
  }

  lissajousPoint(normT, time, intensity = 1) {
    const cx = this.width * 0.5;
    const cy = this.height * 0.5;
    const t = normT * Math.PI * 2;
    const x = cx + Math.sin(t * 2 + time * 0.7) * (this.width * 0.34) * intensity;
    const y = cy + Math.sin(t * 3 + time * 1.1) * (this.height * 0.25) * intensity;
    return [x, y];
  }

  // Batched fast phosphor strokes with double-draw bloom & speed-dependent highlight pass
  drawVectorLine(
    ctx,
    text,
    x,
    y,
    charW,
    charH,
    {
      jitter = 0,
      dropout = 0,
      alpha = 1,
      color = '#9dff7a',
      morphFactor = 1,
      decodeRatio = 1,
      lineIndex = 0,
      totalLines = 1,
      time = 0,
      vOffset = 0,
      focusPull = 0,
    } = {},
  ) {
    const rawStr = String(text || '');
    const step = charW * 1.24;
    const lineStart = (lineIndex / Math.max(1, totalLines)) * 0.68;
    const lineProgress = clamp((decodeRatio - lineStart) / 0.32, 0, 1);
    const revealedCount = Math.floor(rawStr.length * lineProgress);

    const normalSegs = [];
    const slowSegs = [];

    let cursorX = x;
    const totalChars = Math.max(1, rawStr.length);

    for (let i = 0; i < rawStr.length; i += 1) {
      let ch = rawStr[i];
      if (decodeRatio < 1 && i >= revealedCount && ch !== ' ') {
        const gIdx = Math.floor((time * 12 + i * 3 + lineIndex) % GARBLE_CHARS.length);
        ch = GARBLE_CHARS[gIdx];
      }

      const strokes = getGlyphStrokes(ch);
      if (dropout > 0 && Math.sin(time * 7 + i * 2.13) < -1 + dropout * 1.65) {
        cursorX += step;
        continue;
      }

      const lineDriftX = jitter > 0 ? Math.sin(time * 4.2 + i * 0.6) * jitter * 0.35 : 0;
      const lineDriftY = jitter > 0 ? Math.cos(time * 3.1 + i * 0.9) * jitter * 0.45 : 0;

      for (let s = 0; s < strokes.length; s += 1) {
        const stroke = strokes[s];
        if (stroke.length < 2) continue;

        for (let p = 0; p < stroke.length - 1; p += 1) {
          const [nx0, ny0] = stroke[p];
          const [nx1, ny1] = stroke[p + 1];
          const jx0 = jitter > 0 ? (Math.random() - 0.5) * jitter : 0;
          const jy0 = jitter > 0 ? (Math.random() - 0.5) * jitter : 0;
          const jx1 = jitter > 0 ? (Math.random() - 0.5) * jitter : 0;
          const jy1 = jitter > 0 ? (Math.random() - 0.5) * jitter : 0;

          let px0 = cursorX + nx0 * charW + lineDriftX + jx0;
          let py0 = ((y + ny0 * charH + lineDriftY + jy0 + vOffset) % this.height + this.height) % this.height;
          let px1 = cursorX + nx1 * charW + lineDriftX + jx1;
          let py1 = ((y + ny1 * charH + lineDriftY + jy1 + vOffset) % this.height + this.height) % this.height;

          if (morphFactor < 0.999) {
            const normT0 = ((lineIndex * 0.19) + (i / totalChars) + p * 0.01) % 1;
            const normT1 = (normT0 + 0.015) % 1;
            const t0 = normT0 * Math.PI * 2;
            const t1 = normT1 * Math.PI * 2;
            const halfW = this.width * 0.34;
            const halfH = this.height * 0.24;
            const cx = this.width * 0.5;
            const cy = this.height * 0.5;
            const lx0 = cx + Math.sin(t0 * 2 + time * 0.7) * halfW;
            const ly0 = cy + Math.sin(t0 * 3 + time * 1.1) * halfH;
            const lx1 = cx + Math.sin(t1 * 2 + time * 0.7) * halfW;
            const ly1 = cy + Math.sin(t1 * 3 + time * 1.1) * halfH;
            px0 = lx0 + (px0 - lx0) * morphFactor;
            py0 = ly0 + (py0 - ly0) * morphFactor;
            px1 = lx1 + (px1 - lx1) * morphFactor;
            py1 = ly1 + (py1 - ly1) * morphFactor;
          }

          if (Math.abs(py1 - py0) > this.height * 0.5) continue;

          const dxSeg = px1 - px0;
          const dySeg = py1 - py0;
          if (dxSeg * dxSeg + dySeg * dySeg < 42.25) {
            slowSegs.push(px0, py0, px1, py1);
          } else {
            normalSegs.push(px0, py0, px1, py1);
          }
        }
      }
      cursorX += step;
    }

    if (normalSegs.length === 0 && slowSegs.length === 0) return;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const traceBatch = (segs) => {
      ctx.beginPath();
      for (let i = 0; i < segs.length; i += 4) {
        ctx.moveTo(segs[i], segs[i + 1]);
        ctx.lineTo(segs[i + 2], segs[i + 3]);
      }
      ctx.stroke();
    };

    // Fast outer phosphor bloom pass (skip on lowQuality to keep CPU budget well over 30 fps)
    if (!this.reducedMotion && !this.lowQuality && (alpha > 0.5 || focusPull > 0.05)) {
      ctx.globalAlpha = clamp(alpha * (0.16 + focusPull * 0.24), 0.04, 0.42);
      ctx.lineWidth = 4.2 + focusPull * 5;
      if (normalSegs.length) traceBatch(normalSegs);
      if (slowSegs.length) traceBatch(slowSegs);
    }

    // Main core beam (normal speed)
    if (normalSegs.length) {
      ctx.globalAlpha = clamp(alpha * 0.86, 0.08, 1);
      ctx.lineWidth = alpha > 0.7 ? 1.5 : 1.15;
      traceBatch(normalSegs);
    }

    // Slower segments / corners burn brighter
    if (slowSegs.length) {
      ctx.globalAlpha = clamp(alpha * 1.12, 0.12, 1);
      ctx.lineWidth = alpha > 0.7 ? 1.8 : 1.3;
      traceBatch(slowSegs);
    }

    ctx.restore();
  }

  drawNoiseCarrier(ctx, intensity = 1, time = 0, xScale = 1, yScale = 1) {
    const { width, height } = this;
    ctx.save();
    ctx.strokeStyle = '#9dff7a';
    ctx.lineJoin = 'round';

    const cx = width * 0.5;
    const cy = height * 0.5;
    ctx.beginPath();
    const steps = this.lowQuality ? 56 : 80;
    for (let i = 0; i <= steps; i += 1) {
      const t = (i / steps) * Math.PI * 2;
      const noise = this.reducedMotion ? 0 : (Math.random() - 0.5) * 11 * intensity;
      const x = cx + (Math.sin(t * 2 + time * 0.7) * (width * 0.34) + noise) * xScale;
      const y = cy + (Math.sin(t * 3 + time * 1.1) * (height * 0.24) + noise * 0.6) * yScale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    // Outer bloom + crisp core
    ctx.globalAlpha = 0.14 * intensity;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.globalAlpha = 0.28 + 0.38 * intensity;
    ctx.lineWidth = 1.35;
    ctx.stroke();

    if (!this.reducedMotion) {
      ctx.globalAlpha = 0.2 * intensity;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      const baseY = height * 0.84;
      for (let x = 20; x <= width - 20; x += 10) {
        const y = baseY + (Math.random() - 0.5) * 24 * intensity * yScale;
        if (x === 20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      const sparkles = this.lowQuality ? 4 : 9;
      ctx.fillStyle = '#9dff7a';
      ctx.globalAlpha = 0.26 * intensity;
      ctx.beginPath();
      for (let s = 0; s < sparkles; s += 1) {
        ctx.rect(
          14 + Math.random() * (width - 28),
          14 + Math.random() * (height - 28),
          1.5,
          1.5,
        );
      }
      ctx.fill();
    }
    ctx.restore();
  }

  drawGhostVoiceEnvelope(ctx, time, strength) {
    if (strength <= 0.01) return;
    const { width, height } = this;
    const cy = height * 0.5;
    ctx.save();
    ctx.strokeStyle = '#d8ffca';
    ctx.beginPath();
    for (let x = 24; x <= width - 24; x += 4) {
      const u = (x - 24) / (width - 48);
      const syllable =
        Math.sin(u * Math.PI * 5 + time * 4) * 0.45
        + Math.sin(u * Math.PI * 13 - time * 7) * 0.35
        + Math.sin(u * Math.PI * 29 + time * 11) * 0.2;
      const windowEnv = Math.sin(u * Math.PI);
      const y = cy + syllable * windowEnv * 54;
      if (x === 24) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    const envAlpha = Math.sin(strength * Math.PI);
    ctx.globalAlpha = 0.24 * envAlpha;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.globalAlpha = 0.88 * envAlpha;
    ctx.lineWidth = 1.9;
    ctx.stroke();
    ctx.restore();
  }

  renderFrame(time) {
    const ctx = this.ctx;
    const pctx = this.lowQuality ? this.ctx : this.persistCtx;
    if (!ctx || !pctx) return;
    const { width, height } = this;

    const {
      mode,
      signal,
      locked,
      deadStation,
      realStation,
      bleed,
      freqText,
      coldOpenProgress = 1,
      powerDownProgress = 0,
      decodeProgress = 1,
      focusPull = 0,
      ghostEnvelope = 0,
      syncGlitch = 0,
    } = this.state;

    if (this.reducedMotion || this.lowQuality) {
      pctx.clearRect(0, 0, width, height);
    } else {
      pctx.save();
      pctx.globalCompositeOperation = 'destination-out';
      pctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      pctx.fillRect(0, 0, width, height);
      pctx.restore();
    }

    const cx = width * 0.5;
    const cy = height * 0.5;

    if (powerDownProgress > 0 && !this.reducedMotion) {
      const p = powerDownProgress;
      pctx.save();
      pctx.strokeStyle = '#9dff7a';
      pctx.fillStyle = '#d8ffca';
      if (p < 0.55) {
        const shrinkY = 1 - p / 0.55;
        const halfW = width * 0.44 * (1 - p * 0.4);
        pctx.globalAlpha = 0.9;
        pctx.lineWidth = 2;
        pctx.beginPath();
        pctx.moveTo(cx - halfW, cy - 8 * shrinkY);
        pctx.lineTo(cx + halfW, cy + 8 * shrinkY);
        pctx.stroke();
      } else {
        const dotR = Math.max(1.2, (1 - (p - 0.55) / 0.45) * 6);
        pctx.globalAlpha = 1 - (p - 0.55) / 0.48;
        pctx.beginPath();
        pctx.arc(cx, cy, dotR, 0, Math.PI * 2);
        pctx.fill();
      }
      pctx.restore();
    } else if (coldOpenProgress < 1 && !this.reducedMotion) {
      pctx.save();
      pctx.strokeStyle = '#9dff7a';
      pctx.fillStyle = '#d8ffca';
      if (coldOpenProgress < 0.34) {
        const pulse = 0.5 + 0.5 * Math.sin(coldOpenProgress * 22);
        pctx.globalAlpha = 0.4 + 0.6 * (coldOpenProgress / 0.34);
        pctx.beginPath();
        pctx.arc(cx, cy, 2.5 + pulse * 2.5, 0, Math.PI * 2);
        pctx.fill();
      } else if (coldOpenProgress < 0.66) {
        const span = smoothstep(0.34, 0.66, coldOpenProgress);
        const halfW = (width * 0.42) * span;
        pctx.globalAlpha = 0.85;
        pctx.lineWidth = 1.8;
        pctx.beginPath();
        pctx.moveTo(cx - halfW, cy);
        pctx.lineTo(cx + halfW, cy);
        pctx.stroke();
      } else {
        const unfold = smoothstep(0.66, 1, coldOpenProgress);
        this.drawNoiseCarrier(pctx, 0.85, time, 1, unfold);
      }
      pctx.restore();
    } else if (ghostEnvelope > 0 && !this.reducedMotion) {
      this.drawGhostVoiceEnvelope(pctx, time, ghostEnvelope);
    } else if (mode === 'real' && realStation) {
      pctx.save();
      pctx.strokeStyle = '#9dff7a';
      pctx.beginPath();
      for (let x = 28; x <= width - 28; x += 4) {
        const norm = (x - 28) / (width - 56);
        const y = height * 0.76 + Math.sin(norm * Math.PI * 8 + time * 2.2) * 22 * Math.sin(norm * Math.PI);
        if (x === 28) pctx.moveTo(x, y);
        else pctx.lineTo(x, y);
      }
      pctx.globalAlpha = 0.22;
      pctx.lineWidth = 4.5;
      pctx.stroke();
      pctx.globalAlpha = 0.95;
      pctx.lineWidth = 2;
      pctx.stroke();
      pctx.restore();

      this.drawVectorLine(pctx, `LIVE RELAY // ${realStation.callsign}`, 30, 36, 9.5, 16, { alpha: 0.95, time });
      this.drawVectorLine(pctx, realStation.defaultName.toUpperCase(), 30, 82, 12, 22, { alpha: 1, time });
      this.drawVectorLine(pctx, `${realStation.frequency} MHZ - CLEAR SIGNAL`, 30, 126, 8.8, 14, { alpha: 0.85, time });
      this.drawVectorLine(pctx, 'OPEN STATION CARD BELOW', 30, 162, 8.8, 14, { alpha: 0.78, time });
    } else if (mode === 'dead' && deadStation) {
      const detune = Math.max(0, 1 - signal);
      const jitter = this.reducedMotion ? 0 : detune * 10 + syncGlitch * 8;
      const dropout = this.reducedMotion ? 0 : detune * 0.72;
      const alpha = 0.24 + signal * 0.76;
      const morphFactor = this.reducedMotion ? 1 : smoothstep(0.16, 0.82, signal);
      const vOffset = (!this.reducedMotion && detune > 0.28) ? ((time * 24 * detune) % height) : 0;

      if (detune > 0.24) {
        this.drawNoiseCarrier(pctx, detune * 0.6, time);
      }

      const header = `${deadStation.callsign}  ${deadStation.frequency} MHZ  (${deadStation.yearSilent})`;
      this.drawVectorLine(pctx, header, 24, 24, 8.2, 13, {
        jitter: jitter * 0.7,
        dropout: dropout * 0.7,
        alpha,
        morphFactor,
        decodeRatio: locked ? decodeProgress : 1,
        lineIndex: 0,
        totalLines: deadStation.lines.length + 1,
        time,
        vOffset,
        focusPull,
      });
      this.drawVectorLine(pctx, deadStation.town, 24, 48, 7.2, 11, {
        jitter: jitter * 0.8,
        dropout: dropout * 0.8,
        alpha: alpha * 0.85,
        morphFactor,
        decodeRatio: locked ? decodeProgress : 1,
        lineIndex: 0,
        totalLines: deadStation.lines.length + 1,
        time,
        vOffset,
        focusPull,
      });

      const lines = deadStation.lines;
      const startY = 88;
      const lineStep = lines.length >= 5 ? 39 : 46;
      const charW = 9.2;
      const charH = 16;

      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        const maxFitW = Math.min(charW, (width - 48) / Math.max(1, line.length * 1.24));
        this.drawVectorLine(pctx, line, 24, startY + i * lineStep, maxFitW, charH, {
          jitter,
          dropout,
          alpha,
          morphFactor,
          decodeRatio: locked ? decodeProgress : 1,
          lineIndex: i + 1,
          totalLines: lines.length + 1,
          time,
          vOffset,
          focusPull,
        });
      }

      if (focusPull > 0.04 && !this.reducedMotion) {
        pctx.save();
        pctx.strokeStyle = '#9dff7a';
        pctx.globalAlpha = focusPull * 0.38;
        pctx.lineWidth = 1.5;
        pctx.beginPath();
        pctx.ellipse(cx, cy, (1 - focusPull) * width * 0.48, (1 - focusPull) * height * 0.45, 0, 0, Math.PI * 2);
        pctx.stroke();
        pctx.restore();
      }
    } else {
      this.drawNoiseCarrier(pctx, 1, time);
      this.drawVectorLine(pctx, `BAND ${freqText} MHZ // DEAD AIR`, 26, 28, 8.4, 14, {
        jitter: this.reducedMotion ? 0 : 1.5,
        alpha: 0.62,
        time,
      });

      if (!this.reducedMotion && Math.sin(time * 0.9) > 0.35) {
        const driftX = 70 + Math.sin(time * 0.4) * 40;
        const driftY = 135 + Math.cos(time * 0.6) * 18;
        this.drawVectorLine(pctx, '...CARRIER...', driftX, driftY, 10, 18, {
          jitter: 4.5,
          dropout: 0.45,
          alpha: 0.32,
          time,
        });
      }
    }

    if (bleed && bleed.strength > 0.05 && coldOpenProgress >= 1 && powerDownProgress === 0) {
      const bAlpha = Math.min(0.45, bleed.strength * 0.48);
      const bx = 26 + (this.reducedMotion ? 0 : Math.sin(time * 1.7) * 8);
      const by = height - 34;
      this.drawVectorLine(pctx, `BLEED: ${bleed.station.callsign} (${bleed.station.frequency})`, bx, by, 7.4, 11, {
        jitter: this.reducedMotion ? 0 : (1 - bleed.strength) * 5,
        dropout: 0.2,
        alpha: bAlpha,
        color: '#f0b35c',
        time,
      });
    }

    // In lowQuality mode, persistence already rendered directly onto ctx over CSS CRT graticule (0 blits!)
    if (this.lowQuality) {
      return;
    }

    // Normal mode: composite offscreen persistence buffer & tearing strips over transparent CRT glass
    ctx.clearRect(0, 0, width, height);

    const glitchShiftX = (!this.reducedMotion && syncGlitch > 0) ? (Math.random() - 0.5) * 16 * syncGlitch : 0;
    ctx.drawImage(this.persistCanvas, glitchShiftX, 0, width, height);

    if (!this.reducedMotion && mode === 'dead' && signal < 0.72) {
      const detune = 1 - signal;
      for (let t = 0; t < 2; t += 1) {
        const sy = Math.floor(((Math.sin(time * 3.7 + t * 2.1) * 0.5 + 0.5) * (height - 22)));
        const sh = 14;
        const dx = Math.sin(time * 13 + t * 5) * 10 * detune;
        ctx.drawImage(
          this.persistCanvas,
          0,
          sy * this.dpr,
          this.persistCanvas.width,
          sh * this.dpr,
          dx,
          sy,
          width,
          sh,
        );
      }
    }
  }

  exportScreenshot({ callsign, frequency, town, yearSilent, isDeadLocked }) {
    const stripHeight = 54;
    const out = document.createElement('canvas');
    out.width = this.canvas.width;
    out.height = this.canvas.height + stripHeight * (out.width / this.width);
    const octx = out.getContext('2d');
    if (!octx) return Promise.resolve(false);

    octx.fillStyle = '#060e06';
    octx.fillRect(0, 0, out.width, this.canvas.height);
    octx.drawImage(this.canvas, 0, 0);

    octx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    for (let y = 0; y < this.canvas.height; y += 4) {
      octx.fillRect(0, y, out.width, 1);
    }

    const scale = out.width / this.width;
    octx.scale(scale, scale);

    octx.fillStyle = '#1b0f13';
    octx.fillRect(0, this.height, this.width, stripHeight);
    octx.strokeStyle = '#7a6037';
    octx.lineWidth = 2;
    octx.beginPath();
    octx.moveTo(0, this.height);
    octx.lineTo(this.width, this.height);
    octx.stroke();

    octx.fillStyle = '#f1e6d6';
    octx.font = 'bold 14px "IBM Plex Mono", monospace';
    const label = isDeadLocked
      ? `${callsign}  ·  ${frequency} MHz  ·  ${town} (${yearSilent})`
      : `DEAD AIR // 404  ·  ${frequency} MHz  ·  ${callsign}`;
    octx.fillText(label, 16, this.height + 24);

    octx.fillStyle = '#9dff7a';
    octx.font = '12px "IBM Plex Mono", monospace';
    octx.fillText('DEAD AIR — THE LAST TRANSMISSION (404)', 16, this.height + 42);

    const safeName = String(callsign || 'signal').replace(/[^A-Za-z0-9_-]/g, '');
    return new Promise((resolve) => {
      out.toBlob((blob) => {
        if (!blob) {
          resolve(false);
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `dead-air-${safeName}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        resolve(true);
      }, 'image/png');
    });
  }
}
