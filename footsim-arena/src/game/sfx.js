class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ambience = null; // { gain, filter, src }
  }

  ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  // Torcida ambiente contínua em tempo real
  startAmbience() {
    const c = this.ensure();
    if (!c || this.ambience) return;

    const len = c.sampleRate * 4;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    // Ruído rosa suave para som orgânico de estádio
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.18) * 0.55;
    }

    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.55;

    const gain = c.createGain();
    gain.gain.value = 0.035;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start();

    this.ambience = { src, filter, gain };
  }

  // Ajusta a intensidade da torcida (0 = calmo, 1 = quase gol / explosão)
  setCrowdIntensity(level = 0.15) {
    if (!this.ambience || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, level));
    this.ambience.gain.gain.setTargetAtTime(0.025 + clamped * 0.14, t, 0.25);
    this.ambience.filter.frequency.setTargetAtTime(380 + clamped * 480, t, 0.3);
  }

  stopAmbience() {
    if (!this.ambience) return;
    try { this.ambience.src.stop(); } catch (_) {}
    this.ambience = null;
  }

  kick(pow = 0.6) {
    const c = this.ensure();
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(140 + pow * 95, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(36, c.currentTime + 0.09);
    g.gain.setValueAtTime(0.24 * pow + 0.07, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.11);
    o.connect(g);
    g.connect(c.destination);
    o.start();
    o.stop(c.currentTime + 0.12);
  }

  post() {
    const c = this.ensure();
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(540, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(210, c.currentTime + 0.25);
    g.gain.setValueAtTime(0.22, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.28);
    o.connect(g);
    g.connect(c.destination);
    o.start();
    o.stop(c.currentTime + 0.29);
  }

  whistle(long = false) {
    const c = this.ensure();
    if (!c) return;
    const dur = long ? 0.52 : 0.22;
    const o = c.createOscillator();
    const lfo = c.createOscillator();
    const lg = c.createGain();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(2720, c.currentTime);
    lfo.frequency.value = 34;
    lg.gain.value = 140;
    lfo.connect(lg);
    lg.connect(o.frequency);
    g.gain.setValueAtTime(0.001, c.currentTime);
    g.gain.linearRampToValueAtTime(0.11, c.currentTime + 0.02);
    g.gain.setValueAtTime(0.09, c.currentTime + dur - 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start();
    lfo.start();
    o.stop(c.currentTime + dur + 0.02);
    lfo.stop(c.currentTime + dur + 0.02);
  }

  cheer(dur = 2.0) {
    const c = this.ensure();
    if (!c) return;
    const buf = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.48;
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 720;
    f.Q.value = 0.65;
    const g = c.createGain();
    g.gain.setValueAtTime(0.001, c.currentTime);
    g.gain.linearRampToValueAtTime(0.22, c.currentTime + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    src.connect(f);
    f.connect(g);
    g.connect(c.destination);
    src.start();
  }

  toggle() {
    this.muted = !this.muted;
    if (this.muted && this.ambience && this.ctx) {
      this.ambience.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
    } else if (!this.muted) {
      if (!this.ambience) this.startAmbience();
      else this.setCrowdIntensity(0.2);
    }
    return this.muted;
  }
}

export const SFX = new SoundEngine();
