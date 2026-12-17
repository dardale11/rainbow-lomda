const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://localhost:8871/app/?stage=2&level=1&test'); await p.waitForTimeout(800);
  await p.evaluate(() => window.__g3.hurt());
  // wait until a heart pickup is on screen
  for (let i = 0; i < 60; i++) { const n = await p.evaluate(() => window.__g3.hearts3.filter(h => !h.done).length); if (n) break; await p.waitForTimeout(250); }
  await p.waitForTimeout(1500);
  await p.screenshot({ path: '/tmp/plat2.png' });
  console.log('heart pickups spawned:', await p.evaluate(() => window.__g3.hearts3.length), 'hearts:', await p.evaluate(() => window.__g3.hearts));
  await b.close();
})();
