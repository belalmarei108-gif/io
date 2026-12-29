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
// مكان السلاح: 1 = يمين، 0 = بالنص، -1 = شمال. بيلحق لفّة التلفون وبيضل وين ما وقفت (ما بيرجع لحاله)
const TURN = 20; // كم درجة لفّ من اليمين للنص
const MID = { pistol: 1, smg: 1, rifle: 1, shotgun: 1, sniper: 1 }; // إلها صورة من ورا (السلاح بالنص)
let pos = 1, posS = 1, side = 'r', mirDx = 0, prevH = null, prevE = null;
export const vmPos = () => ({ pos, side });
const adsSrc = () => gun === 'pistol' && side === 'm' ? '/img/fp/pistol-adsc.webp' : `/img/fp/${gun}-ads.webp`;
function turn(d) { pos = Math.max(-1, Math.min(1, pos - d / TURN)); }
let lookX = 0, lookY = 0, roll = 0, prevG = null, accel = 0, mouseX = 0, mouseY = 0;

function reset() {
  for (const k of ['sx', 'sy', 'sr', 'rx', 'ry', 'rr', 'vx', 'vy', 'vr', 'bob', 'walk', 'reload']) st[k] = 0;
  lookX = lookY = roll = 0;
}

export function initViewmodel(node) {
  el = node; el.style.willChange = 'transform';
  // التلفون: لما تلف التلفون السلاح بيتأخر شوي ورا الحركة (تمايل) وبيميل
  addEventListener('deviceorientation', e => {
    if (e.alpha == null) return;
    // وين الكاميرا متجهة فعلاً (بيشتغل والتلفون بالعرض كمان، بدون قفزات)
    const r = Math.PI / 180, sA = Math.sin(e.alpha * r), cA = Math.cos(e.alpha * r), sB = Math.sin(e.beta * r), cB = Math.cos(e.beta * r), sG = Math.sin(e.gamma * r), cG = Math.cos(e.gamma * r);
    const h = Math.atan2(-(cG * sA * sB + cA * sG), -(sA * sG - cA * cG * sB)) / r, el2 = Math.asin(Math.max(-1, Math.min(1, -cB * cG))) / r;
    if (prevH != null && Math.abs(el2) < 75) {
      let dh = prevH - h; if (dh > 180) dh -= 360; if (dh < -180) dh += 360; // + = لفّ شمال
      if (Math.abs(dh) < 40) turn(dh);
      lookX += Math.max(-8, Math.min(8, dh)); lookY += Math.max(-8, Math.min(8, el2 - prevE));
    }
    prevH = h; prevE = el2;
    roll = Math.max(-30, Math.min(30, (e.gamma || 0) - (prevG ?? e.gamma)));
    prevG = prevG == null ? e.gamma : prevG * 0.98 + e.gamma * 0.02;
  }, { passive: true });
  // المشي: من اهتزاز التلفون
  addEventListener('devicemotion', e => {
    const a = e.acceleration || {}; const m = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
    if (Number.isFinite(m)) accel = accel * 0.9 + Math.min(6, m) * 0.1;
  }, { passive: true });
  // الكمبيوتر: الماوس
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    turn(-(e.clientX - mouseX) * 0.04); lookX += (e.clientX - mouseX) * 0.04; lookY += (e.clientY - mouseY) * 0.04; mouseX = e.clientX; mouseY = e.clientY;
  }, { passive: true });
}

// حركة التلفون من صورة الكاميرا (لما حساس الحركة مش شغّال، متل الآيفون بدون إذن): dx/dy بالدرجات
export function vmLook(dx, dy) { turn(dx); lookX += Math.max(-8, Math.min(8, dx)); lookY += Math.max(-8, Math.min(8, dy)); }
export function vmSetGun(id) {
  gun = id; posS = pos; cfg = VM_CFG[id] || VM_CFG.pistol;
  reset(); st.draw = 1; // يطلع من تحت
}
export function vmAds(on) { st.adsWant = on ? 1 : 0; }
export const vmAdsSrc = () => adsSrc();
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
  // ---- يمين / نص / شمال حسب لفّة التلفون ----
  posS += (pos - posS) * Math.min(1, dt * 12);
  const cl = document.body.classList, busy = cl.contains('reloading') || cl.contains('rlvid') || rl > 0;
  let want = side;
  if (MID[gun] && !(busy && !st.adsWant)) {
    if (side === 'm') { if (posS > 0.6) want = 'r'; else if (posS < -0.6) want = 'l'; }
    else if (Math.abs(posS) < 0.45) want = 'm'; else want = posS > 0 ? 'r' : 'l';
  } else if (side === 'm') want = posS >= 0 ? 'r' : 'l'; // التعبئة بتبين من الجنب
  else if (!MID[gun]) want = posS > 0.15 ? 'r' : posS < -0.15 ? 'l' : side; // السكين
  if (want !== side || !loop.w || loop.w !== innerWidth || loop.g !== gun) {
    side = want; loop.w = innerWidth; loop.g = gun;
    cl.toggle('gm', side === 'm'); el.dataset.side = side;
  }
  if (side !== 'm') loop.mir = side === 'l'; // وهو بيختفي رايح عالنص بيضل عجهته
  const u = loop.mir ? -1 : 1, near = 1 - Math.min(1, Math.abs(posS)); // قديش قرّب عالنص
  const wx = st.sx * 0.35 + bx, X = u * wx + st.rx - st.ads * 3 + dr * 8 + rl * (cfg.reloadX ?? 4) + kx;
  const Y = st.sy + by + st.ry - st.ads * 4 + dr * 45 + rl * (cfg.reloadY ?? 22) + ky;
  const R = u * st.sr * 0.6 + st.rr + dr * 14 + rl * (cfg.reloadRot ?? -18) + Math.sin(st.bob) * st.walk * 1.2 + kr;
  const G = busy ? 0 : near * 0.4; // وهو رايح عالنص بيقرب (وطرفه بيضل عحافة الشاشة)
  const S = 1 + st.ads * 0.04 + rl * ((cfg.reloadS || 1) - 1) + G; // التعبئة: السلاح بيقرب عالكاميرا وبيكبر (متل الحقيقة)
  let pre = '';
  if (loop.mir) { // نفس السلاح معكوس عالجهة الشمال
    const cs = loop.o !== el.offsetWidth ? (loop.o = el.offsetWidth, loop.ox = parseFloat(getComputedStyle(el).transformOrigin)) : loop.ox;
    mirDx = 2 * (innerWidth / 2 - el.offsetLeft - cs); pre = `translateX(${mirDx.toFixed(1)}px) scaleX(-1) `;
  }
  const ag = document.getElementById('adsGun');
  if (ag && cl.contains('ads3d')) { // بالزوم: النيشان بيضل بنص الشاشة، والسلاح بيلف حواليه يمين/شمال
    const s = adsSrc(); if (!ag.src.endsWith(s)) ag.src = s;
    ag.style.translate = `${(st.sx * 0.12).toFixed(2)}% ${(st.sy * 0.25).toFixed(2)}%`; ag.style.rotate = `${(st.sr * 0.2).toFixed(2)}deg`;
    ag.style.setProperty('--sk', `${(gun === 'pistol' && side !== 'm' ? 0 : -posS * 13).toFixed(2)}deg`);
    ag.style.setProperty('--fl', gun === 'pistol' && side === 'l' ? -1 : 1);
  }
  const mg = document.getElementById('midGun');
  if (mg && MID[gun]) {
    const im = mg.lastElementChild, s = `/img/fp/${gun}-mid.webp`; if (!im.src.endsWith(s)) im.src = s;
    mg.style.transform = `translate(${(posS * 30 + wx * 0.3).toFixed(2)}%,${(13 + st.sy * 0.5 + by + st.ry * 0.8 + dr * 50).toFixed(2)}%) rotate(${(st.sr * 0.3).toFixed(2)}deg) skewX(${(posS * 26).toFixed(2)}deg)`;
  }
  el.style.transform = `${pre}translate(${(X - G * 28).toFixed(2)}%,${(Y - G * 22).toFixed(2)}%) rotate(${R.toFixed(2)}deg) scale(${S.toFixed(3)})`;
}
