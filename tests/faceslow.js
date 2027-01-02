// النت البطيء: ملف البصمة (6MB) بيتأخر 8 ثواني — الدائرة لازم تضل تتابع الوجه (ما تعلق) وبعدين تحفظ
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture=' + __dirname + '/face_full.y4m'] });
  const c = await b.newContext({ viewport: { width: 844, height: 390 }, permissions: ['camera','microphone'], hasTouch: true, isMobile: true });
  await c.addInitScript(() => { for (const [k,v] of Object.entries({preOk:true,langAsked:true,colorSet:true,permsAsked:true,coachDone:true,permTip:true,device:{name:'x',tier:'med'},token:'t9'})) localStorage.setItem('tt.'+k, JSON.stringify(v)); });
  await c.route(/face_recognition_model\.bin/, async r => { await new Promise(z => setTimeout(z, 8000)); r.continue(); });
  const p = await c.newPage(); await p.goto('http://localhost:3000/'); await p.waitForTimeout(800);
  await p.evaluate(() => document.getElementById('faceBtn')?.click());
  const T0 = Date.now(); let follow = null, saved = null;
  for (let i = 0; i < 40; i++) { await p.waitForTimeout(500);
    const [hid, hint] = await p.evaluate(() => [document.getElementById('faceModal').hidden, document.getElementById('faceHint').textContent]);
    if (follow == null && /ثابت/.test(hint)) follow = (Date.now() - T0) / 1000;
    if (hid) { saved = (Date.now() - T0) / 1000; break; } }
  console.log('follows face after', follow, 's; saved after', saved, 's');
  console.log(follow != null && follow < 6 && saved != null ? 'slow net ok' : 'slow net STUCK');
  await b.close();
})();
