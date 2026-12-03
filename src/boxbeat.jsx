const { useState, useEffect, useRef, useMemo } = React;

/* ================= Helpers ================= */
const LS = 'boxbeat_v1';
const z2 = n => String(n).padStart(2, '0');
const todayKey = (d = new Date()) => d.getFullYear() + '-' + z2(d.getMonth() + 1) + '-' + z2(d.getDate());
const keyToDate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = keyToDate(k); d.setDate(d.getDate() + n); return todayKey(d); };
const wdIdx = d => { const w = d.getDay(); return w === 0 ? 7 : w; };
const weekStart = k => addDays(k, -(wdIdx(keyToDate(k)) - 1));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fmt = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + z2(s % 60); };
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
function rng(seed) { let h = 2166136261; for (const c of String(seed)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }

/* ================= Audio ================= */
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
  try {
    if (!VOICE.on) return; const s = window.speechSynthesis; if (!s || !text) return;
    const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; u.rate = rate || VOICE.rate;
    s.cancel(); s.speak(u);
  } catch (e) { }
}

/* ================= Bewegungen ================= */
const MOVES = {
  jab: { n: 'Jab', num: '1', kind: 'punch', say: 'Jab', g: 'Schläge', d: 'Die schnelle Gerade mit der vorderen Hand.', cues: ['Vordere Faust gerade nach vorne', 'Am Ende Faust drehen', 'Sofort zurück an die Wange'] },
  cross: { n: 'Cross', num: '2', kind: 'punch', say: 'Cross', g: 'Schläge', d: 'Die kräftige Gerade mit der hinteren Hand.', cues: ['Hinteren Fuss eindrehen', 'Hüfte und Schulter drehen mit', 'Vordere Hand bleibt am Kinn'] },
  lhook: { n: 'Haken vorne', num: '3', kind: 'punch', say: 'Haken', g: 'Schläge', d: 'Seitlicher Schlag mit der vorderen Hand.', cues: ['Ellbogen hoch, Arm wie ein Haken', 'Drehung aus Hüfte und vorderem Fuss', 'Kurz und kompakt'] },
  rhook: { n: 'Haken hinten', num: '4', kind: 'punch', say: 'Haken hinten', g: 'Schläge', d: 'Seitlicher Schlag mit der hinteren Hand.', cues: ['Hinteren Fuss eindrehen', 'Ellbogen auf Schulterhöhe', 'Danach zurück in die Deckung'] },
  lupper: { n: 'Uppercut vorne', num: '5', kind: 'punch', say: 'Uppercut', g: 'Schläge', d: 'Aufwärtshaken mit der vorderen Hand.', cues: ['Leicht in die Knie', 'Aus den Beinen nach oben', 'Handfläche zeigt zu dir'] },
  rupper: { n: 'Uppercut hinten', num: '6', kind: 'punch', say: 'Uppercut hinten', g: 'Schläge', d: 'Aufwärtshaken mit der hinteren Hand.', cues: ['Hüfte nach vorne drehen', 'Faust von unten nach oben', 'Nicht weit ausholen'] },
  duck: { n: 'Ducken', num: 'D', kind: 'def', say: 'Ducken', g: 'Abwehr', d: 'Mit den Knien unter einem Schlag durchtauchen.', cues: ['Knie beugen, Rücken gerade', 'Hände bleiben oben', 'Augen nach vorne'] },
  slip: { n: 'Pendeln', num: 'P', kind: 'def', say: 'Pendeln', g: 'Abwehr', d: 'Kopf zur Seite aus der Schlaglinie bewegen.', cues: ['Nur eine Kopfbreite', 'Bewegung aus Hüfte und Knie', 'Sofort zurückschlagen'] },
  fkick: { n: 'Frontkick', num: 'F', kind: 'kick', beats: 2, say: 'Frontkick', g: 'Kicks', d: 'Stossender Tritt nach vorne mit dem vorderen Bein.', cues: ['Knie hochziehen', 'Mit der Ferse nach vorne stossen', 'Bein schnell zurück'] },
  rkick: { n: 'Roundkick', num: 'R', kind: 'kick', beats: 2, say: 'Roundkick', g: 'Kicks', d: 'Halbkreis-Tritt mit dem hinteren Bein.', cues: ['Auf dem Standbein eindrehen', 'Mit dem Schienbein treffen', 'Hände oben lassen'] },
  knee: { n: 'Knie', num: 'K', kind: 'kick', say: 'Knie', g: 'Kicks', d: 'Hinteres Knie kräftig nach vorne-oben ziehen.', cues: ['Hüfte nach vorne schieben', 'Hände ziehen nach unten', 'Standbein stabil'] },
  squat: { n: 'Kniebeugen', kind: 'func', beats: 2, say: 'Kniebeugen', g: 'Fitness', d: 'Tief in die Hocke und wieder hoch.', cues: ['Fersen am Boden', 'Po nach hinten', 'Rücken gerade'] },
  pushup: { n: 'Liegestütze', kind: 'func', beats: 2, base: 'plank', say: 'Liegestütze', g: 'Fitness', d: 'Brust zum Boden, Körper gerade wie ein Brett.', cues: ['Hände unter den Schultern', 'Körper bleibt gerade', 'Auch auf den Knien erlaubt'] },
  situp: { n: 'Sit-ups', kind: 'func', beats: 2, base: 'lie', say: 'Sit-ups', g: 'Fitness', d: 'Aus der Rückenlage den Oberkörper aufrichten.', cues: ['Füsse am Boden', 'Aus dem Bauch hochkommen', 'Langsam ablegen'] },
  jack: { n: 'Hampelmann', kind: 'func', beats: 1, say: 'Hampelmann', g: 'Fitness', d: 'Springen mit Armen und Beinen auseinander.', cues: ['Locker auf den Ballen', 'Arme über den Kopf', 'Gleichmässiger Rhythmus'] },
  burpee: { n: 'Burpees', kind: 'func', beats: 4, say: 'Burpees', g: 'Fitness', d: 'Hocke, Brett, Hocke, Sprung – alles in einem.', cues: ['Hände neben die Füsse', 'Beine nach hinten springen', 'Explosiv hochspringen'] },
};
const MOVE_GROUPS = ['Schläge', 'Abwehr', 'Kicks', 'Fitness'];

/* ================= Avatar (Seitenansicht, schaut nach rechts) ================= */
const GUARD = { hip: [100, 150], chest: [104, 98], head: [110, 68], lf: [136, 80], rf: [124, 84], lfoot: [132, 242], rfoot: [72, 242], bL: 1, bR: 1, bLL: -1, bRL: -1 };
const PLANK = { hip: [98, 198], chest: [146, 188], head: [172, 182], lf: [152, 244], rf: [144, 244], lfoot: [30, 238], rfoot: [36, 241], bL: -1, bR: -1, bLL: 1, bRL: 1 };
const LIE = { hip: [104, 232], chest: [64, 232], head: [38, 228], lf: [84, 222], rf: [80, 226], lfoot: [158, 242], rfoot: [152, 242], bL: 1, bR: 1, bLL: -1, bRL: -1 };
const POSES = {
  jab: [{ lf: [180, 84], chest: [107, 98], head: [113, 68] }],
  cross: [{ rf: [180, 86], chest: [114, 98], head: [120, 68], rfoot: [78, 240] }],
  lhook: [{ lf: [152, 74], chest: [100, 98], head: [106, 70], bL: -1 }],
  rhook: [{ rf: [158, 76], chest: [116, 98], head: [122, 68], bR: -1 }],
  lupper: [{ lf: [150, 60], hip: [100, 156], chest: [105, 104], head: [111, 74] }],
  rupper: [{ rf: [152, 60], chest: [112, 102], head: [118, 72], hip: [100, 154] }],
  duck: [{ hip: [98, 174], chest: [104, 124], head: [112, 96], lf: [138, 106], rf: [126, 110] }],
  slip: [{ chest: [96, 100], head: [97, 73], lf: [128, 82], rf: [116, 86] }],
  fkick: [{ lfoot: [150, 172], hip: [96, 150], chest: [94, 98], head: [98, 68] }, { lfoot: [192, 150], hip: [92, 150], chest: [88, 100], head: [90, 70] }],
  rkick: [{ rfoot: [120, 170], hip: [100, 150], chest: [96, 102], head: [98, 72] }, { rfoot: [186, 112], hip: [100, 150], chest: [82, 106], head: [80, 78], lf: [116, 88], rf: [104, 94] }],
  knee: [{ rfoot: [118, 198], hip: [104, 148], chest: [110, 96], head: [116, 66], lf: [152, 104], rf: [150, 108] }],
  squat: [{ hip: [92, 196], chest: [114, 144], head: [126, 116], lf: [156, 132], rf: [152, 136] }],
  pushup: [{ hip: [100, 214], chest: [146, 216], head: [172, 212] }],
  situp: [{ chest: [114, 194], head: [124, 168], lf: [128, 200], rf: [124, 204] }],
  jack: [{ lf: [112, 22], rf: [100, 24], lfoot: [154, 242], rfoot: [52, 242], bL: -1, bR: -1, hip: [100, 146], chest: [104, 94], head: [110, 64] }],
  burpee: [{ hip: [92, 196], chest: [114, 144], head: [126, 116], lf: [140, 238], rf: [134, 238], bL: -1, bR: -1 }, { ...PLANK }, { hip: [92, 196], chest: [114, 144], head: [126, 116], lf: [140, 238], rf: [134, 238], bL: -1, bR: -1 }, { lf: [112, 26], rf: [100, 28], bL: -1, bR: -1, hip: [100, 138], chest: [104, 86], head: [110, 56], lfoot: [130, 230], rfoot: [76, 230] }],
};
const baseOf = mv => mv && MOVES[mv].base === 'plank' ? PLANK : mv && MOVES[mv].base === 'lie' ? LIE : GUARD;
const PT = ['hip', 'chest', 'head', 'lf', 'rf', 'lfoot', 'rfoot'];
function mix(a, b, t) { const o = {}; PT.forEach(k => { o[k] = [lerp(a[k][0], b[k][0], t), lerp(a[k][1], b[k][1], t)]; });['bL', 'bR', 'bLL', 'bRL'].forEach(k => { o[k] = t < 0.5 ? a[k] : b[k]; }); return o; }
function full(base, p) { return { ...base, ...p }; }
function poseAt(mv, ph) {
  const base = baseOf(mv);
  if (!mv || ph < 0 || ph >= 1) return base;
  const seq = POSES[mv].map(p => full(base, p));
  if (seq.length === 1) {
    if (ph < 0.32) return mix(base, seq[0], ease(ph / 0.32));
    if (ph < 0.55) return seq[0];
    return mix(seq[0], base, ease((ph - 0.55) / 0.45));
  }
  const frames = [base, ...seq, base], segs = frames.length - 1, x = ph * segs, i = Math.min(segs - 1, Math.floor(x));
  return mix(frames[i], frames[i + 1], ease(x - i));
}
function ik(S, T, a, b, dir) {
  let dx = T[0] - S[0], dy = T[1] - S[1], d = Math.hypot(dx, dy);
  const max = a + b - 0.5;
  if (d > max) { T = [S[0] + dx / d * max, S[1] + dy / d * max]; dx = T[0] - S[0]; dy = T[1] - S[1]; d = max; }
  d = Math.max(d, 1);
  const A = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), base = Math.atan2(dy, dx), ang = base + dir * A;
  return [[S[0] + a * Math.cos(ang), S[1] + a * Math.sin(ang)], T];
}
const SKINS = ['#f1c7a5', '#d9a47c', '#b67b52', '#8a5636', '#5c3a24'];
const GLOVES = ['#ff3b3b', '#2b6cff', '#111111', '#ffffff', '#ffb020', '#e0479e'];
const SHORTS = ['#111111', '#ff3b3b', '#2b6cff', '#ffb020', '#23d5f5', '#ffffff'];
const HAIR = ['#1a1310', '#4a2f1f', '#a0703a', '#d8b46a', '#888888'];

const Avatar = React.forwardRef(function Avatar({ look, mirror, className, initial }, ref) {
  const g = useRef({});
  const L = { skin: 0, glove: 0, shorts: 0, hair: 'short', hairC: 0, beard: false, glasses: false, ...(look || {}) };
  const skin = SKINS[L.skin] || SKINS[0], glove = GLOVES[L.glove] || GLOVES[0], shorts = SHORTS[L.shorts] || SHORTS[0], hairC = HAIR[L.hairC] || HAIR[0];
  const draw = p => {
    const e = g.current; if (!e.torso) return;
    const sL = [p.chest[0] + 3, p.chest[1] + 4], sR = [p.chest[0] - 6, p.chest[1] + 4];
    const hL = [p.hip[0] + 5, p.hip[1]], hR = [p.hip[0] - 5, p.hip[1]];
    const [eL, fL] = ik(sL, p.lf, 31, 31, p.bL), [eR, fR] = ik(sR, p.rf, 31, 31, p.bR);
    const [kL, tL] = ik(hL, p.lfoot, 47, 47, p.bLL), [kR, tR] = ik(hR, p.rfoot, 47, 47, p.bRL);
    const set = (el, a, b) => { el.setAttribute('x1', a[0]); el.setAttribute('y1', a[1]); el.setAttribute('x2', b[0]); el.setAttribute('y2', b[1]); };
    set(e.rThigh, hR, kR); set(e.rShin, kR, tR); set(e.rThighS, hR, [lerp(hR[0], kR[0], 0.55), lerp(hR[1], kR[1], 0.55)]);
    e.rFoot.setAttribute('cx', tR[0] + 5); e.rFoot.setAttribute('cy', tR[1] + 2);
    set(e.rUp, sR, eR); set(e.rFore, eR, fR); e.rGlove.setAttribute('cx', fR[0]); e.rGlove.setAttribute('cy', fR[1]);
    set(e.torso, p.chest, p.hip);
    e.shorts.setAttribute('cx', p.hip[0]); e.shorts.setAttribute('cy', p.hip[1] + 4);
    e.neck.setAttribute('x1', p.chest[0]); e.neck.setAttribute('y1', p.chest[1]); e.neck.setAttribute('x2', p.head[0]); e.neck.setAttribute('y2', p.head[1]);
    e.head.setAttribute('transform', `translate(${p.head[0]} ${p.head[1]}) rotate(${Math.atan2(p.head[0] - p.chest[0], p.chest[1] - p.head[1]) * 57})`);
    set(e.lThigh, hL, kL); set(e.lShin, kL, tL); set(e.lThighS, hL, [lerp(hL[0], kL[0], 0.55), lerp(hL[1], kL[1], 0.55)]);
    e.lFoot.setAttribute('cx', tL[0] + 5); e.lFoot.setAttribute('cy', tL[1] + 2);
    set(e.lUp, sL, eL); set(e.lFore, eL, fL); e.lGlove.setAttribute('cx', fL[0]); e.lGlove.setAttribute('cy', fL[1]);
  };
  useEffect(() => { draw(initial || GUARD); }, [look]);
  React.useImperativeHandle(ref, () => ({ draw }));
  const r = k => el => { g.current[k] = el; };
  return (
    <svg viewBox="0 0 220 260" className={className} aria-hidden="true">
      <ellipse cx="105" cy="248" rx="70" ry="7" fill="#000" opacity="0.45" />
      <g transform={mirror ? 'translate(210 0) scale(-1 1)' : ''}>
        <g opacity="0.72">
          <line ref={r('rThigh')} stroke={skin} strokeWidth="17" strokeLinecap="round" />
          <line ref={r('rThighS')} stroke={shorts} strokeWidth="21" strokeLinecap="round" />
          <line ref={r('rShin')} stroke={skin} strokeWidth="14" strokeLinecap="round" />
          <ellipse ref={r('rFoot')} rx="12" ry="6" fill="#1d1d22" />
          <line ref={r('rUp')} stroke={skin} strokeWidth="12" strokeLinecap="round" />
          <line ref={r('rFore')} stroke={skin} strokeWidth="11" strokeLinecap="round" />
          <circle ref={r('rGlove')} r="11.5" fill={glove} />
        </g>
        <line ref={r('torso')} stroke={skin} strokeWidth="30" strokeLinecap="round" />
        <ellipse ref={r('shorts')} rx="18" ry="13" fill={shorts} />
        <line ref={r('neck')} stroke={skin} strokeWidth="10" strokeLinecap="round" />
        <g ref={r('head')}>
          <ellipse cx="0" cy="0" rx="14" ry="16" fill={skin} />
          {L.hair === 'short' && <path d="M-14 -2 Q-14 -18 2 -17 Q13 -16 13 -6 L9 -9 Q0 -12 -8 -6 Z" fill={hairC} />}
          {L.hair === 'long' && <path d="M-15 8 Q-17 -18 2 -17 Q14 -16 13 -6 L8 -9 Q-2 -11 -7 -4 L-9 12 Z" fill={hairC} />}
          {L.hair === 'bun' && <><path d="M-14 -2 Q-14 -18 2 -17 Q13 -16 13 -6 L9 -9 Q0 -12 -8 -6 Z" fill={hairC} /><circle cx="-14" cy="-12" r="6" fill={hairC} /></>}
          {L.beard && <path d="M-4 8 Q2 18 13 7 L13 3 Q4 10 -2 4 Z" fill={hairC} />}
          {L.glasses && <><rect x="5" y="-5" width="9" height="6" rx="2" fill="none" stroke="#111" strokeWidth="1.8" /><line x1="-6" y1="-3" x2="5" y2="-3" stroke="#111" strokeWidth="1.5" /></>}
          <circle cx="9" cy="-3" r="1.4" fill="#111" />
        </g>
        <line ref={r('lThigh')} stroke={skin} strokeWidth="17" strokeLinecap="round" />
        <line ref={r('lThighS')} stroke={shorts} strokeWidth="21" strokeLinecap="round" />
        <line ref={r('lShin')} stroke={skin} strokeWidth="14" strokeLinecap="round" />
        <ellipse ref={r('lFoot')} rx="12" ry="6" fill="#26262c" />
        <line ref={r('lUp')} stroke={skin} strokeWidth="12" strokeLinecap="round" />
        <line ref={r('lFore')} stroke={skin} strokeWidth="11" strokeLinecap="round" />
        <circle ref={r('lGlove')} r="12.5" fill={glove} stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" />
      </g>
    </svg>
  );
});

function MoveDemo({ mv, look, mirror, className, bpm = 84 }) {
  const ref = useRef(null);
  useEffect(() => {
    let raf, t0 = performance.now();
    const B = 60 / bpm, len = (MOVES[mv].beats || 1) * B, cycle = len + B;
    const loop = now => { const t = ((now - t0) / 1000) % cycle; const p = t < len ? poseAt(mv, t / len) : baseOf(mv); ref.current && ref.current.draw(p); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [mv, look, mirror]);
  return <Avatar ref={ref} look={look} mirror={mirror} className={className} initial={baseOf(mv)} />;
}

/* ================= Workouts ================= */
const CATS = {
  box: { n: 'Boxen', icon: '🥊', col: '#ff6a2b', grad: 'linear-gradient(135deg,#ff6a2b 0%,#7a1d0c 100%)' },
  kick: { n: 'Kickboxen', icon: '🦵', col: '#23d5f5', grad: 'linear-gradient(135deg,#1a9fd1 0%,#0b2b52 100%)' },
  fit: { n: 'Fitboxing', icon: '🔥', col: '#e0479e', grad: 'linear-gradient(135deg,#e0479e 0%,#4b0f3a 100%)' },
};
const LEVELS = ['Anfänger', 'Mittel', 'Profi'];
const POOLS = {
  b0: [['jab'], ['jab', 'jab'], ['jab', 'cross'], ['cross'], ['jab', 'jab', 'cross'], ['jab', 'cross', 'jab']],
  b1: [['jab', 'cross'], ['jab', 'cross', 'lhook'], ['lhook', 'cross'], ['jab', 'cross', 'lhook', 'cross'], ['jab', 'lhook'], ['cross', 'lhook', 'cross'], ['jab', 'jab', 'cross', 'lhook']],
  b1d: [['jab', 'cross', 'slip'], ['slip', 'cross'], ['duck', 'lhook'], ['jab', 'cross', 'duck'], ['slip', 'lhook', 'cross'], ['jab', 'duck', 'lhook', 'cross']],
  b2: [['jab', 'cross', 'lupper', 'cross'], ['lhook', 'rhook', 'lhook'], ['jab', 'rupper', 'lhook', 'cross'], ['cross', 'lhook', 'rupper'], ['jab', 'cross', 'lhook', 'rhook', 'cross'], ['slip', 'cross', 'lhook', 'rupper'], ['duck', 'lhook', 'rhook', 'cross'], ['lupper', 'rupper', 'lhook', 'cross']],
  k0: [['jab', 'cross'], ['fkick'], ['knee'], ['jab', 'knee'], ['jab', 'cross', 'fkick'], ['cross', 'knee']],
  k1: [['jab', 'cross', 'rkick'], ['lhook', 'cross', 'knee'], ['fkick', 'jab', 'cross'], ['jab', 'rkick'], ['jab', 'cross', 'lhook', 'knee'], ['rkick', 'cross']],
  k2: [['jab', 'cross', 'lhook', 'rkick'], ['fkick', 'cross', 'lhook', 'cross'], ['jab', 'knee', 'knee'], ['slip', 'cross', 'rkick'], ['lupper', 'cross', 'knee', 'rkick'], ['jab', 'fkick', 'cross', 'rkick']],
};
const W = (id, cat, lv, t, desc, bpm, rounds, work, rest, pool, extra = {}) => ({ id, cat, lv, t, desc, bpm, rounds, work, rest, pool, ...extra });
const WORKOUTS = [
  W('b01', 'box', 0, 'Erste Runde', 'Jab und Cross im Takt – dein Start.', 88, 3, 90, 45, 'b0'),
  W('b02', 'box', 0, 'Jab-Cross-Flow', 'Locker im Rhythmus bleiben.', 94, 4, 90, 45, 'b0'),
  W('b03', 'box', 0, 'Beat-Basics', 'Geraden auf den Beat, Hände hoch.', 98, 4, 120, 45, 'b0'),
  W('b04', 'box', 1, 'Haken-Rhythmus', 'Der Haken kommt dazu.', 102, 5, 120, 40, 'b1'),
  W('b05', 'box', 1, 'Defensive Flow', 'Pendeln und Ducken im Takt.', 100, 5, 120, 40, 'b1d'),
  W('b06', 'box', 1, 'Speed-Kombis', 'Schnellerer Beat, kürzere Pausen.', 110, 6, 90, 30, 'b1'),
  W('b07', 'box', 2, 'Pro Boxing 1', 'Lange Kombinationen mit Uppercuts.', 112, 6, 150, 40, 'b2'),
  W('b08', 'box', 2, 'Pro Boxing 2', 'Haken-Serien unter Druck.', 118, 6, 180, 45, 'b2'),
  W('b09', 'box', 2, 'Championship', '8 Runden – teile dir die Kraft ein.', 116, 8, 180, 50, 'b2'),
  W('k01', 'kick', 0, 'Kick-Start', 'Frontkick und Knie lernen.', 86, 3, 90, 45, 'k0'),
  W('k02', 'kick', 0, 'Knie & Fäuste', 'Schläge plus Knie im Takt.', 92, 4, 90, 45, 'k0'),
  W('k03', 'kick', 1, 'Roundkick-Flow', 'Der Roundkick kommt dazu.', 96, 5, 120, 40, 'k1'),
  W('k04', 'kick', 1, 'Thai-Rhythmus', 'Kombis mit Knie und Kick.', 100, 5, 120, 40, 'k1'),
  W('k05', 'kick', 2, 'Kickbox Pro', 'Lange Kombis mit Kicks.', 104, 6, 150, 40, 'k2'),
  W('k06', 'kick', 2, 'Fight Night', 'Volles Programm, 6 harte Runden.', 108, 6, 180, 45, 'k2'),
  W('f01', 'fit', 0, 'Fitbox Starter', 'Boxen im Wechsel mit Kniebeugen und Hampelmann.', 92, 4, 60, 20, 'b0', { func: ['squat', 'jack'], fdur: 30 }),
  W('f02', 'fit', 0, 'Ganzkörper leicht', 'Boxen, Kniebeugen, Sit-ups.', 94, 4, 60, 20, 'b0', { func: ['squat', 'situp'], fdur: 30 }),
  W('f03', 'fit', 1, 'Fitbox Burn', 'Mehr Tempo, Liegestütze dabei.', 100, 5, 75, 20, 'b1', { func: ['squat', 'pushup', 'jack'], fdur: 40 }),
  W('f04', 'fit', 1, 'Core & Combos', 'Bauch und Schläge im Wechsel.', 100, 5, 75, 20, 'b1d', { func: ['situp', 'squat'], fdur: 40 }),
  W('f05', 'fit', 2, 'Fitbox Inferno', 'Burpees, Liegestütze, Kombis.', 108, 6, 90, 20, 'b2', { func: ['burpee', 'pushup', 'squat'], fdur: 45 }),
  W('f06', 'fit', 2, 'Total Body Fight', 'Kicks plus Fitness – alles drin.', 104, 6, 90, 20, 'k1', { func: ['squat', 'burpee', 'situp'], fdur: 45 }),
];
const FUNC_KCAL = { box: 8, kick: 9, fit: 9 };

function buildTimeline(w, opt) {
  const B = 60 / w.bpm, bar = 4 * B, toBars = s => Math.max(1, Math.round(s / bar)) * bar;
  const r = rng(w.id + (opt.seed || ''));
  const segs = []; let t = 0;
  const prep = toBars(opt.gloves ? 40 : 12);
  segs.push({ type: 'prep', label: 'Bereit machen', start: 0, dur: prep, events: [] }); t = prep;
  const work = toBars(clamp(w.work + (opt.workAdj || 0), 30, 300)), rest = toBars(clamp(w.rest + (opt.restAdj || 0), 10, 120));
  const fdur = w.func ? toBars(w.fdur) : 0;
  const pool = POOLS[w.pool], reps = w.lv === 0 ? 3 : 2;
  for (let i = 0; i < w.rounds; i++) {
    const s = { type: 'box', label: 'Runde ' + (i + 1), round: i + 1, start: t, dur: work, events: [], combos: [] };
    let beat = 2, ci = 0; const total = Math.floor(work / B) - 1;
    while (beat < total) {
      const combo = pool[Math.floor(r() * pool.length)];
      const len = combo.reduce((a, m) => a + (MOVES[m].beats || 1), 0);
      if (beat + len > total) break;
      s.combos.push(combo);
      for (let k = 0; k < reps && beat + len <= total; k++) {
        let b = beat;
        combo.forEach((m, pos) => { s.events.push({ t: t + b * B, mv: m, ci, pos, rep: k, len: (MOVES[m].beats || 1) * B }); b += MOVES[m].beats || 1; });
        beat = b + (len >= 4 ? 2 : 1 + (len < 3 ? 1 : 0));
      }
      beat += 1; ci++;
    }
    segs.push(s); t += work;
    if (w.func && !opt.skipFunc) {
      const ex = w.func[i % w.func.length], mb = MOVES[ex].beats || 1;
      const f = { type: 'func', label: MOVES[ex].n, ex, start: t, dur: fdur, events: [] };
      for (let b = 2; b + mb <= Math.floor(fdur / B); b += mb) f.events.push({ t: t + b * B, mv: ex, len: mb * B });
      segs.push(f); t += fdur;
    }
    if (i < w.rounds - 1) { segs.push({ type: 'rest', label: 'Pause', start: t, dur: rest, events: [] }); t += rest; }
  }
  return { segs, total: t, B };
}
const estDur = (w, opt = {}) => buildTimeline(w, opt).total;

/* ================= Zustand ================= */
const DEFAULT = {
  onboarded: false, name: '', stance: 'o', level: 0, weekGoal: 3, weight: 75,
  look: { skin: 1, glove: 0, shorts: 0, hair: 'short', hairC: 0, beard: false, glasses: false },
  prefs: { voice: 'combo', music: 0.6, sfx: true, numbers: true, gloves: false, skipFunc: false, workAdj: 0, restAdj: 0, photoBg: false },
  photo: null, log: [], fav: [], ach: [],
};
function load() { try { const s = JSON.parse(localStorage.getItem(LS)); if (s && typeof s === 'object') return { ...DEFAULT, ...s, look: { ...DEFAULT.look, ...(s.look || {}) }, prefs: { ...DEFAULT.prefs, ...(s.prefs || {}) }, log: s.log || [], fav: s.fav || [], ach: s.ach || [] }; } catch (e) { } return DEFAULT; }
function useStore() {
  const [s, set] = useState(load);
  useEffect(() => { try { localStorage.setItem(LS, JSON.stringify(s)); } catch (e) { } }, [s]);
  return [s, fn => set(x => typeof fn === 'function' ? fn(x) : fn)];
}
function stats(s) {
  const t = todayKey();
  const days = [...new Set(s.log.map(l => l.d))].sort();
  let streak = 0, k = days.includes(t) ? t : addDays(t, -1);
  while (days.includes(k)) { streak++; k = addDays(k, -1); }
  let best = 0, run = 0, prev = null; days.forEach(d => { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; });
  const ws = weekStart(t);
  const week = s.log.filter(l => l.d >= ws).length;
  const tot = s.log.reduce((a, l) => ({ n: a.n + 1, min: a.min + l.min, p: a.p + l.p, kcal: a.kcal + l.kcal }), { n: 0, min: 0, p: 0, kcal: 0 });
  const done = {}; s.log.forEach(l => { done[l.w] = (done[l.w] || 0) + 1; });
  return { streak, best, week, tot, done, days };
}
const ACH = [
  { id: 'first', icon: '🥇', n: 'Erste Glocke', d: 'Erstes Workout geschafft', ok: (st) => st.tot.n >= 1 },
  { id: 's3', icon: '🔥', n: '3-Tage-Streak', d: '3 Tage am Stück', ok: st => st.best >= 3 },
  { id: 's7', icon: '⚡', n: '7-Tage-Streak', d: 'Eine Woche am Stück', ok: st => st.best >= 7 },
  { id: 's30', icon: '👑', n: '30-Tage-Streak', d: 'Einen Monat am Stück', ok: st => st.best >= 30 },
  { id: 'w10', icon: '💪', n: '10 Workouts', d: '10 Trainings abgeschlossen', ok: st => st.tot.n >= 10 },
  { id: 'w50', icon: '🏆', n: '50 Workouts', d: '50 Trainings abgeschlossen', ok: st => st.tot.n >= 50 },
  { id: 'p1k', icon: '👊', n: '1000 Schläge', d: '1000 Schläge im Takt', ok: st => st.tot.p >= 1000 },
  { id: 'p10k', icon: '💥', n: '10 000 Schläge', d: '10 000 Schläge im Takt', ok: st => st.tot.p >= 10000 },
  { id: 'cats', icon: '🎯', n: 'Allrounder', d: 'Boxen, Kickboxen und Fitboxing gemacht', ok: (st, s) => ['box', 'kick', 'fit'].every(c => s.log.some(l => l.cat === c)) },
  { id: 'pro', icon: '🥋', n: 'Profi-Level', d: 'Ein Profi-Workout geschafft', ok: (st, s) => s.log.some(l => l.lv === 2) },
  { id: 'long', icon: '⏱', n: 'Marathon', d: 'Ein Workout über 30 Minuten', ok: (st, s) => s.log.some(l => l.min >= 30) },
  { id: 'early', icon: '🌅', n: 'Frühaufsteher', d: 'Training vor 8 Uhr', ok: (st, s) => s.log.some(l => l.h < 8) },
];

/* ================= UI-Bausteine ================= */
const Btn = ({ children, onClick, kind = 'fire', className = '', disabled }) => (
  <button disabled={disabled} onClick={onClick} className={'rounded-2xl px-4 py-3.5 font-display text-lg uppercase tracking-wide transition active:scale-[0.98] disabled:opacity-40 ' + ({ fire: 'bg-fire text-white', ghost: 'border border-white/15 text-slate-200', light: 'bg-white text-night' }[kind]) + ' ' + className}>{children}</button>
);
const Toggle = ({ on, onChange, label, sub }) => (
  <button onClick={() => onChange(!on)} className="flex w-full items-center gap-3 py-2 text-left">
    <span className="flex-1"><span className="block text-sm text-slate-100">{label}</span>{sub && <span className="block text-xs text-slate-500">{sub}</span>}</span>
    <span className={'relative h-7 w-12 shrink-0 rounded-full transition ' + (on ? 'bg-fire' : 'bg-white/15')}><span className={'absolute top-1 h-5 w-5 rounded-full bg-white transition-all ' + (on ? 'left-6' : 'left-1')}></span></span>
  </button>
);
const Step = ({ label, value, onChange, fmtv, step = 15, min, max }) => (
  <div className="flex items-center justify-between py-2">
    <span className="text-sm text-slate-100">{label}</span>
    <span className="flex items-center gap-2">
      <button onClick={() => onChange(clamp(value - step, min, max))} className="h-9 w-9 rounded-xl bg-white/10 text-lg">−</button>
      <span className="w-16 text-center font-display text-xl">{fmtv ? fmtv(value) : value}</span>
      <button onClick={() => onChange(clamp(value + step, min, max))} className="h-9 w-9 rounded-xl bg-white/10 text-lg">+</button>
    </span>
  </div>
);
const Sheet = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70" onClick={onClose}>
    <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-card p-5" style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }} onClick={e => e.stopPropagation()}>
      <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-white/20"></div>
      {title && <div className="mb-3 flex items-center justify-between"><h3 className="font-display text-2xl uppercase">{title}</h3><button onClick={onClose} className="h-9 w-9 rounded-full bg-white/10" aria-label="Schliessen">✕</button></div>}
      {children}
    </div>
  </div>
);
const LevelDots = ({ lv }) => <span className="inline-flex gap-0.5">{[0, 1, 2].map(i => <span key={i} className={'h-1.5 w-3 rounded-full ' + (i <= lv ? 'bg-white' : 'bg-white/25')}></span>)}</span>;
function loadPhoto(file, cb) { const url = URL.createObjectURL(file); const img = new Image(); img.onload = () => { const s = Math.min(1, 900 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); cb(c.toDataURL('image/jpeg', 0.75)); }; img.src = url; }

/* ================= Workout-Karte & Details ================= */
function WorkoutCard({ w, s, st, onOpen, wide }) {
  const C = CATS[w.cat], n = st.done[w.id] || 0;
  return (
    <button onClick={() => onOpen(w)} className={'relative shrink-0 overflow-hidden rounded-3xl p-4 text-left transition active:scale-[0.98] ' + (wide ? 'w-full' : 'w-56')} style={{ background: C.grad, minHeight: 150 }}>
      <div className="pointer-events-none absolute -bottom-3 -right-6 h-32 w-32 opacity-40"><MoveDemoStatic mv={w.cat === 'kick' ? 'rkick' : w.cat === 'fit' ? 'squat' : 'cross'} look={s.look} /></div>
      <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-white/80">{C.icon} {C.n} · <LevelDots lv={w.lv} /></div>
      <div className="mt-1 font-display text-2xl uppercase leading-none text-white">{w.t}</div>
      <div className="mt-1 max-w-[75%] text-xs text-white/80">{w.desc}</div>
      <div className="mt-3 flex items-center gap-2 text-xs text-white/90"><span>⏱ {Math.round(estDur(w, s.prefs) / 60)} Min.</span><span>♪ {w.bpm} BPM</span>{n > 0 && <span className="rounded-full bg-white/20 px-2 py-0.5">✓ {n}×</span>}</div>
    </button>
  );
}
function MoveDemoStatic({ mv, look }) { const ref = useRef(null); useEffect(() => { ref.current && ref.current.draw(poseAt(mv, 0.45)); }, [mv, look]); return <Avatar ref={ref} look={look} className="h-full w-full" initial={poseAt(mv, 0.45)} />; }

function WorkoutDetail({ w, s, set, onStart, onClose }) {
  const P = s.prefs, C = CATS[w.cat];
  const setP = patch => set(x => ({ ...x, prefs: { ...x.prefs, ...patch } }));
  const tl = useMemo(() => buildTimeline(w, P), [w, P.workAdj, P.restAdj, P.skipFunc, P.gloves]);
  const moves = [...new Set(POOLS[w.pool].flat().concat(w.func || []))];
  const fav = s.fav.includes(w.id);
  return (
    <Sheet onClose={onClose}>
      <div className="-mx-5 -mt-8 mb-4 rounded-t-[28px] p-5 pt-8" style={{ background: C.grad }}>
        <div className="flex items-start justify-between">
          <div className="text-[11px] uppercase tracking-wider text-white/80">{C.icon} {C.n} · {LEVELS[w.lv]}</div>
          <button onClick={() => set(x => ({ ...x, fav: fav ? x.fav.filter(i => i !== w.id) : [...x.fav, w.id] }))} className="text-2xl" aria-label="Favorit">{fav ? '❤️' : '🤍'}</button>
        </div>
        <div className="font-display text-4xl uppercase leading-none text-white">{w.t}</div>
        <div className="mt-1 text-sm text-white/85">{w.desc}</div>
        <div className="mt-3 flex gap-3 text-sm text-white"><span>⏱ {fmt(tl.total)}</span><span>♪ {w.bpm} BPM</span><span>🔔 {w.rounds} Runden</span></div>
      </div>
      <div className="mb-2 text-xs uppercase tracking-wider text-slate-500">Bewegungen in diesem Workout</div>
      <div className="mb-4 flex flex-wrap gap-1.5">{moves.map(m => <span key={m} className="rounded-full bg-white/10 px-3 py-1 text-xs">{MOVES[m].num && P.numbers ? MOVES[m].num + ' · ' : ''}{MOVES[m].n}</span>)}</div>
      <div className="rounded-2xl bg-card2 px-4 py-2">
        <div className="pt-1 text-xs uppercase tracking-wider text-slate-500">Vor dem Training einstellen</div>
        <Step label="Rundendauer" value={clamp(w.work + P.workAdj, 30, 300)} min={30} max={300} fmtv={fmt} onChange={v => setP({ workAdj: v - w.work })} />
        <Step label="Pausen" value={clamp(w.rest + P.restAdj, 10, 120)} min={10} max={120} fmtv={fmt} onChange={v => setP({ restAdj: v - w.rest })} />
        {w.func && <Toggle on={P.skipFunc} onChange={v => setP({ skipFunc: v })} label="Fitness-Übungen überspringen" sub="Nur die Box-Runden machen" />}
        <Toggle on={s.stance === 's'} onChange={v => set(x => ({ ...x, stance: v ? 's' : 'o' }))} label="Rechtsausleger" sub="Seiten spiegeln" />
        <Toggle on={P.gloves} onChange={v => setP({ gloves: v })} label="Zeit zum Handschuhe anziehen" sub="+30 Sekunden vor dem Start" />
        <Toggle on={P.numbers} onChange={v => setP({ numbers: v })} label="Schläge als Zahlen zeigen" sub="1 = Jab, 2 = Cross …" />
        <div className="py-2">
          <div className="mb-2 text-sm text-slate-100">Sprachansage</div>
          <div className="grid grid-cols-3 gap-1.5">{[['combo', 'Kombi'], ['each', 'Jeder Schlag'], ['off', 'Aus']].map(([v, l]) => <button key={v} onClick={() => setP({ voice: v })} className={'rounded-xl py-2 text-xs ' + (P.voice === v ? 'bg-fire text-white' : 'bg-white/10 text-slate-300')}>{l}</button>)}</div>
        </div>
        <div className="py-2">
          <div className="mb-1 flex justify-between text-sm text-slate-100"><span>Musik</span><span className="text-slate-400">{Math.round(P.music * 100)} %</span></div>
          <input type="range" min="0" max="1" step="0.05" value={P.music} onChange={e => setP({ music: +e.target.value })} className="w-full accent-[#ff6a2b]" />
        </div>
        <Toggle on={P.sfx} onChange={v => setP({ sfx: v })} label="Treffer-Sound" sub="Klatscht bei jedem Schlag im Takt" />
      </div>
      <details className="mt-3 rounded-2xl bg-card2 px-4 py-3"><summary className="cursor-pointer text-sm text-slate-300">Ablauf ({tl.segs.length - 1} Teile)</summary>
        <div className="mt-2 space-y-1">{tl.segs.slice(1).map((g, i) => <div key={i} className="flex justify-between text-xs"><span className={g.type === 'rest' ? 'text-slate-500' : 'text-slate-200'}>{g.type === 'box' ? '🥊 ' : g.type === 'func' ? '💪 ' : '😮‍💨 '}{g.label}</span><span className="text-slate-500">{fmt(g.dur)}</span></div>)}</div>
      </details>
      <Btn className="mt-4 w-full" onClick={() => onStart(w)}>▶ Workout starten</Btn>
    </Sheet>
  );
}

/* ================= Player ================= */
function Player({ w, s, set, onClose }) {
  const P = s.prefs;
  const tl = useMemo(() => buildTimeline(w, P), []);
  const av = useRef(null), mus = useRef(null), clock = useRef({ startAt: 0, running: false, pauseT: 0 });
  const active = useRef({ acc: 0, since: null });
  const markRun = on => { const a = active.current, n = performance.now(); if (a.since != null) a.acc += (n - a.since) / 1000; a.since = on ? n : null; };
  const st = useRef({ seg: -1, spoken: {}, hits: 0, lastEv: -1, done: false, cue10: -1, punches: 0 });
  const [ui, setUi] = useState({ t: 0, seg: 0, ev: null, paused: false, started: false });
  const [list, setList] = useState(false);
  const [end, setEnd] = useState(null);
  const lefty = s.stance === 's';
  const allEv = useMemo(() => tl.segs.flatMap((g, i) => g.events.map(e => ({ ...e, seg: i }))), [tl]);

  const now = () => { const c = AC; if (!c || !clock.current.running) return clock.current.pauseT; return c.currentTime - clock.current.startAt; };
  const begin = (fromT = 0) => {
    const c = ac(); if (!c) return;
    if (!mus.current) { mus.current = new Music(w.bpm, w.id.charCodeAt(1) + w.id.charCodeAt(2)); }
    const m = mus.current; m.on = P.music > 0; m.setVol(P.music); m.sfx = P.sfx;
    const beat0 = fromT / tl.B;
    const startAt = m.start(beat0);
    clock.current = { startAt, running: true, pauseT: 0 }; markRun(true);
    st.current.spoken = {}; st.current.seg = -1; st.current.lastEv = allEv.findIndex(e => e.t >= fromT) - 1;
    scheduleHits(fromT);
    setUi(u => ({ ...u, paused: false, started: true }));
  };
  const hitTimer = useRef(null);
  const scheduleHits = fromT => {
    clearInterval(hitTimer.current);
    let idx = allEv.findIndex(e => e.t >= fromT);
    hitTimer.current = setInterval(() => {
      const c = AC; if (!c || !clock.current.running) return;
      const horizon = now() + 0.15;
      while (idx >= 0 && idx < allEv.length && allEv[idx].t < horizon) { const e = allEv[idx]; if (MOVES[e.mv].kind !== 'func' && MOVES[e.mv].kind !== 'def') mus.current.hit(clock.current.startAt + e.t, MOVES[e.mv].kind); idx++; }
    }, 30);
  };
  const pause = () => { if (!clock.current.running) return; markRun(false); clock.current.pauseT = now(); clock.current.running = false; mus.current && mus.current.stop(); clearInterval(hitTimer.current); try { window.speechSynthesis.cancel(); } catch (e) { } setUi(u => ({ ...u, paused: true })); };
  const resume = () => begin(clock.current.pauseT);
  const jump = i => { const tt = tl.segs[clamp(i, 0, tl.segs.length - 1)].start; mus.current && mus.current.stop(); begin(tt); setList(false); };
  const close = () => { mus.current && mus.current.stop(); clearInterval(hitTimer.current); try { window.speechSynthesis.cancel(); } catch (e) { } onClose(); };

  const finish = () => {
    if (st.current.done) return; st.current.done = true;
    mus.current && mus.current.stop(); clearInterval(hitTimer.current); bell(3);
    markRun(false); const tSec = Math.min(active.current.acc, tl.total + 5);
    const min = Math.max(1, Math.round(tSec / 60));
    const kcal = Math.round(FUNC_KCAL[w.cat] * 3.5 * (s.weight || 75) / 200 * tSec / 60 * 0.85);
    const entry = { d: todayKey(), t: Date.now(), h: new Date().getHours(), w: w.id, cat: w.cat, lv: w.lv, title: w.t, min, p: st.current.punches, kcal };
    const before = stats(s);
    set(x => {
      const nx = { ...x, log: [...x.log, entry] };
      const stt = stats(nx); const newA = ACH.filter(a => !x.ach.includes(a.id) && a.ok(stt, nx)).map(a => a.id);
      nx.ach = [...x.ach, ...newA];
      setTimeout(() => setEnd({ entry, newA, streak: stt.streak, before }), 0);
      return nx;
    });
    speak('Workout geschafft! Stark gemacht!');
  };

  useEffect(() => {
    let raf;
    try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => { }); } catch (e) { }
    const loop = () => {
      const t = now(), S = st.current;
      if (ui.started || clock.current.running) {
        let si = tl.segs.findIndex(g => t >= g.start && t < g.start + g.dur); if (si < 0) si = t >= tl.total ? tl.segs.length - 1 : 0;
        const seg = tl.segs[si];
        if (si !== S.seg && clock.current.running) {
          S.seg = si;
          if (mus.current) mus.current.soft = seg.type === 'rest' || seg.type === 'prep';
          if (seg.type === 'box') { bell(1); speak(seg.round === w.rounds ? 'Letzte Runde! Los!' : seg.label + '. Los!'); }
          if (seg.type === 'func') { bell(1); speak(seg.label + '!'); }
          if (seg.type === 'rest') { speak('Pause. Gut gemacht.'); }
          if (seg.type === 'prep') { speak(P.gloves ? 'Zieh deine Handschuhe an. Gleich geht es los.' : 'Mach dich bereit.'); }
        }
        const left = seg.start + seg.dur - t;
        if (clock.current.running && left < 10.05 && left > 9.9 && S.cue10 !== si && seg.type !== 'prep') { S.cue10 = si; if (seg.type === 'rest') speak('Zehn Sekunden!'); else if (seg.dur > 40) speak('Noch zehn Sekunden!'); }
        if (clock.current.running && seg.type === 'prep' && left < 3.05) { const n = Math.ceil(left); if (S['c' + n + si] !== true && n > 0) { S['c' + n + si] = true; beep(n === 1 ? 1320 : 880); } }
        // aktuelles Event
        let cur = null;
        for (let i = Math.max(0, S.lastEv); i < allEv.length; i++) { const e = allEv[i]; if (e.t > t) break; if (t < e.t + e.len) cur = e; if (t >= e.t && i > S.lastEv) { S.lastEv = i; if (MOVES[e.mv].kind === 'punch' || MOVES[e.mv].kind === 'kick') S.punches++; } }
        // Ansagen
        if (clock.current.running && P.voice !== 'off') {
          const nxt = allEv[S.lastEv + 1];
          if (nxt && nxt.seg === si && tl.segs[si].type === 'box') {
            const B = tl.B;
            if (P.voice === 'combo' && nxt.pos === 0 && nxt.rep === 0 && nxt.t - t < B * 1.6 && !S.spoken[nxt.t]) {
              S.spoken[nxt.t] = 1; const combo = tl.segs[si].combos[nxt.ci];
              speak(combo.map(m => P.numbers && MOVES[m].num && MOVES[m].kind === 'punch' ? ['eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs'][+MOVES[m].num - 1] : MOVES[m].say).join(', '), w.bpm > 104 ? 1.35 : 1.2);
            }
            if (P.voice === 'each' && nxt.t - t < 0.18 && !S.spoken[nxt.t]) { S.spoken[nxt.t] = 1; speak(P.numbers && MOVES[nxt.mv].kind === 'punch' ? MOVES[nxt.mv].num : MOVES[nxt.mv].say, 1.5); }
          }
          if (nxt && tl.segs[si].type === 'func' && !S.spoken['f' + si] && false) S.spoken['f' + si] = 1;
        }
        // Avatar
        let pose;
        if (cur) pose = poseAt(cur.mv, (t - cur.t) / cur.len);
        else if (seg.type === 'func') pose = baseOf(seg.ex);
        else {
          pose = { ...GUARD };
          const bp = (t / tl.B) % 1, bob = seg.type === 'rest' ? Math.sin(t * 2) * 1.5 : Math.sin(bp * Math.PI * 2) * 2.5;
          ['hip', 'chest', 'head', 'lf', 'rf'].forEach(k => { pose[k] = [pose[k][0], pose[k][1] + bob]; });
        }
        av.current && av.current.draw(pose);
        if (t >= tl.total && clock.current.running && !S.done) finish();
        setUi(u => (Math.floor(u.t * 10) === Math.floor(t * 10) && u.seg === si && u.ev === cur) ? u : { ...u, t, seg: si, ev: cur });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); mus.current && mus.current.stop(); clearInterval(hitTimer.current); };
  }, [ui.started]);

  const seg = tl.segs[ui.seg] || tl.segs[0];
  const left = seg.start + seg.dur - ui.t;
  const C = CATS[w.cat];
  const curCombo = seg.type === 'box' && ui.ev ? seg.combos[ui.ev.ci] : null;
  const nextEv = allEv.find(e => e.t > ui.t && e.seg === ui.seg);
  const showCombo = curCombo || (seg.type === 'box' && nextEv ? seg.combos[nextEv.ci] : null);
  const activePos = ui.ev && seg.type === 'box' ? ui.ev.pos : -1;
  const rounds = tl.segs.filter(g => g.type === 'box');
  const beatPh = (ui.t / tl.B) % 1;
  const kcalNow = Math.round(FUNC_KCAL[w.cat] * 3.5 * (s.weight || 75) / 200 * ui.t / 60 * 0.85);

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-night" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      {P.photoBg && s.photo && <img src={s.photo} alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />}
      <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 50% 55%, ${C.col}33 0%, transparent 60%)` }}></div>
      <div className="relative flex items-center gap-3 px-4 pt-3">
        <button onClick={() => { if (!ui.started) { close(); return; } pause(); setList('quit'); }} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10" aria-label="Beenden">✕</button>
        <div className="flex-1">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">{w.t}</div>
          <div className="mt-1 flex gap-1">{tl.segs.slice(1).map((g, i) => <span key={i} className="h-1.5 flex-1 rounded-full" style={{ background: i + 1 < ui.seg ? C.col : i + 1 === ui.seg ? '#fff' : 'rgba(255,255,255,0.15)', opacity: g.type === 'rest' ? 0.5 : 1 }}></span>)}</div>
        </div>
        <div className="text-right text-xs text-slate-400">{fmt(tl.total - ui.t)}</div>
      </div>

      <div className="relative mt-3 px-4 text-center">
        <div className="text-xs uppercase tracking-[0.25em]" style={{ color: seg.type === 'rest' ? '#94a3b8' : C.col }}>{seg.type === 'box' ? 'Runde ' + seg.round + ' / ' + rounds.length : seg.type === 'func' ? 'Fitness' : seg.type === 'rest' ? 'Pause' : 'Gleich geht’s los'}</div>
        <div className="font-display text-6xl leading-none tabular-nums">{fmt(left)}</div>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        <div className="absolute bottom-6 h-3 w-64 rounded-full" style={{ background: C.col, opacity: 0.12 + (seg.type === 'box' || seg.type === 'func' ? (1 - beatPh) * 0.25 : 0), filter: 'blur(8px)' }}></div>
        <Avatar ref={av} look={s.look} mirror={lefty} className="h-full max-h-[48vh] w-full" />
        {seg.type === 'func' && <div className="absolute left-4 top-2 rounded-2xl bg-black/40 px-3 py-2 text-left backdrop-blur"><div className="text-[10px] uppercase text-slate-400">Übung</div><div className="font-display text-2xl uppercase">{seg.label}</div></div>}
        {seg.type === 'rest' && tl.segs[ui.seg + 1] && <div className="absolute inset-x-6 top-2 rounded-2xl bg-black/50 p-3 text-center backdrop-blur"><div className="text-[10px] uppercase tracking-wider text-slate-400">Als Nächstes</div><div className="font-display text-2xl uppercase">{tl.segs[ui.seg + 1].label}</div></div>}
      </div>

      <div className="relative px-4">
        <div className="mb-2 flex justify-center gap-2">{[0, 1, 2, 3].map(i => { const on = (seg.type === 'box' || seg.type === 'func') && Math.floor(ui.t / tl.B) % 4 === i; return <span key={i} className="h-2.5 w-2.5 rounded-full transition" style={{ background: on ? C.col : 'rgba(255,255,255,0.18)', transform: on ? 'scale(1.4)' : 'none' }}></span>; })}</div>
        <div className="flex min-h-[64px] flex-wrap items-center justify-center gap-2">
          {showCombo ? showCombo.map((m, i) => {
            const active = curCombo && i === activePos, past = curCombo && i < activePos;
            return <span key={i} className="flex flex-col items-center rounded-2xl px-3 py-2 transition-all" style={{ background: active ? C.col : 'rgba(255,255,255,0.08)', transform: active ? 'scale(1.12)' : 'none', opacity: past ? 0.45 : 1 }}>
              {P.numbers && MOVES[m].num && <span className="font-display text-2xl leading-none">{MOVES[m].num}</span>}
              <span className={P.numbers && MOVES[m].num ? 'text-[10px] uppercase' : 'font-display text-lg uppercase'}>{MOVES[m].n}</span>
            </span>;
          }) : seg.type === 'func' ? <span className="text-sm text-slate-300">Im Takt mitmachen – {MOVES[seg.ex].cues[0]}</span> : seg.type === 'rest' ? <span className="text-sm text-slate-400">Durchatmen, trinken, Schultern locker.</span> : <span className="text-sm text-slate-400">{ui.started ? 'Stell dich in deine Auslage.' : ''}</span>}
        </div>
        <div className="mt-2 flex justify-center gap-6 text-xs text-slate-400"><span>👊 {st.current.punches}</span><span>🔥 {kcalNow} kcal</span></div>
        <div className="mt-3 flex items-center justify-center gap-4 pb-4">
          <button onClick={() => jump(ui.seg - 1)} disabled={!ui.started} className="h-12 w-12 rounded-full bg-white/10 text-lg disabled:opacity-30" aria-label="Vorheriger Teil">⏮</button>
          {!ui.started ? <button onClick={() => begin(0)} className="h-16 w-16 rounded-full text-2xl text-white" style={{ background: C.col }} aria-label="Start">▶</button>
            : ui.paused ? <button onClick={resume} className="h-16 w-16 rounded-full text-2xl text-white" style={{ background: C.col }} aria-label="Weiter">▶</button>
              : <button onClick={pause} className="h-16 w-16 rounded-full bg-white text-2xl text-night" aria-label="Pause">❚❚</button>}
          <button onClick={() => jump(ui.seg + 1)} disabled={!ui.started} className="h-12 w-12 rounded-full bg-white/10 text-lg disabled:opacity-30" aria-label="Nächster Teil">⏭</button>
          <button onClick={() => { pause(); setList(true); }} disabled={!ui.started} className="h-12 w-12 rounded-full bg-white/10 text-lg disabled:opacity-30" aria-label="Teile">☰</button>
        </div>
      </div>

      {list === true && (
        <Sheet title="Zu Teil springen" onClose={() => { setList(false); resume(); }}>
          <div className="space-y-1.5">{tl.segs.map((g, i) => i === 0 ? null : <button key={i} onClick={() => jump(i)} className={'flex w-full items-center justify-between rounded-xl px-3 py-3 text-left ' + (i === ui.seg ? 'bg-fire text-white' : 'bg-card2')}><span>{g.type === 'box' ? '🥊 ' : g.type === 'func' ? '💪 ' : '😮‍💨 '}{g.label}</span><span className="text-xs opacity-70">{fmt(g.dur)}</span></button>)}</div>
        </Sheet>
      )}
      {list === 'quit' && (
        <Sheet title="Workout beenden?" onClose={() => { setList(false); resume(); }}>
          <div className="space-y-2">
            <Btn className="w-full" onClick={() => { setList(false); resume(); }}>Weitermachen</Btn>
            {ui.t > 60 && <Btn kind="ghost" className="w-full" onClick={() => { setList(false); finish(); }}>Jetzt beenden und speichern</Btn>}
            <Btn kind="ghost" className="w-full" onClick={close}>Abbrechen ohne Speichern</Btn>
          </div>
        </Sheet>
      )}
      {end && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-night/95 p-6 text-center" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          <div className="text-6xl">🏆</div>
          <div className="mt-2 font-display text-5xl uppercase leading-none" style={{ color: C.col }}>Geschafft!</div>
          <div className="mt-1 text-slate-300">{w.t}</div>
          <div className="mt-6 grid w-full max-w-sm grid-cols-3 gap-2">
            {[['⏱', end.entry.min, 'Minuten'], ['👊', end.entry.p, 'Schläge'], ['🔥', end.entry.kcal, 'kcal*']].map(([e, v, l]) => <div key={l} className="rounded-2xl bg-card p-3"><div>{e}</div><div className="font-display text-3xl">{v}</div><div className="text-[10px] uppercase text-slate-500">{l}</div></div>)}
          </div>
          <div className="mt-4 rounded-2xl bg-card px-5 py-3"><span className="font-display text-2xl">{end.streak} 🔥</span> <span className="text-sm text-slate-400">Tage am Stück</span></div>
          {end.newA.length > 0 && <div className="mt-4 w-full max-w-sm space-y-2">{end.newA.map(id => { const a = ACH.find(x => x.id === id); return <div key={id} className="flex items-center gap-3 rounded-2xl border border-fire/50 bg-fire/10 p-3 text-left"><span className="text-3xl">{a.icon}</span><span><span className="block text-[10px] uppercase text-fire">Neuer Erfolg</span><span className="font-display text-lg uppercase">{a.n}</span></span></div>; })}</div>}
          <p className="mt-3 text-[10px] text-slate-600">* geschätzt</p>
          <Btn className="mt-6 w-full max-w-sm" onClick={close}>Fertig</Btn>
        </div>
      )}
    </div>
  );
}

/* ================= Tabs ================= */
function Home({ s, set, st, open, go }) {
  const t = todayKey();
  const nextW = WORKOUTS.find(w => w.lv === s.level && !st.done[w.id]) || WORKOUTS.find(w => w.lv === s.level) || WORKOUTS[0];
  const last = s.log.length ? WORKOUTS.find(w => w.id === s.log[s.log.length - 1].w) : null;
  const pct = Math.min(1, st.week / s.weekGoal), R = 30, Cc = 2 * Math.PI * R;
  const wsk = weekStart(t);
  const hr = new Date().getHours();
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="h-14 w-14 overflow-hidden rounded-full bg-card2">{s.photo ? <img src={s.photo} alt="" className="h-full w-full object-cover" /> : <MoveDemoStatic mv="jab" look={s.look} />}</div>
        <div className="flex-1"><div className="text-sm text-slate-400">{hr < 11 ? 'Guten Morgen' : hr < 18 ? 'Hallo' : 'Guten Abend'}</div><div className="font-display text-3xl uppercase leading-none">{s.name || 'Champion'}</div></div>
        <div className="rounded-2xl bg-card px-3 py-2 text-center"><div className="font-display text-2xl leading-none">{st.streak}🔥</div><div className="text-[9px] uppercase text-slate-500">Streak</div></div>
      </div>

      <div className="flex items-center gap-4 rounded-3xl bg-card p-4">
        <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90"><circle cx="40" cy="40" r={R} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="9" /><circle cx="40" cy="40" r={R} fill="none" stroke="#ff6a2b" strokeWidth="9" strokeLinecap="round" strokeDasharray={Cc} strokeDashoffset={Cc * (1 - pct)} /></svg>
        <div className="flex-1">
          <div className="text-xs uppercase tracking-wider text-slate-500">Wochenziel</div>
          <div className="font-display text-3xl leading-none">{st.week} / {s.weekGoal}</div>
          <div className="mt-2 flex gap-1">{DAYS.map((dn, i) => { const k = addDays(wsk, i); const did = st.days.includes(k); return <span key={dn} className={'flex h-7 w-7 items-center justify-center rounded-full text-[10px] ' + (did ? 'bg-fire text-white' : k === t ? 'border border-fire text-slate-300' : 'bg-white/5 text-slate-500')}>{did ? '✓' : dn}</span>; })}</div>
        </div>
      </div>

      <div>
        <div className="mb-2 font-display text-xl uppercase">Empfohlen für dich</div>
        <WorkoutCard w={nextW} s={s} st={st} onOpen={open} wide />
      </div>

      {last && last.id !== nextW.id && (
        <div>
          <div className="mb-2 font-display text-xl uppercase">Nochmal machen</div>
          <WorkoutCard w={last} s={s} st={st} onOpen={open} wide />
        </div>
      )}

      {Object.entries(CATS).map(([c, C]) => (
        <div key={c}>
          <div className="mb-2 flex items-end justify-between"><div className="font-display text-xl uppercase">{C.icon} {C.n}</div><button onClick={() => go('workouts', c)} className="text-xs text-slate-400">Alle ›</button></div>
          <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1">{WORKOUTS.filter(w => w.cat === c).map(w => <WorkoutCard key={w.id} w={w} s={s} st={st} onOpen={open} />)}</div>
        </div>
      ))}
    </div>
  );
}
const DAYS = ['M', 'D', 'M', 'D', 'F', 'S', 'S'];

function Library({ s, st, open, cat, setCat }) {
  const [lv, setLv] = useState(-1);
  const list = WORKOUTS.filter(w => (cat === 'all' || (cat === 'fav' ? s.fav.includes(w.id) : w.cat === cat)) && (lv < 0 || w.lv === lv));
  return (
    <div className="space-y-4">
      <div className="font-display text-4xl uppercase">Workouts</div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4">{[['all', 'Alle'], ['box', '🥊 Boxen'], ['kick', '🦵 Kickboxen'], ['fit', '🔥 Fitboxing'], ['fav', '❤️ Favoriten']].map(([v, l]) => <button key={v} onClick={() => setCat(v)} className={'shrink-0 rounded-full px-4 py-2 text-sm ' + (cat === v ? 'bg-white text-night' : 'bg-card text-slate-300')}>{l}</button>)}</div>
      <div className="flex gap-2">{[[-1, 'Alle Level'], [0, 'Anfänger'], [1, 'Mittel'], [2, 'Profi']].map(([v, l]) => <button key={v} onClick={() => setLv(v)} className={'flex-1 rounded-xl py-2 text-xs ' + (lv === v ? 'bg-fire text-white' : 'bg-card text-slate-400')}>{l}</button>)}</div>
      {list.length === 0 && <p className="py-8 text-center text-sm text-slate-500">{cat === 'fav' ? 'Tippe bei einem Workout auf 🤍, um es zu speichern.' : 'Keine Workouts.'}</p>}
      <div className="space-y-3">{list.map(w => <WorkoutCard key={w.id} w={w} s={s} st={st} onOpen={open} wide />)}</div>
    </div>
  );
}

function Learn({ s }) {
  const [sel, setSel] = useState(null);
  const lefty = s.stance === 's';
  return (
    <div className="space-y-5">
      <div><div className="font-display text-4xl uppercase">Lernen</div><p className="text-sm text-slate-400">Alle Bewegungen – tippe an, um sie in Zeitlupe zu sehen.</p></div>
      {MOVE_GROUPS.map(g => (
        <div key={g}>
          <div className="mb-2 font-display text-xl uppercase">{g}</div>
          <div className="grid grid-cols-3 gap-2">
            {Object.entries(MOVES).filter(([, m]) => m.g === g).map(([id, m]) => (
              <button key={id} onClick={() => setSel(id)} className="relative rounded-2xl bg-card p-2 text-center active:scale-95">
                {m.num && s.prefs.numbers && m.kind === 'punch' && <span className="absolute left-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-fire font-display text-sm">{m.num}</span>}
                <div className="h-20"><MoveDemoStatic mv={id} look={s.look} /></div>
                <div className="mt-1 text-xs leading-tight">{m.n}</div>
              </button>
            ))}
          </div>
        </div>
      ))}
      {sel && (
        <Sheet title={MOVES[sel].n} onClose={() => setSel(null)}>
          <div className="rounded-3xl bg-card2"><MoveDemo mv={sel} look={s.look} mirror={lefty} className="mx-auto h-64 w-full" bpm={60} /></div>
          {MOVES[sel].num && MOVES[sel].kind === 'punch' && <div className="mt-3 inline-block rounded-full bg-fire px-3 py-1 font-display text-sm">Nummer {MOVES[sel].num}</div>}
          <p className="mt-3 text-slate-200">{MOVES[sel].d}</p>
          <div className="mt-3 space-y-2">{MOVES[sel].cues.map((c, i) => <div key={i} className="flex gap-3 rounded-2xl bg-card2 p-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-fire font-display">{i + 1}</span><span className="pt-0.5 text-sm">{c}</span></div>)}</div>
          <Btn kind="ghost" className="mt-4 w-full" onClick={() => { ac(); speak(MOVES[sel].n + '. ' + MOVES[sel].d + ' ' + MOVES[sel].cues.join('. ')); }}>🔊 Vorlesen</Btn>
        </Sheet>
      )}
    </div>
  );
}

function AvatarEditor({ s, set }) {
  const L = s.look; const setL = p => set(x => ({ ...x, look: { ...x.look, ...p } }));
  const row = (label, arr, key) => <div className="py-2"><div className="mb-1.5 text-xs uppercase tracking-wider text-slate-500">{label}</div><div className="flex gap-2">{arr.map((c, i) => <button key={i} onClick={() => setL({ [key]: i })} className={'h-9 w-9 rounded-full border-2 ' + (L[key] === i ? 'border-white' : 'border-transparent')} style={{ background: c }} aria-label={label + ' ' + (i + 1)}></button>)}</div></div>;
  return (
    <div>
      <div className="mx-auto h-56 w-56 rounded-3xl bg-card2"><MoveDemo mv="jab" look={L} mirror={s.stance === 's'} className="h-full w-full" /></div>
      {row('Hautfarbe', SKINS, 'skin')}
      {row('Handschuhe', GLOVES, 'glove')}
      {row('Hose', SHORTS, 'shorts')}
      <div className="py-2"><div className="mb-1.5 text-xs uppercase tracking-wider text-slate-500">Frisur</div><div className="grid grid-cols-4 gap-2">{[['none', 'Glatze'], ['short', 'Kurz'], ['long', 'Lang'], ['bun', 'Dutt']].map(([v, l]) => <button key={v} onClick={() => setL({ hair: v })} className={'rounded-xl py-2 text-xs ' + (L.hair === v ? 'bg-fire text-white' : 'bg-white/10 text-slate-300')}>{l}</button>)}</div></div>
      {L.hair !== 'none' || L.beard ? row('Haarfarbe', HAIR, 'hairC') : null}
      <Toggle on={L.beard} onChange={v => setL({ beard: v })} label="Bart" />
      <Toggle on={L.glasses} onChange={v => setL({ glasses: v })} label="Brille" />
    </div>
  );
}

function Profile({ s, set, st, toast }) {
  const [sheet, setSheet] = useState(null);
  const [mOff, setMOff] = useState(0);
  const fref = useRef(null);
  const base = new Date(); const first = new Date(base.getFullYear(), base.getMonth() + mOff, 1);
  const daysIn = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), lead = (first.getDay() + 6) % 7;
  const P = s.prefs; const setP = p => set(x => ({ ...x, prefs: { ...x.prefs, ...p } }));
  const [confirm, setConfirm] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(JSON.stringify({ ...s, photo: null })); toast('Backup kopiert'); } catch (e) { toast('Kopieren nicht möglich'); } };
  const [restore, setRestore] = useState('');
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4">
        <button onClick={() => fref.current && fref.current.click()} className="relative h-20 w-20 overflow-hidden rounded-full bg-card2">
          {s.photo ? <img src={s.photo} alt="" className="h-full w-full object-cover" /> : <MoveDemoStatic mv="cross" look={s.look} />}
          <span className="absolute bottom-0 right-0 flex h-7 w-7 items-center justify-center rounded-full bg-fire text-sm">📷</span>
        </button>
        <div className="flex-1"><div className="font-display text-3xl uppercase leading-none">{s.name || 'Champion'}</div><div className="text-sm text-slate-400">{LEVELS[s.level]} · {s.stance === 's' ? 'Rechtsausleger' : 'Normalausleger'}</div></div>
        <input ref={fref} type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files && e.target.files[0]; if (f) loadPhoto(f, url => { set(x => ({ ...x, photo: url })); toast('Foto gespeichert – nur auf diesem Gerät'); }); e.target.value = ''; }} />
      </div>
      <div className="grid grid-cols-4 gap-2">{[['Workouts', st.tot.n], ['Minuten', st.tot.min], ['Schläge', st.tot.p], ['kcal', st.tot.kcal]].map(([l, v]) => <div key={l} className="rounded-2xl bg-card p-2.5 text-center"><div className="font-display text-xl">{v}</div><div className="text-[9px] uppercase text-slate-500">{l}</div></div>)}</div>

      <div className="rounded-3xl bg-card p-4">
        <div className="mb-2 flex items-center justify-between"><button onClick={() => setMOff(m => m - 1)} className="h-8 w-8 rounded-lg bg-white/10">‹</button><div className="font-display text-lg uppercase">{first.toLocaleDateString('de-CH', { month: 'long', year: 'numeric' })}</div><button onClick={() => setMOff(m => Math.min(0, m + 1))} className="h-8 w-8 rounded-lg bg-white/10">›</button></div>
        <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-slate-500">{['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(d => <div key={d}>{d}</div>)}</div>
        <div className="mt-1 grid grid-cols-7 gap-1">{Array.from({ length: lead }).map((_, i) => <div key={'e' + i}></div>)}{Array.from({ length: daysIn }).map((_, i) => { const k = todayKey(new Date(first.getFullYear(), first.getMonth(), i + 1)); const did = st.days.includes(k); return <div key={k} className={'flex aspect-square items-center justify-center rounded-lg text-xs ' + (did ? 'bg-fire text-white' : 'bg-white/5 text-slate-400') + (k === todayKey() ? ' ring-2 ring-white' : '')}>{i + 1}</div>; })}</div>
        <div className="mt-2 text-xs text-slate-500">Längster Streak: {st.best} Tage</div>
      </div>

      <div>
        <div className="mb-2 font-display text-xl uppercase">Erfolge <span className="text-sm text-slate-500">{s.ach.length}/{ACH.length}</span></div>
        <div className="grid grid-cols-3 gap-2">{ACH.map(a => { const has = s.ach.includes(a.id); return <div key={a.id} className={'rounded-2xl p-3 text-center ' + (has ? 'bg-fire/15 ring-1 ring-fire/50' : 'bg-card opacity-50')}><div className="text-3xl">{has ? a.icon : '🔒'}</div><div className="mt-1 text-[11px] font-medium leading-tight">{a.n}</div><div className="text-[9px] leading-tight text-slate-500">{a.d}</div></div>; })}</div>
      </div>

      <div className="space-y-2">
        <button onClick={() => setSheet('avatar')} className="flex w-full items-center gap-3 rounded-2xl bg-card p-4 text-left"><span className="text-2xl">🧍</span><span className="flex-1">Avatar gestalten</span><span className="text-slate-500">›</span></button>
        <button onClick={() => setSheet('settings')} className="flex w-full items-center gap-3 rounded-2xl bg-card p-4 text-left"><span className="text-2xl">⚙️</span><span className="flex-1">Einstellungen</span><span className="text-slate-500">›</span></button>
      </div>

      {sheet === 'avatar' && <Sheet title="Dein Avatar" onClose={() => setSheet(null)}><AvatarEditor s={s} set={set} /></Sheet>}
      {sheet === 'settings' && (
        <Sheet title="Einstellungen" onClose={() => setSheet(null)}>
          <div className="rounded-2xl bg-card2 px-4 py-2">
            <div className="py-2"><div className="mb-1 text-xs uppercase text-slate-500">Name</div><input value={s.name} onChange={e => set(x => ({ ...x, name: e.target.value }))} className="w-full rounded-xl bg-white/10 px-3 py-2.5 outline-none" /></div>
            <div className="py-2"><div className="mb-1.5 text-xs uppercase text-slate-500">Level</div><div className="grid grid-cols-3 gap-1.5">{LEVELS.map((l, i) => <button key={l} onClick={() => set(x => ({ ...x, level: i }))} className={'rounded-xl py-2 text-xs ' + (s.level === i ? 'bg-fire text-white' : 'bg-white/10 text-slate-300')}>{l}</button>)}</div></div>
            <Step label="Wochenziel (Workouts)" value={s.weekGoal} step={1} min={1} max={7} onChange={v => set(x => ({ ...x, weekGoal: v }))} />
            <Step label="Gewicht (für kcal)" value={s.weight} step={1} min={30} max={180} fmtv={v => v + ' kg'} onChange={v => set(x => ({ ...x, weight: v }))} />
            <Toggle on={s.stance === 's'} onChange={v => set(x => ({ ...x, stance: v ? 's' : 'o' }))} label="Rechtsausleger" sub="Linkshänder: vordere Hand ist die rechte" />
            <Toggle on={P.numbers} onChange={v => setP({ numbers: v })} label="Schläge als Zahlen zeigen" />
            <Toggle on={P.sfx} onChange={v => setP({ sfx: v })} label="Treffer-Sound" />
            <Toggle on={P.photoBg} onChange={v => setP({ photoBg: v })} label="Mein Foto im Workout-Hintergrund" sub={s.photo ? '' : 'Zuerst oben ein Foto wählen'} />
            <div className="py-2"><div className="mb-1.5 text-sm">Sprachansage</div><div className="grid grid-cols-3 gap-1.5">{[['combo', 'Kombi'], ['each', 'Jeder Schlag'], ['off', 'Aus']].map(([v, l]) => <button key={v} onClick={() => setP({ voice: v })} className={'rounded-xl py-2 text-xs ' + (P.voice === v ? 'bg-fire text-white' : 'bg-white/10 text-slate-300')}>{l}</button>)}</div></div>
          </div>
          <div className="mt-3 rounded-2xl bg-card2 p-4">
            <div className="mb-2 text-xs uppercase text-slate-500">Backup</div>
            <div className="flex gap-2"><Btn kind="ghost" className="flex-1 text-sm" onClick={copy}>Kopieren</Btn></div>
            <textarea value={restore} onChange={e => setRestore(e.target.value)} placeholder="Backup-Code hier einfügen" className="mt-2 h-20 w-full rounded-xl bg-white/10 p-2 text-xs outline-none" />
            <Btn kind="ghost" className="mt-2 w-full text-sm" disabled={!restore.trim()} onClick={() => { try { const d = JSON.parse(restore); if (!d.log) throw 0; set(x => ({ ...DEFAULT, ...d, photo: x.photo, onboarded: true })); setRestore(''); toast('Backup eingespielt'); } catch (e) { toast('Ungültiger Code'); } }}>Einspielen</Btn>
          </div>
          <div className="mt-3">{!confirm ? <Btn kind="ghost" className="w-full text-sm" onClick={() => setConfirm(true)}>Alles zurücksetzen</Btn> : <div className="flex gap-2"><Btn className="flex-1 text-sm" onClick={() => { set(DEFAULT); setConfirm(false); setSheet(null); }}>Ja, löschen</Btn><Btn kind="ghost" className="flex-1 text-sm" onClick={() => setConfirm(false)}>Abbrechen</Btn></div>}</div>
        </Sheet>
      )}
    </div>
  );
}

function Onboarding({ s, set }) {
  const [p, setP] = useState(0);
  const [d, setD] = useState({ name: '', stance: 'o', level: 0, weekGoal: 3, look: s.look });
  const pages = [
    <div key="0" className="flex flex-1 flex-col items-center justify-center text-center">
      <div className="h-64 w-64"><MoveDemo mv="cross" look={d.look} className="h-full w-full" bpm={70} /></div>
      <h1 className="mt-2 font-display text-5xl uppercase leading-none">Box<span className="text-fire">Beat</span></h1>
      <p className="mt-3 max-w-xs text-slate-300">Boxen, Kickboxen und Fitboxing im Takt der Musik. Dein Trainer zeigt dir jeden Schlag.</p>
    </div>,
    <div key="1" className="flex flex-1 flex-col justify-center"><h2 className="font-display text-4xl uppercase">Wie heisst du?</h2><input value={d.name} onChange={e => setD({ ...d, name: e.target.value })} placeholder="Dein Name" className="mt-5 w-full rounded-2xl bg-card px-4 py-4 text-xl outline-none" style={{ fontSize: 20 }} /></div>,
    <div key="2" className="flex flex-1 flex-col justify-center"><h2 className="font-display text-4xl uppercase">Mit welcher Hand schreibst du?</h2><p className="text-slate-400">Damit der Trainer richtig herum steht.</p><div className="mt-5 grid grid-cols-2 gap-3">{[['o', 'Rechts'], ['s', 'Links']].map(([v, l]) => <button key={v} onClick={() => setD({ ...d, stance: v })} className={'rounded-3xl py-8 font-display text-2xl uppercase ' + (d.stance === v ? 'bg-fire' : 'bg-card')}>{l}</button>)}</div></div>,
    <div key="3" className="flex flex-1 flex-col justify-center"><h2 className="font-display text-4xl uppercase">Dein Level</h2><div className="mt-5 space-y-2">{[['Anfänger', 'Ich fange gerade an'], ['Mittel', 'Ich kenne die Grundschläge'], ['Profi', 'Ich trainiere regelmässig']].map(([l, sub], i) => <button key={l} onClick={() => setD({ ...d, level: i })} className={'flex w-full items-center gap-3 rounded-2xl p-4 text-left ' + (d.level === i ? 'bg-fire' : 'bg-card')}><LevelDots lv={i} /><span><span className="block font-display text-xl uppercase">{l}</span><span className="block text-xs opacity-80">{sub}</span></span></button>)}</div></div>,
    <div key="4" className="flex flex-1 flex-col justify-center"><h2 className="font-display text-4xl uppercase">Wie oft pro Woche?</h2><div className="mt-5 grid grid-cols-5 gap-2">{[1, 2, 3, 4, 5].map(n => <button key={n} onClick={() => setD({ ...d, weekGoal: n })} className={'rounded-2xl py-5 font-display text-3xl ' + (d.weekGoal === n ? 'bg-fire' : 'bg-card')}>{n}</button>)}</div><p className="mt-3 text-sm text-slate-400">Für den Start empfehlen wir 3× pro Woche.</p></div>,
    <div key="5" className="flex flex-1 flex-col justify-center"><h2 className="mb-3 font-display text-4xl uppercase">Dein Avatar</h2><AvatarEditor s={{ ...s, look: d.look, stance: d.stance }} set={fn => setD(x => ({ ...x, look: fn({ look: x.look }).look }))} /></div>,
  ];
  const last = p === pages.length - 1;
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-night" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="mx-auto flex min-h-full max-w-lg flex-col px-5 py-6">
        <div className="flex justify-center gap-1.5">{pages.map((_, i) => <span key={i} className={'h-1.5 rounded-full ' + (i === p ? 'w-8 bg-fire' : 'w-3 bg-white/20')}></span>)}</div>
        {pages[p]}
        <Btn className="mt-6 w-full" onClick={() => { ac(); if (last) set(x => ({ ...x, ...d, onboarded: true })); else setP(p + 1); }}>{p === 0 ? 'Los geht’s' : last ? 'Fertig' : 'Weiter'}</Btn>
        {p > 0 && <button onClick={() => setP(p - 1)} className="mt-2 py-2 text-sm text-slate-500">Zurück</button>}
      </div>
    </div>
  );
}

/* ================= App ================= */
function App() {
  const [s, set] = useStore();
  const [tab, setTab] = useState('home');
  const [cat, setCat] = useState('all');
  const [detail, setDetail] = useState(null);
  const [play, setPlay] = useState(null);
  const [toasts, setToasts] = useState([]);
  const st = useMemo(() => stats(s), [s.log]);
  VOICE.on = s.prefs.voice !== 'off';
  const toast = m => { const id = Math.random(); setToasts(t => [...t, { id, m }]); setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 2600); };
  const go = (t, c) => { setTab(t); if (c) setCat(c); window.scrollTo({ top: 0 }); };
  const NAV = [['home', '🏠', 'Start'], ['workouts', '🥊', 'Workouts'], ['learn', '📖', 'Lernen'], ['profile', '👤', 'Profil']];
  return (
    <div className="mx-auto min-h-screen max-w-lg px-4 pb-28 pt-5" style={{ paddingTop: 'max(20px, env(safe-area-inset-top))' }}>
      {tab === 'home' && <Home s={s} set={set} st={st} open={setDetail} go={go} />}
      {tab === 'workouts' && <Library s={s} st={st} open={setDetail} cat={cat} setCat={setCat} />}
      {tab === 'learn' && <Learn s={s} />}
      {tab === 'profile' && <Profile s={s} set={set} st={st} toast={toast} />}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-white/5 bg-night/95 backdrop-blur" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="mx-auto grid max-w-lg grid-cols-4">{NAV.map(([id, e, l]) => <button key={id} onClick={() => go(id)} className={'flex flex-col items-center gap-0.5 py-2.5 ' + (tab === id ? 'text-white' : 'text-slate-500')}><span className={'text-2xl ' + (tab === id ? '' : 'opacity-60 grayscale')}>{e}</span><span className="text-[11px]">{l}</span></button>)}</div>
      </nav>
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex flex-col items-center gap-2">{toasts.map(t => <div key={t.id} className="rounded-2xl bg-white px-4 py-2.5 text-sm text-night shadow-xl">{t.m}</div>)}</div>
      {detail && <WorkoutDetail w={detail} s={s} set={set} onClose={() => setDetail(null)} onStart={w => { ac(); setDetail(null); setPlay({ w, key: Date.now() }); }} />}
      {play && <Player key={play.key} w={play.w} s={s} set={set} onClose={() => setPlay(null)} />}
      {!s.onboarded && <Onboarding s={s} set={set} />}
    </div>
  );
}

class ErrorBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  render() {
    if (!this.state.err) return this.props.children;
    return <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center', color: '#fff', fontFamily: 'system-ui' }}><div style={{ fontSize: 56 }}>🥊</div><div style={{ fontSize: 24, marginTop: 8 }}>Kurzer K.o.</div><p style={{ color: '#94a3b8', marginTop: 8 }}>Dein Fortschritt ist gespeichert.</p><button onClick={() => location.reload()} style={{ marginTop: 16, background: '#ff6a2b', color: '#fff', border: 0, borderRadius: 16, padding: '12px 24px', fontSize: 18 }}>Weitermachen</button><p style={{ marginTop: 12, fontSize: 11, color: '#475569' }}>{String(this.state.err && this.state.err.message).slice(0, 120)}</p></div>;
  }
}
ReactDOM.createRoot(document.getElementById('root')).render(<ErrorBoundary><App /></ErrorBoundary>);
