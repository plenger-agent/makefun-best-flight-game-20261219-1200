// sound-synth.js — every sound is synthesised live with WebAudio:
// radial engine, slipstream, ring chime, parcel whistle, touchdown thump,
// splash, stall buzzer and the delivered-mail fanfare. No audio files.

export class SoundSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = "square";
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = "lowpass";
    this.engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();

    // Slipstream: filtered noise, loudness follows airspeed.
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.windSource = ctx.createBufferSource();
    this.windSource.buffer = noise;
    this.windSource.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = "bandpass";
    this.windFilter.frequency.value = 700;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.windSource.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    this.windSource.start();
  }

  updateEngine(throttle, speed, running) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = running ? 42 + throttle * 88 : 0;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(rpm * 0.5 + 2, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(300 + throttle * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(running ? 0.05 + throttle * 0.13 : 0, t, 0.12);
    this.windGain.gain.setTargetAtTime(Math.min(0.16, speed / 620), t, 0.2);
    this.windFilter.frequency.setTargetAtTime(420 + speed * 9, t, 0.2);
  }

  tone(freq, dur, type = "sine", gain = 0.22, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const start = ctx.currentTime + when;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(gain, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(start); osc.stop(start + dur + 0.05);
  }

  noiseBurst(dur, gain, filterFreq) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter); filter.connect(g); g.connect(this.master);
    src.start();
  }

  ringChime(centred) {
    this.tone(centred ? 1175 : 880, 0.34, "sine", 0.26);
    this.tone(centred ? 1568 : 1175, 0.42, "sine", 0.22, 0.09);
    if (centred) this.tone(2093, 0.5, "sine", 0.18, 0.18);
  }

  parcelWhistle() { this.tone(1500, 0.85, "sine", 0.1, 0, 620); }
  dropHit() { this.tone(659, 0.22, "triangle", 0.26); this.tone(988, 0.36, "triangle", 0.24, 0.11); }
  touchdownThump(firm) { this.noiseBurst(firm ? 0.32 : 0.18, firm ? 0.5 : 0.3, 240); }
  crashBang() { this.noiseBurst(0.8, 0.75, 500); this.tone(72, 0.8, "sine", 0.5, 0, 38); }
  splash() { this.noiseBurst(0.9, 0.55, 1100); }
  stallBuzzer() { this.tone(196, 0.34, "square", 0.13); this.tone(196, 0.34, "square", 0.13, 0.42); }
  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.5, "triangle", 0.26, i * 0.13));
    this.tone(1319, 0.85, "triangle", 0.24, 0.55);
  }
  click() { this.tone(740, 0.07, "triangle", 0.16); }
}
