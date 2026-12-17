const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('requestfailed', r => errs.push('FAIL ' + r.url()));
  for (let lvl = 0; lvl < (+process.env.LV || 3); lvl++) {
    await p.goto(`http://localhost:8871/app/?stage=2&level=${lvl}&test`);
    await p.evaluate(() => localStorage.clear());
    await p.goto(`http://localhost:8871/app/?stage=2&level=${lvl}&test`);
    await p.waitForTimeout(300);
    await p.evaluate(() => {
      window.__stats = { maxFloor: 0, ups: 0, downs: 0 };
      let cool = 0;
      const tick = () => {
        const g = window.__g3; if (!g) return requestAnimationFrame(tick);
        const F = g.FLOOR, r = g.run, d0 = g.dist, v = g.L.speed * g.speedMul;
        const fNow = F.findIndex(y => Math.abs(y - r.y) < 0.01);
        if (fNow > window.__stats.maxFloor) window.__stats.maxFloor = fNow;
        cool -= 1 / 60;
        if (r.ground && cool <= 0) {
          const platAt = (f, at) => f === 0 || g.plats.some(p => p.f === f && at >= p.a && at <= p.b);
          // dodge storm clouds on my floor
          const cl = g.clouds.find(c => !c.done && c.f === fNow && c.at - d0 > 0 && c.at - d0 < 2.4);
          const drop = g.drops.filter(d => !d.done && g.count[d.c] < g.L.per && d.at - d0 > 0.02 && d.at - d0 < 7).sort((a, b) => a.at - b.at)[0];
          const v2 = v * 1.75;
          const hz = g.hazards.find(h => !h.done && h.f === fNow && h.at - d0 > 0 && h.at - d0 < 0.16 * v2 + 0.6);
          const pit = fNow === 0 && g.pits.find(pt => pt.a - d0 > 0 && pt.a - d0 < 0.12 * v2 + 0.4);
          if (hz || pit) { g.pressUp(); cool = 0.4; }
          else if (cl) {
            if (platAt(fNow + 1, cl.at)) { g.pressUp(); window.__stats.ups++; } else if (fNow > 0) { g.pressDown(); window.__stats.downs++; }
            cool = 0.5;
          } else if (drop) {
            let walkF = F.findIndex(y => Math.abs(y - 0.8 - drop.y) < 0.6);
            if (walkF > g.L.maxFloor || (walkF > 0 && !g.plats.some(p => p.f === walkF && drop.at >= p.a && drop.at <= p.b))) walkF = -1;
            if (walkF >= 0 && walkF !== fNow) {
              if (walkF > fNow && platAt(fNow + 1, d0 + 2.2)) { g.pressUp(); window.__stats.ups++; cool = 0.45; }
              if (walkF < fNow && platAt(fNow - 1, drop.at)) { g.pressDown(); window.__stats.downs++; cool = 0.45; }
            } else if (walkF < 0) {
              // catch it mid-jump from the floor just below it
              const fBelow = F.map((y, i) => [y - 0.8, i]).filter(([b]) => b > drop.y).sort((a, b) => a[0] - b[0])[0][1];
              if (fBelow > fNow && platAt(fNow + 1, d0 + 2.2)) { g.pressUp(); window.__stats.ups++; cool = 0.45; }
              else if (fBelow < fNow) { g.pressDown(); window.__stats.downs++; cool = 0.45; }
              else {
                const rise = F[fNow] - 0.8 - drop.y;
                const tr = (g.V0 - Math.sqrt(Math.max(0, g.V0 ** 2 - 2 * g.G_UP * rise))) / g.G_UP;
                if ((drop.at - d0) / v <= tr + 0.02) { g.pressUp(); cool = 0.6; }
              }
            }
          }
        }
        requestAnimationFrame(tick);
      };
      tick();
    });
    const t0 = Date.now(); let res = 'timeout';
    while (Date.now() - t0 < 180000) {
      await p.waitForTimeout(300);
      const st = await p.evaluate(l => [!!(JSON.parse(localStorage.getItem('rainbow-lomda-v1') || '{}').done?.g3 || [])[l], window.__g3?.hearts, window.__g3?.count.join('')], lvl);
      if (st[0]) { res = 'COMPLETED, hearts ' + st[1]; break; }
      if (st[1] === 0) { res = 'FAILED, counts ' + st[2]; break; }
      res = 'timeout, counts ' + st[2];
    }
    const s = await p.evaluate(() => window.__stats);
    console.log(`level ${lvl}: ${res} in ${Math.round((Date.now() - t0) / 1000)}s; max floor ${s.maxFloor}, ups ${s.ups}, downs ${s.downs}`);
    if (lvl === 1) await p.screenshot({ path: '/tmp/plat.png' });
  }
  console.log(errs.join('\n') || 'no page errors');
  await b.close();
})();
