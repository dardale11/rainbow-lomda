// Game 3: rain falls through the rainbow zone. Each drop takes the color of the band it is in.
// Tap a drop while it is in a band that still needs drops to lock it there. Rain gets heavier and faster.
import { COLORS } from './optics.js';
import { sfx } from './audio.js';
import { dropPath } from './board.js';

const NS = 'http://www.w3.org/2000/svg';
const VW = 10, VH = 16;
const CX = 5, CY = 13.6, R0 = 4.85, BW = 0.58; // band i spans [R0-(i+1)BW, R0-i*BW]
const HIT_R = 0.95; // generous finger target around each drop
export const G3_LEVELS = [
  { slots: 3, speed: 1.7, start: 2, max: 4 },
  { slots: 4, speed: 2.3, start: 3, max: 6 },
  { slots: 5, speed: 2.9, start: 4, max: 8 },
];

const el = (p, tag, attrs = {}, html) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (html != null) e.innerHTML = html;
  p.appendChild(e);
  return e;
};
const arcD = r => `M${CX - r} ${CY} A${r} ${r} 0 0 1 ${CX + r} ${CY}`;
const bandMid = i => R0 - (i + 0.5) * BW;

function bandAt(x, y) {
  if (y > CY) return -2;
  const r = Math.hypot(x - CX, y - CY);
  if (r > R0) return -1; // above the bow: clear drop
  const i = Math.floor((R0 - r) / BW);
  return i < 7 ? i : 7; // 7 = inside the bow: bright white
}

export function mountGame3(host, miniHost, levelIdx, speedMul, cb = {}) {
  const L = G3_LEVELS[levelIdx];
  host.innerHTML = '';
  const svg = el(host, 'svg', { viewBox: `0 0 ${VW} ${VH}`, class: 'g3', preserveAspectRatio: 'xMidYMax meet' });

  const gRain = el(svg, 'g', { class: 'rainfx' });
  for (let k = 0; k < 26; k++) {
    const x = Math.random() * VW, y = Math.random() * 9;
    el(gRain, 'line', { x1: x, y1: y, x2: x - 0.12, y2: y + 0.45, style: `animation-delay:${(Math.random() * 1.2).toFixed(2)}s` });
  }
  // sun behind the observer, observer, and the head's shadow pointing at the bow's center
  el(svg, 'circle', { cx: CX, cy: VH + 0.9, r: 1.9, fill: '#ffd93d', opacity: 0.55, class: 'sunpulse', style: `transform-origin:${CX}px ${VH + 0.9}px` });
  el(svg, 'line', { x1: CX, y1: VH - 0.35, x2: CX, y2: CY + 0.05, stroke: '#000', 'stroke-width': 0.4, opacity: 0.13, 'stroke-linecap': 'round' });
  el(svg, 'circle', { cx: CX, cy: CY + 0.95, r: 0.45, fill: '#2b3b5c' });
  el(svg, 'path', { d: `M${CX - 0.65} ${VH - 0.05} Q${CX - 0.65} ${CY + 1.45} ${CX} ${CY + 1.4} Q${CX + 0.65} ${CY + 1.45} ${CX + 0.65} ${VH - 0.05}Z`, fill: '#3a4d74' });

  COLORS.forEach((c, i) => el(svg, 'path', { d: arcD(bandMid(i)), stroke: c, 'stroke-width': BW - 0.04, fill: 'none', opacity: 0.3 }));
  const slots = COLORS.map((c, i) => [...Array(L.slots)].map((_, k) => {
    const a = (Math.PI * (k + 0.5)) / L.slots;
    const r = bandMid(i);
    const x = CX - r * Math.cos(a), y = CY - r * Math.sin(a);
    const e = el(svg, 'circle', { cx: x, cy: y, r: 0.25, class: 'slot want' });
    return { x, y, a, e, full: false };
  }));
  const need = i => i >= 0 && i < 7 && slots[i].some(s => !s.full);
  const total = 7 * L.slots;
  const filledCount = () => slots.flat().filter(s => s.full).length;

  miniHost.innerHTML = '';
  const mini = el(miniHost, 'svg', { viewBox: '0 0 100 54', class: 'mini' });
  const miniArcs = COLORS.map((c, i) => {
    const r = 46 - i * 5.5;
    el(mini, 'path', { d: `M${50 - r} 50 A${r} ${r} 0 0 1 ${50 + r} 50`, stroke: '#fff', opacity: 0.5, 'stroke-width': 4.5, fill: 'none' });
    return el(mini, 'path', { d: `M${50 - r} 50 A${r} ${r} 0 0 1 ${50 + r} 50`, stroke: c, 'stroke-width': 4.5, fill: 'none', pathLength: 1, 'stroke-dasharray': '0 1' });
  });
  const refreshMini = () => miniArcs.forEach((p, i) => p.setAttribute('stroke-dasharray', `${slots[i].filter(s => s.full).length / L.slots} 1`));

  const gDrops = el(svg, 'g');
  const gFx = el(svg, 'g');
  const hand = el(svg, 'text', { 'font-size': 0.9, 'text-anchor': 'middle', class: 'hand', visibility: 'hidden' }, '👆');
  const streakEl = el(svg, 'text', { x: CX, y: 3, 'text-anchor': 'middle', 'font-size': 0.9, 'font-weight': 800, fill: '#fff', class: 'streak', opacity: 0 });

  const drops = [];
  let raf = 0, last = 0, alive = true, nextSpawn = 0, finished = false, firstTap = false, streak = 0;

  function spawn() {
    const needed = COLORS.map((c, i) => i).filter(need);
    if (!needed.length) return;
    let x;
    const aim = Math.random() < 0.75;
    for (let t = 0; t < 40; t++) {
      x = 0.5 + Math.random() * (VW - 1);
      if (!aim) break;
      const dx = Math.abs(x - CX);
      if (needed.some(i => dx < bandMid(i) - 0.15)) break;
    }
    const top = Math.abs(x - CX) < R0 ? CY - Math.sqrt(R0 * R0 - (x - CX) ** 2) : CY;
    const progress = filledCount() / total;
    const v = L.speed * speedMul * (1 + 0.35 * progress) * (0.85 + Math.random() * 0.3);
    const g = el(gDrops, 'g');
    const glow = el(g, 'circle', { r: 0.55, opacity: 0 });
    const body = el(g, 'path', { d: dropPath(0, 0, 0.62), stroke: '#fff', 'stroke-width': 0.06 });
    drops.push({ x, y: Math.max(0.4, top - 1 - Math.random() * 2.5), v, g, glow, body });
  }

  const maxNow = () => Math.round(L.start + (L.max - L.start) * (filledCount() / total));

  function paint(d) {
    const b = bandAt(d.x, d.y);
    const colored = b >= 0 && b < 7;
    const wanted = need(b);
    d.body.setAttribute('fill', colored ? COLORS[b] : b === 7 ? '#ffffff' : '#e6f5ff');
    d.body.setAttribute('opacity', colored || b === 7 ? 1 : 0.85);
    d.glow.setAttribute('fill', colored ? COLORS[b] : '#fff');
    d.glow.setAttribute('opacity', wanted ? 0.45 : 0);
    d.g.setAttribute('transform', `translate(${d.x} ${d.y}) scale(${wanted ? 1.35 : 1})`);
    return wanted;
  }

  function frame(t) {
    if (!alive) return;
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    if (!finished && t > nextSpawn && drops.length < maxNow()) {
      spawn();
      nextSpawn = t + 260 + Math.random() * 420;
    }
    let handTarget = null;
    for (let k = drops.length - 1; k >= 0; k--) {
      const d = drops[k];
      d.y += d.v * dt;
      if (d.y > VH + 0.5) { d.g.remove(); drops.splice(k, 1); continue; }
      if (paint(d) && !handTarget) handTarget = d;
    }
    if (levelIdx === 0 && !firstTap && handTarget) {
      hand.setAttribute('x', handTarget.x + 0.6); hand.setAttribute('y', handTarget.y + 1.3); hand.setAttribute('visibility', 'visible');
    } else hand.setAttribute('visibility', 'hidden');
    raf = requestAnimationFrame(frame);
  }

  function showStreak(n) {
    streakEl.textContent = `✨ רצף ${n}!`;
    streakEl.setAttribute('opacity', 1);
    streakEl.classList.remove('pulse'); void streakEl.getBBox(); streakEl.classList.add('pulse');
    clearTimeout(showStreak.h);
    showStreak.h = setTimeout(() => streakEl.setAttribute('opacity', 0), 900);
  }

  function lockInto(d, b) {
    const ang = Math.atan2(CY - d.y, CX - d.x); // measured from the left, like the slots
    const slot = slots[b].filter(s => !s.full).sort((p, q) => Math.abs(p.a - ang) - Math.abs(q.a - ang))[0];
    slot.full = true;
    const fly = el(gFx, 'path', { d: dropPath(0, 0, 0.62), fill: COLORS[b], stroke: '#fff', 'stroke-width': 0.06, class: 'flying', style: `transform:translate(${d.x}px,${d.y}px)` });
    requestAnimationFrame(() => requestAnimationFrame(() => { fly.style.transform = `translate(${slot.x}px,${slot.y}px) scale(.7)`; }));
    setTimeout(() => { fly.remove(); slot.e.setAttribute('fill', COLORS[b]); slot.e.classList.remove('want'); slot.e.classList.add('filled'); refreshMini(); }, 380);
  }

  function onTap(e) {
    if (finished) return;
    e.preventDefault();
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    // nearest drop under the finger; prefer one that can be locked
    let best = null, bestScore = Infinity;
    for (const d of drops) {
      const dist = Math.hypot(d.x - p.x, d.y - p.y);
      if (dist > HIT_R) continue;
      const score = dist - (need(bandAt(d.x, d.y)) ? 1 : 0);
      if (score < bestScore) { bestScore = score; best = d; }
    }
    if (!best) return;
    if (!firstTap) { firstTap = true; cb.onFirstTap && cb.onFirstTap(); }
    drops.splice(drops.indexOf(best), 1);
    best.g.remove();
    const b = bandAt(best.x, best.y);
    if (need(b)) {
      streak++;
      lockInto(best, b);
      sfx.ding(b, streak);
      // every 5 in a row: a bonus drop fills one more slot in the same band
      if (streak % 5 === 0) {
        showStreak(streak);
        sfx.combo();
        if (need(b)) setTimeout(() => need(b) && lockInto({ x: best.x, y: best.y }, b), 200);
      }
      setTimeout(() => {
        if (!finished && COLORS.every((c, i) => !need(i))) {
          finished = true;
          drops.forEach(d => d.g.remove()); drops.length = 0;
          setTimeout(() => cb.onSolved && cb.onSolved(), 700);
        }
      }, 420);
    } else {
      streak = 0;
      const pop = el(gFx, 'circle', { cx: best.x, cy: best.y, r: 0.3, class: 'bubble' });
      setTimeout(() => pop.remove(), 700);
      sfx.pop();
    }
  }

  host.addEventListener('pointerdown', onTap);
  refreshMini();
  raf = requestAnimationFrame(t => { last = t; nextSpawn = t + 500; frame(t); });

  return {
    pause(p) {
      if (p) { cancelAnimationFrame(raf); alive = false; }
      else if (!alive) { alive = true; raf = requestAnimationFrame(t => { last = t; frame(t); }); }
    },
    destroy() { alive = false; cancelAnimationFrame(raf); host.removeEventListener('pointerdown', onTap); host.innerHTML = ''; },
  };
}
