const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox','--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  const base = 'http://localhost:8871/app/';
  const shots = [['start',''],['map','?map=1'],['slide1','?stage=0'],['slide2w','?stage=1'],['g1l0','?stage=0&level=0'],['g1l4','?stage=0&level=4'],['g2l0','?stage=1&level=0'],['g2l4','?stage=1&level=4'],['g3','?stage=2&level=1'],['winfinal','?win=2&mode=final'],['winstage','?win=0&mode=stage']];
  for (const [n, q] of shots) {
    await p.goto(base + q); await p.waitForTimeout(n==='g3'?3500:1800);
    await p.screenshot({ path: `/tmp/rb-${n}.png` });
  }
  // deeper sheet
  await p.goto(base + '?stage=1'); await p.waitForTimeout(600); await p.click('#slDeep'); await p.waitForTimeout(600);
  await p.screenshot({ path: '/tmp/rb-sheet.png' });
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
