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
    for (let k = 0; k < lv.mirrors.length; k++) if (lv.mirrors[k].s !== lv.solution[k]) { await hits[k].dispatchEvent('pointerdown'); await p.waitForTimeout(80); }
    await p.waitForTimeout(i === L.length - 1 ? 2200 : 1300);
    const next = await p.$eval('#gNext', e => !e.classList.contains('hidden')).catch(() => false);
    const win = await p.$eval('#win', e => e.classList.contains('active'));
    console.log(`stage ${st} level ${i}: ${next || win ? 'SOLVED' : 'NOT solved'}${win ? ' (stage win screen)' : ''}`);
  }
  // hint works
  await p.goto(`${base}?stage=0&level=3`); await p.waitForTimeout(300); await p.click('#gHint'); await p.waitForTimeout(200);
  console.log('hinted mirrors:', await p.$$eval('.mirror.hinted', a => a.length));
  // game 3: tap often; count fills over time, at slow speed
  await p.goto(`${base}?stage=2&level=0`);
  await p.evaluate(() => { const S = JSON.parse(localStorage.getItem('rainbow-lomda-v1') || '{}'); });
  let t0 = Date.now(), done = false;
  while (Date.now() - t0 < 150000) {
    await p.waitForTimeout(90);
    const st = await p.evaluate(() => { const gs=[...document.querySelectorAll('.g3 > g')]; const g=gs[gs.length-1]; return g ? g.getAttribute('transform') + '|' + g.querySelector('path')?.getAttribute('fill') : ''; });
    if (st.includes('scale(1.35)')) await p.mouse.click(200, 300);
    if (await p.$eval('#g3Level', e => e.innerHTML.includes('class="on"')).catch(() => true)) { done = true; break; }
  }
  const filled = await p.$$eval('.slot.filled', a => a.length);
  console.log('g3 L1', done ? 'COMPLETED' : 'not completed', 'in', Math.round((Date.now() - t0) / 1000) + 's, filled', filled);
  await p.screenshot({ path: '/tmp/rb-g3b.png' });
  console.log(errs.join('\n') || 'no page errors');
  await b.close();
})();
