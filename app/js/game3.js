// Game 3: an auto-running platformer. The leprechaun runs left over floors of blocks; the background is split
// into 7 horizontal color bands, and every drop takes the color of the band it sits in, like a real rainbow
// (high = red, low = violet). Climbing to a floor is how you reach its colors. Two buttons: ⬆ jump one floor,
// ⬇ drop through a floor. Storm clouds cost a heart; tailwind arrows (and, later, sudden gusts) speed you up.
import { COLORS } from './optics.js';
import { sfx } from './audio.js';
import { dropPath } from './board.js';

const NS = 'http://www.w3.org/2000/svg';
const VW = 10, VH = 17;
const FLOOR = [14, 11.8, 9.6, 7.4];          // feet height on floor 0 (ground) .. 3
const BAND_TOP = 6.3, BAND_H = 1.1;          // band i (0 = red) spans [BAND_TOP + i*BAND_H, +BAND_H]
const bandCenter = c => BAND_TOP + (c + 0.5) * BAND_H;
const RX = 7.5;                              // runner screen x (runs left)
const BODY = 0.8;                            // body center above the feet
const JUMP_H = 2.7, T_UP = 0.4;
const V0 = (2 * JUMP_H) / T_UP, G_UP = V0 / T_UP, G_DOWN = G_UP * 1.6;
const COYOTE = 0.12, BUFFER = 0.15;

const SPRITE_DIR = 'img/lep/';
const SPRITES = {
  run: [...Array(8)].map((_, i) => `${SPRITE_DIR}run${i}.png`),
  jump: SPRITE_DIR + 'jump.png', jump2: SPRITE_DIR + 'jump2.png', hurt: SPRITE_DIR + 'hurt.png',
};
Object.values(SPRITES).flat().forEach(src => { const i = new Image(); i.src = src; });

export const G3_LEVELS = [
  // heartPicks: how many hearts lie somewhere along the level, at random places
  { per: 1, speed: 4.6, maxFloor: 2, clouds: true, thorns: true, pits: false, wind: true, gusts: false, heartPicks: 1 },
  { per: 2, speed: 5.3, maxFloor: 3, clouds: true, thorns: true, pits: true, wind: true, gusts: false, heartPicks: 1 },
  { per: 3, speed: 6.0, maxFloor: 3, clouds: true, thorns: true, pits: true, wind: true, gusts: true, heartPicks: 1 },
];

// Hand-made chunks. Distances run forward (leftward on screen). p: platforms [floor, from, to];
// d: drops [color, at]; s: storm clouds [floor, at]; t: thorn bushes [floor, at]; h: pits in the ground [from, to];
// w: speed pads [floor, from, to]. Every chunk starts and ends on the ground.
const CHUNKS = [
  { len: 10, p: [], d: [[6, 3], [5, 6.5], [6, 8.5]], t: [[0, 5]] },
  { len: 13, p: [[1, 3, 11]], d: [[4, 6], [3, 9], [6, 12]] },
  { len: 14, p: [[1, 2, 7.5], [2, 5.5, 12]], d: [[4, 4], [2, 8.5], [1, 11]] },
  { len: 14, p: [[1, 1.5, 6], [2, 4.5, 11]], d: [[2, 7], [0, 9.5], [5, 3]] },
  { len: 13, p: [[1, 2, 6], [1, 8, 12]], d: [[3, 4.5], [6, 7], [4, 10]], t: [[0, 9.5]] },
  { len: 14, p: [[1, 1.5, 6], [2, 4.5, 12]], d: [[4, 3], [1, 8], [2, 10.5]] },
  { len: 15, p: [[1, 1, 5], [2, 3.5, 9], [1, 9.5, 14]], d: [[1, 6.5], [0, 8], [3, 12]] },
  { len: 16, p: [[1, 1.5, 6], [2, 4.5, 9.5], [3, 8, 13]], d: [[2, 7], [0, 11], [1, 12.5]], f: 3 },
  { len: 14, p: [[1, 2, 12]], d: [[4, 5], [6, 9]], s: [[1, 8.5]], needs: 'clouds' },
  { len: 13, p: [[1, 3, 10]], d: [[3, 7], [6, 11.5]], s: [[0, 6]], needs: 'clouds' },
  { len: 15, p: [[1, 6, 13]], d: [[5, 4], [3, 10], [4, 12]], w: [[0, 1, 5.5]], needs: 'wind' },
  { len: 16, p: [[1, 1.5, 5], [2, 4, 8], [3, 9.5, 14]], d: [[1, 7], [0, 12.5]], w: [[2, 5, 8]], s: [[0, 11]], needs: 'wind', f: 3 },
  { len: 14, p: [[1, 3, 11]], d: [[4, 6], [6, 12.5]], t: [[0, 5.5], [0, 8]] },
  { len: 15, p: [[1, 2, 7], [2, 5, 13]], d: [[2, 9], [1, 12]], t: [[1, 6.5], [0, 9]] },
  { len: 14, p: [[1, 1.5, 6], [1, 8, 13]], d: [[3, 4], [4, 10.5]], h: [[6, 8]], needs: 'pits' },
  { len: 12, p: [], d: [[6, 2.5], [5, 7], [6, 10]], h: [[4, 5.8]], s: [[0, 9]], needs: 'pits' },
  { len: 16, p: [[1, 4, 9], [2, 7, 12]], d: [[3, 6], [2, 11], [5, 14.5]], h: [[9.5, 11.5]], w: [[0, 0.5, 3.5]], t: [[2, 10]], needs: 'pits' },
];

const el = (p, tag, attrs = {}, html) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (html != null) e.innerHTML = html;
  p.appendChild(e);
  return e;
};

export function mountGame3(host, miniHost, levelIdx, speedMul, cb = {}) {
  const L = G3_LEVELS[levelIdx];
  host.innerHTML = '';
  const svg = el(host, 'svg', { viewBox: `0 0 ${VW} ${VH}`, class: 'g3 runner', preserveAspectRatio: 'xMidYMax meet' });

  // background: color bands across the whole sky (the lesson), sun behind on the right
  COLORS.forEach((c, i) => el(svg, 'rect', { x: -1, y: BAND_TOP + i * BAND_H, width: VW + 2, height: BAND_H, fill: c, opacity: 0.16 }));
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
  const gFx = el(svg, 'g');
  const warn = el(svg, 'g', { visibility: 'hidden', class: 'warn' });
  el(warn, 'circle', { cx: 0.55, cy: 0, r: 0.42, fill: '#1f2a44' });
  el(warn, 'text', { x: 0.55, y: 0.2, 'font-size': 0.6, 'text-anchor': 'middle', fill: '#ffd93d', 'font-weight': 800 }, '!');
  const gustFx = el(svg, 'g', { class: 'gust', opacity: 0 });
  for (let k = 0; k < 7; k++) el(gustFx, 'line', { x1: 0, y1: 1.5 + k * 1.8, x2: 1.6, y2: 1.5 + k * 1.8, stroke: '#fff', 'stroke-width': 0.08, 'stroke-linecap': 'round' });

  const K = 1.55 / (116 - 59.5);
  const shadow = el(svg, 'ellipse', { cx: RX, ry: 0.09, rx: 0.5, fill: '#000', opacity: 0.16 });
  const sprite = el(svg, 'image', { width: 100 * K, height: 120 * K, href: SPRITES.run[0] });

  // HUD
  miniHost.innerHTML = '';
  const hud = document.createElement('div'); hud.className = 'g3hud';
  hud.innerHTML = `<div class="hearts"></div>`;
  miniHost.appendChild(hud);
  const mini = el(miniHost, 'svg', { viewBox: '0 0 100 54', class: 'mini lg' });
  const miniBase = [];
  const miniArcs = COLORS.map((c, i) => {
    const r = 46 - i * 5.5;
    miniBase.push(el(mini, 'path', { d: `M${50 - r} 50 A${r} ${r} 0 0 1 ${50 + r} 50`, stroke: c, opacity: 0.25, 'stroke-width': 4.5, fill: 'none', class: 'minibase' }));
    return el(mini, 'path', { d: `M${50 - r} 50 A${r} ${r} 0 0 1 ${50 + r} 50`, stroke: c, 'stroke-width': 4.5, fill: 'none', pathLength: 1, 'stroke-dasharray': '0 1', class: 'miniarc' });
  });
  const heartsEl = hud.querySelector('.hearts');

  // buttons (⬆ on the right, ⬇ on the left)
  const bar = document.createElement('div'); bar.className = 'g3btns';
  const chev = d => `<svg viewBox="0 0 24 24"><path d="${d}" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  bar.innerHTML = `<button class="padbtn up" aria-label="קפוץ">${chev('M5 15 L12 8 L19 15')}</button><button class="padbtn down" aria-label="רד">${chev('M5 9 L12 16 L19 9')}</button>`;
  host.appendChild(bar);

  // ---- state ----
  const count = COLORS.map(() => 0);
  const need = c => count[c] < L.per;
  let hearts = 3, inv = 0;
  const run = { y: FLOOR[0], vy: 0, ground: true, coyote: 0, buffer: 0, dropThrough: 0, land: 0, phase: 0 };
  let dist = 0, builtTo = 4, raf = 0, last = 0, alive = true, finished = false;
  const plats = [], drops = [], clouds = [], winds = [], hearts3 = [], hazards = [], pits = [];
  let padT = 0;
  // which chunks (by order) will carry a heart: random, spread over the first ~8 chunks
  const heartChunks = new Set();
  while (heartChunks.size < L.heartPicks) heartChunks.add(2 + Math.floor(Math.random() * 7));
  let chunkNo = 0;
  let boost = 1, gustT = 0, gustWarn = 0, nextGust = 9 + Math.random() * 6, shake = 0;

  function renderHUD() {
    heartsEl.innerHTML = [0, 1, 2].map(k => `<span class="${k < hearts ? '' : 'lost'}">❤️</span>`).join('');
    miniArcs.forEach((p, i) => p.setAttribute('stroke-dasharray', `${count[i] / L.per} 1`));
    // near the end (3 or fewer colors missing) the missing colors blink, in the HUD and on their drops
    const missing = COLORS.map((_, i) => i).filter(need);
    const endgame = missing.length <= 3;
    miniBase.forEach((p, i) => p.classList.toggle('missing', endgame && need(i)));
    wantColors = endgame ? new Set(missing) : new Set();
    drops.forEach(d => d.g.classList.toggle('want', wantColors.has(d.c)));
  }
  let wantColors = new Set();
  renderHUD();

  // ---- level building ----
  function usable(ch) {
    if (ch.needs && !L[ch.needs]) return false;
    if ((ch.f || 2) > L.maxFloor && !ch.p.every(p => p[0] <= L.maxFloor)) return false;
    return true;
  }
  function score(ch) {
    // missing colors weigh most, the rarest-missing (fewest caught) even more
    return ch.d.reduce((s, [c]) => s + (need(c) ? 4 + (L.per - count[c]) : 0), 0) + Math.random() * 2;
  }
  function addChunk() {
    const opts = CHUNKS.filter(usable);
    const ch = opts.map(c => [score(c), c]).sort((a, b) => b[0] - a[0])[Math.random() < 0.75 ? 0 : 1][1];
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
    ch.d.forEach(([c, x]) => {
      const g = el(gWorld, 'g', { class: 'drop3' });
      const y = bandCenter(c);
      el(g, 'circle', { cx: 0, cy: y, r: 0.5, fill: COLORS[c], opacity: 0.3, class: 'dglow' });
      el(g, 'path', { d: dropPath(0, y, 0.8), fill: COLORS[c], stroke: '#fff', 'stroke-width': 0.07 });
      if (wantColors.has(c)) g.classList.add('want');
      drops.push({ c, at: at + x, y, g, done: false });
    });
    (ch.s || []).forEach(([f, x]) => {
      if (!L.clouds) return;
      const g = el(gWorld, 'g', { class: 'storm' });
      const y = FLOOR[f] - 0.85;
      el(g, 'path', { d: `M-0.4 ${y + 0.35} l-0.25 0.5 l0.3 -0.05 l-0.2 0.5 l0.5 -0.65 l-0.3 0.05 l0.2 -0.35Z`, fill: '#ffd93d', class: 'bolt' });
      el(g, 'ellipse', { cx: 0, cy: y, rx: 0.8, ry: 0.55, fill: '#2b3346', stroke: '#11151f', 'stroke-width': 0.08 });
      el(g, 'ellipse', { cx: 0.45, cy: y - 0.3, rx: 0.5, ry: 0.42, fill: '#353e54', stroke: '#11151f', 'stroke-width': 0.08 });
      el(g, 'ellipse', { cx: -0.4, cy: y - 0.25, rx: 0.42, ry: 0.36, fill: '#353e54', stroke: '#11151f', 'stroke-width': 0.08 });
      el(g, 'path', { d: `M-0.35 ${y - 0.08} l0.15 0.08 M0.15 ${y - 0.08} l-0.15 0.08`, stroke: '#ffd93d', 'stroke-width': 0.07, 'stroke-linecap': 'round' });
      el(g, 'path', { d: `M-0.25 ${y + 0.22} q0.2 -0.14 0.4 0`, stroke: '#ffd93d', 'stroke-width': 0.06, fill: 'none', 'stroke-linecap': 'round' });
      clouds.push({ f, at: at + x, y, g, done: false });
    });
    (ch.t || []).forEach(([f, x]) => {
      if (!L.thorns || f > L.maxFloor) return;
      const g = el(gWorld, 'g', { class: 'thorn' });
      const y = FLOOR[f];
      el(g, 'path', { d: `M-0.55 ${y} L-0.45 ${y - 0.45} L-0.3 ${y - 0.2} L-0.15 ${y - 0.65} L0 ${y - 0.25} L0.15 ${y - 0.7} L0.3 ${y - 0.2} L0.45 ${y - 0.5} L0.55 ${y}Z`, fill: '#3a2346', stroke: '#140b1a', 'stroke-width': 0.07, 'stroke-linejoin': 'round' });
      el(g, 'circle', { cx: -0.12, cy: y - 0.2, r: 0.07, fill: '#ffd93d' }); el(g, 'circle', { cx: 0.12, cy: y - 0.2, r: 0.07, fill: '#ffd93d' });
      hazards.push({ kind: 'thorn', f, at: at + x, g, done: false });
    });
    (ch.h || []).forEach(([a, b]) => {
      if (!L.pits) return;
      const g = el(gWorld, 'g');
      el(g, 'rect', { x: -(b - a), y: FLOOR[0] - 0.02, width: b - a, height: 2.6, fill: '#1d3557' });
      el(g, 'rect', { x: -(b - a), y: FLOOR[0] + 0.25, width: b - a, height: 0.12, fill: '#3fa9f5', opacity: 0.6, class: 'pitwave' });
      pits.push({ a: at + a, b: at + b, g });
    });
    (ch.w || []).forEach(([f, a, b]) => {
      if (!L.wind || f > L.maxFloor) return;
      const g = el(gWorld, 'g', { class: 'wind' });
      el(g, 'rect', { x: -(b - a), y: FLOOR[f] - 0.12, width: b - a, height: 0.12, rx: 0.06, fill: '#7ff0ff', opacity: 0.8 });
      for (let x = a; x < b; x += 0.8) el(g, 'path', { d: `M${-(x - a) - 0.45} ${FLOOR[f] - 0.3} l0.3 -0.22 l0 0.12 l0.25 0 l0 0.2 l-0.25 0 l0 0.12Z`, fill: '#ffffff', stroke: '#1f9fb5', 'stroke-width': 0.04 });
      winds.push({ f, a: at + a, b: at + b, g });
    });
    // a heart to pick up, placed at random along the level
    if (heartChunks.has(chunkNo)) {
      const opts = [0, ...ch.p.filter(p => p[0] <= L.maxFloor).map(p => p[0])];
      const f = opts[Math.floor(Math.random() * opts.length)];
      const pl = ch.p.find(p => p[0] === f);
      const x = pl ? (pl[1] + pl[2]) / 2 : ch.len / 2;
      const y = FLOOR[f] - 0.8;
      const g = el(gWorld, 'g', { class: 'heartpick' });
      el(g, 'circle', { cx: 0, cy: y, r: 0.5, fill: '#ff6b8a', opacity: 0.3, class: 'dglow' });
      el(g, 'path', { d: `M0 ${y + 0.38} C-0.75 ${y - 0.1} -0.45 ${y - 0.62} 0 ${y - 0.25} C0.45 ${y - 0.62} 0.75 ${y - 0.1} 0 ${y + 0.38}Z`, fill: '#ff4d6d', stroke: '#fff', 'stroke-width': 0.07 });
      hearts3.push({ at: at + x, y, g, done: false });
    }
    chunkNo++;
    builtTo += ch.len;
  }
  while (builtTo < 30) addChunk();

  const screenX = d => RX - (d - dist);           // world distance -> screen x
  const floorUnder = () => {
    // highest platform surface at or below the feet, at the runner's position
    let best = FLOOR[0];
    for (const p of plats) if (dist >= p.a - 0.3 && dist <= p.b + 0.3 && FLOOR[p.f] >= run.y - 0.001 && FLOOR[p.f] < best) best = FLOOR[p.f];
    return best;
  };
  const currentFloor = () => FLOOR.indexOf(run.y) ;

  // ---- input ----
  function pressUp() { if (!finished) { run.buffer = BUFFER; bar.querySelector('.up').classList.add('on'); } }
  function pressDown() {
    if (finished) return;
    bar.querySelector('.down').classList.add('on');
    if (run.ground && run.y < FLOOR[0] - 0.01) { run.dropThrough = 0.22; run.ground = false; run.vy = 2; sfx.slide(); }
  }
  const release = () => bar.querySelectorAll('.padbtn').forEach(b => b.classList.remove('on'));
  bar.querySelector('.up').addEventListener('pointerdown', e => { e.preventDefault(); pressUp(); if (navigator.vibrate) navigator.vibrate(8); });
  bar.querySelector('.down').addEventListener('pointerdown', e => { e.preventDefault(); pressDown(); if (navigator.vibrate) navigator.vibrate(8); });
  bar.addEventListener('pointerup', release); bar.addEventListener('pointerleave', release);
  const key = e => {
    if (e.type !== 'keydown' || e.repeat) { if (e.type === 'keyup') release(); return; }
    if (e.key === 'ArrowUp' || e.key === ' ') { e.preventDefault(); pressUp(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); pressDown(); }
  };
  window.addEventListener('keydown', key); window.addEventListener('keyup', key);

  function hurt() {
    if (inv > 0 || finished) return;
    hearts--; inv = 1.5; shake = 0.25;
    sfx.bonk();
    renderHUD();
    if (hearts <= 0) { finished = true; setTimeout(() => cb.onFail && cb.onFail(), 700); }
  }

  function frame(t) {
    if (!alive) return;
    let dt = Math.min(0.04, (t - last) / 1000 || 0);
    last = t;
    if (shake > 0.15) dt *= 0.3; // tiny hit-stop

    // speed: base, tailwind zones, sudden gusts (telegraphed)
    let target = 1;
    const onPad = winds.some(w => dist >= w.a && dist <= w.b && Math.abs(FLOOR[w.f] - run.y) < 0.3);
    if (onPad) { if (padT <= 0) sfx.combo(); padT = 3.2; }   // a speed pad: boost for a few seconds
    if (padT > 0) { padT -= dt; target = 1.75; }
    if (L.gusts) {
      nextGust -= dt;
      if (nextGust <= 1 && nextGust > 0) gustWarn = 1;
      if (nextGust <= 0 && gustT <= 0) {
        const cloudSoon = clouds.some(c => !c.done && c.at - dist > 0 && c.at - dist < 9);
        if (cloudSoon) nextGust = 1.5; else { gustT = 2; gustWarn = 0; sfx.slide(); }
      }
      if (gustT > 0) { gustT -= dt; target = Math.max(target, 1.4); if (gustT <= 0) nextGust = 8 + Math.random() * 6; }
    }
    boost += (target - boost) * Math.min(1, dt * 4);
    gustFx.setAttribute('opacity', gustT > 0 || padT > 0 ? 0.8 : gustWarn ? 0.35 + 0.3 * Math.sin(t / 60) : 0);
    gustFx.setAttribute('transform', `translate(${(t / 6) % 3} 0)`);

    const v = finished ? 0 : L.speed * speedMul * boost;
    dist += v * dt;
    if (builtTo - dist < 22) addChunk();

    // vertical physics: one-way floors, coyote time, jump buffer, heavier fall
    run.buffer -= dt; run.coyote -= dt; run.dropThrough -= dt; run.land -= dt;
    if (run.ground) {
      run.coyote = COYOTE;
      if (floorUnder() > run.y + 0.01) { run.ground = false; run.vy = 0; } // walked off an edge
    }
    if (run.buffer > 0 && (run.ground || run.coyote > 0)) {
      run.vy = -V0; run.ground = false; run.coyote = 0; run.buffer = 0; sfx.rotate();
    }
    if (!run.ground) {
      run.vy += (run.vy < 0 ? G_UP : G_DOWN) * dt;
      const prev = run.y;
      run.y += run.vy * dt;
      if (run.vy > 0) {
        // land on the first surface crossed on the way down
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

    // world objects
    const body = run.y - BODY;
    for (const p of plats) p.g.setAttribute('transform', `translate(${screenX(p.a)} 0)`);
    for (const w of winds) w.g.setAttribute('transform', `translate(${screenX(w.a)} 0)`);
    for (const d of drops) {
      const x = screenX(d.at);
      d.g.setAttribute('transform', `translate(${x} 0)`);
      if (!d.done && x > RX - 0.95 && x < RX + 0.5 && d.y > run.y - 1.95 && d.y < run.y + 0.15) {
        d.done = true; d.g.remove();
        const burst = el(gFx, 'circle', { cx: x, cy: d.y, r: 0.3, fill: 'none', stroke: COLORS[d.c], 'stroke-width': 0.12, class: 'burst' });
        setTimeout(() => burst.remove(), 500);
        if (need(d.c)) {
          count[d.c]++;
          sfx.ding(d.c, count.reduce((a, b) => a + b, 0));
          renderHUD();
          if (COLORS.every((_, i) => !need(i))) { finished = true; setTimeout(() => cb.onSolved && cb.onSolved(), 900); }
        } else sfx.pop();
      }
    }
    for (const h of hearts3) {
      const x = screenX(h.at);
      h.g.setAttribute('transform', `translate(${x} 0)`);
      if (!h.done && Math.abs(x - RX) < 0.6 && Math.abs(h.y - body) < 0.7) {
        h.done = true; h.g.remove();
        if (hearts < 3) { hearts++; renderHUD(); sfx.success(); } else sfx.ding(0, 3);
      }
    }
    let warnY = null;
    for (const c of clouds) {
      const x = screenX(c.at);
      c.g.setAttribute('transform', `translate(${x} 0)`);
      if (x < -0.8 && x > -0.8 - v * 1.1) warnY = c.y;
      if (!c.done && Math.abs(x - RX) < 0.8 && Math.abs(c.y - body) < 0.9) { c.done = true; hurt(); }
    }
    for (const h of hazards) {
      const x = screenX(h.at);
      h.g.setAttribute('transform', `translate(${x} 0)`);
      if (x < -0.5 && x > -0.5 - v * 1.1) warnY = FLOOR[h.f] - 0.4;
      if (!h.done && Math.abs(x - RX) < 0.55 && Math.abs(run.y - FLOOR[h.f]) < 0.45) { h.done = true; hurt(); run.vy = -V0 * 0.6; run.ground = false; }
    }
    for (const pt of pits) {
      pt.g.setAttribute('transform', `translate(${screenX(pt.a)} 0)`);
      if (run.ground && Math.abs(run.y - FLOOR[0]) < 0.01 && dist > pt.a + 0.25 && dist < pt.b - 0.25) { hurt(); run.vy = -V0; run.ground = false; }
    }
    warn.setAttribute('visibility', warnY !== null ? 'visible' : 'hidden');
    if (warnY !== null) warn.setAttribute('transform', `translate(0 ${warnY})`);
    // forget objects that scrolled off
    for (const arr of [plats, drops, clouds, winds, hearts3, hazards, pits]) for (let k = arr.length - 1; k >= 0; k--) {
      const end = arr[k].b ?? arr[k].at;
      if (screenX(end) > VW + 2) { arr[k].g.remove(); arr.splice(k, 1); }
    }

    gStripes.setAttribute('transform', `translate(${dist % 1.6} 0)`);
    svg.style.transform = shake > 0 ? `translate(${(Math.random() - 0.5) * 6}px, ${(Math.random() - 0.5) * 6}px)` : '';

    // sprite
    run.phase += dt * v * 3.2;
    let src = run.ground ? SPRITES.run[Math.floor(run.phase) % 8] : run.vy < 0 ? SPRITES.jump2 : SPRITES.jump;
    if (inv > 1.2) src = SPRITES.hurt;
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

  raf = requestAnimationFrame(t => { last = t; frame(t); });
  if (/[?&]test\b/.test(location.search)) window.__g3 = { run, drops, clouds, plats, count, L, pressUp, pressDown, hurt, hearts3, hazards, pits, FLOOR, bandCenter, V0, G_UP, speedMul, get dist() { return dist; }, get hearts() { return hearts; } };

  return {
    pause(p) {
      if (p) { cancelAnimationFrame(raf); alive = false; }
      else if (!alive) { alive = true; raf = requestAnimationFrame(t => { last = t; frame(t); }); }
    },
    destroy() {
      alive = false; cancelAnimationFrame(raf);
      window.removeEventListener('keydown', key); window.removeEventListener('keyup', key);
      host.innerHTML = ''; miniHost.innerHTML = '';
    },
  };
}
