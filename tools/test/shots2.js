const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  for (const [n, q, w] of [['s', '?stage=0', 800], ['g1', '?stage=0&level=3', 800], ['g2', '?stage=1&level=4', 800], ['g3', '?stage=2&level=2', 4000]]) {
    await p.goto('http://localhost:8871/app/' + q); await p.waitForTimeout(w); await p.screenshot({ path: `/tmp/n-${n}.png` });
  }
  await b.close();
})();
