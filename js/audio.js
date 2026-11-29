// Pure WebAudio radio receiver synthesizer (zero external audio files).
// Remains completely silent until explicitly enabled by a user click.

export class RadioAudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.masterGain = null;
    this.noiseGain = null;
    this.noiseFilter = null;
    this.humGain = null;
    this.carrierOsc = null;
    this.carrierGain = null;
    this.bleedOsc = null;
    this.bleedGain = null;
    this.sidetoneOsc = null;
    this.sidetoneGain = null;
    this.noiseSrc = null;
    this.humOsc = null;
    this.humOsc2 = null;
    this.masterConnected = false;
    this.disconnectTimer = null;
    this.lastDetentAt = 0;
    this.lastState = { mode: 'static', signal: 0, locked: false, bleed: null, detuneTenths: 10 };
  }

  connectMaster() {
    if (!this.ctx || !this.masterGain) return;
    window.clearTimeout(this.disconnectTimer);
    this.disconnectTimer = null;
    if (!this.masterConnected) {
      this.masterGain.connect(this.ctx.destination);
      this.masterConnected = true;
    }
  }

  disconnectMasterAfterFade() {
    if (!this.ctx || !this.masterGain) return;
    window.clearTimeout(this.disconnectTimer);
    this.disconnectTimer = window.setTimeout(() => {
      if (this.enabled && !document.hidden) return;
      if (this.masterConnected) {
        try {
          this.masterGain.disconnect();
        } catch {
          // Ignore already disconnected
        }
        this.masterConnected = false;
      }
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    }, 45);
  }

  initContext() {
    if (this.ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.masterConnected = true;
    this.masterGain = master;

    // 2-second seamless pink-filtered noise buffer
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = buffer;
    noiseSrc.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 1100;
    noiseFilter.Q.value = 0.7;

    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.35;

    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(master);
    noiseSrc.start();

    this.noiseSrc = noiseSrc;
    this.noiseFilter = noiseFilter;
    this.noiseGain = noiseGain;

    // Low analog transformer hum (60 Hz + gentle 120 Hz overtone)
    const humOsc = ctx.createOscillator();
    humOsc.type = 'sine';
    humOsc.frequency.value = 60;
    const humOsc2 = ctx.createOscillator();
    humOsc2.type = 'sine';
    humOsc2.frequency.value = 120;

    const humGain = ctx.createGain();
    humGain.gain.value = 0.08;

    humOsc.connect(humGain);
    humOsc2.connect(humGain);
    humGain.connect(master);
    humOsc.start();
    humOsc2.start();
    this.humOsc = humOsc;
    this.humOsc2 = humOsc2;
    this.humGain = humGain;

    // Carrier whistle during near-tuning
    const carrierOsc = ctx.createOscillator();
    carrierOsc.type = 'sine';
    carrierOsc.frequency.value = 420;
    const carrierGain = ctx.createGain();
    carrierGain.gain.value = 0;
    carrierOsc.connect(carrierGain);
    carrierGain.connect(master);
    carrierOsc.start();
    this.carrierOsc = carrierOsc;
    this.carrierGain = carrierGain;

    // Adjacent-channel bleed faint tone
    const bleedOsc = ctx.createOscillator();
    bleedOsc.type = 'triangle';
    bleedOsc.frequency.value = 780;
    const bleedGain = ctx.createGain();
    bleedGain.gain.value = 0;
    bleedOsc.connect(bleedGain);
    bleedGain.connect(master);
    bleedOsc.start();
    this.bleedOsc = bleedOsc;
    this.bleedGain = bleedGain;

    // Morse key sidetone
    const sidetoneOsc = ctx.createOscillator();
    sidetoneOsc.type = 'sine';
    sidetoneOsc.frequency.value = 640;
    const sidetoneGain = ctx.createGain();
    sidetoneGain.gain.value = 0;
    sidetoneOsc.connect(sidetoneGain);
    sidetoneGain.connect(master);
    sidetoneOsc.start();
    this.sidetoneOsc = sidetoneOsc;
    this.sidetoneGain = sidetoneGain;

    return true;
  }

  async toggle() {
    if (!this.enabled) {
      const ok = this.initContext();
      if (!ok) return false;
      this.connectMaster();
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      this.enabled = true;
      this.masterGain.gain.setTargetAtTime(0.14, this.ctx.currentTime, 0.04);
      this.update(this.lastState);
      return true;
    }

    this.enabled = false;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015);
      this.setKeyDown(false);
      this.disconnectMasterAfterFade();
    }
    return false;
  }

  update(state) {
    this.lastState = state;
    if (!this.enabled || !this.ctx) return;

    const now = this.ctx.currentTime;
    const { mode, signal, locked, bleed, detuneTenths = 8 } = state;

    // Static hiss drops cleanly as signal locks in
    if (mode === 'real') {
      this.noiseGain.gain.setTargetAtTime(0.04, now, 0.06);
      this.noiseFilter.frequency.setTargetAtTime(620, now, 0.06);
      this.carrierGain.gain.setTargetAtTime(0.015, now, 0.06);
      this.carrierOsc.frequency.setTargetAtTime(320, now, 0.06);
    } else if (mode === 'dead') {
      const hiss = locked ? 0.07 : 0.14 + (1 - signal) * 0.25;
      this.noiseGain.gain.setTargetAtTime(hiss, now, 0.05);
      this.noiseFilter.frequency.setTargetAtTime(750 + (1 - signal) * 900, now, 0.05);
      const whistleGain = locked ? 0.01 : Math.max(0, 0.055 * (1 - Math.abs(detuneTenths) / 8));
      const whistleFreq = 390 + Math.abs(detuneTenths) * 115;
      this.carrierGain.gain.setTargetAtTime(whistleGain, now, 0.05);
      this.carrierOsc.frequency.setTargetAtTime(whistleFreq, now, 0.05);
    } else {
      this.noiseGain.gain.setTargetAtTime(0.36, now, 0.06);
      this.noiseFilter.frequency.setTargetAtTime(1250, now, 0.06);
      this.carrierGain.gain.setTargetAtTime(0, now, 0.06);
    }

    // Faint trace of adjacent station sound when bleeding
    if (bleed && bleed.strength > 0.05 && !locked && mode !== 'real') {
      const traceGain = Math.min(0.035, bleed.strength * 0.04);
      this.bleedGain.gain.setTargetAtTime(traceGain, now, 0.08);
      this.bleedOsc.frequency.setTargetAtTime(
        bleed.station.id === 'dead' ? 510 : 760,
        now,
        0.08,
      );
    } else {
      this.bleedGain.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  setKeyDown(isDown) {
    if (!this.ctx || !this.sidetoneGain) return;
    if (!this.enabled) {
      this.sidetoneGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.01);
      return;
    }
    const target = isDown ? 0.28 : 0;
    this.sidetoneGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.008);
  }

  playDetentTick() {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const nowMs = performance.now();
    if (nowMs - this.lastDetentAt < 26) return;
    this.lastDetentAt = nowMs;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, t);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.018);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.02);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.022);
  }

  playRelayClunk() {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.055);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  playTapeAdvance() {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1250, t);
    osc.frequency.exponentialRampToValueAtTime(620, t + 0.014);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.016);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.018);
  }

  setBackgroundPaused(paused) {
    if (!this.ctx || !this.enabled || !this.masterGain) return;
    if (paused) {
      this.setKeyDown(false);
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015);
      this.disconnectMasterAfterFade();
    } else {
      this.connectMaster();
      if (this.ctx.state === 'suspended') {
        this.ctx.resume()
          .then(() => {
            if (this.enabled && this.ctx) {
              this.masterGain.gain.setTargetAtTime(0.14, this.ctx.currentTime, 0.04);
            }
          })
          .catch(() => {});
      }
    }
  }
}
