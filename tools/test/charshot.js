const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1100, height: 700 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://localhost:8871/mockups/character.html'); await p.waitForTimeout(900);
  await p.screenshot({ path: '/tmp/char.png', fullPage: true });
  await b.close();
})();
