// Game 3: drops fall through the rainbow zone; each takes the color of the band it is in. Tap to lock it.
import { COLORS } from './optics.js';
import { sfx } from './audio.js';
import { dropPath } from './board.js';

const NS = 'http://www.w3.org/2000/svg';
const VW = 10, VH = 16;
const CX = 5, CY = 13.6, R0 = 4.85, BW = 0.58; // band i spans [R0-(i+1)BW, R0-i*BW]
export const G3_LEVELS = [
  { slots: 2, speed: 0.9 },
  { slots: 3, speed: 1.25 },
  { slots: 4, speed: 1.6 },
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

export function mountGame3(host, miniHost, levelIdx, speedMul, cb = {}) {
  const L = G3_LEVELS[levelIdx];
  host.innerHTML = '';
  const svg = el(host, 'svg', { viewBox: `0 0 ${VW} ${VH}`, class: 'g3', preserveAspectRatio: 'xMidYMax meet' });

  // rain streaks
  const gRain = el(svg, 'g', { class: 'rainfx' });
  for (let k = 0; k < 22; k++) {
    const x = Math.random() * VW, y = Math.random() * 9;
    el(gRain, 'line', { x1: x, y1: y, x2: x - 0.12, y2: y + 0.45, style: `animation-delay:${(Math.random() * 1.2).toFixed(2)}s` });
  }
  // observer, shadow and sun behind
  el(svg, 'circle', { cx: CX, cy: VH + 0.9, r: 1.9, fill: '#ffd93d', opacity: 0.55, class: 'sunpulse', style: `transform-origin:${CX}px ${VH + 0.9}px` });
  el(svg, 'line', { x1: CX, y1: VH - 0.35, x2: CX, y2: CY + 0.05, stroke: '#000', 'stroke-width': 0.4, opacity: 0.13, 'stroke-linecap': 'round' });
  el(svg, 'circle', { cx: CX, cy: CY + 0.95, r: 0.45, fill: '#2b3b5c' });
  el(svg, 'path', { d: `M${CX - 0.65} ${VH - 0.05} Q${CX - 0.65} ${CY + 1.45} ${CX} ${CY + 1.4} Q${CX + 0.65} ${CY + 1.45} ${CX + 0.65} ${VH - 0.05}Z`, fill: '#3a4d74' });

  // faint bands + slots
  COLORS.forEach((c, i) => el(svg, 'path', { d: arcD(bandMid(i)), stroke: c, 'stroke-width': BW - 0.04, fill: 'none', opacity: 0.3 }));
  const slots = COLORS.map((c, i) => [...Array(L.slots)].map((_, k) => {
    const a = (Math.PI * (k + 0.5)) / L.slots;
    const r = bandMid(i);
    const x = CX - r * Math.cos(a), y = CY - r * Math.sin(a);
    const e = el(svg, 'circle', { cx: x, cy: y, r: 0.25, class: 'slot' });
    return { x, y, a, e, full: false };
  }));
  const need = i => slots[i].some(s => !s.full);
  const refreshBlink = () => COLORS.forEach((c, i) => slots[i].forEach(s => s.e.classList.toggle('want', !s.full)));
  refreshBlink();

  // mini progress rainbow in the HUD
  miniHost.innerHTML = '';
  const mini = el(miniHost, 'svg', { viewBox: '0 0 100 54', class: 'mini' });
  const miniArcs = COLORS.map((c, i) => {
    const r = 46 - i * 5.5;
    el(mini, 'path', { d: `M${50 - r} 50 A${r} ${r} 0 0 1 ${50 + r} 50`, stroke: '#fff', opacity: 0.5, 'stroke-width': 4.5, fill: 'none' });
    const p = el(mini, 'path', { d: `M${50 - r} 50 A${r} ${r} 0 0 1 ${50 + r} 50`, stroke: c, 'stroke-width': 4.5, fill: 'none', pathLength: 1, 'stroke-dasharray': '0 1' });
    return p;
  });
  const refreshMini = () => miniArcs.forEach((p, i) => {
    const f = slots[i].filter(s => s.full).length / L.slots;
    p.setAttribute('stroke-dasharray', `${f} 1`);
  });

  const gDrop = el(svg, 'g');
  const glow = el(gDrop, 'circle', { r: 0.55, opacity: 0 });
  const body = el(gDrop, 'path', { d: dropPath(0, 0, 0.62), stroke: '#fff', 'stroke-width': 0.06 });
  const hand = el(svg, 'text', { 'font-size': 0.9, 'text-anchor': 'middle', class: 'hand', visibility: 'hidden' }, '👆');

  let drop = null, raf = 0, last = 0, alive = true, waitUntil = 0, finished = false, firstTap = false;

  function band(x, y) {
    if (y > CY) return -2;
    const r = Math.hypot(x - CX, y - CY);
    if (r > R0) return -1; // above the bow
    const i = Math.floor((R0 - r) / BW);
    return i < 7 ? i : 7; // 7 = inside the bow
  }

  function spawn() {
    const needed = COLORS.map((c, i) => i).filter(need);
    if (!needed.length) return;
    let x;
    for (let t = 0; t < 50; t++) {
      x = 0.4 + Math.random() * (VW - 0.8);
      const dx = Math.abs(x - CX);
      if (needed.some(i => dx < bandMid(i) - 0.1)) break;
    }
    const rOut = R0;
    const top = Math.abs(x - CX) < rOut ? CY - Math.sqrt(rOut * rOut - (x - CX) ** 2) : CY;
    drop = { x, y: Math.max(0.6, top - 1.8), v: L.speed * speedMul };
  }

  function paint() {
    if (!drop) { gDrop.setAttribute('visibility', 'hidden'); return; }
    gDrop.setAttribute('visibility', 'visible');
    const b = band(drop.x, drop.y);
    const colored = b >= 0 && b < 7;
    const wanted = colored && need(b);
    body.setAttribute('fill', colored ? COLORS[b] : b === 7 ? '#ffffff' : '#e6f5ff');
    body.setAttribute('opacity', colored || b === 7 ? 1 : 0.85);
    glow.setAttribute('fill', colored ? COLORS[b] : '#fff');
    glow.setAttribute('opacity', wanted ? 0.45 : 0);
    const sc = wanted ? 1.35 : 1;
    gDrop.setAttribute('transform', `translate(${drop.x} ${drop.y}) scale(${sc})`);
    if (levelIdx === 0 && !firstTap && wanted) {
      hand.setAttribute('x', drop.x + 0.6); hand.setAttribute('y', drop.y + 1.3); hand.setAttribute('visibility', 'visible');
    } else hand.setAttribute('visibility', 'hidden');
  }

  function frame(t) {
    if (!alive) return;
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    if (!drop && !finished && t > waitUntil) spawn();
    if (drop) {
      drop.y += drop.v * dt;
      if (drop.y > VH + 0.5) { drop = null; waitUntil = t + 350; }
    }
    paint();
    raf = requestAnimationFrame(frame);
  }

  function onTap(e) {
    if (!drop || finished) return;
    e.preventDefault();
    if (!firstTap) { firstTap = true; cb.onFirstTap && cb.onFirstTap(); }
    const b = band(drop.x, drop.y);
    const now = performance.now();
    if (b >= 0 && b < 7 && need(b)) {
      const ang = Math.atan2(CY - drop.y, CX - drop.x); // angle from the left, like the slots
      const free = slots[b].filter(s => !s.full).sort((p, q) => Math.abs(p.a - ang) - Math.abs(q.a - ang));
      const slot = free[0];
      slot.full = true;
      const fly = el(svg, 'path', { d: dropPath(0, 0, 0.62), fill: COLORS[b], stroke: '#fff', 'stroke-width': 0.06, class: 'flying', style: `transform:translate(${drop.x}px,${drop.y}px)` });
      requestAnimationFrame(() => requestAnimationFrame(() => { fly.style.transform = `translate(${slot.x}px,${slot.y}px) scale(.7)`; }));
      setTimeout(() => { fly.remove(); slot.e.setAttribute('fill', COLORS[b]); slot.e.classList.add('filled'); refreshBlink(); refreshMini(); }, 380);
      sfx.ding(b);
      drop = null; waitUntil = now + 550;
      if (COLORS.every((c, i) => !need(i))) {
        finished = true;
        setTimeout(() => cb.onSolved && cb.onSolved(), 900);
      }
    } else {
      const pop = el(svg, 'circle', { cx: drop.x, cy: drop.y, r: 0.3, class: 'bubble' });
      setTimeout(() => pop.remove(), 700);
      sfx.pop();
      drop = null; waitUntil = now + 450;
    }
  }

  host.addEventListener('pointerdown', onTap);
  refreshMini();
  raf = requestAnimationFrame(t => { last = t; waitUntil = t + 600; frame(t); });

  return {
    pause(p) { if (p) { cancelAnimationFrame(raf); alive = false; } else if (!alive) { alive = true; raf = requestAnimationFrame(t => { last = t; frame(t); }); } },
    destroy() { alive = false; cancelAnimationFrame(raf); host.removeEventListener('pointerdown', onTap); host.innerHTML = ''; },
  };
}
