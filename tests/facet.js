const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture=' + __dirname + '/face_full.y4m'] });
  const c = await b.newContext({ viewport: { width: 844, height: 390 }, permissions: ['camera','microphone'], hasTouch: true, isMobile: true });
  await c.addInitScript(() => { for (const [k,v] of Object.entries({preOk:true,langAsked:true,colorSet:true,permsAsked:true,coachDone:true,permTip:true,device:{name:'x',tier:'med'},token:'t9'})) localStorage.setItem('tt.'+k, JSON.stringify(v)); });
  const p = await c.newPage(); const logs=[]; p.on('pageerror', e => logs.push('ERR '+e.message)); p.on('console', m => { if (m.type()!=='log') logs.push(m.type()+' '+m.text()); });
  p.on('requestfailed', r => logs.push('FAIL '+r.url()));
  await p.goto('http://localhost:3000/'); await p.waitForTimeout(Number(process.env.FACE_WAIT || 1500));
  await p.evaluate(() => document.getElementById('faceBtn')?.click()); 
  const T0=Date.now(); for (let i=0;i<20;i++){ await p.waitForTimeout(500); if(await p.evaluate(()=>document.getElementById("faceModal").hidden)){console.log("saved after",(Date.now()-T0)/1000,"s");break;} console.log(i, await p.evaluate(()=>[document.getElementById('faceModal').hidden, document.getElementById('faceHint')?.textContent, document.getElementById('faceCam').videoWidth])); }
  console.log(logs.join('\n')); await b.close();
})();
