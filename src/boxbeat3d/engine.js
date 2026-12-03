import * as THREE from 'three';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

/* =========================================================
   3D-Engine: prozeduraler Boxer (IK), Boxsack mit Pendel,
   Strand / Studio / Lern-Bühne, Kamera-Presets, Snapshots
   Koordinaten: Boxer schaut nach +Z, seine linke Seite = +X
   ========================================================= */

export const BZ = 1.0; // Boxsack-Mitte (z)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
function srand(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

/* ---------------- Posen ---------------- */
const GUARD = {
  root: [0, 0, 0],
  pel: [0, 0.93, 0, -0.45, 0.04, 0],
  ch: [-0.12, 0.08, 0],
  hd: [0.57, 0.1, 0],
  lh: [0.13, 1.5, 0.25], rh: [-0.07, 1.5, 0.1],
  le: [0.6, -1, 0], re: [-0.6, -1, 0],
  lf: [0.13, 0.075, 0.2], rf: [-0.16, 0.075, -0.22],
  lk: [0.3, 0, 1], rk: [-0.1, 0, 1],
  lfy: -0.25, rfy: -0.8, lfp: 0, rfp: 0,
};
const STAND = {
  root: [0, 0, 0],
  pel: [0, 0.96, 0, 0, 0, 0],
  ch: [0, 0, 0], hd: [0, 0, 0],
  lh: [0.21, 0.97, 0.04], rh: [-0.21, 0.97, 0.04],
  le: [0.4, 0, -1], re: [-0.4, 0, -1],
  lf: [0.11, 0.075, 0], rf: [-0.11, 0.075, 0],
  lk: [0, 0, 1], rk: [0, 0, 1],
  lfy: 0.1, rfy: -0.1, lfp: 0, rfp: 0,
};
const PLANK = {
  root: [0.02, -0.02, 0],
  pel: [0, 0.455, -0.435, 0, 1.22, 0],
  ch: [0, 0, 0], hd: [0, -0.55, 0],
  lh: [0.21, 0.07, 0.04], rh: [-0.21, 0.07, 0.04],
  le: [0.7, 0.2, -1], re: [-0.7, 0.2, -1],
  lf: [0.1, 0.15, -1.26], rf: [-0.1, 0.15, -1.26],
  lk: [0, -1, 0], rk: [0, -1, 0],
  lfy: 0, rfy: 0, lfp: 1.15, rfp: 1.15,
};
const GUARD_BACK = { ...GUARD, root: [0, -0.4, 0] };
const BASES = { guard: GUARD, stand: STAND, plank: PLANK, gback: GUARD_BACK };

function lerpPose(a, b, t) {
  const o = {};
  for (const k in a) { const x = a[k], y = b[k] === undefined ? x : b[k]; o[k] = Array.isArray(x) ? x.map((v, i) => lerp(v, y[i], t)) : lerp(x, y, t); }
  return o;
}
const mx = v => [-v[0], v[1], v[2]];
function mirrorPose(p) {
  return {
    root: [-p.root[0], p.root[1], -p.root[2]],
    pel: [-p.pel[0], p.pel[1], p.pel[2], -p.pel[3], p.pel[4], -p.pel[5]],
    ch: [-p.ch[0], p.ch[1], -p.ch[2]], hd: [-p.hd[0], p.hd[1], -p.hd[2]],
    lh: mx(p.rh), rh: mx(p.lh), lf: mx(p.rf), rf: mx(p.lf), lk: mx(p.rk), rk: mx(p.lk), le: mx(p.re), re: mx(p.le),
    lfy: -p.rfy, rfy: -p.lfy, lfp: p.rfp, rfp: p.lfp,
  };
}

/* ---- Teil-Posen ---- */
const JAB = { pel: [0, 0.92, 0.05, -0.62, 0.06, 0], ch: [-0.28, 0.1, 0], hd: [0.9, 0.1, 0], lh: [0.06, 1.47, 0.72], le: [1, -0.3, 0], rh: [-0.05, 1.5, 0.12] };
const CROSS = { pel: [0, 0.92, 0.06, -0.05, 0.07, 0], ch: [0.32, 0.1, 0], hd: [-0.27, 0.1, 0], rh: [-0.01, 1.47, 0.74], re: [-1, -0.3, 0], lh: [0.12, 1.5, 0.16], rfy: -0.25, rf: [-0.15, 0.09, -0.21] };
const LHOOK_W = { ch: [-0.35, 0.08, 0], hd: [0.8, 0.1, 0], lh: [0.2, 1.47, 0.26] };
const LHOOK = { pel: [0.0, 0.91, 0.17, -0.12, 0.06, 0], ch: [0.38, 0.08, -0.05], hd: [-0.26, 0.1, 0], lh: [0.04, 1.46, 0.74], le: [1, 0.35, -0.2], rh: [-0.06, 1.5, 0.14], lfy: 0.25, lf: [0.13, 0.075, 0.34] };
const RHOOK_W = { ch: [0.15, 0.08, 0], hd: [0.3, 0.1, 0], rh: [-0.2, 1.47, 0.2] };
const RHOOK = { pel: [0, 0.91, 0.16, -0.62, 0.06, 0], ch: [-0.4, 0.08, 0.05], hd: [1.02, 0.1, 0], rh: [-0.04, 1.46, 0.76], re: [-1, 0.35, -0.2], lh: [0.14, 1.5, 0.2], rfy: -0.15 };
const LUP_W = { pel: [0.03, 0.84, 0, -0.35, 0.14, 0.05], ch: [-0.22, 0.16, 0], hd: [0.57, -0.05, 0], lh: [0.17, 1.15, 0.3], le: [0.3, -1, -0.2] };
const LUP = { pel: [0, 0.95, 0.14, -0.25, 0.04, 0], ch: [0.12, 0.0, -0.05], hd: [0.13, 0.1, 0], lh: [0.04, 1.5, 0.66], le: [0.2, -1, -0.5] };
const RUP_W = { pel: [-0.02, 0.84, 0, -0.55, 0.14, -0.05], ch: [-0.05, 0.16, 0], hd: [0.6, -0.05, 0], rh: [-0.06, 1.12, 0.24], re: [-0.3, -1, -0.2] };
const RUP = { pel: [0, 0.95, 0.14, -0.1, 0.04, 0], ch: [0.28, 0, 0.05], hd: [-0.18, 0.1, 0], rh: [0.0, 1.5, 0.68], re: [-0.2, -1, -0.5], rfy: -0.3 };
const DUCK = { pel: [0, 0.68, -0.04, -0.45, 0.28, 0], ch: [-0.12, 0.38, 0], hd: [0.57, -0.4, 0], lh: [0.14, 1.15, 0.38], rh: [-0.04, 1.13, 0.25], lk: [0.4, 0, 1], rk: [-0.2, 0, 1] };
const SLIPL = { pel: [0.07, 0.88, 0, -0.5, 0.1, -0.06], ch: [-0.15, 0.15, -0.28], hd: [0.62, 0.05, 0.18], lh: [0.3, 1.4, 0.24], rh: [0.07, 1.42, 0.14] };
const SLIPR = { pel: [-0.06, 0.88, 0, -0.35, 0.1, 0.06], ch: [-0.08, 0.15, 0.28], hd: [0.45, 0.05, -0.18], lh: [-0.02, 1.42, 0.27], rh: [-0.24, 1.42, 0.08] };
const PULL = { pel: [0, 0.92, -0.1, -0.45, -0.06, 0], ch: [-0.12, -0.22, 0], hd: [0.57, 0.32, 0], lh: [0.13, 1.48, 0.13], rh: [-0.07, 1.48, 0.0] };
const FK_C = { pel: [0, 0.95, -0.03, -0.3, -0.05, 0], ch: [-0.1, -0.08, 0], hd: [0.4, 0.14, 0], lf: [0.1, 0.6, 0.3], lk: [0, 1, 1], lfp: 0.3, lfy: 0 };
const FK = { pel: [0, 0.97, -0.08, -0.2, -0.2, 0], ch: [-0.1, -0.12, 0], hd: [0.3, 0.32, 0], lf: [0.06, 0.98, 0.84], lk: [0, 1, 0.2], lfp: -1.1, lfy: 0, lh: [0.15, 1.46, 0.2], rh: [-0.05, 1.46, 0.04] };
const RK_C = { pel: [0.04, 0.94, 0.02, 0.1, 0.0, -0.05], ch: [0.05, 0.05, 0], hd: [-0.15, 0.1, 0], rf: [-0.22, 0.48, -0.02], rk: [-0.5, 0.6, 0.7], rfy: -1.2, lfy: 0.3 };
const RK = { pel: [0.07, 0.97, 0.05, 0.95, 0.0, -0.28], ch: [-0.35, 0.1, 0.18], hd: [-0.6, 0.1, 0.12], rf: [0.14, 1.05, 0.96], rk: [-0.2, 1, 0], rfy: 0.6, rfp: 0, rh: [-0.42, 1.05, -0.25], re: [-1, 0, 0], lh: [0.12, 1.5, 0.18], lfy: 0.7 };
const KNEE = { pel: [0.03, 0.95, 0.3, -0.2, -0.15, 0], ch: [-0.1, 0.28, 0], hd: [0.3, -0.12, 0], rf: [-0.05, 0.62, 0.36], rk: [0, 0.5, 1], rfp: 0.9, lh: [0.15, 1.32, 0.7], rh: [-0.03, 1.32, 0.7], lfy: 0.0 };
const LKNEE = { pel: [-0.03, 0.95, 0.22, -0.2, -0.15, 0], ch: [-0.05, 0.28, 0], hd: [0.25, -0.12, 0], lf: [0.08, 0.62, 0.5], lk: [0, 0.5, 1], lfp: 0.9, lh: [0.15, 1.32, 0.7], rh: [-0.03, 1.32, 0.7], rfy: -0.4 };

// Fitness / Aufwärmen
const RUN_A = { pel: [0, 0.94, 0, 0, 0.03, 0], lh: [0.17, 1.1, 0.12], rh: [-0.17, 1.1, 0.12], le: [0.2, -0.3, -1], re: [-0.2, -0.3, -1] };
const RUN_L = { ...RUN_A, pel: [0, 0.97, 0, 0.05, 0.03, 0], lf: [0.11, 0.32, 0.08], lk: [0, 0.3, 1], rh: [-0.15, 1.2, 0.26], lh: [0.18, 1.02, -0.1] };
const RUN_R = { ...RUN_A, pel: [0, 0.97, 0, -0.05, 0.03, 0], rf: [-0.11, 0.32, 0.08], rk: [0, 0.3, 1], lh: [0.15, 1.2, 0.26], rh: [-0.18, 1.02, -0.1] };
const HK_L = { ...RUN_L, lf: [0.11, 0.5, 0.14], lk: [0, 0.6, 1], pel: [0, 0.98, 0, 0.05, -0.03, 0] };
const HK_R = { ...RUN_R, rf: [-0.11, 0.5, 0.14], rk: [0, 0.6, 1], pel: [0, 0.98, 0, -0.05, -0.03, 0] };
const JK_C = { pel: [0, 0.96, 0, 0, 0, 0], lf: [0.1, 0.075, 0], rf: [-0.1, 0.075, 0], lh: [0.2, 0.96, 0.03], rh: [-0.2, 0.96, 0.03], le: [1, 0, 0], re: [-1, 0, 0] };
const JK_M = { pel: [0, 1.05, 0, 0, 0, 0], lf: [0.22, 0.16, 0], rf: [-0.22, 0.16, 0], lh: [0.62, 1.55, 0.03], rh: [-0.62, 1.55, 0.03], le: [1, 0, 0], re: [-1, 0, 0], lfp: 0.4, rfp: 0.4 };
const JK_O = { pel: [0, 0.93, 0, 0, 0, 0], lf: [0.34, 0.075, 0], rf: [-0.34, 0.075, 0], lfy: 0.45, rfy: -0.45, lh: [0.24, 2.06, 0.03], rh: [-0.24, 2.06, 0.03], le: [1, 0, 0], re: [-1, 0, 0], lk: [0.6, 0, 1], rk: [-0.6, 0, 1] };
const SQ_U = { lf: [0.17, 0.075, 0], rf: [-0.17, 0.075, 0], lfy: 0.3, rfy: -0.3, lh: [0.16, 1.32, 0.32], rh: [-0.16, 1.32, 0.32], le: [0.5, -1, 0], re: [-0.5, -1, 0] };
const SQ_D = { ...SQ_U, pel: [0, 0.58, -0.2, 0, 0.5, 0], ch: [0, 0.22, 0], hd: [0, -0.6, 0], lh: [0.15, 1.12, 0.42], rh: [-0.15, 1.12, 0.42], lk: [0.5, 0, 1], rk: [-0.5, 0, 1] };
const PU_D = { pel: [0, 0.283, -0.39, 0, 1.42, 0], hd: [0, -0.75, 0] };
const SIDE_UP = { lh: [0.14, 2.03, 0.02], rh: [-0.14, 2.03, 0.02], le: [1, 0, 0], re: [-1, 0, 0], lf: [0.15, 0.075, 0], rf: [-0.15, 0.075, 0] };
const SIDE_L = { ...SIDE_UP, pel: [-0.05, 0.96, 0, 0, 0, -0.06], ch: [0, 0, -0.4], hd: [0, 0, -0.1], lh: [0.62, 1.82, 0.02], rh: [0.38, 1.94, 0.02] };
const SIDE_R = { ...SIDE_UP, pel: [0.05, 0.96, 0, 0, 0, 0.06], ch: [0, 0, 0.4], hd: [0, 0, 0.1], lh: [-0.38, 1.94, 0.02], rh: [-0.62, 1.82, 0.02] };
const ARM_L = { lh: [-0.27, 1.36, 0.12], le: [0, 0, 1], rh: [-0.02, 1.3, 0.2], re: [-0.4, -1, 0], ch: [0.1, 0, 0] };
const ARM_R = { rh: [0.27, 1.36, 0.12], re: [0, 0, 1], lh: [0.02, 1.3, 0.2], le: [0.4, -1, 0], ch: [-0.1, 0, 0] };
const QUAD_L = { pel: [-0.04, 0.96, 0, 0, 0, 0], lf: [0.12, 0.82, -0.3], lk: [0, -1, 0.15], lfp: -0.6, lh: [0.16, 0.85, -0.32], le: [0.5, 0, 1], rh: [-0.55, 1.32, 0.05], re: [-1, 0, 0], rf: [-0.06, 0.075, 0] };
const QUAD_R = { pel: [0.04, 0.96, 0, 0, 0, 0], rf: [-0.12, 0.82, -0.3], rk: [0, -1, 0.15], rfp: -0.6, rh: [-0.16, 0.85, -0.32], re: [-0.5, 0, 1], lh: [0.55, 1.32, 0.05], le: [1, 0, 0], lf: [0.06, 0.075, 0] };
const BR_U = { pel: [0, 0.97, 0, 0, -0.04, 0], ch: [0, -0.06, 0], hd: [0, -0.15, 0], lh: [0.22, 2.03, 0.05], rh: [-0.22, 2.03, 0.05], le: [1, 0, 0], re: [-1, 0, 0] };
const BR_S = { lh: [0.6, 1.45, 0.05], rh: [-0.6, 1.45, 0.05], le: [1, 0, 0], re: [-1, 0, 0] };

function circleKeys() {
  const ks = [];
  for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI * 2; const y = 1.47 + Math.cos(a) * 0.56, z = Math.sin(a) * 0.56; ks.push([i / 8, { lh: [0.27, y, z], rh: [-0.27, y, z], le: [1, 0, 0], re: [-1, 0, 0] }]); }
  return ks;
}

/* ---- Bewegungen ----
   slots: Länge in Beats, hit: Trefferzeitpunkte (Phase), push: [x,z,Stärke] */
export const MV = {
  guard: { base: 'guard', slots: 2, keys: [[0.5, { pel: [0, 0.9, 0.0, -0.45, 0.05, 0], lh: [0.13, 1.47, 0.25], rh: [-0.07, 1.47, 0.1] }]] },
  jab: { slots: 1, hit: [0.28], push: [0, 1, 0.7], keys: [[0.28, JAB], [0.42, JAB]] },
  cross: { slots: 1, hit: [0.3], push: [0, 1, 1.1], keys: [[0.3, CROSS], [0.45, CROSS]] },
  lhook: { slots: 1, hit: [0.38], push: [-1, 0.4, 1.0], twist: -1, keys: [[0.16, LHOOK_W], [0.38, LHOOK], [0.5, LHOOK]] },
  rhook: { slots: 1, hit: [0.38], push: [1, 0.4, 1.0], twist: 1, keys: [[0.16, RHOOK_W], [0.38, RHOOK], [0.5, RHOOK]] },
  lupper: { slots: 1, hit: [0.42], push: [0, 1, 0.8], keys: [[0.2, LUP_W], [0.42, LUP], [0.52, LUP]] },
  rupper: { slots: 1, hit: [0.42], push: [0, 1, 0.9], keys: [[0.2, RUP_W], [0.42, RUP], [0.52, RUP]] },
  duck: { slots: 1, keys: [[0.45, DUCK], [0.6, DUCK]] },
  slipl: { slots: 1, keys: [[0.4, SLIPL], [0.6, SLIPL]] },
  slipr: { slots: 1, keys: [[0.4, SLIPR], [0.6, SLIPR]] },
  pull: { slots: 1, keys: [[0.4, PULL], [0.6, PULL]] },
  fkick: { slots: 2, hit: [0.45], push: [0, 1, 1.5], keys: [[0.22, FK_C], [0.45, FK], [0.56, FK], [0.72, FK_C]] },
  rkick: { slots: 2, hit: [0.45], push: [1, 0.3, 1.8], twist: 1.5, keys: [[0.2, RK_C], [0.45, RK], [0.55, RK], [0.75, RK_C]] },
  knee: { slots: 1, hit: [0.42], push: [0, 1, 1.0], keys: [[0.42, KNEE], [0.58, KNEE]] },
  lknee: { slots: 1, hit: [0.42], push: [0, 1, 0.9], keys: [[0.42, LKNEE], [0.58, LKNEE]] },
  // Funktional
  fast: { slots: 1, hit: [0.2, 0.7], push: [0, 1, 0.45], keys: [[0.2, JAB], [0.42, {}], [0.7, CROSS], [0.92, {}]] },
  shadow: { base: 'gback', slots: 2, keys: [[0.14, JAB], [0.3, {}], [0.62, CROSS], [0.82, {}]] },
  run: { base: 'stand', slots: 2, keys: [[0, RUN_A], [0.25, RUN_L], [0.5, RUN_A], [0.75, RUN_R], [1, RUN_A]] },
  highknees: { base: 'stand', slots: 1, keys: [[0, RUN_A], [0.25, HK_L], [0.5, RUN_A], [0.75, HK_R], [1, RUN_A]] },
  jack: { base: 'stand', slots: 2, keys: [[0, JK_C], [0.25, JK_M], [0.5, JK_O], [0.75, JK_M], [1, JK_C]] },
  squat: { base: 'stand', slots: 4, keys: [[0, SQ_U], [0.5, SQ_D], [1, SQ_U]] },
  pushup: { base: 'plank', slots: 4, keys: [[0, {}], [0.5, PU_D], [1, {}]] },
  armcircle: { base: 'stand', slots: 4, lin: true, keys: circleKeys() },
  knees: { slots: 2, hit: [0.21, 0.71], push: [0, 1, 0.8], keys: [[0.21, KNEE], [0.35, KNEE], [0.5, {}], [0.71, LKNEE], [0.85, LKNEE]] },
  fkicks: { slots: 4, hit: [0.22], push: [0, 1, 1.2], keys: [[0.1, FK_C], [0.22, FK], [0.3, FK], [0.42, FK_C], [0.55, {}]] },
  // Abwärmen
  stretchside: { base: 'stand', slots: 8, keys: [[0, SIDE_UP], [0.2, SIDE_L], [0.35, SIDE_L], [0.5, SIDE_UP], [0.7, SIDE_R], [0.85, SIDE_R], [1, SIDE_UP]] },
  stretcharm: { base: 'stand', slots: 8, keys: [[0, {}], [0.12, ARM_L], [0.4, ARM_L], [0.5, {}], [0.62, ARM_R], [0.9, ARM_R], [1, {}]] },
  stretchquad: { base: 'stand', slots: 8, keys: [[0, {}], [0.12, QUAD_L], [0.4, QUAD_L], [0.5, {}], [0.62, QUAD_R], [0.9, QUAD_R], [1, {}]] },
  breathe: { base: 'stand', slots: 8, keys: [[0, {}], [0.25, BR_S], [0.5, BR_U], [0.75, BR_S], [1, {}]] },
  idle: { base: 'stand', slots: 4, keys: [[0, {}], [0.5, { pel: [0, 0.955, 0, 0, 0.02, 0], ch: [0, -0.03, 0], lh: [0.215, 0.98, 0.03], rh: [-0.215, 0.98, 0.03] }], [1, {}]] },
};

export function poseOf(id, ph) {
  const m = MV[id] || MV.guard; const B = BASES[m.base || 'guard'];
  let ks = m._k;
  if (!ks) {
    ks = m.keys.map(([p, q]) => [p, { ...B, ...q }]);
    if (ks[0][0] > 0) ks.unshift([0, B]);
    if (ks[ks.length - 1][0] < 1) ks.push([1, B]);
    m._k = ks;
  }
  ph = clamp(ph, 0, 1);
  let i = 0; while (i < ks.length - 2 && ph > ks[i + 1][0]) i++;
  const [p0, a] = ks[i], [p1, b] = ks[i + 1];
  const t = p1 > p0 ? clamp((ph - p0) / (p1 - p0), 0, 1) : 0;
  return lerpPose(a, b, m.lin ? t : smooth(t));
}
export const baseOf = id => (MV[id] && MV[id].base) || 'guard';

/* ---------------- Texturen ---------------- */
function ctex(w, h, draw, rep, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  t.anisotropy = 4; return t;
}
function speckle(g, w, h, base, cols, n, smin, smax, seed) {
  const r = srand(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { g.globalAlpha = 0.15 + r() * 0.5; g.fillStyle = cols[Math.floor(r() * cols.length)]; const s = smin + r() * (smax - smin); g.fillRect(r() * w, r() * h, s, s); }
  g.globalAlpha = 1;
}
function gradTex(stops) { return ctex(4, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); stops.forEach(([p, c]) => gr.addColorStop(p, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h); }); }

/* ---------------- Rig (Boxer) ---------------- */
const UA = 0.29, FA = 0.26, TH = 0.45, SH = 0.44;
const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Vector3();

function ik(A, T, a, b, pole, mid, end) {
  const dir = _d.subVectors(T, A); let d = dir.length();
  if (d < 1e-5) { dir.set(0, -1, 0); d = 1e-5; } else dir.divideScalar(d);
  d = clamp(d, Math.abs(a - b) + 0.02, a + b - 0.002);
  end.copy(A).addScaledVector(dir, d);
  const ca = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
  const p = _p.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (p.lengthSq() < 1e-6) p.set(0, 0, 1).addScaledVector(dir, -dir.z);
  p.normalize();
  mid.copy(A).addScaledVector(dir, a * ca).addScaledVector(p, a * sa);
}

export const LOOK_DEFAULT = { skin: '#c98e66', shirt: '#d42a22', shorts: '#46679a', glove: '#151515', hair: '#2a1d16', shoe: '#f2f2f2' };

class Rig {
  constructor() {
    const std = (c, r = 0.7, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });
    const denim = ctex(256, 256, (g, w, h) => { speckle(g, w, h, '#6f8fbf', ['#ffffff', '#2c4670', '#9fb6d8'], 5000, 1, 2, 7); g.globalAlpha = 0.12; g.strokeStyle = '#1d3150'; for (let i = -h; i < w; i += 4) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); } g.globalAlpha = 1; }, [3, 3]);
    this.m = {
      skin: std(LOOK_DEFAULT.skin, 0.55),
      shirt: std(LOOK_DEFAULT.shirt, 0.85),
      shorts: std(LOOK_DEFAULT.shorts, 0.95, { map: denim }),
      glove: std(LOOK_DEFAULT.glove, 0.32, { envMapIntensity: 1.4 }),
      hair: std(LOOK_DEFAULT.hair, 0.9),
      shoe: std(LOOK_DEFAULT.shoe, 0.6),
      sole: std('#3a3a3a', 0.9),
      dark: std('#1a1210', 0.5),
      white: std('#f5f5f5', 0.4),
    };
    const M = this.m;
    const mesh = (geo, mat, parent, pos, scale) => { const o = new THREE.Mesh(geo, mat); o.castShadow = true; o.receiveShadow = false; if (pos) o.position.set(...pos); if (scale) o.scale.set(...scale); parent.add(o); return o; };
    this.mesh = mesh;
    const root = this.root = new THREE.Group();
    const pel = this.pel = new THREE.Group(); root.add(pel);
    const chest = this.chest = new THREE.Group(); chest.position.y = 0.1; pel.add(chest);
    const head = this.head = new THREE.Group(); head.position.set(0, 0.47, -0.005); chest.add(head);
    const limbs = this.limbs = new THREE.Group(); root.add(limbs);

    // Becken / Shorts
    const pelv = new THREE.LatheGeometry([[0.0, -0.15], [0.12, -0.15], [0.162, -0.1], [0.172, 0.0], [0.163, 0.08], [0.152, 0.14], [0.0, 0.14]].map(([r, y]) => new THREE.Vector2(r, y)), 28);
    mesh(pelv, M.shorts, pel, [0, 0, 0], [1, 1, 0.72]);
    mesh(new THREE.CylinderGeometry(0.157, 0.16, 0.035, 28), std('#2f4a73', 0.9), pel, [0, 0.12, 0], [1, 1, 0.74]);
    // Torso / Shirt
    const tor = new THREE.LatheGeometry([[0, -0.06], [0.14, -0.06], [0.138, 0.04], [0.15, 0.15], [0.17, 0.26], [0.178, 0.34], [0.17, 0.4], [0.14, 0.445], [0.09, 0.472], [0.055, 0.485], [0, 0.485]].map(([r, y]) => new THREE.Vector2(r, y)), 32);
    mesh(tor, M.shirt, chest, [0, 0, 0], [1, 1, 0.7]);
    [1, -1].forEach(s => mesh(new THREE.SphereGeometry(0.056, 18, 12), M.shirt, chest, [s * 0.16, 0.392, 0], [1, 0.9, 1.0]));
    // Kopf
    mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.13, 16), M.skin, head, [0, 0.05, 0]);
    const skull = mesh(new THREE.SphereGeometry(0.104, 28, 20), M.skin, head, [0, 0.175, 0.012], [0.9, 1.08, 1.0]);
    mesh(new THREE.SphereGeometry(0.078, 20, 14), M.skin, head, [0, 0.125, 0.04], [1.0, 0.92, 1.0]); // Kiefer
    mesh(new THREE.SphereGeometry(0.112, 28, 16, 0, Math.PI * 2, 0, 1.35), M.hair, head, [0, 0.192, 0.0], [0.93, 1.05, 1.04]).rotation.x = -0.35;
    [1, -1].forEach(s => {
      mesh(new THREE.SphereGeometry(0.026, 12, 10), M.skin, head, [s * 0.094, 0.17, 0.0], [0.5, 1, 0.8]);
      mesh(new THREE.SphereGeometry(0.011, 10, 8), M.dark, head, [s * 0.034, 0.188, 0.1]);
      mesh(new THREE.BoxGeometry(0.035, 0.008, 0.01), M.hair, head, [s * 0.035, 0.208, 0.104]).rotation.z = s * -0.1;
    });
    mesh(new THREE.ConeGeometry(0.016, 0.04, 10), M.skin, head, [0, 0.16, 0.115]).rotation.x = Math.PI / 2;
    mesh(new THREE.BoxGeometry(0.034, 0.006, 0.01), std('#8a4a3a', 0.6), head, [0, 0.122, 0.104]);

    // Gliedmassen (im Root-Raum)
    const cyl = (rA, rB, len, mat) => { const o = mesh(new THREE.CylinderGeometry(rB, rA, len, 18, 1), mat, limbs); o.userData.len = len; return o; };
    const sph = (r, mat) => mesh(new THREE.SphereGeometry(r, 16, 12), mat, limbs);
    this.L = {};
    for (const s of ['l', 'r']) {
      const o = this.L[s] = {};
      o.thigh = cyl(0.083, 0.06, TH, M.skin);
      o.short = cyl(0.1, 0.088, 0.29, M.shorts);
      o.knee = sph(0.058, M.skin);
      o.shin = cyl(0.058, 0.042, SH, M.skin);
      o.calf = mesh(new THREE.SphereGeometry(0.062, 14, 10), M.skin, limbs); o.calf.scale.set(1, 2.2, 1);
      o.ua = cyl(0.05, 0.042, UA, M.skin);
      o.sleeve = cyl(0.064, 0.058, 0.13, M.shirt);
      o.elbow = sph(0.042, M.skin);
      o.fa = cyl(0.042, 0.035, FA, M.skin);
      // Handschuh
      const gl = o.glove = new THREE.Group(); limbs.add(gl);
      mesh(new THREE.SphereGeometry(0.068, 22, 16), M.glove, gl, [0, 0.04, 0.0], [1.05, 1.32, 1.12]);
      mesh(new THREE.CapsuleGeometry(0.024, 0.05, 6, 10), M.glove, gl, [s === 'l' ? -0.05 : 0.05, 0.01, -0.035]).rotation.x = 0.35;
      mesh(new THREE.CylinderGeometry(0.054, 0.05, 0.1, 18), M.glove, gl, [0, -0.055, 0]);
      mesh(new THREE.CylinderGeometry(0.0555, 0.0555, 0.016, 18), M.white, gl, [0, -0.06, 0]);
      // Schuh
      const sh = o.shoe = new THREE.Group(); sh.rotation.order = 'YXZ'; limbs.add(sh);
      mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.07, 14), M.white, sh, [0, 0.005, 0]);
      mesh(new RoundedBoxGeometry(0.1, 0.075, 0.265, 3, 0.03), M.shoe, sh, [0, -0.03, 0.06]);
      mesh(new RoundedBoxGeometry(0.106, 0.026, 0.272, 2, 0.01), M.sole, sh, [0, -0.064, 0.06]);
      mesh(new THREE.BoxGeometry(0.06, 0.012, 0.09), M.sole, sh, [0, 0.008, 0.1]);
    }
    this.v = { sh: new THREE.Vector3(), hip: new THREE.Vector3(), mid: new THREE.Vector3(), end: new THREE.Vector3(), t: new THREE.Vector3(), pole: new THREE.Vector3() };
  }
  setLook(look) {
    const L = { ...LOOK_DEFAULT, ...(look || {}) };
    this.m.skin.color.set(L.skin); this.m.shirt.color.set(L.shirt); this.m.glove.color.set(L.glove); this.m.hair.color.set(L.hair); this.m.shoe.color.set(L.shoe);
    this.m.shorts.color.set(L.shorts).multiplyScalar(1.35);
  }
  place(o, A, B, off = 0) {
    const dir = _c.subVectors(B, A).normalize();
    o.quaternion.setFromUnitVectors(UP, dir);
    o.position.copy(A).addScaledVector(dir, off + o.userData.len / 2);
  }
  apply(p) {
    const { root, pel, chest, head } = this;
    root.position.set(p.root[0], 0, p.root[1]); root.rotation.y = p.root[2];
    pel.position.set(p.pel[0], p.pel[1], p.pel[2]); pel.rotation.set(p.pel[4], p.pel[3], p.pel[5], 'YXZ');
    chest.rotation.set(p.ch[1], p.ch[0], p.ch[2], 'YXZ');
    head.rotation.set(p.hd[1], p.hd[0], p.hd[2], 'YXZ');
    pel.updateMatrix(); chest.updateMatrix();
    const V = this.v;
    for (const s of ['l', 'r']) {
      const o = this.L[s], sg = s === 'l' ? 1 : -1;
      // Arm
      V.sh.set(sg * 0.18, 0.4, -0.005).applyMatrix4(chest.matrix).applyMatrix4(pel.matrix);
      V.t.fromArray(p[s + 'h']); V.pole.fromArray(p[s + 'e']).normalize();
      ik(V.sh, V.t, UA, FA, V.pole, V.mid, V.end);
      this.place(o.ua, V.sh, V.mid); this.place(o.sleeve, V.sh, V.mid, -0.02);
      o.elbow.position.copy(V.mid);
      this.place(o.fa, V.mid, V.end);
      const fd = _a.subVectors(V.end, V.mid).normalize();
      o.glove.position.copy(V.end).addScaledVector(fd, 0.035); o.glove.quaternion.setFromUnitVectors(UP, fd);
      // Bein
      V.hip.set(sg * 0.09, -0.07, 0).applyMatrix4(pel.matrix);
      V.t.fromArray(p[s + 'f']); V.pole.fromArray(p[s + 'k']).normalize();
      ik(V.hip, V.t, TH, SH, V.pole, V.mid, V.end);
      this.place(o.thigh, V.hip, V.mid); this.place(o.short, V.hip, V.mid, -0.04);
      o.knee.position.copy(V.mid);
      this.place(o.shin, V.mid, V.end);
      const sd = _b.subVectors(V.end, V.mid).normalize();
      o.calf.position.copy(V.mid).addScaledVector(sd, 0.14); o.calf.quaternion.setFromUnitVectors(UP, sd); o.calf.translateZ(-0.012);
      o.shoe.position.copy(V.end); o.shoe.rotation.set(p[s + 'fp'], p[s + 'fy'], 0, 'YXZ');
    }
  }
}

/* ---------------- Boxsack ---------------- */
function chainLinks(pts, mat) {
  // pts: [[A,B],...] Liste von Segmenten
  let total = 0; const L = 0.034; pts.forEach(([A, B]) => { total += Math.ceil(A.distanceTo(B) / L); });
  const geo = new THREE.TorusGeometry(0.011, 0.0034, 6, 14); geo.scale(1, 1.55, 1);
  const im = new THREE.InstancedMesh(geo, mat, total); im.castShadow = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
  let k = 0;
  pts.forEach(([A, B]) => {
    const n = Math.ceil(A.distanceTo(B) / L); const dir = new THREE.Vector3().subVectors(B, A).normalize();
    q.setFromUnitVectors(UP, dir);
    for (let i = 0; i < n; i++) {
      pos.copy(A).lerp(B, (i + 0.5) / n);
      q2.setFromAxisAngle(UP, i % 2 ? Math.PI / 2 : 0); const qq = q.clone().multiply(q2);
      m4.compose(pos, qq, s); im.setMatrixAt(k++, m4);
    }
  });
  return im;
}
function buildBag() {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#9a9a9a', metalness: 0.9, roughness: 0.32 });
  const black = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.55, metalness: 0.3 });
  // Gestell
  const post = new THREE.BoxGeometry(0.07, 2.74, 0.07);
  const PZ = BZ + 0.62;
  [0.85, -0.85].forEach(x => { const p = new THREE.Mesh(post, black); p.position.set(x, 1.37, PZ); p.castShadow = true; g.add(p); const f = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 1.3), black); f.position.set(x, 0.03, PZ); f.castShadow = f.receiveShadow = true; g.add(f); });
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.08, 0.08), black); top.position.set(0, 2.72, PZ); top.castShadow = true; g.add(top);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.72), black); arm.position.set(0, 2.68, PZ - 0.34); arm.castShadow = true; g.add(arm);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.05, 0.06), black); bar.position.set(0, 0.05, PZ); bar.castShadow = true; g.add(bar);
  // Pendel
  const piv = new THREE.Group(); piv.position.set(0, 2.64, BZ); g.add(piv);
  const sw = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 8, 16), metal); sw.position.y = -0.6; piv.add(sw);
  const tex = ctex(512, 512, (c, w, h) => {
    speckle(c, w, h, '#b3201c', ['#7a1210', '#d2362d', '#5c0d0b'], 9000, 1, 3, 3);
    const gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(0,0,0,0.25)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.05)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)');
    for (let i = 0; i < 4; i++) { c.fillStyle = gr; c.fillRect(i * 128, 0, 128, h); }
    c.strokeStyle = 'rgba(40,0,0,0.8)'; c.lineWidth = 3; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(i * 128 + 1, 0); c.lineTo(i * 128 + 1, h); c.stroke(); }
    c.setLineDash([6, 6]); c.strokeStyle = 'rgba(255,220,200,0.35)'; c.lineWidth = 1.5;
    [14, h - 14].forEach(y => { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); });
    for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(i * 128 + 8, 0); c.lineTo(i * 128 + 8, h); c.stroke(); }
    c.setLineDash([]);
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(0, 230, w, 46);
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(0, 236, w, 4); c.fillRect(0, 266, w, 4);
  });
  const bagM = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.48, metalness: 0.05, envMapIntensity: 0.9 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 1.0, 40, 1), bagM); body.position.y = -1.36; body.castShadow = true; body.receiveShadow = true; piv.add(body);
  const capM = new THREE.MeshStandardMaterial({ color: '#2a0a08', roughness: 0.6 });
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.176, 0.04, 40), capM); cap.position.y = -0.87; piv.add(cap);
  const capB = new THREE.Mesh(new THREE.CylinderGeometry(0.176, 0.16, 0.035, 40), capM); capB.position.y = -1.875; capB.castShadow = true; piv.add(capB);
  const segs = [[new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.58, 0)]];
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; const P = new THREE.Vector3(Math.cos(a) * 0.13, -0.86, Math.sin(a) * 0.13); segs.push([new THREE.Vector3(0, -0.62, 0), P]); const d = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0045, 6, 12), metal); d.position.copy(P); d.rotation.y = -a; piv.add(d); }
  piv.add(chainLinks(segs, metal));
  const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 10), black); hook.position.set(0, 0.025, 0); g.add(hook); hook.position.set(0, 2.66, BZ);
  return { g, piv, body, st: { ax: 0, az: 0, vx: 0, vz: 0, tw: 0, vt: 0, sh: 0 } };
}

/* ---------------- Umgebungen ---------------- */
function addM(parent, geo, mat, pos, rot, cast = false, recv = false) { const o = new THREE.Mesh(geo, mat); if (pos) o.position.set(...pos); if (rot) o.rotation.set(...rot); o.castShadow = cast; o.receiveShadow = recv; parent.add(o); return o; }

function buildBeach() {
  const g = new THREE.Group();
  const sky = addM(g, new THREE.SphereGeometry(180, 32, 16), new THREE.MeshBasicMaterial({ map: gradTex([[0, '#2f7fd0'], [0.3, '#6fb2ea'], [0.47, '#c4e3f6'], [0.5, '#eef6f8'], [0.52, '#eadcc0'], [1, '#eadcc0']]), side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1;
  // Sand
  const sandT = ctex(512, 512, (c, w, h) => speckle(c, w, h, '#e3c896', ['#c9a974', '#f6e3bc', '#b89463', '#fff4d8'], 26000, 1, 2.5, 11), [60, 60]);
  const sg = new THREE.PlaneGeometry(400, 400, 120, 120); sg.rotateX(-Math.PI / 2);
  const pa = sg.attributes.position; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), z = pa.getZ(i), d = Math.hypot(x, z); if (d > 5 && x < 6) pa.setY(i, (Math.sin(x * 0.35) * Math.cos(z * 0.27) + Math.sin(z * 0.11 + x * 0.05)) * 0.12 * clamp((d - 5) / 6, 0, 1)); }
  sg.computeVertexNormals();
  addM(g, sg, new THREE.MeshStandardMaterial({ map: sandT, roughness: 1, envMapIntensity: 0.2 }), null, null, false, true);
  // nasser Sand + Meer
  const wet = addM(g, new THREE.PlaneGeometry(4, 400), new THREE.MeshStandardMaterial({ color: '#c3a476', roughness: 0.6 }), [9.5, 0.015, 0], [-Math.PI / 2, 0, 0], false, true);
  const seaT = ctex(256, 256, (c, w, h) => { c.fillStyle = '#2b80bd'; c.fillRect(0, 0, w, h); const r = srand(5); for (let i = 0; i < 600; i++) { c.globalAlpha = 0.08 + r() * 0.2; c.fillStyle = r() < 0.5 ? '#bfe6ff' : '#14507e'; c.fillRect(r() * w, r() * h, 6 + r() * 30, 1.5); } c.globalAlpha = 1; }, [40, 60]);
  const sea = addM(g, new THREE.PlaneGeometry(300, 400), new THREE.MeshStandardMaterial({ map: seaT, color: '#ffffff', roughness: 0.12, metalness: 0.15, envMapIntensity: 1.2 }), [161, 0.03, 0], [-Math.PI / 2, 0, 0]);
  addM(g, new THREE.PlaneGeometry(3, 400), new THREE.MeshStandardMaterial({ color: '#57c2cf', transparent: true, opacity: 0.85, roughness: 0.1 }), [12.4, 0.035, 0], [-Math.PI / 2, 0, 0]);
  const foamT = ctex(64, 512, (c, w, h) => { c.clearRect(0, 0, w, h); const r = srand(9); for (let i = 0; i < 900; i++) { c.globalAlpha = 0.4 + r() * 0.6; c.fillStyle = '#ffffff'; c.fillRect(20 + Math.sin(i * 0.05) * 6 + r() * 20, r() * h, 2 + r() * 6, 2); } }, [1, 30]);
  const foam = addM(g, new THREE.PlaneGeometry(1.2, 400), new THREE.MeshBasicMaterial({ map: foamT, transparent: true, depthWrite: false }), [11.0, 0.04, 0], [-Math.PI / 2, 0, 0]);
  // Gebäude
  const winT = ctex(128, 256, (c, w, h) => { c.fillStyle = '#f4efe6'; c.fillRect(0, 0, w, h); for (let y = 8; y < h; y += 22) { c.fillStyle = '#d9d2c4'; c.fillRect(0, y + 14, w, 4); for (let x = 6; x < w; x += 20) { c.fillStyle = Math.random() < 0.3 ? '#9fb7c8' : '#4f6474'; c.fillRect(x, y, 12, 12); } } }, [1, 1]);
  const bm = [new THREE.MeshStandardMaterial({ map: winT, roughness: 0.9 }), new THREE.MeshStandardMaterial({ map: winT, color: '#f2d9c2', roughness: 0.9 }), new THREE.MeshStandardMaterial({ map: winT, color: '#dfe8ee', roughness: 0.9 })];
  const r = srand(21);
  for (let i = 0; i < 26; i++) { const w = 6 + r() * 10, h = 8 + r() * 26, d = 6 + r() * 8; const x = -22 - r() * 50, z = -30 + i * 6 + r() * 4; addM(g, new THREE.BoxGeometry(w, h, d), bm[i % 3], [x, h / 2, z]); }
  for (let i = 0; i < 18; i++) { const w = 8 + r() * 12, h = 6 + r() * 20; addM(g, new THREE.BoxGeometry(w, h, 8), bm[(i + 1) % 3], [-40 + i * 9, h / 2, 150 + r() * 20]); }
  // Hügel am Horizont
  const hillM = new THREE.MeshStandardMaterial({ color: '#7f9a86', roughness: 1 });
  for (let i = 0; i < 5; i++) { const s = 30 + r() * 30; const h = addM(g, new THREE.SphereGeometry(s, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), hillM, [40 + i * 30, -s * 0.72, 170]); h.scale.y = 0.6; }
  // Sonnenschirme + Liegen
  const stripe = (a, b) => ctex(256, 16, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? a : b; c.fillRect(i * 32, 0, 32, h); } });
  const umbs = [[3.6, 4.5, '#e8412c'], [-4.2, 6.5, '#1f78c8'], [6.2, -2.8, '#f2b51d'], [-6.5, -2.5, '#e8412c'], [2.2, 12, '#1f78c8'], [-3.2, 15, '#16a085'], [7.5, 9.5, '#e8412c'], [-8.5, 9, '#f2b51d'], [5, 20, '#16a085'], [-1, 24, '#e8412c']];
  const pole = new THREE.CylinderGeometry(0.025, 0.025, 2.2, 8), cone = new THREE.ConeGeometry(1.15, 0.42, 16, 1, true);
  const poleM = new THREE.MeshStandardMaterial({ color: '#d8d8d8', roughness: 0.4, metalness: 0.4 }), lounM = new THREE.MeshStandardMaterial({ color: '#f7f7f7', roughness: 0.7 });
  umbs.forEach(([x, z, col], i) => {
    const u = new THREE.Group(); u.position.set(x, 0, z); u.rotation.z = (i % 3 - 1) * 0.08; g.add(u);
    addM(u, pole, poleM, [0, 1.1, 0], null, true);
    addM(u, cone, new THREE.MeshStandardMaterial({ map: stripe(col, '#fbfbfb'), side: THREE.DoubleSide, roughness: 0.8 }), [0, 2.12, 0], null, true);
    for (let k = -1; k <= 1; k += 2) { const l = new THREE.Group(); l.position.set(x + k * 0.55, 0, z + 0.4); l.rotation.y = 0.2 * k; g.add(l); addM(l, new RoundedBoxGeometry(0.62, 0.07, 1.4, 2, 0.03), lounM, [0, 0.33, 0], null, true, true); addM(l, new RoundedBoxGeometry(0.62, 0.07, 0.6, 2, 0.03), lounM, [0, 0.5, -0.86], [0.75, 0, 0], true); [[-0.26, 0.45], [0.26, 0.45], [-0.26, -0.55], [0.26, -0.55]].forEach(([a, b]) => addM(l, new THREE.BoxGeometry(0.03, 0.3, 0.03), poleM, [a, 0.15, b])); }
  });
  // Palmen
  const trunkM = new THREE.MeshStandardMaterial({ color: '#8b6a4a', roughness: 1 }), leafM = new THREE.MeshStandardMaterial({ color: '#3e8a3a', roughness: 0.9, side: THREE.DoubleSide });
  [[-9, 2], [-11, -7], [-14, 12], [-7, 22], [-17, 4], [-12, 30]].forEach(([x, z], i) => {
    const p = new THREE.Group(); p.position.set(x, 0, z); g.add(p); let y = 0, ox = 0; const bend = 0.05 + (i % 3) * 0.03;
    for (let k = 0; k < 9; k++) { addM(p, new THREE.CylinderGeometry(0.15 - k * 0.008, 0.17 - k * 0.008, 0.75, 8), trunkM, [ox, y + 0.37, 0], [0, 0, -bend * k * 0.4], true); y += 0.72; ox += bend * k * 0.3; }
    for (let k = 0; k < 8; k++) { const lf = new THREE.Group(); lf.position.set(ox, y, 0); lf.rotation.y = k * Math.PI / 4; p.add(lf); const leaf = addM(lf, new THREE.ConeGeometry(0.35, 2.6, 4, 1), leafM, [0, -0.2, 1.2], [Math.PI / 2 + 0.55, 0, 0], true); leaf.scale.set(1, 1, 0.12); }
  });
  // Handtücher
  [['#e8412c', 4.4, 5.6], ['#1f78c8', -4.8, 7.6], ['#f2b51d', 1.8, 13]].forEach(([c, x, z]) => addM(g, new THREE.PlaneGeometry(0.9, 1.8), new THREE.MeshStandardMaterial({ color: c, roughness: 1 }), [x, 0.02, z], [-Math.PI / 2, 0, 0.3], false, true));
  return {
    g, bg: null, fog: new THREE.Fog('#e3eef2', 40, 175), exposure: 1.0, envI: 0.45,
    sun: { color: '#fff2dc', i: 3.0, pos: [-4, 9, -3] }, hemi: { sky: '#d6ecff', gr: '#e6cfa0', i: 1.1 }, rim: 0, fill: 0.0,
    tick: (t) => { seaT.offset.set(t * 0.01, t * 0.004); foam.position.x = 11.0 + Math.sin(t * 0.7) * 0.35; foamT.offset.y = t * 0.02; },
  };
}

function buildGym() {
  const g = new THREE.Group();
  const floorT = ctex(256, 256, (c, w, h) => { speckle(c, w, h, '#2b2b2d', ['#555', '#1a1a1a', '#3b4f73', '#7a3b2a'], 6000, 1, 2, 4); c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = 3; c.strokeRect(0, 0, w, h); }, [18, 18]);
  addM(g, new THREE.PlaneGeometry(18, 18), new THREE.MeshStandardMaterial({ map: floorT, roughness: 0.85, envMapIntensity: 0.3 }), [0, 0, 0], [-Math.PI / 2, 0, 0], false, true);
  // Trainingsfläche mit Linie
  addM(g, new THREE.PlaneGeometry(3.2, 3.6), new THREE.MeshStandardMaterial({ color: '#3a3a3e', roughness: 0.8 }), [0, 0.004, 0.4], [-Math.PI / 2, 0, 0], false, true);
  const lineM = new THREE.MeshStandardMaterial({ color: '#e8550c', roughness: 0.7 });
  [[0, -1.4, 3.2, 0.05], [0, 2.2, 3.2, 0.05], [1.6, 0.4, 0.05, 3.6], [-1.6, 0.4, 0.05, 3.6]].forEach(([x, z, w, d]) => addM(g, new THREE.PlaneGeometry(w, d), lineM, [x, 0.006, z], [-Math.PI / 2, 0, 0], false, true));
  // Wände
  const conc = ctex(512, 512, (c, w, h) => { speckle(c, w, h, '#8c8c8c', ['#6d6d6d', '#a3a3a3', '#7b7b7b'], 12000, 1, 3, 17); c.strokeStyle = 'rgba(60,60,60,0.5)'; c.lineWidth = 2; for (let y = 0; y < h; y += 128) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } for (let x = 0; x < w; x += 256) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } [[60, 60], [440, 60], [60, 190], [440, 190], [60, 320], [440, 320], [60, 450], [440, 450]].forEach(([x, y]) => { c.fillStyle = '#5a5a5a'; c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); }); }, [4, 1]);
  const brick = ctex(512, 512, (c, w, h) => { c.fillStyle = '#d8d2c8'; c.fillRect(0, 0, w, h); const r = srand(3); for (let y = 0; y < h; y += 32) for (let x = (y / 32 % 2) * -32; x < w; x += 64) { const v = Math.floor(r() * 40); c.fillStyle = `rgb(${130 + v},${55 + v / 2},${40 + v / 3})`; c.fillRect(x + 2, y + 2, 60, 28); } }, [6, 2]);
  const wallM = new THREE.MeshStandardMaterial({ map: conc, roughness: 0.95 }), brickM = new THREE.MeshStandardMaterial({ map: brick, roughness: 0.95 });
  addM(g, new THREE.PlaneGeometry(18, 5), wallM, [0, 2.5, 9], [0, Math.PI, 0], false, true);
  addM(g, new THREE.PlaneGeometry(18, 5), wallM, [0, 2.5, -9], [0, 0, 0], false, true);
  addM(g, new THREE.PlaneGeometry(18, 5), brickM, [9, 2.5, 0], [0, -Math.PI / 2, 0], false, true);
  addM(g, new THREE.PlaneGeometry(18, 5), new THREE.MeshStandardMaterial({ color: '#2c2c30', roughness: 0.8 }), [-9, 2.5, 0], [0, Math.PI / 2, 0], false, true);
  // Orange Band
  addM(g, new THREE.PlaneGeometry(18, 0.35), new THREE.MeshStandardMaterial({ color: '#e8550c', roughness: 0.7 }), [-8.98, 1.1, 0], [0, Math.PI / 2, 0]);
  addM(g, new THREE.PlaneGeometry(18, 0.35), new THREE.MeshStandardMaterial({ color: '#e8550c', roughness: 0.7 }), [0, 1.1, -8.98], [0, 0, 0]);
  // Spiegel
  const mirM = new THREE.MeshStandardMaterial({ color: '#c8d2da', metalness: 1, roughness: 0.04, envMapIntensity: 1.6 });
  for (let i = 0; i < 4; i++) addM(g, new THREE.PlaneGeometry(2.0, 2.2), mirM, [-8.96, 2.55, -5 + i * 2.6], [0, Math.PI / 2, 0]);
  // Fenster vorne
  const winM = new THREE.MeshStandardMaterial({ color: '#dceefa', emissive: '#cfe8fb', emissiveIntensity: 1.25, roughness: 0.2 });
  const frameM = new THREE.MeshStandardMaterial({ color: '#1c1c1c', roughness: 0.5 });
  for (let i = -2; i <= 2; i++) { addM(g, new THREE.PlaneGeometry(2.6, 2.4), winM, [i * 3.3, 2.75, 8.97], [0, Math.PI, 0]); addM(g, new THREE.BoxGeometry(0.06, 2.4, 0.06), frameM, [i * 3.3, 2.75, 8.95]); addM(g, new THREE.BoxGeometry(2.6, 0.06, 0.06), frameM, [i * 3.3, 2.75, 8.95]); }
  // Decke + Lichter
  addM(g, new THREE.PlaneGeometry(18, 18), new THREE.MeshStandardMaterial({ color: '#1c1c1e', roughness: 1 }), [0, 5, 0], [Math.PI / 2, 0, 0]);
  const lampM = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 2.2 });
  for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) addM(g, new THREE.BoxGeometry(0.16, 0.05, 2.4), lampM, [i * 3.2, 4.95, j * 4.5]);
  // Boxring
  const ring = new THREE.Group(); ring.position.set(-5.2, 0, 5.4); ring.rotation.y = 0.15; g.add(ring);
  addM(ring, new RoundedBoxGeometry(4.6, 0.6, 4.6, 2, 0.04), new THREE.MeshStandardMaterial({ color: '#253a63', roughness: 0.7 }), [0, 0.3, 0], null, true, true);
  addM(ring, new THREE.PlaneGeometry(4.4, 4.4), new THREE.MeshStandardMaterial({ color: '#3d5b93', roughness: 0.85 }), [0, 0.605, 0], [-Math.PI / 2, 0, 0], false, true);
  const cols = ['#d62828', '#f0f0f0', '#1f5fbf', '#f0f0f0'];
  const cp = [[2.1, 2.1], [-2.1, 2.1], [-2.1, -2.1], [2.1, -2.1]];
  cp.forEach(([x, z], i) => { addM(ring, new THREE.CylinderGeometry(0.06, 0.06, 1.25, 10), new THREE.MeshStandardMaterial({ color: '#cfcfcf', metalness: 0.8, roughness: 0.3 }), [x, 1.2, z], null, true); addM(ring, new RoundedBoxGeometry(0.2, 0.9, 0.2, 2, 0.05), new THREE.MeshStandardMaterial({ color: cols[i], roughness: 0.6 }), [x * 0.97, 1.25, z * 0.97], null, true); });
  const ropeG = new THREE.CylinderGeometry(0.022, 0.022, 4.2, 8); ropeG.rotateZ(Math.PI / 2);
  [0.95, 1.3, 1.65].forEach((y, k) => {
    const rm = new THREE.MeshStandardMaterial({ color: k === 1 ? '#f0f0f0' : '#c62828', roughness: 0.6 });
    addM(ring, ropeG, rm, [0, y, 2.1], null, true); addM(ring, ropeG, rm, [0, y, -2.1], null, true);
    addM(ring, ropeG, rm, [2.1, y, 0], [0, Math.PI / 2, 0], true); addM(ring, ropeG, rm, [-2.1, y, 0], [0, Math.PI / 2, 0], true);
  });
  // Hantelablage
  const rack = new THREE.Group(); rack.position.set(7.6, 0, -1); rack.rotation.y = -Math.PI / 2; g.add(rack);
  const rm = new THREE.MeshStandardMaterial({ color: '#202020', roughness: 0.5, metalness: 0.5 }), dbM = new THREE.MeshStandardMaterial({ color: '#151515', roughness: 0.45 }), chrome = new THREE.MeshStandardMaterial({ color: '#d0d0d0', metalness: 1, roughness: 0.25 });
  [0.45, 0.85].forEach((y, t) => { addM(rack, new THREE.BoxGeometry(4.2, 0.04, 0.42), rm, [0, y, 0], [t * 0.18, 0, 0], true, true); for (let i = 0; i < 8; i++) { const s = 0.06 + i * 0.006 + t * 0.03; const db = new THREE.Group(); db.position.set(-1.8 + i * 0.52, y + s + 0.02, 0); db.rotation.y = Math.PI / 2; rack.add(db); addM(db, new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8), chrome, [0, 0, 0], [Math.PI / 2, 0, 0]); [-0.14, 0.14].forEach(zz => addM(db, new THREE.CylinderGeometry(s, s, 0.08, 6), dbM, [0, 0, zz], [Math.PI / 2, 0, 0], true)); } });
  [[-2.05, 0], [2.05, 0], [0, 0]].forEach(([x]) => addM(rack, new THREE.BoxGeometry(0.06, 1.0, 0.4), rm, [x, 0.5, 0], null, true));
  // Weitere Säcke
  [[3.4, 4.2, '#141414'], [-3.4, -4.4, '#1e3f8a'], [4.6, -4.8, '#7a1210']].forEach(([x, z, c]) => {
    addM(g, new THREE.CylinderGeometry(0.17, 0.17, 1.1, 24), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }), [x, 1.3, z], null, true, true);
    addM(g, new THREE.CylinderGeometry(0.006, 0.006, 3.15, 6), chrome, [x, 3.4, z]);
  });
  // Bank, Kettlebells, Plyo-Boxen
  const bench = new THREE.Group(); bench.position.set(5.2, 0, -6.2); bench.rotation.y = 0.3; g.add(bench);
  addM(bench, new RoundedBoxGeometry(0.32, 0.08, 1.3, 2, 0.03), new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.6 }), [0, 0.45, 0], null, true, true);
  [-0.5, 0.5].forEach(z => addM(bench, new THREE.BoxGeometry(0.28, 0.42, 0.06), rm, [0, 0.21, z], null, true));
  for (let i = 0; i < 6; i++) { const kb = new THREE.Group(); kb.position.set(8.4, 0, 3 + i * 0.5); g.add(kb); const s = 0.09 + i * 0.008; addM(kb, new THREE.SphereGeometry(s, 16, 12), new THREE.MeshStandardMaterial({ color: i % 2 ? '#c0392b' : '#1a1a1a', roughness: 0.5 }), [0, s, 0], null, true); addM(kb, new THREE.TorusGeometry(s * 0.6, 0.012, 6, 14, Math.PI), dbM, [0, s * 1.8, 0], null, true); }
  const wood = new THREE.MeshStandardMaterial({ color: '#b98a55', roughness: 0.8 });
  [[0, 0, 0.6], [0.05, 0.6, 0.5], [-0.02, 1.1, 0.4]].forEach(([x, y, s]) => addM(g, new RoundedBoxGeometry(0.75, s, 0.6, 2, 0.02), wood, [-7.4 + x, y + s / 2, -6.5], [0, 0.2, 0], true, true));
  return { g, bg: new THREE.Color('#1a1a1c'), fog: null, exposure: 1.05, envI: 0.75, sun: { color: '#ffffff', i: 2.2, pos: [2, 8, -3] }, hemi: { sky: '#ffffff', gr: '#3a3a3a', i: 0.75 }, rim: 0.0, fill: 0.4 };
}

function buildStudio() {
  const g = new THREE.Group();
  const t = ctex(512, 512, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, '#3a3a3a'); gr.addColorStop(0.55, '#1c1c1c'); gr.addColorStop(1, '#0a0a0a'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
  addM(g, new THREE.CircleGeometry(4, 64), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }), [0, 0, 0.1], [-Math.PI / 2, 0, 0], false, true);
  return { g, bg: new THREE.Color('#0a0a0a'), fog: null, exposure: 1.0, envI: 0.5, noBag: true, sun: { color: '#ffffff', i: 2.6, pos: [-2.5, 6, 3] }, hemi: { sky: '#ffffff', gr: '#222222', i: 0.55 }, rim: 2.0, fill: 0.0 };
}

/* ---------------- Kameras ---------------- */
const CAMS = {
  back: { pos: [-1.05, 2.55, -3.35], look: [0.05, 0.62, 0.7] },
  top: { pos: [0.05, 5.0, -1.6], look: [0.0, 0.55, 0.55] },
  side: { pos: [4.4, 1.45, 0.48], look: [0, 0.85, 0.48] },
  front: { pos: [-2.0, 1.8, 4.1], look: [0, 0.9, 0.3] },
  hero: { pos: [2.3, 1.45, 1.15], look: [0.05, 1.1, 0.45] },
};
export const CAM_ORDER = ['back', 'top', 'side', 'front'];

/* ---------------- Engine ---------------- */
export class Engine {
  constructor() {
    const cv = this.canvas = document.createElement('canvas');
    cv.style.cssText = 'width:100%;height:100%;display:block;touch-action:none;outline:none';
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
    const sc = this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 400);
    const pm = new THREE.PMREMGenerator(r); this.envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    sc.environment = this.envTex;
    this.hemi = new THREE.HemisphereLight('#ffffff', '#444444', 1); sc.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight('#ffffff', 2.5); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); const sc2 = sun.shadow.camera; sc2.left = -2.6; sc2.right = 2.6; sc2.top = 2.6; sc2.bottom = -2.6; sc2.near = 0.5; sc2.far = 30; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    sun.target.position.set(0, 0.8, 0.4); sc.add(sun); sc.add(sun.target);
    this.rim = new THREE.DirectionalLight('#9fc4ff', 0); this.rim.position.set(2, 3, -4); sc.add(this.rim);
    this.fill = new THREE.DirectionalLight('#ffe7cf', 0); this.fill.position.set(-3, 2.5, 4); sc.add(this.fill);
    this.rig = new Rig(); sc.add(this.rig.root);
    this.bag = buildBag(); sc.add(this.bag.g);
    this.envs = {}; this.envName = null;
    this.mirror = false; this.driver = null; this.hits = new Set(); this.out = null; this.lastBase = 'guard'; this.blendT = 0;
    this.camName = 'back'; this.camPos = new THREE.Vector3(...CAMS.back.pos); this.camLook = new THREE.Vector3(...CAMS.back.look);
    this.orbit = null; this.raf = 0; this.running = false; this.t0 = performance.now() / 1000; this.last = this.t0;
    this.setEnv('gym');
    this.ro = new ResizeObserver(() => this.resize());
    this.onHit = null;
  }
  setEnv(name) {
    if (this.envName === name) return;
    if (!this.envs[name]) { this.envs[name] = { beach: buildBeach, gym: buildGym, studio: buildStudio }[name](); this.scene.add(this.envs[name].g); }
    Object.entries(this.envs).forEach(([k, e]) => { e.g.visible = k === name; });
    const e = this.env = this.envs[name]; this.envName = name;
    this.scene.background = e.bg; this.scene.fog = e.fog; this.renderer.toneMappingExposure = e.exposure; this.scene.environmentIntensity = e.envI;
    this.sun.color.set(e.sun.color); this.sun.intensity = e.sun.i; this.sunOff = e.sun.pos;
    this.sun.position.set(e.sun.pos[0], e.sun.pos[1], e.sun.pos[2] + 0.4);
    this.hemi.color.set(e.hemi.sky); this.hemi.groundColor.set(e.hemi.gr); this.hemi.intensity = e.hemi.i;
    this.rim.intensity = e.rim; this.fill.intensity = e.fill;
    this.bag.g.visible = !e.noBag;
  }
  setLook(l) { this.rig.setLook(l); }
  setMirror(m) { this.mirror = !!m; }
  setCam(name, instant) { if (!CAMS[name]) return; this.camName = name; this.orbit = null; if (instant) this.snapCam(); }
  setOrbit(o) { this.orbit = o; if (o && o.instant) this.snapCam(); }
  camTarget() {
    if (this.orbit) { const o = this.orbit; const c = new THREE.Vector3(...(o.center || [0, 1.0, 0.15])); return { pos: c.clone().add(new THREE.Vector3(Math.sin(o.az) * Math.cos(o.el) * o.dist, Math.sin(o.el) * o.dist, Math.cos(o.az) * Math.cos(o.el) * o.dist)), look: c }; }
    const c = CAMS[this.camName], s = this.mirror ? -1 : 1;
    return { pos: new THREE.Vector3(c.pos[0] * s, c.pos[1], c.pos[2]), look: new THREE.Vector3(c.look[0] * s, c.look[1], c.look[2]) };
  }
  snapCam() { const t = this.camTarget(); this.camPos.copy(t.pos); this.camLook.copy(t.look); }
  attach(el) { if (this.canvas.parentNode !== el) el.appendChild(this.canvas); this.ro.disconnect(); this.ro.observe(el); this.host = el; this.resize(); this.start(); }
  detach(el) { if (el && this.canvas.parentNode === el) { el.removeChild(this.canvas); this.ro.disconnect(); this.stop(); this.host = null; } }
  resize() {
    const el = this.host; if (!el) return; const w = el.clientWidth || 1, h = el.clientHeight || 1;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w / h < 0.75 ? 52 : 40; this.camera.updateProjectionMatrix();
  }
  start() { if (this.running) return; this.running = true; this.last = performance.now() / 1000; const loop = () => { if (!this.running) return; this.frame(); this.raf = requestAnimationFrame(loop); }; this.raf = requestAnimationFrame(loop); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  impulse(mv) {
    const m = MV[mv]; if (!m || !m.push) return; const [x, z, s] = m.push; const sx = this.mirror ? -x : x; const st = this.bag.st;
    st.vx += -z * s * 0.16; st.vz += sx * s * 0.16; st.vt += (m.twist || 0) * (this.mirror ? -1 : 1) * 0.6; st.sh = 1;
  }
  computePose(now) {
    const st = this.driver ? this.driver(now) : null;
    let pose, base = 'guard';
    if (st && st.mv) { pose = poseOf(st.mv, st.ph); base = baseOf(st.mv); }
    else { const ph = (now * 0.6) % 1; pose = poseOf('guard', ph); }
    if (st && st.id != null && MV[st.mv] && MV[st.mv].hit) {
      for (const h of MV[st.mv].hit) { const key = st.id + ':' + h; if (st.ph >= h && st.ph < h + 0.35 && !this.hits.has(key)) { this.hits.add(key); if (this.hits.size > 400) this.hits.clear(); this.impulse(st.mv); this.onHit && this.onHit(st.mv); } }
    }
    if (this.mirror) pose = mirrorPose(pose);
    return { pose, base };
  }
  frame() {
    const now = performance.now() / 1000; const dt = Math.min(0.05, now - this.last); this.last = now; const t = now - this.t0;
    const { pose, base } = this.computePose(now);
    if (base !== this.lastBase) { this.lastBase = base; this.blendT = 0.5; }
    if (this.out && this.blendT > 0) { this.blendT -= dt; this.out = lerpPose(this.out, pose, 1 - Math.exp(-dt * 7)); }
    else this.out = pose;
    this.rig.apply(this.out);
    this.stepBag(dt);
    if (this.env.tick) this.env.tick(t);
    const tg = this.camTarget(); const k = 1 - Math.exp(-dt * (this.orbit ? 10 : 3.2));
    this.camPos.lerp(tg.pos, k); this.camLook.lerp(tg.look, k);
    this.camera.position.copy(this.camPos); this.camera.lookAt(this.camLook);
    this.renderer.render(this.scene, this.camera);
  }
  stepBag(dt) {
    const s = this.bag.st, w2 = 7.4, damp = 0.9;
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) {
      s.vx += (-w2 * s.ax - damp * s.vx) * h; s.ax += s.vx * h;
      s.vz += (-w2 * s.az - damp * s.vz) * h; s.az += s.vz * h;
      s.vt += (-6 * s.tw - 1.6 * s.vt) * h; s.tw += s.vt * h;
    }
    s.ax = clamp(s.ax, -0.35, 0.35); s.az = clamp(s.az, -0.35, 0.35);
    s.sh = Math.max(0, s.sh - dt * 6);
    const p = this.bag.piv; p.rotation.set(s.ax, s.tw, s.az);
    const sq = 1 + s.sh * 0.03; this.bag.body.scale.set(sq, 1 - s.sh * 0.015, sq);
  }
  resetBag() { Object.assign(this.bag.st, { ax: 0, az: 0, vx: 0, vz: 0, tw: 0, vt: 0, sh: 0 }); }
  // Standbild rendern (für Karten)
  snapshot({ env = 'gym', cam = 'hero', camPos, camLook, mv = 'jab', ph = 0.3, w = 640, h = 420, mirror = false, quality = 0.82, fov }) {
    const prev = { env: this.envName, mirror: this.mirror, out: this.out };
    this.setEnv(env); this.mirror = mirror; this.resetBag();
    let pose = poseOf(mv, ph); if (mirror) pose = mirrorPose(pose); this.rig.apply(pose);
    this.stepBag(0);
    const c = CAMS[cam] || CAMS.hero; const P = camPos || c.pos, L = camLook || c.look;
    const cam2 = new THREE.PerspectiveCamera(fov || 38, w / h, 0.05, 400); cam2.position.set(...P); cam2.lookAt(new THREE.Vector3(...L));
    const pr = this.renderer.getPixelRatio(); this.renderer.setPixelRatio(1); this.renderer.setSize(w, h, false);
    this.renderer.render(this.scene, cam2);
    const url = this.canvas.toDataURL('image/jpeg', quality);
    this.renderer.setPixelRatio(pr); this.setEnv(prev.env); this.mirror = prev.mirror; this.out = prev.out; this.resize();
    return url;
  }
}
