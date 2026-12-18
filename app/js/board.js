// Games 1 and 2: mirror/drop board rendered as SVG, driven by optics.trace().
import { trace, targetState, solved, COLORS, mirrorAngle } from './optics.js';
import { sfx } from './audio.js';
import { iconAt } from './icons.js';

const NS = 'http://www.w3.org/2000/svg';
const INK = '#1f2a44', LW = 0.05;
// obstacles drawn in the same ink-outline style as the leprechaun (cell-centered at cx, cy)
const OBST = {
  rock: (x, y) => `<path d="M${x - 0.34} ${y + 0.28} Q${x - 0.4} ${y - 0.05} ${x - 0.15} ${y - 0.22} Q${x + 0.1} ${y - 0.35} ${x + 0.3} ${y - 0.12} Q${x + 0.42} ${y + 0.12} ${x + 0.32} ${y + 0.28}Z" fill="#a7b0bf" stroke="${INK}" stroke-width="${LW}" stroke-linejoin="round"/><path d="M${x - 0.12} ${y - 0.1} q0.1 -0.06 0.2 0" stroke="#fff" stroke-width="0.04" fill="none" stroke-linecap="round"/>`,
  bricks: (x, y) => `<rect x="${x - 0.36}" y="${y - 0.3}" width="0.72" height="0.6" rx="0.06" fill="#e0734f" stroke="${INK}" stroke-width="${LW}"/><path d="M${x - 0.36} ${y - 0.1} h0.72 M${x - 0.36} ${y + 0.1} h0.72 M${x} ${y - 0.3} v0.2 M${x - 0.18} ${y - 0.1} v0.2 M${x + 0.18} ${y - 0.1} v0.2 M${x} ${y + 0.1} v0.2" stroke="${INK}" stroke-width="0.03"/>`,
  tree: (x, y) => `<rect x="${x - 0.06}" y="${y + 0.05}" width="0.12" height="0.28" fill="#9a6a3c" stroke="${INK}" stroke-width="${LW}"/><circle cx="${x}" cy="${y - 0.1}" r="0.28" fill="#4cb85c" stroke="${INK}" stroke-width="${LW}"/>`,
  cloud: (x, y) => `<path d="M${x - 0.34} ${y + 0.16} a0.16 0.16 0 0 1 0.04 -0.3 a0.2 0.2 0 0 1 0.36 -0.1 a0.18 0.18 0 0 1 0.3 0.12 a0.14 0.14 0 0 1 0 0.28Z" fill="#fff" stroke="${INK}" stroke-width="${LW}" stroke-linejoin="round"/>`,
};
const plantSVG = (x, y, lit) => lit
  ? `<path d="M${x} ${y + 0.35} V${y + 0.02}" stroke="#3c9a4d" stroke-width="0.07"/>${[...Array(8)].map((_, k) => { const a = k * Math.PI / 4; return `<ellipse cx="${x + Math.cos(a) * 0.2}" cy="${y - 0.12 + Math.sin(a) * 0.2}" rx="0.1" ry="0.06" transform="rotate(${k * 45} ${x + Math.cos(a) * 0.2} ${y - 0.12 + Math.sin(a) * 0.2})" fill="#ffd93d" stroke="${INK}" stroke-width="0.025"/>`; }).join('')}<circle cx="${x}" cy="${y - 0.12}" r="0.12" fill="#8a5a33" stroke="${INK}" stroke-width="0.03"/>`
  : `<path d="M${x} ${y + 0.32} V${y - 0.02}" stroke="#3c9a4d" stroke-width="0.07" stroke-linecap="round"/><path d="M${x} ${y} q-0.28 -0.04 -0.3 -0.26 q0.24 0 0.3 0.26Z M${x} ${y - 0.04} q0.24 -0.08 0.28 -0.3 q-0.26 0.02 -0.28 0.3Z" fill="#7fd36b" stroke="${INK}" stroke-width="0.035"/><path d="M${x - 0.22} ${y + 0.32} h0.44" stroke="#8a5a33" stroke-width="0.06" stroke-linecap="round"/>`;
export const ICON = 0.72; // one size for every board icon; the sun is bigger

export function flowerSVG(x, y, color, size = ICON) {
  const r = size / 2, pr = r * 0.42, pd = r * 0.5;
  let petals = '';
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    petals += `<circle cx="${x + Math.cos(a) * pd}" cy="${y + Math.sin(a) * pd}" r="${pr}" fill="${color}" stroke="#fff" stroke-width="${size * 0.04}"/>`;
  }
  return `${petals}<circle cx="${x}" cy="${y}" r="${r * 0.36}" fill="#fff6c9" stroke="${color}" stroke-width="${size * 0.05}"/>`;
}

export function dropPath(x, y, h) {
  const w = h * 0.62;
  return `M${x} ${y - h / 2} C ${x + w * 0.3} ${y - h * 0.15}, ${x + w / 2} ${y}, ${x + w / 2} ${y + h * 0.15} A${w / 2} ${w / 2} 0 0 1 ${x - w / 2} ${y + h * 0.15} C ${x - w / 2} ${y} ${x - w * 0.3} ${y - h * 0.15} ${x} ${y - h / 2}Z`;
}

const el = (p, tag, attrs = {}, html) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (html != null) e.innerHTML = html;
  p.appendChild(e);
  return e;
};

/**
 * Mounts a level into `host`. Returns {destroy, hint}.
 * cb.onSolved() when finished; cb.onFirstTap() once.
 */
export function mountBoard(host, levelData, cb = {}) {
  const lv = JSON.parse(JSON.stringify(levelData));
  const angles = lv.mirrors.map(m => mirrorAngle(m.s));
  host.innerHTML = '';
  const svg = el(host, 'svg', { viewBox: `-0.1 -0.1 ${lv.w + 0.2} ${lv.h + 0.2}`, class: 'board' });

  const gGrid = el(svg, 'g', { class: 'grid' });
  el(gGrid, 'rect', { x: 0, y: 0, width: lv.w, height: lv.h, rx: 0.25, fill: 'rgba(255,255,255,.35)' });
  for (let i = 1; i < lv.w; i++) el(gGrid, 'line', { x1: i, y1: 0, x2: i, y2: lv.h });
  for (let j = 1; j < lv.h; j++) el(gGrid, 'line', { x1: 0, y1: j, x2: lv.w, y2: j });

  const gRays = el(svg, 'g', { class: 'rays' });
  const gFx = el(svg, 'g');
  const gObj = el(svg, 'g');

  // sun
  const s = lv.sun;
  el(gObj, 'g', { class: 'sunpulse', style: `transform-origin:${s.x + 0.5}px ${s.y + 0.5}px` },
    `<circle cx="${s.x + 0.5}" cy="${s.y + 0.5}" r="0.5" fill="#ffd93d" opacity=".3"/><circle cx="${s.x + 0.5}" cy="${s.y + 0.5}" r="0.38" fill="#ffd93d" stroke="${INK}" stroke-width="${LW}"/>`);

  lv.obstacles.forEach(o => el(gObj, 'g', {}, (OBST[o.k] || OBST.rock)(o.x + 0.5, o.y + 0.5)));

  const dropEls = lv.drops.map(d => {
    const g = el(gObj, 'g', { class: 'drop' });
    el(g, 'circle', { cx: d.x + 0.5, cy: d.y + 0.5, r: 0.45, class: 'glow', fill: '#bfe8ff' });
    el(g, 'path', { d: dropPath(d.x + 0.5, d.y + 0.5, ICON), fill: '#bfe6ff', stroke: '#3fa9f5', 'stroke-width': 0.06 });
    return g;
  });

  const targetEls = lv.targets.map(t => {
    const g = el(gObj, 'g', { class: 'target', style: `transform-origin:${t.x + 0.5}px ${t.y + 0.5}px` });
    const glowColor = t.c === 'w' ? '#ffe97a' : COLORS[t.c];
    el(g, 'circle', { cx: t.x + 0.5, cy: t.y + 0.5, r: 0.46, class: 'glow', fill: glowColor });
    if (t.c === 'w') {
      el(g, 'g', { class: 'plant' }, plantSVG(t.x + 0.5, t.y + 0.5, false));
    } else {
      el(g, 'g', { class: 'flower' }, flowerSVG(t.x + 0.5, t.y + 0.5, COLORS[t.c]));
    }
    el(g, 'circle', { cx: t.x + 0.5, cy: t.y + 0.5, r: 0.44, class: 'ring', fill: 'none', stroke: glowColor, 'stroke-width': 0.05, 'stroke-dasharray': '0.12 0.1' });
    return g;
  });

  const mirrorEls = lv.mirrors.map((m, i) => {
    const cx = m.x + 0.5, cy = m.y + 0.5;
    const g = el(gObj, 'g', { class: 'mirror' });
    el(g, 'rect', { x: m.x + 0.06, y: m.y + 0.06, width: 0.88, height: 0.88, rx: 0.2, class: 'pad' });
    const bar = el(g, 'g', { class: 'bar', style: `transform-origin:${cx}px ${cy}px; transform: rotate(${angles[i]}deg)` });
    el(bar, 'rect', { x: cx - 0.46, y: cy - 0.06, width: 0.92, height: 0.12, rx: 0.06, fill: '#e8f4ff', stroke: '#1f2a44', 'stroke-width': 0.05 });
    el(g, 'g', { class: 'rot' }, `<circle cx="${m.x + 0.08}" cy="${m.y + 0.08}" r="0.2" fill="#fff" stroke="#c9d3e6" stroke-width="0.03"/>${iconAt('rotate', m.x + 0.08, m.y + 0.08, 0.28, INK, 2.8)}`);
    const hit = el(g, 'rect', { x: m.x, y: m.y, width: 1, height: 1, fill: 'transparent', class: 'hit' });
    hit.addEventListener('pointerdown', e => { e.preventDefault(); tap(i); });
    return { g, bar };
  });

  // outer group is positioned, inner group bobs (a CSS animation must never sit on a positioned group)
  const hand = el(svg, 'g', { visibility: 'hidden' });
  el(hand, 'g', { class: 'hand' }, iconAt('hand', 0, 0, 0.9));
  const showHand = i => {
    const m = lv.mirrors[i];
    hand.setAttribute('transform', `translate(${m.x + 0.75} ${m.y + 1.05})`);
    hand.setAttribute('visibility', 'visible');
  };
  if (lv.tutorial) showHand(0);

  let prevState = null, done = false, tapped = false;

  function render() {
    const res = trace(lv);
    gRays.innerHTML = '';
    for (const sg of res.segs) {
      const [a, b] = [sg.a, sg.b];
      if (sg.c === 'w') {
        el(gRays, 'line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: sg.inside ? 'ray-w-in' : 'ray-w-glow' });
        if (!sg.inside) el(gRays, 'line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: 'ray-w' });
      } else {
        el(gRays, 'line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: COLORS[sg.c], class: 'ray-c-glow' });
        el(gRays, 'line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: COLORS[sg.c], class: 'ray-c' });
      }
    }
    gFx.innerHTML = '';
    res.blocked.forEach(p => el(gFx, 'circle', { cx: p[0], cy: p[1], r: 0.12, class: 'puff' }));
    dropEls.forEach((g, i) => g.classList.toggle('lit', res.dropsLit.includes(i)));
    const st = targetState(lv, res);
    st.forEach((s, i) => {
      const g = targetEls[i];
      g.classList.toggle('ok', s === 'ok');
      g.classList.toggle('dark', s === 'dark');
      const plant = g.querySelector('.plant');
      if (plant && plant.dataset.lit !== String(s === 'ok')) { plant.dataset.lit = String(s === 'ok'); plant.innerHTML = plantSVG(lv.targets[i].x + 0.5, lv.targets[i].y + 0.5, s === 'ok'); }
      if (prevState && prevState[i] !== s) {
        if (s === 'wrong') { g.classList.remove('shake'); void g.getBBox(); g.classList.add('shake'); sfx.shake(); }
        if (s === 'ok' && lv.targets.length > 1) sfx.ding(lv.targets[i].c === 'w' ? 2 : lv.targets[i].c);
      }
    });
    prevState = st;
    if (!done && solved(lv, res)) {
      done = true;
      host.classList.add('solved');
      setTimeout(() => cb.onSolved && cb.onSolved(), 350);
    }
  }

  function tap(i) {
    if (done) return;
    if (!tapped) { tapped = true; cb.onFirstTap && cb.onFirstTap(); }
    hand.setAttribute('visibility', 'hidden');
    mirrorEls.forEach(m => m.g.classList.remove('hinted'));
    angles[i] += 45;
    lv.mirrors[i].s = (lv.mirrors[i].s + 1) % 4;
    mirrorEls[i].bar.style.transform = `rotate(${angles[i]}deg)`;
    sfx.rotate();
    render();
  }

  function hint() {
    if (done) return;
    const i = lv.mirrors.findIndex((m, k) => !m.decoy && m.s !== lv.solution[k]);
    if (i < 0) return;
    mirrorEls[i].g.classList.add('hinted');
    showHand(i);
  }

  render();
  return { hint, destroy() { host.innerHTML = ''; host.classList.remove('solved'); } };
}
