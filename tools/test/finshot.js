const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://localhost:8871/app/?stage=2&level=0&test'); await p.waitForTimeout(400);
  await p.dispatchEvent('.g3ready.open button', 'pointerdown'); await p.waitForTimeout(1500);
  await p.evaluate(() => window.__g3.endNow());
  for (const [t, n] of [[500, 0], [1200, 1], [1600, 2], [2500, 3]]) { await p.waitForTimeout(t === 500 ? 500 : t - [500, 1200, 1600, 2500][n - 1]); await p.screenshot({ path: `/tmp/f${n}.png` }); }
  await b.close();
})();
