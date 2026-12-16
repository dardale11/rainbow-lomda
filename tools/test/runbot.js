const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  for (let lvl = 0; lvl < 3; lvl++) {
    await p.goto(`http://localhost:8871/app/?stage=2&level=${lvl}&test`);
    await p.evaluate(() => localStorage.clear());
    await p.goto(`http://localhost:8871/app/?stage=2&level=${lvl}&test`);
    await p.waitForTimeout(300);
    // in-page bot: plan a jump for each drop so the eye is at the target color's height at the sight point
    await p.evaluate(() => {
      const planned = new WeakSet();
      const tick = () => {
        const g = window.__g3; if (!g) return requestAnimationFrame(tick);
        const v = g.L.speed * g.speedMul;
        const stand = g.GROUND - g.STAND_HEAD, band = (g.FAN_LOW - g.FAN_HIGH) / 7;
        const want = g.FAN_LOW - (g.target + 0.5) * band; // eye y
        const rise = stand - want, peak = g.JUMP_V ** 2 / (2 * g.G), tp = g.JUMP_V / g.G;
        let tNeed, dbl = false;
        if (rise <= peak) tNeed = (g.JUMP_V - Math.sqrt(g.JUMP_V ** 2 - 2 * g.G * rise)) / g.G;
        else { const r2 = rise - peak; tNeed = tp + (g.JUMP_V - Math.sqrt(g.JUMP_V ** 2 - 2 * g.G * r2)) / g.G; dbl = true; }
        for (const o of g.things) {
          if (o.kind === 'puddle' && !planned.has(o) && (7.4 - o.x) / v < 0.2 && g.run.y >= g.GROUND - 0.01) { planned.add(o); g.jump(); }
          if (o.kind === 'lowcloud' && Math.abs(o.x - 7.4) < 1.2) g.run.duck = true; 
          if (o.kind !== 'drop' || o.seen || planned.has(o)) continue;
          const tTo = (g.SIGHT - o.x) / v;
          if (tTo <= tNeed + 0.008 && g.run.y >= g.GROUND - 0.01) { planned.add(o); g.jump(); if (dbl) setTimeout(() => g.jump(), tp * 1000); }
        }
        if (!g.things.some(o => o.kind === 'lowcloud' && Math.abs(o.x - 7.4) < 1.2)) g.run.duck = false;
        requestAnimationFrame(tick);
      };
      tick();
    });
    const t0 = Date.now(); let res = 'timeout';
    while (Date.now() - t0 < 120000) {
      await p.waitForTimeout(250);
      const st = await p.evaluate(l => [!!(JSON.parse(localStorage.getItem('rainbow-lomda-v1') || '{}').done?.g3 || [])[l], window.__g3?.hearts], lvl);
      if (st[0]) { res = 'COMPLETED'; break; }
      if (st[1] === 0) { res = 'FAILED (hearts 0)'; break; }
    }
    console.log(`runner level ${lvl}: ${res} in ${Math.round((Date.now() - t0) / 1000)}s`);
    if (lvl === 2) await p.screenshot({ path: '/tmp/run.png' });
  }
  console.log(errs.join('\n') || 'no page errors');
  await b.close();
})();
