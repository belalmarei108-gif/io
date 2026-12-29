// السلاح بيلحق لفّة التلفون (يمين/نص/شمال) لكل الأسلحة + الشاشة بتعبّي كلها أول ما تفتح (آيفون)
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const OUT = process.env.SHOTS; const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + __dirname + '/red.y4m'] });
  const c = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: OUT ? 1.5 : 1, permissions: ['camera', 'microphone'], hasTouch: true, isMobile: true });
  await c.addInitScript(() => {
    for (const [k, v] of Object.entries({ preOk: true, langAsked: true, colorSet: true, skipSetup: true, permsAsked: true, coachDone: true, permTip: true, device: { name: 'x', tier: 'med' }, token: 'tokL' })) localStorage.setItem('tt.' + k, JSON.stringify(v));
    localStorage.setItem('tt.account', JSON.stringify({ kind: 'guest', id: 'tokL', name: 'Zed' })); localStorage.setItem('tt.name', JSON.stringify('Zed'));
    Object.defineProperty(navigator, 'standalone', { get: () => true }); // آيفون من الشاشة الرئيسية
    window.__short = true; const d = Object.getOwnPropertyDescriptor(window, 'innerHeight'); Object.defineProperty(window, 'innerHeight', { get: () => d.get.call(window) - (window.__short ? 59 : 0), configurable: true });
    const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async q => {
      if (q && q.video && window.__cam) { const s = window.__cam(); if (q.audio) { try { (await g({ audio: true })).getTracks().forEach(t => s.addTrack(t)); } catch {} } return s; }
      if (q && q.video && q.video.facingMode) { q = JSON.parse(JSON.stringify(q)); delete q.video.facingMode; } return g(q);
    };
    // لفّة التلفون (بالعرض، واقف): h درجات لليمين
    window.__yaw = 0; window.yaw = h => { window.__yaw = h; dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: (450 - h) % 360, beta: 0, gamma: -89 })); };
  });
  if (process.env.CAM) await c.addInitScript({ path: process.env.CAM });
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:3000/'); await p.waitForTimeout(1500);
  const gate = await p.evaluate(() => Math.round(document.getElementById('gate').getBoundingClientRect().bottom));
  console.log(gate >= 392 ? 'start screen full' : 'start screen CUT ' + gate);
  if (OUT) await p.screenshot({ path: OUT + '/start.png' });
  await p.evaluate(() => { window.__short = false; dispatchEvent(new Event('resize')); });
  await p.tap('#gate'); await p.waitForTimeout(2000); await p.tap('#practice'); await p.waitForTimeout(700); if (await p.isVisible('#preModal')) await p.tap('#preOk');
  await p.waitForSelector('#game.on', { timeout: 90000 }); await p.waitForTimeout(4500);
  const go = async (to, ms = 700) => p.evaluate(([to, ms]) => new Promise(r => { const a = window.__yaw, t0 = performance.now(), f = () => { const q = Math.min(1, (performance.now() - t0) / ms); yaw(a + (to - a) * (0.5 - Math.cos(q * Math.PI) / 2)); q < 1 ? setTimeout(f, 16) : setTimeout(r, 450); }; f(); }), [to, ms]);
  const side = () => p.evaluate(() => document.getElementById('viewmodel').dataset.side);
  await p.evaluate(() => yaw(0)); if (OUT) fs.mkdirSync(OUT, { recursive: true });
  let ok = 0; const guns = ['pistol', 'smg', 'rifle', 'shotgun', 'sniper'];
  if (process.env.VIDEO) { await require(process.env.VIDEO)(p, go, guns); await b.close(); return; }
  for (const g of guns) {
    await p.locator(`#weapons [data-w=${g}]`).dispatchEvent('pointerdown'); await p.locator(`#weapons [data-w=${g}]`).dispatchEvent('click'); await p.waitForTimeout(700);
    const seq = [];
    for (const [n, h] of [['r', 0], ['m', -20], ['l', -45], ['m2', -20 - 5 + 0], ['r2', 5]]) {
      await go(h); seq.push(await side());
      if (OUT && n.length === 1) { await p.screenshot({ path: `${OUT}/${g}-${n}.png` }); await p.evaluate(() => document.getElementById('ads').click()); await p.waitForTimeout(450); await p.screenshot({ path: `${OUT}/${g}-${n}-ads.png` }); await p.evaluate(() => document.getElementById('ads').click()); await p.waitForTimeout(250); }
    }
    await go(0, 100); await go(5, 100); await go(0, 100); await p.evaluate(() => yaw(window.__yaw));
    const w = await p.evaluate(() => document.body.dataset.w); if (w === g && seq.join('') === 'rmlmr') ok++; else console.log(g, w, seq.join(''));
  }
  console.log('guns follow the phone', ok, '/5', 'errors', JSON.stringify(errs)); await b.close();
})();
