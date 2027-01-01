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
  const bootGone = await p.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 4000 }).then(() => true, () => false);
  console.log(bootGone ? 'loading screen gone' : 'loading screen STUCK');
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
  for (const g of guns) { // السلاح بيضل يمين وبيتحرك/بيميل مع لفّة التلفون
    await p.locator(`#weapons [data-w=${g}]`).dispatchEvent('pointerdown'); await p.locator(`#weapons [data-w=${g}]`).dispatchEvent('click'); await p.waitForTimeout(700);
    const tx = () => p.evaluate(() => { const m = document.getElementById('viewmodel').style.transform.match(/translate\(([-\d.]+)%/); return m ? +m[1] : 0; });
    const x0 = await tx(); const mv = go(-30, 700); await p.waitForTimeout(380); const x1 = await tx(); await mv; await go(0, 700);
    const w = await p.evaluate(() => document.body.dataset.w), sd = await side();
    if (w === g && Math.abs(x1 - x0) > 0.8 && sd === 'r') ok++; else console.log(g, w, x0, x1, sd);
  }
  // السهم الأحمر: من وين إجت الطلقة
  const hd = await p.evaluate(() => { window.__hitDir(90); const e = document.querySelector('.hitDir'); return e && getComputedStyle(e).rotate; });
  if (OUT) { await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/hitdir.png' }); }
  console.log(hd === '90deg' ? 'hit arrow ok' : 'hit arrow BAD ' + hd);
  // بعد التعبئة وهو عالعدسة: بيرجع عالعدسة
  await p.locator('#weapons [data-w=rifle]').dispatchEvent('pointerdown'); await p.locator('#weapons [data-w=rifle]').dispatchEvent('click'); await p.waitForTimeout(900);
  await p.evaluate(() => { const f = document.getElementById('fire'); f.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7 })); setTimeout(() => f.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 })), 90); }); await p.waitForTimeout(700);
  await p.evaluate(() => document.getElementById('ads').click()); await p.waitForTimeout(500);
  await p.evaluate(() => { const b = document.getElementById('reload'); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); b.click(); }); await p.waitForTimeout(600);
  const mid = await p.evaluate(() => document.body.classList.contains('ads3d')); await p.waitForTimeout(4000);
  const back = await p.evaluate(() => document.body.classList.contains('ads3d'));
  console.log(!mid && back ? 'zoom back after reload' : 'zoom NOT back ' + mid + ' ' + back);
  console.log('follow the phone', ok, '/5', 'errors', JSON.stringify(errs)); await b.close();
})();
