// اللاسلكي: اضغط واحكي (Push-to-talk). بنلقط الميكروفون، بننزله لـ16kHz وبنبعثه قطع كل ~80ms.
const RATE = 16000;
let ctx, micStream, src, proc, sending = null, seq = 0, pending = [], pendingLen = 0;
const players = new Map(); // لكل متكلم: وقت التشغيل الجاي
let outGain, micGain = 1, outVol = 1, hold = 0;
// إعدادات: قوة المايك وصوت اللاسلكي
export function setMicGain(v) { micGain = Math.max(0.3, Math.min(3, +v || 1)); }
export function setVoiceVolume(v) { outVol = Math.max(0, Math.min(2, +v)); if (outGain) outGain.gain.value = 1.6 * outVol; }

// المايك اللي أخذنا إذنه بالبداية منخليه مفتوح ومنستعمله للاسلكي (الآيباد/الآيفون ما بيرجع يسأل بنص اللعب)
export function setMicStream(s) {
  if (!s || !s.getAudioTracks().length) return;
  const dead = !micStream || !micStream.getAudioTracks().some(t => t.readyState === 'live');
  if (dead) { micStream = s; src = null; if (proc) { try { proc.disconnect(); } catch {} proc = null; } }
}
// الآيفون والآيباد: بنخلي الصوت يطلع من السماعة حتى لو الجهاز على الصامت، وبنصحّي الصوت إذا نام
export function wakeAudio() {
  // ما منجبر 'play-and-record' (الآيفون كان يطلّع الصوت من سماعة الأذن وواطي). المتصفح بيختار لحاله والصوت من السبيكر
  if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
}
export async function initVoice(audioCtxFactory) {
  if (ctx) { wakeAudio(); return true; }
  ctx = audioCtxFactory();
  outGain = ctx.createGain(); outGain.gain.value = 1.6 * outVol; outGain.connect(ctx.destination);
  ctx.addEventListener?.('statechange', () => { if (ctx.state !== 'running') setTimeout(wakeAudio, 300); });
  wakeAudio();
  return true;
}

export async function startTalk(channel, send) {
  if (!ctx) return false;
  wakeAudio();
  if (micStream && !micStream.getAudioTracks().some(t => t.readyState === 'live')) { micStream = null; src = null; }
  if (!micStream) {
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, /* بيمنع الصفير والتشويش لما التلفونات قريبة من بعض */ noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    } catch { return false; }
  }
  if (!src) {
    src = ctx.createMediaStreamSource(micStream);
    proc = ctx.createScriptProcessor(2048, 1, 1);
    const ratio = ctx.sampleRate / RATE;
    proc.onaudioprocess = e => {
      if (!sending) return;
      const inp = e.inputBuffer.getChannelData(0);
      // بوابة ضجة: إذا ما في حكي (صوت واطي) ما منبعث إشي، مع ذيل صغير عشان آخر الكلمة ما تنقطع
      let rms = 0; for (let k = 0; k < inp.length; k += 4) rms += inp[k] * inp[k];
      rms = Math.sqrt(rms / (inp.length / 4)) * micGain;
      if (rms > 0.008) hold = 8; else if (hold > 0) hold--; else { if (pendingLen) flush(); return; }
      const n = Math.floor(inp.length / ratio);
      const out = new Int16Array(n);
      for (let i = 0; i < n; i++) {
        // متوسط بسيط بدل أخذ عينة وحدة (يمنع التشويش)
        const a = Math.floor(i * ratio), b = Math.min(inp.length, Math.floor((i + 1) * ratio));
        let s = 0; for (let k = a; k < b; k++) s += inp[k];
        const v = s / Math.max(1, b - a);
        out[i] = Math.max(-1, Math.min(1, v * micGain)) * 32767;
      }
      pending.push(out); pendingLen += n;
      if (pendingLen >= RATE * 0.08) flush();
    };
    // فلتر بيشيل الهدير والهوا (تحت 120Hz) وفلتر بيشيل الصفير العالي: صوت أنظف
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 120;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
    src.connect(hp).connect(lp).connect(proc);
    const mute = ctx.createGain(); mute.gain.value = 0;
    proc.connect(mute).connect(ctx.destination);
  }
  sending = { channel, send }; hold = 8;
  return true;
}
function flush() {
  if (!pendingLen || !sending) { pending = []; pendingLen = 0; return; }
  const all = new Int16Array(pendingLen); let o = 0;
  for (const p of pending) { all.set(p, o); o += p.length; }
  pending = []; pendingLen = 0;
  sending.send({ ch: sending.channel, d: all.buffer, s: seq++ });
}
export function stopTalk() { flush(); sending = null; }
export const isTalking = () => !!sending;

export function playVoice(from, buf) {
  if (!ctx) return;
  if (sending) return; // وانت بتحكي ما منشغّل صوت غيرك (بيرجع للمايك وبيعمل تشويش)
  if (ctx.state !== 'running') wakeAudio();
  const pcm = new Int16Array(buf instanceof ArrayBuffer ? buf : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  if (!pcm.length) return;
  let ab;
  try {
    ab = ctx.createBuffer(1, pcm.length, RATE);
    const ch = ab.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
  } catch {
    // أجهزة آبل القديمة ما بتقبل 16kHz: منكبّرها لسرعة الجهاز
    const k = ctx.sampleRate / RATE, n = Math.floor(pcm.length * k);
    ab = ctx.createBuffer(1, n, ctx.sampleRate);
    const ch = ab.getChannelData(0);
    for (let i = 0; i < n; i++) { const x = i / k, a = Math.floor(x), f = x - a; ch[i] = ((pcm[a] || 0) * (1 - f) + (pcm[a + 1] ?? pcm[a] ?? 0) * f) / 32768; }
  }
  const s = ctx.createBufferSource(); s.buffer = ab; s.connect(outGain);
  const now = ctx.currentTime;
  let t = players.get(from) || 0;
  if (t < now + 0.04 || t > now + 0.6) t = now + 0.08; // تخزين مؤقت صغير لنعومة الصوت وبدون تأخير متراكم
  s.start(t);
  players.set(from, t + ab.duration);
}
