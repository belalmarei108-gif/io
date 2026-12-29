// محرك الأصوات: كل الأصوات مولّدة بالكود (WebAudio) فما في ملفات تتحمل، وكل سلاح إله صوته.
let ctx, master, comp, verb, verbIn, noiseBuf;
let volume = 0.8;
// مجموعات الصوت: كل مجموعة إلها مستوى لحالها بالإعدادات
let cur; const bus = {};
const BOOST = 2.2;
const busVol = { weapons: 1, voices: 1, fx: 1, music: 1 };
let muted = false;
const SAMPLES = ['pistol', 'shotgun', 'rifle', 'sniper', 'bolt', 'smg', 'lqm', 'draw', 'slash', 'pin', 'boom', 'alarm', 'sonar', 'fart', 'meme', 'arab', 'vrun', 'vwin', 'vlose', 'winsong', 'tbeep', 'heart', 'killc', 'cdbeep', 'cdgo', 'rl_pistol', 'rl_smg', 'rl_rifle', 'rl_shotgun', 'rl_sniper'];
const buf = {};

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC({ latencyHint: 'interactive' });
  comp = ctx.createDynamicsCompressor();
  // صوت عالي: منكبّر الصوت كله (BOOST) وبعدين ليميتر بيمنع التشويش/التكسير
  comp.threshold.value = -4; comp.knee.value = 2; comp.ratio.value = 20; comp.attack.value = 0.001; comp.release.value = 0.12;
  master = ctx.createGain(); master.gain.value = volume * BOOST;
  master.connect(comp).connect(ctx.destination);
  for (const k of Object.keys(busVol)) { bus[k] = ctx.createGain(); bus[k].gain.value = busVol[k]; bus[k].connect(master); }
  cur = bus.fx;
  master.gain.value = muted ? 0 : volume * BOOST;
  // الأصوات الحقيقية: منحمّلها بالخلفية (صغيرة)، ولحد ما تجهز منستعمل الأصوات المركّبة
  for (const k of SAMPLES) fetch(`/audio/sfx/${k}.mp3`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(a => new Promise((ok, no) => { const p = ctx.decodeAudioData(a, ok, no); p?.catch?.(no); })).then(b => { buf[k] = b; }).catch(() => {});
  // صدى خارجي (ريفيرب) مولّد
  verb = ctx.createConvolver();
  verb.buffer = impulse(2.6, 2.4);
  verbIn = ctx.createGain(); verbIn.gain.value = 0.55;
  verbIn.connect(verb).connect(comp);
  // ضجيج أبيض
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
export const getCtx = () => { initAudio(); return ctx; };
export function setVolume(v) { volume = v; if (master) master.gain.value = muted ? 0 : v * BOOST; }
export function setMuted(m) { muted = !!m; if (master) master.gain.value = muted ? 0 : volume * BOOST; }
export function setBusVolume(k, v) { busVol[k] = v; if (bus[k]) bus[k].gain.value = v; }
export const musicBus = () => { initAudio(); return bus.music; };
// تشغيل صوت حقيقي من ملف. إذا لسا ما تحمّل بيرجع false عشان نستعمل البديل
const voiceLimit = { last: 0 };
function play(name, { t = now(), gain = 1, rate = 1, b = cur, offset = 0, dur } = {}) {
  const B = buf[name]; if (!B) return false;
  const s = ctx.createBufferSource(); s.buffer = B; s.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = gain; s.connect(g).connect(b);
  s.start(t, offset, dur); return s;
}
function on(b, fn) { const prev = cur; cur = bus[b]; try { fn(); } finally { cur = prev; } }

function impulse(sec, decay) {
  const len = Math.floor(ctx.sampleRate * sec);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < len; i++) {
      // صدى متأخر شوي كأنه من البنايات
      const t = i / len;
      const early = i < ctx.sampleRate * 0.03 ? 0 : 1;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * early;
    }
  }
  return b;
}
const now = () => ctx.currentTime;

function noise({ t = now(), dur = 0.2, type = 'lowpass', f = 2000, f2, q = 0.8, gain = 1, attack = 0.001, rev = 0.3, rate = 1 }) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = rate;
  const flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.setValueAtTime(f, t); flt.Q.value = q;
  if (f2) flt.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(flt).connect(g).connect(cur || comp);
  if (rev) { const r = ctx.createGain(); r.gain.value = rev; g.connect(r).connect(verbIn); }
  s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
}
function tone({ t = now(), dur = 0.15, f = 440, f2, type = 'sine', gain = 0.5, attack = 0.002, rev = 0 }) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(cur || comp);
  if (rev) { const r = ctx.createGain(); r.gain.value = rev; g.connect(r).connect(verbIn); }
  o.start(t); o.stop(t + dur + 0.05);
}
const clack = (t, f = 3000, gain = 0.5) => { noise({ t, dur: 0.035, type: 'bandpass', f, q: 4, gain, rev: 0.05 }); tone({ t, dur: 0.03, f: f / 3, type: 'square', gain: gain * 0.15 }); };

// بصمة صوت لكل سلاح
const GUNS = {
  knife:   t => { noise({ t, dur: 0.22, type: 'bandpass', f: 1800, f2: 7000, q: 2, gain: 0.7, rev: 0.05 }); }, // شخط
  // مسدس 9مم: فرقعة حادة + ضربة بالصدر + حركة الأقسام (السلايد) + صدى البنايات + الفشكة بتوقع عالأرض
  pistol:  t => {
    noise({ t, dur: 0.014, type: 'highpass', f: 1800, gain: 1.4, attack: 0.0004, rev: 0 });          // الفرقعة
    noise({ t, dur: 0.22, f: 7000, f2: 700, q: 0.6, gain: 1.1, attack: 0.0008, rev: 0.6 });          // جسم الطلقة
    tone({ t, dur: 0.11, f: 165, f2: 48, gain: 1.1, attack: 0.001 });                               // ضربة بالصدر
    tone({ t, dur: 0.05, f: 900, f2: 300, type: 'triangle', gain: 0.18 });
    clack(t + 0.035, 3600, 0.22); clack(t + 0.075, 5200, 0.2);                                      // السلايد لورا وقدام
    noise({ t: t + 0.13, dur: 0.3, f: 1800, f2: 300, gain: 0.28, attack: 0.004, rev: 0.5 });          // صدى من الحيطان
    noise({ t: t + 0.32, dur: 0.35, f: 900, f2: 200, gain: 0.12, attack: 0.01, rev: 0.4 });
    const c = t + 0.42 + Math.random() * 0.12;                                                       // الفشكة
    tone({ t: c, dur: 0.07, f: 6200, type: 'sine', gain: 0.05 }); tone({ t: c, dur: 0.06, f: 8900, type: 'sine', gain: 0.035 });
    tone({ t: c + 0.11, dur: 0.05, f: 6600, type: 'sine', gain: 0.03 }); tone({ t: c + 0.18, dur: 0.04, f: 7100, type: 'sine', gain: 0.018 });
  },
  // بندقية 5.56: طلقة قوية حادة مع ضغطة بالصدر وصدى طويل بين البنايات
  rifle:   t => {
    noise({ t, dur: 0.012, type: 'highpass', f: 2200, gain: 1.5, attack: 0.0003, rev: 0 });
    noise({ t, dur: 0.26, f: 8000, f2: 500, q: 0.5, gain: 1.15, attack: 0.0006, rev: 0.75 });
    tone({ t, dur: 0.13, f: 130, f2: 40, gain: 1.25, attack: 0.001 });
    noise({ t, dur: 0.06, type: 'bandpass', f: 3200, q: 1.2, gain: 0.5, rev: 0 });
    clack(t + 0.03, 4800, 0.12);
    noise({ t: t + 0.16, dur: 0.45, f: 1500, f2: 180, gain: 0.3, attack: 0.006, rev: 0.7 });
  },
  // رشاش 9مم: طلقة أخف وأسرع، معدنية أكثر، وصدى قصير
  smg:     t => {
    noise({ t, dur: 0.01, type: 'highpass', f: 2600, gain: 1.1, attack: 0.0003, rev: 0 });
    noise({ t, dur: 0.13, f: 6000, f2: 1100, q: 0.7, gain: 0.95, attack: 0.0006, rev: 0.4 });
    tone({ t, dur: 0.07, f: 210, f2: 70, gain: 0.8, attack: 0.001 });
    noise({ t, dur: 0.03, type: 'bandpass', f: 4200, q: 3, gain: 0.35, rev: 0 });
    clack(t + 0.025, 6000, 0.1);
    noise({ t: t + 0.1, dur: 0.2, f: 1600, f2: 300, gain: 0.16, attack: 0.005, rev: 0.4 });
  },
  shotgun: t => { noise({ t, dur: 0.5, f: 2400, f2: 180, gain: 1, rev: 0.8, rate: 0.7 }); tone({ t, dur: 0.25, f: 95, f2: 32, gain: 1.2 });
                  clack(t + 0.42, 1500, 0.5); clack(t + 0.6, 2200, 0.55); },
  // قناصة 7.62: انفجار ضخم وحاد، ضغطة قوية، صدى بعيد بيرجع من البنايات، وبعدين صوت فتح وسكّر الترباس
  sniper:  t => {
    noise({ t, dur: 0.02, type: 'highpass', f: 1500, gain: 1.8, attack: 0.0003, rev: 0.1 });
    noise({ t, dur: 0.6, f: 9000, f2: 220, q: 0.5, gain: 1.3, attack: 0.0006, rev: 1.3 });
    tone({ t, dur: 0.4, f: 105, f2: 26, gain: 1.6, attack: 0.001 });
    tone({ t, dur: 0.2, f: 60, f2: 30, gain: 1, attack: 0.002 });
    noise({ t: t + 0.32, dur: 0.9, f: 1400, f2: 100, gain: 0.38, attack: 0.01, rev: 1.1 });
    noise({ t: t + 0.85, dur: 0.9, f: 700, f2: 80, gain: 0.18, attack: 0.03, rev: 1 });
    clack(t + 0.75, 1700, 0.55); clack(t + 0.88, 2300, 0.5); clack(t + 1.05, 2900, 0.5); clack(t + 1.16, 1900, 0.55);
  },
};

// صوت "آخ": تركيب صوت بشري بسيط (نبرة نازلة + فورمانتات حرف الألف ثم خ)
function ouchAt(t, pitch = 1) {
  const o = ctx.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(230 * pitch, t); o.frequency.linearRampToValueAtTime(300 * pitch, t + 0.08); o.frequency.exponentialRampToValueAtTime(140 * pitch, t + 0.45);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  for (const [f, q, a] of [[750, 6, 1], [1200, 8, 0.6], [2500, 10, 0.25]]) {
    const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f * pitch; b.Q.value = q;
    const ga = ctx.createGain(); ga.gain.value = a;
    o.connect(b).connect(ga).connect(g);
  }
  g.connect(bus.voices || comp); const r = ctx.createGain(); r.gain.value = 0.25; g.connect(r).connect(verbIn);
  o.start(t); o.stop(t + 0.55);
  noise({ t: t + 0.38, dur: 0.22, type: 'bandpass', f: 2600, q: 1.2, gain: 0.25, rev: 0.1 }); // "خ"
}

export const sfx = {
  impact() { if (!ctx) return; const t = now(); noise({ t, dur: 0.07, f: 900, gain: 0.7, rev: 0.05 }); tone({ t, f: 120, f2: 60, dur: 0.06, gain: 0.5 }); },
  ricochet() { if (!ctx) return; const t = now() + 0.05; tone({ t, f: 3200 + Math.random() * 1500, f2: 900, dur: 0.35, type: 'sine', gain: 0.12, rev: 0.4 }); noise({ t, dur: 0.05, type: 'highpass', f: 3000, gain: 0.2, rev: 0.1 }); },
  stab() { if (!ctx) return; const t = now() + 0.05; if (play('slash', { t, gain: 0.9, b: bus.weapons })) return; noise({ t, dur: 0.12, f: 700, f2: 200, gain: 0.9, rev: 0 }); tone({ t, f: 90, f2: 45, dur: 0.12, gain: 0.8 }); },
  ouch(p) { if (!ctx) return; ouchAt(now(), p || 0.9 + Math.random() * 0.25); },
  killBeeps() { if (!ctx) return; const t = now(); tone({ t, f: 1760, dur: 0.09, type: 'square', gain: 0.2 }); tone({ t: t + 0.16, f: 1760, dur: 0.12, type: 'square', gain: 0.2 }); },
  click() { if (!ctx) return; const t = now(); tone({ t, f: 1400, f2: 900, dur: 0.05, type: 'triangle', gain: 0.22 }); noise({ t, dur: 0.02, type: 'highpass', f: 3000, gain: 0.12, rev: 0 }); },
  // الطخ: أصوات حقيقية (بندقية، قناصة، رشاش) والباقي مركّب. تغيير بسيط بالنبرة كل طلقة عشان ما يتكرر نفس الصوت
  shot(id) {
    if (!ctx) return; const t = now(), r = 0.96 + Math.random() * 0.08;
    on('weapons', () => {
      if (id === 'rifle' && play('rifle', { t, rate: r, gain: 1 })) return;
      if (id === 'sniper' && play('sniper', { t, rate: r, gain: 1.1 })) { play('bolt', { t: t + 0.85, gain: 0.9 }); return; }
      if (id === 'smg' && play('smg', { t, rate: r, gain: 0.95 })) return;
      // كل الأسلحة بأصوات حقيقية من الملفات (مش أصوات ألعاب):
      if (id === 'pistol' && play(buf.pistol ? 'pistol' : 'smg', { t, rate: (buf.pistol ? 1 : 0.9) * r, gain: 1 })) return;
      if (id === 'shotgun' && play(buf.shotgun ? 'shotgun' : 'sniper', { t, rate: (buf.shotgun ? 1 : 0.82) * r, gain: 1.1, dur: buf.shotgun ? undefined : 1.2 })) return;
      if (id === 'knife' && play('slash', { t, rate: r, gain: 0.9 })) return;
      (GUNS[id] || GUNS.pistol)(t);
    });
  },
  empty() { if (!ctx) return; on('weapons', () => clack(now(), 5000, 0.35)); },
  reload(ms = 1500, id) {
    if (!ctx) return; const t = now(), s = ms / 1000;
    // أصوات حقيقية مسجّلة (CC0) لكل سلاح، مركّبة على وقت حركة التعبئة. إذا ما تحمّلت لسا: الأصوات المركّبة تحت
    const RL_MS = { pistol: 2300, smg: 2400, rifle: 2400, shotgun: 2400, sniper: 2600 };
    if (RL_MS[id] && buf['rl_' + id]) { const rate = Math.min(1.25, Math.max(0.8, RL_MS[id] / ms)); on('weapons', () => play('rl_' + id, { t, gain: 1, rate })); return; }
    // كل سلاح بصوت شدّته: طلعة المخزن، دخوله، وبعدين الشدّة (تك تك)
    const RS = {
      // الـ3D: نفس لحظات الحركة بالضبط (طلعة المخزن، دخوله «تك»، الشدّة لورا، ورجعتها لقدّام)
      pistol: [[.18, 1600, .5], [.54, 2300, .75], [.74, 2900, .6], [.79, 3500, .7]],
      smg: [[.205, 1500, .5], [.575, 2200, .75], [.74, 2500, .6], [.79, 1700, .85]],
      rifle: [[.205, 1500, .5], [.575, 2100, .75], [.74, 2600, .6], [.79, 3100, .7]],
      sniper: [[.06, 1500, .4], [.5, 2000, .55], [.64, 1900, .45], [.72, 2600, .5], [.8, 2400, .5], [.88, 1700, .5]],
      shotgun: [[.22, 1300, .5], [.44, 1300, .5], [.67, 1500, .75], [.76, 2100, .8]], // خرطوشتين بيدخلوا، والمضخة لورا ولقدّام
    }[id];
    if (RS) { on('weapons', () => { for (const [f, hz, g] of RS) clack(t + s * f, hz, g); if (id === 'shotgun') { noise({ t: t + s * 0.67, dur: 0.1, type: 'bandpass', f: 700, q: 2, gain: 0.4, rev: 0 }); noise({ t: t + s * 0.75, dur: 0.08, type: 'bandpass', f: 900, q: 2, gain: 0.35, rev: 0 }); } else noise({ t: t + 0.1, dur: 0.12, type: 'bandpass', f: 900, q: 2, gain: 0.25, rev: 0 }); }); return; }
    // تعبئة عادية: طلعة المخزن، دخول المخزن، وبالآخر سحبة الأقسام (من صوت سحب السلاح الحقيقي)
    on('weapons', () => { if (buf.draw) play('draw', { t: t + s * 0.62, gain: 0.85, rate: 1.05, dur: 0.6 }); });
    if (buf.draw) { clack(t + 0.05, 1600, 0.45); noise({ t: t + 0.12, dur: 0.12, type: 'bandpass', f: 900, q: 2, gain: 0.25, rev: 0 }); clack(t + s * 0.45, 2200, 0.55); return; }
    clack(t + 0.05, 1600, 0.45); noise({ t: t + 0.12, dur: 0.12, type: 'bandpass', f: 900, q: 2, gain: 0.25, rev: 0 });
    clack(t + s * 0.65, 2200, 0.55); clack(t + s * 0.9, 3200, 0.5);
  },
  swap() { if (!ctx) return; const t = now(); on('weapons', () => { if (!play('draw', { t, gain: 0.8, rate: 1.1 })) { clack(t, 1200, 0.35); clack(t + 0.12, 2600, 0.35); } }); },
  hit() { if (!ctx) return; tone({ f: 2600, dur: 0.05, type: 'triangle', gain: 0.35 }); },
  head() { if (!ctx) return; const t = now(); tone({ t, f: 1900, dur: 0.25, gain: 0.35, rev: 0.3 }); tone({ t, f: 2850, dur: 0.3, gain: 0.25, rev: 0.3 }); },
  kill() { if (!ctx) return; const t = now(); tone({ t, f: 520, dur: 0.12, type: 'triangle', gain: 0.4 }); tone({ t: t + 0.09, f: 780, dur: 0.25, type: 'triangle', gain: 0.4, rev: 0.3 }); },
  hurt() { if (!ctx) return; const t = now(); tone({ t, f: 90, f2: 40, dur: 0.3, gain: 1 }); noise({ t, dur: 0.18, f: 600, gain: 0.5, rev: 0 }); },
  heartbeat() { if (!ctx) return; const t = now(); tone({ t, f: 60, f2: 40, dur: 0.12, gain: 0.9 }); tone({ t: t + 0.22, f: 55, f2: 38, dur: 0.12, gain: 0.7 }); },
  // صوت "اللقم": لما حدا يموت
  lqm() { if (!ctx) return; play('lqm', { gain: 0.95, b: bus.voices }); },
  death() { if (!ctx) return; const t = now(); cur = bus.voices; tone({ t, f: 300, f2: 40, dur: 1.4, type: 'sawtooth', gain: 0.25, rev: 0.6 }); cur = bus.fx; },
  pin() { if (!ctx) return; const t = now(); if (play('pin', { t, gain: 0.9, b: bus.weapons })) return; tone({ t, f: 3400, dur: 0.4, gain: 0.25, rev: 0.2 }); tone({ t, f: 5100, dur: 0.25, gain: 0.12 }); clack(t + 0.25, 1400, 0.4); },
  // آخر 10 ثواني: بيب «توت توت» (اختيار بلال)، وآخر 3 ثواني أحدّ
  beep(last) { if (!ctx) return; if (!play('tbeep', { gain: 0.9, rate: last ? 1.3 : 1 })) tone({ f: last ? 1320 : 990, dur: 0.08, type: 'square', gain: 0.18 }); },
  // انفجار القنبلة: ضغطة حادة + هدير ثقيل + شظايا وحصى بتنزل + صدى بعيد
  boom() {
    if (!ctx) return; const t = now();
    if (play('boom', { t, gain: 1.2, b: bus.weapons })) return; // صوت الانفجار الحقيقي من ملفك بس
    noise({ t, dur: 0.03, type: 'highpass', f: 1200, gain: 1.6, attack: 0.0005, rev: 0.2 });          // الضغطة
    noise({ t, dur: 0.5, f: 6000, f2: 400, q: 0.5, gain: 1.3, attack: 0.001, rev: 1.2 });              // الانفجار
    tone({ t, f: 85, f2: 24, dur: 1.6, gain: 1.6, attack: 0.002 });                                   // هدير بالأرض
    tone({ t, f: 48, f2: 20, dur: 2.2, gain: 1.1, attack: 0.01 });
    noise({ t: t + 0.02, dur: 2.8, f: 700, f2: 45, q: 0.4, gain: 0.9, attack: 0.02, rev: 1.4, rate: 0.5 }); // الهدير
    for (let i = 0; i < 26; i++) {                                                                     // شظايا وحصى
      const d = t + 0.12 + Math.random() * 1.6;
      noise({ t: d, dur: 0.02 + Math.random() * 0.05, type: 'bandpass', f: 1500 + Math.random() * 5000, q: 3, gain: 0.08 + Math.random() * 0.14, rev: 0.25 });
    }
    noise({ t: t + 0.45, dur: 1.2, f: 1200, f2: 120, gain: 0.35, attack: 0.03, rev: 1 });              // صدى بعيد
    noise({ t: t + 0.9, dur: 1.4, f: 600, f2: 80, gain: 0.18, attack: 0.05, rev: 1 });
  },
  // القنبلة وقعت عالأرض (طقة معدن وتدحرج)
  land() { if (!ctx) return; const t = now(); clack(t, 1800, 0.45); clack(t + 0.14, 2400, 0.25); clack(t + 0.24, 2800, 0.15); },
  // إنذار القنبلة
  alarm() { if (!ctx) return; play('alarm', { gain: 1.1, b: bus.fx }) || [0, 0.25, 0.5, 0.75].forEach(d => tone({ t: now() + d, f: 950, dur: 0.18, type: 'square', gain: 0.2 })); },
  // المصري الحزين: كل ما تموت
  egy() { if (!ctx) return; voiceLimit.last = performance.now(); voiceLimit.prev = 'arab'; play('arab', { gain: 1.1, b: bus.voices }); },
  sonar() { if (!ctx) return; play('sonar', { gain: 0.5, b: bus.fx }); },
  // أصوات مضحكة: عشوائية وما بتتكرر ورا بعض، ومش أكتر من وحدة كل 6 ثواني
  funny(kind) {
    if (!ctx) return; const n = performance.now(); if (n - voiceLimit.last < 6000) return; voiceLimit.last = n;
    const pool = kind === 'lose' ? ['fart', 'arab', 'meme'] : kind === 'die' ? ['arab', 'fart', 'meme'] : ['meme', 'fart'];
    const opts = pool.filter(k => k !== voiceLimit.prev && buf[k]); if (!opts.length) return;
    const k = opts[Math.floor(Math.random() * opts.length)]; voiceLimit.prev = k;
    play(k, { gain: k === 'arab' ? 0.9 : 0.6, b: bus.voices });
  },
  spawn() { if (!ctx) return; const t = now(); tone({ t, f: 440, dur: 0.12, type: 'triangle', gain: 0.3 }); tone({ t: t + 0.1, f: 660, dur: 0.2, type: 'triangle', gain: 0.3 }); },
  // عد بداية الجولة: بيب 1-2-3 وبعدين بيب طويل (اختيار بلال)
  cd() { if (ctx && !play('cdbeep', { gain: 1 })) tone({ f: 990, dur: 0.08, type: 'square', gain: 0.18 }); },
  start() { if (!ctx) return; if (play('cdgo', { gain: 1 })) return; const t = now(); [523, 659, 784, 1046].forEach((f, i) => tone({ t: t + i * 0.12, f, dur: 0.3, type: 'triangle', gain: 0.3, rev: 0.4 })); },
  // فوز: فانفير صغير
  win() { if (!ctx) return; const t = now(); on('fx', () => { [523, 659, 784, 1046, 1318].forEach((f, i) => tone({ t: t + i * 0.1, f, dur: i === 4 ? 0.7 : 0.18, type: 'triangle', gain: 0.32, rev: 0.5 })); tone({ t: t + 0.4, f: 784, dur: 0.7, type: 'square', gain: 0.08, rev: 0.5 }); }); },
  // خسارة: نغمة نازلة حزينة
  lose() { if (!ctx) return; const t = now(); on('fx', () => [392, 370, 349, 262].forEach((f, i) => tone({ t: t + i * 0.32, f, f2: i === 3 ? 200 : f, dur: i === 3 ? 1 : 0.3, type: 'sawtooth', gain: 0.12, rev: 0.4 }))); },
  streak() { if (!ctx) return; const t = now(); tone({ t, f: 880, dur: 0.15, type: 'square', gain: 0.15 }); tone({ t: t + 0.15, f: 1320, dur: 0.35, type: 'square', gain: 0.15, rev: 0.4 }); },
};

// جمل عربية عشوائية (زعلان/معصّب) لما تموت أو تخسر، وما بتتكرر ورا بعض
const LINES = {
  die: ['آخ يا قلبي', 'لا لا لا، مش هيك!', 'والله ما شفته', 'يا حرام عليك', 'خلص، رحت فيها', 'شو هاد؟ مين طخني؟', 'بترجعلي، استنى عليّ'],
  lose: ['خسرنا يا جماعة', 'مش مشكلة، الجولة الجاي إلنا', 'يا خسارة', 'مين اللي باعنا؟'],
  win: ['يا سلام! ربحنا', 'هيك اللعب ولا بلاش', 'مين قدّنا؟'],
  kill: ['طاح!', 'خذ هاي', 'واحد راح'],
};
let lastLine = '', lastLineAt = 0;
// صوت معلّق محترف (ملفات مسجّلة)؛ إذا الملف مش موجود بيرجع false ومنستعمل صوت التلفون
// أغنية آخر المباراة (بعد ما تخلص كل الجولات)
let songSrc = null;
export function winSong() { stopWinSong(); if (!ctx || !buf.winsong) return false; songSrc = play('winsong', { gain: 1, b: bus.music }); return !!songSrc; }
// دقات القلب لما تنضرب (damage)
let heartSrc = null;
// ما بتنعاد من الأول إذا لسا شغالة
export function heartbeat() { if (!ctx || heartSrc) return; heartSrc = play('heart', { gain: 1.2, b: bus.fx }) || null; if (heartSrc) heartSrc.onended = () => { heartSrc = null; }; }
export function stopHeart() { try { heartSrc?.stop(); } catch {} heartSrc = null; }
// صوت القتل: ضربة غامقة (اختيار بلال)
export function killConfirm() { if (ctx) play('killc', { gain: 1.1, b: bus.fx }); }
export function stopWinSong() { try { songSrc?.stop(); } catch {} songSrc = null; }
export function voice(name, gain = 1.2) { if (!ctx || !buf[name]) return false; play(name, { gain, b: bus.voices }); return true; }
export function line(kind) {
  const n = performance.now(); if (n - lastLineAt < 4000) return;
  if ((kind === 'win' || kind === 'lose') && Math.random() < 0.6 && voice(kind === 'win' ? 'vwin' : 'vlose')) { lastLineAt = n; return; } const pool = (LINES[kind] || []).filter(x => x !== lastLine); if (!pool.length) return;
  lastLine = pool[Math.floor(Math.random() * pool.length)]; lastLineAt = n; say(lastLine, { rate: 1.05, pitch: kind === 'die' || kind === 'lose' ? 0.85 : 1.1 });
}
// كلام عربي بصوت التلفون (مثلاً: اهرب اهرب)
export function say(text, { rate = 1.15, pitch = 1 } = {}) {
  try {
    const ss = window.speechSynthesis; if (!ss || muted) return;
    ss.cancel(); const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ar-SA'; u.rate = rate; u.pitch = pitch; u.volume = Math.min(1, volume * busVol.voices * 1.2);
    const v = ss.getVoices().find(v => /^ar/i.test(v.lang)); if (v) u.voice = v;
    ss.speak(u);
  } catch {}
}
// تسجيل الشاشة: نسخة من صوت اللعبة لملف الفيديو
let recDest = null;
export function recAudio() {
  initAudio(); if (!ctx || !comp || !ctx.createMediaStreamDestination) return null;
  if (!recDest) { recDest = ctx.createMediaStreamDestination(); comp.connect(recDest); }
  return recDest.stream;
}
