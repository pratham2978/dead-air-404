import { getGlyphStrokes } from './vector-font.js';

export class PhosphorScope {
  constructor(canvas, { reducedMotion = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.reducedMotion = reducedMotion;
    this.rafId = null;
    this.phase = 0;

    this.state = {
      freqText: '89.5',
      signal: 0,
      mode: 'static', // 'static' | 'dead' | 'real'
      deadStation: null,
      realStation: null,
      bleed: null,
    };

    this.resize();
  }

  setReducedMotion(reduced) {
    this.reducedMotion = Boolean(reduced);
    if (this.reducedMotion) {
      this.stop();
      this.renderFrame(0);
    } else if (!this.rafId) {
      this.start();
    }
  }

  resize() {
    if (!this.canvas || !this.ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const logicalW = 560;
    const logicalH = 310;
    this.canvas.width = Math.round(logicalW * dpr);
    this.canvas.height = Math.round(logicalH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = logicalW;
    this.height = logicalH;
  }

  setState(nextState) {
    this.state = { ...this.state, ...nextState };
    if (this.reducedMotion) {
      this.renderFrame(0);
    }
  }

  start() {
    if (this.reducedMotion || this.rafId) return;
    const tick = () => {
      this.phase += 0.045;
      this.renderFrame(this.phase);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  stop() {
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  drawGraticule(ctx) {
    const { width, height } = this;
    ctx.save();
    ctx.strokeStyle = 'rgba(157, 255, 122, 0.08)';
    ctx.lineWidth = 1;

    const cols = 8;
    const rows = 5;
    for (let i = 1; i < cols; i += 1) {
      const x = (width / cols) * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let j = 1; j < rows; j += 1) {
      const y = (height / rows) * j;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawVectorLine(ctx, text, x, y, charW, charH, jitter = 0, dropout = 0, alpha = 1, color = '#9dff7a') {
    const str = String(text || '');
    const step = charW * 1.24;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = Math.max(0.08, Math.min(1, alpha));
    ctx.lineWidth = alpha > 0.7 ? 1.7 : 1.2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.shadowColor = color;
    ctx.shadowBlur = alpha > 0.65 ? 8 : 3;

    let cursorX = x;
    for (let i = 0; i < str.length; i += 1) {
      const strokes = getGlyphStrokes(str[i]);
      if (dropout > 0 && Math.sin(this.phase * 7 + i * 2.13) < -1 + dropout * 1.65) {
        cursorX += step;
        continue;
      }
      const lineDriftX = jitter > 0 ? Math.sin(this.phase * 4.2 + i * 0.6) * jitter * 0.35 : 0;
      const lineDriftY = jitter > 0 ? Math.cos(this.phase * 3.1 + i * 0.9) * jitter * 0.45 : 0;

      for (const stroke of strokes) {
        if (stroke.length < 2) continue;
        ctx.beginPath();
        for (let p = 0; p < stroke.length; p += 1) {
          const [nx, ny] = stroke[p];
          const jx = jitter > 0 ? (Math.random() - 0.5) * jitter : 0;
          const jy = jitter > 0 ? (Math.random() - 0.5) * jitter : 0;
          const px = cursorX + nx * charW + lineDriftX + jx;
          const py = y + ny * charH + lineDriftY + jy;
          if (p === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      cursorX += step;
    }
    ctx.restore();
  }

  drawNoiseCarrier(ctx, intensity = 1, time = 0) {
    const { width, height } = this;
    ctx.save();
    ctx.strokeStyle = '#9dff7a';
    ctx.globalAlpha = 0.25 + 0.35 * intensity;
    ctx.lineWidth = 1.25;
    ctx.shadowColor = '#9dff7a';
    ctx.shadowBlur = 5;

    // Lissajous ghost carrier drift
    const cx = width * 0.5;
    const cy = height * 0.5;
    ctx.beginPath();
    const steps = 96;
    for (let i = 0; i <= steps; i += 1) {
      const t = (i / steps) * Math.PI * 2;
      const noise = this.reducedMotion ? 0 : (Math.random() - 0.5) * 14 * intensity;
      const x = cx + Math.sin(t * 2 + time * 0.7) * (width * 0.34) + noise;
      const y = cy + Math.sin(t * 3 + time * 1.1) * (height * 0.24) + noise * 0.6;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Horizontal scan noise hash
    if (!this.reducedMotion) {
      ctx.globalAlpha = 0.22 * intensity;
      ctx.beginPath();
      const baseY = height * 0.84;
      for (let x = 20; x <= width - 20; x += 8) {
        const y = baseY + (Math.random() - 0.5) * 28 * intensity;
        if (x === 20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  renderFrame(time) {
    const ctx = this.ctx;
    if (!ctx) return;
    const { width, height } = this;

    // Phosphor persistence decay (opaque clear on reduced motion)
    ctx.fillStyle = this.reducedMotion ? '#060e06' : 'rgba(6, 14, 6, 0.32)';
    ctx.fillRect(0, 0, width, height);

    this.drawGraticule(ctx);

    const { mode, signal, deadStation, realStation, bleed, freqText } = this.state;

    if (mode === 'real' && realStation) {
      // Clean live relay carrier wave + identifier
      ctx.save();
      ctx.strokeStyle = '#9dff7a';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#9dff7a';
      ctx.shadowBlur = 9;
      ctx.beginPath();
      for (let x = 28; x <= width - 28; x += 4) {
        const norm = (x - 28) / (width - 56);
        const y = height * 0.76 + Math.sin(norm * Math.PI * 8 + time * 2.2) * 22 * Math.sin(norm * Math.PI);
        if (x === 28) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      this.drawVectorLine(ctx, `LIVE RELAY // ${realStation.callsign}`, 30, 36, 9.5, 16, 0, 0, 0.95);
      this.drawVectorLine(ctx, realStation.defaultName.toUpperCase(), 30, 82, 12, 22, 0, 0, 1);
      this.drawVectorLine(ctx, `${realStation.frequency} MHZ - CLEAR SIGNAL`, 30, 126, 8.8, 14, 0, 0, 0.85);
      this.drawVectorLine(ctx, 'OPEN STATION CARD BELOW', 30, 162, 8.8, 14, 0, 0, 0.78);
    } else if (mode === 'dead' && deadStation) {
      const detune = Math.max(0, 1 - signal);
      const jitter = this.reducedMotion ? 0 : detune * 11;
      const dropout = this.reducedMotion ? 0 : detune * 0.75;
      const alpha = 0.22 + signal * 0.78;

      if (detune > 0.22) {
        this.drawNoiseCarrier(ctx, detune * 0.7, time);
      }

      const header = `${deadStation.callsign}  ${deadStation.frequency} MHZ  (${deadStation.yearSilent})`;
      this.drawVectorLine(ctx, header, 24, 24, 8.2, 13, jitter * 0.7, dropout * 0.7, alpha);
      this.drawVectorLine(ctx, deadStation.town, 24, 48, 7.2, 11, jitter * 0.8, dropout * 0.8, alpha * 0.85);

      // Draw 3 to 5 broadcast lines scaled cleanly inside 560x310
      const lines = deadStation.lines;
      const startY = 88;
      const lineStep = lines.length >= 5 ? 39 : 46;
      const charW = 9.2;
      const charH = 16;

      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        const maxFitW = Math.min(charW, (width - 48) / Math.max(1, line.length * 1.24));
        this.drawVectorLine(
          ctx,
          line,
          24,
          startY + i * lineStep,
          maxFitW,
          charH,
          jitter,
          dropout,
          alpha,
        );
      }
    } else {
      // Static dead air between stations
      this.drawNoiseCarrier(ctx, 1, time);
      this.drawVectorLine(ctx, `BAND ${freqText} MHZ // DEAD AIR`, 26, 28, 8.4, 14, this.reducedMotion ? 0 : 1.5, 0, 0.58);

      if (!this.reducedMotion && Math.sin(time * 0.9) > 0.35) {
        const driftX = 70 + Math.sin(time * 0.4) * 40;
        const driftY = 135 + Math.cos(time * 0.6) * 18;
        this.drawVectorLine(ctx, '...CARRIER...', driftX, driftY, 10, 18, 4.5, 0.45, 0.32);
      }
    }

    // Adjacent-channel bleed fragment (~0.8 MHz)
    if (bleed && bleed.strength > 0.05) {
      const bAlpha = Math.min(0.45, bleed.strength * 0.48);
      const bx = 26 + (this.reducedMotion ? 0 : Math.sin(time * 1.7) * 8);
      const by = height - 34;
      this.drawVectorLine(
        ctx,
        `BLEED: ${bleed.station.callsign} (${bleed.station.frequency})`,
        bx,
        by,
        7.4,
        11,
        this.reducedMotion ? 0 : (1 - bleed.strength) * 5,
        0.2,
        bAlpha,
        '#f0b35c',
      );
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

    // Subtle scanline texture in exported PNG
    octx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    for (let y = 0; y < this.canvas.height; y += 4) {
      octx.fillRect(0, y, out.width, 1);
    }

    const scale = out.width / this.width;
    octx.scale(scale, scale);

    // Caption bar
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
