const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  p.on('pageerror', e => console.log('ERR', e.message));
  const base = 'http://localhost:8871/app/';
  const shots = [['', 0, 900], ['?map=1', 1, 900], ['?stage=1', 2, 1500], ['?stage=0&level=2', 3, 900], ['?stage=1&level=3', 4, 900], ['?stage=2&level=1&test', 5, 900], ['?win=2&mode=final', 6, 2500]];
  for (const [q, n, w] of shots) { await p.goto(base + q); await p.waitForTimeout(w); if (n === 5) { await p.evaluate(() => localStorage.setItem('rainbow-coach-v1', '["thorn","cloud","pit"]')); await p.goto(base + q); await p.waitForTimeout(500); await p.dispatchEvent('.g3ready.open button', 'pointerdown'); await p.waitForTimeout(3500); } await p.screenshot({ path: `/tmp/u${n}.png` }); }
  await p.goto(base + '?stage=1'); await p.waitForTimeout(300); await p.click('#slDeep'); await p.waitForTimeout(700); await p.screenshot({ path: '/tmp/u7.png' });
  await b.close();
})();
