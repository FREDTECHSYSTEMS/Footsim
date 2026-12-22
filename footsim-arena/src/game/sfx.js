class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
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

  cheer(dur = 1.8) {
    const c = this.ensure();
    if (!c) return;
    const buf = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.45;
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 650;
    f.Q.value = 0.7;
    const g = c.createGain();
    g.gain.setValueAtTime(0.001, c.currentTime);
    g.gain.linearRampToValueAtTime(0.17, c.currentTime + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    src.connect(f);
    f.connect(g);
    g.connect(c.destination);
    src.start();
  }

  toggle() {
    this.muted = !this.muted;
    return this.muted;
  }
}

export const SFX = new SoundEngine();
