const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('requestfailed', r => errs.push('FAIL ' + r.url()));
  await p.goto('https://dardale11.github.io/rainbow-lomda/'); await p.waitForTimeout(1200);
  await p.click('#startBtn'); await p.waitForTimeout(800);
  await p.screenshot({ path: '/home/dar/projects/rainbow-lomda/tools/test/live-map.png' });
  await p.goto('https://dardale11.github.io/rainbow-lomda/?stage=1&level=2'); await p.waitForTimeout(1200);
  console.log('mirrors on board:', await p.$$eval('.mirror', a => a.length));
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
