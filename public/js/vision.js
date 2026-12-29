// نظام التصويب: كشف الأشخاص بالكاميرا (MediaPipe Pose) مع قناع الجسم، وتحديد الراس/الجسم/الأطراف بدقة.
import { toPoses, MODEL_URL, WASM_URL, POSE_OPTS } from './vision-core.js';

let DET_W = 512;
export function setDetW(w) { DET_W = w; }
let NUM_POSES = 4; export function setPoses(n) { NUM_POSES = n; }
let PREFER_CPU = false; export function setPreferCpu(v) { PREFER_CPU = !!v; } // الآيباد القديم: المعالج بدل كرت الشاشة عشان سفاري ما يسكّر الصفحة           // عرض الصورة اللي بتنفحص (أسرع بكثير من فحص الـ4K كاملة)

let landmarker = null;         // وضع احتياطي على نفس المسار
let worker = null, busy = false;
let det, dctx, smp, sctx;
let lastTs = -1;
let boost = false;
export function setBoost(on) { boost = !!on; }
export const state = { poses: [], w: 0, h: 0, crop: 1, ms: 0, ready: false, mode: '', tPose: 0 };
// متابعة الحركة: منحسب سرعة كل شخص بين فحص والثاني، ومنتوقّع وينه هلق
// (الفحص بياخذ وقت، فبدون هيك الإطار والإصابة بيضلوا ورا الشخص لما يتحرك)
// آخر ناس شفناهم (حتى لو فحص واحد ما شافهم): عشان عدّاد «شفناه كم مرة» ما يرجع للصفر من فحص ضايع
let lastSeen = [], lastSeenT = 0;
function track(np, tCap) {
  const useOld = state.poses.length ? state.poses : (tCap - lastSeenT < 1500 ? lastSeen : []);
  const old = useOld, dtF = tCap - (state.poses.length ? (state.tPose || 0) : lastSeenT);
  for (const p of np) {
    p.vx = 0; p.vy = 0; p.seen = 1;
    if (!p.box || !old.length || !(dtF > 0) || dtF > 1500) continue; // التلفون البطيء: فحص كل ثانية تقريباً لازم يضل ماشي
    const cx = (p.box.x0 + p.box.x1) / 2, cy = (p.box.y0 + p.box.y1) / 2;
    let bo = null, bd = 0.25;
    for (const o of old) { if (!o.box) continue; const d = Math.hypot((o.box.x0 + o.box.x1) / 2 - cx, (o.box.y0 + o.box.y1) / 2 - cy); if (d < bd) { bd = d; bo = o; } }
    if (!bo) continue;
    p.seen = Math.min(99, (bo.seen || 1) + 1); // كم فحص ورا بعض شفناه بنفس المكان
    const vx = (cx - (bo.box.x0 + bo.box.x1) / 2) / dtF, vy = (cy - (bo.box.y0 + bo.box.y1) / 2) / dtF;
    const cap = 0.002; // أقصى سرعة معقولة (عرض الشاشة بنص ثانية)
    p.vx = Math.max(-cap, Math.min(cap, (bo.vx || 0) * 0.4 + vx * 0.6));
    p.vy = Math.max(-cap, Math.min(cap, (bo.vy || 0) * 0.4 + vy * 0.6));
  }
  state.tPose = tCap;
  if (np.length) { lastSeen = np; lastSeenT = tCap; }
  return np;
}
// قديش لازم نزيح كل شخص لقدّام (بالوقت من آخر فحص، لحد 180ms)
export function predDt() { return Math.min(180, Math.max(0, performance.now() - (state.tPose || 0))); }
export function predShift(p) { const dt = predDt(); return [(p?.vx || 0) * dt, (p?.vy || 0) * dt]; }

async function fetchWithProgress(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('model ' + res.status);
  const total = Number(res.headers.get('content-length')) || 5_800_000;
  const reader = res.body.getReader();
  const chunks = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); got += value.length;
    onProgress?.(Math.min(0.95, got / total));
  }
  const out = new Uint8Array(got); let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

// الفحص بيصير بـWorker منفصل: الواجهة والطخ والصوت ما بيعلقوا أبداً حتى لو الجهاز بطيء.
function startWorker(model) {
  return new Promise((resolve, reject) => {
    let w;
    try { w = new Worker('/js/vision-worker.js', { type: 'module' }); } catch (e) { return reject(e); }
    const to = setTimeout(() => { w.terminate(); reject(new Error('worker timeout')); }, 90000);
    w.onmessage = e => {
      const m = e.data;
      if (m.type === 'ready') { clearTimeout(to); state.mode = 'worker-' + m.delegate; resolve(w); }
      else if (m.type === 'error') { clearTimeout(to); w.terminate(); reject(new Error(m.message)); }
      else if (m.type === 'result') {
        busy = false;
        state.poses = track(m.poses, performance.now() - (m.ms || 0) * 0.5); state.w = m.w; state.h = m.h; state.crop = m.crop; state.vw = m.vw; state.vh = m.vh;
        state.ms = state.ms * 0.85 + m.ms * 0.15;
      }
    };
    w.onerror = e => { clearTimeout(to); reject(new Error(e.message || 'worker error')); };
    w.postMessage({ type: 'init', model: model.buffer, numPoses: NUM_POSES, cpu: PREFER_CPU }, [model.buffer]);
  });
}

// مرة وحدة بس: إذا التحميل شغال بالخلفية، اللي بيطلبه بعدين بيستنى نفس التحميل
let initP = null, progCb = null;
export function initVision(onProgress) {
  progCb = onProgress || progCb;
  if (state.ready) { onProgress?.(1); return Promise.resolve(); }
  if (!initP) initP = initVisionNow(p => progCb?.(p)).catch(e => { initP = null; throw e; });
  return initP;
}
async function initVisionNow(onProgress) {
  if (state.ready) return;
  const model = await fetchWithProgress(MODEL_URL, p => onProgress?.(p * 0.9));
  det = document.createElement('canvas'); dctx = det.getContext('2d', { alpha: false });
  smp = document.createElement('canvas'); smp.width = smp.height = 12; sctx = smp.getContext('2d', { willReadFrequently: true });
  try {
    if (typeof OffscreenCanvas === 'undefined') throw new Error('no offscreen');
    worker = await startWorker(model.slice());
  } catch (e) {
    console.warn('worker unavailable, main-thread fallback:', e.message);
    const { FilesetResolver, PoseLandmarker } = await import('/vendor/mediapipe/vision_bundle.mjs');
    const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
    const opts = delegate => ({ baseOptions: { modelAssetBuffer: model, delegate }, ...POSE_OPTS });
    try { landmarker = await PoseLandmarker.createFromOptions(fileset, opts('GPU')); state.mode = 'main-GPU'; }
    catch { landmarker = await PoseLandmarker.createFromOptions(fileset, opts('CPU')); state.mode = 'main-CPU'; }
  }
  state.ready = true;
  onProgress?.(1);
}

// فحص لقطة من الفيديو. crop = تقريب رقمي (القناص) فبنفحص بس النص المكبّر بدقة أعلى.
export function detect(video, crop = 1) {
  if (!state.ready || video.readyState < 2) return;
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw) return;
  if (worker && busy) return;  // لسا اللقطة السابقة بالفحص: منتخطى (بدون تراكم)
  const sw = vw / crop, sh = vh / crop, sx = (vw - sw) / 2, sy = (vh - sh) / 2;
  const w = DET_W, h = Math.round(DET_W * sh / sw);
  if (det.width !== w || det.height !== h) { det.width = w; det.height = h; }
  dctx.filter = boost ? 'brightness(1.7) contrast(1.1)' : 'none';
  dctx.drawImage(video, sx, sy, sw, sh, 0, 0, w, h);
  let ts = performance.now(); if (ts <= lastTs) ts = lastTs + 1; lastTs = ts;
  if (worker) {
    busy = true;
    createImageBitmap(det).then(bmp => worker.postMessage({ type: 'frame', bmp, ts, w, h, crop, vw, vh }, [bmp])).catch(() => { busy = false; });
    return;
  }
  const t0 = performance.now();
  const res = landmarker.detectForVideo(det, ts);
  state.poses = track(toPoses(res, w, h), t0); state.w = w; state.h = h; state.crop = crop; state.vw = vw; state.vh = vh;
  state.ms = state.ms * 0.85 + (performance.now() - t0) * 0.15;
}

function inPoly(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < (b.x - a.x) * (pt.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

// فحص نقطة (إحداثيات 0..1 بالصورة المفحوصة): مين انصاب ووين.
// الإيدين والإجرين: خطوط بين المفاصل (كتف-كوع-رسغ، ورك-ركبة-كاحل)
const LIMBS = [[11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]];
function segDist(p, a, b) {
  const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2));
  return Math.hypot(p.x - a.x - vx * t, p.y - a.y - vy * t);
}
// نكبّر شكل الجذع حوالين نصّه (عشان الطخة تمسك اللاعب حتى لو تحرك شوي)
function grow(poly, k) { const cx = poly.reduce((a, q) => a + q.x, 0) / poly.length, cy = poly.reduce((a, q) => a + q.y, 0) / poly.length; return poly.map(q => ({ x: cx + (q.x - cx) * k, y: cy + (q.y - cy) * k })); }
export function hitAt(nx, ny) {
  const { w, h, poses } = state;
  if (!w) return null;
  const nx0 = nx, ny0 = ny;
  let best = null;
  poses.forEach((p, i) => {
    // لازم يكون إنسان حقيقي: جسمه منطقي، وشفناه ثابت 3 فحوصات ورا بعض (الضو/الباب بيطلع لحظة وبيختفي)
    if (p.human === false || (p.seen || 1) < 2) return; // لازم يكون إنسان، وشفناه مرتين ورا بعض على الأقل (الضو/الباب بيطلع لحظة وبيختفي)
    const [sx, sy] = predShift(p); nx = nx0 - sx; ny = ny0 - sy; // النقطة بالنسبة لمكانه وقت آخر فحص
    const pt = { x: nx * w, y: ny * h };
    let mv = 0;
    if (p.mask) {
      const mx = Math.min(p.mw - 1, Math.max(0, Math.round(nx * p.mw))), my = Math.min(p.mh - 1, Math.max(0, Math.round(ny * p.mh)));
      // أعلى قيمة بمربع 3×3 حوالين النقطة (القناع أحياناً بيكون ضعيف عالأطراف والملابس الغامقة)
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const x = mx + ox, y = my + oy; if (x < 0 || y < 0 || x >= p.mw || y >= p.mh) continue;
        mv = Math.max(mv, p.mask[y * p.mw + x] * (ox || oy ? 0.85 : 1));
      }
    }
    const noMask = !p.mask;
    const hd = p.head ? Math.hypot(pt.x - p.head.x, pt.y - p.head.y) : Infinity;
    const inHead = hd <= (p.head?.r || 0) * 1.45 || (p.head && pt.y < p.head.y && pt.y > p.head.y - p.head.r * 2 && Math.abs(pt.x - p.head.x) < p.head.r * 1.2); // مع الجبهة والشعر // أوسع شوي: الشخص بيتحرك بين فحص والثاني
    const inTorso = p.torso && (inPoly(pt, p.torso) || inPoly(pt, grow(p.torso, 1.18)));
    // سماكة الأطراف حسب عرض الكتفين
    let limbD = Infinity, thick = 0;
    if (p.lm) {
      const lm = p.lm, vis = k => (lm[k]?.visibility ?? 1) > 0.2; // حتى لو جزء منه مخبّى (تحت طاولة مثلاً)
      const sh = lm[11] && lm[12] ? Math.hypot((lm[11].x - lm[12].x) * w, (lm[11].y - lm[12].y) * h) : 0;
      thick = Math.max(6, sh * 0.3);
      for (const [a, b] of LIMBS) {
        if (!lm[a] || !lm[b] || !vis(a) || !vis(b)) continue;
        limbD = Math.min(limbD, segDist(pt, { x: lm[a].x * w, y: lm[a].y * h }, { x: lm[b].x * w, y: lm[b].y * h }));
      }
    }
    const nearLimb = limbD <= thick;
    // القناع لازم يأكد إنه في جسم (إذا مخبّى ورا شي بيكون فاضي)، بس منكون أرحم جوّا الجذع وعالأطراف
    let zone = null;
    // الإصابة لازم تكون على جسمه الظاهر بالكاميرا (القناع): إذا مخبّى ورا حيط أو طاولة ما بتنحسب،
    // بس إذا بيبيّن من فتحة (تحت الطاولة مثلاً) القناع بيكون موجود هناك فبتنحسب.
    // لازم النقطة تكون فعلاً على جسم الإنسان (القناع): مش عالحيط أو الضو اللي وراه
    if (inHead && (noMask || mv > 70)) zone = 'head';
    else if (inTorso && (noMask || mv > 70)) zone = 'body';
    else if (nearLimb && (noMask || mv > 90)) zone = 'limb';
    else if (mv >= 128) zone = inTorso ? 'body' : 'limb';
    // بلال: أي طلقة جوّا إطار الإنسان (المربع حواليه) لازم تنحسب — الضو الضعيف/الأواعي الغامقة كانت تخلّي القناع ضعيف فما يصيب
    if (!zone && p.box) {
      const bx0 = p.box.x0 * w, bx1 = p.box.x1 * w, by0 = p.box.y0 * h, by1 = p.box.y1 * h, mx = (bx1 - bx0) * 0.04;
      if (pt.x >= bx0 - mx && pt.x <= bx1 + mx && pt.y >= by0 - Math.max(mx, (by1 - by0) * 0.1) && pt.y <= by1) { // الإطار من المفاصل بيبلّش من العيون: منزيد فوق عشان راسه كله
        const lm = p.lm, shY = lm && lm[11] && lm[12] ? (lm[11].y + lm[12].y) / 2 * h : by0 + (by1 - by0) * 0.18;
        zone = pt.y < shY ? 'head' : 'body';
      }
    }
    if (!zone) return;
    const score = mv + p.size * 100 + (zone === 'head' ? 40 : zone === 'body' ? 30 : 0);
    if (!best || score > best.score) best = { pose: i, zone, score, size: p.size };
  });
  return best;
}

// لون التيشيرت: منقرأ وسط الجذع من الفيديو الأصلي.
export function torsoColor(video, poseIdx) {
  const p = state.poses[poseIdx];
  if (!p || !p.torso || !state.vw) return null;
  const t = p.torso;
  const cx = (t[0].x + t[1].x + t[2].x + t[3].x) / 4 / state.w, cy = (t[0].y + t[1].y + t[2].y + t[3].y) / 4 / state.h;
  const bw = Math.abs(t[0].x - t[1].x) / state.w * 0.45, bh = Math.abs((t[2].y + t[3].y) / 2 - (t[0].y + t[1].y) / 2) / state.h * 0.45;
  // من إحداثيات المفحوص للفيديو الأصلي
  const c = state.crop, vw = state.vw, vh = state.vh;
  const vx = (0.5 + (cx - 0.5) / c) * vw, vy = (0.5 + (cy - 0.5) / c) * vh;
  const sw = Math.max(4, bw / c * vw), sh = Math.max(4, bh / c * vh);
  sctx.drawImage(video, vx - sw / 2, vy - sh / 2, sw, sh, 0, 0, 12, 12);
  const d = sctx.getImageData(0, 0, 12, 12).data;
  const R = [], G = [], B = [];
  for (let i = 0; i < d.length; i += 4) { R.push(d[i]); G.push(d[i + 1]); B.push(d[i + 2]); }
  const med = a => a.sort((x, y) => x - y)[a.length >> 1];
  return [med(R), med(G), med(B)];
}

// لون مربع صغير بنص الفيديو (لالتقاط لون التيشيرت): منشيل الظلال واللمعة ومناخذ الوسيط
// عشان يطلع اللون الحقيقي للقماش مش خليط مع الخلفية
export function centerColor(video, frac = 0.2) {
  const N = 16;
  if (!sctx) { smp = document.createElement('canvas'); smp.width = smp.height = 12; sctx = smp.getContext('2d', { willReadFrequently: true }); }
  if (smp.width !== N) { smp.width = smp.height = N; }
  const vw = video.videoWidth, vh = video.videoHeight; if (!vw) return null;
  const s = Math.min(vw, vh) * frac;
  sctx.drawImage(video, (vw - s) / 2, (vh - s) / 2, s, s, 0, 0, N, N);
  const d = sctx.getImageData(0, 0, N, N).data;
  // اللون الأكثر تكراراً (مش خلطة): كل بكسل منعدّ قديش في بكسلات قريبة منه، ومناخذ معدّل أكبر مجموعة.
  // كان قبل ياخد الأحمر والأخضر والأزرق كل واحد لحاله، فيطلع لون مش موجود عالبلوزة.
  const px = [];
  for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2], y = r * 0.299 + g * 0.587 + b * 0.114; if (y > 250) continue; px.push([r, g, b]); } // بدون اللمعة البيضا
  if (!px.length) return [d[0], d[1], d[2]];
  const T = 30 * 30; let best = 0, bi = 0;
  for (let a = 0; a < px.length; a++) {
    let n = 0; const p = px[a];
    for (let b = 0; b < px.length; b++) { const q = px[b], dr = p[0] - q[0], dg = p[1] - q[1], db = p[2] - q[2]; if (dr * dr + dg * dg + db * db < T) n++; }
    if (n > best) { best = n; bi = a; }
  }
  const c = px[bi], sum = [0, 0, 0]; let n = 0;
  for (const q of px) { const dr = c[0] - q[0], dg = c[1] - q[1], db = c[2] - q[2]; if (dr * dr + dg * dg + db * db < T) { sum[0] += q[0]; sum[1] += q[1]; sum[2] += q[2]; n++; } }
  return sum.map(v => Math.round(v / n));
}

// مقارنة الألوان بفضاء Lab (أقرب لعين الإنسان) مع تخفيف أثر الإضاءة.
function lab([r, g, b]) {
  const f = c => { c /= 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; };
  const R = f(r), G = f(g), B = f(b);
  let x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, y = R * 0.2126 + G * 0.7152 + B * 0.0722, z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const k = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  x = k(x); y = k(y); z = k(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const rgbHex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
// قديش اللون واضح (أسود/أبيض/رمادي = قليل)
export function chroma(hex) { const a = lab(hexRgb(hex)); return Math.hypot(a[1], a[2]); }
export function colorDist(rgb, hex) {
  const a = lab(rgb), b = lab(hexRgb(hex));
  return Math.hypot((a[0] - b[0]) * 0.5, a[1] - b[1], a[2] - b[2]);
}
// مطابقة التيشيرت باللعب: الإضاءة بتغيّر الفتاحة كثير، فمنعطيها وزن أقل، ومنركّز على اللون نفسه
export function shirtDist(rgb, hex) {
  const a = lab(rgb), b = lab(hexRgb(hex));
  const cb = Math.hypot(b[1], b[2]);
  if (cb < 18) { // تيشيرت أسود/أبيض/رمادي: الفتاحة مهمة بس بتسامح، واللون لازم يكون باهت كمان
    return Math.hypot((a[0] - b[0]) * 0.45, Math.max(0, Math.hypot(a[1], a[2]) - 14) * 0.9);
  }
  return Math.hypot((a[0] - b[0]) * 0.3, a[1] - b[1], a[2] - b[2]);
}

// مربع الراس بإحداثيات الفيديو الأصلي (للتعرّف بالوجه)
export function headBox(poseIdx) {
  const p = state.poses[poseIdx];
  if (!p || !p.head || !state.vw) return null;
  const c = state.crop, vw = state.vw, vh = state.vh;
  const cx = (0.5 + (p.head.x / state.w - 0.5) / c) * vw, cy = (0.5 + (p.head.y / state.h - 0.5) / c) * vh;
  const r = p.head.r / state.w / c * vw * 3.2; // مربع أوسع من الراس: الكاشف بده شوي محيط حوالين الوجه
  if (r < 20) return null; // بعيد كثير: الوجه صغير وما بينقرأ
  return { x: cx - r, y: cy - r * 1.05, w: r * 2, h: r * 2 };
}
