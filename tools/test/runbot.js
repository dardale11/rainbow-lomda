const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('requestfailed', r => errs.push('FAIL ' + r.url()));
  for (let lvl = 0; lvl < 3; lvl++) {
    await p.goto(`http://localhost:8871/app/?stage=2&level=${lvl}&test`);
    await p.evaluate(() => localStorage.clear());
    await p.goto(`http://localhost:8871/app/?stage=2&level=${lvl}&test`);
    await p.waitForTimeout(300);
    await p.evaluate(() => {
      const planned = new WeakSet();
      const tick = () => {
        const g = window.__g3; if (!g) return requestAnimationFrame(tick);
        const v = g.L.speed * g.speedMul, tp = g.JUMP_V / g.G, peak = g.JUMP_V ** 2 / (2 * g.G);
        const onGround = g.run.y >= g.GROUND - 0.01;
        let duck = false;
        for (const o of g.things) {
          const tTo = (g.RX - o.x) / v;
          if (o.kind === 'lowcloud' && tTo < 0.35 && tTo > -0.25) duck = true;
          if (planned.has(o) || o.done || tTo < 0) continue;
          if (o.kind === 'puddle' && tTo < 0.18 && onGround) { planned.add(o); g.jump(); }
          if (o.kind === 'drop' && g.count[o.color] < g.L.per) {
            const rise = (g.GROUND - g.STAND_HEAD) - (g.DROP_Y[o.color] + 0.6);
            if (rise <= 0) { planned.add(o); continue; }
            const dbl = rise > peak - 0.05;
            const lead = dbl ? tp * 2 : tp;
            if (tTo <= lead && onGround) { planned.add(o); g.jump(); if (dbl) setTimeout(() => g.jump(), tp * 1000); }
          }
        }
        g.run.duck = duck && onGround;
        requestAnimationFrame(tick);
      };
      tick();
    });
    const t0 = Date.now(); let res = 'timeout';
    while (Date.now() - t0 < 150000) {
      await p.waitForTimeout(250);
      const st = await p.evaluate(l => [!!(JSON.parse(localStorage.getItem('rainbow-lomda-v1') || '{}').done?.g3 || [])[l], window.__g3?.hearts, window.__g3?.count.join('')], lvl);
      if (st[0]) { res = 'COMPLETED, hearts left ' + st[1]; break; }
      if (st[1] === 0) { res = 'FAILED (hearts 0), counts ' + st[2]; break; }
    }
    console.log(`runner level ${lvl}: ${res} in ${Math.round((Date.now() - t0) / 1000)}s`);
    if (lvl === 1) await p.screenshot({ path: '/tmp/run1.png' });
  }
  // narration: every phrase used by the app has a recording
  const miss = await p.evaluate(async () => {
    const { ALL_PHRASES } = await import('./js/phrases.js');
    const idx = await (await fetch('audio/index.json')).json();
    const key = t => { let h = 0x811c9dc5; for (const b of new TextEncoder().encode(t)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
    return ALL_PHRASES.filter(t => !idx[key(t.replace(/\*/g, ''))]);
  });
  console.log('phrases without recording:', miss.length);
  console.log(errs.join('\n') || 'no page errors');
  await b.close();
})();
