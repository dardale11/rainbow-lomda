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
    const win = await p.$eval('#win', e => e.classList.contains('active'));
    console.log(`stage ${st} level ${i}: ${next || win ? 'SOLVED' : 'NOT solved'}${win ? ' (stage win screen)' : ''}`);
  }
  // hint works
  await p.goto(`${base}?stage=0&level=3`); await p.waitForTimeout(300); await p.click('#gHint'); await p.waitForTimeout(200);
  console.log('hinted mirrors:', await p.$$eval('.mirror.hinted', a => a.length));
  await p.evaluate(() => localStorage.clear());
  // game 3: a bot taps drops that glow (in a band that still needs drops)
  for (let lvl = 0; lvl < 3; lvl++) {
    await p.goto(`${base}?stage=2&level=${lvl}`);
    const t0 = Date.now(); let done = false, taps = 0;
    while (Date.now() - t0 < 120000) {
      await p.waitForTimeout(60);
      const pt = await p.evaluate(() => {
        const svg = document.querySelector('.g3'); if (!svg) return null;
        for (const g of svg.querySelectorAll('g > g')) {
          const tr = g.getAttribute('transform') || '';
          const m = tr.match(/translate\(([\d.]+) ([\d.]+)\) scale\(1.35\)/);
          if (m) { const q = svg.createSVGPoint(); q.x = +m[1]; q.y = +m[2]; const s = q.matrixTransform(svg.getScreenCTM()); return [s.x, s.y]; }
        }
        return null;
      });
      if (pt) { await p.mouse.click(pt[0], pt[1]); taps++; }
      const st = await p.evaluate(l => [!!(JSON.parse(localStorage.getItem('rainbow-lomda-v1') || '{}').done?.g3 || [])[l], document.querySelector('#win').classList.contains('active')], lvl);
      if (st[0] || st[1]) { done = true; break; }
    }
    console.log(`g3 level ${lvl}:`, done ? 'COMPLETED' : 'not completed', 'in', Math.round((Date.now() - t0) / 1000) + 's,', taps, 'taps');
  }
  await p.screenshot({ path: '/tmp/rb-g3b.png' });
  console.log(errs.join('\n') || 'no page errors');
  await b.close();
})();
