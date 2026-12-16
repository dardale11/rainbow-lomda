// Generates solvable levels for games 1 and 2 and writes app/js/levels.js.
// Every level is verified with the same ray tracer the game uses.
import { trace, solved } from '../app/js/optics.js';
import { writeFileSync } from 'fs';

const W = 5, H = 7;
let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = arr => arr[Math.floor(rnd() * arr.length)];
const key = (x, y) => x + ',' + y;
const inB = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const OBST = ['rock', 'bricks', 'tree', 'cloud'];

// mirror state that turns dir a into dir b
function mirrorFor(a, b) {
  const slash = { '1,0': [0, -1], '-1,0': [0, 1], '0,1': [-1, 0], '0,-1': [1, 0] };
  const s = slash[a.join(',')];
  return s[0] === b[0] && s[1] === b[1] ? 0 : 2; // 0 = "/", 2 = "\\"
}

// Scramble a solution: each tap turns a mirror 45° (s -> s+1 mod 4). Path mirrors start 0-3 taps away,
// so some may already be right; the total must reach minTaps and at least one mirror needs 2+ taps.
function scramble(sol, nPath, minTaps) {
  for (let t = 0; t < 200; t++) {
    const taps = sol.map((_, i) => (i < nPath ? ri(0, 3) : 0));
    if (taps.reduce((a, b) => a + b, 0) < minTaps || !taps.some(x => x >= 2)) continue;
    return sol.map((s, i) => (i < nPath ? (s - taps[i] + 4) % 4 : ri(0, 3)));
  }
  return null;
}

function sunOnEdge() {
  const side = ri(0, 3);
  if (side === 0) return { x: ri(1, W - 1), y: 0, dir: [-1, 0] };
  if (side === 1) return { x: ri(0, W - 2), y: 0, dir: [1, 0] };
  if (side === 2) return { x: 0, y: ri(0, 2), dir: [0, 1] };
  return { x: W - 1, y: ri(0, 2), dir: [0, 1] };
}

function allStates(n) { const out = []; for (let m = 0; m < 4 ** n; m++) out.push([...Array(n)].map((_, i) => Math.floor(m / 4 ** i) % 4)); return out; }
const withState = (lv, st) => ({ ...lv, mirrors: lv.mirrors.map((m, i) => ({ ...m, s: st[i] })) });

// ---------- Game 1 ----------
function genG1({ nMirrors, nDecoys, nObst, minTaps }) {
  for (let tries = 0; tries < 20000; tries++) {
    const sun = sunOnEdge();
    const used = new Set([key(sun.x, sun.y)]);
    let x = sun.x, y = sun.y, d = sun.dir, ok = true;
    const mirrors = [];
    for (let m = 0; m <= nMirrors && ok; m++) {
      const steps = m === nMirrors ? ri(2, 3) : ri(1, 3);
      for (let s = 0; s < steps; s++) {
        x += d[0]; y += d[1];
        if (!inB(x, y) || used.has(key(x, y))) { ok = false; break; }
        used.add(key(x, y));
      }
      if (!ok) break;
      if (m < nMirrors) {
        const nd = pick(d[0] === 0 ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]]);
        mirrors.push({ x, y, s: mirrorFor(d, nd) });
        d = nd;
      }
    }
    if (!ok) continue;
    const target = { x, y, c: 'w' };
    const free = [];
    for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) if (!used.has(key(i, j))) free.push([i, j]);
    const take = () => { const k = Math.floor(rnd() * free.length); return free.splice(k, 1)[0]; };
    const decoys = [...Array(nDecoys)].map(() => { const [a, b] = take(); return { x: a, y: b, s: ri(0, 3), decoy: true }; });
    const obstacles = [...Array(nObst)].map(() => { const [a, b] = take(); return { x: a, y: b, k: pick(OBST) }; });
    const lv = { w: W, h: H, sun, mirrors: [...mirrors, ...decoys], obstacles, drops: [], targets: [target] };
    const sol = lv.mirrors.map(m => m.s);
    if (!solved(lv)) continue;
    const sols = allStates(lv.mirrors.length).filter(st => solved(withState(lv, st)));
    // path mirrors must be forced: every solution agrees on them
    if (!sols.every(st => st.slice(0, nMirrors).join() === sol.slice(0, nMirrors).join())) continue;
    const init = scramble(sol, nMirrors, minTaps);
    if (!init || solved(withState(lv, init))) continue;
    return { ...withState(lv, init), solution: sol };
  }
  throw new Error('g1 gen failed');
}

// ---------- Game 2 ----------
function distToSeg(p, a, b) {
  const vx = b[0] - a[0], vy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy);
}

function walk(nMirrors, lastSteps) {
  const sun = sunOnEdge();
  const used = new Set([key(sun.x, sun.y)]);
  let x = sun.x, y = sun.y, d = sun.dir;
  const mirrors = [];
  for (let m = 0; m <= nMirrors; m++) {
    const steps = m === nMirrors ? ri(...lastSteps) : ri(1, 3);
    for (let s = 0; s < steps; s++) {
      x += d[0]; y += d[1];
      if (!inB(x, y) || used.has(key(x, y))) return null;
      used.add(key(x, y));
    }
    if (m < nMirrors) {
      const nd = pick(d[0] === 0 ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]]);
      mirrors.push({ x, y, s: mirrorFor(d, nd), inDir: d, outDir: nd });
      d = nd;
    }
  }
  return { sun, used, mirrors, end: [x, y] };
}

function genG2({ nMirrors, nDrops, nObst, colors, minTaps }) {
  for (let tries = 0; tries < 200000; tries++) {
    const w = walk(nMirrors, [1, 4]);
    if (!w) continue;
    const { sun, used, mirrors } = w;
    const drops = [{ x: w.end[0], y: w.end[1], side: pick([1, -1]) }];
    if (nDrops > 1) {
      const m = pick(mirrors);
      const od = [-m.outDir[0], -m.outDir[1]];
      let x = m.x, y = m.y, ok = true;
      const steps = ri(1, 2);
      const tmp = [];
      for (let s = 0; s < steps; s++) { x += od[0]; y += od[1]; if (!inB(x, y) || used.has(key(x, y))) { ok = false; break; } tmp.push(key(x, y)); }
      if (!ok) continue;
      tmp.forEach(k => used.add(k));
      drops.push({ x, y, side: pick([1, -1]) });
    }
    const free = [];
    for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) if (!used.has(key(i, j))) free.push([i, j]);
    const obstacles = [];
    for (let k = 0; k < nObst && free.length; k++) { const [x, y] = free.splice(Math.floor(rnd() * free.length), 1)[0]; obstacles.push({ x, y, k: pick(OBST) }); used.add(key(x, y)); }
    const lv0 = { w: W, h: H, sun, mirrors: mirrors.map(m => ({ x: m.x, y: m.y, s: m.s })), obstacles, drops, targets: [] };
    const sol = lv0.mirrors.map(m => m.s);
    const res = trace(lv0);
    if (!res.dropsLit.includes(0)) continue;
    const cands = [];
    for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) {
      if (used.has(key(i, j))) continue;
      const p = [i + 0.5, j + 0.5];
      const byColor = {};
      let white = Infinity;
      for (const s of res.segs) {
        const dd = distToSeg(p, s.a, s.b);
        if (s.c === 'w') white = Math.min(white, dd);
        else byColor[s.c] = Math.min(byColor[s.c] ?? Infinity, dd);
      }
      if (white < 0.5) continue;
      const sorted = Object.entries(byColor).sort((a, b) => a[1] - b[1]);
      if (!sorted.length || sorted[0][1] > 0.15) continue;
      if (sorted[1] && sorted[1][1] < 0.22) continue;
      cands.push({ x: i, y: j, c: +sorted[0][0] });
    }
    const chosen = [];
    for (const want of colors) {
      const opts = cands.filter(c => (want === '*' ? !chosen.some(o => o.c === c.c) : c.c === want) && !chosen.includes(c));
      if (!opts.length) break;
      chosen.push(pick(opts));
    }
    if (chosen.length !== colors.length) continue;
    const lv = { ...lv0, targets: chosen };
    if (!solved(lv)) continue;
    const states = allStates(nMirrors);
    if (states.filter(st => solved(withState(lv, st))).length !== 1) continue;
    const init = scramble(sol, nMirrors, minTaps);
    if (!init || solved(withState(lv, init))) continue;
    return { ...withState(lv, init), solution: sol };
  }
  throw new Error('g2 gen failed ' + JSON.stringify(colors));
}

// Level 1 of game 1 is hand-made for the guided first time.
const g1 = [
  { w: W, h: H, sun: { x: 4, y: 1, dir: [-1, 0] }, mirrors: [{ x: 1, y: 1, s: 3 }], obstacles: [], drops: [], targets: [{ x: 1, y: 5, c: 'w' }], solution: [0], tutorial: true },
  genG1({ nMirrors: 2, nDecoys: 1, nObst: 1, minTaps: 3 }),
  genG1({ nMirrors: 3, nDecoys: 1, nObst: 2, minTaps: 4 }),
  genG1({ nMirrors: 4, nDecoys: 2, nObst: 3, minTaps: 5 }),
  genG1({ nMirrors: 5, nDecoys: 2, nObst: 3, minTaps: 7 }),
];
for (const lv of g1) if (solved(lv) || !solved(withState(lv, lv.solution))) throw new Error('g1 check');

const g2 = [
  genG2({ nMirrors: 1, nDrops: 1, nObst: 0, colors: [2], minTaps: 2 }),
  genG2({ nMirrors: 2, nDrops: 1, nObst: 1, colors: ['*'], minTaps: 3 }),
  genG2({ nMirrors: 3, nDrops: 1, nObst: 2, colors: ['*', '*'], minTaps: 4 }),
  genG2({ nMirrors: 3, nDrops: 2, nObst: 2, colors: ['*', '*'], minTaps: 5 }),
  genG2({ nMirrors: 4, nDrops: 2, nObst: 2, colors: ['*', '*', '*'], minTaps: 6 }),
];

writeFileSync(new URL('../app/js/levels.js', import.meta.url),
  '// Generated by tools/gen-levels.mjs. Do not edit by hand.\nexport const G1 = ' + JSON.stringify(g1) + ';\nexport const G2 = ' + JSON.stringify(g2) + ';\n');
const taps = lv => lv.mirrors.reduce((n, m, i) => n + (m.decoy ? 0 : (lv.solution[i] - m.s + 4) % 4), 0);
console.log('g1 taps', g1.map(taps), 'g2 taps', g2.map(taps));
console.log('g1', g1.map(l => l.mirrors.length), 'g2', g2.map(l => l.targets.map(t => t.c)));
