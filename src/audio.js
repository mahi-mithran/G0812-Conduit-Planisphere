// Procedural Web Audio sound effects (zero dependencies, safe no-op when AudioContext is unavailable).
const THEME_ROOTS = {
  blue: 110,
  amber: 123.47,
  green: 98,
  violet: 130.81,
  copper: 87.31,
  gold: 146.83,
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.sfxEnabled = true;
    this.musicEnabled = false;
    this.musicNodes = null;
    this.themeKey = 'blue';
    this.unlocked = false;
  }

  unlock() {
    if (this.unlocked) return;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      if (this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume().catch(() => {});
      this.unlocked = true;
      if (this.musicEnabled) this.startMusic();
    } catch {
      this.ctx = null;
    }
  }

  setSfxEnabled(on) {
    this.sfxEnabled = !!on;
  }

  setMusicEnabled(on) {
    this.musicEnabled = !!on;
    if (this.musicEnabled) this.startMusic();
    else this.stopMusic();
  }

  setTheme(themeKey) {
    this.themeKey = themeKey || 'blue';
    if (!this.musicNodes || !this.ctx) return;
    const root = THEME_ROOTS[this.themeKey] || 110;
    const now = this.ctx.currentTime;
    try {
      this.musicNodes.o1.frequency.setTargetAtTime(root, now, 0.8);
      this.musicNodes.o2.frequency.setTargetAtTime(root * 1.5, now, 0.8);
    } catch { /* ignore */ }
  }

  startMusic() {
    if (!this.musicEnabled || !this.ctx || this.musicNodes || this.ctx.state === 'closed') return;
    try {
      const root = THEME_ROOTS[this.themeKey] || 110;
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const flt = this.ctx.createBiquadFilter();
      const master = this.ctx.createGain();
      o1.type = 'sine'; o1.frequency.value = root;
      o2.type = 'triangle'; o2.frequency.value = root * 1.5;
      flt.type = 'lowpass'; flt.frequency.value = 320;
      lfo.type = 'sine'; lfo.frequency.value = 0.14;
      lfoGain.gain.value = 110;
      master.gain.value = 0.0001;
      master.gain.linearRampToValueAtTime(0.032, this.ctx.currentTime + 1.2);
      lfo.connect(lfoGain); lfoGain.connect(flt.frequency);
      o1.connect(flt); o2.connect(flt); flt.connect(master); master.connect(this.ctx.destination);
      o1.start(); o2.start(); lfo.start();
      this.musicNodes = { o1, o2, lfo, master };
    } catch {
      this.musicNodes = null;
    }
  }

  stopMusic() {
    const n = this.musicNodes;
    if (!n) return;
    this.musicNodes = null;
    try {
      const now = this.ctx ? this.ctx.currentTime : 0;
      if (this.ctx) n.master.gain.setTargetAtTime(0.0001, now, 0.15);
      setTimeout(() => {
        try { n.o1.stop(); n.o2.stop(); n.lfo.stop(); } catch { /* ignore */ }
      }, 450);
    } catch { /* ignore */ }
  }

  tone(freq, dur, type = 'sine', gain = 0.08, delay = 0, slideTo = null) {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gain, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch { /* ignore audio errors */ }
  }

  noise(dur, gain = 0.05, filterFreq = 900) {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state === 'closed') return;
    try {
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(filterFreq, this.ctx.currentTime);
      flt.frequency.exponentialRampToValueAtTime(filterFreq * 0.25, this.ctx.currentTime + dur);
      const g = this.ctx.createGain();
      const now = this.ctx.currentTime;
      g.gain.setValueAtTime(gain, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + dur + 0.02);
    } catch { /* ignore audio errors */ }
  }

  playAction(type) {
    this.unlock();
    if (type === 'select') this.tone(520, 0.045, 'triangle', 0.035, 0, 620);
    else if (type === 'spin') this.tone(240, 0.055, 'triangle', 0.045, 0, 180);
  }

  handle(e) {
    if (!this.sfxEnabled) return;
    switch (e.type) {
      case 'reveal':
        this.tone(520 + (e.n || 1) * 75, 0.14, 'sine', 0.045);
        break;
      case 'snap':
        if (e.exact) {
          this.tone(660, 0.16, 'sine', 0.07, 0);
          this.tone(990, 0.22, 'triangle', 0.06, 0.05);
        } else {
          this.tone(290, 0.07, 'triangle', 0.045, 0, 210);
        }
        break;
      case 'constellation':
        this.tone(440, 0.26, 'sine', 0.07, 0);
        this.tone(554.37, 0.28, 'sine', 0.06, 0.06);
        this.tone(659.25, 0.34, 'triangle', 0.06, 0.12);
        break;
      case 'portal':
        this.tone(330, 0.48, 'sine', 0.08, 0, 660);
        this.tone(659.25, 0.55, 'triangle', 0.065, 0.08, 987.77);
        this.tone(1318.5, 0.4, 'sine', 0.04, 0.18);
        break;
      case 'flush':
        this.noise(0.38, 0.06, 1400);
        this.tone(300, 0.25, 'sine', 0.035, 0, 620);
        break;
      case 'surgeWarn':
        this.tone(820, 0.11, 'square', 0.035, 0, 640);
        this.tone(820, 0.1, 'square', 0.03, 0.14, 640);
        break;
      case 'surgeHit':
        this.tone(140, 0.24, 'sawtooth', 0.08, 0, 58);
        this.noise(0.16, 0.05, 500);
        break;
      case 'fizzle':
        this.tone(740, 0.16, 'sine', 0.05, 0, 1080);
        break;
      case 'levelDone':
        this.tone(523.25, 0.25, 'triangle', 0.07, 0);
        this.tone(659.25, 0.25, 'triangle', 0.07, 0.1);
        this.tone(783.99, 0.4, 'sine', 0.08, 0.2);
        break;
      case 'win':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.45, 'triangle', 0.075, i * 0.11));
        break;
      case 'lose':
        this.tone(240, 0.35, 'sawtooth', 0.06, 0, 160);
        this.tone(180, 0.5, 'sawtooth', 0.06, 0.18, 92);
        break;
      default:
        break;
    }
  }
}
