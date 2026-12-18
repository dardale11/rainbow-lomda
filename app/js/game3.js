// Game 3: an auto-running platformer in the rain. The sky is split into 7 horizontal color bands lined up with
// the floors. Drops fall from little rain clouds and change color as they pass each band, because the color a
// drop sends to the eye depends on its height, like in a real rainbow (high = red, low = violet). The game asks
// for one color at a time (violet → red); catch drops while they are that color, at that height, to fill it.
// ⬆ jumps a floor (hold to float at the top), ⬇ drops a floor. A hit knocks drops out of your net; catch them
// back within 2 seconds (no hearts, no game over). 3 gold coins hide in hard spots; finish = run up the rainbow.
import { COLORS, COLOR_NAMES } from './optics.js';
import { sfx, setMusicLayers } from './audio.js';
import { dropPath } from './board.js';
import { icon, iconAt } from './icons.js';

const NS = 'http://www.w3.org/2000/svg';
const VW = 10, VH = 17;
const FLOOR = [14, 11.8, 9.6, 7.4];          // feet height on floor 0 (ground) .. 3
// band i (0 = red) spans [BAND_TOP + i*BAND_H, +BAND_H]: standing on floor 0..3 puts the net in violet/blue/yellow/red
const BAND_TOP = 6.05, BAND_H = 1.1;
const bandCenter = c => BAND_TOP + (c + 0.5) * BAND_H;
const bandAt = y => { const i = Math.floor((y - BAND_TOP) / BAND_H); return i >= 0 && i < 7 ? i : -1; };
const RX = 7.5;
const JUMP_H = 2.7, T_UP = 0.4;
const V0 = (2 * JUMP_H) / T_UP, G_UP = V0 / T_UP, G_DOWN = G_UP * 1.6;
const COYOTE = 0.15, BUFFER = 0.2, FLOAT_G = 0.4, FLOAT_MAX = 0.35;
const ALL_ORDER = [6, 5, 4, 3, 2, 1, 0];      // the whole rainbow, built across the three levels
const HOME_FLOOR = [3, 2, 2, 1, 1, 0, 0];

const SPRITE_DIR = 'img/lep/';
const SPRITES = {
  run: [...Array(8)].map((_, i) => `${SPRITE_DIR}run${i}.png`),
  jump: SPRITE_DIR + 'jump.png', jump2: SPRITE_DIR + 'jump2.png', hurt: SPRITE_DIR + 'hurt.png',
  swing: [SPRITE_DIR + 'swing0.png', SPRITE_DIR + 'swing1.png'], dance: [SPRITE_DIR + 'dance0.png', SPRITE_DIR + 'dance1.png'],
};
Object.values(SPRITES).flat().forEach(src => { const i = new Image(); i.src = src; });

// One new idea per level (teach → develop → twist). knock: drops knocked out of the net per hit.
export const G3_LEVELS = [
  { colors: [6, 5, 4], per: 3, speed: 4.4, maxFloor: 2, hazardsFrom: 1, thorns: true, clouds: false, pits: false, toy: null, gusts: false, knock: 1, every: 2.4 },
  { colors: [3, 2], per: 4, speed: 5.0, maxFloor: 3, hazardsFrom: 0, thorns: true, clouds: true, pits: true, toy: 'spring', gusts: false, knock: 2, every: 2.1 },
  { colors: [1, 0], per: 4, speed: 5.6, maxFloor: 3, hazardsFrom: 0, thorns: true, clouds: true, pits: true, toy: 'mover', gusts: true, knock: 2, every: 1.9 },
];

// Hand-made chunks (distances run forward = leftward on screen). p: platforms [floor, from, to];
// s: storm clouds [floor, at]; t: thorns [floor, at]; h: pits [from, to]; sp: springs [floor, at];
// mv: moving cloud platforms [from, to, lowFloor, highFloor]. Every chunk starts and ends on the ground.
const CHUNKS = [
  { len: 11, p: [] },
  { len: 13, p: [[1, 3, 11]] },
  { len: 14, p: [[1, 2, 7.5], [2, 5.5, 12]] },
  { len: 14, p: [[1, 1.5, 6], [2, 4.5, 11]] },
  { len: 15, p: [[1, 1, 5], [2, 3.5, 9], [1, 9.5, 14]] },
  { len: 16, p: [[1, 1.5, 6], [2, 4.5, 9.5], [3, 8, 13]] },
  { len: 17, p: [[1, 1, 5], [2, 3.5, 8], [3, 6.5, 15]] },
  { len: 10, p: [], t: [[0, 5]] },
  { len: 13, p: [[1, 2, 6], [1, 8, 12]], t: [[0, 9.5]] },
  { len: 14, p: [[1, 3, 11]], t: [[0, 5.5], [0, 8]] },
  { len: 15, p: [[1, 2, 7], [2, 5, 13]], t: [[1, 6.5], [0, 9]] },
  { len: 14, p: [[1, 2, 12]], s: [[1, 8.5]] },
  { len: 13, p: [[1, 3, 10]], s: [[0, 6]] },
  { len: 16, p: [[1, 1.5, 5], [2, 4, 8], [3, 9.5, 14]], s: [[0, 11]] },
  { len: 14, p: [[1, 1.5, 6], [1, 8, 13]], h: [[6, 8]] },
  { len: 12, p: [], h: [[4, 5.8]], s: [[0, 9]] },
  { len: 16, p: [[1, 4, 9], [2, 7, 12]], h: [[9.5, 11.5]], t: [[2, 10]] },
  // toys: the first of each kind is a safe introduction, the next ones add a twist
  { len: 14, p: [[2, 6, 12]], sp: [[0, 4]], toy: 'spring', intro: true },
  { len: 15, p: [[3, 7, 13]], sp: [[1, 4.5]], toy: 'spring', pre: [[1, 1.5, 6]], h: [[8, 10]] },
  { len: 14, p: [], sp: [[0, 6]], h: [[7.5, 9.5]], toy: 'spring' },
  { len: 15, p: [[2, 10, 14]], mv: [[3, 7.5, 0, 2]], toy: 'mover', intro: true },
  { len: 16, p: [[1, 1, 4], [3, 10.5, 15]], mv: [[5, 9.5, 1, 3]], h: [[6, 9]], toy: 'mover' },
];

const el = (p, tag, attrs = {}, html) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (html != null) e.innerHTML = html;
  p.appendChild(e);
  return e;
};

/** cb: onSolved({stars, coins}), onTarget(color, first), onHazard(kind) */
export function mountGame3(host, miniHost, levelIdx, speedMul, cb = {}) {
  const L = G3_LEVELS[levelIdx];
  const ORDER = L.colors;                                   // this level's colors
  const before = new Set(G3_LEVELS.slice(0, levelIdx).flatMap(l => l.colors)); // finished in earlier levels
  host.innerHTML = '';
  const svg = el(host, 'svg', { viewBox: `0 0 ${VW} ${VH}`, class: 'g3 runner', preserveAspectRatio: 'xMidYMax meet' });

  // ---- scenery ----
  const bandRects = COLORS.map((c, i) => el(svg, 'rect', { x: -1, y: BAND_TOP + i * BAND_H, width: VW + 2, height: BAND_H, fill: c, opacity: 0.16, class: 'band' }));
  const sunG = el(svg, 'g');
  const SX = VW - 1.3, SY = 2.4;
  for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5; el(sunG, 'line', { x1: SX + Math.cos(a) * 1.0, y1: SY + Math.sin(a) * 1.0, x2: SX + Math.cos(a) * 1.35, y2: SY + Math.sin(a) * 1.35, stroke: '#ffc400', 'stroke-width': 0.14, 'stroke-linecap': 'round' }); }
  el(sunG, 'circle', { cx: SX, cy: SY, r: 0.82, fill: '#ffd93d', stroke: '#1f2a44', 'stroke-width': 0.07 });
  el(sunG, 'circle', { cx: SX - 0.28, cy: SY - 0.1, r: 0.09, fill: '#1f2a44' });
  el(sunG, 'circle', { cx: SX + 0.22, cy: SY - 0.1, r: 0.09, fill: '#1f2a44' });
  el(sunG, 'path', { d: `M${SX - 0.3} ${SY + 0.22} q0.27 0.25 0.54 0`, stroke: '#1f2a44', 'stroke-width': 0.07, fill: 'none', 'stroke-linecap': 'round' });
  const gRain = el(svg, 'g', { class: 'rainfx' });
  for (let k = 0; k < 16; k++) {
    const x = Math.random() * VW, y = 1 + Math.random() * 11;
    el(gRain, 'line', { x1: x, y1: y, x2: x - 0.12, y2: y + 0.45, style: `animation-delay:${(Math.random() * 1.2).toFixed(2)}s` });
  }
  el(svg, 'rect', { x: -1, y: FLOOR[0], width: VW + 2, height: VH - FLOOR[0] + 6, fill: '#6cc95a' });
  el(svg, 'rect', { x: -1, y: FLOOR[0], width: VW + 2, height: 0.14, fill: '#4fae45' });
  const gStripes = el(svg, 'g');
  for (let k = 0; k < 9; k++) el(gStripes, 'rect', { x: k * 1.6 - 1.6, y: FLOOR[0] + 0.45, width: 0.7, height: 0.12, rx: 0.06, fill: '#58b548' });

  const gWorld = el(svg, 'g');
  const gDrops = el(svg, 'g');
  const gEnd = el(svg, 'g');
  const gFx = el(svg, 'g');
  const warn = el(svg, 'g', { visibility: 'hidden', class: 'warn' });
  el(warn, 'circle', { cx: 0.55, cy: 0, r: 0.42, fill: '#1f2a44' });
  el(warn, 'text', { x: 0.55, y: 0.2, 'font-size': 0.6, 'text-anchor': 'middle', fill: '#ffd93d', 'font-weight': 800 }, '!');
  const gustFx = el(svg, 'g', { class: 'gust', opacity: 0 });
  for (let k = 0; k < 7; k++) el(gustFx, 'line', { x1: 0, y1: 1.5 + k * 1.8, x2: 1.6, y2: 1.5 + k * 1.8, stroke: '#fff', 'stroke-width': 0.08, 'stroke-linecap': 'round' });

  const K = 1.55 / (116 - 59.5);
  const shadow = el(svg, 'ellipse', { cx: RX, ry: 0.09, rx: 0.5, fill: '#000', opacity: 0.16 });
  const spriteWrap = el(svg, 'g');
  const sprite = el(spriteWrap, 'image', { width: 100 * K, height: 120 * K, href: SPRITES.run[0] });

  // ---- HUD: coins, the color being collected with a %, and the rainbow so far ----
  miniHost.innerHTML = '';
  const hud = document.createElement('div'); hud.className = 'g3hud';
  hud.innerHTML = `<div class="coins">${icon('coin')}<b>0</b>/3</div><div class="target"><span class="sw"></span><b></b><span class="pct"></span></div>`;
  miniHost.appendChild(hud);
  const mini = el(miniHost, 'svg', { viewBox: '0 0 100 54', class: 'mini lg' });
  const miniBase = [], miniArcs = COLORS.map((c, i) => {
    const r = 46 - i * 5.5;
    const d = `M${50 - r} 50 A${r} ${r} 0 0 1 ${50 + r} 50`;
    miniBase.push(el(mini, 'path', { d, stroke: '#ffffff', opacity: 0.5, 'stroke-width': 4.5, fill: 'none', pathLength: 1 }));
    return el(mini, 'path', { d, stroke: c, 'stroke-width': 4.5, fill: 'none', pathLength: 1, 'stroke-dasharray': '0 1', class: 'miniarc' });
  });
  const coinsEl = hud.querySelector('.coins b'), targetEl = hud.querySelector('.target');

  // ---- controls: the whole bottom third, right half = ⬆, left half = ⬇ (the circles are just the look) ----
  const bar = document.createElement('div'); bar.className = 'g3btns';
  const chev = d => `<svg viewBox="0 0 24 24"><path d="${d}" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  bar.innerHTML = `<button class="padbtn up" aria-label="קפוץ"><span class="pv">${chev('M5 15 L12 8 L19 15')}</span></button><button class="padbtn down" aria-label="רד"><span class="pv">${chev('M5 9 L12 16 L19 9')}</span></button>`;
  host.appendChild(bar);
  const ready = document.createElement('div'); ready.className = 'g3ready';
  host.appendChild(ready);
  const coachEl = document.createElement('div'); coachEl.className = 'g3coach';
  host.appendChild(coachEl);

  // ---- state ----
  let step = 0, fill = 0, coins = 0, hits = 0, combo = 0;
  const target = () => ORDER[step];
  const run = { y: FLOOR[0], vy: 0, ground: true, plat: null, coyote: 0, buffer: 0, dropThrough: 0, land: 0, take: 0, phase: 0, upHeld: false, floatT: 0, swing: 0, inv: 0 };
  let dist = 0, builtTo = 4, raf = 0, last = 0, alive = false, started = false, finished = false, waiting = true, ending = null;
  const plats = [], drops = [], storms = [], thorns = [], pits = [], pads = [], springs = [], coinsArr = [], dclouds = [], parts = [];
  let boost = 1, padT = 0, gustT = 0, gustWarn = 0, nextGust = 9 + Math.random() * 6, shake = 0, freezeT = 0, coach = null;
  let nextRandomDrop = 1.5, chunkNo = 0, pattern = 0, toyIntroDone = false;
  const coinChunks = new Set();
  while (coinChunks.size < 3) coinChunks.add(2 + Math.floor(Math.random() * 8));
  const seen = new Set(), hitKinds = new Set();
  const COACH_KEY = 'rainbow-coach-v1';
  const coached = new Set(JSON.parse(localStorage.getItem(COACH_KEY) || '[]'));

  function renderHUD() {
    const t = target();
    targetEl.querySelector('.sw').style.background = finished ? 'conic-gradient(#ff4d4d,#ffd93d,#4cd97b,#3fa9f5,#b061f0,#ff4d4d)' : COLORS[t];
    targetEl.querySelector('b').textContent = finished ? 'קשת!' : COLOR_NAMES[t];
    targetEl.querySelector('.pct').textContent = finished ? '100%' : `${Math.round((fill / L.per) * 100)}%`;
    ALL_ORDER.forEach(c => {
      const k = ORDER.indexOf(c);
      const done = before.has(c) || (k >= 0 && (k < step || finished));
      miniArcs[c].setAttribute('stroke-dasharray', done ? '1 1' : k === step ? `${fill / L.per} 1` : '0 1');
      miniBase[c].classList.toggle('now', k === step && !finished);
    });
    bandRects.forEach((r, c) => r.setAttribute('opacity', c === t && !finished ? 0.42 : 0.2));
    coinsEl.textContent = coins;
  }
  renderHUD();

  // ---- helpers to draw things ----
  function dangerBadge(g, x, y) {
    const b = el(el(g, 'g', { transform: `translate(${x} ${y})` }), 'g', { class: 'danger' });
    el(b, 'path', { d: 'M0 -0.42 L0.42 0.3 L-0.42 0.3Z', fill: '#e0245e', stroke: '#fff', 'stroke-width': 0.07, 'stroke-linejoin': 'round' });
    el(b, 'text', { x: 0, y: 0.22, 'font-size': 0.42, 'text-anchor': 'middle', fill: '#fff', 'font-weight': 800 }, '!');
  }
  function label(g, x, y, txt, color = '#1f9fb5') {
    const w = txt.length * 0.27 + 0.5;
    const lg = el(g, 'g', { class: 'hlabel' });
    el(lg, 'rect', { x: x - w / 2, y: y - 0.75, width: w, height: 0.75, rx: 0.3, fill: color });
    el(lg, 'path', { d: `M${x - 0.18} ${y - 0.01} l0.18 0.3 l0.18 -0.3Z`, fill: color });
    el(lg, 'text', { x, y: y - 0.23, 'font-size': 0.42, 'text-anchor': 'middle', fill: '#fff', 'font-weight': 800 }, txt);
  }
  function addPlatform(f, a, b, at, mv) {
    const g = el(gWorld, 'g');
    const inner = el(g, 'g');
    for (let x = a; x < b - 0.01; x += 1) {
      const w = Math.min(1, b - x);
      if (mv) el(inner, 'ellipse', { cx: -(x - a) - w / 2, cy: 0.15, rx: w * 0.62, ry: 0.32, fill: '#ffffff', stroke: '#b9c8dd', 'stroke-width': 0.05 });
      else {
        el(inner, 'rect', { x: -(x - a) - w, y: 0, width: w - 0.04, height: 0.5, rx: 0.08, fill: '#c48a55', stroke: '#1f2a44', 'stroke-width': 0.05 });
        el(inner, 'rect', { x: -(x - a) - w, y: -0.04, width: w - 0.04, height: 0.16, rx: 0.06, fill: '#7fd36b' });
      }
    }
    const p = { f, a: at + a, b: at + b, y: FLOOR[f], g, inner, mv };
    plats.push(p);
    return p;
  }

  // ---- level building: pattern easy → medium → hard → rest, platforms suited to the color being asked ----
  const hazardCount = ch => (ch.t || []).length + (ch.s || []).length + (ch.h || []).length;
  const hazardsOn = () => step >= L.hazardsFrom;
  function chunkOk(ch) {
    if (chunkNo < 2 && hazardCount(ch)) return false;           // safe start
    if (!hazardsOn() && hazardCount(ch)) return false;
    if ((ch.s || []).length && !L.clouds) return false;
    if ((ch.h || []).length && !L.pits) return false;
    if (ch.toy && ch.toy !== L.toy) return false;
    if (ch.toy && !ch.intro && !toyIntroDone) return false;     // teach first
    if (ch.intro && toyIntroDone) return false;
    return true;
  }
  function score(ch) {
    const f = Math.min(HOME_FLOOR[target()], L.maxFloor);
    const has = f === 0 || ch.p.some(p => p[0] === f) || (ch.pre || []).some(p => p[0] === f);
    const want = [0, 1, 2, 0][pattern % 4];                       // hazards wanted: easy, medium, hard, rest
    let s = (has ? 5 : 0) - Math.abs(hazardCount(ch) - want) * 2 + Math.random() * 2.5;
    if (ch.toy && chunkNo >= 2) s += ch.intro ? 8 : 2.5;          // bring the level's toy in early, then keep it around
    return s;
  }
  function addChunk() {
    const opts = CHUNKS.filter(chunkOk);
    const ranked = opts.map(c => [score(c), c]).sort((a, b) => b[0] - a[0]);
    const ch = ranked[Math.random() < 0.75 || ranked.length < 2 ? 0 : 1][1];
    if (ch.intro) toyIntroDone = true;
    pattern++;
    const at = builtTo;
    [...(ch.pre || []), ...ch.p].filter(p => p[0] <= L.maxFloor).forEach(([f, a, b]) => addPlatform(f, a, b, at));
    (ch.mv || []).forEach(([a, b, lo, hi]) => {
      const p = addPlatform(Math.min(hi, L.maxFloor), a, b, at, { lo: FLOOR[lo], hi: FLOOR[Math.min(hi, L.maxFloor)], ph: Math.random() * 6, period: 3.2 });
      if (!seen.has('mover')) { seen.add('mover'); label(p.inner, -(b - a) / 2, -0.4, 'ענן זז! עלו עליו', '#5b5bd6'); }
    });
    (ch.sp || []).forEach(([f, x]) => {
      if (f > L.maxFloor) return;
      const g = el(gWorld, 'g'); const gi = el(g, 'g', { class: 'spring' });
      const y = FLOOR[f];
      el(gi, 'path', { d: `M-0.4 ${y} l0.1 -0.12 l0.6 0 l-0.6 -0.12 l0.6 0 l-0.6 -0.12 l0.6 0 l0.1 -0.06`, stroke: '#6b7a90', 'stroke-width': 0.07, fill: 'none' });
      el(gi, 'rect', { x: -0.5, y: y - 0.55, width: 1, height: 0.2, rx: 0.1, fill: '#ff6b8a', stroke: '#c2185b', 'stroke-width': 0.06 });
      if (!seen.has('spring')) { seen.add('spring'); label(g, 0, y - 0.8, 'קפיץ! מקפיץ גבוה', '#ff6b8a'); }
      springs.push({ f, at: at + x, g, gi });
    });
    (ch.s || []).forEach(([f, x]) => {
      if (!L.clouds || f > L.maxFloor) return;
      const g = el(gWorld, 'g'); const gi = el(g, 'g', { class: 'storm' });
      const y = FLOOR[f] - 0.85;
      el(gi, 'path', { d: `M-0.4 ${y + 0.35} l-0.25 0.5 l0.3 -0.05 l-0.2 0.5 l0.5 -0.65 l-0.3 0.05 l0.2 -0.35Z`, fill: '#ffd93d', class: 'bolt' });
      el(gi, 'ellipse', { cx: 0, cy: y, rx: 0.8, ry: 0.55, fill: '#2b3346', stroke: '#11151f', 'stroke-width': 0.08 });
      el(gi, 'ellipse', { cx: 0.45, cy: y - 0.3, rx: 0.5, ry: 0.42, fill: '#353e54', stroke: '#11151f', 'stroke-width': 0.08 });
      el(gi, 'ellipse', { cx: -0.4, cy: y - 0.25, rx: 0.42, ry: 0.36, fill: '#353e54', stroke: '#11151f', 'stroke-width': 0.08 });
      el(gi, 'path', { d: `M-0.35 ${y - 0.08} l0.15 0.08 M0.15 ${y - 0.08} l-0.15 0.08`, stroke: '#ffd93d', 'stroke-width': 0.07, 'stroke-linecap': 'round' });
      el(gi, 'path', { d: `M-0.25 ${y + 0.22} q0.2 -0.14 0.4 0`, stroke: '#ffd93d', 'stroke-width': 0.06, fill: 'none', 'stroke-linecap': 'round' });
      dangerBadge(g, 0, y - 1.05);
      storms.push({ kind: 'cloud', f, at: at + x, y, g, done: false });
    });
    (ch.t || []).forEach(([f, x]) => {
      if (!L.thorns || f > L.maxFloor) return;
      const g = el(gWorld, 'g'); const gi = el(g, 'g', { class: 'thorn' });
      const y = FLOOR[f];
      el(gi, 'path', { d: `M-0.7 ${y} L-0.6 ${y - 0.6} L-0.4 ${y - 0.3} L-0.2 ${y - 0.9} L0 ${y - 0.35} L0.2 ${y - 0.95} L0.4 ${y - 0.3} L0.6 ${y - 0.65} L0.7 ${y}Z`, fill: '#3a2346', stroke: '#e0245e', 'stroke-width': 0.09, 'stroke-linejoin': 'round' });
      el(gi, 'circle', { cx: -0.15, cy: y - 0.28, r: 0.09, fill: '#ffd93d' }); el(gi, 'circle', { cx: 0.15, cy: y - 0.28, r: 0.09, fill: '#ffd93d' });
      dangerBadge(g, 0, y - 1.45);
      thorns.push({ kind: 'thorn', f, at: at + x, g, done: false });
    });
    (ch.h || []).forEach(([a, b]) => {
      if (!L.pits) return;
      const g = el(gWorld, 'g');
      el(g, 'rect', { x: -(b - a), y: FLOOR[0] - 0.02, width: b - a, height: 2.6, fill: '#1d3557' });
      el(g, 'rect', { x: -(b - a), y: FLOOR[0] + 0.25, width: b - a, height: 0.12, fill: '#3fa9f5', opacity: 0.6, class: 'pitwave' });
      dangerBadge(g, -(b - a) / 2, FLOOR[0] - 0.75);
      pits.push({ kind: 'pit', a: at + a, b: at + b, at: at + a, g });
    });
    // rain clouds that will drop a row of drops through the color being asked for, over a suitable floor
    const f = Math.min(HOME_FLOOR[target()], L.maxFloor);
    const spots = f === 0 ? [[2, ch.len - 3]] : [...(ch.pre || []), ...ch.p].filter(p => p[0] === f).map(p => [p[1] + 0.5, p[2] - 2.5]);
    const nClouds = ch.len >= 14 ? 2 : 1;
    for (let k = 0; k < nClouds; k++) {
      const sp = spots.length ? spots[k % spots.length] : [2, ch.len - 3];
      if (sp[1] <= sp[0]) continue;
      addDropCloud(at + sp[0] + Math.random() * (sp[1] - sp[0]) + k * 3);
    }
    // a gold coin in a hard spot
    if (coinChunks.has(chunkNo)) {
      const top = [...(ch.pre || []), ...ch.p].filter(p => p[0] <= L.maxFloor).sort((a, b) => b[0] - a[0])[0];
      const pit = (ch.h || [])[0];
      let x, y;
      if (pit && L.pits) { x = (pit[0] + pit[1]) / 2; y = FLOOR[0] - 0.8 - 1.7; }
      else if (top) { x = (top[1] + top[2]) / 2; y = FLOOR[top[0]] - 0.8 - 2.3; }
      else { x = ch.len / 2; y = FLOOR[0] - 0.8 - 2.3; }
      const g = el(gWorld, 'g'); const gi = el(g, 'g', { class: 'coin' });
      el(gi, 'circle', { cx: 0, cy: y, r: 0.36, fill: '#ffd24a', stroke: '#b8860b', 'stroke-width': 0.08 });
      el(gi, 'text', { x: 0, y: y + 0.15, 'font-size': 0.42, 'text-anchor': 'middle', fill: '#b8860b', 'font-weight': 800 }, '☘');
      coinsArr.push({ at: at + x, y, g, done: false });
    }
    chunkNo++;
    builtTo += ch.len;
  }

  function addDropCloud(atX) {
    const g = el(gWorld, 'g'); const gi = el(g, 'g', { class: 'dcloud' });
    const y = 4.3;
    el(gi, 'ellipse', { cx: 0, cy: y, rx: 1.0, ry: 0.45, fill: '#ffffff', stroke: '#c9d6e8', 'stroke-width': 0.06 });
    el(gi, 'ellipse', { cx: -0.35, cy: y - 0.32, rx: 0.5, ry: 0.4, fill: '#ffffff' });
    el(gi, 'ellipse', { cx: 0.35, cy: y - 0.25, rx: 0.42, ry: 0.34, fill: '#ffffff' });
    el(gi, 'circle', { cx: -0.22, cy: y - 0.02, r: 0.07, fill: '#1f2a44' }); el(gi, 'circle', { cx: 0.22, cy: y - 0.02, r: 0.07, fill: '#1f2a44' });
    el(gi, 'path', { d: `M-0.15 ${y + 0.14} q0.15 0.12 0.3 0`, stroke: '#1f2a44', 'stroke-width': 0.06, fill: 'none', 'stroke-linecap': 'round' });
    dclouds.push({ at: atX, y, g, n: 3 + Math.floor(Math.random() * 3), released: false, caught: 0, gone: 0, bonus: false });
  }
  while (builtTo < 30) addChunk();

  const screenX = d => RX - (d - dist);
  function spawnDrop(at, y0, color, cloud) {
    const g = el(gDrops, 'g', { class: 'fdrop' });
    const glow = el(g, 'circle', { cx: 0, cy: 0, r: 0.5, fill: '#fff', opacity: 0 });
    const body = el(g, 'path', { d: dropPath(0, 0, 0.88), fill: '#e6f5ff', stroke: '#fff', 'stroke-width': 0.08 });
    const d = { at, y: y0, vy: 0, g, glow, body, band: -2, cloud, fixed: color };
    drops.push(d);
    return d;
  }
  function releaseCloud(c, v) {
    c.released = true;
    const tgt = target();
    for (let k = 0; k < c.n; k++) {
      const at = c.at + (k - (c.n - 1) / 2) * 0.75;
      const T = (at - dist) / Math.max(1, v);
      if (T < 0.6) { c.gone++; continue; }
      const ty = bandCenter(tgt) + (k % 2 ? 0.15 : -0.15);
      const d = spawnDrop(at, c.y + 0.3, -1, c);
      d.vy = Math.max(0.6, (ty - d.y) / T);
    }
  }
  function randomDrop(v) {
    const ahead = 5.5 + Math.random() * 4;
    const T = ahead / Math.max(1, v);
    const aim = Math.floor(Math.random() * 7);
    const d = spawnDrop(dist + ahead, 4.4 + Math.random() * 0.6, -1, null);
    d.vy = Math.max(0.8, (bandCenter(aim) - d.y) / T);
  }

  // ---- particles (sparks, dust) ----
  function burst(x, y, color, n = 8, speed = 3) {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + Math.random() * 0.4;
      const e = el(gFx, 'circle', { cx: x, cy: y, r: 0.09 + Math.random() * 0.06, fill: color });
      parts.push({ e, x, y, vx: Math.cos(a) * speed * (0.6 + Math.random() * 0.6), vy: Math.sin(a) * speed * (0.6 + Math.random() * 0.6) - 1, life: 0.5 });
    }
  }
  function dust(x, y) {
    for (let k = 0; k < 4; k++) {
      const e = el(gFx, 'circle', { cx: x, cy: y, r: 0.12, fill: '#ffffff', opacity: 0.8 });
      parts.push({ e, x, y, vx: (k < 2 ? -1 : 1) * (0.8 + Math.random()), vy: -0.6 - Math.random() * 0.5, life: 0.35, grow: true });
    }
  }
  function flyToMeter(x, y, color) {
    const ctm = svg.getScreenCTM(), r = host.getBoundingClientRect();
    const px = ctm.a * x + ctm.e - r.left, py = ctm.d * y + ctm.f - r.top;
    const t = targetEl.getBoundingClientRect();
    const f = document.createElement('div'); f.className = 'flyd'; f.style.background = color;
    f.style.left = px + 'px'; f.style.top = py + 'px';
    host.appendChild(f);
    requestAnimationFrame(() => requestAnimationFrame(() => { f.style.left = (t.left + t.width * 0.25 - r.left) + 'px'; f.style.top = (t.top + t.height / 2 - r.top) + 'px'; f.style.transform = 'scale(.5)'; }));
    setTimeout(() => { f.remove(); targetEl.classList.remove('pop'); void targetEl.offsetWidth; targetEl.classList.add('pop'); }, 420);
  }
  function sunSays(txt) {
    const g = el(gFx, 'g', { class: 'hitbub' });
    el(g, 'rect', { x: VW - 5.2, y: 2.0, width: 2.6, height: 0.8, rx: 0.3, fill: '#fff', stroke: '#ffb703', 'stroke-width': 0.07 });
    el(g, 'text', { x: VW - 3.9, y: 2.55, 'font-size': 0.48, 'text-anchor': 'middle', 'font-weight': 800, fill: '#e07a1f' }, txt);
    setTimeout(() => g.remove(), 1100);
  }

  const floorUnder = () => {
    let best = FLOOR[0], bp = null;
    for (const p of plats) if (dist >= p.a - 0.3 && dist <= p.b + 0.3 && p.y >= run.y - 0.001 && p.y < best) { best = p.y; bp = p; }
    return [best, bp];
  };

  // ---- coach: stop just before the first hazard of each kind and wait for the right button ----
  const COACH = {
    thorn: { name: 'קוצים', what: 'נגיעה בהם מפילה טיפה מהרשת', todo: 'לחצו ⬆ כדי לקפוץ מעליהם', keys: ['up'] },
    cloud: { name: 'ענן סערה', what: 'נגיעה בו מפילה טיפה מהרשת', todo: 'לחצו ⬆ או ⬇ כדי לעקוף אותו', keys: ['up', 'down'] },
    pit: { name: 'בור מים', what: 'נפילה לתוכו מפילה טיפה מהרשת', todo: 'לחצו ⬆ כדי לקפוץ מעליו', keys: ['up'] },
  };
  function startCoach(obj, kind) {
    coach = { obj, kind };
    obj.safe = true;
    const c = COACH[kind];
    let keys = c.keys, todo = c.todo;
    if (kind === 'cloud' && run.y >= FLOOR[0] - 0.01) { keys = ['up']; todo = 'לחצו ⬆ כדי לקפוץ מעליו'; }
    coach.keys = keys;
    const ctm = svg.getScreenCTM(), r = host.getBoundingClientRect();
    const hx = screenX(obj.at) - (kind === 'pit' ? (obj.b - obj.a) / 2 : 0);
    const hy = kind === 'pit' ? FLOOR[0] : kind === 'cloud' ? obj.y : FLOOR[obj.f] - 0.4;
    coachEl.style.setProperty('--cx', (ctm.a * hx + ctm.e - r.left) + 'px'); coachEl.style.setProperty('--cy', (ctm.d * hy + ctm.f - r.top) + 'px');
    coachEl.innerHTML = `<div class="ccard"><div class="cwarn">⚠</div><div><b>${c.name}!</b> ${c.what}.<br>${todo}</div></div>`;
    coachEl.classList.add('open');
    keys.forEach(k => bar.querySelector('.' + k).classList.add('coach'));
  }
  function endCoach(keyUsed) {
    if (!coach || !coach.keys.includes(keyUsed)) return false;
    coached.add(coach.kind); localStorage.setItem(COACH_KEY, JSON.stringify([...coached]));
    coach = null;
    coachEl.classList.remove('open');
    bar.querySelectorAll('.padbtn').forEach(b => b.classList.remove('coach'));
    return true;
  }

  // ---- input ----
  const active = () => started && !waiting && !finished;
  function pressUp() {
    if (!active()) return;
    if (coach && !endCoach('up')) return;
    run.buffer = BUFFER; run.upHeld = true; bar.querySelector('.up').classList.add('on');
  }
  function pressDown() {
    if (!active()) return;
    if (coach && !endCoach('down')) return;
    bar.querySelector('.down').classList.add('on');
    if (run.ground && run.y < FLOOR[0] - 0.01) { run.dropThrough = 0.22; run.ground = false; run.plat = null; run.vy = 2; sfx.slide(); }
  }
  const release = () => { run.upHeld = false; bar.querySelectorAll('.padbtn').forEach(b => b.classList.remove('on')); };
  bar.querySelector('.up').addEventListener('pointerdown', e => { e.preventDefault(); pressUp(); if (navigator.vibrate) navigator.vibrate(8); });
  bar.querySelector('.down').addEventListener('pointerdown', e => { e.preventDefault(); pressDown(); if (navigator.vibrate) navigator.vibrate(8); });
  window.addEventListener('pointerup', release); window.addEventListener('pointercancel', release);
  const key = e => {
    if (e.type === 'keyup') { if (e.key === 'ArrowUp' || e.key === ' ') release(); else bar.querySelector('.down').classList.remove('on'); return; }
    if (e.repeat) return;
    if (e.key === 'ArrowUp' || e.key === ' ') { e.preventDefault(); if (waiting) go(); else pressUp(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); pressDown(); }
  };
  window.addEventListener('keydown', key); window.addEventListener('keyup', key);

  // ---- ready card ----
  function hazIcons() {
    const ico = (inner, lbl) => `<span class="hz"><svg viewBox="-1 -1.2 2 1.4">${inner}</svg>${lbl}</span>`;
    let h = ico('<path d="M-0.7 0 L-0.6 -0.6 L-0.4 -0.3 L-0.2 -0.9 L0 -0.35 L0.2 -0.95 L0.4 -0.3 L0.6 -0.65 L0.7 0Z" fill="#3a2346" stroke="#e0245e" stroke-width=".09"/>', 'קוצים');
    if (L.clouds) h += ico('<ellipse cx="0" cy="-0.45" rx="0.8" ry="0.5" fill="#2b3346"/><path d="M-0.1 -0.1 l-0.2 0.35 l0.25 -0.05 l-0.15 0.35" stroke="#ffd93d" stroke-width=".1" fill="none"/>', 'ענן סערה');
    if (L.pits) h += ico('<rect x="-0.8" y="-0.5" width="1.6" height="0.7" fill="#1d3557"/><rect x="-0.8" y="-0.3" width="1.6" height="0.1" fill="#3fa9f5"/>', 'בור מים');
    return h;
  }
  function showReady() {
    waiting = true; alive = false; cancelAnimationFrame(raf);
    const t = target();
    const toy = L.toy === 'spring' ? '<p class="new">חדש: <b>קפיץ</b> שמקפיץ שתי קומות!</p>' : L.toy === 'mover' ? '<p class="new">חדש: <b>ענן זז</b> שעולה ויורד!</p>' : '';
    ready.innerHTML = `<div class="card"><div class="rtitle">שלב ${levelIdx + 1}</div>
      <p>הטיפות מחליפות צבע לפי הגובה. בשלב הזה אוספים: ${ORDER.map(c => `<b style="color:${COLORS[c]}">${COLOR_NAMES[c]}</b>`).join(', ')}. מתחילים ב${COLOR_NAMES[t]}.</p>
      ${toy}
      <div class="rkeys"><span class="k">⬆ קפיצה (החזיקו לריחוף)</span><span class="k">⬇ ירידה</span></div>
      <div class="rhaz"><span>⚠ מפילים טיפה מהרשת:</span>${hazIcons()}</div>
      <p class="small">${icon('coin')} יש 3 מטבעות זהב מוחבאים במקומות קשים</p>
      <button class="big wide"><span>יוצאים לדרך</span>${icon('play')}</button></div>`;
    ready.classList.add('open');
    ready.querySelector('button').addEventListener('pointerdown', e => { e.preventDefault(); go(); }, { once: true });
  }
  function go() {
    if (!waiting) return;
    waiting = false; ready.classList.remove('open');
    sfx.tap();
    if (!started) { started = true; cb.onTarget && cb.onTarget(target(), true); }
    alive = true; raf = requestAnimationFrame(t => { last = t; frame(t); });
  }

  // ---- hits: knock drops out of the net; they hover ahead for 2 s to catch back ----
  function hurt(obj) {
    if (run.inv > 0 || finished) return;
    hits++; combo = 0;
    run.inv = 1.3; shake = 0.25;
    sfx.bonk();
    host.classList.remove('ouch'); void host.offsetWidth; host.classList.add('ouch');
    if (obj && obj.g) obj.g.classList.add('hit');
    const kind = obj ? obj.kind : 'thorn';
    const first = !hitKinds.has(kind); hitKinds.add(kind);
    freezeT = first ? 1.2 : 0.45;
    const lose = Math.min(fill, L.knock);
    fill -= lose; renderHUD();
    for (let k = 0; k < lose; k++) {
      const d = spawnDrop(dist + 1.6 + k * 1.1, run.y - 1.6, target(), null);
      d.lost = 2.0; d.hover = run.y - 0.8; d.vy = -3;
    }
    const msg = { thorn: 'אוי, קוצים!', cloud: 'אוי, ענן סערה!', pit: 'אוי, נפלת לבור!' }[kind] || 'אוי!';
    const tip = lose ? 'טיפה נפלה מהרשת, תפסו אותה מהר!' : ({ thorn: 'קפצו מעליהם ⬆', cloud: 'עלו או רדו קומה', pit: 'קפצו מעליו ⬆' }[kind] || '');
    const bx = Math.max(3.2, Math.min(VW - 3.2, RX - 1)), by = run.y - 3.4;
    const bub = el(gFx, 'g', { class: 'hitbub' });
    el(bub, 'rect', { x: bx - 3.1, y: by - 0.78, width: 6.2, height: 1.55, rx: 0.35, fill: '#fff', stroke: '#e0245e', 'stroke-width': 0.09 });
    el(bub, 'text', { x: bx, y: by - 0.12, 'font-size': 0.5, 'text-anchor': 'middle', 'font-weight': 800, fill: '#e0245e' }, msg);
    el(bub, 'text', { x: bx, y: by + 0.5, 'font-size': 0.37, 'text-anchor': 'middle', 'font-weight': 700, fill: '#1f2a44' }, tip);
    setTimeout(() => bub.remove(), first ? 1700 : 1100);
  }

  // ---- catching ----
  function colorDone() {
    step++; fill = 0; combo = 0;
    freezeT = 0.15;
    setMusicLayers(before.size + step);
    if (step >= ORDER.length) { renderHUD(); startEnding(); return; }
    sfx.combo();
    cb.onTarget && cb.onTarget(target(), false);
    // a calm stretch to breathe: clear dangers just ahead, and send a cloud of the new color
    for (const arr of [storms, thorns]) for (const h of arr) if (!h.done && h.at - dist > 0 && h.at - dist < 14) { h.done = true; h.g.classList.add('poof'); }
    for (const p of pits) if (p.a - dist > 0 && p.a - dist < 14) { p.safe = true; p.g.classList.add('poof'); }
    addDropCloud(dist + 9);
    drops.forEach(o => { if (o.lost === undefined) o.band = -2; });
    renderHUD();
  }
  function caughtDrop(d, x) {
    d.g.remove();
    const col = d.band >= 0 ? COLORS[d.band] : '#ffffff';
    run.swing = 0.22;
    if (d.band === target()) {
      burst(x, d.y, col, 9, 3.2);
      flyToMeter(x, d.y, col);
      combo++;
      fill++;
      sfx.ding(d.band, combo);
      if (d.cloud) d.cloud.caught++;
      if (combo > 0 && combo % 5 === 0) sunSays(`רצף ${combo}!`);
      if (fill >= L.per) { colorDone(); return; }
      renderHUD();
    } else {
      burst(x, d.y, col, 4, 1.5);
      sfx.pop();
      if (d.cloud) d.cloud.gone++;
    }
  }
  function cloudDone(c) {
    // every drop from one cloud caught: bonus drop + a speed pad as a reward
    if (c.bonus || c.caught < c.n || finished) return;
    c.bonus = true;
    sunSays('וואו! ×2');
    sfx.combo();
    if (fill < L.per) { fill++; renderHUD(); if (fill >= L.per) colorDone(); }
    const g = el(gWorld, 'g', { class: 'wind' });
    const f = FLOOR.findIndex(y => Math.abs(y - run.y) < 0.01);
    const fy = f >= 0 ? FLOOR[f] : FLOOR[0];
    el(g, 'rect', { x: -3, y: fy - 0.12, width: 3, height: 0.12, rx: 0.06, fill: '#7ff0ff', opacity: 0.85 });
    for (let x = 0; x < 3; x += 0.8) el(g, 'path', { d: `M${-x - 0.45} ${fy - 0.3} l0.3 -0.22 l0 0.12 l0.25 0 l0 0.2 l-0.25 0 l0 0.12Z`, fill: '#ffffff', stroke: '#1f9fb5', 'stroke-width': 0.04 });
    pads.push({ a: dist + 3, b: dist + 6, y: fy, g });
  }

  // ---- finish: the rainbow builds in front of you and you run up it to the pot of gold ----
  function startEnding() {
    finished = true;
    drops.forEach(d => d.g.remove()); drops.length = 0;
    for (const arr of [storms, thorns, pits]) arr.forEach(h => h.g.classList.add('poof'));
    const cx = 4.1, R = 3.4, base = FLOOR[0];
    const have = c => before.has(c) || ORDER.includes(c);
    const arcs = [];
    COLORS.forEach((c, i) => {
      const r = R + 0.3 - i * 0.18;
      const d = `M${cx + r} ${base} A${r} ${r} 0 0 0 ${cx - r} ${base}`;
      if (have(c)) arcs.push(el(gEnd, 'path', { d, stroke: c, 'stroke-width': 0.2, fill: 'none', pathLength: 1, 'stroke-dasharray': '0 1', class: 'endarc' }));
      else el(gEnd, 'path', { d, stroke: '#ffffff', 'stroke-width': 0.14, fill: 'none', opacity: 0.55, 'stroke-dasharray': '0.12 0.12' });
    });
    const missing = COLORS.filter((c, i) => !have(i)).length;
    const pot = el(gEnd, 'g', { class: 'pot', opacity: 0 });
    el(pot, 'ellipse', { cx: cx - R, cy: base - 0.35, rx: 0.65, ry: 0.5, fill: '#2b2b2b' });
    el(pot, 'rect', { x: cx - R - 0.7, y: base - 0.85, width: 1.4, height: 0.2, rx: 0.1, fill: '#3a3a3a' });
    el(pot, 'ellipse', { cx: cx - R, cy: base - 0.85, rx: 0.6, ry: 0.18, fill: '#ffd24a' });
    requestAnimationFrame(() => arcs.forEach((a, i) => { a.style.transition = `stroke-dasharray 1s ${i * 0.08}s ease-out`; a.setAttribute('stroke-dasharray', '1 1'); }));
    setTimeout(() => pot.setAttribute('opacity', 1), 600);
    sfx.win();
    ending = { t: 0, cx, R, base, y0: run.y };
  }
  function endFrame(dt) {
    ending.t += dt;
    const { cx, R, base } = ending;
    const T0 = 1.1, T1 = 3.6;
    let x = RX, y = FLOOR[0], src = SPRITES.run[Math.floor(ending.t * 12) % 8];
    if (ending.t < T0) {
      const k = ending.t / T0;
      x = RX - (RX - (cx + R)) * k;
      y = ending.y0 + (FLOOR[0] - ending.y0) * Math.min(1, k * 2);
    } else if (ending.t < T1) {
      const a = ((ending.t - T0) / (T1 - T0)) * Math.PI;
      x = cx + R * Math.cos(a); y = base - R * Math.sin(a) - 0.15;
    } else { x = cx - R + 0.9; y = base; src = SPRITES.dance[Math.floor(ending.t * 4) % 2]; }
    if (sprite.getAttribute('href') !== src) sprite.setAttribute('href', src);
    sprite.setAttribute('x', x - 52 * K); sprite.setAttribute('y', y - 116 * K);
    spriteWrap.setAttribute('transform', '');
    shadow.setAttribute('opacity', 0);
    if (ending.t >= T1 && !ending.coinsShown) {
      ending.coinsShown = true;
      for (let k = 0; k < coins; k++) setTimeout(() => {
        const c = el(gFx, 'g', { class: 'coinfall' }, iconAt('coin', cx - R, base - 3, 0.7));
        sfx.coin(); setTimeout(() => c.remove(), 700);
      }, 250 + k * 380);
      setTimeout(showStars, 600 + coins * 380);
    }
  }
  function showStars() {
    const stars = 1 + (coins >= 3 ? 1 : 0) + (hits <= 2 ? 1 : 0);
    const left = 7 - before.size - ORDER.length;
    ready.innerHTML = `<div class="card"><div class="rtitle">${left ? `עוד ${left} צבעים לקשת שלמה!` : 'הקשת מלאה!'}</div>
      <div class="stars">${[0, 1, 2].map(k => `<span class="${k < stars ? 'on' : ''}" style="animation-delay:${k * 0.25}s">${icon('star')}</span>`).join('')}</div>
      <div class="why"><span class="ok">סיימתם את השלב</span><span class="${coins >= 3 ? 'ok' : ''}">3 מטבעות (${coins}/3)</span><span class="${hits <= 2 ? 'ok' : ''}">עד 2 פגיעות (${hits})</span></div>
      <button class="big wide"><span>הבא</span>${icon('play')}</button></div>`;
    ready.classList.add('open');
    ready.querySelector('button').addEventListener('pointerdown', e => { e.preventDefault(); cb.onSolved && cb.onSolved({ stars, coins }); }, { once: true });
  }

  // ---- main loop ----
  function frame(t) {
    if (!alive) return;
    let dt = Math.min(0.04, (t - last) / 1000 || 0);
    last = t;
    if (ending) { endFrame(dt); updateParts(dt); raf = requestAnimationFrame(frame); return; }
    if (freezeT > 0) { freezeT -= dt; dt = 0; }
    if (coach) dt = 0;

    let want = 1;
    if (pads.some(w => dist >= w.a && dist <= w.b && Math.abs(w.y - run.y) < 0.3)) { if (padT <= 0) sfx.combo(); padT = 2.5; }
    if (padT > 0) { padT -= dt; want = 1.6; }
    if (L.gusts) {
      nextGust -= dt;
      if (nextGust <= 1 && nextGust > 0) gustWarn = 1;
      if (nextGust <= 0 && gustT <= 0) {
        const soon = [...storms, ...thorns].some(c => !c.done && c.at - dist > 0 && c.at - dist < 9);
        if (soon) nextGust = 1.5; else { gustT = 2; gustWarn = 0; sfx.slide(); }
      }
      if (gustT > 0) { gustT -= dt; want = Math.max(want, 1.4); if (gustT <= 0) nextGust = 8 + Math.random() * 6; }
    }
    boost += (want - boost) * Math.min(1, dt * 4);
    gustFx.setAttribute('opacity', gustT > 0 || padT > 0 ? 0.8 : gustWarn ? 0.35 + 0.3 * Math.sin(t / 60) : 0);
    gustFx.setAttribute('transform', `translate(${(t / 6) % 3} 0)`);

    const v = L.speed * speedMul * boost;
    dist += v * dt;
    if (builtTo - dist < 22) addChunk();
    nextRandomDrop -= dt;
    if (nextRandomDrop <= 0) { randomDrop(v); nextRandomDrop = L.every * (0.7 + Math.random() * 0.6); }

    // moving cloud platforms
    for (const p of plats) if (p.mv && dt > 0) {
      p.mv.ph += (dt * 2 * Math.PI) / p.mv.period;
      p.y = p.mv.lo + (p.mv.hi - p.mv.lo) * (Math.sin(p.mv.ph) + 1) / 2;
    }

    // vertical physics
    run.buffer -= dt; run.coyote -= dt; run.dropThrough -= dt; run.land -= dt; run.take -= dt; run.swing -= dt;
    if (run.inv > 0) run.inv -= dt;
    if (run.ground) {
      run.coyote = COYOTE;
      if (run.plat && run.plat.mv && dist >= run.plat.a - 0.3 && dist <= run.plat.b + 0.3) run.y = run.plat.y; // ride the cloud
      const [fu] = floorUnder();
      if (fu > run.y + 0.01) { run.ground = false; run.plat = null; run.vy = 0; }
    }
    // springs launch you two floors up
    for (const s of springs) {
      if (s.used > 0) s.used -= dt;
      if (run.ground && !(s.used > 0) && Math.abs(run.y - FLOOR[s.f]) < 0.05 && Math.abs(s.at - dist) < 0.5) {
        s.used = 0.6; run.vy = -V0 * 1.38; run.ground = false; run.plat = null; run.take = 0.12; run.floatT = 0;
        s.gi.classList.remove('boing'); void s.gi.getBBox(); s.gi.classList.add('boing'); sfx.spring();
      }
    }
    if (run.buffer > 0 && (run.ground || run.coyote > 0)) {
      run.vy = -V0; run.ground = false; run.plat = null; run.coyote = 0; run.buffer = 0; run.take = 0.1; run.floatT = 0;
      dust(RX, run.y); sfx.rotate();
    }
    if (!run.ground) {
      let g = run.vy < 0 ? G_UP : G_DOWN;
      // hold ⬆ to float near the top of the jump
      if (run.upHeld && Math.abs(run.vy) < 3.2 && run.floatT < FLOAT_MAX) { g *= FLOAT_G; run.floatT += dt; }
      run.vy += g * dt;
      const prev = run.y;
      run.y += run.vy * dt;
      if (run.vy > 0) {
        let land = null, lp = null;
        for (const p of plats) {
          if (dist >= p.a - 0.3 && dist <= p.b + 0.3 && prev <= p.y + 0.05 && run.y >= p.y && run.dropThrough <= 0 && (land === null || p.y < land)) { land = p.y; lp = p; }
        }
        if (run.y >= FLOOR[0] && (land === null || FLOOR[0] < land)) { land = FLOOR[0]; lp = null; }
        if (land !== null) { run.y = land; run.vy = 0; run.ground = true; run.plat = lp; run.land = 0.1; dust(RX, land); }
      }
    }
    if (shake > 0) shake -= dt;

    // world objects
    for (const p of plats) p.g.setAttribute('transform', `translate(${screenX(p.a)} ${p.y})`);
    for (const w of pads) w.g.setAttribute('transform', `translate(${screenX(w.a)} 0)`);
    for (const s of springs) s.g.setAttribute('transform', `translate(${screenX(s.at)} 0)`);
    for (const c of dclouds) {
      const x = screenX(c.at);
      c.g.setAttribute('transform', `translate(${x} 0)`);
      if (!c.released && x > 0.4) releaseCloud(c, v);
      if (c.released && c.caught + c.gone >= c.n) cloudDone(c);
    }
    const tgt = target();
    const body = run.y - 0.8;
    for (let k = drops.length - 1; k >= 0; k--) {
      if (ending) break; // the finish clears the drops mid-loop
      const d = drops[k];
      const x = screenX(d.at);
      if (d.lost !== undefined) {
        // knocked-out drop: pops up, then hovers at body height, blinking, for 2 s
        d.lost -= dt;
        d.vy += 9 * dt; d.y += d.vy * dt;
        if (d.vy > 0 && d.y > d.hover) { d.y = d.hover; d.vy = 0; }
        if (d.band !== -3) { d.band = -3; d.body.setAttribute('fill', COLORS[d.fixed]); d.glow.setAttribute('fill', COLORS[d.fixed]); d.glow.setAttribute('opacity', 0.55); d.g.classList.add('lostd'); }
        d.g.setAttribute('transform', `translate(${x} ${d.y}) scale(1.2)`);
        if (x > RX - 0.9 && x < RX + 0.45 && Math.abs(d.y - body) < 0.75) {
          drops.splice(k, 1); d.g.remove();
          burst(x, d.y, COLORS[d.fixed], 9, 3.2); flyToMeter(x, d.y, COLORS[d.fixed]);
          if (d.fixed === target()) { fill++; sfx.ding(d.fixed, 1); if (fill >= L.per) colorDone(); else renderHUD(); }
          continue;
        }
        if (d.lost <= 0 || x > VW + 1) { d.g.remove(); drops.splice(k, 1); }
        continue;
      }
      d.y += d.vy * dt;
      const b = bandAt(d.y);
      if (b !== d.band) {
        d.band = b;
        d.body.setAttribute('fill', b >= 0 ? COLORS[b] : '#e6f5ff');
        d.glow.setAttribute('fill', b >= 0 ? COLORS[b] : '#fff');
        d.glow.setAttribute('opacity', b === tgt ? 0.5 : 0);
        d.g.classList.toggle('want', b === tgt);
      }
      d.g.setAttribute('transform', `translate(${x} ${d.y}) scale(${b === tgt ? 1.2 : 1})`);
      // catch with the net at body height: the color you get is the color of the height you are at
      if (x > RX - 0.9 && x < RX + 0.45 && Math.abs(d.y - body) < 0.6) { drops.splice(k, 1); caughtDrop(d, x); continue; }
      if (d.y > FLOOR[0] + 0.2 || x > VW + 1) { if (d.cloud) d.cloud.gone++; if (d.band === tgt) combo = 0; d.g.remove(); drops.splice(k, 1); }
    }
    for (const c of coinsArr) {
      const x = screenX(c.at);
      c.g.setAttribute('transform', `translate(${x} 0)`);
      if (!c.done && Math.abs(x - RX) < 0.7 && Math.abs(c.y - body) < 0.95) {
        c.done = true; c.g.remove(); coins++; renderHUD(); sfx.coin(); burst(x, c.y, '#ffd24a', 12, 3.5);
        sunSays('מטבע!');
      }
    }

    // coach before the first hazard of each kind
    if (!coach && run.ground) {
      const fNow = FLOOR.findIndex(y => Math.abs(y - run.y) < 0.01);
      const lead = 0.38 * v;
      const near = (o, l = lead) => { const ahead = o.at - dist; return ahead > 0 && ahead < l; };
      const cand = [
        ...thorns.filter(h => !h.done && !h.safe && h.f === fNow && near(h)).map(h => [h, 'thorn']),
        ...storms.filter(c => !c.done && !c.safe && c.f === fNow && near(c)).map(c => [c, 'cloud']),
        ...(fNow === 0 ? pits.filter(p => !p.safe && near(p, 0.12 * v + 0.15)).map(p => [p, 'pit']) : []),
      ].find(([, k]) => !coached.has(k));
      if (cand) startCoach(cand[0], cand[1]);
    }

    // hazards (hit boxes 20% smaller than the drawings)
    let warnY = null;
    for (const c of storms) {
      const x = screenX(c.at);
      c.g.setAttribute('transform', `translate(${x} 0)`);
      if (!c.done && x < -0.8 && x > -0.8 - v * 1.1) warnY = c.y;
      if (!c.done && Math.abs(x - RX) < 0.64 && Math.abs(c.y - body) < 0.72) { c.done = true; if (!c.safe) hurt(c); }
    }
    for (const h of thorns) {
      const x = screenX(h.at);
      h.g.setAttribute('transform', `translate(${x} 0)`);
      if (!h.done && x < -0.5 && x > -0.5 - v * 1.1) warnY = FLOOR[h.f] - 0.4;
      if (!h.done && Math.abs(x - RX) < 0.45 && Math.abs(run.y - FLOOR[h.f]) < 0.36) { h.done = true; if (!h.safe) { hurt(h); run.vy = -V0 * 0.6; run.ground = false; run.plat = null; } }
    }
    for (const pt of pits) {
      pt.g.setAttribute('transform', `translate(${screenX(pt.a)} 0)`);
      if (run.ground && !run.plat && Math.abs(run.y - FLOOR[0]) < 0.01 && dist > pt.a + 0.35 && dist < pt.b - 0.35) { if (!pt.safe) hurt(pt); run.vy = -V0; run.ground = false; }
    }
    warn.setAttribute('visibility', warnY !== null ? 'visible' : 'hidden');
    if (warnY !== null) warn.setAttribute('transform', `translate(0 ${warnY})`);
    for (const arr of [plats, storms, thorns, pits, pads, springs, coinsArr, dclouds]) for (let k = arr.length - 1; k >= 0; k--) {
      const end = arr[k].b ?? arr[k].at;
      if (screenX(end) > VW + 2) { arr[k].g.remove(); arr.splice(k, 1); }
    }

    gStripes.setAttribute('transform', `translate(${dist % 1.6} 0)`);
    svg.style.transform = shake > 0 ? `translate(${(Math.random() - 0.5) * 6}px, ${(Math.random() - 0.5) * 6}px)` : '';
    updateParts(dt || 0.016);

    // sprite: frame + squash & stretch
    run.phase += dt * v * 3.2;
    let src = run.ground ? SPRITES.run[Math.floor(run.phase) % 8] : run.vy < 0 ? SPRITES.jump2 : SPRITES.jump;
    if (run.swing > 0) src = SPRITES.swing[run.swing > 0.11 ? 0 : 1];
    if (run.inv > 0.9) src = SPRITES.hurt;
    if (sprite.getAttribute('href') !== src) sprite.setAttribute('href', src);
    sprite.setAttribute('x', RX - 52 * K);
    sprite.setAttribute('y', run.y - 116 * K);
    let sx = 1, sy = 1;
    if (run.take > 0) { sx = 0.88; sy = 1.14; }
    if (run.land > 0) { sx = 1.16; sy = 0.86; }
    spriteWrap.setAttribute('transform', sx !== 1 ? `translate(${RX} ${run.y}) scale(${sx} ${sy}) translate(${-RX} ${-run.y})` : '');
    sprite.setAttribute('opacity', run.inv > 0 && run.inv <= 0.9 && Math.floor(run.inv * 10) % 2 ? 0.45 : 1);
    const [fl] = floorUnder();
    shadow.setAttribute('cx', RX); shadow.setAttribute('cy', fl + 0.04);
    const air = Math.min(1, (fl - run.y) / 3);
    shadow.setAttribute('rx', 0.5 * (1 - air * 0.5)); shadow.setAttribute('opacity', 0.16 * (1 - air * 0.6));

    raf = requestAnimationFrame(frame);
  }
  function updateParts(dt) {
    for (let k = parts.length - 1; k >= 0; k--) {
      const p = parts[k];
      p.life -= dt; p.vy += 6 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      p.e.setAttribute('cx', p.x); p.e.setAttribute('cy', p.y);
      p.e.setAttribute('opacity', Math.max(0, p.life * 2));
      if (p.grow) p.e.setAttribute('r', 0.12 + (0.35 - p.life) * 0.5);
      if (p.life <= 0) { p.e.remove(); parts.splice(k, 1); }
    }
  }

  setMusicLayers(before.size);
  alive = true; frame(performance.now()); alive = false; cancelAnimationFrame(raf);
  showReady();
  if (/[?&]test\b/.test(location.search)) window.__g3 = {
    endNow: () => { step = ORDER.length; setMusicLayers(before.size + ORDER.length); renderHUD(); startEnding(); }, get coach() { return coach; }, run, drops, storms, thorns, pits, plats, springs, coinsArr, dclouds, L, pressUp, pressDown, go, hurt, release, FLOOR, bandCenter, bandAt, V0, G_UP, speedMul,
    get target() { return target(); }, get fill() { return fill; }, get step() { return step; }, get dist() { return dist; }, get coins() { return coins; }, get hits() { return hits; }, get waiting() { return waiting; }, get ending() { return ending; },
  };

  return {
    pause(p) {
      if (waiting) return;
      if (p) { cancelAnimationFrame(raf); alive = false; }
      else if (!alive) { alive = true; raf = requestAnimationFrame(t => { last = t; frame(t); }); }
    },
    destroy() {
      alive = false; cancelAnimationFrame(raf);
      window.removeEventListener('keydown', key); window.removeEventListener('keyup', key);
      window.removeEventListener('pointerup', release); window.removeEventListener('pointercancel', release);
      setMusicLayers(0);
      host.innerHTML = ''; miniHost.innerHTML = '';
    },
  };
}
