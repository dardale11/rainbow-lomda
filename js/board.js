// Games 1 and 2: mirror/drop board rendered as SVG, driven by optics.trace().
import { trace, targetState, solved, COLORS, mirrorAngle } from './optics.js';
import { sfx } from './audio.js';

const NS = 'http://www.w3.org/2000/svg';
const OB_EMOJI = { rock: '🪨', bricks: '🧱', tree: '🌳', cloud: '☁️' };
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
    `<circle cx="${s.x + 0.5}" cy="${s.y + 0.5}" r="0.6" fill="#ffd93d" opacity=".3"/><circle cx="${s.x + 0.5}" cy="${s.y + 0.5}" r="0.44" fill="#ffd93d"/>`);

  lv.obstacles.forEach(o => el(gObj, 'text', { x: o.x + 0.5, y: o.y + 0.5 + ICON * 0.36, 'font-size': ICON, 'text-anchor': 'middle' }, OB_EMOJI[o.k] || '🪨'));

  const dropEls = lv.drops.map(d => {
    const g = el(gObj, 'g', { class: 'drop' });
    el(g, 'circle', { cx: d.x + 0.5, cy: d.y + 0.5, r: 0.45, class: 'glow', fill: '#bfe8ff' });
    el(g, 'path', { d: dropPath(d.x + 0.5, d.y + 0.5, ICON), fill: '#c8ecff', stroke: '#3fa9f5', 'stroke-width': 0.05 });
    return g;
  });

  const targetEls = lv.targets.map(t => {
    const g = el(gObj, 'g', { class: 'target', style: `transform-origin:${t.x + 0.5}px ${t.y + 0.5}px` });
    const glowColor = t.c === 'w' ? '#ffe97a' : COLORS[t.c];
    el(g, 'circle', { cx: t.x + 0.5, cy: t.y + 0.5, r: 0.46, class: 'glow', fill: glowColor });
    if (t.c === 'w') {
      el(g, 'text', { x: t.x + 0.5, y: t.y + 0.5 + ICON * 0.36, 'font-size': ICON, 'text-anchor': 'middle', class: 'plant' }, '🌱');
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
    el(g, 'text', { x: m.x + 0.84, y: m.y + 0.3, 'font-size': 0.24, 'text-anchor': 'middle', class: 'rot' }, '🔄');
    const hit = el(g, 'rect', { x: m.x, y: m.y, width: 1, height: 1, fill: 'transparent', class: 'hit' });
    hit.addEventListener('pointerdown', e => { e.preventDefault(); tap(i); });
    return { g, bar };
  });

  const hand = el(svg, 'text', { 'font-size': 0.8, class: 'hand', 'text-anchor': 'middle', visibility: 'hidden' }, '👆');
  const showHand = i => {
    const m = lv.mirrors[i];
    hand.setAttribute('x', m.x + 0.85); hand.setAttribute('y', m.y + 1.35);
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
      if (plant) plant.textContent = s === 'ok' ? '🌻' : '🌱';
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
