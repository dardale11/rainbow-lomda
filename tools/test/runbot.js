const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('requestfailed', r => errs.push('FAIL ' + r.url()));
  for (let lvl = 0; lvl < (+process.env.LV || 3); lvl++) {
    await p.goto(`http://localhost:8871/app/?stage=2&level=${lvl}&test`);
    await p.evaluate(() => localStorage.clear());
    await p.goto(`http://localhost:8871/app/?stage=2&level=${lvl}&test`);
    await p.waitForTimeout(800);
    const d0 = await p.evaluate(() => window.__g3.dist);
    await p.waitForTimeout(800);
    const d1 = await p.evaluate(() => [window.__g3.dist, window.__g3.waiting]);
    if (lvl === 0) console.log('ready card holds the game:', d0 === d1[0] && d1[1]);
    await p.tap('.g3ready button');
    await p.evaluate(() => {
      const HOME = [3, 2, 2, 1, 1, 0, 0];
      let cool = 0;
      const tick = () => {
        const g = window.__g3; if (!g) return requestAnimationFrame(tick);
        if (g.waiting) { g.go(); return requestAnimationFrame(tick); }
        if (g.coach) { setTimeout(() => g.pressUp(), 300); return requestAnimationFrame(tick); }
        const F = g.FLOOR, r = g.run, d0 = g.dist, v = g.L.speed * g.speedMul;
        const fNow = F.findIndex(y => Math.abs(y - r.y) < 0.01);
        cool -= 1 / 60;
        const want = Math.min(HOME[g.target], g.L.maxFloor);
        const platAt = (f, at) => f === 0 || g.plats.some(p => p.f === f && at >= p.a && at <= p.b);
        if (r.ground && fNow >= 0 && cool <= 0) {
          const near = (arr, w) => arr.find(h => !h.done && (h.f ?? 0) === fNow && (h.at ?? h.a) - d0 > 0 && (h.at ?? h.a) - d0 < w);
          const danger = near(g.thorns, 0.25 * v + 0.6) || near(g.storms, 0.3 * v + 0.9) || (fNow === 0 && g.pits.find(pt => pt.a - d0 > 0 && pt.a - d0 < 0.2 * v + 0.4));
          if (danger) { if (danger.kind === 'cloud' && fNow > 0 && !platAt(fNow + 1, d0 + 2)) g.pressDown(); else g.pressUp(); setTimeout(() => g.release(), 90); cool = 0.4; }
          else if (want > fNow && platAt(fNow + 1, d0 + 2.2)) { g.pressUp(); setTimeout(() => g.release(), 90); cool = 0.4; }
          else if (want < fNow) { g.pressDown(); cool = 0.4; }
          else if (HOME[g.target] > g.L.maxFloor) {
            const dr = g.drops.find(d => d.band === g.target || (d.y < g.bandCenter(g.target) + 0.4 && d.at - d0 < 1.2 && d.at - d0 > 0.2));
            if (dr && dr.at - d0 < 0.45 * v && dr.at - d0 > 0) { g.pressUp(); cool = 0.6; }
          }
        }
        requestAnimationFrame(tick);
      };
      tick();
    });
    const t0 = Date.now(); let res = 'timeout';
    while (Date.now() - t0 < 240000) {
      await p.waitForTimeout(400);
      const st = await p.evaluate(l => [false, window.__g3?.step, window.__g3?.fill], lvl);
      if (await p.$('.g3ready.open .stars')) { const t = await p.textContent('.g3ready .why'); await p.dispatchEvent('.g3ready.open button', 'pointerdown'); res = 'COMPLETED: ' + t.replace(/\s+/g, ' '); await p.waitForTimeout(300); break; }
      res = `timeout at color step ${st[1]} fill ${st[2]}`;
    }
    console.log(`level ${lvl}: ${res} in ${Math.round((Date.now() - t0) / 1000)}s`);
    if (lvl === 0) await p.screenshot({ path: '/tmp/fall.png' });
  }
  console.log(errs.join('\n') || 'no page errors');
  await b.close();
})();
