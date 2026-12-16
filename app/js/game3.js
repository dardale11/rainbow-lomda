// Game 3: a runner. The sun is behind the runner; rain drops hang ahead. Each drop sends its colors back
// toward the runner at different angles, so the color that reaches the runner's eye depends on the eye's height
// when the drop is at the "sight point". Low eye (steep angle) = red, high eye = violet, like a real drop.
// The color only shows when it reaches the eye. The game asks for a random missing color; wrong colors and
// obstacles cost a heart.
import { COLORS, COLOR_NAMES } from './optics.js';
import { sfx } from './audio.js';
import { dropPath } from './board.js';

const NS = 'http://www.w3.org/2000/svg';
const VW = 10, VH = 16;
const GROUND = 12.2;
const RX = 7.4;                 // runner x (runs left, the sun is behind on the right)
const SIGHT = RX - 2.6;         // a drop is "seen" when it reaches this x
const DROP_Y = 3.7;
const FAN_LOW = 10.2, FAN_HIGH = 7.1; // eye heights covered by the fan: red at FAN_LOW ... violet at FAN_HIGH
const STAND_HEAD = 1.55, DUCK_HEAD = 0.85;
const G = 42, JUMP_V = 12.4;

const SPRITE_DIR = 'img/lep/';
const SPRITES = {
  run: [...Array(8)].map((_, i) => `${SPRITE_DIR}run${i}.png`),
  jump: SPRITE_DIR + 'jump.png', jump2: SPRITE_DIR + 'jump2.png', duck: SPRITE_DIR + 'duck.png', hurt: SPRITE_DIR + 'hurt.png',
};
// preload so frame swaps never flash
Object.values(SPRITES).flat().forEach(src => { const i = new Image(); i.src = src; });

export const G3_LEVELS = [
  { colors: 4, speed: 3.2, obstacles: 0 },
  { colors: 7, speed: 3.9, obstacles: 0.3, kinds: ['puddle'] },
  { colors: 7, speed: 4.7, obstacles: 0.45, kinds: ['puddle', 'lowcloud'] },
];

const el = (p, tag, attrs = {}, html) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (html != null) e.innerHTML = html;
  p.appendChild(e);
  return e;
};
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function colorAtEye(headY) {
  if (headY > FAN_LOW || headY < FAN_HIGH) return -1;
  return Math.min(6, Math.floor(((FAN_LOW - headY) / (FAN_LOW - FAN_HIGH)) * 7));
}

export function mountGame3(host, miniHost, levelIdx, speedMul, cb = {}) {
  const L = G3_LEVELS[levelIdx];
  host.innerHTML = '';
  const svg = el(host, 'svg', { viewBox: `0 0 ${VW} ${VH}`, class: 'g3 runner', preserveAspectRatio: 'xMidYMax meet' });

  // background: sky, sun behind (right), hills, ground
  el(svg, 'circle', { cx: VW + 0.4, cy: 8.6, r: 2.2, fill: '#ffd93d', opacity: 0.6, class: 'sunpulse', style: `transform-origin:${VW + 0.4}px 8.6px` });
  const hills = el(svg, 'g', { opacity: 0.5 });
  for (let k = 0; k < 4; k++) el(hills, 'ellipse', { cx: k * 5, cy: GROUND + 0.4, rx: 3.4, ry: 1.6, fill: '#7fcf6a' });
  el(svg, 'rect', { x: -1, y: GROUND, width: VW + 2, height: VH - GROUND, fill: '#6cc95a' });
  const gStripes = el(svg, 'g');
  for (let k = 0; k < 8; k++) el(gStripes, 'rect', { x: k * 1.6, y: GROUND + 0.35, width: 0.7, height: 0.12, rx: 0.06, fill: '#58b548' });
  const gRain = el(svg, 'g', { class: 'rainfx' });
  for (let k = 0; k < 18; k++) {
    const x = Math.random() * 6, y = 2 + Math.random() * 8;
    el(gRain, 'line', { x1: x, y1: y, x2: x - 0.12, y2: y + 0.45, style: `animation-delay:${(Math.random() * 1.2).toFixed(2)}s` });
  }

  const gWorld = el(svg, 'g');
  const gFx = el(svg, 'g');

  // runner: pre-rendered leprechaun frames (tools/sprites); we only swap images, like a GIF
  const K = STAND_HEAD / (116 - 59.5);       // sprite units -> world units (head center to feet)
  const SW = 100 * K, SH = 120 * K;
  const shadow = el(svg, 'ellipse', { cx: RX, cy: GROUND + 0.06, rx: 0.5, ry: 0.09, fill: '#000', opacity: 0.16 });
  const sprite = el(svg, 'image', { width: SW, height: SH, href: SPRITES.run[0] });
  const gRun = sprite;
  // HUD: hearts, target color, mini rainbow
  miniHost.innerHTML = '';
  const hud = document.createElement('div'); hud.className = 'g3hud';
  hud.innerHTML = `<div class="hearts"></div><div class="target"><span class="sw"></span><b></b></div>`;
  miniHost.appendChild(hud);
  const mini = el(miniHost, 'svg', { viewBox: '0 0 100 54', class: 'mini' });
  const miniArcs = COLORS.map((c, i) => {
    const r = 46 - i * 5.5;
    el(mini, 'path', { d: `M${50 - r} 50 A${r} ${r} 0 0 1 ${50 + r} 50`, stroke: '#fff', opacity: 0.5, 'stroke-width': 4.5, fill: 'none' });
    return el(mini, 'path', { d: `M${50 - r} 50 A${r} ${r} 0 0 1 ${50 + r} 50`, stroke: c, 'stroke-width': 4.5, fill: 'none', pathLength: 1, 'stroke-dasharray': '0 1', class: 'miniarc' });
  });
  const heartsEl = hud.querySelector('.hearts'), targetEl = hud.querySelector('.target');

  // state
  const todo = shuffle([0, 1, 2, 3, 4, 5, 6]).slice(0, L.colors);
  const got = new Set();
  let target = todo[0];
  let hearts = 3, inv = 0;
  const run = { y: GROUND, vy: 0, jumps: 0, duck: false, phase: 0 };
  const things = []; // {kind:'drop'|'puddle'|'lowcloud', x, g, seen}
  let nextGap = 2.5, travelled = 0;
  let raf = 0, last = 0, alive = true, finished = false;

  function renderHUD() {
    heartsEl.innerHTML = [0, 1, 2].map(k => `<span class="${k < hearts ? '' : 'lost'}">❤️</span>`).join('');
    targetEl.querySelector('.sw').style.background = COLORS[target];
    targetEl.querySelector('b').textContent = COLOR_NAMES[target];
    targetEl.classList.remove('pop'); void targetEl.offsetWidth; targetEl.classList.add('pop');
    miniArcs.forEach((p, i) => p.setAttribute('stroke-dasharray', got.has(i) ? '1 1' : '0 1'));
  }
  renderHUD();
  cb.onTarget && cb.onTarget(target, true);

  function spawn() {
    const roll = Math.random();
    const kind = L.obstacles && roll < L.obstacles ? L.kinds[Math.floor(Math.random() * L.kinds.length)] : 'drop';
    const g = el(gWorld, 'g');
    if (kind === 'drop') {
      el(g, 'ellipse', { cx: 0, cy: DROP_Y - 1.05, rx: 0.95, ry: 0.42, fill: '#dfe8f3' });
      el(g, 'ellipse', { cx: 0.45, cy: DROP_Y - 1.25, rx: 0.6, ry: 0.4, fill: '#eef3f9' });
      el(g, 'path', { d: dropPath(0, DROP_Y, 0.62), fill: '#e6f5ff', stroke: '#3fa9f5', 'stroke-width': 0.05, class: 'dbody' });
    } else if (kind === 'puddle') {
      el(g, 'ellipse', { cx: 0, cy: GROUND + 0.08, rx: 0.62, ry: 0.16, fill: '#3fa9f5', opacity: 0.85 });
    } else {
      el(g, 'ellipse', { cx: 0, cy: 10.2, rx: 0.85, ry: 0.42, fill: '#8a96ab' });
      el(g, 'ellipse', { cx: 0.35, cy: 9.95, rx: 0.5, ry: 0.35, fill: '#9aa6ba' });
    }
    things.push({ kind, x: -1.2, g, seen: false });
    return kind;
  }

  function headY() { return run.y - (run.duck && run.y >= GROUND - 0.001 ? DUCK_HEAD : STAND_HEAD); }

  function catchColor(t) {
    const hy = headY();
    const c = colorAtEye(hy);
    if (c < 0) return;
    // the ray from the drop to the eye lights up in the color that reached it
    const ray = el(gFx, 'line', { x1: t.x, y1: DROP_Y + 0.2, x2: RX - 0.1, y2: hy, stroke: COLORS[c], 'stroke-width': 0.14, 'stroke-linecap': 'round', class: 'flashray' });
    const lbl = el(gFx, 'text', { x: RX - 0.3, y: hy - 0.6, 'font-size': 0.55, 'text-anchor': 'middle', 'font-weight': 800, fill: COLORS[c], class: 'flashlbl' }, COLOR_NAMES[c]);
    setTimeout(() => { ray.remove(); lbl.remove(); }, 650);
    const db = t.g.querySelector('.dbody'); db.setAttribute('fill', COLORS[c]);
    if (c === target) {
      got.add(c);
      sfx.ding(c, got.size);
      cb.onCatch && cb.onCatch(c, true);
      const left = todo.filter(k => !got.has(k));
      if (!left.length) { finished = true; renderHUD(); setTimeout(() => cb.onSolved && cb.onSolved(), 900); return; }
      target = left[Math.floor(Math.random() * left.length)];
      renderHUD();
      setTimeout(() => cb.onTarget && cb.onTarget(target, false), 700);
    } else {
      cb.onCatch && cb.onCatch(c, false);
      hurt();
    }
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
      // after an obstacle, leave room to land before the next drop reaches the sight point (no unfair double hits)
      nextGap = k === 'drop' ? 3.2 + Math.random() * 2.2 : 6.2 + Math.random() * 1.5;
    }

    // runner physics
    run.vy += G * dt; run.y += run.vy * dt;
    if (run.y >= GROUND) { run.y = GROUND; run.vy = 0; run.jumps = 0; }
    if (inv > 0) inv -= dt;

    for (let k = things.length - 1; k >= 0; k--) {
      const o = things[k];
      o.x += dx;
      o.g.setAttribute('transform', `translate(${o.x} 0)`);
      if (o.kind === 'drop' && !o.seen) {
        o.g.classList.toggle('near', o.x > SIGHT - 1.4);
        if (o.x >= SIGHT) { o.seen = true; o.g.classList.remove('near'); catchColor(o); }
      }
      if (o.kind !== 'drop' && !o.seen && Math.abs(o.x - RX) < 0.55) {
        const hy = headY();
        const hit = o.kind === 'puddle' ? run.y > GROUND - 0.25 : hy > 9.65 && hy < 11.0;
        if (hit) { o.seen = true; hurt(); }
      }
      if (o.x > VW + 1.5) { o.g.remove(); things.splice(k, 1); }
    }

    // scenery
    gStripes.setAttribute('transform', `translate(${travelled % 1.6} 0)`);
    hills.setAttribute('transform', `translate(${(travelled * 0.3) % 5} 0)`);

    // draw runner: pick a frame, ~12 fps while running
    const onGround = run.y >= GROUND - 0.001;
    const ducking = run.duck && onGround;
    run.phase += dt * (v ? v * 3.4 : 0);
    let src;
    if (inv > 0.75) src = SPRITES.hurt;
    else if (!onGround) src = run.jumps === 2 ? SPRITES.jump2 : SPRITES.jump;
    else if (ducking) src = SPRITES.duck;
    else src = SPRITES.run[Math.floor(run.phase) % 8];
    if (sprite.getAttribute('href') !== src) sprite.setAttribute('href', src);
    sprite.setAttribute('x', RX - 52 * K);
    sprite.setAttribute('y', run.y - 116 * K);
    const air = Math.min(1, (GROUND - run.y) / 4);
    shadow.setAttribute('rx', 0.5 * (1 - air * 0.5)); shadow.setAttribute('opacity', 0.16 * (1 - air * 0.6));
    sprite.setAttribute('opacity', inv > 0 && inv <= 0.75 && Math.floor(inv * 10) % 2 ? 0.4 : 1);

    raf = requestAnimationFrame(frame);
  }

  // controls: top half = jump (again in the air = double jump), bottom half = duck while held
  function down(e) {
    if (finished) return;
    e.preventDefault();
    const r = host.getBoundingClientRect();
    if (e.clientY - r.top < r.height * 0.55) jump();
    else { run.duck = true; }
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
  if (/[?&]test\b/.test(location.search)) window.__g3 = { things, run, L, speedMul, jump, get target() { return target; }, get hearts() { return hearts; }, SIGHT, GROUND, STAND_HEAD, FAN_LOW, FAN_HIGH, G, JUMP_V };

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
