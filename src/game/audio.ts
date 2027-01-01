export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private heartbeatTimer = 0;
  private stepTimer = 0;
  private volume = 0.8;
  private muted = false;
  private started = false;

  unlock() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      // Sub-bass atmospheric drone
      this.droneGain = this.ctx.createGain();
      this.droneGain.gain.value = 0.14;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 140;
      this.droneGain.connect(filter);
      filter.connect(this.masterGain);

      this.droneOscA = this.ctx.createOscillator();
      this.droneOscA.type = 'sawtooth';
      this.droneOscA.frequency.value = 38;
      this.droneOscA.connect(this.droneGain);
      this.droneOscA.start();

      this.droneOscB = this.ctx.createOscillator();
      this.droneOscB.type = 'triangle';
      this.droneOscB.frequency.value = 56.5;
      this.droneOscB.connect(this.droneGain);
      this.droneOscB.start();

      this.started = true;
    } catch {
      // Ignore audio init errors on locked browsers
    }
  }

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.setVolume(this.volume);
  }

  isMuted(): boolean {
    return this.muted;
  }

  updateAmbient(dt: number, threatLevel: number, moving: boolean, sprinting: boolean) {
    if (!this.ctx || !this.masterGain || !this.droneGain) return;
    const now = this.ctx.currentTime;
    this.droneGain.gain.setTargetAtTime(0.08 + threatLevel * 0.2, now, 0.15);

    if (threatLevel > 0.25) {
      const bpm = 62 + threatLevel * 92;
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = 60 / bpm;
        this.playHeartbeat(0.18 + threatLevel * 0.45);
      }
    } else {
      this.heartbeatTimer = 0.2;
    }

    if (moving) {
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = sprinting ? 0.29 : 0.48;
        this.playFootstep(sprinting ? 0.22 : 0.1);
      }
    } else {
      this.stepTimer = 0.1;
    }
  }

  private playHeartbeat(gainVal: number) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    for (const offset of [0, 0.18]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(offset === 0 ? 58 : 48, now + offset);
      osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.14);
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(gainVal, now + offset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.18);
    }
  }

  private playFootstep(gainVal: number) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(95 + Math.random() * 22, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.075);
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playClick() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.035);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  playDoor() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.35);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  playPickup() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [420, 630, 840].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      g.gain.setValueAtTime(0.14, now + i * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.28);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.3);
    });
  }

  playTelegraph() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.6);
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.76);
  }

  playUvFlash() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1900, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.38);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.42);
  }

  playJumpscare() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    for (const f of [130, 173, 412, 680]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.45, now + 0.85);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.95);
    }
  }

  playDeathScream() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // 1. Multi-layer dissonant vocal scream formant sweep
    const freqs = [
      { start: 820, peak: 1180, end: 290, type: 'sawtooth' as OscillatorType, vol: 0.24 },
      { start: 640, peak: 930, end: 210, type: 'sawtooth' as OscillatorType, vol: 0.2 },
      { start: 1210, peak: 1620, end: 420, type: 'triangle' as OscillatorType, vol: 0.16 },
    ];
    for (const cfg of freqs) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = cfg.type;
      osc.frequency.setValueAtTime(cfg.start, now);
      osc.frequency.exponentialRampToValueAtTime(cfg.peak, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(cfg.end, now + 1.45);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(620, now + 1.4);
      filter.Q.value = 3.2;

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(cfg.vol, now + 0.045);
      g.gain.exponentialRampToValueAtTime(cfg.vol * 0.65, now + 0.55);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.6);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.65);
    }

    // 2. Breathy noise shriek layer for visceral realism
    const bufLen = Math.floor(this.ctx.sampleRate * 1.4);
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufLen, 1.4);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const nFilter = this.ctx.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.frequency.setValueAtTime(1900, now);
    nFilter.frequency.exponentialRampToValueAtTime(520, now + 1.35);
    nFilter.Q.value = 2.0;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.32, now + 0.06);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 1.38);
    noise.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);

    // 3. Heavy horror sub-drop impact
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(120, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 1.2);
    subGain.gain.setValueAtTime(0.36, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 1.3);
  }

  playEquip() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [520, 780].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      g.gain.setValueAtTime(0.11, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.16);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.18);
    });
  }

  playGhostCry(intensity = 0.7) {
    if (!this.ctx || !this.masterGain) return;
    const clamped = Math.max(0.12, Math.min(1, intensity));
    const now = this.ctx.currentTime;
    const dur = 1.65 + Math.random() * 0.9;
    const baseFreq = 520 + Math.random() * 140;

    // Vibrato LFO for trembling sobbing voice
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.2 + Math.random() * 2.1, now);
    lfoGain.gain.setValueAtTime(16 + clamped * 14, now);
    lfo.connect(lfoGain);
    lfo.start(now);
    lfo.stop(now + dur + 0.15);

    // Dual vocal formant wail descending in sorrowful sob cadence
    for (let i = 0; i < 2; i++) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      const harmonic = i === 0 ? 1 : 1.498;
      osc.type = i === 0 ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(baseFreq * harmonic * 0.88, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * harmonic * 1.18, now + dur * 0.22);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * harmonic * 0.64, now + dur * 0.58);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * harmonic * 0.74, now + dur * 0.72);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * harmonic * 0.42, now + dur);

      lfoGain.connect(osc.frequency);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(i === 0 ? 920 : 1650, now);
      filter.frequency.exponentialRampToValueAtTime(i === 0 ? 480 : 880, now + dur);
      filter.Q.value = i === 0 ? 4.8 : 6.0;

      const peak = (i === 0 ? 0.17 : 0.085) * clamped;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.24);
      g.gain.exponentialRampToValueAtTime(peak * 0.42, now + dur * 0.52);
      g.gain.linearRampToValueAtTime(peak * 0.78, now + dur * 0.68);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + dur + 0.1);
    }

    // Breathy weeping inhale/exhale noise layer
    const bufLen = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      const t = i / bufLen;
      const env = Math.sin(t * Math.PI) * (0.65 + 0.35 * Math.sin(t * Math.PI * 3));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const nFilter = this.ctx.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.frequency.setValueAtTime(1100, now);
    nFilter.frequency.exponentialRampToValueAtTime(520, now + dur);
    nFilter.Q.value = 3.2;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.11 * clamped, now + 0.22);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
  }

  playVictory() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [330, 440, 554, 659].forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.1);
      g.gain.setValueAtTime(0.16, now + i * 0.1);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.65);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.1);
      osc.stop(now + i * 0.1 + 0.7);
    });
  }

  dispose() {
    try {
      this.droneOscA?.stop();
      this.droneOscB?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.started = false;
  }
}
