const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://localhost:8871/app/?stage=2&level=1&test'); await p.evaluate(() => localStorage.setItem('rainbow-coach-v1', '["thorn","cloud","pit"]'));
  await p.goto('http://localhost:8871/app/?stage=2&level=1&test'); await p.waitForTimeout(500);
  await p.screenshot({ path: '/tmp/e0.png' });
  await p.dispatchEvent('.g3ready.open button', 'pointerdown');
  // cheat for the screenshot: jump to the last color quickly
  await p.waitForTimeout(4000);
  await p.screenshot({ path: '/tmp/e1.png' });
  await p.evaluate(() => window.__g3.hurt());
  await p.waitForTimeout(500);
  await p.screenshot({ path: '/tmp/e2.png' });
  await b.close();
})();
