const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture=' + __dirname + '/pan.y4m'] });
  const c = await b.newContext({ viewport: { width: 844, height: 390 }, permissions: ['camera','microphone'], hasTouch: true, isMobile: true });
  await c.addInitScript(() => { for (const [k,v] of Object.entries({preOk:true,langAsked:true,colorSet:true,skipSetup:true,permsAsked:true,coachDone:true,permTip:true,device:{name:'x',tier:'med'},token:'tokP'})) localStorage.setItem('tt.'+k, JSON.stringify(v)); localStorage.setItem('tt.account', JSON.stringify({kind:'guest',id:'tokP',name:'Zed'})); localStorage.setItem('tt.name', JSON.stringify('Zed')); const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = c => { if (c && c.video && c.video.facingMode) { c = JSON.parse(JSON.stringify(c)); delete c.video.facingMode; } return g(c); }; });
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:3000/'); await p.tap('#gate'); await p.waitForTimeout(2000);
  await p.tap('#practice'); await p.waitForTimeout(700); if (await p.isVisible('#preModal')) await p.tap('#preOk');
  await p.waitForSelector('#game.on', { timeout: 90000 }); await p.waitForTimeout(4000);
  const fs = require('fs'); fs.rmSync('nv2', { recursive: true, force: true }); fs.mkdirSync('nv2');
  // throw at the wall left of the person (no target snap): drag a little left
  const bb = await p.locator('#nade').boundingBox(); const x = bb.x + bb.width / 2, y = bb.y + bb.height / 2;
  await p.locator('#nade').dispatchEvent('pointerdown', { clientX: x, clientY: y, pointerId: 1 });
  await p.mouse.move(x, y); 
  await p.locator('#nade').dispatchEvent('pointerup', { clientX: x, clientY: y, pointerId: 1 });
  const t0 = Date.now(); let f = 0, hit = false;
  while (Date.now() - t0 < 3600) { await p.screenshot({ path: `nv2/f${String(f++).padStart(4, '0')}.png` }); if (await p.evaluate(() => document.body.innerText.includes('قنبلتك'))) hit = true; }
  console.log('grenade', hit ? 'HIT' : 'MISS', errs); await b.close();
})();
