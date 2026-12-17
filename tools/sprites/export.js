// Renders the leprechaun poses to transparent PNG frames in app/img/lep (run as: node tools/sprites/export.js).
// Needs playwright-core from tools/test (npm i there).
const { chromium } = require('../test/node_modules/playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 300, height: 300 }, deviceScaleFactor: 2 });
  await p.setContent('<html><body></body></html>');
  await p.addScriptTag({ path: __dirname + '/leprechaun.js' });
  const frames = [...Array(8)].map((_, i) => ['run' + i, `LEP.RUN[${i}]`]).concat([['jump', 'LEP.POSES.jump'], ['jump2', 'LEP.POSES.jump2'], ['duck', 'LEP.POSES.duck'], ['hurt', 'LEP.POSES.hurt'], ['swing0', 'LEP.POSES.swing0'], ['swing1', 'LEP.POSES.swing1'], ['dance0', 'LEP.POSES.dance0'], ['dance1', 'LEP.POSES.dance1']]);
  for (const [name, expr] of frames) {
    await p.evaluate(expr => {
      const pose = Object.assign({}, eval(expr), { lift: 0, noShadow: true });
      document.body.innerHTML = `<div id="fr" style="width:120px;height:144px">${LEP.draw(pose)}</div>`;
      const s = document.querySelector('#fr svg'); s.setAttribute('width', 120); s.setAttribute('height', 144);
      document.body.style.cssText = 'margin:0;padding:0;background:transparent';
      document.documentElement.style.background = 'transparent';
    }, expr);
    await (await p.$('#fr')).screenshot({ path: `${__dirname}/../../app/img/lep/${name}.png`, omitBackground: true });
  }
  await b.close();
  console.log('exported', frames.length, 'frames');
})();
