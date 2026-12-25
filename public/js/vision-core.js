// منطق مشترك بين الـWorker والصفحة: تحويل نتيجة الكشف لراس/جذع/حجم.
const L = { nose: 0, eyeL: 2, eyeR: 5, earL: 7, earR: 8, shL: 11, shR: 12, hipL: 23, hipR: 24 };
export const MODEL_URL = '/models/pose_landmarker_lite.task';
export const WASM_URL = '/vendor/mediapipe/wasm';
export const POSE_OPTS = {
  runningMode: 'VIDEO', numPoses: 4,
  minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.4, // أقل من هيك كان يشوف «إنسان» بضو أو كرسي
  outputSegmentationMasks: true,
};
// تحويل نتيجة الكشف (مع إغلاق الأقنعة)
export function toPoses(res, w, h) {
  const poses = [];
  const masks = res.segmentationMasks || [];
  for (let i = 0; i < res.landmarks.length; i++) {
    const m = masks[i];
    let mask = null, mw = 0, mh = 0, area = 0;
    if (m) {
      mw = m.width; mh = m.height;
      const f = m.getAsFloat32Array();
      mask = new Uint8Array(f.length);
      for (let k = 0; k < f.length; k++) { const v = f[k] * 255; mask[k] = v; if (v > 127) area++; }
    }
    const lm = res.landmarks[i];
    // إنسان حقيقي: لازم يبيّن راس أو كتفين بوضوح، وقناع الجسم مش فاضي (الأشياء الجامدة بتطلع بقناع صغير وأطراف مش واضحة)
    const v = k => (lm[k]?.visibility ?? 1) > 0.5;
    const body = (v(11) && v(12)) || (v(0) && (v(2) || v(5)));
    const fr = area / (mw * mh || 1);
    if (!body || (mask && fr < 0.004)) continue;
    poses.push(describePose(lm.map(p => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility })), mask, mw, mh, fr, w, h));
  }
  for (const m of masks) m.close();
  return poses;
}
export function describePose(lm, mask, mw, mh, area, w, h) {
  const vis = i => (lm[i]?.visibility ?? 1) > 0.35;
  const px = i => ({ x: lm[i].x * w, y: lm[i].y * h });
  // الراس: من الأذنين/العيون/الأنف
  const headPts = [L.nose, L.eyeL, L.eyeR, L.earL, L.earR].filter(vis).map(px);
  const shW = Math.hypot((lm[L.shL].x - lm[L.shR].x) * w, (lm[L.shL].y - lm[L.shR].y) * h);
  let head = null;
  if (headPts.length >= 2) {
    const cx = headPts.reduce((s, p) => s + p.x, 0) / headPts.length;
    const cy = headPts.reduce((s, p) => s + p.y, 0) / headPts.length;
    const earW = vis(L.earL) && vis(L.earR) ? Math.hypot((lm[L.earL].x - lm[L.earR].x) * w, (lm[L.earL].y - lm[L.earR].y) * h) : 0;
    const r = Math.max(earW * 0.75, shW * 0.33, 6);
    const pa = vis(L.earR) && vis(L.earL) ? [L.earR, L.earL] : vis(L.eyeR) && vis(L.eyeL) ? [L.eyeR, L.eyeL] : null;
    let ang = 0;
    if (pa) { const A = px(pa[0]), B = px(pa[1]); ang = Math.atan2(B.y - A.y, B.x - A.x); if (Math.abs(ang) > Math.PI / 2) ang += Math.PI; if (Math.abs(ang) > 0.8) ang = 0; }
    head = { x: cx, y: cy - r * 0.15, r, ang };
  }
  // الجذع: مضلع الكتفين والوركين (إذا الوركين مش ظاهرين منمدّه لتحت)
  let torso = null;
  if (vis(L.shL) && vis(L.shR)) {
    const a = px(L.shL), b = px(L.shR);
    let c, d;
    if (vis(L.hipL) && vis(L.hipR)) { c = px(L.hipR); d = px(L.hipL); }
    else { const dy = shW * 1.3; c = { x: b.x, y: b.y + dy }; d = { x: a.x, y: a.y + dy }; }
    const mx = (a.x + b.x + c.x + d.x) / 4, my = (a.y + b.y + c.y + d.y) / 4;
    torso = [a, b, c, d].map(p => ({ x: mx + (p.x - mx) * 1.12, y: my + (p.y - my) * 1.08 }));
  }
  // حجم الجسم بالصورة (تقدير للمسافة)
  const ys = lm.filter((p, i) => i > 10 && (p.visibility ?? 1) > 0.3).map(p => p.y);
  const xs = lm.filter(p => (p.visibility ?? 1) > 0.3).map(p => p.x);
  const spanY = ys.length ? Math.max(...ys) - Math.min(...ys) : 0;
  const torsoLen = torso ? Math.abs((torso[2].y + torso[3].y) / 2 - (torso[0].y + torso[1].y) / 2) / h : 0;
  const size = Math.min(1, Math.max(spanY, torsoLen * 3.1, (head?.r || 0) * 2 / h * 7));
  const allY = lm.map(p => p.y), bx = { x0: Math.min(...xs, 1), x1: Math.max(...xs, 0), y0: Math.min(...allY), y1: Math.max(...allY) };
  if (head) bx.y0 = Math.min(bx.y0, (head.y - head.r) / h);
  // هل هو إنسان فعلاً؟ (الأشياء الجامدة أحياناً بتطلع «إنسان» وهمي)
  const v6 = i => (lm[i]?.visibility ?? 1) > 0.6;
  // كتفين واضحين + (الراس أو ورك أو الكوعين) — هيك الطخ عالصدر من قريب (بدون راس ووركين بالصورة) بينحسب
  let human = v6(L.shL) && v6(L.shR) && (v6(L.nose) || v6(L.hipL) || v6(L.hipR) || (v6(13) && v6(14)));
  if (human && mask) { // القناع لازم يكون فعلاً على الجسم: الكتفين ونص الصدر
    const mvAt = (fx, fy) => { const x = Math.round(fx * mw), y = Math.round(fy * mh); return x >= 0 && y >= 0 && x < mw && y < mh ? mask[y * mw + x] : 0; };
    const a = lm[L.shL], b = lm[L.shR], sw = Math.hypot(a.x - b.x, a.y - b.y);
    const chest = [(a.x + b.x) / 2, (a.y + b.y) / 2 + sw * 0.35];
    const hits = [mvAt(a.x, a.y), mvAt(b.x, b.y), mvAt(chest[0], chest[1])].filter(v => v > 110).length;
    human = hits >= 2 && area > 0.006;
  }
  if (human && head && shW > 0) { const k = head.r / shW; if (k < 0.2 || k > 1.6) human = false; } // راس وكتاف بنسبة إنسان
  // فحص أشد (الضو/الباب/الصوبة كانت تطلع إنسان): شكل الجسم لازم يكون منطقي، والجذع مليان «إنسان» بالقناع
  if (human) {
    const v75 = i => (lm[i]?.visibility ?? 1) > 0.75;
    const A = px(L.shL), B = px(L.shR), swp = Math.hypot(A.x - B.x, A.y - B.y), mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
    if (!v75(L.shL) || !v75(L.shR) || swp < 8) human = false;
    else if (Math.abs(A.y - B.y) > swp * 0.7) human = false;                       // الكتفين مايلين كتير: مش إنسان واقف
    if (human && v6(L.nose)) { const N = px(L.nose); if (N.y > mid.y - swp * 0.12 || Math.abs(N.x - mid.x) > swp * 0.9) human = false; } // الراس فوق الكتفين وبالنص
    if (human && v6(L.hipL) && v6(L.hipR)) { const C = px(L.hipL), D = px(L.hipR), hm = { y: (C.y + D.y) / 2 }, hw = Math.hypot(C.x - D.x, C.y - D.y); const dy = (hm.y - mid.y) / swp; if (dy < 0.6 || dy > 3.8 || hw < swp * 0.35 || hw > swp * 1.7) human = false; }
    if (human && mask && torso) { // الجذع: شبكة نقاط جوّاته، لازم أغلبها «إنسان» بثقة عالية
      const [p0, p1, p2, p3] = torso; let n = 0, good = 0;
      for (let i = 1; i <= 4; i++) for (let j = 1; j <= 4; j++) {
        const u = i / 5, v = j / 5, tx = p0.x + (p1.x - p0.x) * u, ty = p0.y + (p1.y - p0.y) * u, bx2 = p3.x + (p2.x - p3.x) * u, by2 = p3.y + (p2.y - p3.y) * u;
        const X = Math.round((tx + (bx2 - tx) * v) / w * mw), Y = Math.round((ty + (by2 - ty) * v) / h * mh);
        if (X < 0 || Y < 0 || X >= mw || Y >= mh) continue; n++; if (mask[Y * mw + X] > 150) good++;
      }
      if (n >= 6 && good / n < 0.6) human = false;
    }
  }
  // بالزوم (القناصة) أو من قريب: بيبيّن الراس بس بدون كتفين — منقبل وجه واضح بشكل إنسان (عينين وأنف بمكانهم، والقناع عالوجه)
  if (!human) {
    const v8 = i => (lm[i]?.visibility ?? 1) > 0.8;
    if (v8(L.nose) && v8(L.eyeL) && v8(L.eyeR)) {
      const N = px(L.nose), El = px(L.eyeL), Er = px(L.eyeR), ed = Math.hypot(El.x - Er.x, El.y - Er.y);
      const eyeY = Math.min(El.y, Er.y), x0 = Math.min(El.x, Er.x), x1 = Math.max(El.x, Er.x);
      let face = ed >= 6 && Math.abs(El.y - Er.y) < ed * 0.5 && N.y > eyeY - ed * 0.05 && N.y < eyeY + ed * 1.4 && N.x > x0 - ed * 0.6 && N.x < x1 + ed * 0.6;
      if (face && vis(L.earL) && vis(L.earR)) { const ew = Math.hypot((lm[L.earL].x - lm[L.earR].x) * w, (lm[L.earL].y - lm[L.earR].y) * h); if (ew < ed * 1.1 || ew > ed * 4.5) face = false; }
      if (face && mask) {
        const mvAt = (p) => { const x = Math.round(p.x / w * mw), y = Math.round(p.y / h * mh); return x >= 0 && y >= 0 && x < mw && y < mh ? mask[y * mw + x] : 0; };
        const fh = [mvAt(N), mvAt(El), mvAt(Er), mvAt({ x: (El.x + Er.x) / 2, y: eyeY - ed * 0.6 })].filter(v => v > 120).length;
        face = fh >= 3 && area > 0.004;
      }
      if (face) human = true;
    }
  }
  return { lm, mask, mw, mh, area, head, torso, size, box: bx, headVis: headPts.length >= 2, human };
}

