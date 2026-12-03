import { Engine, CAM_ORDER, LOOK_DEFAULT } from './engine.js';
import { ac, bell, beep, Music, speak, VOICE, getAC } from './audio.js';
import { MOVES, EX, nameOf, PROGRAMS, DIFF, workoutsOf, findWorkout, buildTimeline, segAt, moveAt, groupsOf, PRESETS, comboSay, parseCombo, mmss, z2, clamp } from './data.js';

const { useState, useEffect, useRef, useMemo, useCallback } = React;

/* ================= Engine-Singleton ================= */
let ENG = null;
function eng() { if (ENG === null) { try { ENG = new Engine(); } catch (e) { console.error(e); ENG = false; } } return ENG || null; }
function Stage({ setup, className, children }) {
  const ref = useRef(null);
  useEffect(() => { const E = eng(); if (!E || !ref.current) return; setup && setup(E); E.attach(ref.current); const el = ref.current; return () => { E.driver = null; E.onHit = null; E.detach(el); }; }, []);
  return <div ref={ref} className={className}>{!eng() && <div className="flex h-full items-center justify-center p-6 text-center text-sm text-white/50">3D-Grafik wird auf diesem Gerät nicht unterstützt.</div>}{children}</div>;
}

/* ================= Helfer ================= */
const LS = 'boxbeat3d_v1';
const todayKey = (d = new Date()) => d.getFullYear() + '-' + z2(d.getMonth() + 1) + '-' + z2(d.getDate());
const keyToDate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = keyToDate(k); d.setDate(d.getDate() + n); return todayKey(d); };
const minTxt = s => Math.round(s / 60) + ' min';
const DEFAULT = {
  name: '', stance: 'o', weight: 75, look: { ...LOOK_DEFAULT },
  opt: { preset: 'full', warm: true, func: true, cool: true, bag: 120, rest: 40, env: 'beach', mirror: false },
  prefs: { voice: true, combos: true, music: 0.6, sfx: true, cam: 'back' },
  log: [], ach: [], seen: false,
};
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(LS));
    if (s && typeof s === 'object') return { ...DEFAULT, ...s, look: { ...DEFAULT.look, ...(s.look || {}) }, opt: { ...DEFAULT.opt, ...(s.opt || {}) }, prefs: { ...DEFAULT.prefs, ...(s.prefs || {}) }, log: s.log || [], ach: s.ach || [] };
    const old = JSON.parse(localStorage.getItem('boxbeat_v1'));
    if (old && old.log) return { ...DEFAULT, name: old.name || '', stance: old.stance || 'o', weight: old.weight || 75, log: old.log.map(l => ({ ...l, title: l.title || 'Training' })) };
  } catch (e) { }
  return DEFAULT;
}
function useStore() {
  const [s, set] = useState(load);
  useEffect(() => { try { localStorage.setItem(LS, JSON.stringify(s)); } catch (e) { } }, [s]);
  return [s, fn => set(x => typeof fn === 'function' ? fn(x) : fn)];
}
function stats(s) {
  const t = todayKey(); const days = [...new Set(s.log.map(l => l.d))].sort();
  let streak = 0, k = days.includes(t) ? t : addDays(t, -1); while (days.includes(k)) { streak++; k = addDays(k, -1); }
  let best = 0, run = 0, prev = null; days.forEach(d => { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; });
  const tot = s.log.reduce((a, l) => ({ n: a.n + 1, min: a.min + (l.min || 0), p: a.p + (l.p || 0), kcal: a.kcal + (l.kcal || 0) }), { n: 0, min: 0, p: 0, kcal: 0 });
  const done = {}; s.log.forEach(l => { if (l.w) done[l.w] = (done[l.w] || 0) + 1; });
  return { streak, best, tot, done, days };
}
const ACH = [
  { id: 'first', icon: '🥇', n: 'Erste Glocke', d: 'Erstes Training geschafft', ok: st => st.tot.n >= 1 },
  { id: 's3', icon: '🔥', n: '3 Tage am Stück', d: 'Drei Tage hintereinander', ok: st => st.best >= 3 },
  { id: 's7', icon: '⚡', n: '7 Tage am Stück', d: 'Eine Woche durchgezogen', ok: st => st.best >= 7 },
  { id: 'w10', icon: '💪', n: '10 Trainings', d: '10 Trainings abgeschlossen', ok: st => st.tot.n >= 10 },
  { id: 'w50', icon: '🏆', n: '50 Trainings', d: '50 Trainings abgeschlossen', ok: st => st.tot.n >= 50 },
  { id: 'p1k', icon: '👊', n: '1000 Schläge', d: '1000 Schläge im Takt', ok: st => st.tot.p >= 1000 },
  { id: 'p10k', icon: '💥', n: '10 000 Schläge', d: '10 000 Schläge im Takt', ok: st => st.tot.p >= 10000 },
  { id: 'kick', icon: '🦵', n: 'Kickboxer', d: 'Ein Kickbox-Training geschafft', ok: (st, s) => s.log.some(l => l.disc === 'kick') },
  { id: 'pro', icon: '🥋', n: 'Pro-Level', d: 'Ein Pro-Training geschafft', ok: (st, s) => s.log.some(l => l.lv === 2) },
  { id: 'long', icon: '⏱', n: 'Ausdauer', d: 'Ein Training über 30 Minuten', ok: (st, s) => s.log.some(l => l.min >= 30) },
  { id: 'beach', icon: '🏖', n: 'Strandboxer', d: 'Am Strand trainiert', ok: (st, s) => s.log.some(l => l.env === 'beach') },
  { id: 'early', icon: '🌅', n: 'Frühaufsteher', d: 'Training vor 8 Uhr', ok: (st, s) => s.log.some(l => l.h < 8) },
];

/* ================= Icons ================= */
const I = {
  home: 'M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  learn: 'M4 5.5C4 4.7 4.7 4 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5zM13 4h5.5c.8 0 1.5.7 1.5 1.5v13c0 .8-.7 1.5-1.5 1.5H13z',
  user: 'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm-8 9c0-4 3.6-7 8-7s8 3 8 7z',
  gear: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm8.4 5.2 1.6 1.2-2 3.4-1.9-.7a7.5 7.5 0 0 1-2 1.2L15.8 21h-4l-.3-2.2a7.5 7.5 0 0 1-2-1.2l-1.9.7-2-3.4 1.6-1.2a7.6 7.6 0 0 1 0-2.4L5.6 10.1l2-3.4 1.9.7a7.5 7.5 0 0 1 2-1.2L11.8 4h4l.3 2.2a7.5 7.5 0 0 1 2 1.2l1.9-.7 2 3.4-1.6 1.2a7.6 7.6 0 0 1 0 2.4z',
};
const Ico = ({ d, className = 'h-6 w-6' }) => <svg viewBox="0 0 24 24" className={className} fill="currentColor"><path d={d} /></svg>;
const S = (p) => <svg viewBox="0 0 24 24" className={p.c || 'h-5 w-5'} fill="none" stroke="currentColor" strokeWidth={p.w || 2.6} strokeLinecap="round" strokeLinejoin="round">{p.children}</svg>;
const IcBack = () => <S><path d="M15 5l-7 7 7 7" /></S>;
const IcClose = () => <S><path d="M6 6l12 12M18 6 6 18" /></S>;
const IcPrev = () => <S><path d="M16 5 8 12l8 7" /></S>;
const IcNext = () => <S><path d="M8 5l8 7-8 7" /></S>;
const IcList = () => <S><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /></S>;
const IcCam = () => <S w={2.2}><path d="M3 8.5A1.5 1.5 0 0 1 4.5 7h2L8 5h8l1.5 2h2A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" /><path d="M9 13.2a3 3 0 0 1 5.2-2M15 12.8a3 3 0 0 1-5.2 2" /></S>;
const IcDots = () => <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><circle cx="12" cy="5" r="2.1" /><circle cx="12" cy="12" r="2.1" /><circle cx="12" cy="19" r="2.1" /></svg>;
const IcPause = () => <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>;
const IcPlay = ({ c = 'h-5 w-5' }) => <svg viewBox="0 0 24 24" className={c} fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.9l10.2-6.5a1 1 0 0 0 0-1.8L9.5 4.6A1 1 0 0 0 8 5.5z" /></svg>;
const IcCheck = () => <S c="h-4 w-4" w={3}><path d="M5 12.5l4.5 4.5L19 7.5" /></S>;
const IcChev = () => <S c="h-4 w-4"><path d="M9 5l7 7-7 7" /></S>;

/* ================= Schlag-Kreise ================= */
const GLYPH = {
  jab: <path d="M7 20h22m-6-6 6 6-6 6" />,
  cross: <><path d="M7 20h22m-6-6 6 6-6 6" /><path d="M7 15v10" /></>,
  hookL: <path d="M10 29c0-11 6-16 19-15m-5-5 5 5-5 5" />,
  hookR: <path d="M30 29c0-11-6-16-19-15m5-5-5 5 5 5" />,
  upL: <path d="M12 31c3 0 9-5 10-21m-5 4 5-5 5 5" />,
  upR: <path d="M28 31c-3 0-9-5-10-21m-5 4 5-5 5 5" />,
  duck: <path d="M8 11c3 12 21 12 24 0m-4 13-4-3m4 3 3-4" />,
  slipL: <path d="M29 20H10m5-6-6 6 6 6" />,
  slipR: <path d="M11 20h19m-5-6 6 6-6 6" />,
  pull: <path d="M20 8v22m-6-6 6 6 6-6" />,
  kickF: <><path d="M9 30 18 20h14" /><path d="M28 15l5 5-5 5" /></>,
  kickR: <path d="M8 30c2-14 14-20 24-16m-6-5 6 5-5 6" />,
  knee: <path d="M10 31l6-12 10-3m-4-4 4 4-4 4" />,
};
function PunchCircle({ c, size = 56, active, faint, cont }) {
  if (!c) return <span className="inline-flex shrink-0 items-center justify-center rounded-full" style={{ width: size, height: size, border: '2px solid rgba(255,255,255,0.14)', background: cont ? cont + '40' : 'rgba(255,255,255,0.03)' }}>{cont && <span className="h-1 w-1/2 rounded-full" style={{ background: cont }}></span>}</span>;
  const M = MOVES[c.mv];
  return (
    <span className="relative inline-flex shrink-0 flex-col items-center justify-center rounded-full transition-transform duration-100" style={{ width: size, height: size, background: M.col, opacity: faint ? 0.4 : 1, transform: active ? 'scale(1.13)' : 'none', boxShadow: active ? '0 0 0 3px #fff, 0 0 22px ' + M.col : 'inset 0 -3px 0 rgba(0,0,0,0.18)' }}>
      <svg viewBox="0 0 40 40" style={{ width: size * 0.56, height: size * 0.56, marginTop: -size * 0.05 }} fill="none" stroke="#111" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">{GLYPH[M.ic]}</svg>
      {size >= 40 && <span className="font-black leading-none tracking-tight text-black/85" style={{ fontSize: Math.max(8, size * 0.15), marginTop: -size * 0.04 }}>{M.s}</span>}
    </span>
  );
}
function ComboGrid({ combo, active = -1, size = 56, gap = 8 }) {
  const cells = []; for (let i = 0; i < 8; i++) { const c = combo[i]; let cont = null; if (!c && i > 0) { const p = combo[i - 1]; if (p && p.len > 1) cont = MOVES[p.mv].col; } cells.push(<PunchCircle key={i} c={c} size={size} active={i === active} cont={cont} />); }
  return <div className="grid grid-cols-4" style={{ gap }}>{cells}</div>;
}

/* ================= Bilder (3D-Schnappschüsse) ================= */
const SHOTS = {
  bg: { env: 'gym', camPos: [2.3, 1.45, 1.2], camLook: [0.05, 1.1, 0.5], mv: 'jab', ph: 0.3 },
  bp: { env: 'beach', camPos: [-2.1, 1.5, 1.8], camLook: [0.0, 1.15, 0.5], mv: 'lhook', ph: 0.38 },
  bx: { env: 'gym', camPos: [1.7, 0.85, 1.55], camLook: [0.0, 1.3, 0.5], mv: 'rupper', ph: 0.42 },
  kg: { env: 'beach', camPos: [3.1, 1.25, 0.75], camLook: [0.0, 1.0, 0.55], mv: 'fkick', ph: 0.45 },
  kp: { env: 'gym', camPos: [-2.5, 1.3, 0.1], camLook: [0.0, 1.05, 0.45], mv: 'rkick', ph: 0.45 },
  kx: { env: 'beach', camPos: [2.2, 1.4, 1.5], camLook: [0.0, 1.05, 0.5], mv: 'knee', ph: 0.45 },
  learn: { env: 'studio', camPos: [-1.0, 1.35, 2.7], camLook: [0.0, 1.05, 0.25], mv: 'cross', ph: 0.3 },
  gym: { env: 'gym', cam: 'back', mv: 'guard', ph: 0, w: 320, h: 400, fov: 48 },
  beach: { env: 'beach', cam: 'back', mv: 'guard', ph: 0, w: 320, h: 400, fov: 48 },
};
let IMG = {}; const imgSubs = new Set(); let imgLook = null, imgTimer = null;
function renderImages(look) {
  const key = JSON.stringify(look); if (imgLook === key) return; imgLook = key; clearTimeout(imgTimer);
  const E = eng(); if (!E) return;
  const ids = Object.keys(SHOTS); let i = 0;
  const step = () => {
    if (imgLook !== key) return; if (i >= ids.length) return;
    const id = ids[i++];
    if (E.running) { imgTimer = setTimeout(step, 400); i--; return; }
    try { E.setLook(look); IMG = { ...IMG, [id]: E.snapshot({ w: 720, h: 450, fov: 36, ...SHOTS[id] }) }; imgSubs.forEach(f => f(IMG)); } catch (e) { console.error(e); }
    imgTimer = setTimeout(step, 30);
  };
  imgTimer = setTimeout(step, 60);
}
function useImages() { const [im, setIm] = useState(IMG); useEffect(() => { imgSubs.add(setIm); setIm(IMG); return () => imgSubs.delete(setIm); }, []); return im; }
const GRADS = { bg: '#3b1d14', bp: '#14324a', bx: '#2a1a40', kg: '#103a3a', kp: '#3a2a10', kx: '#3a1030', learn: '#1a1a1a', gym: '#222', beach: '#2a4a60' };
const Pic = ({ id, className = '', children, style }) => { const im = useImages(); return <div className={'relative overflow-hidden bg-cover bg-center ' + className} style={{ backgroundImage: im[id] ? `url(${im[id]})` : 'none', backgroundColor: GRADS[id] || '#222', ...style }}>{children}</div>; };

/* ================= UI-Bausteine ================= */
const Sheet = ({ title, onClose, children, tall }) => (
  <div className="fixed inset-0 z-[60] flex items-end bg-black/60" onClick={onClose}>
    <div className={'w-full overflow-y-auto rounded-t-3xl bg-sheet p-5 pb-8 ' + (tall ? 'max-h-[92vh]' : 'max-h-[85vh]')} style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }} onClick={e => e.stopPropagation()}>
      <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20"></div>
      {title && <div className="mb-4 text-center text-xl font-bold">{title}</div>}
      {children}
    </div>
  </div>
);
const Switch = ({ on, onChange }) => <button onClick={() => onChange(!on)} className={'relative h-7 w-12 shrink-0 rounded-full transition ' + (on ? 'bg-hot' : 'bg-white/20')} aria-pressed={on}><span className={'absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ' + (on ? 'left-[22px]' : 'left-0.5')}></span></button>;
const Row = ({ label, sub, children }) => <div className="flex items-center justify-between gap-3 py-3"><div><div className="font-medium">{label}</div>{sub && <div className="text-xs text-white/45">{sub}</div>}</div>{children}</div>;
const Stepper = ({ value, onChange, step = 10, min = 20, max = 300 }) => (
  <div className="flex items-center gap-2">
    <button onClick={() => onChange(clamp(value - step, min, max))} className="h-9 w-9 rounded-full bg-white/10 text-xl font-bold">−</button>
    <span className="w-14 text-center font-bold tabular-nums">{mmss(value)}</span>
    <button onClick={() => onChange(clamp(value + step, min, max))} className="h-9 w-9 rounded-full bg-white/10 text-xl font-bold">+</button>
  </div>
);
const Label = ({ children }) => <div className="mb-1 mt-5 text-xs font-bold uppercase tracking-wider text-white/45">{children}</div>;
const HotBtn = ({ children, onClick, className = '' }) => <button onClick={onClick} className={'w-full rounded-2xl bg-hot py-4 text-lg font-bold text-white active:scale-[0.99] ' + className}>{children}</button>;
const TopBar = ({ title, onBack, right, transparent }) => (
  <div className={'sticky top-0 z-20 flex items-center gap-2 px-3 pb-2 ' + (transparent ? '' : 'bg-bg/95 backdrop-blur')} style={{ paddingTop: 'calc(env(safe-area-inset-top) + 8px)' }}>
    {onBack ? <button onClick={onBack} className="flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white" aria-label="Zurück"><IcBack /></button> : <span className="w-10"></span>}
    <div className="flex-1 text-center text-base font-bold">{title}</div>
    <span className="flex w-10 justify-end">{right}</span>
  </div>
);

/* ================= Startseite ================= */
function Home({ s, st, go }) {
  const last = s.log.length ? s.log[s.log.length - 1] : null;
  const lastW = last && last.w ? findWorkout(last.w) : null;
  const nextW = lastW ? (workoutsOf(lastW.pid)[lastW.i] || lastW) : null;
  return (
    <div className="pb-28">
      <div className="flex items-center gap-3 px-4" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 10px)' }}>
        <button onClick={() => go({ tab: 'profile' })} className="flex h-10 w-10 items-center justify-center rounded-full bg-hot text-lg font-bold">{(s.name || 'P')[0].toUpperCase()}</button>
        <div className="flex-1 text-center font-bold">Startseite</div>
        <div className="flex h-10 min-w-10 items-center justify-center gap-1 rounded-full bg-white/10 px-3 text-sm font-bold">🔥 {st.streak}</div>
      </div>
      {nextW && (
        <button onClick={() => go({ push: { type: 'workout', id: nextW.id } })} className="mx-4 mt-4 flex w-[calc(100%-2rem)] items-center gap-3 rounded-2xl bg-card p-3 text-left">
          <Pic id={nextW.pid} className="h-14 w-20 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1"><div className="text-[11px] font-bold uppercase tracking-wider text-hot">Weitermachen</div><div className="truncate font-bold">{nextW.t}</div><div className="truncate text-xs text-white/50">{PROGRAMS.find(p => p.id === nextW.pid).t}</div></div>
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black"><IcPlay /></span>
        </button>
      )}
      <h1 className="mt-6 px-4 text-[34px] font-extrabold leading-none">Trainiere</h1>
      <div className="mt-4 space-y-4 px-4">
        {PROGRAMS.map(p => {
          const ws = workoutsOf(p.id); const done = ws.filter(w => st.done[w.id]).length;
          return (
            <button key={p.id} onClick={() => go({ push: { type: 'program', id: p.id } })} className="block w-full text-left">
              <Pic id={p.id} className="h-48 w-full rounded-3xl">
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent"></div>
                <div className="absolute bottom-0 left-0 right-0 p-4">
                  <div className="text-[22px] font-extrabold leading-tight">{p.t}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-sm text-white/75"><span>{p.n} Workouts</span>{done > 0 && <><span>·</span><span className="text-hot">{done} erledigt</span></>}</div>
                </div>
                <span className="absolute right-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-bold uppercase">{DIFF[p.lv]}</span>
              </Pic>
            </button>
          );
        })}
      </div>
      <h2 className="mt-8 px-4 text-[26px] font-extrabold">Lernen</h2>
      <div className="mt-3 px-4">
        <button onClick={() => go({ tab: 'learn' })} className="block w-full text-left">
          <Pic id="learn" className="h-40 w-full rounded-3xl">
            <div className="absolute inset-0 bg-gradient-to-r from-black/80 to-transparent"></div>
            <div className="absolute bottom-0 left-0 p-4"><div className="text-[22px] font-extrabold leading-tight">Bibliothek mit Schlägen</div><div className="text-sm text-white/70">Jeder Schlag in 3D – auch in Zeitlupe</div></div>
          </Pic>
        </button>
      </div>
    </div>
  );
}

/* ================= Programm ================= */
function ProgramPage({ id, st, go, back }) {
  const P = PROGRAMS.find(p => p.id === id); const ws = workoutsOf(id);
  const done = ws.filter(w => st.done[w.id]).length; const next = ws.find(w => !st.done[w.id]) || ws[0];
  return (
    <div className="pb-28">
      <Pic id={id} className="h-72 w-full">
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-black/20 to-black/30"></div>
        <div className="absolute left-0 right-0 top-0"><TopBar transparent onBack={back} /></div>
        <div className="absolute bottom-3 left-4 right-4"><div className="text-3xl font-extrabold leading-tight">{P.t}</div><div className="mt-1 text-sm text-white/70">{P.d}</div></div>
      </Pic>
      <div className="px-4">
        <div className="mt-2 flex items-center justify-between text-sm text-white/60"><span>{P.n} Workouts · {DIFF[P.lv]}</span><span>{done}/{P.n}</span></div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-hot" style={{ width: (done / P.n * 100) + '%' }}></div></div>
        <div className="mt-5 space-y-2.5">
          {ws.map(w => {
            const dur = buildTimeline(w, { ...PRESETS.full, bag: 120, rest: 40 }).total; const isN = w.id === next.id;
            return (
              <button key={w.id} onClick={() => go({ push: { type: 'workout', id: w.id } })} className={'flex w-full items-center gap-3 rounded-2xl p-2.5 text-left ' + (isN ? 'bg-hot/15 ring-1 ring-hot/60' : 'bg-card')}>
                <Pic id={id} className="h-16 w-24 shrink-0 rounded-xl">{st.done[w.id] && <span className="absolute inset-0 flex items-center justify-center bg-black/45"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-hot"><IcCheck /></span></span>}</Pic>
                <div className="min-w-0 flex-1">
                  {isN && <div className="text-[10px] font-bold uppercase tracking-wider text-hot">Als Nächstes</div>}
                  <div className="font-bold">{w.t}</div>
                  <div className="text-xs text-white/55">Runden {w.rounds} · {minTxt(dur)} · {DIFF[w.lv]}</div>
                </div>
                <span className="text-white/40"><IcChev /></span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ================= Workout-Detail ================= */
function WorkoutPage({ id, s, set, st, back, start }) {
  const w = findWorkout(id); const P = PROGRAMS.find(p => p.id === w.pid);
  const [sheet, setSheet] = useState(false); const [prev, setPrev] = useState(null); const [open, setOpen] = useState({});
  const tl = useMemo(() => buildTimeline(w, s.opt), [id, s.opt]);
  const groups = groupsOf(tl);
  return (
    <div className="pb-32">
      <Pic id={w.pid} className="h-72 w-full">
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-black/10 to-black/30"></div>
        <div className="absolute left-0 right-0 top-0"><TopBar transparent onBack={back} /></div>
        <div className="absolute bottom-4 left-4 right-24"><div className="text-sm font-bold uppercase tracking-wider text-white/70">{P.t}</div><div className="text-[34px] font-extrabold leading-none">{w.t}</div></div>
        <button onClick={() => setSheet(true)} className="absolute bottom-4 right-4 flex h-[68px] w-[68px] items-center justify-center rounded-full bg-white text-black shadow-xl active:scale-95" aria-label="Training starten"><IcPlay c="h-8 w-8 ml-1" /></button>
      </Pic>
      <div className="px-4">
        <div className="mt-1 flex flex-wrap gap-x-2 text-sm text-white/65"><span>Runden {w.rounds}</span><span>·</span><span>{minTxt(tl.total)}</span><span>·</span><span>{DIFF[w.lv]}</span><span>·</span><span>{w.bpm} BPM</span>{st.done[id] && <><span>·</span><span className="text-hot">✓ {st.done[id]}× gemacht</span></>}</div>
        <div className="mt-5 space-y-3">
          {groups.map(g => g.kind !== 'round' ? (
            <div key={g.key} className="rounded-2xl bg-card">
              <button onClick={() => setOpen(o => ({ ...o, [g.key]: !o[g.key] }))} className="flex w-full items-center justify-between px-4 py-4"><span className="font-extrabold">{g.title}</span><span className="flex items-center gap-2 font-bold tabular-nums text-white/80">{mmss(g.dur)}<span className={'transition ' + (open[g.key] ? 'rotate-90' : '')}><IcChev /></span></span></button>
              {open[g.key] && <div className="space-y-1 px-4 pb-3">{g.items.map((it, k) => <div key={k} className="flex justify-between border-t border-white/5 py-2 text-sm"><span className="uppercase text-white/80">{it.label}</span><span className="tabular-nums text-white/50">{mmss(it.dur)}</span></div>)}</div>}
            </div>
          ) : (
            <div key={g.key}>
              <div className="flex items-center justify-between px-1 pb-2 pt-2"><span className="text-lg font-extrabold text-hot">{g.title}</span><span className="font-bold tabular-nums text-hot">{mmss(g.dur)}</span></div>
              <div className="space-y-2">
                {g.items.map((it, k) => it.type === 'combo' ? (
                  <button key={k} onClick={() => setPrev(it)} className="flex w-full items-center gap-3 rounded-2xl bg-card p-4 text-left">
                    <div className="flex-1"><div className="mb-3 flex justify-between"><span className="font-extrabold">{it.label}</span><span className="font-bold tabular-nums text-white/80">{mmss(it.dur)}</span></div><ComboGrid combo={it.combo} size={38} gap={8} /></div>
                    <span className="text-white/50"><IcChev /></span>
                  </button>
                ) : (
                  <div key={k} className="flex items-center justify-between rounded-2xl bg-card px-4 py-4"><span className={'font-extrabold uppercase ' + (it.type === 'rest' ? 'text-white/50' : '')}>{it.label}</span><span className="font-bold tabular-nums text-white/80">{mmss(it.dur)}</span></div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-bg via-bg to-transparent px-4 pt-6" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 14px)' }}>
        <HotBtn onClick={() => setSheet(true)}>Training starten · {minTxt(tl.total)}</HotBtn>
      </div>
      {sheet && <SetupSheet w={w} s={s} set={set} onClose={() => setSheet(false)} onStart={() => { setSheet(false); start(w); }} />}
      {prev && <ComboPreview seg={prev} w={w} s={s} onClose={() => setPrev(null)} />}
    </div>
  );
}

/* ================= «Passe dein Training an» ================= */
function SetupSheet({ w, s, set, onClose, onStart }) {
  const o = s.opt; const up = p => set(x => ({ ...x, opt: { ...x.opt, ...p } }));
  const tl = buildTimeline(w, o);
  const preset = k => { if (k === 'custom') up({ preset: 'custom' }); else up({ preset: k, ...PRESETS[k] }); };
  const tog = (k, v) => up({ [k]: v, preset: 'custom' });
  return (
    <Sheet title="Passe dein Training an" onClose={onClose} tall>
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-white/5 p-1">
        {[['full', 'Komplett'], ['bag', 'Nur Boxsack'], ['custom', 'Individuell']].map(([k, l]) => <button key={k} onClick={() => preset(k)} className={'rounded-xl py-2.5 text-sm font-bold ' + (o.preset === k ? 'bg-hot text-white' : 'text-white/60')}>{l}</button>)}
      </div>
      <Label>Abschnitte</Label>
      <div className="divide-y divide-white/5 rounded-2xl bg-white/5 px-4">
        <Row label="Aufwärmen"><Switch on={o.warm} onChange={v => tog('warm', v)} /></Row>
        <Row label="Funktional" sub="Schnelle Schläge, Laufen, Kniebeugen …"><Switch on={o.func} onChange={v => tog('func', v)} /></Row>
        <Row label="Abwärmen"><Switch on={o.cool} onChange={v => tog('cool', v)} /></Row>
      </div>
      <Label>Zeiten</Label>
      <div className="divide-y divide-white/5 rounded-2xl bg-white/5 px-4">
        <Row label="Boxsackzeit"><Stepper value={o.bag} onChange={v => up({ bag: v })} step={15} min={45} max={300} /></Row>
        <Row label="Erholung"><Stepper value={o.rest} onChange={v => up({ rest: v })} step={10} min={10} max={120} /></Row>
      </div>
      <Label>Landschaft</Label>
      <div className="grid grid-cols-2 gap-3">
        {[['gym', 'Fitnessstudio'], ['beach', 'Strand']].map(([k, l]) => (
          <button key={k} onClick={() => up({ env: k })} className={'overflow-hidden rounded-2xl text-left ring-2 ' + (o.env === k ? 'ring-hot' : 'ring-transparent')}>
            <Pic id={k} className="h-28 w-full"><div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent"></div><span className="absolute bottom-2 left-3 font-bold">{l}</span>{o.env === k && <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-hot"><IcCheck /></span>}</Pic>
          </button>
        ))}
      </div>
      <Label>Optionen</Label>
      <div className="rounded-2xl bg-white/5 px-4"><Row label="Auslage wechseln" sub={(s.stance === 's') !== o.mirror ? 'Linksausleger (rechts vorne)' : 'Normal (links vorne)'}><Switch on={o.mirror} onChange={v => up({ mirror: v })} /></Row></div>
      <HotBtn className="mt-6" onClick={onStart}>Training starten · {minTxt(tl.total)}</HotBtn>
    </Sheet>
  );
}

/* ================= Combo-Vorschau ================= */
function ComboPreview({ seg, w, s, onClose }) {
  const [act, setAct] = useState(-1); const t0 = useRef(performance.now() / 1000);
  const tl = useMemo(() => ({ B: 60 / w.bpm * 1.25, segs: [{ ...seg, start: 0, dur: 1e9 }] }), []);
  useEffect(() => { let r; const f = () => { const m = moveAt(tl, 0, performance.now() / 1000 - t0.current); setAct(m.rest ? -1 : m.slot); r = requestAnimationFrame(f); }; r = requestAnimationFrame(f); return () => cancelAnimationFrame(r); }, []);
  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-black">
      <Stage className="absolute inset-0" setup={E => { E.setEnv(s.opt.env); E.setLook(s.look); E.setMirror((s.stance === 's') !== s.opt.mirror); E.setCam('side', true); E.driver = () => moveAt(tl, 0, performance.now() / 1000 - t0.current); }} />
      <div className="relative flex items-center justify-between px-4" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 10px)' }}>
        <div className="rounded-xl bg-black/60 px-3 py-2 font-extrabold">{seg.label}</div>
        <button onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-full bg-hot" aria-label="Schliessen"><IcClose /></button>
      </div>
      <div className="flex-1"></div>
      <div className="relative mx-3 mb-3 rounded-3xl bg-black/70 p-4 backdrop-blur" style={{ marginBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
        <div className="mb-3 text-center text-sm text-white/70">{comboSay(seg.combo)}</div>
        <div className="flex justify-center"><ComboGrid combo={seg.combo} active={act} size={58} gap={10} /></div>
      </div>
    </div>
  );
}

/* ================= Player ================= */
function Dial({ left, total }) {
  const p = clamp(1 - left / total, 0, 1), R = 29, C = 2 * Math.PI * R; const sec = Math.max(0, Math.ceil(left));
  return (
    <div className="relative h-[70px] w-[70px] shrink-0">
      <svg viewBox="0 0 70 70" className="absolute inset-0"><circle cx="35" cy="35" r="33" fill="rgba(10,10,10,0.78)" /><circle cx="35" cy="35" r={R} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="5" /><circle cx="35" cy="35" r={R} fill="none" stroke="#8b5cf6" strokeWidth="5" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - p)} transform="rotate(-90 35 35)" /></svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none"><span className="text-[19px] font-extrabold tabular-nums">{z2(Math.floor(sec / 60))}</span><span className="text-[13px] font-bold tabular-nums text-white/70">{z2(sec % 60)}</span></div>
    </div>
  );
}
const RBtn = ({ onClick, children, label, dim }) => <button onClick={onClick} aria-label={label} className={'flex h-12 w-12 items-center justify-center rounded-full text-white shadow-lg active:scale-95 ' + (dim ? 'bg-black/60' : 'bg-hot')}>{children}</button>;

function Player({ w, s, set, onClose }) {
  const o = s.opt, P = s.prefs;
  const tl = useMemo(() => buildTimeline(w, o), []);
  const clock = useRef({ running: false, startAt: 0, pauseT: 0 });
  const mus = useRef(null); const st = useRef({ seg: -1, p: 0, lastId: null, said: {}, done: false, acc: 0, since: null, cyc: -1 });
  const [ui, setUi] = useState({ t: 0, si: 0, slot: -1, started: false, paused: false });
  const [menu, setMenu] = useState(false); const [list, setList] = useState(false); const [end, setEnd] = useState(null);
  const [cam, setCam] = useState(P.cam || 'back');
  const mirror = (s.stance === 's') !== !!o.mirror;
  const now = () => { const c = getAC(); if (!c || !clock.current.running) return clock.current.pauseT; return c.currentTime - clock.current.startAt; };
  const mark = on => { const a = st.current, n = performance.now(); if (a.since != null) a.acc += (n - a.since) / 1000; a.since = on ? n : null; };

  const begin = (fromT = 0) => {
    const c = ac(); VOICE.on = P.voice;
    if (!c) { clock.current = { running: false, startAt: 0, pauseT: fromT }; setUi(u => ({ ...u, started: true })); return; }
    if (!mus.current) mus.current = new Music(w.bpm, w.i);
    const m = mus.current; m.on = P.music > 0; m.setVol(P.music); m.sfx = P.sfx;
    m.stop(); const startAt = m.start(fromT / tl.B);
    clock.current = { running: true, startAt, pauseT: 0 }; mark(true);
    st.current.seg = -1; st.current.said = {};
    setUi(u => ({ ...u, started: true, paused: false }));
  };
  const pause = () => { if (!clock.current.running) return; mark(false); clock.current.pauseT = now(); clock.current.running = false; mus.current && mus.current.stop(); try { speechSynthesis.cancel(); } catch (e) { } setUi(u => ({ ...u, paused: true })); };
  const resume = () => begin(clock.current.pauseT);
  const jump = i => { const k = clamp(i, 0, tl.segs.length - 1); mus.current && mus.current.stop(); setList(false); begin(tl.segs[k].start); };
  const stopAll = () => { mus.current && mus.current.stop(); try { speechSynthesis.cancel(); } catch (e) { } clock.current.running = false; };
  const close = () => { stopAll(); onClose(); };
  const finish = () => {
    if (st.current.done) return; st.current.done = true; stopAll(); bell(3); mark(false);
    const sec = Math.min(st.current.acc, tl.total + 5), min = Math.max(1, Math.round(sec / 60));
    const kcal = Math.round((w.disc === 'kick' ? 9 : 8) * 3.5 * (s.weight || 75) / 200 * sec / 60);
    const entry = { d: todayKey(), t: Date.now(), h: new Date().getHours(), w: w.id, title: w.t, disc: w.disc, lv: w.lv, env: o.env, min, p: st.current.p, kcal };
    set(x => { const nx = { ...x, log: [...x.log, entry] }; const S2 = stats(nx); const newA = ACH.filter(a => !x.ach.includes(a.id) && a.ok(S2, nx)).map(a => a.id); nx.ach = [...x.ach, ...newA]; setTimeout(() => setEnd({ entry, newA, streak: S2.streak }), 0); return nx; });
    speak('Training geschafft! Stark gemacht!');
  };

  // Ansagen beim Abschnittswechsel
  const announce = (si) => {
    const g = tl.segs[si], prev = tl.segs[si - 1], next = tl.segs[si + 1];
    if (mus.current) mus.current.soft = g.type === 'rest' || g.type === 'cool' || g.type === 'prep';
    if (g.type === 'prep') speak('Mach dich bereit.');
    else if (g.type === 'warm') { if (!prev || prev.type !== 'warm') { bell(1); speak('Aufwärmen. ' + EX[g.mv].say); } else speak(EX[g.mv].say); }
    else if (g.type === 'combo') { bell(1); speak((g.round === w.rounds ? 'Letzte Runde! ' : 'Runde ' + g.round + '. ') + (P.combos ? comboSay(g.combo) : 'Los!'), 1.1); }
    else if (g.type === 'func') { if (prev && prev.type === 'combo') bell(1); speak(EX[g.mv].say); }
    else if (g.type === 'rest') speak('Erholung. Als Nächstes ' + (next ? (next.type === 'combo' ? 'Runde ' + next.round : next.label) : '') + '.');
    else if (g.type === 'cool') { if (!prev || prev.type !== 'cool') { bell(2); speak('Abwärmen. ' + EX[g.mv].say); } else speak(EX[g.mv].say); }
  };

  useEffect(() => {
    let raf; try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => { }); } catch (e) { }
    const loop = () => {
      const t = now(), S2 = st.current, running = clock.current.running;
      const si = segAt(tl, t), g = tl.segs[si], m = moveAt(tl, si, t), left = g.start + g.dur - t;
      if (running) {
        if (si !== S2.seg) { S2.seg = si; announce(si); }
        if (m.id && m.id !== S2.lastId && m.ph < 0.5) { S2.lastId = m.id; if (MOVES[m.mv] && g.type === 'combo') S2.p++; else if (m.mv === 'fast' || m.mv === 'knees') S2.p += 2; else if (m.mv === 'fkicks') S2.p += 1; }
        if (g.type === 'combo' && P.combos && m.cyc > 0 && m.cyc % 4 === 0 && m.slot === 7 && !S2.said[g.i + ':' + m.cyc]) { S2.said[g.i + ':' + m.cyc] = 1; speak(comboSay(g.combo), 1.25); }
        const key = si + ':' + Math.ceil(left);
        if ((g.type === 'prep' || g.type === 'rest') && left <= 3.02 && left > 0 && !S2.said[key]) { S2.said[key] = 1; beep(Math.ceil(left) === 1 ? 1320 : 880); }
        if (g.type === 'combo' && g.dur > 40 && left <= 10 && left > 9.8 && !S2.said['z' + si]) { S2.said['z' + si] = 1; speak('Noch zehn Sekunden!'); }
        if (t >= tl.total && !S2.done) finish();
      }
      setUi(u => (u.si === si && u.slot === (m.rest ? -1 : m.slot) && Math.floor(u.t * 4) === Math.floor(t * 4)) ? u : { ...u, t, si, slot: m.rest ? -1 : m.slot });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); stopAll(); };
  }, []);

  const setupStage = E => {
    E.setEnv(o.env); E.setLook(s.look); E.setMirror(mirror); E.setCam(cam, true); E.resetBag();
    E.driver = () => { const t = now(); return moveAt(tl, segAt(tl, t), t); };
    E.onHit = () => { const c = getAC(); if (mus.current && c && clock.current.running) mus.current.hit(c.currentTime + 0.005, 'punch'); };
  };
  const switchCam = () => { const n = CAM_ORDER[(CAM_ORDER.indexOf(cam) + 1) % CAM_ORDER.length]; setCam(n); const E = eng(); E && E.setCam(n); set(x => ({ ...x, prefs: { ...x.prefs, cam: n } })); };

  const g = tl.segs[ui.si] || tl.segs[0]; const left = g.start + g.dur - ui.t; const segP = clamp(1 - left / g.dur, 0, 1);
  const next = tl.segs[ui.si + 1];
  const showCount = ui.started && g.type === 'prep' && left <= 3.2;
  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-black text-white">
      <Stage className="absolute inset-0" setup={setupStage} />
      {/* HUD oben */}
      <div className="pointer-events-none absolute left-0 right-0 top-0 flex items-start gap-2 px-3" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 8px)' }}>
        <Dial left={tl.total - ui.t} total={tl.total} />
        <div className="mt-2 min-w-0 max-w-[230px] flex-1 rounded-xl bg-black/75 px-3 py-2">
          <div className="flex items-baseline justify-between gap-2"><span className="truncate text-[17px] font-extrabold italic tracking-wide">{g.type === 'rest' ? 'ERHOLUNG' : g.sec}</span><span className="text-[15px] font-bold tabular-nums">{mmss(left)}</span></div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-hot" style={{ width: segP * 100 + '%' }}></div></div>
        </div>
      </div>
      {/* Knöpfe rechts */}
      <div className="absolute right-3 flex flex-col items-center gap-2.5" style={{ top: 'calc(env(safe-area-inset-top) + 10px)' }}>
        <RBtn onClick={() => setMenu(m => !m)} label="Menü" dim={menu}><IcDots /></RBtn>
        {menu && <>
          <RBtn onClick={() => { if (!ui.started) { close(); return; } pause(); setList('quit'); }} label="Beenden"><IcClose /></RBtn>
          <RBtn onClick={() => ui.started && jump(ui.si - 1)} label="Zurück"><IcPrev /></RBtn>
          <RBtn onClick={() => ui.started && jump(ui.si + 1)} label="Weiter"><IcNext /></RBtn>
          <RBtn onClick={() => { pause(); setList(true); }} label="Abschnitte"><IcList /></RBtn>
        </>}
        <RBtn onClick={switchCam} label="Kamera wechseln"><IcCam /></RBtn>
        {ui.started && <RBtn onClick={() => ui.paused ? resume() : pause()} label={ui.paused ? 'Weiter' : 'Pause'}>{ui.paused ? <IcPlay /> : <IcPause />}</RBtn>}
      </div>
      {/* Countdown */}
      {showCount && <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><span key={Math.ceil(left)} className="text-[120px] font-black italic text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.6)]">{Math.max(1, Math.ceil(left))}</span></div>}
      {/* Unten */}
      <div className="absolute inset-x-0 bottom-0 px-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
        {g.type === 'combo' ? (
          <div className="mx-auto w-fit rounded-3xl bg-black/75 p-3.5 backdrop-blur-sm">
            <div className="mb-2.5 flex items-center justify-between px-1"><span className="text-sm font-extrabold italic">{g.label}</span><span className="text-xs text-white/55">{w.bpm} BPM</span></div>
            <ComboGrid combo={g.combo} active={ui.slot} size={62} gap={10} />
          </div>
        ) : g.type === 'rest' ? (
          <div className="rounded-3xl bg-black/80 p-4 text-center">
            <div className="text-2xl font-extrabold italic">ERHOLUNG</div>
            {next && <div className="mt-1 text-sm text-white/60">Als Nächstes: <span className="font-bold text-white">{next.type === 'combo' ? 'Runde ' + next.round + ' · ' + next.label : next.label}</span></div>}
            {next && next.type === 'combo' && <div className="mt-3 flex justify-center"><ComboGrid combo={next.combo} size={34} gap={6} /></div>}
          </div>
        ) : g.type === 'prep' ? (
          <div className="rounded-3xl bg-black/80 p-4 text-center">
            {!ui.started ? <>
              <div className="text-2xl font-extrabold">{w.t}</div>
              <div className="mt-1 text-sm text-white/60">{minTxt(tl.total)} · {o.env === 'beach' ? 'Strand' : 'Fitnessstudio'} · Kamera mit 🎥 wechseln</div>
              <HotBtn className="mt-4" onClick={() => { ac(); speak(' '); begin(0); }}>Los geht’s</HotBtn>
              <button onClick={close} className="mt-2 w-full py-2 text-sm text-white/50">Abbrechen</button>
            </> : <div className="text-2xl font-extrabold italic">GLEICH GEHT’S LOS</div>}
          </div>
        ) : (
          <div className="rounded-3xl bg-black/85 px-4 py-4 text-center">
            <div className="text-[24px] font-extrabold uppercase italic leading-tight">{g.label}</div>
            <div className="mt-1 text-sm text-white/60">{EX[g.mv] && EX[g.mv].tip}</div>
          </div>
        )}
        {ui.started && <div className="mt-2 flex justify-center gap-5 text-xs text-white/60"><span>👊 {st.current.p}</span><span>🔥 {Math.round((w.disc === 'kick' ? 9 : 8) * 3.5 * (s.weight || 75) / 200 * ui.t / 60)} kcal</span></div>}
      </div>
      {ui.paused && !list && !end && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/55 p-8">
          <div className="text-4xl font-black italic">PAUSE</div>
          <HotBtn className="mt-6 max-w-xs" onClick={resume}>Weiter</HotBtn>
          <button onClick={() => setList('quit')} className="mt-3 text-white/60">Training beenden</button>
        </div>
      )}
      {list === true && (
        <Sheet title="Abschnitt wählen" onClose={() => { setList(false); resume(); }}>
          <div className="space-y-1.5">{tl.segs.map((x, i) => i === 0 ? null : <button key={i} onClick={() => jump(i)} className={'flex w-full items-center justify-between rounded-xl px-3 py-3 text-left ' + (i === ui.si ? 'bg-hot' : 'bg-white/5')}><span className="text-sm font-bold uppercase">{x.type === 'combo' ? x.sec + ' · ' + x.label : x.type === 'rest' ? 'Erholung' : x.label}</span><span className="text-xs tabular-nums opacity-70">{mmss(x.dur)}</span></button>)}</div>
        </Sheet>
      )}
      {list === 'quit' && (
        <Sheet title="Training beenden?" onClose={() => { setList(false); resume(); }}>
          <div className="space-y-2">
            <HotBtn onClick={() => { setList(false); resume(); }}>Weitermachen</HotBtn>
            {ui.t > 60 && <button className="w-full rounded-2xl bg-white/10 py-4 font-bold" onClick={() => { setList(false); finish(); }}>Beenden und speichern</button>}
            <button className="w-full rounded-2xl py-3 text-white/60" onClick={close}>Abbrechen ohne Speichern</button>
          </div>
        </Sheet>
      )}
      {end && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/90 p-6 text-center" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          <div className="text-6xl">🏆</div>
          <div className="mt-2 text-5xl font-black italic text-hot">GESCHAFFT!</div>
          <div className="mt-1 text-white/70">{w.t}</div>
          <div className="mt-6 grid w-full max-w-sm grid-cols-3 gap-2">
            {[['⏱', end.entry.min, 'Minuten'], ['👊', end.entry.p, 'Schläge'], ['🔥', end.entry.kcal, 'kcal*']].map(([e, v, l]) => <div key={l} className="rounded-2xl bg-white/10 p-3"><div>{e}</div><div className="text-3xl font-extrabold">{v}</div><div className="text-[10px] uppercase text-white/50">{l}</div></div>)}
          </div>
          <div className="mt-4 rounded-2xl bg-white/10 px-5 py-3"><span className="text-2xl font-extrabold">{end.streak} 🔥</span> <span className="text-sm text-white/60">Tage am Stück</span></div>
          {end.newA.length > 0 && <div className="mt-4 w-full max-w-sm space-y-2">{end.newA.map(id => { const a = ACH.find(x => x.id === id); return <div key={id} className="flex items-center gap-3 rounded-2xl border border-hot/50 bg-hot/10 p-3 text-left"><span className="text-3xl">{a.icon}</span><span><span className="block text-[10px] font-bold uppercase text-hot">Neuer Erfolg</span><span className="font-bold">{a.n}</span></span></div>; })}</div>}
          <p className="mt-3 text-[10px] text-white/40">* geschätzt</p>
          <HotBtn className="mt-5 max-w-sm" onClick={close}>Fertig</HotBtn>
        </div>
      )}
    </div>
  );
}

/* ================= Lernen ================= */
const LEARN = {
  'SCHLÄGE': [['jab', ['jab'], 'Jab'], ['jab2', ['jab', 'jab'], 'Doppelter Jab', 'x2'], ['cross', ['cross'], 'Cross'], ['onetwo', ['jab', 'cross'], 'Jab-Cross', '1-2'], ['lhook', ['lhook'], 'Haken vorne'], ['rhook', ['rhook'], 'Haken hinten'], ['lupper', ['lupper'], 'Uppercut vorne'], ['rupper', ['rupper'], 'Uppercut hinten'], ['onetwothree', ['jab', 'cross', 'lhook'], 'Jab-Cross-Haken', '1-2-3']],
  'KICKS': [['fkick', ['fkick'], 'Frontkick'], ['rkick', ['rkick'], 'Roundkick'], ['knee', ['knee'], 'Knie hinten'], ['lknee', ['lknee'], 'Knie vorne'], ['jabkick', ['jab', 'cross', 'rkick'], 'Jab-Cross-Kick', '1-2-K']],
  'AUSWEICHBEWEGUNGEN': [['duck', ['duck'], 'Ducken'], ['slipl', ['slipl'], 'Abtauchen links'], ['slipr', ['slipr'], 'Abtauchen rechts'], ['pull', ['pull'], 'Zurücklehnen'], ['slipcross', ['slipl', 'cross'], 'Slip + Cross', 'S-2']],
};
function Learn({ s }) {
  const [tab, setTab] = useState('SCHLÄGE'); const [sel, setSel] = useState(LEARN['SCHLÄGE'][0]); const [slow, setSlow] = useState(false);
  const cur = useRef({ sel, slow, t0: performance.now() / 1000 }); cur.current.sel = sel; cur.current.slow = slow;
  const orbit = useRef({ az: -0.55, el: 0.1, dist: 3.4, center: [0, 1.0, 0.25] }); const drag = useRef(null);
  const pick = it => { setSel(it); cur.current.t0 = performance.now() / 1000; };
  const driver = () => {
    const c = cur.current, B = 0.62 * (c.slow ? 2.4 : 1), seq = c.sel[1];
    const lens = seq.map(m => (m === 'fkick' || m === 'rkick') ? 2 : 1); const busy = lens.reduce((a, b) => a + b, 0) * B; const cyc = busy + 1.1;
    let t = (performance.now() / 1000 - c.t0) % cyc; const n = Math.floor((performance.now() / 1000 - c.t0) / cyc);
    for (let i = 0; i < seq.length; i++) { const d = lens[i] * B; if (t < d) return { mv: seq[i], ph: t / d, id: n + ':' + i }; t -= d; }
    return { mv: 'guard', ph: (t / 1.1) % 1, id: null };
  };
  const main = MOVES[sel[1][sel[1].length - 1]];
  const down = e => { drag.current = { x: e.clientX, az: orbit.current.az }; };
  const move = e => { if (!drag.current) return; orbit.current.az = drag.current.az - (e.clientX - drag.current.x) * 0.01; const E = eng(); E && E.setOrbit(orbit.current); };
  return (
    <div className="fixed inset-0 bg-black" style={{ bottom: 0 }}>
      <Stage className="absolute inset-0" setup={E => { E.setEnv('studio'); E.setLook(s.look); E.setMirror(s.stance === 's'); E.setOrbit({ ...orbit.current, instant: true }); E.driver = driver; }} />
      <div className="absolute inset-0" onPointerDown={down} onPointerMove={move} onPointerUp={() => drag.current = null} onPointerCancel={() => drag.current = null}></div>
      <div className="pointer-events-none absolute left-0 right-0 top-0 px-4" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
        <div className="text-xs font-bold uppercase tracking-wider text-white/50">Bibliothek mit Schlägen</div>
        <div className="mt-1 text-[40px] font-black uppercase italic leading-none">{sel[2]}</div>
        <div className="mt-2 max-w-[75%] text-sm text-white/70">{main.d}</div>
      </div>
      <div className="absolute right-3 flex flex-col gap-2" style={{ top: 'calc(env(safe-area-inset-top) + 14px)' }}>
        <button onClick={() => { setSlow(v => !v); cur.current.t0 = performance.now() / 1000; }} className={'rounded-full px-3 py-2 text-xs font-bold ' + (slow ? 'bg-hot' : 'bg-white/15')}>🐢 Zeitlupe</button>
      </div>
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/90 to-transparent pt-10" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 84px)' }}>
        <div className="mb-3 px-4"><div className="flex flex-wrap gap-1.5">{main.cues.map(c => <span key={c} className="rounded-full bg-white/10 px-2.5 py-1 text-xs text-white/80">{c}</span>)}</div></div>
        <div className="flex gap-5 overflow-x-auto px-4 text-sm font-extrabold">{Object.keys(LEARN).map(k => <button key={k} onClick={() => { setTab(k); pick(LEARN[k][0]); }} className={'shrink-0 border-b-2 pb-1.5 ' + (tab === k ? 'border-hot text-white' : 'border-transparent text-white/40')}>{k}</button>)}</div>
        <div className="mt-3 flex gap-3 overflow-x-auto px-4 pb-1">
          {LEARN[tab].map(it => (
            <button key={it[0]} onClick={() => pick(it)} className="flex w-[74px] shrink-0 flex-col items-center gap-1.5">
              <span className="relative"><PunchCircle c={{ mv: it[1][it[1].length - 1] }} size={64} active={sel[0] === it[0]} />{it[3] && <span className="absolute -right-1 -top-1 rounded-full bg-white px-1.5 text-[10px] font-black text-black">{it[3]}</span>}</span>
              <span className={'text-center text-[11px] leading-tight ' + (sel[0] === it[0] ? 'font-bold text-white' : 'text-white/60')}>{it[2]}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ================= Profil ================= */
function Profile({ s, st }) {
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const first = (month.getDay() + 6) % 7, dim = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const days = new Set(st.days);
  return (
    <div className="px-4 pb-28" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 14px)' }}>
      <div className="flex items-center gap-4">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-hot text-3xl font-black">{(s.name || 'P')[0].toUpperCase()}</div>
        <div><div className="text-2xl font-extrabold">{s.name || 'Dein Profil'}</div><div className="text-sm text-white/55">{s.stance === 's' ? 'Linksausleger' : 'Normale Auslage'} · {s.weight} kg</div></div>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3">
        {[['Trainings', st.tot.n, '🥊'], ['Minuten', st.tot.min, '⏱'], ['Schläge', st.tot.p.toLocaleString('de-CH'), '👊'], ['kcal*', st.tot.kcal.toLocaleString('de-CH'), '🔥']].map(([l, v, e]) => <div key={l} className="rounded-2xl bg-card p-4"><div className="text-xl">{e}</div><div className="mt-1 text-3xl font-extrabold">{v}</div><div className="text-xs text-white/50">{l}</div></div>)}
      </div>
      <div className="mt-3 flex items-center justify-between rounded-2xl bg-card p-4"><div><div className="text-3xl font-extrabold">{st.streak} 🔥</div><div className="text-xs text-white/50">Tage am Stück</div></div><div className="text-right"><div className="text-xl font-bold">{st.best}</div><div className="text-xs text-white/50">Rekord</div></div></div>
      <div className="mt-6 rounded-2xl bg-card p-4">
        <div className="mb-3 flex items-center justify-between"><button onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))} className="h-8 w-8 rounded-full bg-white/10"><span className="inline-block"><IcPrev /></span></button><span className="font-bold">{month.toLocaleDateString('de-CH', { month: 'long', year: 'numeric' })}</span><button onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))} className="h-8 w-8 rounded-full bg-white/10"><span className="inline-block"><IcNext /></span></button></div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-white/40">{['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(d => <span key={d}>{d}</span>)}</div>
        <div className="mt-1 grid grid-cols-7 gap-1">{Array.from({ length: first }).map((_, i) => <span key={'e' + i}></span>)}{Array.from({ length: dim }).map((_, i) => { const k = todayKey(new Date(month.getFullYear(), month.getMonth(), i + 1)); const on = days.has(k), td = k === todayKey(); return <span key={i} className={'flex aspect-square items-center justify-center rounded-full text-sm ' + (on ? 'bg-hot font-bold' : td ? 'ring-1 ring-white/50' : 'text-white/60')}>{i + 1}</span>; })}</div>
      </div>
      <h3 className="mb-2 mt-6 text-lg font-extrabold">Erfolge</h3>
      <div className="grid grid-cols-3 gap-2">{ACH.map(a => { const ok = s.ach.includes(a.id); return <div key={a.id} className={'rounded-2xl p-3 text-center ' + (ok ? 'bg-hot/15 ring-1 ring-hot/50' : 'bg-card opacity-45')}><div className="text-2xl">{ok ? a.icon : '🔒'}</div><div className="mt-1 text-[11px] font-bold leading-tight">{a.n}</div></div>; })}</div>
      <h3 className="mb-2 mt-6 text-lg font-extrabold">Verlauf</h3>
      {s.log.length === 0 ? <div className="rounded-2xl bg-card p-4 text-sm text-white/50">Noch keine Trainings. Leg los – die erste Glocke wartet!</div> :
        <div className="space-y-2">{[...s.log].reverse().slice(0, 30).map((l, i) => <div key={i} className="flex items-center justify-between rounded-2xl bg-card px-4 py-3"><div><div className="font-bold">{l.title}</div><div className="text-xs text-white/50">{keyToDate(l.d).toLocaleDateString('de-CH', { weekday: 'short', day: 'numeric', month: 'short' })}</div></div><div className="text-right text-xs text-white/60">{l.min} min<br />👊 {l.p}</div></div>)}</div>}
      <p className="mt-4 text-[10px] text-white/30">* Kalorien sind geschätzt.</p>
    </div>
  );
}

/* ================= Einstellungen ================= */
const SW = { shirt: ['#d42a22', '#1f1f1f', '#f2f2f2', '#2563eb', '#16a34a', '#f59e0b', '#7c3aed'], shorts: ['#46679a', '#141414', '#d42a22', '#f2f2f2', '#2563eb', '#6b7280'], glove: ['#151515', '#c81e1e', '#1d4ed8', '#f5f5f5', '#f59e0b', '#db2777'], skin: ['#f1c7a5', '#e0ac85', '#c98e66', '#a5704a', '#7a4e33', '#563522'], hair: ['#2a1d16', '#5a3a22', '#a0703a', '#d9b46a', '#8c8c8c', '#111111'] };
function Settings({ s, set, toast }) {
  const up = p => set(x => ({ ...x, ...p })); const pr = p => set(x => ({ ...x, prefs: { ...x.prefs, ...p } })); const lk = p => set(x => ({ ...x, look: { ...x.look, ...p } }));
  const look = useRef(s.look); look.current = s.look;
  useEffect(() => { const E = eng(); E && E.setLook(s.look); }, [s.look]);
  const fileRef = useRef(null);
  const exp = () => { const b = new Blob([JSON.stringify(s)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'boxbeat-backup-' + todayKey() + '.json'; a.click(); };
  const imp = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { const d = JSON.parse(r.result); if (d && d.log) { set({ ...DEFAULT, ...d }); toast('Backup geladen ✓'); } } catch (er) { toast('Datei nicht lesbar'); } }; r.readAsText(f); };
  return (
    <div className="pb-28" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 14px)' }}>
      <h1 className="px-4 text-[30px] font-extrabold">Einstellungen</h1>
      <div className="px-4">
        <Label>Dein Boxer</Label>
        <div className="overflow-hidden rounded-2xl bg-card">
          <Stage className="h-64 w-full" setup={E => { E.setEnv('studio'); E.setLook(look.current); E.setMirror(s.stance === 's'); const o = { az: -0.4, el: 0.12, dist: 3.1, center: [0, 0.95, 0.2], instant: true }; E.setOrbit(o); E.driver = (n) => { o.az = -0.4 + Math.sin(n * 0.4) * 0.6; E.orbit = o; return { mv: 'guard', ph: (n * 0.7) % 1 }; }; }} />
          <div className="space-y-3 p-4">
            {[['shirt', 'Shirt'], ['shorts', 'Hose'], ['glove', 'Handschuhe'], ['skin', 'Haut'], ['hair', 'Haare']].map(([k, l]) => (
              <div key={k}><div className="mb-1.5 text-xs text-white/50">{l}</div><div className="flex flex-wrap gap-2">{SW[k].map(c => <button key={c} onClick={() => lk({ [k]: c })} className={'h-8 w-8 rounded-full border border-white/25 ring-2 ring-offset-2 ring-offset-card ' + (s.look[k] === c ? 'ring-hot' : 'ring-transparent')} style={{ background: c }} aria-label={l + ' ' + c}></button>)}</div></div>
            ))}
          </div>
        </div>
        <Label>Profil</Label>
        <div className="divide-y divide-white/5 rounded-2xl bg-card px-4">
          <Row label="Name"><input value={s.name} onChange={e => up({ name: e.target.value })} placeholder="Dein Name" className="w-40 rounded-lg bg-white/10 px-3 py-2 text-right outline-none" /></Row>
          <Row label="Gewicht" sub="für die Kalorien-Schätzung"><div className="flex items-center gap-2"><button onClick={() => up({ weight: Math.max(30, s.weight - 1) })} className="h-8 w-8 rounded-full bg-white/10">−</button><span className="w-14 text-center font-bold">{s.weight} kg</span><button onClick={() => up({ weight: Math.min(200, s.weight + 1) })} className="h-8 w-8 rounded-full bg-white/10">+</button></div></Row>
          <Row label="Auslage" sub={s.stance === 's' ? 'Rechte Hand und rechter Fuss vorne' : 'Linke Hand und linker Fuss vorne'}>
            <div className="flex rounded-xl bg-white/10 p-0.5 text-sm">{[['o', 'Normal'], ['s', 'Links']].map(([k, l]) => <button key={k} onClick={() => up({ stance: k })} className={'rounded-lg px-3 py-1.5 font-bold ' + (s.stance === k ? 'bg-hot' : 'text-white/60')}>{l}</button>)}</div>
          </Row>
        </div>
        <Label>Training</Label>
        <div className="divide-y divide-white/5 rounded-2xl bg-card px-4">
          <Row label="Sprach-Coach" sub="Runden und Übungen ansagen"><Switch on={s.prefs.voice} onChange={v => pr({ voice: v })} /></Row>
          <Row label="Combos ansagen" sub="z. B. «Jab, Cross, Haken»"><Switch on={s.prefs.combos} onChange={v => pr({ combos: v })} /></Row>
          <Row label="Treffer-Sound"><Switch on={s.prefs.sfx} onChange={v => pr({ sfx: v })} /></Row>
          <div className="py-3"><div className="mb-2 flex justify-between"><span className="font-medium">Musik</span><span className="text-sm text-white/50">{Math.round(s.prefs.music * 100)}%</span></div><input type="range" min="0" max="1" step="0.05" value={s.prefs.music} onChange={e => pr({ music: +e.target.value })} className="w-full accent-[#e8410c]" /></div>
        </div>
        <Label>Daten</Label>
        <div className="space-y-2">
          <button onClick={exp} className="w-full rounded-2xl bg-card py-3.5 font-bold">Backup speichern</button>
          <button onClick={() => fileRef.current.click()} className="w-full rounded-2xl bg-card py-3.5 font-bold">Backup laden</button>
          <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={imp} />
          <button onClick={() => { if (confirm('Wirklich alle Trainings und Einstellungen löschen?')) { set(DEFAULT); toast('Zurückgesetzt'); } }} className="w-full rounded-2xl py-3 text-sm text-red-400">Alles zurücksetzen</button>
        </div>
        <p className="mt-6 text-center text-xs text-white/30">BoxBeat 3D · Musik und 3D-Grafik werden direkt auf dem Gerät erzeugt.</p>
      </div>
    </div>
  );
}

/* ================= App ================= */
const NAV = [['home', 'Start', I.home], ['learn', 'Lernen', I.learn], ['profile', 'Profil', I.user], ['settings', 'Einstellungen', I.gear]];
function App() {
  const [s, set] = useStore();
  const [tab, setTab] = useState('home'); const [stack, setStack] = useState([]); const [play, setPlay] = useState(null); const [msg, setMsg] = useState(null);
  const st = useMemo(() => stats(s), [s.log]);
  const toast = m => { setMsg(m); setTimeout(() => setMsg(null), 2200); };
  useEffect(() => { const t = setTimeout(() => renderImages(s.look), 600); return () => clearTimeout(t); }, [JSON.stringify(s.look)]);
  useEffect(() => { window.scrollTo(0, 0); }, [tab, stack.length]);
  const go = ({ tab: t, push }) => { if (t) { setTab(t); setStack([]); } if (push) setStack(x => [...x, push]); };
  const back = () => setStack(x => x.slice(0, -1));
  const top = stack[stack.length - 1];
  let page;
  if (top && top.type === 'program') page = <ProgramPage id={top.id} st={st} go={go} back={back} />;
  else if (top && top.type === 'workout') page = <WorkoutPage key={top.id} id={top.id} s={s} set={set} st={st} back={back} start={w => setPlay(w)} />;
  else if (tab === 'home') page = <Home s={s} st={st} go={go} />;
  else if (tab === 'learn') page = <Learn s={s} />;
  else if (tab === 'profile') page = <Profile s={s} st={st} />;
  else page = <Settings s={s} set={set} toast={toast} />;
  return (
    <div className="min-h-screen bg-bg text-white">
      {!play && page}
      {!play && !(top && top.type === 'workout') && (
        <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/5 bg-[#101010]/95 backdrop-blur" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
          <div className="flex">{NAV.map(([k, l, d]) => <button key={k} onClick={() => go({ tab: k })} className={'flex flex-1 flex-col items-center gap-0.5 pb-2 pt-2.5 text-[10px] font-bold ' + (tab === k && !top ? 'text-hot' : 'text-white/45')}><Ico d={d} />{l}</button>)}</div>
        </nav>
      )}
      {play && <Player w={play} s={s} set={set} onClose={() => setPlay(null)} />}
      {msg && <div className="fixed left-1/2 top-12 z-[90] -translate-x-1/2 rounded-full bg-white px-4 py-2 text-sm font-bold text-black shadow-xl">{msg}</div>}
    </div>
  );
}

class ErrorBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(e) { try { (window.__errs = window.__errs || []).push(String(e && e.stack || e)); } catch (x) { } }
  render() { if (this.state.err) return <div className="flex min-h-screen flex-col items-center justify-center bg-bg p-8 text-center text-white"><div className="text-5xl">🥊</div><div className="mt-3 text-2xl font-extrabold">Kurzer K.o.</div><p className="mt-2 text-sm text-white/60">Etwas ist schiefgelaufen. Deine Daten sind gespeichert.</p><button onClick={() => location.reload()} className="mt-5 rounded-2xl bg-hot px-6 py-3 font-bold">Neu laden</button></div>; return this.props.children; }
}
ReactDOM.createRoot(document.getElementById('root')).render(<ErrorBoundary><App /></ErrorBoundary>);
