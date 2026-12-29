const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture=' + __dirname + '/' + (process.argv[2]||'person.y4m')] });
  const c = await b.newContext({ viewport: { width: 844, height: 390 }, permissions: ['camera','microphone'], hasTouch: true, isMobile: true });
  await c.addInitScript(() => { for (const [k,v] of Object.entries({preOk:true,langAsked:true,colorSet:true,skipSetup:true,permsAsked:true,coachDone:true,permTip:true,device:{name:'x',tier:'med'},token:'tokS'})) localStorage.setItem('tt.'+k, JSON.stringify(v)); localStorage.setItem('tt.account', JSON.stringify({kind:'guest',id:'tokS',name:'Zed'})); localStorage.setItem('tt.name', JSON.stringify('Zed')); const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = c => { if (c && c.video && c.video.facingMode) { c = JSON.parse(JSON.stringify(c)); delete c.video.facingMode; } return g(c); }; });
  const p = await c.newPage(); const logs = []; p.on('pageerror', e => logs.push(e.message));
  await p.goto('http://localhost:3000/'); await p.tap('#gate'); await p.waitForTimeout(2000);
  await p.tap('#practice'); await p.waitForTimeout(700); if (await p.isVisible('#preModal')) await p.tap('#preOk');
  await p.waitForSelector('#game.on', { timeout: 90000 }); await p.waitForTimeout(6000);
  const toasts = []; await p.exposeFunction('tlog', t => toasts.push(t)); await p.evaluate(() => new MutationObserver(() => { const t = document.getElementById('toast')?.textContent; if (t) tlog(t); }).observe(document.body, { subtree: true, childList: true, characterData: true }));
  console.log(JSON.stringify(await p.evaluate(async () => { const v = await import('/js/vision.js'); const st = v.state; return { ready: st.ready, mode: st.mode, w: st.w, h: st.h, n: st.poses.length, poses: st.poses.map(q => ({ human: q.human, seen: q.seen, size: q.size, box: q.box, mask: !!q.mask, torso: !!q.torso, head: !!q.head })), hit: v.hitAt(0.5, 0.5) }; })));
  let hits = 0;
  for (let i = 0; i < 8; i++) { await p.locator('#fire').dispatchEvent('pointerdown'); await p.locator('#fire').dispatchEvent('pointerup'); await p.waitForTimeout(120); if (await p.evaluate(() => document.getElementById('hitmark').className.includes('go'))) hits++; await p.evaluate(() => document.getElementById('hitmark').className = ''); await p.waitForTimeout(600); }
  await p.screenshot({ path: 'shoot.png' });
  console.log('hits', hits, '/8', [...new Set(toasts)].slice(0, 6), logs);
  await b.close();
})();
