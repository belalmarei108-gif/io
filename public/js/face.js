// التعرّف بالوجه (للزي الموحّد بالمدرسة): كل لاعب بيصوّر وجهه مرة بالغرفة،
// وباللعب لما توجّه على حدا اللعبة بتقارن وجهه بوجوه اللاعبين وبتعرف مين هو حتى لو الكل لابسين نفس اللبس.
// المكتبة كبيرة شوي (~8MB) فما منحمّلها إلا لما الغرفة تشغّل وضع الوجه.
let api = null, loading = null, lite = null, liteP = null;
const BASE = '/vendor/face/';
// الجزء الصغير (كاشف الوجه + نقاطه، ~300KB): بيشتغل بسرعة عشان الدائرة تشوف وجهك فوراً
export async function loadFaceLite() {
  if (lite) return lite;
  if (!liteP) liteP = (async () => {
    const m = await import('/vendor/face/face-api.esm.js');
    try { await m.tf.setBackend('webgl'); } catch { try { await m.tf.setBackend('cpu'); } catch {} }
    await m.tf.ready();
    await Promise.all([m.nets.tinyFaceDetector.loadFromUri(BASE), m.nets.faceLandmark68TinyNet.loadFromUri(BASE)]);
    lite = m; return m;
  })().catch(e => { liteP = null; throw e; });
  return liteP;
}
// الكل (مع قارئ البصمة الكبير 6MB): بيتحمّل بالخلفية وإنت عم تظبط وجهك
export async function loadFace() {
  if (api) return api;
  if (!loading) loading = (async () => {
    const m = await loadFaceLite();
    await m.nets.faceRecognitionNet.loadFromUri(BASE);
    // تسخين: أول تشغيل بيجهّز كرت الشاشة (بياخذ ثانية)، منعمله هون باللوبي مش بنص اللعب
    const warm = async () => { const w = document.createElement('canvas'); w.width = w.height = 160; w.getContext('2d').fillRect(0, 0, 160, 160); await m.detectSingleFace(w, new m.TinyFaceDetectorOptions({ inputSize: 224 })).withFaceLandmarks(true); await m.computeFaceDescriptor(w); };
    try { await warm(); } catch (e) { console.warn('face webgl failed, cpu', e); try { await m.tf.setBackend('cpu'); await m.tf.ready(); await warm(); } catch {} }
    api = m; return m;
  })().catch(e => { loading = null; throw e; });
  return loading;
}
export const faceReady = () => !!api;

let cv = null;
function canvas(w, h) { if (!cv) cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; }
let cv2 = null;
// صورة من الفيديو على canvas (الآيفون ما بيقرأ الفيديو مباشرة صح)
function frame(video, maxS) {
  const vw = video.videoWidth || video.width, vh = video.videoHeight || video.height;
  if (!vw || !vh) return null;
  const k = Math.min(1, maxS / Math.max(vw, vh)), w = Math.round(vw * k), h = Math.round(vh * k);
  if (!cv2) cv2 = document.createElement('canvas');
  cv2.width = w; cv2.height = h; cv2.getContext('2d').drawImage(video, 0, 0, w, h);
  return cv2;
}

// بصمة الوجه (128 رقم) من صورة/فيديو. box (اختياري): مربع حوالين الراس بإحداثيات الفيديو.
export async function faceDescriptor(src, box) {
  const m = await loadFace();
  let input = src;
  if (box) {
    // منقص الراس من الفيديو الأصلي (دقة أعلى من صورة الفحص) ومنكبّره لـ 192 عشان الوجوه البعيدة
    const S = 224, c = canvas(S, S), g = c.getContext('2d');
    g.drawImage(src, box.x, box.y, box.w, box.h, 0, 0, S, S);
    input = c;
  } else if (src instanceof HTMLVideoElement) { input = frame(src, 480); if (!input) return null; }
  // نفس إعدادات الدائرة الخضرا: إذا الدائرة شافت الوجه، البصمة كمان بتشوفه
  const opt = new m.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.3 });
  const r = await m.detectSingleFace(input, opt).withFaceLandmarks(true).withFaceDescriptor();
  return r ? Array.from(r.descriptor, v => Math.round(v * 1000) / 1000) : null;
}
export function faceDist(a, b) {
  if (!a || !b || a.length !== b.length) return Infinity;
  let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
  return Math.sqrt(s);
}
// كشف سريع للوجه بس (بدون بصمة) — للدائرة الخضرا وقت التصوير
export async function faceBox(video) {
  const m = await loadFaceLite();
  const c = frame(video, 320); if (!c) return null;
  const r = await m.detectSingleFace(c, new m.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.3 }));
  if (!r) return null;
  const vw = c.width, vh = c.height, b = r.box;
  return { cx: (b.x + b.width / 2) / vw, cy: (b.y + b.height / 2) / vh, w: b.width / vw, h: b.height / vh, score: r.score };
}

// فحص كامل للوجه (للتسجيل): لازم الوجه كله يبيّن — الحنك والحواجب والعيون والتم جوّا الصورة —
// مش بس عين أو نص وجه. بيرجّع البصمة إذا كل شي تمام، وإلا null مع السبب.
export async function faceFull(src) {
  const m = await loadFace();
  const c = src instanceof HTMLVideoElement ? frame(src, 480) : src; if (!c) return { why: 'none' };
  const W = c.width, H = c.height;
  const r = await m.detectSingleFace(c, new m.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.35 })).withFaceLandmarks(true).withFaceDescriptor();
  if (!r) return { why: 'none' };
  const b = r.detection.box, sc = r.detection.score;
  if (sc < 0.4) return { why: 'weak' };
  const w = b.width / W, h = b.height / H, cx = (b.x + b.width / 2) / W, cy = (b.y + b.height / 2) / H;
  // الحجم بالطول بس (بالعرض والطول نفس الشي) — كان يقول «قرّب» و«بعّد» عالفاضي
  if (h < 0.12 && w < 0.12) return { why: 'far' };
  if (h > 0.95 && w > 0.75) return { why: 'close' };
  if (Math.abs(cx - 0.5) > 0.36 || Math.abs(cy - 0.5) > 0.38) return { why: 'center', cx, cy };
  const pts = r.landmarks.positions, mg = -W * 0.06; // مسموح شوي برا الإطار (الدقن/الجبين)
  if (pts.length < 68 || pts.filter(p => p.x < mg || p.y < mg || p.x > W - mg || p.y > H - mg).length > 12) return { why: 'center', cx, cy };
  // العيون والتم لازم يكونوا بمكانهم الطبيعي (مش وجه مقصوص أو مايل كتير)
  const eyeL = pts[36], eyeR = pts[45], mouth = pts[57], nose = pts[30];
  const eyeD = Math.hypot(eyeR.x - eyeL.x, eyeR.y - eyeL.y);
  if (eyeD < b.width * 0.25 || Math.abs(nose.x - (eyeL.x + eyeR.x) / 2) > eyeD * 0.55) return { why: 'turn' }; // لافف وجهه
  if (mouth.y < nose.y || nose.y < Math.min(eyeL.y, eyeR.y)) return { why: 'partial' };
  return { d: Array.from(r.descriptor, v => Math.round(v * 1000) / 1000), score: sc };
}
