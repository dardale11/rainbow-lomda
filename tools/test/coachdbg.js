const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await p.goto('http://localhost:8871/app/?stage=2&level=1&test'); await p.evaluate(() => localStorage.clear());
  await p.goto('http://localhost:8871/app/?stage=2&level=1&test'); await p.waitForTimeout(400);
  await p.tap('.g3ready button');
  for (let i = 0; i < 600; i++) {
    await p.waitForTimeout(50);
    const c = await p.evaluate(() => { const g = window.__g3; if (!g.coach) return null; const o = g.coach.obj; const el = o.g.getBoundingClientRect(); const ce = document.querySelector('.g3coach'); return { kind: g.coach.kind, at: o.at, dist: g.dist, gx: el.left + el.width / 2, gy: el.top + el.height / 2, cx: ce.style.getPropertyValue('--cx'), cy: ce.style.getPropertyValue('--cy'), tr: o.g.getAttribute('transform') }; });
    if (c) { console.log(c); break; }
  }
  await b.close();
})();
