// Game 3: an auto-running platformer in the rain. The sky is split into 7 horizontal color bands. Drops FALL
// through the sky and change color as they pass each band, because the color a drop sends to the eye depends
// on where it is, like in a real rainbow (high = red, low = violet). The game asks for one color at a time,
// from violet up to red; catch drops while they are that color to fill it. ⬆ jumps a floor, ⬇ drops a floor.
// Thorns, storm clouds and pits cost a heart; running out of hearts keeps the colors already caught.
import { COLORS, COLOR_NAMES } from './optics.js';
import { sfx } from './audio.js';
import { dropPath } from './board.js';

const NS = 'http://www.w3.org/2000/svg';
const VW = 10, VH = 17;
const FLOOR = [14, 11.8, 9.6, 7.4];          // feet height on floor 0 (ground) .. 3
// band i (0 = red) spans [BAND_TOP + i*BAND_H, +BAND_H]. Bands line up with the floors: standing on floor 0..3
// puts the leprechaun's net in the violet / blue / yellow / red band; the colors in between need a jump.
const BAND_TOP = 6.05, BAND_H = 1.1;
const bandCenter = c => BAND_TOP + (c + 0.5) * BAND_H;
const bandAt = y => { const i = Math.floor((y - BAND_TOP) / BAND_H); return i >= 0 && i < 7 ? i : -1; };
const RX = 7.5;                              // runner screen x (runs left)
const JUMP_H = 2.7, T_UP = 0.4;
const V0 = (2 * JUMP_H) / T_UP, G_UP = V0 / T_UP, G_DOWN = G_UP * 1.6;
const COYOTE = 0.12, BUFFER = 0.15;
const ORDER = [6, 5, 4, 3, 2, 1, 0];          // colors to fill, easiest (violet, on the ground) to hardest (red, on top)
const HOME_FLOOR = [3, 2, 2, 1, 1, 0, 0];     // floor whose standing reach covers each color

const SPRITE_DIR = 'img/lep/';
const SPRITES = {
  run: [...Array(8)].map((_, i) => `${SPRITE_DIR}run${i}.png`),
  jump: SPRITE_DIR + 'jump.png', jump2: SPRITE_DIR + 'jump2.png', hurt: SPRITE_DIR + 'hurt.png',
};
Object.values(SPRITES).flat().forEach(src => { const i = new Image(); i.src = src; });

export const G3_LEVELS = [
  // per: drops to catch for each color; heartPicks: hearts lying somewhere along the level
  { per: 2, speed: 4.6, maxFloor: 2, thorns: true, clouds: true, pits: false, wind: true, gusts: false, heartPicks: 1, every: 0.75 },
  { per: 3, speed: 5.3, maxFloor: 3, thorns: true, clouds: true, pits: true, wind: true, gusts: false, heartPicks: 1, every: 0.65 },
  { per: 4, speed: 6.0, maxFloor: 3, thorns: true, clouds: true, pits: true, wind: true, gusts: true, heartPicks: 1, every: 0.55 },
];

// Hand-made chunks. Distances run forward (leftward on screen). p: platforms [floor, from, to];
// s: storm clouds [floor, at]; t: thorn bushes [floor, at]; h: pits in the ground [from, to];
// w: speed pads [floor, from, to]. Every chunk starts and ends on the ground.
const CHUNKS = [
  { len: 10, p: [], t: [[0, 5]] },
  { len: 13, p: [[1, 3, 11]] },
  { len: 14, p: [[1, 2, 7.5], [2, 5.5, 12]] },
  { len: 14, p: [[1, 1.5, 6], [2, 4.5, 11]] },
  { len: 13, p: [[1, 2, 6], [1, 8, 12]], t: [[0, 9.5]] },
  { len: 14, p: [[1, 1.5, 6], [2, 4.5, 12]] },
  { len: 15, p: [[1, 1, 5], [2, 3.5, 9], [1, 9.5, 14]] },
  { len: 16, p: [[1, 1.5, 6], [2, 4.5, 9.5], [3, 8, 13]] },
  { len: 14, p: [[1, 2, 12]], s: [[1, 8.5]], needs: 'clouds' },
  { len: 13, p: [[1, 3, 10]], s: [[0, 6]], needs: 'clouds' },
  { len: 15, p: [[1, 6, 13]], w: [[0, 1, 5.5]], needs: 'wind' },
  { len: 16, p: [[1, 1.5, 5], [2, 4, 8], [3, 9.5, 14]], w: [[2, 5, 8]], s: [[0, 11]], needs: 'wind' },
  { len: 14, p: [[1, 3, 11]], t: [[0, 5.5], [0, 8]] },
  { len: 15, p: [[1, 2, 7], [2, 5, 13]], t: [[1, 6.5], [0, 9]] },
  { len: 14, p: [[1, 1.5, 6], [1, 8, 13]], h: [[6, 8]], needs: 'pits' },
  { len: 12, p: [], h: [[4, 5.8]], s: [[0, 9]], needs: 'pits' },
  { len: 16, p: [[1, 4, 9], [2, 7, 12]], h: [[9.5, 11.5]], w: [[0, 0.5, 3.5]], t: [[2, 10]], needs: 'pits' },
  { len: 17, p: [[1, 1, 5], [2, 3.5, 8], [3, 6.5, 15]], t: [[0, 7]] },
];

const el = (p, tag, attrs = {}, html) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (html != null) e.innerHTML = html;
  p.appendChild(e);
  return e;
};

/** cb: onSolved(), onTarget(color, first), onHazard(kind), onRetry() */
export function mountGame3(host, miniHost, levelIdx, speedMul, cb = {}) {
  const L = G3_LEVELS[levelIdx];
  host.innerHTML = '';
  const svg = el(host, 'svg', { viewBox: `0 0 ${VW} ${VH}`, class: 'g3 runner', preserveAspectRatio: 'xMidYMax meet' });

  // background: the color bands (the lesson), sun behind on the right, rain, ground
  const bandRects = COLORS.map((c, i) => el(svg, 'rect', { x: -1, y: BAND_TOP + i * BAND_H, width: VW + 2, height: BAND_H, fill: c, opacity: 0.16, class: 'band' }));
  el(svg, 'circle', { cx: VW + 0.5, cy: 12, r: 2, fill: '#ffd93d', opacity: 0.55, class: 'sunpulse', style: `transform-origin:${VW + 0.5}px 12px` });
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
  const gFx = el(svg, 'g');
  const warn = el(svg, 'g', { visibility: 'hidden', class: 'warn' });
  el(warn, 'circle', { cx: 0.55, cy: 0, r: 0.42, fill: '#1f2a44' });
  el(warn, 'text', { x: 0.55, y: 0.2, 'font-size': 0.6, 'text-anchor': 'middle', fill: '#ffd93d', 'font-weight': 800 }, '!');
  const gustFx = el(svg, 'g', { class: 'gust', opacity: 0 });
  for (let k = 0; k < 7; k++) el(gustFx, 'line', { x1: 0, y1: 1.5 + k * 1.8, x2: 1.6, y2: 1.5 + k * 1.8, stroke: '#fff', 'stroke-width': 0.08, 'stroke-linecap': 'round' });

  const K = 1.55 / (116 - 59.5);
  const shadow = el(svg, 'ellipse', { cx: RX, ry: 0.09, rx: 0.5, fill: '#000', opacity: 0.16 });
  const sprite = el(svg, 'image', { width: 100 * K, height: 120 * K, href: SPRITES.run[0] });

  // ---- HUD: hearts, the color being collected with a %, and the rainbow so far ----
  miniHost.innerHTML = '';
  const hud = document.createElement('div'); hud.className = 'g3hud';
  hud.innerHTML = `<div class="hearts"></div><div class="target"><span class="sw"></span><b></b><span class="pct"></span></div>`;
  miniHost.appendChild(hud);
  const mini = el(miniHost, 'svg', { viewBox: '0 0 100 54', class: 'mini lg' });
  const miniBase = [], miniArcs = COLORS.map((c, i) => {
    const r = 46 - i * 5.5;
    const d = `M${50 - r} 50 A${r} ${r} 0 0 1 ${50 + r} 50`;
    miniBase.push(el(mini, 'path', { d, stroke: '#ffffff', opacity: 0.5, 'stroke-width': 4.5, fill: 'none', pathLength: 1 }));
    return el(mini, 'path', { d, stroke: c, 'stroke-width': 4.5, fill: 'none', pathLength: 1, 'stroke-dasharray': '0 1', class: 'miniarc' });
  });
  const heartsEl = hud.querySelector('.hearts'), targetEl = hud.querySelector('.target');

  // buttons (⬆ on the right, ⬇ on the left)
  const bar = document.createElement('div'); bar.className = 'g3btns';
  const chev = d => `<svg viewBox="0 0 24 24"><path d="${d}" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  bar.innerHTML = `<button class="padbtn up" aria-label="קפוץ">${chev('M5 15 L12 8 L19 15')}</button><button class="padbtn down" aria-label="רד">${chev('M5 9 L12 16 L19 9')}</button>`;
  host.appendChild(bar);

  // "ready?" card: nothing moves until ▶ is pressed
  const ready = document.createElement('div'); ready.className = 'g3ready';
  host.appendChild(ready);

  // ---- state ----
  let step = 0;                                   // index into ORDER
  let fill = 0;                                   // drops caught of the current color
  const target = () => ORDER[step];
  let hearts = 3, inv = 0;
  const run = { y: FLOOR[0], vy: 0, ground: true, coyote: 0, buffer: 0, dropThrough: 0, land: 0, phase: 0 };
  let dist = 0, builtTo = 4, raf = 0, last = 0, alive = false, started = false, finished = false, waiting = true;
  const plats = [], drops = [], clouds = [], winds = [], hazards = [], pits = [], hearts3 = [];
  let freezeT = 0, coach = null;
  const COACH_KEY = 'rainbow-coach-v1';
  const coached = new Set(JSON.parse(localStorage.getItem(COACH_KEY) || '[]'));
  const coachEl = document.createElement('div'); coachEl.className = 'g3coach';
  host.appendChild(coachEl);
  const COACH = {
    thorn: { name: 'קוצים', what: 'נגיעה בהם מורידה לב', todo: 'לחצו ⬆ כדי לקפוץ מעליהם', keys: ['up'] },
    cloud: { name: 'ענן סערה', what: 'נגיעה בו מורידה לב', todo: 'לחצו ⬆ או ⬇ כדי לעקוף אותו', keys: ['up', 'down'] },
    pit: { name: 'בור מים', what: 'נפילה לתוכו מורידה לב', todo: 'לחצו ⬆ כדי לקפוץ מעליו', keys: ['up'] },
  };
  function startCoach(obj, kind) {
    coach = { obj, kind };
    obj.safe = true; // the coached hazard can't hurt, even if the jump is a bit off
    const c = COACH[kind];
    let keys = c.keys;
    if (kind === 'cloud' && run.y >= FLOOR[0] - 0.01) keys = ['up'];
    coach.keys = keys;
    // spotlight on the hazard
    const ctm = svg.getScreenCTM(), r = host.getBoundingClientRect();
    const hx = screenX(obj.at) - (kind === 'pit' ? (obj.b - obj.a) / 2 : 0);
    const hy = kind === 'pit' ? FLOOR[0] : kind === 'cloud' ? obj.y : FLOOR[obj.f] - 0.4;
    const px = ctm.a * hx + ctm.e - r.left, py = ctm.d * hy + ctm.f - r.top;
    coachEl.style.setProperty('--cx', px + 'px'); coachEl.style.setProperty('--cy', py + 'px');
    coachEl.innerHTML = `<div class="ccard"><div class="cwarn">⚠</div><div><b>${c.name}!</b> ${c.what}.<br>${kind === 'cloud' && keys.length === 1 ? 'לחצו ⬆ כדי לקפוץ מעליו' : c.todo}</div></div>`;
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
  let boost = 1, padT = 0, gustT = 0, gustWarn = 0, nextGust = 9 + Math.random() * 6, shake = 0, nextDrop = 0.3;
  const seenHazard = new Set(), hitKinds = new Set();
  const HAZ_LABEL = { thorn: 'קוצים! קפצו מעליהם', cloud: 'ענן סערה! עלו או רדו קומה', pit: 'בור מים! קפצו מעליו', pad: 'האצה!' };
  function dangerBadge(g, x, y) {
    const b = el(el(g, 'g', { transform: `translate(${x} ${y})` }), 'g', { class: 'danger' });
    el(b, 'path', { d: 'M0 -0.42 L0.42 0.3 L-0.42 0.3Z', fill: '#e0245e', stroke: '#fff', 'stroke-width': 0.07, 'stroke-linejoin': 'round' });
    el(b, 'text', { x: 0, y: 0.22, 'font-size': 0.42, 'text-anchor': 'middle', fill: '#fff', 'font-weight': 800 }, '!');
  }
  function labelOnce(kind, obj, y) {
    if (seenHazard.has(kind)) return;
    seenHazard.add(kind);
    const txt = HAZ_LABEL[kind];
    const w = txt.length * 0.27 + 0.5;
    const g = el(obj.g, 'g', { class: 'hlabel' });
    el(g, 'rect', { x: -w / 2, y: y - 1.95, width: w, height: 0.75, rx: 0.3, fill: kind === 'pad' ? '#1f9fb5' : '#e0245e' });
    el(g, 'path', { d: `M-0.18 ${y - 1.21} l0.18 0.3 l0.18 -0.3Z`, fill: kind === 'pad' ? '#1f9fb5' : '#e0245e' });
    el(g, 'text', { x: 0, y: y - 1.43, 'font-size': 0.42, 'text-anchor': 'middle', fill: '#fff', 'font-weight': 800 }, txt);
    cb.onHazard && cb.onHazard(kind);
  }
  const heartChunks = new Set();
  while (heartChunks.size < L.heartPicks) heartChunks.add(2 + Math.floor(Math.random() * 7));
  let chunkNo = 0;

  function renderHUD() {
    heartsEl.innerHTML = [0, 1, 2].map(k => `<span class="${k < hearts ? '' : 'lost'}">❤️</span>`).join('');
    const t = target();
    targetEl.querySelector('.sw').style.background = finished ? 'conic-gradient(#ff4d4d,#ffd93d,#4cd97b,#3fa9f5,#b061f0,#ff4d4d)' : COLORS[t];
    targetEl.querySelector('b').textContent = finished ? 'קשת!' : COLOR_NAMES[t];
    targetEl.querySelector('.pct').textContent = finished ? '100%' : `${Math.round((fill / L.per) * 100)}%`;
    ORDER.forEach((c, k) => {
      const done = k < step || finished;
      miniArcs[c].setAttribute('stroke-dasharray', done ? '1 1' : k === step ? `${fill / L.per} 1` : '0 1');
      miniBase[c].classList.toggle('now', k === step && !finished);
    });
    // the band being collected glows, the others fade
    bandRects.forEach((r, c) => r.setAttribute('opacity', c === t && !finished ? 0.38 : 0.1));
  }
  renderHUD();

  // ---- level building ----
  const usable = ch => !(ch.needs && !L[ch.needs]);
  function score(ch) {
    const f = Math.min(HOME_FLOOR[target()], L.maxFloor);
    const has = f === 0 || ch.p.some(p => p[0] === f);
    return (has ? 5 : 0) + Math.random() * 3;
  }
  const safe = ch => !(ch.s || ch.t || ch.h);
  function addChunk() {
    // the first stretch is always safe, so the kid can get the feel before the first danger
    const opts = CHUNKS.filter(c => usable(c) && (chunkNo >= 2 || safe(c)));
    const ch = opts.map(c => [score(c), c]).sort((a, b) => b[0] - a[0])[Math.random() < 0.7 ? 0 : 1][1];
    const at = builtTo;
    ch.p.filter(p => p[0] <= L.maxFloor).forEach(([f, a, b]) => {
      const g = el(gWorld, 'g');
      for (let x = a; x < b - 0.01; x += 1) {
        const w = Math.min(1, b - x);
        el(g, 'rect', { x: -(x - a) - w, y: FLOOR[f], width: w - 0.04, height: 0.5, rx: 0.08, fill: '#b9814f', stroke: '#7a4f2b', 'stroke-width': 0.05 });
        el(g, 'rect', { x: -(x - a) - w, y: FLOOR[f] - 0.04, width: w - 0.04, height: 0.16, rx: 0.06, fill: '#7fd36b' });
      }
      plats.push({ f, a: at + a, b: at + b, g });
    });
    (ch.s || []).forEach(([f, x]) => {
      if (!L.clouds || f > L.maxFloor) return;
      const g = el(gWorld, 'g');
      const gi = el(g, 'g', { class: 'storm' }); // CSS animation on the inner group, never on the moving one
      const y = FLOOR[f] - 0.85;
      el(gi, 'path', { d: `M-0.4 ${y + 0.35} l-0.25 0.5 l0.3 -0.05 l-0.2 0.5 l0.5 -0.65 l-0.3 0.05 l0.2 -0.35Z`, fill: '#ffd93d', class: 'bolt' });
      el(gi, 'ellipse', { cx: 0, cy: y, rx: 0.8, ry: 0.55, fill: '#2b3346', stroke: '#11151f', 'stroke-width': 0.08 });
      el(gi, 'ellipse', { cx: 0.45, cy: y - 0.3, rx: 0.5, ry: 0.42, fill: '#353e54', stroke: '#11151f', 'stroke-width': 0.08 });
      el(gi, 'ellipse', { cx: -0.4, cy: y - 0.25, rx: 0.42, ry: 0.36, fill: '#353e54', stroke: '#11151f', 'stroke-width': 0.08 });
      el(gi, 'path', { d: `M-0.35 ${y - 0.08} l0.15 0.08 M0.15 ${y - 0.08} l-0.15 0.08`, stroke: '#ffd93d', 'stroke-width': 0.07, 'stroke-linecap': 'round' });
      el(gi, 'path', { d: `M-0.25 ${y + 0.22} q0.2 -0.14 0.4 0`, stroke: '#ffd93d', 'stroke-width': 0.06, fill: 'none', 'stroke-linecap': 'round' });
      dangerBadge(g, 0, y - 1.05);
      clouds.push({ kind: 'cloud', f, at: at + x, y, g, done: false });
    });
    (ch.t || []).forEach(([f, x]) => {
      if (!L.thorns || f > L.maxFloor) return;
      const g = el(gWorld, 'g');
      const gi = el(g, 'g', { class: 'thorn' });
      const y = FLOOR[f];
      el(gi, 'path', { d: `M-0.7 ${y} L-0.6 ${y - 0.6} L-0.4 ${y - 0.3} L-0.2 ${y - 0.9} L0 ${y - 0.35} L0.2 ${y - 0.95} L0.4 ${y - 0.3} L0.6 ${y - 0.65} L0.7 ${y}Z`, fill: '#3a2346', stroke: '#e0245e', 'stroke-width': 0.09, 'stroke-linejoin': 'round' });
      el(gi, 'circle', { cx: -0.15, cy: y - 0.28, r: 0.09, fill: '#ffd93d' }); el(gi, 'circle', { cx: 0.15, cy: y - 0.28, r: 0.09, fill: '#ffd93d' });
      dangerBadge(g, 0, y - 1.45);
      hazards.push({ kind: 'thorn', f, at: at + x, g, done: false });
    });
    (ch.h || []).forEach(([a, b]) => {
      if (!L.pits) return;
      const g = el(gWorld, 'g');
      el(g, 'rect', { x: -(b - a), y: FLOOR[0] - 0.02, width: b - a, height: 2.6, fill: '#1d3557' });
      el(g, 'rect', { x: -(b - a), y: FLOOR[0] + 0.25, width: b - a, height: 0.12, fill: '#3fa9f5', opacity: 0.6, class: 'pitwave' });
      dangerBadge(g, -(b - a) / 2, FLOOR[0] - 0.75);
      pits.push({ kind: 'pit', a: at + a, b: at + b, at: at + a, g });
    });
    (ch.w || []).forEach(([f, a, b]) => {
      if (!L.wind || f > L.maxFloor) return;
      const g = el(gWorld, 'g', { class: 'wind' });
      el(g, 'rect', { x: -(b - a), y: FLOOR[f] - 0.12, width: b - a, height: 0.12, rx: 0.06, fill: '#7ff0ff', opacity: 0.8 });
      for (let x = a; x < b; x += 0.8) el(g, 'path', { d: `M${-(x - a) - 0.45} ${FLOOR[f] - 0.3} l0.3 -0.22 l0 0.12 l0.25 0 l0 0.2 l-0.25 0 l0 0.12Z`, fill: '#ffffff', stroke: '#1f9fb5', 'stroke-width': 0.04 });
      winds.push({ kind: 'pad', f, a: at + a, b: at + b, at: at + a, g });
    });
    if (heartChunks.has(chunkNo)) {
      const opts2 = [0, ...ch.p.filter(p => p[0] <= L.maxFloor).map(p => p[0])];
      const f = opts2[Math.floor(Math.random() * opts2.length)];
      const pl = ch.p.find(p => p[0] === f);
      const x = pl ? (pl[1] + pl[2]) / 2 : ch.len / 2;
      const y = FLOOR[f] - 0.8;
      const g = el(gWorld, 'g');
      const gi = el(g, 'g', { class: 'heartpick' });
      el(gi, 'circle', { cx: 0, cy: y, r: 0.5, fill: '#ff6b8a', opacity: 0.3, class: 'dglow' });
      el(gi, 'path', { d: `M0 ${y + 0.38} C-0.75 ${y - 0.1} -0.45 ${y - 0.62} 0 ${y - 0.25} C0.45 ${y - 0.62} 0.75 ${y - 0.1} 0 ${y + 0.38}Z`, fill: '#ff4d6d', stroke: '#fff', 'stroke-width': 0.07 });
      hearts3.push({ at: at + x, y, g, done: false });
    }
    chunkNo++;
    builtTo += ch.len;
  }
  while (builtTo < 30) addChunk();

  // ---- falling drops: aimed so that, when they reach the runner, many are in the color being collected ----
  function spawnDrop(v) {
    const ahead = 5.5 + Math.random() * 4;
    const T = ahead / Math.max(1, v);
    const aim = Math.random() < 0.6 ? target() : Math.floor(Math.random() * 7);
    const y0 = 4.4 + Math.random() * 0.6;
    const vy = Math.max(0.8, (bandCenter(aim) + (Math.random() - 0.5) * 0.6 - y0) / T);
    const g = el(gDrops, 'g', { class: 'fdrop' });
    const glow = el(g, 'circle', { cx: 0, cy: 0, r: 0.5, fill: '#fff', opacity: 0 });
    const body = el(g, 'path', { d: dropPath(0, 0, 0.78), fill: '#e6f5ff', stroke: '#fff', 'stroke-width': 0.07 });
    drops.push({ at: dist + ahead, y: y0, vy, g, glow, body, band: -2 });
  }

  const screenX = d => RX - (d - dist);
  const floorUnder = () => {
    let best = FLOOR[0];
    for (const p of plats) if (dist >= p.a - 0.3 && dist <= p.b + 0.3 && FLOOR[p.f] >= run.y - 0.001 && FLOOR[p.f] < best) best = FLOOR[p.f];
    return best;
  };

  // ---- input ----
  function pressUp() {
    if (!started || waiting || finished) return;
    if (coach && !endCoach('up')) return;
    run.buffer = BUFFER; bar.querySelector('.up').classList.add('on');
  }
  function pressDown() {
    if (!started || waiting || finished) return;
    if (coach && !endCoach('down')) return;
    bar.querySelector('.down').classList.add('on');
    if (run.ground && run.y < FLOOR[0] - 0.01) { run.dropThrough = 0.22; run.ground = false; run.vy = 2; sfx.slide(); }
  }
  const release = () => bar.querySelectorAll('.padbtn').forEach(b => b.classList.remove('on'));
  bar.querySelector('.up').addEventListener('pointerdown', e => { e.preventDefault(); pressUp(); if (navigator.vibrate) navigator.vibrate(8); });
  bar.querySelector('.down').addEventListener('pointerdown', e => { e.preventDefault(); pressDown(); if (navigator.vibrate) navigator.vibrate(8); });
  bar.addEventListener('pointerup', release); bar.addEventListener('pointerleave', release);
  const key = e => {
    if (e.type !== 'keydown' || e.repeat) { if (e.type === 'keyup') release(); return; }
    if (e.key === 'ArrowUp' || e.key === ' ') { e.preventDefault(); if (waiting) go(); else pressUp(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); pressDown(); }
  };
  window.addEventListener('keydown', key); window.addEventListener('keyup', key);

  // ---- ready / retry card ----
  function hazIcons() {
    const ico = (inner, label) => `<span class="hz"><svg viewBox="-1 -1.2 2 1.4">${inner}</svg>${label}</span>`;
    let h = ico('<path d="M-0.7 0 L-0.6 -0.6 L-0.4 -0.3 L-0.2 -0.9 L0 -0.35 L0.2 -0.95 L0.4 -0.3 L0.6 -0.65 L0.7 0Z" fill="#3a2346" stroke="#e0245e" stroke-width=".09"/>', 'קוצים');
    if (L.clouds) h += ico('<ellipse cx="0" cy="-0.45" rx="0.8" ry="0.5" fill="#2b3346"/><path d="M-0.1 -0.1 l-0.2 0.35 l0.25 -0.05 l-0.15 0.35" stroke="#ffd93d" stroke-width=".1" fill="none"/>', 'ענן סערה');
    if (L.pits) h += ico('<rect x="-0.8" y="-0.5" width="1.6" height="0.7" fill="#1d3557"/><rect x="-0.8" y="-0.3" width="1.6" height="0.1" fill="#3fa9f5"/>', 'בור מים');
    return h;
  }
  function showReady(kind) {
    waiting = true; alive = false; cancelAnimationFrame(raf);
    const t = target();
    ready.innerHTML = kind === 'retry'
      ? `<div class="card"><div class="rtitle">אופס! נגמרו הלבבות</div><p>הצבעים שאספת נשמרו. ממשיכים עם 3 לבבות.</p><button class="big wide">▶ ממשיכים</button></div>`
      : `<div class="card"><div class="rtitle">שלב ${levelIdx + 1}</div>
          <p>הטיפות מחליפות צבע כשהן נופלות. תפוס טיפות <b style="color:${COLORS[t]}">${COLOR_NAMES[t]}</b>, ואחר כך את הצבע הבא.</p>
          <div class="rkeys"><span class="k">⬆ קפיצה</span><span class="k">⬇ ירידה</span></div>
          <div class="rhaz"><span>אלה מורידים לב:</span>${hazIcons()}</div>
          <button class="big wide">▶ יוצאים לדרך</button></div>`;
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

  function hurt(obj) {
    if (inv > 0 || finished) return;
    hearts--; inv = 1.5; shake = 0.25;
    sfx.bonk();
    renderHUD();
    host.classList.remove('ouch'); void host.offsetWidth; host.classList.add('ouch');
    heartsEl.classList.remove('shakeh'); void heartsEl.offsetWidth; heartsEl.classList.add('shakeh');
    if (obj && obj.g) { obj.g.classList.add('hit'); const lb = obj.g.querySelector('.hlabel'); if (lb) lb.remove(); }
    // stop for a moment and say exactly what hit you (longer the first time)
    const kind = obj ? obj.kind : 'thorn';
    const first = !hitKinds.has(kind); hitKinds.add(kind);
    freezeT = first ? 1.6 : 0.7;
    const msg = { thorn: 'אוי, קוצים!', cloud: 'אוי, ענן סערה!', pit: 'אוי, נפלת לבור!' }[kind] || 'אוי!';
    const tip = { thorn: 'קפצו מעליהם ⬆', cloud: 'עלו או רדו קומה', pit: 'קפצו מעליו ⬆' }[kind] || '';
    const bx = Math.max(2.7, Math.min(VW - 2.7, RX - 1)), by = run.y - 3.4;
    const bub = el(gFx, 'g', { class: 'hitbub' });
    const w = 5.2, h = first ? 1.55 : 1.0;
    el(bub, 'rect', { x: bx - w / 2, y: by - h / 2, width: w, height: h, rx: 0.35, fill: '#fff', stroke: '#e0245e', 'stroke-width': 0.09 });
    el(bub, 'text', { x: bx, y: by + (first ? -0.12 : 0.17), 'font-size': 0.5, 'text-anchor': 'middle', 'font-weight': 800, fill: '#e0245e' }, `${msg} איבדת לב 💔`);
    if (first) el(bub, 'text', { x: bx, y: by + 0.5, 'font-size': 0.42, 'text-anchor': 'middle', 'font-weight': 700, fill: '#1f2a44' }, tip);
    setTimeout(() => bub.remove(), (first ? 1.6 : 0.8) * 1000 + 300);
    if (hearts <= 0) {
      // keep the colors caught; refill hearts after a short pause
      setTimeout(() => {
        if (finished) return;
        hearts = 3; inv = 2; renderHUD();
        cb.onRetry && cb.onRetry();
        showReady('retry');
      }, 600);
    }
  }

  function caughtDrop(d, x) {
    d.g.remove();
    const burst = el(gFx, 'circle', { cx: x, cy: d.y, r: 0.3, fill: 'none', stroke: d.band >= 0 ? COLORS[d.band] : '#fff', 'stroke-width': 0.12, class: 'burst' });
    setTimeout(() => burst.remove(), 500);
    if (d.band === target()) {
      fill++;
      sfx.ding(d.band, fill);
      if (fill >= L.per) {
        step++; fill = 0;
        if (step >= ORDER.length) { finished = true; renderHUD(); setTimeout(() => cb.onSolved && cb.onSolved(), 900); return; }
        sfx.combo();
        cb.onTarget && cb.onTarget(target(), false);
        drops.forEach(o => { o.band = -2; }); // repaint with the new target glow
      }
      renderHUD();
    } else sfx.pop();
  }

  function frame(t) {
    if (!alive) return;
    let dt = Math.min(0.04, (t - last) / 1000 || 0);
    last = t;
    if (freezeT > 0) { freezeT -= dt; dt = 0; }
    if (coach) dt = 0;

    let want = 1;
    const onPad = winds.some(w => dist >= w.a && dist <= w.b && Math.abs(FLOOR[w.f] - run.y) < 0.3);
    if (onPad) { if (padT <= 0) sfx.combo(); padT = 3.2; }
    if (padT > 0) { padT -= dt; want = 1.75; }
    if (L.gusts) {
      nextGust -= dt;
      if (nextGust <= 1 && nextGust > 0) gustWarn = 1;
      if (nextGust <= 0 && gustT <= 0) {
        const soon = [...clouds, ...hazards].some(c => !c.done && c.at - dist > 0 && c.at - dist < 9);
        if (soon) nextGust = 1.5; else { gustT = 2; gustWarn = 0; sfx.slide(); }
      }
      if (gustT > 0) { gustT -= dt; want = Math.max(want, 1.4); if (gustT <= 0) nextGust = 8 + Math.random() * 6; }
    }
    boost += (want - boost) * Math.min(1, dt * 4);
    gustFx.setAttribute('opacity', gustT > 0 || padT > 0 ? 0.8 : gustWarn ? 0.35 + 0.3 * Math.sin(t / 60) : 0);
    gustFx.setAttribute('transform', `translate(${(t / 6) % 3} 0)`);

    const v = finished ? 0 : L.speed * speedMul * boost;
    dist += v * dt;
    if (builtTo - dist < 22) addChunk();
    nextDrop -= dt;
    if (nextDrop <= 0 && !finished) { spawnDrop(v); nextDrop = L.every * (0.7 + Math.random() * 0.6); }

    // vertical physics
    run.buffer -= dt; run.coyote -= dt; run.dropThrough -= dt; run.land -= dt;
    if (run.ground) {
      run.coyote = COYOTE;
      if (floorUnder() > run.y + 0.01) { run.ground = false; run.vy = 0; }
    }
    if (run.buffer > 0 && (run.ground || run.coyote > 0)) { run.vy = -V0; run.ground = false; run.coyote = 0; run.buffer = 0; sfx.rotate(); }
    if (!run.ground) {
      run.vy += (run.vy < 0 ? G_UP : G_DOWN) * dt;
      const prev = run.y;
      run.y += run.vy * dt;
      if (run.vy > 0) {
        let land = null;
        for (const p of plats) {
          const s = FLOOR[p.f];
          if (dist >= p.a - 0.3 && dist <= p.b + 0.3 && prev <= s + 0.001 && run.y >= s && run.dropThrough <= 0) land = land === null ? s : Math.min(land, s);
        }
        if (run.y >= FLOOR[0]) land = land === null ? FLOOR[0] : Math.min(land, FLOOR[0]);
        if (land !== null) { run.y = land; run.vy = 0; run.ground = true; run.land = 0.08; }
      }
    }
    if (inv > 0) inv -= dt;
    if (shake > 0) shake -= dt;

    // world
    for (const p of plats) p.g.setAttribute('transform', `translate(${screenX(p.a)} 0)`);
    for (const w of winds) w.g.setAttribute('transform', `translate(${screenX(w.a)} 0)`);
    const tgt = target();
    for (let k = drops.length - 1; k >= 0; k--) {
      const d = drops[k];
      d.y += d.vy * dt;
      const x = screenX(d.at);
      const b = bandAt(d.y);
      if (b !== d.band) {
        d.band = b;
        d.body.setAttribute('fill', b >= 0 ? COLORS[b] : '#e6f5ff');
        d.glow.setAttribute('fill', b >= 0 ? COLORS[b] : '#fff');
        d.glow.setAttribute('opacity', b === tgt ? 0.5 : 0);
        d.g.classList.toggle('want', b === tgt);
      }
      d.g.setAttribute('transform', `translate(${x} ${d.y}) scale(${b === tgt ? 1.2 : 1})`);
      // catch: the drop touches the leprechaun (net and body, not the feet)
      // catch with the net, at body height: the color you get is the color of the height you are at
      // (drops passing above the head go behind the leprechaun)
      if (x > RX - 0.9 && x < RX + 0.45 && Math.abs(d.y - (run.y - 0.8)) < 0.6) { drops.splice(k, 1); caughtDrop(d, x); continue; }
      if (d.y > FLOOR[0] + 0.2 || x > VW + 1) { d.g.remove(); drops.splice(k, 1); }
    }
    for (const h of hearts3) {
      const x = screenX(h.at);
      h.g.setAttribute('transform', `translate(${x} 0)`);
      if (!h.done && Math.abs(x - RX) < 0.6 && Math.abs(h.y - (run.y - 0.8)) < 0.7) {
        h.done = true; h.g.remove();
        if (hearts < 3) { hearts++; renderHUD(); sfx.success(); } else sfx.ding(0, 3);
      }
    }
    if (!coach && run.ground) {
      const fNow = FLOOR.findIndex(y => Math.abs(y - run.y) < 0.01);
      const lead = 0.38 * v;  // stop about 0.4 s before the hazard
      const near = (o, l = lead) => { const ahead = o.at - dist; return ahead > 0 && ahead < l; };
      const cand = [
        ...hazards.filter(h => !h.done && !h.safe && h.f === fNow && near(h)).map(h => [h, 'thorn']),
        ...clouds.filter(c => !c.done && !c.safe && c.f === fNow && near(c)).map(c => [c, 'cloud']),
        // pits: stop right at the edge, a jump from there clears them
        ...(fNow === 0 ? pits.filter(p => !p.safe && near(p, 0.12 * v + 0.15)).map(p => [p, 'pit']) : []),
      ].find(([, k]) => !coached.has(k));
      if (cand) startCoach(cand[0], cand[1]);
    }
    let warnY = null;
    const body = run.y - 0.8;
    for (const c of clouds) {
      const x = screenX(c.at);
      c.g.setAttribute('transform', `translate(${x} 0)`);
      if (x < -0.8 && x > -0.8 - v * 1.1) warnY = c.y;
      if (!c.done && Math.abs(x - RX) < 0.8 && Math.abs(c.y - body) < 0.9) { c.done = true; if (!c.safe) hurt(c); }
    }
    for (const h of hazards) {
      const x = screenX(h.at);
      h.g.setAttribute('transform', `translate(${x} 0)`);
      if (x < -0.5 && x > -0.5 - v * 1.1) warnY = FLOOR[h.f] - 0.4;
      if (!h.done && Math.abs(x - RX) < 0.55 && Math.abs(run.y - FLOOR[h.f]) < 0.45) { h.done = true; if (!h.safe) { hurt(h); run.vy = -V0 * 0.6; run.ground = false; } }
    }
    for (const pt of pits) {
      const x = screenX(pt.a);
      pt.g.setAttribute('transform', `translate(${x} 0)`);
      if (run.ground && Math.abs(run.y - FLOOR[0]) < 0.01 && dist > pt.a + 0.25 && dist < pt.b - 0.25) { if (!pt.safe) hurt(pt); run.vy = -V0; run.ground = false; }
    }
    for (const w of winds) if (screenX(w.a) > -1) labelOnce('pad', w, FLOOR[w.f] - 0.3);
    warn.setAttribute('visibility', warnY !== null ? 'visible' : 'hidden');
    if (warnY !== null) warn.setAttribute('transform', `translate(0 ${warnY})`);
    for (const arr of [plats, clouds, winds, hearts3, hazards, pits]) for (let k = arr.length - 1; k >= 0; k--) {
      const end = arr[k].b ?? arr[k].at;
      if (screenX(end) > VW + 2) { arr[k].g.remove(); arr.splice(k, 1); }
    }

    gStripes.setAttribute('transform', `translate(${dist % 1.6} 0)`);
    svg.style.transform = shake > 0 ? `translate(${(Math.random() - 0.5) * 6}px, ${(Math.random() - 0.5) * 6}px)` : '';

    run.phase += dt * v * 3.2;
    let src = run.ground ? SPRITES.run[Math.floor(run.phase) % 8] : run.vy < 0 ? SPRITES.jump2 : SPRITES.jump;
    if (inv > 1.2 && hearts < 3) src = SPRITES.hurt;
    if (sprite.getAttribute('href') !== src) sprite.setAttribute('href', src);
    const sq = run.land > 0 ? 0.9 : 1;
    sprite.setAttribute('transform', sq < 1 ? `translate(0 ${run.y * (1 - sq)}) scale(1 ${sq})` : '');
    sprite.setAttribute('x', RX - 52 * K);
    sprite.setAttribute('y', run.y - 116 * K);
    sprite.setAttribute('opacity', inv > 0 && inv <= 1.2 && Math.floor(inv * 10) % 2 ? 0.4 : 1);
    const fl = floorUnder();
    shadow.setAttribute('cx', RX); shadow.setAttribute('cy', fl + 0.04);
    const air = Math.min(1, (fl - run.y) / 3);
    shadow.setAttribute('rx', 0.5 * (1 - air * 0.5)); shadow.setAttribute('opacity', 0.16 * (1 - air * 0.6));

    raf = requestAnimationFrame(frame);
  }

  // draw the first frame (so the scene is visible behind the ready card), then wait for ▶
  alive = true; frame(performance.now()); alive = false; cancelAnimationFrame(raf);
  showReady('start');
  if (/[?&]test\b/.test(location.search)) window.__g3 = { get coach() { return coach; }, run, drops, clouds, plats, hazards, pits, hearts3, L, pressUp, pressDown, go, hurt, FLOOR, bandCenter, bandAt, V0, G_UP, speedMul, get target() { return target(); }, get fill() { return fill; }, get step() { return step; }, get dist() { return dist; }, get hearts() { return hearts; }, get waiting() { return waiting; } };

  return {
    pause(p) {
      if (waiting) return;
      if (p) { cancelAnimationFrame(raf); alive = false; }
      else if (!alive) { alive = true; raf = requestAnimationFrame(t => { last = t; frame(t); }); }
    },
    isRunning: () => alive,
    destroy() {
      alive = false; cancelAnimationFrame(raf);
      window.removeEventListener('keydown', key); window.removeEventListener('keyup', key);
      host.innerHTML = ''; miniHost.innerHTML = '';
    },
  };
}
