/* Audio: Glocke, Beeps, Musik-Engine, Sprache */
let AC = null;
function ac() { try { if (!AC) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; AC = new C(); } if (AC.state === 'suspended') AC.resume(); return AC; } catch (e) { return null; } }
function bell(n = 1, when) {
  const c = ac(); if (!c) return;
  for (let k = 0; k < n; k++) {
    const t0 = (when || c.currentTime) + 0.02 + k * 0.4;
    [[620, 0.35], [1243, 0.16], [1867, 0.09], [2512, 0.05]].forEach(([f, g]) => {
      const o = c.createOscillator(), gn = c.createGain(); o.frequency.value = f;
      gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(g, t0 + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.8);
      o.connect(gn).connect(c.destination); o.start(t0); o.stop(t0 + 1.9);
    });
  }
}
function beep(f = 880, when) {
  const c = ac(); if (!c) return; const t0 = (when || c.currentTime) + 0.01;
  const o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.08, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
  o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + 0.14);
}
let NOISE = null;
function noiseBuf(c) { if (NOISE) return NOISE; const b = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; NOISE = b; return b; }

const BASS = [[55, 55, 65.4, 49], [55, 43.65, 65.4, 49], [41.2, 49, 55, 55]];
class Music {
  constructor(bpm, style) { this.bpm = bpm; this.style = style % 3; this.vol = 0.6; this.on = true; this.step = 0; this.next = 0; this.timer = null; this.soft = false; this.sfx = true; }
  start(fromBeat = 0) {
    const c = ac(); if (!c) return;
    this.c = c;
    if (!this.master) { this.master = c.createGain(); this.master.connect(c.destination); }
    this.master.gain.value = this.on ? this.vol : 0;
    this.step = Math.round(fromBeat * 4); this.next = c.currentTime + 0.06;
    clearInterval(this.timer); this.timer = setInterval(() => this.tick(), 25);
    return this.next - fromBeat * 60 / this.bpm;
  }
  stop() { clearInterval(this.timer); this.timer = null; }
  setVol(v) { this.vol = v; if (this.master) this.master.gain.value = this.on ? v : 0; }
  tick() {
    const c = this.c, s16 = 60 / this.bpm / 4;
    while (this.next < c.currentTime + 0.12) { this.play(this.step, this.next); this.step++; this.next += s16; }
  }
  play(step, t) {
    const c = this.c, m = this.master, st = step % 16, bar = Math.floor(step / 16), soft = this.soft ? 0.4 : 1;
    const kickPat = [[0, 4, 8, 12], [0, 6, 8, 11], [0, 3, 8, 10, 12]][this.style];
    const snarePat = [4, 12];
    if (kickPat.includes(st)) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); g.gain.setValueAtTime(0.9 * soft, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(g).connect(m); o.start(t); o.stop(t + 0.32); }
    if (snarePat.includes(st) && !this.soft) { const n = c.createBufferSource(); n.buffer = noiseBuf(c); const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1500; const g = c.createGain(); g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16); n.connect(f).connect(g).connect(m); n.start(t); n.stop(t + 0.18); }
    if (st % 2 === 0 || this.style === 2) { const n = c.createBufferSource(); n.buffer = noiseBuf(c); const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = c.createGain(); const v = (st % 4 === 2 ? 0.14 : 0.07) * soft; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); n.connect(f).connect(g).connect(m); n.start(t); n.stop(t + 0.06); }
    const bassSteps = [[0, 3, 8, 11], [0, 7, 8, 14], [0, 2, 6, 8, 10, 14]][this.style];
    if (bassSteps.includes(st)) {
      const fr = BASS[this.style][bar % 4];
      const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = fr * (st === 8 && this.style === 1 ? 2 : 1);
      f.type = 'lowpass'; f.frequency.value = 420; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22 * soft, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      o.connect(f).connect(g).connect(m); o.start(t); o.stop(t + 0.24);
    }
    if (st === 0 && bar % 2 === 0 && !this.soft) {
      const fr = BASS[this.style][bar % 4] * 4;
      [1, 1.2, 1.5].forEach(mul => { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = fr * mul; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + 0.2); g.gain.exponentialRampToValueAtTime(0.001, t + 60 / this.bpm * 4); o.connect(g).connect(m); o.start(t); o.stop(t + 60 / this.bpm * 4); });
    }
  }
  hit(t, kind) {
    if (!this.sfx || !this.c) return;
    const c = this.c, n = c.createBufferSource(); n.buffer = noiseBuf(c);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = kind === 'kick' ? 300 : 650; f.Q.value = 1.2;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55, t + 0.005); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    n.connect(f).connect(g).connect(c.destination); n.start(t); n.stop(t + 0.14);
  }
}

/* ================= Sprache ================= */
const VOICE = { on: true, rate: 1.1 };
function speak(text, rate) {
  if (typeof text !== "string") return;
  try {
    if (!VOICE.on) return; const s = window.speechSynthesis; if (!s || !text) return;
    const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; u.rate = rate || VOICE.rate;
    s.cancel(); s.speak(u);
  } catch (e) { }
}
export { ac, bell, beep, Music, speak, VOICE };
export const getAC = () => AC;
