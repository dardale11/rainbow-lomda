const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  for (const lvl of [0, 1]) for (let run = 0; run < 3; run++) {
    await p.goto(`http://localhost:8871/app/?stage=2&level=${lvl}&test`); await p.waitForTimeout(400);
    await p.evaluate(() => {
      window.__log = [];
      const g = window.__g3; const orig = g.hurt;
      let last = 3;
      const t0 = performance.now();
      const tick = () => { if (g.hearts !== last) { window.__log.push(((performance.now() - t0) / 1000).toFixed(1) + 's hearts=' + g.hearts + ' y=' + g.run.y.toFixed(1)); last = g.hearts; } requestAnimationFrame(tick); };
      tick();
    });
    await p.tap('.g3ready button');
    await p.waitForTimeout(12000);
    console.log('level', lvl, 'run', run, JSON.stringify(await p.evaluate(() => window.__log)), 'waiting', await p.evaluate(() => window.__g3.waiting));
  }
  await b.close();
})();
