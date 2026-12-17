const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://localhost:8871/app/?stage=2&level=0&test'); await p.waitForTimeout(500);
  await p.tap('.g3ready button'); await p.waitForTimeout(3000);
  const before = await p.evaluate(() => [window.__g3.step, window.__g3.fill]);
  for (let i = 0; i < 3; i++) { await p.evaluate(() => window.__g3.hurt()); await p.waitForTimeout(2300); }
  await p.waitForTimeout(700);
  const after = await p.evaluate(() => [window.__g3.step, window.__g3.fill, window.__g3.hearts, window.__g3.waiting, document.querySelector('.g3ready').classList.contains('open')]);
  console.log('before', before, 'after [step, fill, hearts, waiting, cardOpen]', after);
  await p.screenshot({ path: '/tmp/retry.png' });
  await p.tap('.g3ready button'); await p.waitForTimeout(500);
  await p.click('#g3 [data-act="pause"]'); await p.waitForTimeout(300);
  const d1 = await p.evaluate(() => window.__g3.dist); await p.waitForTimeout(700);
  console.log('paused holds:', d1 === await p.evaluate(() => window.__g3.dist));
  await b.close();
})();
