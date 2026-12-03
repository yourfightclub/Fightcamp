import { MV } from './engine.js';

export const z2 = n => String(n).padStart(2, '0');
export const mmss = s => { s = Math.max(0, Math.ceil(s - 0.001)); return z2(Math.floor(s / 60)) + ':' + z2(s % 60); };
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export function rng(seed) { let h = 2166136261; for (const c of String(seed)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }

/* ---------- Schläge / Übungen (Anzeige) ---------- */
export const MOVES = {
  jab: { n: 'Jab', s: 'JAB', col: '#f6c90e', ic: 'jab', say: 'Jab', d: 'Die schnelle Gerade mit der vorderen Hand. Dein wichtigster Schlag.', cues: ['Vordere Faust gerade nach vorne', 'Am Ende Faust eindrehen', 'Sofort zurück ans Kinn'] },
  cross: { n: 'Cross', s: 'CROSS', col: '#2ecc40', ic: 'cross', say: 'Cross', d: 'Die kräftige Gerade mit der hinteren Hand.', cues: ['Hinteren Fuss eindrehen', 'Hüfte und Schulter drehen mit', 'Vordere Hand bleibt am Kinn'] },
  lhook: { n: 'Haken vorne', s: 'HAKEN', col: '#2f80ff', ic: 'hookL', say: 'Haken', d: 'Seitlicher Schlag mit der vorderen Hand, Arm wie ein Haken.', cues: ['Ellbogen auf Schulterhöhe', 'Drehung aus Hüfte und vorderem Fuss', 'Kurz und kompakt'] },
  rhook: { n: 'Haken hinten', s: 'HAKEN', col: '#9b59ff', ic: 'hookR', say: 'Haken hinten', d: 'Seitlicher Schlag mit der hinteren Hand.', cues: ['Hinteren Fuss eindrehen', 'Ellbogen hoch', 'Danach zurück in die Deckung'] },
  lupper: { n: 'Uppercut vorne', s: 'UPPER', col: '#ff4fa3', ic: 'upL', say: 'Uppercut', d: 'Aufwärtshaken mit der vorderen Hand.', cues: ['Leicht in die Knie', 'Aus den Beinen nach oben', 'Handfläche zeigt zu dir'] },
  rupper: { n: 'Uppercut hinten', s: 'UPPER', col: '#ff8a00', ic: 'upR', say: 'Uppercut hinten', d: 'Aufwärtshaken mit der hinteren Hand.', cues: ['Hüfte nach vorne drehen', 'Faust von unten nach oben', 'Nicht weit ausholen'] },
  duck: { n: 'Ducken', s: 'DUCKEN', col: '#9aa4b1', ic: 'duck', say: 'Ducken', d: 'Mit den Knien unter einem Schlag durchtauchen.', cues: ['Knie beugen, Rücken gerade', 'Hände bleiben oben', 'Augen nach vorne'] },
  slipl: { n: 'Abtauchen links', s: 'SLIP', col: '#9aa4b1', ic: 'slipL', say: 'Slip', d: 'Kopf zur Seite aus der Schlaglinie bewegen.', cues: ['Nur eine Kopfbreite', 'Bewegung aus Hüfte und Knie', 'Sofort zurückschlagen'] },
  slipr: { n: 'Abtauchen rechts', s: 'SLIP', col: '#9aa4b1', ic: 'slipR', say: 'Slip', d: 'Kopf zur anderen Seite aus der Schlaglinie.', cues: ['Oberkörper leicht drehen', 'Gewicht aufs hintere Bein', 'Hände oben lassen'] },
  pull: { n: 'Zurücklehnen', s: 'ZURÜCK', col: '#9aa4b1', ic: 'pull', say: 'Zurück', d: 'Oberkörper kurz nach hinten nehmen, Füsse bleiben stehen.', cues: ['Gewicht aufs hintere Bein', 'Kinn bleibt unten', 'Direkt wieder nach vorne'] },
  fkick: { n: 'Frontkick', s: 'FRONT', col: '#00c2d1', ic: 'kickF', say: 'Frontkick', d: 'Stossender Tritt nach vorne mit dem vorderen Bein.', cues: ['Knie hochziehen', 'Mit der Ferse nach vorne stossen', 'Bein schnell zurück'] },
  rkick: { n: 'Roundkick', s: 'ROUND', col: '#16c79a', ic: 'kickR', say: 'Roundkick', d: 'Halbkreis-Tritt mit dem hinteren Bein, Treffer mit dem Schienbein.', cues: ['Auf dem Standbein eindrehen', 'Hüfte mitdrehen', 'Hände oben lassen'] },
  knee: { n: 'Knie hinten', s: 'KNIE', col: '#ff5a4e', ic: 'knee', say: 'Knie', d: 'Hinteres Knie kräftig nach vorne-oben ziehen.', cues: ['Hüfte nach vorne schieben', 'Hände ziehen nach unten', 'Standbein stabil'] },
  lknee: { n: 'Knie vorne', s: 'KNIE', col: '#ff8b7e', ic: 'knee', say: 'Knie vorne', d: 'Vorderes Knie nach vorne-oben stossen.', cues: ['Kurzer Wechselschritt', 'Oberkörper aufrecht', 'Schnell zurück in die Auslage'] },
};
export const EX = {
  fast: { n: 'Schnelle Schläge', say: 'Schnelle Schläge! Gib alles!', tip: 'Links, rechts – so schnell du kannst, Hände zurück ans Kinn.' },
  run: { n: 'Auf der Stelle laufen', say: 'Auf der Stelle laufen', tip: 'Locker auf den Fussballen, Arme schwingen mit.' },
  highknees: { n: 'Kniehebelauf', say: 'Knie hoch!', tip: 'Knie bis auf Hüfthöhe, schnell und leicht.' },
  jack: { n: 'Hampelmann', say: 'Hampelmann', tip: 'Arme über den Kopf, Beine auseinander – im Takt.' },
  squat: { n: 'Kniebeugen', say: 'Kniebeugen', tip: 'Fersen am Boden, Po nach hinten, Rücken gerade.' },
  pushup: { n: 'Liegestütze', say: 'Liegestütze', tip: 'Körper gerade wie ein Brett. Auf den Knien ist auch okay.' },
  armcircle: { n: 'Armkreisen', say: 'Armkreisen', tip: 'Grosse, ruhige Kreise – Schultern lockern.' },
  shadow: { n: 'Schattenboxen', say: 'Locker Schattenboxen', tip: 'Leichte Geraden in die Luft, Füsse in Bewegung.' },
  knees: { n: 'Kniestösse', say: 'Kniestösse!', tip: 'Links, rechts im Wechsel, Hüfte nach vorne.' },
  fkicks: { n: 'Frontkicks', say: 'Frontkicks', tip: 'Knie hoch, Ferse nach vorne, schnell zurück.' },
  breathe: { n: 'Tief durchatmen', say: 'Tief durchatmen', tip: 'Arme hoch beim Einatmen, runter beim Ausatmen.' },
  stretcharm: { n: 'Schulterdehnung', say: 'Schultern dehnen', tip: 'Arm vor der Brust zur Seite ziehen, 15 Sekunden halten.' },
  stretchside: { n: 'Seitdehnung', say: 'Seitlich dehnen', tip: 'Arme hoch und langsam zur Seite neigen.' },
  stretchquad: { n: 'Oberschenkeldehnung', say: 'Oberschenkel dehnen', tip: 'Ferse zum Po ziehen, Knie zeigen nach unten.' },
  idle: { n: 'Erholung', say: 'Erholung. Durchatmen.', tip: 'Trinken, Schultern locker, ruhig atmen.' },
};
export const nameOf = mv => (MOVES[mv] && MOVES[mv].n) || (EX[mv] && EX[mv].n) || mv;

/* ---------- Combos (8 Beats) ---------- */
const CH = { '1': 'jab', '2': 'cross', '3': 'lhook', '4': 'rhook', '5': 'lupper', '6': 'rupper', d: 'duck', l: 'slipl', r: 'slipr', p: 'pull', f: 'fkick', k: 'rkick', n: 'knee', m: 'lknee' };
export function parseCombo(str) {
  const out = []; for (let i = 0; i < 8; i++) { const c = str[i]; if (c && CH[c]) { const mv = CH[c]; out.push({ mv, len: (MV[mv] && MV[mv].slots) || 1 }); } else out.push(null); }
  return out;
}
const POOLS = {
  B0: ['1.2.1.2.', '11..2...', '1.1.2...', '12..12..', '1...2...', '11.211.2', '12.112..', '1.12.2..', '1.2.11.2', '112.112.'],
  B1: ['123.123.', '12.3.2..', '1.23.32.', '12l2.3..', '1d3.12..', '1232....', '3.2.3.2.', '12.r23..', '125.2...', '11232...', '1.2.3.12', '12d.32..'],
  B2: ['1232.562', '12.34.32', '1265.32.', '3232.12.', '12l2.3d3', '1563.2..', '11234.2.', '5612.32.', '12r2l2.3', '3456.12.', '123d3212', '1p2.5632'],
  K0: ['12..f-..', '1.2.n...', 'f-..12..', '12n.12n.', '1.n.1.n.', 'f-.12...', '1.2.f-..', '12..n.n.'],
  K1: ['12k-....', '123.n...', 'f-12k-..', '1.2k-...', '12nm12..', '3.2.k-..', '12.3k-..', '1.f-2.n.', 'n.m.12..'],
  K2: ['123k-12.', 'f-123.k-', '12n.m.k-', '1l2.k-3.', '5612k-..', '12k-f-n.', '3k-12k-.', '12nmk-..', 'f-f-12k-'],
};
export const comboPunches = c => c.filter(x => x).length;
export const comboSay = c => c.filter(x => x).map(x => MOVES[x.mv].say).join(', ');

/* ---------- Programme ---------- */
export const DIFF = ['Einfach', 'Mittel', 'Schwer'];
export const PROGRAMS = [
  { id: 'bg', t: 'Grundlagen des Boxens', d: 'Jab und Cross im Takt – der perfekte Einstieg.', disc: 'box', lv: 0, bpm: 92, pool: 'B0', n: 42, w: 'Box' },
  { id: 'bp', t: 'Boxen Plus', d: 'Haken, Uppercuts und erste Ausweichbewegungen.', disc: 'box', lv: 1, bpm: 102, pool: 'B1', n: 42, w: 'Box' },
  { id: 'bx', t: 'Boxen Pro', d: 'Lange Kombinationen in hohem Tempo.', disc: 'box', lv: 2, bpm: 112, pool: 'B2', n: 42, w: 'Box' },
  { id: 'kg', t: 'Kickboxing-Grundlagen', d: 'Fäuste, Knie und Frontkick kombiniert.', disc: 'kick', lv: 0, bpm: 92, pool: 'K0', n: 36, w: 'Kick' },
  { id: 'kp', t: 'Kickboxen Plus', d: 'Der Roundkick kommt dazu.', disc: 'kick', lv: 1, bpm: 100, pool: 'K1', n: 36, w: 'Kick' },
  { id: 'kx', t: 'Kickboxen Pro', d: 'Volle Kombis mit Kicks und Knien.', disc: 'kick', lv: 2, bpm: 108, pool: 'K2', n: 36, w: 'Kick' },
];
const FUNC = {
  box: [['fast', 'run'], ['fast', 'jack'], ['fast', 'squat'], ['fast', 'highknees'], ['fast', 'pushup'], ['fast', 'run']],
  kick: [['knees', 'run'], ['fast', 'jack'], ['knees', 'squat'], ['fkicks', 'highknees'], ['fast', 'pushup'], ['knees', 'run']],
};
export const WARM = ['run', 'armcircle', 'jack', 'shadow', 'highknees', 'squat'];
export const COOL = ['breathe', 'stretcharm', 'stretchside', 'stretchquad'];

const cache = {};
export function workoutsOf(pid) {
  if (cache[pid]) return cache[pid];
  const P = PROGRAMS.find(p => p.id === pid); const pool = POOLS[P.pool];
  const list = [];
  for (let i = 1; i <= P.n; i++) {
    const r = rng(pid + i);
    const prog = (i - 1) / (P.n - 1);
    const rounds = 3 + Math.min(3, Math.floor(prog * 4));
    const lv = Math.min(2, P.lv + (prog > 0.7 ? 1 : 0));
    const combos = []; const funcs = [];
    for (let k = 0; k < rounds; k++) {
      const span = Math.max(3, Math.round(pool.length * (0.45 + 0.55 * prog)));
      const idx = Math.min(pool.length - 1, Math.floor(r() * span) + Math.floor(k * 0.5));
      combos.push(pool[idx]);
      funcs.push(FUNC[P.disc][(k + i) % FUNC[P.disc].length]);
    }
    list.push({ id: pid + '-' + i, pid, i, t: P.w + ' #' + i + ' ' + rounds + 'R', rounds, lv, bpm: P.bpm + Math.floor(prog * 3) * 3, combos, funcs, disc: P.disc });
  }
  return (cache[pid] = list);
}
export const findWorkout = id => { const [pid] = id.split('-'); return workoutsOf(pid).find(w => w.id === id); };

/* ---------- Zeitplan ---------- */
export const PRESETS = { full: { warm: true, func: true, cool: true }, bag: { warm: false, func: false, cool: false } };
export function buildTimeline(w, o) {
  const B = 60 / w.bpm;
  const q = (s, n) => Math.max(n, Math.round(s / (n * B)) * n) * B;
  const segs = []; let t = 0;
  const push = s => { s.start = t; s.i = segs.length; segs.push(s); t += s.dur; };
  push({ type: 'prep', sec: 'BEREIT', label: 'Gleich geht’s los', mv: 'guard', dur: q(5, 4) });
  if (o.warm) WARM.forEach(mv => push({ type: 'warm', sec: 'AUFWÄRMEN', label: EX[mv].n, mv, dur: q(40, 4) }));
  for (let r = 1; r <= w.rounds; r++) {
    const sec = 'RUNDE ' + r + '/' + w.rounds;
    push({ type: 'combo', sec, round: r, label: 'COMBO ' + r, combo: parseCombo(w.combos[r - 1]), dur: q(o.bag, 8) });
    if (o.func) w.funcs[r - 1].forEach(mv => push({ type: 'func', sec, round: r, label: EX[mv].n, mv, dur: q(40, 4) }));
    if (r < w.rounds || o.cool) push({ type: 'rest', sec, round: r, label: 'ERHOLUNG', mv: 'idle', dur: q(o.rest, 4) });
  }
  if (o.cool) COOL.forEach(mv => push({ type: 'cool', sec: 'ABWÄRMEN', label: EX[mv].n, mv, dur: q(60, 4) }));
  return { segs, total: t, B };
}
export const segAt = (tl, t) => { for (let i = 0; i < tl.segs.length; i++) { const s = tl.segs[i]; if (t < s.start + s.dur) return i; } return tl.segs.length - 1; };
export function moveAt(tl, si, t) {
  const s = tl.segs[si], B = tl.B, rel = Math.max(0, t - s.start);
  if (s.type === 'combo') {
    const f = rel / B, cyc = Math.floor(f / 8), slot = Math.floor(f) % 8;
    for (let k = slot; k >= Math.max(0, slot - 1); k--) { const c = s.combo[k]; if (c && k + c.len > slot) return { mv: c.mv, ph: (f - cyc * 8 - k) / c.len, id: s.start.toFixed(2) + ':' + cyc + ':' + k, slot: k, cyc }; }
    return { mv: 'guard', ph: (f % 2) / 2, id: null, slot, cyc, rest: true };
  }
  const len = (MV[s.mv] && MV[s.mv].slots) || 2; const f = rel / B / len;
  return { mv: s.mv, ph: f % 1, id: s.start.toFixed(2) + ':' + Math.floor(f), slot: -1 };
}
export function groupsOf(tl) {
  // für Detailseite: Abschnitte gruppieren
  const g = []; let cur = null;
  tl.segs.forEach(s => {
    if (s.type === 'prep') return;
    const key = s.type === 'warm' ? 'warm' : s.type === 'cool' ? 'cool' : 'r' + s.round;
    if (!cur || cur.key !== key) { cur = { key, title: s.type === 'warm' ? 'AUFWÄRMEN' : s.type === 'cool' ? 'ABWÄRMEN' : 'Runde ' + s.round + '/' + tl.segs.filter(x => x.type === 'combo').length, items: [], dur: 0, kind: s.type === 'warm' || s.type === 'cool' ? s.type : 'round' }; g.push(cur); }
    cur.items.push(s); cur.dur += s.dur;
  });
  return g;
}
