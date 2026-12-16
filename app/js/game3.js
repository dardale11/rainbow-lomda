// Game 3: a leprechaun runs in the rain and catches drops. Like in a real rainbow, the color a drop sends to
// the eye depends on its height: high drops are red, low drops are violet. Catch enough drops of every color to
// fill the rainbow. Puddles and low clouds cost a heart.
import { COLORS } from './optics.js';
import { sfx } from './audio.js';
import { dropPath } from './board.js';

const NS = 'http://www.w3.org/2000/svg';
const VW = 10, VH = 16;
const GROUND = 12.2;
const RX = 7.4;                    // runner x (runs left; the sun is behind, on the right)
const STAND_HEAD = 1.55, DUCK_HEAD = 0.85;
const G = 42, JUMP_V = 12.4;       // single jump: head peaks ~1.8 higher; double jump ~3.6
// drop height per color: red highest (needs a double jump), violet lowest (caught while running)
const DROP_Y = [6.95, 7.5, 8.05, 8.6, 9.15, 9.7, 10.25];

const SPRITE_DIR = 'img/lep/';
const SPRITES = {
  run: [...Array(8)].map((_, i) => `${SPRITE_DIR}run${i}.png`),
  jump: SPRITE_DIR + 'jump.png', jump2: SPRITE_DIR + 'jump2.png', duck: SPRITE_DIR + 'duck.png', hurt: SPRITE_DIR + 'hurt.png',
};
Object.values(SPRITES).flat().forEach(src => { const i = new Image(); i.src = src; });

export const G3_LEVELS = [
  { per: 1, speed: 3.2, obstacles: 0.22, kinds: ['puddle'] },
  { per: 2, speed: 3.8, obstacles: 0.3, kinds: ['puddle', 'lowcloud'] },
  { per: 3, speed: 4.5, obstacles: 0.38, kinds: ['puddle', 'lowcloud'] },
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

  // scenery: sun behind (right), hills, ground, rain
  el(svg, 'circle', { cx: VW + 0.4, cy: 8.6, r: 2.2, fill: '#ffd93d', opacity: 0.6, class: 'sunpulse', style: `transform-origin:${VW + 0.4}px 8.6px` });
  const hills = el(svg, 'g', { opacity: 0.5 });
  for (let k = 0; k < 4; k++) el(hills, 'ellipse', { cx: k * 5, cy: GROUND + 0.4, rx: 3.4, ry: 1.6, fill: '#7fcf6a' });
  el(svg, 'rect', { x: -1, y: GROUND, width: VW + 2, height: VH - GROUND + 6, fill: '#6cc95a' });
  const gStripes = el(svg, 'g');
  for (let k = 0; k < 8; k++) el(gStripes, 'rect', { x: k * 1.6 - 1.6, y: GROUND + 0.35, width: 0.7, height: 0.12, rx: 0.06, fill: '#58b548' });
  const gRain = el(svg, 'g', { class: 'rainfx' });
  for (let k = 0; k < 18; k++) {
    const x = Math.random() * VW, y = 2 + Math.random() * 8;
    el(gRain, 'line', { x1: x, y1: y, x2: x - 0.12, y2: y + 0.45, style: `animation-delay:${(Math.random() * 1.2).toFixed(2)}s` });
  }
  // height guide on the left edge: which color lives at which height
  const gGuide = el(svg, 'g', { opacity: 0.55 });
  COLORS.forEach((c, i) => el(gGuide, 'rect', { x: 0, y: DROP_Y[i] - 0.27, width: 0.16, height: 0.54, fill: c }));

  const gWorld = el(svg, 'g');
  const gFx = el(svg, 'g');

  // runner sprite (pre-rendered frames)
  const K = STAND_HEAD / (116 - 59.5);
  const SW = 100 * K, SH = 120 * K;
  const shadow = el(svg, 'ellipse', { cx: RX, cy: GROUND + 0.06, rx: 0.5, ry: 0.09, fill: '#000', opacity: 0.16 });
  const sprite = el(svg, 'image', { width: SW, height: SH, href: SPRITES.run[0] });

  // HUD: hearts + rainbow progress (each band fills as drops of that color are caught)
  miniHost.innerHTML = '';
  const hud = document.createElement('div'); hud.className = 'g3hud';
  hud.innerHTML = `<div class="hearts"></div>`;
  miniHost.appendChild(hud);
  const mini = el(miniHost, 'svg', { viewBox: '0 0 100 54', class: 'mini lg' });
  const miniArcs = COLORS.map((c, i) => {
    const r = 46 - i * 5.5;
    el(mini, 'path', { d: `M${50 - r} 50 A${r} ${r} 0 0 1 ${50 + r} 50`, stroke: '#fff', opacity: 0.55, 'stroke-width': 4.5, fill: 'none' });
    return el(mini, 'path', { d: `M${50 - r} 50 A${r} ${r} 0 0 1 ${50 + r} 50`, stroke: c, 'stroke-width': 4.5, fill: 'none', pathLength: 1, 'stroke-dasharray': '0 1', class: 'miniarc' });
  });
  const heartsEl = hud.querySelector('.hearts');

  const count = COLORS.map(() => 0);
  const need = c => count[c] < L.per;
  let hearts = 3, inv = 0;
  const run = { y: GROUND, vy: 0, jumps: 0, duck: false, phase: 0 };
  const things = [];
  let nextGap = 1.5, travelled = 0, lastKind = 'drop';
  let raf = 0, last = 0, alive = true, finished = false;

  function renderHUD() {
    heartsEl.innerHTML = [0, 1, 2].map(k => `<span class="${k < hearts ? '' : 'lost'}">❤️</span>`).join('');
    miniArcs.forEach((p, i) => p.setAttribute('stroke-dasharray', `${count[i] / L.per} 1`));
  }
  renderHUD();

  function spawn() {
    const obstacle = lastKind === 'drop' && Math.random() < L.obstacles;
    const g = el(gWorld, 'g');
    let kind, color = -1;
    if (obstacle) {
      kind = L.kinds[Math.floor(Math.random() * L.kinds.length)];
      if (kind === 'puddle') el(g, 'ellipse', { cx: 0, cy: GROUND + 0.08, rx: 0.62, ry: 0.16, fill: '#3fa9f5', opacity: 0.85 });
      else {
        el(g, 'ellipse', { cx: 0, cy: 10.2, rx: 0.85, ry: 0.42, fill: '#8a96ab' });
        el(g, 'ellipse', { cx: 0.35, cy: 9.95, rx: 0.5, ry: 0.35, fill: '#9aa6ba' });
      }
    } else {
      kind = 'drop';
      const needed = COLORS.map((_, i) => i).filter(need);
      color = needed.length && Math.random() < 0.8 ? needed[Math.floor(Math.random() * needed.length)] : Math.floor(Math.random() * 7);
      const y = DROP_Y[color];
      el(g, 'circle', { cx: 0, cy: y, r: 0.42, fill: COLORS[color], opacity: 0.3, class: 'dglow' });
      el(g, 'path', { d: dropPath(0, y, 0.62), fill: COLORS[color], stroke: '#fff', 'stroke-width': 0.06 });
    }
    lastKind = kind;
    things.push({ kind, color, x: -1.2, g, done: false });
    return kind;
  }

  const headY = () => run.y - (run.duck && run.y >= GROUND - 0.001 ? DUCK_HEAD : STAND_HEAD);

  function caught(o) {
    o.done = true;
    const y = DROP_Y[o.color];
    o.g.remove();
    const burst = el(gFx, 'circle', { cx: o.x, cy: y, r: 0.3, fill: 'none', stroke: COLORS[o.color], 'stroke-width': 0.12, class: 'burst' });
    setTimeout(() => burst.remove(), 500);
    if (need(o.color)) {
      count[o.color]++;
      sfx.ding(o.color, count.reduce((a, b) => a + b, 0));
      renderHUD();
      if (COLORS.every((_, i) => !need(i))) { finished = true; setTimeout(() => cb.onSolved && cb.onSolved(), 900); }
    } else sfx.pop();
  }

  function hurt() {
    if (inv > 0 || finished) return;
    hearts--; inv = 1.1;
    sfx.bonk();
    renderHUD();
    if (hearts <= 0) { finished = true; setTimeout(() => cb.onFail && cb.onFail(), 700); }
  }

  function jump() {
    if (finished) return;
    if (run.y >= GROUND - 0.001) { run.vy = -JUMP_V; run.jumps = 1; run.duck = false; sfx.rotate(); }
    else if (run.jumps === 1) { run.vy = -JUMP_V; run.jumps = 2; sfx.tap(); }
  }

  function frame(t) {
    if (!alive) return;
    const dt = Math.min(0.04, (t - last) / 1000 || 0);
    last = t;
    const v = finished ? 0 : L.speed * speedMul;
    const dx = v * dt;
    travelled += dx;
    nextGap -= dx;
    if (nextGap <= 0 && !finished) {
      const k = spawn();
      nextGap = k === 'drop' ? 2.4 + Math.random() * 1.8 : 3.6 + Math.random() * 1.2;
    }

    run.vy += G * dt; run.y += run.vy * dt;
    if (run.y >= GROUND) { run.y = GROUND; run.vy = 0; run.jumps = 0; }
    if (inv > 0) inv -= dt;

    const hy = headY();
    // catch box: from a bit above the head (the raised net) down to the feet
    const top = hy - 0.75, bottom = run.y;
    for (let k = things.length - 1; k >= 0; k--) {
      const o = things[k];
      o.x += dx;
      o.g.setAttribute('transform', `translate(${o.x} 0)`);
      if (!o.done) {
        if (o.kind === 'drop') {
          const y = DROP_Y[o.color];
          if (o.x > RX - 0.95 && o.x < RX + 0.35 && y > top && y < bottom) caught(o);
        } else if (Math.abs(o.x - RX) < 0.5) {
          const hit = o.kind === 'puddle' ? run.y > GROUND - 0.25 : hy > 9.65 && hy < 11.0;
          if (hit) { o.done = true; hurt(); }
        }
      }
      if (o.x > VW + 1.5) { o.g.remove(); things.splice(k, 1); }
    }

    gStripes.setAttribute('transform', `translate(${travelled % 1.6} 0)`);
    hills.setAttribute('transform', `translate(${(travelled * 0.3) % 5} 0)`);

    const onGround = run.y >= GROUND - 0.001;
    run.phase += dt * (v ? v * 3.4 : 0);
    let src;
    if (inv > 0.75) src = SPRITES.hurt;
    else if (!onGround) src = run.jumps === 2 ? SPRITES.jump2 : SPRITES.jump;
    else if (run.duck) src = SPRITES.duck;
    else src = SPRITES.run[Math.floor(run.phase) % 8];
    if (sprite.getAttribute('href') !== src) sprite.setAttribute('href', src);
    sprite.setAttribute('x', RX - 52 * K);
    sprite.setAttribute('y', run.y - 116 * K);
    const air = Math.min(1, (GROUND - run.y) / 4);
    shadow.setAttribute('rx', 0.5 * (1 - air * 0.5)); shadow.setAttribute('opacity', 0.16 * (1 - air * 0.6));
    sprite.setAttribute('opacity', inv > 0 && inv <= 0.75 && Math.floor(inv * 10) % 2 ? 0.4 : 1);

    raf = requestAnimationFrame(frame);
  }

  // controls: top part = jump (again in the air = double jump), bottom part = duck while held
  function down(e) {
    if (finished) return;
    e.preventDefault();
    const r = host.getBoundingClientRect();
    if (e.clientY - r.top < r.height * 0.6) jump();
    else run.duck = true;
  }
  const up = () => { run.duck = false; };
  const key = e => {
    if (e.repeat) return;
    if (e.type === 'keydown' && (e.key === 'ArrowUp' || e.key === ' ')) { e.preventDefault(); jump(); }
    if (e.key === 'ArrowDown') run.duck = e.type === 'keydown';
  };
  host.addEventListener('pointerdown', down);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  window.addEventListener('keydown', key);
  window.addEventListener('keyup', key);
  raf = requestAnimationFrame(t => { last = t; frame(t); });
  if (/[?&]test\b/.test(location.search)) window.__g3 = { things, run, L, speedMul, jump, count, DROP_Y, RX, GROUND, STAND_HEAD, G, JUMP_V, get hearts() { return hearts; } };

  return {
    pause(p) {
      if (p) { cancelAnimationFrame(raf); alive = false; }
      else if (!alive) { alive = true; raf = requestAnimationFrame(t => { last = t; frame(t); }); }
    },
    destroy() {
      alive = false; cancelAnimationFrame(raf);
      host.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      window.removeEventListener('keydown', key); window.removeEventListener('keyup', key);
      host.innerHTML = ''; miniHost.innerHTML = '';
    },
  };
}
