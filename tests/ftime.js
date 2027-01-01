const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage(); await p.goto('http://localhost:3000/');
 console.log(await p.evaluate(async () => { const f = await import('/js/face.js'); const t0 = performance.now(); await f.loadFaceLite(); const t1 = performance.now(); await f.loadFace(); const t2 = performance.now();
  const c=document.createElement('canvas');c.width=c.height=320; const t3=performance.now(); await f.faceBox(c); const t4=performance.now(); await f.faceFull(c); const t5=performance.now();
  return JSON.stringify({lite:Math.round(t1-t0),full:Math.round(t2-t1),box:Math.round(t4-t3),fullrun:Math.round(t5-t4)}); })); await b.close(); })();
