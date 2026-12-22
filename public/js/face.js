// التعرّف بالوجه (للزي الموحّد بالمدرسة): كل لاعب بيصوّر وجهه مرة بالغرفة،
// وباللعب لما توجّه على حدا اللعبة بتقارن وجهه بوجوه اللاعبين وبتعرف مين هو حتى لو الكل لابسين نفس اللبس.
// المكتبة كبيرة شوي (~8MB) فما منحمّلها إلا لما الغرفة تشغّل وضع الوجه.
let api = null, loading = null;
const BASE = '/vendor/face/';
export async function loadFace() {
  if (api) return api;
  if (!loading) loading = (async () => {
    const m = await import('/vendor/face/face-api.esm.js');
    try { await m.tf.setBackend('webgl'); } catch { try { await m.tf.setBackend('cpu'); } catch {} }
    await m.tf.ready();
    await Promise.all([
      m.nets.tinyFaceDetector.loadFromUri(BASE),
      m.nets.faceLandmark68TinyNet.loadFromUri(BASE),
      m.nets.faceRecognitionNet.loadFromUri(BASE),
    ]);
    // تسخين: أول تشغيل بيجهّز كرت الشاشة (بياخذ ثانية)، منعمله هون باللوبي مش بنص اللعب
    try { const w = document.createElement('canvas'); w.width = w.height = 160; w.getContext('2d').fillRect(0, 0, 160, 160); await m.detectSingleFace(w, new m.TinyFaceDetectorOptions({ inputSize: 224 })).withFaceLandmarks(true); await m.computeFaceDescriptor(w); } catch {}
    api = m; return m;
  })().catch(e => { loading = null; throw e; });
  return loading;
}
export const faceReady = () => !!api;

let cv = null;
function canvas(w, h) { if (!cv) cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; }

// بصمة الوجه (128 رقم) من صورة/فيديو. box (اختياري): مربع حوالين الراس بإحداثيات الفيديو.
export async function faceDescriptor(src, box) {
  const m = await loadFace();
  let input = src;
  if (box) {
    // منقص الراس من الفيديو الأصلي (دقة أعلى من صورة الفحص) ومنكبّره لـ 192 عشان الوجوه البعيدة
    const S = 224, c = canvas(S, S), g = c.getContext('2d');
    g.drawImage(src, box.x, box.y, box.w, box.h, 0, 0, S, S);
    input = c;
  }
  const opt = new m.TinyFaceDetectorOptions({ inputSize: box ? 224 : 320, scoreThreshold: 0.35 });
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
  const m = await loadFace();
  const r = await m.detectSingleFace(video, new m.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.4 }));
  if (!r) return null;
  const vw = video.videoWidth || 1, vh = video.videoHeight || 1, b = r.box;
  return { cx: (b.x + b.width / 2) / vw, cy: (b.y + b.height / 2) / vh, w: b.width / vw, h: b.height / vh, score: r.score };
}
