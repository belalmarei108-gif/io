// حركة السلاح باليد (زي ألعاب الـFPS): تمايل، ميلان، ارتداد، تصويب، سحب السلاح وتعبئة.
// كل الحركات بتنجمع بإزاحة وحدة وبترجع للصفر لحالها، وبتنصفّر كلها لما تبدّل السلاح (ما في تراكم).

// إعدادات كل سلاح: قديش بيتمايل، بيميل، قوة الارتداد، سرعة الرجوع، سرعة التصويب
export const VM_CFG = {
  pistol:  { swayAmount: 1.0, tilt: 1.0, recoilForce: 1.0, recoverySpeed: 16, adsSpeed: 12, kickRot: 5,  kickBack: 4,   weight: 0.7, reloadRot: -5, reloadX: 0, reloadY: -2, reloadS: 1.3, rack: 1 },
  smg:     { swayAmount: 0.9, tilt: 0.9, recoilForce: 0.55, recoverySpeed: 20, adsSpeed: 10, kickRot: 2.5, kickBack: 2.5, weight: 0.9, reloadRot: -5, reloadX: 0, reloadY: -2, reloadS: 1.15 },
  rifle:   { swayAmount: 0.8, tilt: 0.8, recoilForce: 0.75, recoverySpeed: 15, adsSpeed: 9,  kickRot: 3,  kickBack: 3.5, weight: 1.1, reloadRot: -5, reloadX: 0, reloadY: -2, reloadS: 1.15 },
  shotgun: { swayAmount: 0.75, tilt: 0.85, recoilForce: 1.6, recoverySpeed: 9, adsSpeed: 8,  kickRot: 9,  kickBack: 7,   weight: 1.3, reloadRot: -5, reloadX: 0, reloadY: -2, reloadS: 1.12 },
  sniper:  { swayAmount: 0.6, tilt: 0.7, recoilForce: 1.8, recoverySpeed: 7,  adsSpeed: 6,  kickRot: 8,  kickBack: 8,   weight: 1.6, reloadRot: -5, reloadX: 0, reloadY: -2, reloadS: 1.12 },
  knife:   { swayAmount: 1.3, tilt: 1.3, recoilForce: 1.0, recoverySpeed: 14, adsSpeed: 12, kickRot: -16, kickBack: -9, weight: 0.5 },
};

let el = null, cfg = VM_CFG.pistol, gun = 'pistol', running = false, last = 0;
// الحالة: إزاحة (٪ من حجم السلاح) ودوران (درجات)
const st = {
  ads: 0, adsWant: 0,
  sx: 0, sy: 0, sr: 0,            // التمايل (ناعم)
  rx: 0, ry: 0, rr: 0, vx: 0, vy: 0, vr: 0, // الارتداد (نابض)
  bob: 0, walk: 0,                // المشي
  draw: 0, reload: 0, reloadDur: 1, // سحب السلاح وتعبئة (0..1)
};
// مدخلات الحركة
let lookX = 0, lookY = 0, roll = 0, prevA = null, prevB = null, prevG = null, accel = 0, mouseX = 0, mouseY = 0;

function reset() {
  for (const k of ['sx', 'sy', 'sr', 'rx', 'ry', 'rr', 'vx', 'vy', 'vr', 'bob', 'walk', 'reload']) st[k] = 0;
  lookX = lookY = roll = 0;
}

export function initViewmodel(node) {
  el = node; el.style.willChange = 'transform';
  // التلفون: لما تلف التلفون السلاح بيتأخر شوي ورا الحركة (تمايل) وبيميل
  addEventListener('deviceorientation', e => {
    if (e.alpha == null) return;
    if (prevA != null) {
      let da = e.alpha - prevA; if (da > 180) da -= 360; if (da < -180) da += 360;
      const db = e.beta - prevB;
      lookX += Math.max(-8, Math.min(8, da)); lookY += Math.max(-8, Math.min(8, db));
    }
    roll = Math.max(-30, Math.min(30, (e.gamma || 0) - (prevG ?? e.gamma)));
    prevA = e.alpha; prevB = e.beta; prevG = prevG == null ? e.gamma : prevG * 0.98 + e.gamma * 0.02;
  }, { passive: true });
  // المشي: من اهتزاز التلفون
  addEventListener('devicemotion', e => {
    const a = e.acceleration || {}; const m = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
    if (Number.isFinite(m)) accel = accel * 0.9 + Math.min(6, m) * 0.1;
  }, { passive: true });
  // الكمبيوتر: الماوس
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    lookX += (e.clientX - mouseX) * 0.04; lookY += (e.clientY - mouseY) * 0.04; mouseX = e.clientX; mouseY = e.clientY;
  }, { passive: true });
}

// حركة التلفون من صورة الكاميرا (لما حساس الحركة مش شغّال، متل الآيفون بدون إذن): dx/dy بالدرجات
export function vmLook(dx, dy) { lookX += Math.max(-8, Math.min(8, dx)); lookY += Math.max(-8, Math.min(8, dy)); }
export function vmSetGun(id) {
  gun = id; cfg = VM_CFG[id] || VM_CFG.pistol;
  reset(); st.draw = 1; // يطلع من تحت
}
export function vmAds(on) { st.adsWant = on ? 1 : 0; }
export function vmFire() {
  const f = cfg.recoilForce * (st.ads > 0.5 ? 0.6 : 1);
  st.vy += cfg.kickBack * 60 * f; st.vx += (Math.random() - 0.3) * 40 * f; st.vr += -cfg.kickRot * 22 * f;
  if (gun === 'knife') { st.vx += -260; st.vy += -260; }
}
export function vmReload(ms) { st.reload = 1e-3; st.reloadDur = Math.max(0.4, ms / 1000); }
export function vmStart() { if (running) return; running = true; last = performance.now(); requestAnimationFrame(loop); }
export function vmStop() { running = false; reset(); if (el) el.style.transform = ''; }

const ease = t => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
const gameEl = () => document.getElementById('game');
function loop(now) {
  if (!running) return;
  // برا اللعب (أو التطبيق بالخلفية): ما منحرّك السلاح 60 مرة بالثانية عالفاضي
  if (document.hidden || !gameEl()?.classList.contains('on')) { setTimeout(() => requestAnimationFrame(t => { last = t; loop(t); }), 400); return; }
  requestAnimationFrame(loop);
  // الأجهزة الضعيفة: 30 لقطة بالثانية بدل 60
  // التلفون: 30 صورة بالثانية بتكفي للسلاح (أقل سخونة وشحن)، والآيباد القديم 20
  if (now - last < (document.body.classList.contains('vweak') ? 48 : document.body.dataset.dev !== 'pc' ? 30 : 0)) return;
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!el || document.hidden) return;
  // التصويب
  st.ads += (st.adsWant - st.ads) * Math.min(1, dt * cfg.adsSpeed);
  const swayK = cfg.swayAmount * (1 - st.ads * 0.7) / cfg.weight;
  // التمايل: السلاح بيتأخر عكس حركة النظر وبيرجع بنعومة
  const tx = Math.max(-15, Math.min(15, -lookX * 1.1 * swayK)), ty = Math.max(-10, Math.min(10, lookY * 0.8 * swayK));
  lookX *= Math.pow(0.08, dt); lookY *= Math.pow(0.08, dt); // بيضل مايل طول ما إنت عم تلف، وبيرجع بنعومة لما توقف
  const k = Math.min(1, dt * 10);
  st.sx += (tx - st.sx) * k; st.sy += (ty - st.sy) * k;
  st.sr += ((-roll * 0.25 * cfg.tilt - st.sx * 0.9 * cfg.tilt) - st.sr) * k; // بيميل باتجاه اللفة
  // المشي: هزّة شكل ∞
  const moving = Math.min(1, Math.max(0, (accel - 0.35) / 1.5));
  st.walk += (moving - st.walk) * Math.min(1, dt * 4);
  st.bob += dt * (7 + 3 * st.walk) / cfg.weight * 0.9;
  const bA = st.walk * 1.6 * (1 - st.ads * 0.8) * cfg.swayAmount, idle = 0.35 * (1 - st.ads);
  const bx = Math.sin(st.bob) * (bA + idle * 0.5), by = Math.abs(Math.cos(st.bob)) * (bA * 0.8) + Math.sin(now / 900) * idle;
  // الارتداد: نابض مع تخميد (بيرجع لحاله لنقطة الصفر)
  const K = cfg.recoverySpeed * cfg.recoverySpeed, D = 2 * cfg.recoverySpeed * 0.75;
  for (const [p, v] of [['rx', 'vx'], ['ry', 'vy'], ['rr', 'vr']]) { st[v] += (-K * st[p] - D * st[v]) * dt; st[p] += st[v] * dt; }
  // سحب السلاح
  st.draw = Math.max(0, st.draw - dt * 3.2); const dr = ease(st.draw);
  // التعبئة: بينزل ويميل وبيرجع
  let rl = 0;
  if (st.reload > 0) { st.reload += dt / st.reloadDur; if (st.reload >= 1) st.reload = 0; else { const q = st.reload; rl = q < 0.12 ? ease(q / 0.12) : q > 0.88 ? ease((1 - q) / 0.12) : 1; } }
  // سحب الأقسام بآخر التعبئة (المسدس): هزّة سريعة لورا
  // الشدّة بآخر التعبئة: كل سلاح بطريقته (المسدس الأقسام، الرشاش والبندقية المقبض، الخرطوش المضخة، القناصة الترباس)
  const RK = { pistol: [.72, .86], smg: [.68, .86], rifle: [.7, .88], shotgun: [.68, .9], sniper: [.62, .92] }[gun];
  let kx = 0, ky = 0, kr = 0;
  if (RK && st.reload > RK[0] && st.reload < RK[1]) {
    const p = (st.reload - RK[0]) / (RK[1] - RK[0]), s1 = Math.sin(Math.PI * p), s2 = Math.sin(2 * Math.PI * p);
    if (gun === 'pistol') { ky = s1 * 6; kx = -s1 * 2; kr = -s1 * 4; }           // سحب الأقسام لورا وفلتها: تك تك
    else if (gun === 'smg') { kx = -s1 * 6; kr = -s1 * 7 + (p > .8 ? 6 : 0); }  // سحب المقبض لقدام وضربه
    else if (gun === 'rifle') { ky = s1 * 6; kr = s1 * 5; }                     // سحب المقبض لورا وفلته
    else if (gun === 'shotgun') { ky = s1 * 9; kx = -s1 * 5; }                  // المضخة: لورا ولقدام (تشك تشك)
    else if (gun === 'sniper') { kr = s2 * 9; kx = -s1 * 4; ky = s1 * 3; }      // الترباس: لفوق، لورا، لقدام، لتحت
  }
  const X = st.sx + bx + st.rx - st.ads * 3 + dr * 8 + rl * (cfg.reloadX ?? 4) + kx;
  const Y = st.sy + by + st.ry - st.ads * 4 + dr * 45 + rl * (cfg.reloadY ?? 22) + ky;
  const R = st.sr + st.rr + dr * 14 + rl * (cfg.reloadRot ?? -18) + Math.sin(st.bob) * st.walk * 1.2 + kr;
  const S = 1 + st.ads * 0.04 + rl * ((cfg.reloadS || 1) - 1); // التعبئة: السلاح بيقرب عالكاميرا وبيكبر (متل الحقيقة)
  const ag = document.getElementById('adsGun'); if (ag) { ag.style.translate = `${(st.sx * 0.5).toFixed(2)}% ${(st.sy * 0.5).toFixed(2)}%`; ag.style.rotate = `${(st.sr * 0.35).toFixed(2)}deg`; } // بالزوم: حركة خفيفة بس عشان النيشان يضل عالنص
  el.style.transform = `translate(${X.toFixed(2)}%,${Y.toFixed(2)}%) rotate(${R.toFixed(2)}deg) scale(${S.toFixed(3)})`;
}
