const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://localhost:8871/app/?stage=2&level=1&test'); await p.evaluate(() => localStorage.clear());
  await p.goto('http://localhost:8871/app/?stage=2&level=1&test'); await p.waitForTimeout(400);
  await p.tap('.g3ready button');
  const kinds = [];
  for (let i = 0; i < 600 && kinds.length < 2; i++) {
    await p.waitForTimeout(50);
    const c = await p.evaluate(() => window.__g3.coach && window.__g3.coach.kind);
    if (c) {
      await p.waitForTimeout(300); await p.screenshot({ path: `/tmp/coach${kinds.length}.png` });
      const d = await p.evaluate(() => window.__g3.dist); await p.waitForTimeout(600);
      const held = d === await p.evaluate(() => window.__g3.dist);
      await p.dispatchEvent('.padbtn.up', 'pointerdown'); await p.waitForTimeout(1200);
      kinds.push([c, 'held:' + held, 'hearts:' + await p.evaluate(() => window.__g3.hearts)]);
    }
  }
  console.log(kinds);
  await b.close();
})();
