const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  p.on('pageerror', e => console.log('ERR', e.message));
  const base = 'http://localhost:8871/app/';
  const go = async (q, n, w = 1800) => { await p.goto(base + q); await p.waitForTimeout(w); await p.screenshot({ path: `/tmp/q${n}.png` }); };
  await p.goto(base + '?stage=1'); await p.waitForTimeout(300); await p.click('#slNext'); await p.click('#slNext'); await p.waitForTimeout(2200); await p.screenshot({ path: '/tmp/q0.png' });
  await p.goto(base + '?stage=2'); await p.waitForTimeout(300); await p.click('#slNext'); await p.waitForTimeout(2200); await p.screenshot({ path: '/tmp/q1.png' });
  await go('?quiz=2', 2, 800);
  await p.click('.qopt[data-i="0"]'); await p.waitForTimeout(500); await p.screenshot({ path: '/tmp/q3.png' });
  await go('?win=2&mode=final', 4, 2500);
  await b.close();
})();
