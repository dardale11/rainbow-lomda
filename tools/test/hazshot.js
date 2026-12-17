const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://localhost:8871/app/?stage=2&level=1&test'); await p.waitForTimeout(600);
  await p.screenshot({ path: '/tmp/h0.png' });
  await p.tap('.g3ready button');
  for (let i = 0; i < 80; i++) { await p.waitForTimeout(100); if (await p.$('.hlabel')) { await p.waitForTimeout(500); break; } }
  await p.screenshot({ path: '/tmp/h1.png' });
  await b.close();
})();
