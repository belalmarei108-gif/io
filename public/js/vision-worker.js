// Worker الفحص: بيشغّل MediaPipe بعيد عن الواجهة.
import { FilesetResolver, PoseLandmarker } from '/vendor/mediapipe/vision_bundle.mjs';
import { toPoses, WASM_URL, POSE_OPTS } from './vision-core.js';

// بالـWorker من نوع module ما في importScripts، وMediaPipe بيرجع لـimport() اللي ما بيعرّف ModuleFactory عالـglobal.
// هون منحمّل ملف الـwasm loader ومنشغّله بالـscope العام تبع الـWorker عشان يشتغل الفحص بعيد عن الواجهة (بدون تعليق).
self.import = async url => {
  const src = await (await fetch(url)).text();
  (0, eval)(src + '\n;self.ModuleFactory = self.ModuleFactory || (typeof ModuleFactory !== "undefined" ? ModuleFactory : undefined);');
};
let lm = null;
self.onmessage = async e => {
  const m = e.data;
  if (m.type === 'init') {
    try {
      const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
      const model = new Uint8Array(m.model);
      if (m.numPoses) POSE_OPTS.numPoses = m.numPoses;
      let delegate = 'GPU';
      try {
        if (m.cpu) throw 0; // الأجهزة القديمة: منروح عالمعالج مباشرة
        lm = await PoseLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetBuffer: model, delegate: 'GPU' }, canvas: new OffscreenCanvas(1, 1), ...POSE_OPTS });
      } catch {
        delegate = 'CPU';
        lm = await PoseLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetBuffer: model, delegate: 'CPU' }, ...POSE_OPTS });
      }
      self.postMessage({ type: 'ready', delegate });
    } catch (err) { self.postMessage({ type: 'error', message: String(err?.message || err) }); }
    return;
  }
  if (m.type === 'frame') {
    const t0 = performance.now();
    let poses = [];
    try { poses = toPoses(lm.detectForVideo(m.bmp, m.ts), m.w, m.h); } catch (err) { /* لقطة خربانة: منتخطاها */ }
    m.bmp.close();
    const ms = performance.now() - t0;
    self.postMessage({ type: 'result', poses, w: m.w, h: m.h, crop: m.crop, vw: m.vw, vh: m.vh, ms }, poses.filter(p => p.mask).map(p => p.mask.buffer));
  }
};
