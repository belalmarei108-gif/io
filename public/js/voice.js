// اللاسلكي: اضغط واحكي (Push-to-talk). بنلقط الميكروفون، بننزله لـ16kHz وبنبعثه قطع كل ~80ms.
const RATE = 16000;
let ctx, micStream, src, proc, sending = null, seq = 0, pending = [], pendingLen = 0;
const players = new Map(); // لكل متكلم: وقت التشغيل الجاي
let outGain;

export async function initVoice(audioCtxFactory) {
  if (ctx) return true;
  ctx = audioCtxFactory();
  outGain = ctx.createGain(); outGain.gain.value = 1.6; outGain.connect(ctx.destination);
  return true;
}

export async function startTalk(channel, send) {
  if (!ctx) return false;
  if (ctx.state === 'suspended') await ctx.resume();
  if (!micStream) {
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    } catch { return false; }
    src = ctx.createMediaStreamSource(micStream);
    proc = ctx.createScriptProcessor(2048, 1, 1);
    const ratio = ctx.sampleRate / RATE;
    proc.onaudioprocess = e => {
      if (!sending) return;
      const inp = e.inputBuffer.getChannelData(0);
      const n = Math.floor(inp.length / ratio);
      const out = new Int16Array(n);
      for (let i = 0; i < n; i++) {
        // متوسط بسيط بدل أخذ عينة وحدة (يمنع التشويش)
        const a = Math.floor(i * ratio), b = Math.min(inp.length, Math.floor((i + 1) * ratio));
        let s = 0; for (let k = a; k < b; k++) s += inp[k];
        const v = s / Math.max(1, b - a);
        out[i] = Math.max(-1, Math.min(1, v)) * 32767;
      }
      pending.push(out); pendingLen += n;
      if (pendingLen >= RATE * 0.08) flush();
    };
    src.connect(proc);
    const mute = ctx.createGain(); mute.gain.value = 0;
    proc.connect(mute).connect(ctx.destination);
  }
  sending = { channel, send };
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
  const pcm = new Int16Array(buf instanceof ArrayBuffer ? buf : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  if (!pcm.length) return;
  const ab = ctx.createBuffer(1, pcm.length, RATE);
  const ch = ab.getChannelData(0);
  for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
  const s = ctx.createBufferSource(); s.buffer = ab; s.connect(outGain);
  const now = ctx.currentTime;
  let t = players.get(from) || 0;
  if (t < now + 0.04 || t > now + 0.6) t = now + 0.08; // تخزين مؤقت صغير لنعومة الصوت وبدون تأخير متراكم
  s.start(t);
  players.set(from, t + ab.duration);
}
