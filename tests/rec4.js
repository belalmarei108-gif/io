const { chromium } = require('playwright');

(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture=' + __dirname + '/person.y4m'] });
  const errs = [];
  const mkCtx = async (name, token) => { const c = await b.newContext({ viewport: { width: 844, height: 390 }, permissions: ['camera','microphone'], hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await c.addInitScript(([name, token]) => { for (const [k,v] of Object.entries({preOk:true,langAsked:true,colorSet:true,skipSetup:true,permsAsked:true,coachDone:true,permTip:true,device:{name:'x',tier:'med'},token})) localStorage.setItem('tt.'+k, JSON.stringify(v)); if (name) { localStorage.setItem('tt.account', JSON.stringify({kind:'guest',id:token,name})); localStorage.setItem('tt.name', JSON.stringify(name)); } const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = c => { if (c && c.video && c.video.facingMode) { c = JSON.parse(JSON.stringify(c)); delete c.video.facingMode; } return g(c); }; }, [name, token]);
    const p = await c.newPage(); await p.clock.install(); p.on('pageerror', e => errs.push(e.message)); return p; };
  const p2 = await mkCtx('Zed', 'tok2'); await p2.goto('http://localhost:3000/'); await p2.tap('#gate'); await p2.waitForTimeout(2000);
  await p2.tap('#practice'); await p2.waitForTimeout(700); if (await p2.isVisible('#preModal')) await p2.tap('#preOk'); await p2.waitForSelector('#game.on', { timeout: 90000 }); await p2.waitForTimeout(2500); await p2.waitForFunction(() => ['pistol','rifle','smg','shotgun','sniper'].every(g => true));

  const p = p2;
  let f = 0; require('fs').rmSync('sm4', { recursive: true, force: true }); require('fs').mkdirSync('sm4');
  for (const w of ['pistol', 'rifle', 'smg', 'shotgun', 'sniper']) {
    await p.locator(`#weapons [data-w="${w}"]`).tap(); await p.waitForTimeout(300);
    for (let i = 0; i < 2; i++) { await p.locator('#fire').tap(); await p.waitForTimeout(450); } await p.waitForTimeout(500);
    const ms = { pistol: 2300, rifle: 2400, smg: 2400, shotgun: 2400, sniper: 3000 }[w];
    await p.clock.pauseAt(await p.evaluate(() => Date.now()) + 50);
    for (let i = 0; i < 12; i++) { await p.clock.runFor(33); await p.screenshot({ path: `sm4/f${String(f++).padStart(4, '0')}.png` }); }
    await p.evaluate(() => { document.body.classList.remove('vweak'); document.getElementById('reload').click(); });
    await p.evaluate(() => { window.__t0 = performance.now(); });
    const N = Math.ceil((ms + 500) / 33);
    for (let i = 0; i < N; i++) {
      await p.clock.runFor(33);
      await p.evaluate(t => { for (const a of document.getAnimations()) { if (a.__s === undefined) a.__s = t - 33; a.pause(); a.currentTime = Math.max(0, t - a.__s); } }, (i + 1) * 33);
      await p.screenshot({ path: `sm4/f${String(f++).padStart(4, '0')}.png` });
    }
    await p.evaluate(() => { for (const a of document.getAnimations()) a.play(); });
    await p.clock.resume(); await p.waitForTimeout(800);
  }
  console.log('errors', errs); await b.close();
})();
