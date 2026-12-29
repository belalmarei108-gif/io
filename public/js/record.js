// تسجيل لقطات من جوّا اللعبة: كاميرا + الإطارات + السلاح + الصحة والذخيرة + صوت اللعبة.
// برسم كل شي على canvas صغير (24 صورة بالثانية) بس وقت التسجيل، عشان ما يسخن التلفون.
let rec = null;
export const recording = () => !!rec;

function pickType() {
  const L = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  if (!window.MediaRecorder) return null;
  for (const t of L) try { if (MediaRecorder.isTypeSupported(t)) return t; } catch {}
  return '';
}
export const canRecord = () => !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream);

export function startRec({ video, fx, gun, mid, ads, hud, audio, onTick }) {
  if (rec || !canRecord()) return false;
  const W = innerWidth, H = innerHeight, k = Math.min(1, 960 / Math.max(W, H));
  const c = document.createElement('canvas'); c.width = Math.round(W * k / 2) * 2; c.height = Math.round(H * k / 2) * 2;
  const g = c.getContext('2d');
  const draw = () => {
    if (!rec) return;
    const cw = c.width, ch = c.height;
    g.fillStyle = '#000'; g.fillRect(0, 0, cw, ch);
    // الكاميرا متل ما هي بالشاشة (object-fit: cover + زوم التصويب)
    const vw = video.videoWidth, vh = video.videoHeight;
    if (vw && vh) {
      let z = 1; try { z = new DOMMatrix(getComputedStyle(video).transform).a || 1; } catch {}
      const s = Math.max(cw / vw, ch / vh) * z, dw = vw * s, dh = vh * s;
      g.drawImage(video, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
    }
    try { if (fx.width) g.drawImage(fx, 0, 0, cw, ch); } catch {}
    // السلاح بالإيد
    try {
      // بالزوم أو والسلاح بالنص: الصورة مالية الشاشة
      const bc = document.body.classList, full = bc.contains('ads3d') ? ads : bc.contains('gm') ? mid : null;
      if (full?.complete && full.naturalWidth) {
        const r = full.getBoundingClientRect(), s = Math.max(cw / full.naturalWidth, ch / full.naturalHeight), w = full.naturalWidth * s, h = full.naturalHeight * s;
        g.save(); g.translate((r.x + r.width / 2) * k, (r.y + r.height / 2) * k); if (full.style.getPropertyValue('--fl') === '-1') g.scale(-1, 1);
        g.drawImage(full, -w / 2, -h / 2, w, h); g.restore();
      } else if (gun && gun.complete && gun.naturalWidth && gun.offsetParent) {
        const r = gun.getBoundingClientRect(), vm = gun.closest('#viewmodel'), mir = vm && getComputedStyle(vm).scale.startsWith('-1') !== (vm.dataset.side === 'l');
        g.save();
        if (mir) { g.translate((r.x + r.width / 2) * k, 0); g.scale(-1, 1); g.translate(-(r.x + r.width / 2) * k, 0); }
        g.drawImage(gun, r.x * k, r.y * k, r.width * k, r.height * k); g.restore();
      }
    } catch {}
    // علامة التصويب بالنص
    { const x = cw / 2, y = ch / 2, R = ch * 0.035; g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, R, 0, 7); g.moveTo(x - R * 1.8, y); g.lineTo(x - R * 0.6, y); g.moveTo(x + R * 0.6, y); g.lineTo(x + R * 1.8, y); g.moveTo(x, y + R * 0.6); g.lineTo(x, y + R * 1.6); g.stroke(); g.fillStyle = '#fff'; g.fillRect(x - 1.5, y - 1.5, 3, 3); }
    // سطر معلومات صغير تحت
    const t = hud?.() || '';
    if (t) { g.font = `800 ${Math.round(ch * 0.045)}px Cairo, system-ui, sans-serif`; g.textAlign = 'center'; g.direction = 'rtl'; g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.7)'; g.strokeText(t, cw / 2, ch * 0.95); g.fillStyle = '#fff'; g.fillText(t, cw / 2, ch * 0.95); }
    g.font = `800 ${Math.round(ch * 0.04)}px Cairo, system-ui, sans-serif`; g.textAlign = 'left'; g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText('طخطخة', ch * 0.03, ch * 0.07);
  };
  const vs = c.captureStream(24);
  const tracks = [...vs.getVideoTracks()];
  try { const as = audio?.(); if (as) tracks.push(...as.getAudioTracks()); } catch {}
  const type = pickType();
  let mr; try { mr = new MediaRecorder(new MediaStream(tracks), type ? { mimeType: type, videoBitsPerSecond: 2_500_000 } : undefined); } catch { return false; }
  const chunks = [];
  mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  const t0 = Date.now();
  rec = { mr, chunks, t0, type: mr.mimeType || type || 'video/webm', iv: setInterval(draw, 1000 / 24), tick: setInterval(() => onTick?.(Math.floor((Date.now() - t0) / 1000)), 500) };
  draw(); mr.start(1000);
  return true;
}

export function stopRec() {
  if (!rec) return Promise.resolve(null);
  const r = rec; rec = null; clearInterval(r.iv); clearInterval(r.tick);
  return new Promise(res => {
    r.mr.onstop = () => { const blob = new Blob(r.chunks, { type: r.type.split(';')[0] }); res({ blob, sec: Math.round((Date.now() - r.t0) / 1000) }); };
    try { r.mr.stop(); } catch { res(null); }
  });
}

// حفظ: على الآيفون بيطلع «حفظ الفيديو» (مشاركة)، وإلا بينزل ملف
export async function saveClip(blob) {
  const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
  const name = `takhtakha-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${ext}`;
  const file = new File([blob], name, { type: blob.type });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'لقطة من طخطخة' }); return 'shared'; } } catch (e) { if (e?.name === 'AbortError') return 'cancel'; if (e?.name === 'NotAllowedError') return 'fail'; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return 'download';
}
