const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://localhost:8871/app/?stage=2&level=1&test');
  const shots = [];
  for (let i = 0; i < 40 && shots.length < 3; i++) {
    await p.waitForTimeout(300);
    const has = await p.evaluate(() => { const g = window.__g3, d = g.dist; const vis = a => a.some(o => { const x = 7.5 - ((o.at ?? o.a) - d); return x > 0.5 && x < 7; }); return [vis(g.hazards), vis(g.pits), vis(g.clouds)]; });
    if (has.some(Boolean)) { const n = `/tmp/ps${shots.length}.png`; await p.screenshot({ path: n }); shots.push(n); await p.waitForTimeout(900); }
  }
  console.log(shots);
  await b.close();
})();
