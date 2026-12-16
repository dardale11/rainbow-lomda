// Ray tracing for the mirror/drop board. Units = grid cells; cell (i,j) center = (i+.5, j+.5).
export const COLORS = ['#ff4d4d', '#ff9a3c', '#ffd93d', '#4cd97b', '#3fa9f5', '#5b5bd6', '#b061f0'];
export const COLOR_NAMES = ['אדום', 'כתום', 'צהוב', 'ירוק', 'כחול', 'כחול כהה', 'סגול'];
// Angle (deg) between the light going back toward the sun and each color leaving the drop.
// Nature: red ~42°, violet ~40°. Exaggerated here so the colors separate on a small board.
export const DEVIATION = [56.31, 45, 33.69, 26.57, 18.43, 14.04, 11.31];

const MIRROR_HALF = 0.46;
const DROP_R = 0.3;
const TARGET_R = 0.32;
const OBST_HALF = 0.42;
const EPS = 1e-6;

const rot = ([x, y], deg) => {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
};

// Mirror state s (each tap turns it 45° clockwise): 0 "/", 1 "—", 2 "\\", 3 "|".
export const mirrorAngle = s => -45 + 45 * s;
export function mirrorEnds(m) {
  const cx = m.x + 0.5, cy = m.y + 0.5;
  const a = (mirrorAngle(m.s) * Math.PI) / 180;
  const dx = Math.cos(a) * MIRROR_HALF, dy = Math.sin(a) * MIRROR_HALF;
  return [[cx - dx, cy - dy], [cx + dx, cy + dy]];
}

function hitSegment(o, d, p, q) {
  const ex = q[0] - p[0], ey = q[1] - p[1];
  const den = d[0] * ey - d[1] * ex;
  if (Math.abs(den) < EPS) return null;
  const wx = p[0] - o[0], wy = p[1] - o[1];
  const t = (wx * ey - wy * ex) / den;
  const u = (wx * d[1] - wy * d[0]) / den;
  if (t > EPS && u >= -0.001 && u <= 1.001) return t;
  return null;
}

function hitCircle(o, d, c, r) {
  const fx = o[0] - c[0], fy = o[1] - c[1];
  const b = fx * d[0] + fy * d[1];
  const cc = fx * fx + fy * fy - r * r;
  const disc = b * b - cc;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  const t1 = -b - s, t2 = -b + s;
  if (t1 > EPS) return t1;
  if (t2 > EPS && cc > 0) return t2;
  return null;
}

function hitBox(o, d, c, h) {
  let tmin = -Infinity, tmax = Infinity;
  for (let k = 0; k < 2; k++) {
    if (Math.abs(d[k]) < EPS) {
      if (o[k] < c[k] - h || o[k] > c[k] + h) return null;
    } else {
      let t1 = (c[k] - h - o[k]) / d[k], t2 = (c[k] + h - o[k]) / d[k];
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    }
  }
  if (tmax < tmin || tmax < EPS) return null;
  return tmin > EPS ? tmin : null;
}

function boundsT(o, d, W, H) {
  let t = Infinity;
  if (d[0] > EPS) t = Math.min(t, (W - o[0]) / d[0]);
  if (d[0] < -EPS) t = Math.min(t, -o[0] / d[0]);
  if (d[1] > EPS) t = Math.min(t, (H - o[1]) / d[1]);
  if (d[1] < -EPS) t = Math.min(t, -o[1] / d[1]);
  return t;
}

/**
 * level: {w,h,sun:{x,y,dir:[dx,dy]}, mirrors:[{x,y,s}], obstacles:[{x,y,k}], drops:[{x,y,side}], targets:[{x,y,c}]}
 * target c: 'w' = plant (needs sunlight), 0..6 = flower color.
 * Returns {segs:[{a,b,c}], hits: per target {c, dist}|null (closest ray), blocked:[point], dropsLit:[i]}
 */
export function trace(level) {
  const segs = [], blocked = [], dropsLit = new Set();
  const hits = level.targets.map(() => null);
  const sun = level.sun;
  const queue = [{ o: [sun.x + 0.5, sun.y + 0.5], d: norm(sun.dir), c: 'w', n: 0 }];
  let guard = 0;
  while (queue.length && guard++ < 200) {
    const r = queue.shift();
    if (r.n > 24) continue;
    let best = boundsT(r.o, r.d, level.w, level.h), kind = 'edge', idx = -1;
    level.mirrors.forEach((m, i) => {
      const [p, q] = mirrorEnds(m);
      const t = hitSegment(r.o, r.d, p, q);
      if (t !== null && t < best) { best = t; kind = 'mirror'; idx = i; }
    });
    level.obstacles.forEach((ob, i) => {
      const t = hitBox(r.o, r.d, [ob.x + 0.5, ob.y + 0.5], OBST_HALF);
      if (t !== null && t < best) { best = t; kind = 'obst'; idx = i; }
    });
    if (r.c === 'w') level.drops.forEach((dr, i) => {
      const t = hitCircle(r.o, r.d, [dr.x + 0.5, dr.y + 0.5], DROP_R);
      if (t !== null && t < best) { best = t; kind = 'drop'; idx = i; }
    });
    level.targets.forEach((tg, i) => {
      const c = [tg.x + 0.5, tg.y + 0.5];
      const t = hitCircle(r.o, r.d, c, TARGET_R);
      if (t !== null && t < best) { best = t; kind = 'target'; idx = i; }
    });
    const end = [r.o[0] + r.d[0] * best, r.o[1] + r.d[1] * best];
    segs.push({ a: r.o, b: end, c: r.c });
    if (kind === 'mirror') {
      const [p, q] = mirrorEnds(level.mirrors[idx]);
      const n = norm([-(q[1] - p[1]), q[0] - p[0]]);
      const dn = r.d[0] * n[0] + r.d[1] * n[1];
      queue.push({ o: end, d: [r.d[0] - 2 * dn * n[0], r.d[1] - 2 * dn * n[1]], c: r.c, n: r.n + 1 });
    } else if (kind === 'drop') {
      const dr = level.drops[idx];
      dropsLit.add(idx);
      const center = [dr.x + 0.5, dr.y + 0.5];
      const back = [-r.d[0], -r.d[1]];
      const side = dr.side || 1;
      segs.push({ a: end, b: center, c: 'w', inside: true });
      DEVIATION.forEach((dev, ci) => {
        const d = rot(back, dev * side);
        queue.push({ o: [center[0] + d[0] * 0.05, center[1] + d[1] * 0.05], d, c: ci, n: r.n + 1 });
      });
    } else if (kind === 'target') {
      const tg = level.targets[idx];
      const c = [tg.x + 0.5, tg.y + 0.5];
      // perpendicular distance from target center to the ray line
      const vx = c[0] - r.o[0], vy = c[1] - r.o[1];
      const dist = Math.abs(vx * r.d[1] - vy * r.d[0]);
      if (!hits[idx] || dist < hits[idx].dist) hits[idx] = { c: r.c, dist };
    } else if (kind === 'obst') {
      blocked.push(end);
    }
  }
  return { segs, hits, blocked, dropsLit: [...dropsLit] };
}

export function targetState(level, res) {
  return level.targets.map((tg, i) => {
    const h = res.hits[i];
    if (!h) return 'dark';
    return h.c === tg.c ? 'ok' : 'wrong';
  });
}

export function solved(level, res = trace(level)) {
  return targetState(level, res).every(s => s === 'ok');
}

function norm([x, y]) { const l = Math.hypot(x, y); return [x / l, y / l]; }
