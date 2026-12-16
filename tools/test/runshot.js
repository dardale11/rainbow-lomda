const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.goto('http://localhost:8871/app/?stage=2&level=2&test'); await p.waitForTimeout(2600);
  await p.screenshot({ path: '/tmp/run1.png' });
  // jump just as a drop hits the sight point to capture the flash
  for (let i = 0; i < 200; i++) { const ok = await p.evaluate(() => { const g = window.__g3; return g.things.some(o => o.kind === 'drop' && !o.seen && o.x > g.SIGHT - 0.35); }); if (ok) { await p.evaluate(() => window.__g3.jump()); await p.waitForTimeout(160); break; } await p.waitForTimeout(20); }
  await p.screenshot({ path: '/tmp/run2.png' });
  await p.goto('http://localhost:8871/app/?stage=2'); await p.waitForTimeout(200);
  for (let i = 0; i < 3; i++) { await p.click('#slNext'); await p.waitForTimeout(150); }
  await p.waitForTimeout(1500); await p.screenshot({ path: '/tmp/run3.png' });
  await b.close();
})();
