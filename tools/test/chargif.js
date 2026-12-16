const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 400, height: 400 }, deviceScaleFactor: 1 });
  await p.goto('http://localhost:8871/mockups/character.html'); await p.waitForTimeout(500);
  for (const v of ['A', 'B', 'C']) for (let f = 0; f < 6; f++) {
    await p.evaluate(([v, f]) => {
      document.body.innerHTML = `<div id="fr" style="width:200px;height:240px;background:linear-gradient(#a9cdef 0%,#cfe6fb 80%,#6cc95a 80%)">${window.__CHAR.draw(v, window.__CHAR.RUN[f])}</div>`;
      document.querySelector('#fr svg').setAttribute('width', 200); document.querySelector('#fr svg').setAttribute('height', 240);
      document.body.style.padding = 0; document.body.style.margin = 0;
    }, [v, f]);
    await (await p.$('#fr')).screenshot({ path: `/tmp/cf-${v}${f}.png` });
  }
  await b.close();
})();
