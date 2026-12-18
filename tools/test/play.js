const { chromium } = require('playwright-core');
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../../app/js/levels.js', 'utf8');
const G1 = JSON.parse(src.match(/G1 = (.*);/)[1]), G2 = JSON.parse(src.match(/G2 = (.*);/)[1]);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const base = 'http://localhost:8871/app/';
  for (const [st, L] of [[0, G1], [1, G2]]) for (let i = 0; i < L.length; i++) {
    await p.goto(`${base}?stage=${st}&level=${i}`); await p.waitForTimeout(300);
    const lv = L[i]; const hits = await p.$$('.mirror .hit');
    for (let k = 0; k < lv.mirrors.length; k++) { if (lv.mirrors[k].decoy) continue; const n = (lv.solution[k] - lv.mirrors[k].s + 4) % 4; for (let t = 0; t < n; t++) { await hits[k].dispatchEvent('pointerdown'); await p.waitForTimeout(60); } }
    await p.waitForTimeout(i === L.length - 1 ? 2200 : 1300);
    const next = await p.$eval('#gNext', e => !e.classList.contains('hidden')).catch(() => false);
    const win = await p.$eval('#win', e => e.classList.contains('active')) || await p.$eval('#quiz', e => e.classList.contains('open'));
    console.log(`stage ${st} level ${i}: ${next || win ? 'SOLVED' : 'NOT solved'}${win ? ' (stage win screen)' : ''}`);
  }
  // hint works
  await p.goto(`${base}?stage=0&level=3`); await p.waitForTimeout(300); await p.click('#gHint'); await p.waitForTimeout(200);
  console.log('hinted mirrors:', await p.$$eval('.mirror.hinted', a => a.length));
  // game 3 (runner) is tested by runbot.js
  console.log(errs.join('\n') || 'no page errors');
  await b.close();
})();
