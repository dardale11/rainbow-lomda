const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://localhost:8871/app/?stage=2&level=0&test'); await p.waitForTimeout(400);
  await p.tap('.g3ready button');
  for (let i = 0; i < 200; i++) { await p.waitForTimeout(60); if (await p.$('.hitbub')) { await p.waitForTimeout(350); break; } }
  await p.screenshot({ path: '/tmp/hit.png' });
  await b.close();
})();
