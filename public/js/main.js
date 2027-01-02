// طخطخة — منطق اللعبة على التلفون
import { lang, setLang, T, liveEn } from './i18n.js';
import { initAudio, setVolume, setMuted, setBusVolume, musicBus, say, line, voice as voiceLine, sfx, getCtx, winSong, stopWinSong, recAudio, heartbeat, stopHeart, killConfirm } from './audio.js';
import { SKINS, drawSkin } from './skins.js';
import { initVoice, setMicGain, setVoiceVolume, startTalk, stopTalk, playVoice, setMicStream, wakeAudio } from './voice.js';
import { loadFace, loadFaceLite, faceDescriptor, faceDist, faceReady, faceBox , faceFull } from './face.js';
import { startRec, stopRec, saveClip, recording, canRecord } from './record.js';
import { setBoost, setDetW, setPoses, setPreferCpu, initVision, detect, hitAt, predShift, headBox, torsoColor, centerColor, colorDist, shirtDist, hexRgb, chroma, rgbHex, state as vis } from './vision.js';
import { GUNS_SVG, SIGHTS } from './guns.js';
import { FP, ICONS } from './fpguns.js';
import { applySeason, seasonSong } from './season.js';
import { initViewmodel, vmSetGun, vmAds, vmFire, vmReload, vmStart, vmLook, vmAdsSrc } from './fpanim.js';
for (const el of document.querySelectorAll('[data-ico]')) el.insertAdjacentHTML('afterbegin', ICONS[el.dataset.ico] || '');

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SWATCHES = ['#e53935', '#1e88e5', '#43a047', '#fdd835', '#8e24aa', '#fb8c00', '#212121', '#f5f5f5', '#ec407a', '#00acc1'];

// ---------- التفضيلات ----------
// كل إشي بنسأله مرة وحدة (الحساب، الجهاز، الأذونات، الشرح، التنبيه) بينحفظ للأبد.
// سفاري بيمسح localStorage إذا ما فتحت الموقع 7 أيام، فمنعمل نسخة احتياطية بكوكي من السيرفر (بتعيش سنتين) ومنرجّع منها.
const KEEP = ['account', 'device', 'colorSet', 'xp', 'permsAsked', 'coachDone', 'preOk', 'preOk2', 'token', 'name', 'color', 'rawColor', 'face', 'faceAsked', 'camOK', 'qual', 'res', 'permTip', 'lang', 'langAsked'];
try {
  const m = document.cookie.match(/(?:^|; )ttb=([^;]*)/);
  if (m) { const b = JSON.parse(decodeURIComponent(m[1])); for (const k of KEEP) if (b[k] != null && localStorage.getItem('tt.' + k) == null) localStorage.setItem('tt.' + k, JSON.stringify(b[k])); }
} catch {}
let backupT = 0;
function backup() {
  clearTimeout(backupT);
  backupT = setTimeout(() => {
    const b = {}; for (const k of KEEP) { const v = localStorage.getItem('tt.' + k); if (v != null) try { b[k] = JSON.parse(v); } catch {} }
    fetch('/api/remember', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b), keepalive: true }).catch(() => {});
  }, 800);
}
const store = {
  get(k, d) { try { const v = localStorage.getItem('tt.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('tt.' + k, JSON.stringify(v)); } catch {} if (KEEP.includes(k)) backup(); },
};
try { navigator.storage?.persist?.(); } catch {}
setTimeout(backup, 3000); // منجدد الكوكي كل ما يفتح
const prefs = {
  name: store.get('name', ''), color: store.get('color', SWATCHES[0]), skin: 'none',
  vol: store.get('vol2', 1), tap: store.get('tap', false), left: store.get('left', false),
  vib: store.get('vib', true), mute: store.get('mute', false), qual: store.get('qual', 'auto'),
  vw: store.get('vw', 1), vv: store.get('vv', 1), vf: store.get('vf', 1), vm: store.get('vm', 1), mic: store.get('mic', 1), walkie: store.get('walkie', 1), auto: store.get('auto2', false), skel: false, res: store.get('res', /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? '720' : '1080'),
};
let token = store.get('token', '');
if (!token) { token = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''); store.set('token', token); }

// ---------- الحالة ----------
let cfg = null;                 // إعدادات السيرفر (أسلحة...)
let room = null, meId = null, roomCode = null;
let me = { hp: 100, alive: true, ammo: {}, reloadUntil: 0, grenades: 2, weapon: 'pistol' };
let practice = false, playing = false;
let clockOff = 0;               // فرق الساعة مع السيرفر
let streak = 0, bestStreak = 0, matchXp = 0;
const teamish = () => room?.mode === 'teams' || room?.mode === 'zombie';
// ---------- المستويات (XP) بتنحفظ مع الحساب ----------
const RANKS = ['مجنّد', 'جندي', 'عريف', 'رقيب', 'ملازم', 'نقيب', 'قنّاص', 'قائد', 'بطل', 'أسطورة'];
const lvlOf = xp => Math.floor(Math.sqrt((xp || 0) / 40));
const rankOf = l => RANKS[Math.min(RANKS.length - 1, Math.floor(l / 2))];
function addXp(n, why) {
  if (practice || !n) return; const before = lvlOf(store.get('xp', 0)); const xp = store.get('xp', 0) + n; store.set('xp', xp); matchXp += n;
  const l = lvlOf(xp); if (l > before) { announce(`ترقية! مستوى ${l} — ${rankOf(l)}`, 'big win'); sfx.streak(); }
  renderAcc();
}

// ---------- الاتصال ----------
const socket = io({ transports: ['websocket'], reconnectionDelay: 500, reconnectionDelayMax: 3000 });
socket.on('connect', () => {
  $('status').textContent = 'متصل بالسيرفر ✓';
  fetch('/api/version').then(r => r.json()).then(j => { $('status').textContent = `متصل بالسيرفر ✓ · نسخة ${j.v}`; $('ver').textContent = 'نسخة ' + j.v; }).catch(() => {});
  rejoinRoom();
});
function rejoinRoom() {
  if (roomCode && !practice && socket.connected) socket.emit('join', { code: roomCode, name: prefs.name, color: prefs.color, raw: store.get('rawColor', null), face: store.get('face', null), skin: prefs.skin, token, lvl: lvlOf(store.get('xp', 0)) }, r => {
    if (r?.error) { toast(r.error); goHome(); } else { meId = r.me; if (r.resumed) toast('عاد الاتصال ✓'); }
  });
}
socket.on('disconnect', () => { $('status').textContent = 'انقطع الاتصال… جارٍ إعادة الاتصال'; if (roomCode) toast('انقطع الاتصال… جارٍ إعادة الاتصال'); });
socket.on('connect_error', () => { $('status').textContent = 'ما قدرنا نتصل بالسيرفر'; });
socket.on('config', c => { cfg = c; if (!$('login').hidden) setupGoogle(); buildWeapons(); if (c.maintenance) $('status').textContent = 'اللعبة تحت الصيانة'; });
socket.on('toast', toast);
socket.on('waitJoin', () => { $('dead').hidden = false; document.body.classList.add('dead'); renderSpec?.(); });
socket.on('kicked', m => { toast(m); goHome(); });
socket.on('room', r => { room = r; renderLobby(); renderScore(); renderComms(); if (!me.alive) renderSpec(); });
socket.on('self', s => { if (practice) return; const wasAlive = me.alive; me = s; document.querySelector('#dead .joinwait').hidden = !s.waiting; document.querySelector('#dead .wait').hidden = !!s.waiting; document.querySelector('#dead .go').hidden = !!s.waiting; if (!s.alive) respTick(); if (!wasAlive && s.alive) onRespawn(); if (wasAlive && !s.alive) onDeath(); renderHud(); });
socket.on('started', ({ endsAt, goAt, now, round, rounds, resumed }) => { stopWinSong();
  clockOff = now - Date.now(); if (room) { room.endsAt = endsAt; room.round = round; room.rounds = rounds; }
  goAtLocal = (goAt || 0) - clockOff;
  $('nextRound').hidden = true;
  try { hideDrop(); dropNeedSince = { ammo: 0, med: 0 }; } catch {} // كل جولة بتبلش من جديد
  enterGame(resumed ? null : `الجولة ${round} من ${rounds}`);
  if (!resumed) countdown();
});
let goAtLocal = 0;
// عد 3-2-1 قبل كل جولة
function countdown() {
  let last = null;
  const step = () => {
    const left = goAtLocal - Date.now();
    if (left <= 0) { announce('GAME START', 'big'); sfx.start(); vibrate(60); return; }
    const n = Math.min(3, Math.ceil((left - 300) / 1000));
    if (n !== last && n >= 1) { last = n; announce(String(n)); sfx.cd(); vibrate(20); }
    setTimeout(step, 50);
  };
  setTimeout(step, 900);
}
socket.on('roundEnd', onRoundEnd);
socket.on('specCount', n => { specWatchers = n; });
socket.on('specEnd', () => { $('specTag')?.remove(); watching = null; $('specView').hidden = true; $('dead').classList.remove('watching'); renderSpec(); });
socket.on('frame', ({ from, d }) => {
  if (from !== watching) return;
  const url = URL.createObjectURL(new Blob([d], { type: 'image/jpeg' }));
  const img = $('specView'); const old = img.src;
  img.onload = () => { if (old.startsWith('blob:')) URL.revokeObjectURL(old); };
  img.src = url; img.hidden = false;
  // فوق الصورة: مين عم تشاهد وصحته وسلاحه
  const q = room?.players.find(p => p.id === from);
  let tag = $('specTag'); if (!tag) { tag = document.createElement('div'); tag.id = 'specTag'; $('dead').append(tag); }
  if (q) tag.textContent = `👁 تشاهد: ${q.name}  ❤ ${Math.max(0, Math.round(q.hp * 5))}  🔫 ${cfg?.weapons?.[q.weapon]?.name?.split(' ')[0] || ''}  ☠ ${q.kills || 0}`;
});
socket.on('ended', onEnded);
socket.on('hurt', onHurt);
socket.on('hitConfirm', onHitConfirm);
socket.on('feed', onFeed);
// حدا رمى قنبلة قريب منك: صوت إنذار + "اهرب اهرب" + تحذير أحمر + مكان الرمية على الرادار
let nadeWarn = null;
socket.on('nadeWarn', w => {
  if (!playing || !me.alive) return;
  nadeWarn = { until: Date.now() + (w.fuseMs || 3000), at: w.at };
  sfx.alarm(); vibrate([120, 60, 120, 60, 200]);
  try { speechSynthesis.cancel(); } catch {}
  setTimeout(() => { if (!voiceLine('vrun', 1.4)) say('اهرب اهرب، المكان فيه قنبلة', { rate: 1.25, pitch: 1.1 }); }, 250);
  const el = $('nadeWarn'); el.querySelector('small').textContent = w.d != null ? `على بعد ${w.d} متر تقريبًا — انظر إلى الرادار` : 'انظر إلى الرادار';
  el.hidden = false; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; nadeWarn = null; }, w.fuseMs || 3000);
});
// صوت الخريطة (السونار): لما حدا من فريقك يقرب منك (أقل من 15 متر)، مرة كل 20 ثانية بالكتير
const mateNear = new Set(); let sonarAt = 0;
function checkMatesNear(list) {
  if (!myPos || !playing) return;
  const cosL = Math.cos(myPos.lat * Math.PI / 180);
  for (const o of list) {
    if (!o.ally) continue;
    const d = Math.hypot((o.lon - myPos.lon) * 111320 * cosL, (o.lat - myPos.lat) * 111320);
    if (d < 15 && !mateNear.has(o.id)) {
      mateNear.add(o.id);
      if (Date.now() - sonarAt > 20000) { sonarAt = Date.now(); sfx.sonar(); toast(`${nameOf(o.id)} من فريقك قريب منك (${Math.round(d)} م)`); }
    } else if (d > 25) mateNear.delete(o.id);
  }
}
const enemyPings = new Map(); const PING_MS = 3500;
socket.on('radar', list => {
  let got = false;
  for (const o of list) if (!o.ally && o.ping) { enemyPings.set(o.id, { lat: o.lat, lon: o.lon, t: performance.now() }); got = true; }
  if (got && playing) sfx.sonar?.();
  radarOthers = list.filter(o => o.ally);
  checkMatesNear(radarOthers);
  if (!$('mapModal').hidden) updateMap();
});
socket.on('marked', ({ by, target, until }) => { marks.set(target, performance.now() + until); toast(`${nameOf(by)} حدد ${nameOf(target)}`); sfx.streak(); });
socket.on('voice', ({ from, ch, d }) => {
  playVoice(from, d); showTalker(from, ch);
  // قائد العدو عم يحكي: زر القادة بيضوي عشان ترد عليه
  if (ch === 'leaders' && amLeader()) {
    const b = $('talkLead'); b.classList.add('incoming'); $('talkTeamLbl').textContent = 'العدو يتكلم · رد';
    clearTimeout(b._t); b._t = setTimeout(() => { b.classList.remove('incoming'); renderComms(); }, 4000);
  }
});
function send(ev, data, ack) { if (practice) return practiceServer(ev, data); socket.emit(ev, data, ack); }

// ---------- عناصر عامة ----------
function show(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id); syncMusic(); }

// ---------- موسيقى الواجهة: بتشتغل بالواجهة الأولى بس، وبصوت واطي، وبتوقف لما يفوت على الغرفة أو التدريب ----------
const MUSIC_VOL = 0.5; // الأغنية واضحة
let menuMusic = null, musicGain = null, musicWanted = true;
function musicSetup() {
  if (menuMusic) return true;
  const ctx = getCtx(); if (!ctx) return false;
  menuMusic = new Audio(seasonSong() || '/audio/menu.mp3'); menuMusic.loop = true; menuMusic.preload = 'auto'; menuMusic.setAttribute('playsinline', '');
  try { // عن طريق WebAudio عشان الآيفون بيتجاهل volume
    const src = ctx.createMediaElementSource(menuMusic); musicGain = ctx.createGain(); musicGain.gain.value = 0;
    src.connect(musicGain).connect(musicBus());
  } catch { musicGain = null; menuMusic.volume = MUSIC_VOL; }
  return true;
}
function syncMusic() {
  // الموسيقى: من أول ما يكبس START، بكل القوائم (الرئيسية والغرفة)، وبتوقف وقت اللعب وبشاشة النتيجة
  const inGame = $('game')?.classList.contains('on') || $('end')?.classList.contains('on');
  const onHome = !document.hidden && !!$('gate')?.dataset.busy && !inGame;
  if (!menuMusic) return;
  const ctx = getCtx(), want = onHome && musicWanted;
  if (musicGain) {
    const g = musicGain.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(want ? MUSIC_VOL : 0, t + (want ? 1.2 : 0.45));
  }
  clearTimeout(syncMusic.t);
  if (want) { if (ctx.state !== 'running') ctx.resume().catch(() => {}); menuMusic.play().catch(() => {}); }
  else syncMusic.t = setTimeout(() => menuMusic.pause(), 500);
}
// المتصفحات ما بتسمح بالصوت قبل أول لمسة، فمنشغّلها من أول لمسة على الواجهة
document.addEventListener('pointerdown', () => { if (musicSetup()) syncMusic(); }, { capture: true });
document.addEventListener('visibilitychange', () => syncMusic());
let toastT;
function toast(msg, ms = 2600) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }
function vibrate(p) { if (prefs.vib) try { navigator.vibrate?.(p); } catch {} }
function openModal(id) { $(id).hidden = false; }
for (const m of document.querySelectorAll('.modal')) m.addEventListener('click', e => { if (e.target === m || e.target.hasAttribute('data-close')) { if (m.id === 'faceModal' || m.id === 'devModal') return; if (m.id === 'shirtModal') return closeShirt(); m.hidden = true; if (m.id === 'setModal') saveSettings(); } });

// صوت لكل كبسة زر (زر الإطلاق إله صوت السلاح)
document.addEventListener('pointerdown', e => {
  const b = e.target.closest?.('button,select,input[type=checkbox],.swatches button');
  if (!b || b.id === 'fire') return;
  initAudio(); sfx.click();
}, true);

// ---------- الرئيسية ----------
$('name').value = prefs.name;
function renderSwatches() {
  const list = SWATCHES.includes(prefs.color) ? SWATCHES : [prefs.color, ...SWATCHES];
  const html = list.map(c => `<button type="button" style="background:${c}" data-c="${c}" aria-label="لون ${c}" aria-pressed="${c === prefs.color}"></button>`).join('');
  $('swatches').innerHTML = html; if ($('lbSw')) $('lbSw').innerHTML = html; // نفس الألوان بالغرفة
}
// بالغرفة: يغيّر لون أواعيه (يختار لون أو يصوّر بلوزته)
$('lbSw').addEventListener('click', e => { const c = e.target.dataset?.c; if (!c) return; sfx.click?.(); prefs.color = c; store.set('color', c); store.set('rawColor', null); store.set('colorSet', true); renderSwatches(); if (roomCode) send('profile', { color: c }); toast('تغيّر لون أواعيك ✅'); });
$('lbShirtCam').onclick = () => { sfx.click?.(); $('pickShirt').click(); };
renderSwatches();
function renderSkins() { $('skins').innerHTML = SKINS.map(k => `<button type="button" data-s="${k.id}" aria-pressed="${k.id === prefs.skin}">${k.name}</button>`).join(''); }
renderSkins();
$('skins').addEventListener('click', e => { const k = e.target.dataset?.s; if (!k) return; prefs.skin = k; store.set('skin', k); renderSkins(); if (roomCode) send('profile', { skin: k }); });
$('swatches').addEventListener('click', e => { const c = e.target.dataset?.c; if (!c) return; prefs.color = c; store.set('color', c); store.set('rawColor', null); renderSwatches(); if (roomCode) send('profile', { color: c }); });
$('name').addEventListener('input', () => { prefs.name = $('name').value.trim(); store.set('name', prefs.name); if (account && prefs.name) { account.name = prefs.name; store.set('account', account); renderAcc(); } });
// الاسم ما بيتكرر: منسأل السيرفر إذا حدا ثاني أخده
const myId = () => account?.id || token;
let goodName = prefs.name;
async function claimName(n) {
  try {
    const r = await fetch('/api/name', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: n, id: myId() }) });
    const j = await r.json(); if (j.taken) { toast('هذا الاسم موجود، اختر اسمًا آخر'); return false; }
  } catch {}
  goodName = n; return true;
}
async function nameChanged(el) {
  const n = el.value.trim(); if (!n || n === goodName) return;
  if (!(await claimName(n))) { el.value = goodName; prefs.name = goodName; store.set('name', goodName); if (account) { account.name = goodName; store.set('account', account); renderAcc(); } return; }
  if (roomCode) send('profile', { name: n });
}
$('name').addEventListener('change', e => nameChanged(e.target));
const qs = new URLSearchParams(location.search).get('room');
if (qs) $('code').value = qs.toUpperCase().slice(0, 6);
// رجعت للعبة بعد ما طلعت (أو انقطع النت/سكّرت الصفحة): منعرض عليك ترجع لنفس الغرفة
function renderRejoin() {
  const lr = store.get('lastRoom', null), b = $('rejoin'); if (!b) return;
  const ok = lr && Date.now() - lr.t < 20 * 60000;
  b.hidden = !ok; if (ok) b.querySelector('b').textContent = lr.code;
}
$('rejoin').onclick = () => { const lr = store.get('lastRoom', null); if (!lr) return; $('code').value = lr.code; $('join').click(); };
renderRejoin();
$('code').addEventListener('input', e => {
  e.target.value = e.target.value.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); // الأرقام العربية بتتحوّل
  // أول ما يكمّل الأربع أحرف: بنسكّر الكيبورد (والدخول هو بيكبسه)
  if (e.target.value.length === 4) e.target.blur();
});

function needName() {
  if (!prefs.name) { toast('اكتب اسمك أولًا'); $('name').focus(); return true; }
  return false;
}
// تنبيه قبل اللعب: بيطلع كل مرة قبل ما تبلّش (إنشاء غرفة، دخول برمز، تدريب)
function preNotice() {
  return new Promise(res => {
    let ok = false;
    const upd = () => { $('preNet').hidden = navigator.onLine; $('preOk').disabled = !navigator.onLine; };
    upd(); addEventListener('online', upd); addEventListener('offline', upd);
    openModal('preModal');
    $('preOk').onclick = () => { ok = true; store.set('preOk', true); $('preModal').hidden = true; };
    const w = setInterval(() => { if ($('preModal').hidden) { clearInterval(w); removeEventListener('online', upd); removeEventListener('offline', upd); res(ok); } }, 150);
  });
}
$('create').onclick = async () => {
  if (needName()) return;
  if (!(await preNotice())) return;
  if (!(await requirePerms())) return;
  if (!(await prepare())) return;
  socket.emit('create', { name: prefs.name, color: prefs.color, raw: store.get('rawColor', null), face: store.get('face', null), skin: prefs.skin, token, lvl: lvlOf(store.get('xp', 0)) }, onJoined);
};
$('join').onclick = async () => {
  if (needName()) return;
  const code = $('code').value.trim();
  if (code.length !== 6) return toast('الرمز 6 أرقام');
  if (!(await preNotice())) return;
  if (!(await requirePerms())) return;
  if (!(await prepare())) return;
  socket.emit('join', { code, name: prefs.name, color: prefs.color, raw: store.get('rawColor', null), face: store.get('face', null), skin: prefs.skin, token, lvl: lvlOf(store.get('xp', 0)) }, onJoined);
};
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') $('join').click(); });
$('practice').onclick = async () => {
  if (!(await preNotice())) return;
  await goFull();
  if (!(await prepare())) return;
  practice = true; meId = 'me';
  room = { code: 'تدريب', host: 'me', phase: 'playing', mode: 'ffa', endsAt: Date.now() + 30 * 60000, round: 1, rounds: 1,
    players: [{ id: 'me', name: prefs.name || 'أنا', color: prefs.color, kills: 0, deaths: 0, alive: true, team: 0 }, { id: 'dummy', name: 'هدف تدريب', color: '#888888', kills: 0, deaths: 0, alive: true, team: 1 }] };
  me = { hp: cfg.game.maxHp, alive: true, ammo: Object.fromEntries(Object.entries(cfg.weapons).map(([k, w]) => [k, w.magazine])), reloadUntil: 0, grenades: 99, medkits: 99, weapon: 'pistol' };
  clockOff = 0; goAtLocal = 0;
  enterGame();
  toast('وضع التدريب: صوّب على أي شخص لترى أين تصيب');
};
function onJoined(r) {
  if (!r || r.error) return toast(r?.error || 'صار خطأ');
  if (Date.now() - store.get('shirtAt', 0) > 6 * 3600e3) setTimeout(() => { if (roomCode && $('shirtModal').hidden) { toast('صوّر ملابسك اليوم لتتعرّف عليك اللعبة'); $('pickShirt').click(); } }, 900);
  roomCode = r.code; meId = r.me; practice = false; store.set('lastRoom', { code: r.code, t: Date.now() });
  $('roomCode').textContent = r.code;
  history.replaceState(null, '', '?room=' + r.code);
  show('lobby'); renderLobby();
  // صورة الوجه: منسأل مرة وحدة بالعمر
  if (!store.get('face', null) && !store.get('faceAsked', false)) setTimeout(() => { if (roomCode && !playing && document.querySelectorAll('.modal:not([hidden])').length === 0) { store.set('faceAsked', true); openFace(); } }, 1800);
}
// إذا في لاعبين صوّروا وجوههم: منحمّل التعرّف بالخلفية من اللوبي
setInterval(() => { if (roomCode && !practice && !faceReady() && facePlayers().length) loadFace().catch(() => {}); }, 4000);
$('howBtn').onclick = () => openModal('howModal');
// كبسة "خليها لعبة": أندرويد بيفتح شاشة كاملة، الآيفون ما بيسمح فبنشرحله يضيفها عالشاشة الرئيسية
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isApp = () => navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || !!document.fullscreenElement;
const syncFull = () => { $('fullBtn').hidden = $('fullBtn2').hidden = isApp(); };
$('fullBtn').onclick = () => {
  if (isIOS || !document.documentElement.requestFullscreen) openModal('iosModal');
  else goFull();
};
$('fullBtn2').onclick = $('fullBtn').onclick;
document.addEventListener('fullscreenchange', syncFull); syncFull();
$('setBtn').onclick = () => { loadSettings(); openModal('setModal'); };
// ---------- شاشة البداية: أول كبسة بتشغّل الأغنية وبتطلب الكاميرا والمايك والموقع ----------
function gateRow(id, st) { const li = $(id); if (!li) return; li.className = st === true ? 'ok' : st === false ? 'no' : st === 0 ? 'wait' : ''; li.querySelector('em').textContent = st === true ? '✓' : st === false ? '✗' : st === 0 ? '…' : ''; }
async function openGate() {
  const g = $('gate'); if (g.dataset.busy) return;
  if (!store.get('langAsked', false)) { g.dataset.busy = '1'; await askLang(); delete g.dataset.busy; } // بعد اللوغو وكبسة START: اختيار اللغة (مرة وحدة)
  g.dataset.busy = '1';
  goFull(); // من أول كبسة: شاشة كاملة وبالعرض (أندرويد). وقت السكان بس بتوقف بالطول
  if (!camStream) setSession('playback');
  if (musicSetup()) syncMusic();
  initAudio();
  // الأذونات بنطلبها مرة وحدة بس (أول مرة). بعدها الكبسة بس بتشغّل الأغنية
  if (store.get('permsAsked', false)) {
    g.classList.add('out'); setTimeout(() => { g.hidden = true; }, 450);
    afterGate();
    return;
  }
  store.set('permsAsked', true); g.classList.add('asking');
  setSession('auto');
  let cam = false, mic = false, loc = false;
  gateRow('gCam', 0); gateRow('gMic', 0);
  try {
    const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: true });
    cam = st.getVideoTracks().length > 0; mic = st.getAudioTracks().length > 0;
    if (cam) { camStream = st; camTrack = st.getVideoTracks()[0]; video.srcObject = st; video.play().catch(() => {}); if (mic) setMicStream(new MediaStream(st.getAudioTracks())); } else st.getTracks().forEach(t => t.stop());
    if (cam) store.set('camOK', true);
    setSession('playback');
  } catch {
    try { const v = await navigator.mediaDevices.getUserMedia({ video: true }); cam = true; v.getTracks().forEach(t => t.stop()); } catch {}
    try { const a = await navigator.mediaDevices.getUserMedia({ audio: true }); mic = true; a.getTracks().forEach(t => t.stop()); } catch {}
  }
  gateRow('gCam', cam); gateRow('gMic', mic); gateRow('gLoc', 0);
  // الموقع: منطلب الإذن، بس ما منستنى الـGPS أكتر من ثانيتين ونص (بيكمّل لحاله بالخلفية)
  const locP = new Promise(r => {
    if (!navigator.geolocation) return r(false);
    navigator.geolocation.getCurrentPosition(p => { myPos = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }; gateRow('gLoc', true); r(true); },
      e => { const denied = e.code === 1; gateRow('gLoc', denied ? false : 0); r(denied ? false : null); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 });
  });
  loc = await Promise.race([locP, new Promise(r => setTimeout(() => r(null), 2500))]);
  if (loc !== null) gateRow('gLoc', loc);
  const off = [!cam && 'الكاميرا', !mic && 'المايك', loc === false && 'الموقع'].filter(Boolean);
  setTimeout(() => {
    g.classList.add('out'); setTimeout(() => { g.hidden = true; }, 450);
    if (!cam) toast('لا يمكنك اللعب بدون الكاميرا. فعّلها من إعدادات المتصفح (القفل بجانب الرابط)');
    else if (off.length) toast(`غير مفعّل: ${off.join('، ')}. يمكنك تفعيله من إعدادات المتصفح`);
    afterGate();
  }, off.length ? 900 : 450);
}
$('gate').addEventListener('click', openGate);
if (store.get('permsAsked', false)) document.body.classList.add('seen-perms');

// ---------- الحساب: تسجيل دخول مرة وحدة، بيضل محفوظ لحد ما يعمل تسجيل خروج ----------
let account = store.get('account', null);
if (!account && store.get('name', '')) { account = { kind: 'guest', id: token, name: store.get('name', '') }; store.set('account', account); } // اللاعبين القدام
function renderAcc() {
  $('acc').hidden = !account;
  if (!account) return;
  { const l = lvlOf(store.get('xp', 0)); $('accName').innerHTML = `${esc(account.name)} <small class="lvl">Lv ${l} · ${rankOf(l)}</small>`; }
  const av = $('accAv');
  if (account.pic) { av.style.backgroundImage = `url("${account.pic.replace(/"/g, '')}")`; av.textContent = ''; }
  else { av.style.backgroundImage = ''; av.textContent = (account.name || '؟').trim().charAt(0); av.style.background = prefs.color; }
}
function setAccount(a) {
  account = a; store.set('account', a);
  prefs.name = a.name; store.set('name', a.name); $('name').value = a.name;
  renderAcc(); sfx.click?.();
  // الكيبورد بيترك الصفحة نازلة لتحت على الآيفون: منرجعها لفوق
  setTimeout(() => { document.activeElement?.blur?.(); scrollTo(0, 0); for (const el of [document.scrollingElement, document.body, $('home')]) if (el) el.scrollTop = 0; }, 60);
  setupSteps(() => toast(`أهلاً ${a.name}! حسابك محفوظ`));
  $('login').hidden = true;
}
// ---------- اختيار الجهاز: نوعه بعدين موديله ← جودة اللعبة (vlow/low/med/high) ----------
const DEVICES = {
  phone: { label: '📱 تلفون', sub: { iphone: ['🍎 آيفون', [['آيفون 7 / 8 أو أقدم', 'vlow'], ['آيفون SE', 'low'], ['آيفون X / XR / XS', 'low'], ['آيفون 11', 'med'], ['آيفون 12', 'med'], ['آيفون 13', 'high'], ['آيفون 14', 'high'], ['آيفون 15', 'high'], ['آيفون 16 / 17 أو أحدث', 'high']]],
    android: ['🤖 أندرويد', [['تلفون قديم أو رخيص', 'vlow'], ['سامسونج A (A10 لـ A34)', 'low'], ['سامسونج A54 أو أحدث', 'med'], ['سامسونج S20 / S21', 'med'], ['سامسونج S22 أو أحدث', 'high'], ['شاومي / ريدمي / بوكو', 'med'], ['هواوي / أونر', 'med'], ['أوبو / ريلمي / فيفو', 'med'], ['جوجل بكسل', 'high']]] } },
  tablet: { label: '📲 آيباد / تابلت', models: [['آيباد 6 / 7 / 8 أو أقدم', 'vlow'], ['آيباد 9 / 10', 'med'], ['آيباد ميني 5 أو أقدم', 'low'], ['آيباد ميني 6 أو أحدث', 'high'], ['آيباد إير 3 / 4', 'med'], ['آيباد إير 5 أو أحدث (M1)', 'high'], ['آيباد برو', 'high'], ['تابلت أندرويد', 'low']] },
  pc: { label: '💻 لابتوب / كمبيوتر', models: [['لابتوب قديم أو ضعيف', 'low'], ['لابتوب عادي', 'med'], ['لابتوب قوي / ماك M', 'high']] },
};
// الجهاز بيتعرف لحاله (بدون ما نسأل): نوعه + حجم شاشته + رامه + فحص سرعة صغير → جودة اللعبة المناسبة
function autoTier() {
  const ua = navigator.userAgent, cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 0;
  const sw = Math.min(screen.width, screen.height), sh = Math.max(screen.width, screen.height), dpr = devicePixelRatio || 1;
  // فحص سرعة صغير (~25ms): كم عملية بنقدر نعمل
  let n = 0; const t0 = performance.now(); let x = 0;
  while (performance.now() - t0 < 25) { for (let i = 0; i < 2000; i++) x += Math.sqrt(i * n); n++; }
  const speed = n; void x;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const iosV = +(ua.match(/OS (\d+)_/) || [])[1] || 0;
  let tier;
  if (ios) {
    if (devKind === 'tablet') tier = sh <= 1024 ? "vlow" : sh <= 1080 ? "low" : speed > 2500 ? "high" : "med";
    else if (sw <= 375 && sh <= 667) tier = iosV && iosV < 15 ? 'vlow' : 'low';   // آيفون 6/7/8/SE
    else if (dpr < 3 && sw <= 414) tier = 'low';                                      // آيفون XR/11
    else tier = speed > 2500 ? "high" : "med";                                         // آيفون 12 وأحدث
  } else if (devKind === 'pc') tier = cores <= 4 ? "low" : speed > 2500 ? "high" : "med";
  else tier = (mem && mem <= 2) || cores <= 4 ? 'vlow' : (mem && mem <= 4) || speed < 1200 ? "low" : speed > 2500 && (!mem || mem >= 6) ? "high" : "med";
  if (speed < 500) tier = "vlow";
  return { name: 'تلقائي', tier, auto: true, speed };
}
let device = store.get('device', null); // {name, tier} — بيتعبّى تحت بعد ما نعرف نوع الجهاز
if (localStorage.getItem('tt.color') != null && !store.get('colorSet', false)) store.set('colorSet', true); // اللاعبين القدام اختاروا لونهم من قبل
function openDevPicker(then) {
  const list = $('dvList'), back = $('dvBack'), m = $('devModal');
  const btn = (txt, fn, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.className = 'dv-opt ' + cls; b.textContent = txt; b.onclick = () => { sfx.click?.(); fn(); }; list.append(b); };
  const step1 = () => { document.querySelector('.dv-cam')?.remove(); list.onclick = null; m.querySelector('h2').textContent = 'ما نوع جهازك؟'; list.innerHTML = ''; back.hidden = true; $('dvSub').textContent = 'نختار جودة اللعبة حسب جهازك، حتى لا تعلق.';
    for (const [k, d] of Object.entries(DEVICES)) btn(d.label, () => d.sub ? step2(d) : step3(d.models, step1), k === devKind ? 'hint' : ''); };
  const step2 = d => { list.innerHTML = ''; back.hidden = false; back.onclick = step1; $('dvSub').textContent = 'آيفون ولا أندرويد؟';
    for (const [k, [lbl, models]] of Object.entries(d.sub)) btn(lbl, () => step3(models, () => step2(d)), (k === 'iphone') === /iPhone/.test(navigator.userAgent) ? 'hint' : ''); };
  const step3 = (models, prev) => { list.innerHTML = ''; back.hidden = false; back.onclick = prev; $('dvSub').textContent = 'اختر طراز جهازك (أو الأقرب له)';
    for (const [name, tier] of models) btn(name, () => { setDevice({ name, tier }); m.hidden = true; then?.(); }); };
  step1(); m.hidden = false;
}
function setDevice(d) {
  device = d; store.set('device', d);
  prefs.qual = 'auto'; store.set('qual', 'auto');
  const r = applyQuality(true); if (r) { prefs.res = r; store.set('res', r); }
  $('optDevName').textContent = d.name;
  toast(`تم: ${d.name} — الجودة ${({ vlow: 'خفيفة جداً', low: 'خفيفة', med: 'متوسطة', high: 'عالية' })[d.tier]}`);
}
$('optDev').onclick = () => { saveSettings(); $('setModal').hidden = true; openDevPicker(); };
if (device) $('optDevName').textContent = device.name;
// الخطوات مرة وحدة بالعمر وبالترتيب، كل وحدة لحالها: الجهاز ← لون التيشيرت ← الرئيسية
// كل مرة بيفوت عاللعبة: لون الأواعي + بصمة الوجه من جديد (بلال طلب هيك: يمكن حدا تاني ماسك التلفون أو غيّر أواعيه)
const visit = { color: false, face: false };
const skipVisit = () => store.get('skipSetup', false) || (() => { const lr = store.get('lastRoom', null); return lr && Date.now() - lr.t < 20 * 60000; })(); // راجع لنص مباراة: ما منعطّله
function setupSteps(done) {
  if (skipVisit()) { visit.color = visit.face = true; }
  if (!visit.color || !store.get('colorSet', false)) { store.set('colorSet', false); return openColorStep(() => { $('devModal').classList.remove('colorstep'); visit.color = true; setupSteps(done); }); }
  if (!visit.face) { store.set('faceAsked', true); return openFace(() => { visit.face = true; setupSteps(done); }, true); }
  done?.();
}
function openColorStep(then) {
  // ما منحمّل التعرّف عالوجه هون: كان يتحمّل مع سكان الملابس بنفس اللحظة ويعلّق التلفون. بيتحمّل لما تفتح خطوة الوجه
  const list = $('dvList'), m = $('devModal');
  m.classList.add('colorstep');
  m.querySelector('h2').textContent = 'الخطوة 1: لون ملابسك'; $('dvBack').hidden = true;
  $('dvSub').textContent = 'اختر لون الملابس التي تلبسها الآن، ليعرفك فريقك';
  $('dvSub').textContent = 'اختر لون أواعيك. إذا لونك مش موجود بالمربعات، صوّر أواعيك بالكاميرا 📸';
  const cam = document.createElement('button'); cam.type = 'button'; cam.className = 'btn primary dv-cam'; cam.textContent = '📸 صوّر أواعيك (الأدق)';
  cam.onclick = () => { m.hidden = true; shirtDone = () => { if (store.get('colorSet', false)) { cam.remove(); list.onclick = null; m.querySelector('h2').textContent = 'ما نوع جهازك؟'; then?.(); } else m.hidden = false; }; $('pickShirt').click(); };
  document.querySelector('.dv-cam')?.remove(); list.before(cam);
  list.innerHTML = `<button type="button" class="dv-opt dv-camtile" data-cam><span>📸</span><b>كاميرا</b><small>لونك مش موجود؟</small></button>` + SWATCHES.map(c => `<button type="button" class="dv-opt dv-sw" style="--c:${c}" data-c="${c}" aria-label="لون"></button>`).join('');
  list.onclick = e => { if (e.target.closest('[data-cam]')) return cam.onclick(); const c = e.target.closest('[data-c]')?.dataset.c; if (!c) return; sfx.click?.(); prefs.color = c; store.set('color', c); store.set('colorSet', true); renderSwatches(); list.onclick = null; document.querySelector('.dv-cam')?.remove(); m.querySelector('h2').textContent = 'ما نوع جهازك؟'; m.hidden = true; then?.(); };
  m.hidden = false;
}
function afterGate() {
  if (account && !skipVisit() && (!visit.color || !visit.face || !store.get('colorSet', false))) return setupSteps(afterGate);
  if (!account) showLogin();
  // إذا كان بنص غرفة وطلع: منرجّعه لنفس المكان لحاله
  else { const lr = store.get('lastRoom', null); if (lr && Date.now() - lr.t < 20 * 60000 && !qs) setTimeout(() => { toast('جارٍ إعادتك إلى غرفتك…'); $('rejoin').click(); }, 300); }
  // منحمّل نظام التصويب بالخلفية من هلق، عشان لما تفوت تلعب أو تتدرب تفتح فوراً
  const pre = () => { if (vis.ready) return; if (document.querySelector('.modal:not([hidden])') || document.hidden) return setTimeout(pre, 1500); initVision().catch(() => {}); };
  setTimeout(pre, 2000); // التصويب بيتحمّل بالخلفية بس لما ما في إشي ثاني تقيل عالشاشة
  if (isIOS && account && !store.get('permTip', false)) setTimeout(() => { if (!playing) openModal('permTip'); }, 1200);
}
$('optPerm').onclick = () => { $('setModal').hidden = true; openModal('permTip'); };
$('permTipOk').onclick = () => { store.set('permTip', true); $('permTip').hidden = true; };
function showLogin() { $('login').hidden = false; $('lgName').value = prefs.name || ''; setupGoogle(); }
$('lgGo').onclick = () => {
  const n = $('lgName').value.trim();
  if (!n) { toast('اكتب اسمك أولًا'); $('lgName').focus(); return; }
  claimName(n.slice(0, 16)).then(ok => { if (ok) setAccount({ kind: 'guest', id: token, name: n.slice(0, 16) }); else $('lgName').focus(); });
};
$('lgName').addEventListener('keydown', e => { if (e.key === 'Enter') $('lgGo').click(); });
$('logoutBtn').onclick = () => {
  if (!confirm('هل تريد تسجيل الخروج؟')) return;
  try { window.google?.accounts?.id?.disableAutoSelect(); } catch {}
  account = null; store.set('account', null); renderAcc(); showLogin();
};
// الدخول بجوجل: بيبين بس إذا صاحب اللعبة حط GOOGLE_CLIENT_ID بالسيرفر
let gReady = false;
function setupGoogle() {
  const id = cfg?.googleClientId; if (!id || gReady) return;
  gReady = true;
  const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true;
  sc.onload = () => {
    try {
      google.accounts.id.initialize({ client_id: id, callback: onGoogle, ux_mode: 'popup' });
      google.accounts.id.renderButton($('gBtn'), { theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', locale: 'ar', width: Math.min(360, innerWidth - 80) });
      $('gBox').hidden = false;
    } catch { gReady = false; }
  };
  sc.onerror = () => { gReady = false; };
  document.head.appendChild(sc);
}
async function onGoogle(resp) {
  try {
    const r = await fetch('/api/google', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ credential: resp.credential }) });
    const u = await r.json(); if (!r.ok) throw new Error(u.error);
    setAccount({ kind: 'google', id: 'g' + u.sub, name: (u.name || $('lgName').value.trim() || 'لاعب').slice(0, 16), pic: u.picture });
  } catch (e) { toast(e.message || 'تعذّر الدخول بحساب جوجل، حاول مرة أخرى'); }
}
renderAcc();
$('gate').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') openGate(); });

// ---------- الإعدادات ----------
function loadSettings() {
  $('optVol').value = prefs.vol; $('optTap').checked = prefs.tap; $('optLeft').checked = prefs.left; $('optAuto').checked = prefs.auto;
  $('optVib').checked = prefs.vib; $('optSkel').checked = prefs.skel; $('optRes').value = prefs.res;
  $('optMute').checked = prefs.mute; $('optQual').value = prefs.qual;
  for (const [id, k] of SOUND_OPTS) $(id).value = prefs[k];
  const s = camTrack?.getSettings?.();
  $('camInfo').textContent = s ? `الكاميرا الحالية: ${s.width}×${s.height} @ ${Math.round(s.frameRate || 0)}fps · زمن الفحص ${Math.round(vis.ms)}ms` : '';
}
function saveSettings() {
  const oldRes = prefs.res;
  prefs.vol = +$('optVol').value; prefs.tap = $('optTap').checked; prefs.left = $('optLeft').checked;
  prefs.vib = $('optVib').checked; prefs.skel = $('optSkel').checked; prefs.res = $('optRes').value; prefs.auto = $('optAuto').checked;
  const oldQual = prefs.qual; prefs.mute = $('optMute').checked; prefs.qual = $('optQual').value;
  for (const [id, k] of SOUND_OPTS) prefs[k] = +$(id).value;
  for (const k of ['tap', 'left', 'vib', 'skel', 'res', 'mute', 'qual', 'vw', 'vv', 'vf', 'vm', 'mic', 'walkie']) store.set(k, prefs[k]);
  store.set('auto2', prefs.auto);
  store.set('vol2', prefs.vol);
  applySound();
  if (oldQual !== prefs.qual) { const r = applyQuality(); if (r && r !== prefs.res) { prefs.res = r; store.set('res', r); $('optRes').value = r; } }
  renderHud();
  setVolume(prefs.vol); document.body.classList.remove('left');
  if (oldRes !== prefs.res && camStream) startCamera(true);
}
// أصوات منفصلة: الأسلحة، الأصوات، المؤثرات، الموسيقى + كتم + المايك واللاسلكي
const SOUND_OPTS = [['optVWeapons', 'vw'], ['optVVoices', 'vv'], ['optVFx', 'vf'], ['optVMusic', 'vm'], ['optMic', 'mic'], ['optWalkie', 'walkie']];
function applySound() {
  setVolume(prefs.vol); setMuted(prefs.mute);
  setBusVolume('weapons', prefs.vw * 1.8); // الطخ والقنبلة عاليين setBusVolume('voices', prefs.vv); setBusVolume('fx', prefs.vf); setBusVolume('music', prefs.vm);
  setMicGain(prefs.mic); setVoiceVolume(prefs.mute ? 0 : prefs.walkie);
}
applySound(); document.body.classList.remove('left');
$('optVol').addEventListener('input', e => { prefs.vol = +e.target.value; applySound(); });
$('optMute').addEventListener('change', e => { prefs.mute = e.target.checked; applySound(); });
for (const [id, k] of SOUND_OPTS) $(id).addEventListener('input', e => { prefs[k] = +e.target.value; applySound(); });

// ---------- الأذونات: كاميرا + مايك + موقع (لازمين للعب مع الناس) ----------
function permRow(id, st) { const li = $(id); li.className = st === true ? 'ok' : st === false ? 'no' : ''; li.querySelector('em').textContent = st === true ? 'مفعّل ✓' : st === false ? 'مرفوض' : '…'; }
async function checkPerms() {
  initAudio();
  const res = { cam: false, mic: false, loc: false };
  res.cam = await startCamera();
  permRow('pCam', res.cam);
  try { const m = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); setMicStream(m); res.mic = true; } catch {}
  permRow('pMic', res.mic);
  res.loc = await new Promise(r => {
    if (!navigator.geolocation) return r(false);
    navigator.geolocation.getCurrentPosition(p => { myPos = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }; r(true); }, () => r(false), { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 });
  });
  permRow('pLoc', res.loc);
  return res;
}
async function camGranted() {
  try { return (await navigator.permissions.query({ name: 'camera' })).state === 'granted'; } catch { return null; }
}
async function requirePerms() {
  if (requirePerms.ok) return true;
  // الأذونات انطلبت مرة وحدة بشاشة البداية: ما منرجع نسأل ولا نذكّر
  if (store.get('permsAsked', false)) { requirePerms.ok = true; return true; }
  // ما منرجع نسأل إذا الكاميرا مسموحة من قبل (بنسأل بس أول مرة)
  const g = await camGranted();
  if (g === true || (g === null && store.get('camOK', false))) { requirePerms.ok = true; return true; }
  for (const id of ['pCam', 'pMic', 'pLoc']) permRow(id, null);
  $('permHelp').textContent = 'اضغط "سماح"، ثم اضغط "سماح" مرة أخرى في رسالة الهاتف.';
  $('permRetry').textContent = 'سماح';
  openModal('permModal');
  for (;;) {
    // منستنى كبسة "سماح" (أو إلغاء)
    const go = await new Promise(res => {
      $('permRetry').onclick = () => res(true);
      const w = setInterval(() => { if ($('permModal').hidden) { clearInterval(w); res(false); } }, 300);
      $('permRetry').addEventListener('click', () => clearInterval(w), { once: true });
    });
    if (!go) return false;
    $('permRetry').disabled = true;
    const r = await checkPerms();
    $('permRetry').disabled = false;
    if (r.cam) {
      // الكاميرا بس لازمة. إذا رفض المايك أو الموقع، منكمّل بدونهم.
      $('permModal').hidden = true; requirePerms.ok = true; store.set('camOK', true);
      const off = [!r.mic && 'اللاسلكي', !r.loc && 'الخريطة'].filter(Boolean);
      if (off.length) toast(`كمّلنا بدون: ${off.join(' و')}`);
      if (!r.mic) setTimeout(() => toast(/iPhone|iPad|Macintosh/.test(navigator.userAgent) ? 'للاسلكي: اضغط aA بجانب الرابط ← إعدادات الموقع ← الميكروفون ← سماح' : 'للاسلكي: اضغط على القفل بجانب الرابط وفعّل الميكروفون'), 2800);
      return true;
    }
    $('permHelp').textContent = 'لا يمكنك اللعب بدون الكاميرا. اضغط "حاول مرة أخرى" ثم "سماح". إذا لم تظهر الرسالة، اضغط على القفل بجانب الرابط وفعّل الكاميرا.';
    $('permRetry').textContent = 'حاول مرة أخرى';
  }
}

// ---------- تجهيز: صوت + كاميرا + حساسات + نظام التصويب ----------
let camStream = null, camTrack = null, hwZoom = null;
const video = $('cam');
async function prepare() {
  initAudio();
  // iOS بدها إذن للبوصلة من ضغطة زر
  try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch {}
  startCompass();
  if (!(await startCamera())) { store.set('camOK', false); requirePerms.ok = false; toast('الكاميرا غير مسموحة. اسمح بها وحاول مرة أخرى'); return false; }
  // ما منوقّف اللاعب على شاشة تحميل: بيفوت فوراً، وشارة صغيرة فوق لحد ما يجهز التصويب
  if (!vis.ready) {
    const chip = $('aimLoad'); chip.hidden = false;
    initVision(p => { chip.querySelector('i').style.width = Math.round(p * 100) + '%'; })
      .then(() => { chip.hidden = true; })
      .catch(e => { console.error(e); chip.hidden = true; toast('تعذّر تشغيل نظام التصويب على هذا الجهاز'); });
  }
  startDetectLoop();
  return true;
}
// الآيفون: بالواجهة 'playback' (الأغنية بتطلع عالية حتى لو التلفون على الصامت)، وباللعب 'auto' عشان المايك يشتغل
function setSession(t) { try { if (navigator.audioSession && navigator.audioSession.type !== t) navigator.audioSession.type = t; } catch {} }
// حارس الكاميرا: إذا وقفت الصورة (خضرا/سودا/معلقة) وإحنا عم نلعب، منرجّع نفتحها لحالها
let camWatch = { t: 0, ct: -1, since: 0, busy: false };
setInterval(async () => {
  if (!playing || document.hidden || camWatch.busy || !$('game').classList.contains('on')) { camWatch.since = 0; return; }
  const tr = camStream?.getVideoTracks()[0], now = performance.now();
  const dead = !tr || tr.readyState === 'ended' || tr.muted || !video.srcObject;
  const frozen = video.currentTime === camWatch.ct; camWatch.ct = video.currentTime;
  if (dead || frozen) { if (!camWatch.since) camWatch.since = now; } else camWatch.since = 0;
  if (camWatch.since && now - camWatch.since > 2500) {
    camWatch.busy = true; camWatch.since = 0;
    try { if (!dead) releaseRearCam(); await startCamera(); } catch {} finally { camWatch.busy = false; }
  }
}, 1000);
async function startCamera(force) {
  const live = camStream && camStream.getVideoTracks().some(t => t.readyState === 'live' && !t.muted);
  if (live && !force) return true;
  if (live && force) {
    const h = Math.min(+prefs.res || 720, 1080);
    try { await camTrack.applyConstraints({ height: { ideal: h }, width: { ideal: Math.round(h * 16 / 9) } }); return true; } catch {}
  }
  setSession('auto');
  if (!navigator.mediaDevices?.getUserMedia) { toast('المتصفح لا يدعم الكاميرا. افتح الرابط في Chrome أو Safari'); return false; }
  camStream?.getTracks().forEach(t => t.stop());
  const apple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!(+prefs.res >= 240)) { prefs.res = devKind === 'phone' || veryWeak ? (veryWeak ? '480' : '720') : '1080'; store.set('res', prefs.res); } // كانت تطلع 0 → الآيفون يعطي كاميرا خضرا
  const maxH = Math.min(+prefs.res, apple ? 1080 : 2160, cfg?.game?.maxVideoHeight || 2160);
  const capH = devKind === 'phone' ? Math.min(maxH, 720) : maxH; // التلفون: 720 عشان ما يسخن // الآيباد/الآيفون بيعلّقوا على 4K
  // التلفون: الكاميرا الخلفية بس (exact). اللابتوب ما فيه كاميرا خلفية، فبيستعمل كاميرته.
  const phone = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
  const fm = phone ? { exact: 'environment' } : { ideal: 'environment' };
  const tries = [
    { facingMode: fm, height: { ideal: capH }, width: { ideal: Math.round(capH * 16 / 9) }, frameRate: { ideal: devKind === 'pc' ? 30 : 24, max: 30 } },
    { facingMode: fm, height: { ideal: Math.min(capH, 1080) }, frameRate: { ideal: 30, max: 30 } },
    { facingMode: fm },
    ...(phone ? [] : [true]),
  ];
  // الكاميرا والمايك بطلب واحد: التلفونات (خصوصاً الآيفون) بتوقف المايك إذا انطلب لحال والكاميرا شغالة
  const AUD = { echoCancellation: devKind === 'pc', noiseSuppression: true, autoGainControl: true, channelCount: 1 };
  for (const v of tries) {
    try { camStream = await navigator.mediaDevices.getUserMedia({ video: v, audio: AUD }); break; }
    catch (e) {
      try { camStream = await navigator.mediaDevices.getUserMedia({ video: v, audio: false }); break; } // المايك مرفوض: منكمّل بالكاميرا بس
      catch (e2) { if (e2.name === 'NotAllowedError') { toast('لا يمكنك اللعب بدون الكاميرا. اسمح بها من إعدادات المتصفح'); return false; } }
    }
  }
  if (camStream?.getAudioTracks().length) setMicStream(new MediaStream(camStream.getAudioTracks()));
  if (!camStream) { toast(phone ? 'ما قدرنا نفتح الكاميرا الخلفية' : 'ما قدرنا نفتح الكاميرا'); return false; }
  // تأكيد إضافي: إذا طلعت الكاميرا الأمامية على تلفون، منرفضها
  const fmGot = camStream.getVideoTracks()[0]?.getSettings?.().facingMode;
  if (phone && fmGot === 'user') { camStream.getTracks().forEach(t => t.stop()); camStream = null; toast('اللعبة تعمل بالكاميرا الخلفية فقط'); return false; }
  camTrack = camStream.getVideoTracks()[0];
  try { await camTrack.applyConstraints({ advanced: [{ focusMode: 'continuous' }, { exposureMode: 'continuous' }] }); } catch {}
  const caps = camTrack.getCapabilities?.() || {};
  hwZoom = caps.zoom ? { min: caps.zoom.min, max: caps.zoom.max } : null;
  hasTorch = !!caps.torch; torchOn = false; renderLight();
  video.srcObject = camStream;
  try { await video.play(); } catch {}
  return true;
}

// ---------- الفلاش: ضو التلفون، وإذا ما في ضو منفتّح الصورة ----------
let hasTorch = false, torchOn = false;
async function toggleLight() {
  torchOn = !torchOn;
  if (hasTorch) {
    try { await camTrack.applyConstraints({ advanced: [{ torch: torchOn }] }); }
    catch { hasTorch = false; }
  }
  if (!hasTorch) {
    // تفتيح للصورة وللفحص، ورفع التعريض إذا الكاميرا بتسمح
    video.style.filter = torchOn ? 'brightness(1.7) contrast(1.1)' : '';
    setBoost(torchOn);
    const c = camTrack?.getCapabilities?.() || {};
    if (c.exposureCompensation) try { await camTrack.applyConstraints({ advanced: [{ exposureCompensation: torchOn ? c.exposureCompensation.max : 0 }] }); } catch {}
  }
  renderLight(); vibrate(10);
  toast(torchOn ? (hasTorch ? 'الفلاش شغّال' : 'هذا الهاتف لا يدعم الفلاش، فزدنا إضاءة الصورة بدلًا منه') : 'الفلاش مطفي');
}
function renderLight() { const b = $('lightBtn'); if (!b) return; b.classList.toggle('on', torchOn); b.setAttribute('aria-pressed', torchOn); }
$('lightBtn').onclick = toggleLight;

// ---------- الوضع الخفيف: للتلفونات القديمة والآيباد، عشان اللعبة ما تعلّق ----------
const weakDevice = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 3;
function setLite(on) {
  document.body.classList.toggle('lite', on);
  setDetW(on || devKind !== 'pc' ? 384 : 512);
}
// الجودة: تلقائي حسب الجهاز (تلفون/آيباد/كمبيوتر) أو منخفضة/متوسطة/عالية
const devKind = /iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) || (/Android/.test(navigator.userAgent) && !/Mobile/.test(navigator.userAgent)) ? 'tablet'
  : /Mobi|iPhone|Android/.test(navigator.userAgent) ? 'phone' : 'pc';
document.body.dataset.dev = devKind;
if (store.get('perfAt', 0) && Date.now() - store.get('perfAt', 0) > 2 * 86400000) { store.set('perfLvl', 0); store.set('perfAt', 0); } // تخفيف تلقائي قديم: منجرّب من جديد
// الأجهزة القديمة (آيفون 11/XR وأقدم، والآيباد القديم): أخف إعدادات من أول مرة — كانت اللعبة تعلّق عليها
{ const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const sw = Math.min(screen.width, screen.height), sh = Math.max(screen.width, screen.height);
  const oldIos = ios && ((devKind !== 'tablet' && (devicePixelRatio || 1) < 3) || (devKind === 'tablet' && sh <= 1080));
  const oldAnd = !ios && devKind !== 'pc' && ((navigator.deviceMemory || 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 4);
  if ((oldIos || oldAnd) && !(store.get('perfLvl', 0) >= 2)) store.set('perfLvl', 2); }
// أجهزة ضعيفة كثير (آيباد 6/7، تلفونات قديمة): شاشة 1024×768 أو رام قليلة
const veryWeak = (devKind === 'tablet' && Math.max(screen.width, screen.height) <= 1024 && /iPad|Macintosh/.test(navigator.userAgent))
  || (navigator.deviceMemory || 4) <= 2 || (navigator.hardwareConcurrency || 4) <= 2;
if (!device || !device.auto) { try { device = autoTier(); store.set('device', device); prefs.qual = 'auto'; store.set('qual', 'auto'); store.set('res', null); prefs.res = null; device.fresh = true; } catch (e) { console.warn(e); } }
if (veryWeak && !store.get('res', null)) prefs.res = '480';
try { applySeason(veryWeak); } catch {} // زينة الموسم (على الأجهزة الضعيفة: بدون حركة)
function applyQuality(fromDevice) {
  const dt = typeof device !== 'undefined' && device?.tier;
  // perfLvl: الجهاز نفسه وقت اللعب (2 = علّق قبل → أخف شي). آيفون 11/XR وأقدم: خفيف من الأول
  const pl = store.get('perfLvl', 0) | 0;
  const vw = veryWeak || dt === 'vlow' || pl >= 2; // آيباد 6 وأمثاله: دايماً خفيف حتى لو اختار جهاز أقوى
  const q = prefs.qual === 'auto' ? (dt ? (dt === 'vlow' ? 'low' : dt) : weakDevice ? 'low' : 'med') : prefs.qual;
  document.body.dataset.q = q;
  document.body.classList.toggle('vweak', vw);
  setLite(q === 'low' || vw);
  setPreferCpu(veryWeak || dt === 'vlow'); // المعالج بدل كرت الشاشة بس للآيباد القديم كتير
  if (vw) { setDetW(224); setPoses(2); if (prefs.res !== '480') { prefs.res = '480'; store.set('res', '480'); } }
  if (q === 'high' && !vw) setDetW(devKind === 'pc' ? 640 : 384);
  // التلفونات: الكاميرا 720 بتكفي (1080 بتسخّن التلفون بدون فايدة)
  if (fromDevice) return vw ? '480' : q === 'low' || q === 'med' || devKind === 'phone' ? '720' : '1080';
  return prefs.qual === 'auto' ? null : vw ? '480' : q === 'low' ? '720' : q === 'med' ? '1080' : '1440';
}
{ const r0 = applyQuality(true); if (!(+prefs.res >= 240) && r0) { prefs.res = r0; store.set('res', r0); } }
// الآيباد: لما تلف الشاشة أو تطلع من الفل سكرين، أحياناً اللعبة بتضل نص/ربع الشاشة → منرجّع المقاس الصح
// الآيفون (التطبيق عالشاشة الرئيسية): أول ما يفتح بالعرض، innerHeight بيطلع أصغر من الشاشة (ناقص 59) وبيضل شريط فاضي تحت.
// 100vh بهاي الحالة صح دايماً، فمناخد الأكبر. بالمتصفح العادي 100vh أكبر من المبيّن، فبنضل على innerHeight.
const vhProbe = document.createElement('div'); vhProbe.style.cssText = 'position:absolute;top:0;left:0;width:0;height:100vh;visibility:hidden;pointer-events:none'; document.body.append(vhProbe);
function fixViewport() {
  let h = innerHeight;
  if (isApp()) { const v = vhProbe.offsetHeight; if (v > h && v - h < 140) h = v; }
  document.documentElement.style.setProperty('--app-h', h + 'px');
  document.documentElement.style.setProperty('--app-w', innerWidth + 'px');
  if (scrollX || scrollY) scrollTo(0, 0);
}
for (const ev of ['resize', 'orientationchange', 'pageshow', 'fullscreenchange', 'webkitfullscreenchange']) addEventListener(ev, () => { fixViewport(); setTimeout(fixViewport, 250); setTimeout(fixViewport, 800); });
visualViewport?.addEventListener('resize', fixViewport);
fixViewport(); for (const d of [100, 400, 1000, 2000, 4000]) setTimeout(fixViewport, d); // أول ما تفتح المقاس بيتغيّر لحاله بدون ما يخبّرنا
// إذا الفحص طلع بطيء وهو شغّال، منقلب للخفيف لحالنا ومننزّل دقة الكاميرا
// «حسب كل جهاز»: وقت اللعب منراقب سرعة الفحص وسلاسة الشاشة. إذا علّق منخفّف خطوة خطوة لحالنا، ومنحفظها للمرة الجاية
let perfBad = 0;
setInterval(() => {
  if (!detecting || !playing || document.hidden || prefs.qual !== 'auto') { perfBad = 0; return; }
  if (performance.now() - (enterGame.t || 0) < 12000) return; // أول ثواني (التحميل) ما منحكم
  const jank = fxJankAvg(), lvl = store.get('perfLvl', 0) | 0;
  const bad = vis.ms > 70 || jank > 50, awful = vis.ms > 120 || jank > 75;
  perfBad = bad ? perfBad + 1 : 0;
  if (perfBad < (awful ? 2 : 3)) return; // لازم يضل بطيء 8-12 ثانية ورا بعض (مش لحظة)
  perfBad = 0; store.set('perfAt', Date.now());
  if (lvl < 1) { store.set('perfLvl', 1); setLite(true); if (+prefs.res > 720) { prefs.res = '720'; store.set('res', '720'); if (camStream) startCamera(true); } return; }
  if (lvl < 2) { // لسا بيعلّق: أخف شي (كاميرا 480، فحص أصغر، وجه أقل)
    store.set('perfLvl', 2); applyQuality(); prefs.res = '480'; store.set('res', '480'); if (camStream) startCamera(true);
    toast('خففنا الجودة عشان اللعبة تمشي أسلس على جهازك ✓');
  }
}, 4000);
// قديش الشاشة عم تتأخر (معدّل الوقت بين كل رسمة والتانية)
let fxJ = [], fxPrev = 0;
function fxJankNote(t) { if (fxPrev) { fxJ.push(t - fxPrev); if (fxJ.length > 60) fxJ.shift(); } fxPrev = t; }
function fxJankAvg() { if (fxJ.length < 10) return 0; const a = [...fxJ].sort((x, y) => x - y); return a[Math.floor(a.length * 0.75)]; }

// ---------- حلقة الفحص ----------
let detecting = false, skip = 0, lastDet = 0;
function startDetectLoop() {
  if (detecting) return; detecting = true;
  const step = () => {
    if (!detecting) return;
    // إذا الجهاز بطيء منفحص كل لقطتين بدل كل لقطة
    // الأجهزة الضعيفة (متل آيباد 6): منفحص أقل عشان الكاميرا ما تعلّق
    const every = vis.ms > 120 ? 4 : vis.ms > 70 ? 3 : vis.ms > 40 ? 2 : 1;
    const ev2 = document.body.classList.contains('vweak') ? Math.max(3, every) : every;
    // حد أعلى لعدد الفحوصات بالثانية: التلفون ما بيحتاج أكثر من ~15 بالثانية، وهيك ما بيسخن وما بيخلص شحنه بسرعة
    const t = performance.now(), busyAim = held || adsOn || t - lastFire < 1500;
    const gap = document.body.classList.contains('vweak') ? (busyAim ? 120 : 200) : devKind === 'pc' ? 33 : (busyAim ? 70 : 170);
    if (skip++ % ev2 === 0 && t - lastDet >= gap) {
      lastDet = t;
      // بدون زوم: الفحص بيركّز على نص الشاشة (وين النيشان) بدقة أعلى، عشان الناس البعاد ينطخوا (نفس الحِمل عالتلفون)
      try { detect(video, me.weapon === 'knife' || nadeBusy || nadeAim || nadeFly || nadeBoomFx ? cropZoom : Math.max(cropZoom, FAR_CROP)); } catch (e) { console.warn(e); } // القنبلة والسكين: الشاشة كلها
    }
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(step); else requestAnimationFrame(step);
  };
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(step); else requestAnimationFrame(step);
}

// ---------- الردهة ----------
// عدّاد الجاهزية: دقيقة، وبآخر 10 ثواني صفارة إنذار
let readyDeadline = 0, readyTimer = null, readyBeep = 0;
function readyTick() {
  clearTimeout(readyTimer);
  const el = $('readyTime'); if (!el) return;
  const mine = room?.players.find(p => p.id === meId);
  if (!readyDeadline || !room || room.phase !== 'lobby' || !$('lobby').classList.contains('on')) { el.hidden = true; return; }
  const left = Math.max(0, Math.ceil((readyDeadline - Date.now()) / 1000));
  el.hidden = false; el.textContent = `⏱ ${left} ثانية حتى يضغط الجميع «جاهز»`;
  el.classList.toggle('hot', left <= 10);
  if (left <= 10 && left > 0 && mine && !mine.ready && left !== readyBeep) { readyBeep = left; sfx.alarm?.(); vibrate(120); if (left === 10) toast('اضغط «جاهز»، وإلا ستخرج من الغرفة'); }
  if (left > 0) readyTimer = setTimeout(readyTick, 250);
}
const lobbyHint = { dupKey: '' };
function renderLobby() {
  if (!room || practice) return;
  $('roomCode').textContent = room.code;
  const host = room.host === meId;
  const mine = room.players.find(p => p.id === meId);
  $('modes').classList.toggle('locked', !host);
  const note = document.querySelector('.lb-note');
  if (note) {
    const modeRule = room.mode === 'duel' ? 'أول إصابة قاتلة تنهي الجولة' : 'تنتهي الجولة بانتهاء الوقت، ومن يُقتل يعود بعد 10 ثوانٍ';
    void modeRule; note.innerHTML = `<b class="lb-rt">عشان اللعبة تزبط معك لازم:</b><span class="lb-ic"><svg viewBox='0 0 62 32'><path transform='translate(0 0)' fill='#ff3b2a' d='M7 4l5-3h6l5 3 6 5-4 5-3-2v17H9V12l-3 2-4-5z'/><path transform='translate(30 0)' fill='#2fb3ff' d='M7 4l5-3h6l5 3 6 5-4 5-3-2v17H9V12l-3 2-4-5z'/></svg>كل واحد لون</span><span class="lb-ic"><svg viewBox='0 0 40 40'><g stroke='#ffd23d' stroke-width='3' stroke-linecap='round'><path d='M20 2v4M6 8l3 3M34 8l-3 3M2 20h4M38 20h-4'/></g><path fill='#ffd23d' d='M20 9a10 10 0 0 0-6 18v4h12v-4a10 10 0 0 0-6-18z'/><rect x='15' y='33' width='10' height='4' rx='2' fill='#c9cfd4'/></svg>مكان فيه ضو</span><span class="lb-ic"><svg viewBox='0 0 48 40'><path fill='#5be38a' d='M0 36h48v4H0z'/><g fill='#fff'><circle cx='24' cy='9' r='5'/><path d='M18 18a6 6 0 0 1 12 0v8h-3v10h-6V26h-3z'/></g><g fill='none' stroke='#5be38a' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'><path d='M4 20h9M8 16l-4 4 4 4M44 20h-9M40 16l4 4-4 4'/></g></svg>مكان واسع</span>`;
  }
  const mkey = room.mode === 'teams' ? ({ 2: 'teams2', 4: 'teams4' }[room.teamSize] || 'teams') : room.mode;
  for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.mode === mkey);
  const cap = room.mode === 'teams' ? (room.teamSize || 10) : 10;
  const skinName = id => SKINS.find(k => k.id === id)?.name || '';
  const row = p => {
    const isLead = room.mode === 'teams' && room.leaders?.[p.team] === p.id && room.players.filter(q => q.team === p.team).length > 1;
    const canLead = false;
    const team = '';
    return `<li><span class="sw" style="background:${esc(p.color)}"></span><span class="nm">${isLead ? '<span class="crown">♛ </span>' : ''}${esc(p.name)}${p.id === meId ? ' (أنت)' : ''} <small class="lvl">Lv ${p.lvl || 0}</small></span>${team}${canLead ? `<button class="tg" data-lead="${esc(p.id)}" type="button">خلّيه قائد</button>` : ''}${p.id === room.host ? '<span class="tg">المضيف</span>' : ''}${p.id === room.host && !p.offline ? '' : `<span class="tg ${p.ready ? 'rd' : ''}">${p.offline ? 'منقطع' : p.ready ? 'جاهز' : 'غير جاهز'}</span>`}</li>`;
  };
  if (room.mode === 'teams') {
    const t = [0, 1].map(k => room.players.filter(p => p.team === k));
    const join = k => mine && mine.team !== k && t[k].length < cap ? ` <button class="tg t${k}" data-join="${k}" type="button">انضم ${k ? 'للأزرق' : 'للأحمر'}</button>` : '';
    $('plist').innerHTML = `<li class="teamhead">${t[0].length} ضد ${t[1].length}</li><li class="teamhead" style="color:#ff8a73">الفريق الأحمر (${t[0].length}/${cap})${join(0)}</li>` + t[0].map(row).join('') +
      `<li class="teamhead" style="color:var(--ally)">الفريق الأزرق (${t[1].length}/${cap})${join(1)}</li>` + t[1].map(row).join('');
  } else $('plist').innerHTML = room.players.map(row).join('');
  // التصويت على القائد: مربعات بأسماء زملاءك (بدون اسمك)
  const mates = room.mode === 'teams' && mine ? room.players.filter(p => p.team === mine.team) : []; // كل أسامي الفريق (وإنت معهم)
  $('voteBox').hidden = room.mode !== 'teams' || mates.length < 2;   // لحالك بالفريق (أو واحد ضد واحد): ما في قائد
  if (room.mode === 'teams' && mates.length) {
    const votesFor = id => room.players.filter(p => p.team === mine?.team && p.vote === id).length;
    $('voteList').innerHTML = mates.length
      ? mates.map(p => `<button type="button" data-vote="${esc(p.id)}" aria-pressed="${mine.vote === p.id}"><span>${room.leaders?.[mine.team] === p.id ? '♛ ' : ''}${esc(p.name)}${p.id === meId ? ' (أنت)' : ''}</span><b class="vcount">${votesFor(p.id)}</b><small>${votesFor(p.id) === 1 ? 'صوت' : 'أصوات'}</small></button>`).join('')
      : '<p class="fine">أنت وحدك في الفريق، فأنت القائد.</p>';
    const myLead = room.leaders?.[mine?.team];
    $('voteHint').textContent = !mates.length ? '' : mine.vote ? `القائد الآن: ${room.players.find(p => p.id === myLead)?.name || '-'}` : 'لازم تختار قبل ما تبلش الجولة.';
  }
  $('readyBtn').textContent = mine?.ready ? 'غير جاهز' : 'جاهز';
  $('startBtn').hidden = !host;
  $('readyBtn').hidden = host; // صاحب الغرفة بس بيكبس «ابدأ»
  const chips = (el, list, cur, lbl) => { el.innerHTML = list.map(v => `<button type="button" data-v="${v}" aria-pressed="${v === cur}" ${host ? '' : 'disabled'}>${lbl(v)}</button>`).join(''); };
  chips($('rounds'), [1, 3, 5, 7, 9].includes(room.rounds || 1) && ![7, 9].includes(room.rounds) ? [1, 3, 5] : [1, 3, 5, room.rounds], room.rounds || 1, v => v);
  // لما حدا يموت: يرجع بعد 5 ثواني، أو يطلع من الجولة ويتفرج على فريقه (مش للـ 1 ضد 1 والزومبي)
  $('deathRow').hidden = room.mode === 'duel' || room.mode === 'zombie';
  chips($('deathSel'), ['respawn', 'out'], room.death || 'respawn', v => v === 'respawn' ? '🔄 بيرجع يلعب بعد 5 ثواني' : '👁 بيطلع ويتفرّج لآخر الجولة');
  chips($('duration'), [...new Set([5, 10, 20, 30, 60, room.minutes || 10])].sort((a, b) => a - b), room.minutes || 10, v => v < 60 ? v + 'د' : v === 60 ? 'ساعة' : v === 90 ? 'ساعة ونص' : 'ساعتين');
  { const n = room.rounds || 1, m = room.minutes || 10, per = Math.max(30, Math.round(m * 60 / n)), pm = Math.floor(per / 60), ps = per % 60;
    const each = lang === 'en' ? `${pm ? pm + ' min' : ''}${ps ? ' ' + ps + ' s' : ''}`.trim() : `${pm ? pm + ' دقيقة' : ''}${pm && ps ? ' و' : ''}${ps ? ps + ' ثانية' : ''}`;
    const tot = m < 60 ? (lang === 'en' ? m + ' min' : m + ' دقيقة') : m === 60 ? (lang === 'en' ? '1 hour' : 'ساعة') : m === 90 ? (lang === 'en' ? '1.5 hours' : 'ساعة ونص') : (lang === 'en' ? '2 hours' : 'ساعتين');
    $('durTotal').textContent = lang === 'en' ? `⏱ ${tot} · ${n} round${n === 1 ? '' : 's'}` : `⏱ ${tot} · ${n} ${n === 1 ? 'جولة' : n === 2 ? 'جولتين' : 'جولات'}${n > 1 ? ' (كل جولة ' + each + ')' : ''}`; }
  if (document.activeElement !== $('lobbyName')) $('lobbyName').value = mine?.name || prefs.name;
  const notReady = room.players.filter(p => !p.ready && !p.offline && p.id !== room.host);
  $('startBtn').disabled = room.players.length < 2 || notReady.length > 0;
  readyDeadline = room.readyAt ? Date.now() + (room.readyAt - room.now) : 0; readyTick();
  // نفس لون الملابس عند لاعبين: اللعبة ما بتقدر تفرّق بينهم، فمننبّه قبل البداية
  { const seen = new Map(), dup = [];
    for (const p of room.players) { const k = String(p.color || '').toLowerCase(); if (!k) continue; if (seen.has(k)) dup.push(`${seen.get(k)} و${p.name}`); else seen.set(k, p.name); }
    const key = dup.join('|');
    if (dup.length && key !== lobbyHint.dupKey) toast(`⚠ نفس اللون: ${dup[0]} — يجب أن يلبس كل لاعب لونًا مختلفًا`);
    lobbyHint.dupKey = key; }
  $('lobbyHint').textContent = room.players.length < 2 ? 'ناطرين لاعب ثاني… شارك الرمز.'
    : notReady.length ? `بانتظار «جاهز» من: ${notReady.map(p => p.name).join('، ')}`
    : host ? 'الجميع جاهز ✓ اضغط «ابدأ».' : 'الكل جاهز ✓ ناطرين المضيف يبدأ.';
  // تنبيه إذا في لونين متقاربين
  const close = [];
  for (let i = 0; i < room.players.length; i++) for (let j = i + 1; j < room.players.length; j++) {
    const a = room.players[i], b = room.players[j];
    if (teamish() && a.team === b.team) continue;
    const rgb = [1, 3, 5].map(k => parseInt(a.color.slice(k, k + 2), 16));
    if (colorDist(rgb, b.color) < 25) close.push(`${a.name} و ${b.name}`);
  }
  if (close.length) $('lobbyHint').textContent = `ألوان متقاربة: ${close.join('، ')} — غيّروا لون الملابس لتميّزكم اللعبة.`;
}
$('modes').addEventListener('click', e => { const m = e.target.closest('[data-mode]')?.dataset.mode; if (m && room?.host === meId) send('mode', m); });
$('voteList').addEventListener('click', e => { const v = e.target.closest('[data-vote]'); if (v) send('vote', v.dataset.vote); });
$('plist').addEventListener('click', e => { const j = e.target.closest('[data-join]'); if (j) send('profile', { team: +j.dataset.join }); });
$('duration').addEventListener('click', e => { const v = e.target.closest('[data-v]'); if (v && room?.host === meId) send('duration', +v.dataset.v); });
$('deathSel').addEventListener('click', e => { const v = e.target.closest('[data-v]'); if (v && room?.host === meId) send('death', v.dataset.v); });
$('rounds').addEventListener('click', e => { const v = e.target.closest('[data-v]'); if (v && room?.host === meId) send('rounds', +v.dataset.v); });
$('lobbyName').addEventListener('change', async e => { const n = e.target.value.trim(); if (!n) return; if (!(await claimName(n))) { e.target.value = goodName; return; } prefs.name = n; store.set('name', n); $('name').value = n; send('profile', { name: n }); });
$('readyBtn').onclick = () => { const mine = room?.players.find(p => p.id === meId); send('profile', { ready: !mine?.ready }); goFull(); };
$('startBtn').onclick = () => { goFull(); send('start'); };
$('leaveLobby').onclick = () => { send('leave'); goHome(); };
// مشاركة: بتفتح قائمة التطبيقات اللي عنده (واتساب، انستغرام، رسائل…)
const inviteUrl = () => location.origin + '/?room=' + roomCode;
async function copyInvite() {
  try { await navigator.clipboard.writeText(inviteUrl()); toast('تم نسخ الرابط ✓'); }
  catch { const t = document.createElement('textarea'); t.value = inviteUrl(); document.body.append(t); t.select(); try { document.execCommand('copy'); toast('تم نسخ الرابط ✓'); } catch { toast(inviteUrl()); } t.remove(); }
}
$('shareBtn').onclick = async () => {
  if (navigator.share) {
    try { await navigator.share({ title: 'طخطخة', text: `العب معي طخطخة 🎯🔫 رمز الغرفة: ${roomCode}`, url: inviteUrl() }); }
    catch (e) { if (e?.name !== 'AbortError') copyInvite(); }
  } else copyInvite();
};
// ---------- رسائل سريعة للفريق ----------
const QC = ['هيا! 🔥', 'ساعدوني! 🆘', 'العدو هنا! 👀', 'استنوني ✋', 'تمام 👍', 'ارجعوا! ↩', 'غطّوني 🛡', 'أنا جاي 🏃'];
$('qcMenu').innerHTML = `<form id="qtForm" class="qt"><input id="qtIn" maxlength="60" placeholder="اكتب رسالة لفريقك…" autocomplete="off" enterkeyhint="send"><button type="submit" aria-label="إرسال">➤</button></form>` + QC.map((t, i) => `<button type="button" data-i="${i}">${t}</button>`).join('');
$('qtForm').onsubmit = e => {
  e.preventDefault(); const t = $('qtIn').value.trim().slice(0, 60); if (!t) return;
  $('qtIn').value = ''; $('qtIn').blur(); $('qcMenu').hidden = true;
  if (practice) return toast(t);
  socket.emit('qt', t); toast(teamish() ? 'أُرسلت لفريقك' : 'أُرسلت');
};
socket.on('qt', ({ from, t }) => { sfx.click?.(); vibrate(40); qcBubble(`${nameOf(from)}: ${t}`); });
// كبسة برا قائمة الرسائل بتسكّرها
document.addEventListener('pointerdown', e => { const m = $('qcMenu'); if (!m.hidden && !m.contains(e.target) && !$('qcBtn').contains(e.target)) m.hidden = true; }, true);
$('qcBtn').onclick = () => { $('qcMenu').hidden = !$('qcMenu').hidden; sfx.click?.(); };
$('qcMenu').onclick = e => { if (e.target.closest('#qtForm')) return; const i = +e.target.closest('[data-i]')?.dataset.i; if (Number.isNaN(i)) return; $('qcMenu').hidden = true; if (practice) return toast(QC[i]); socket.emit('qc', i); toast('أُرسلت: ' + QC[i]); };
socket.on('qc', ({ from, i }) => { if (!QC[i]) return; sfx.click?.(); vibrate(40); qcBubble(`${nameOf(from)}: ${QC[i]}`); });
// رسائل الفريق: صغيرة تحت بالنص فوق الأسلحة، عشان ما تغطي على اللي قدامك (آخر رسالتين بس)
function qcBubble(t) {
  let f = $('qcFeed'); if (!f) { f = document.createElement('div'); f.id = 'qcFeed'; $('game').append(f); }
  const d = document.createElement('div'); d.className = 'qcB'; d.textContent = t; f.append(d);
  while (f.children.length > 2) f.firstChild.remove();
  setTimeout(() => d.remove(), 3500);
}
// زومبي: حدا انعدى
socket.on('infected', ({ id, by }) => {
  if (id === meId) { announce('🧟 صرت زومبي!', 'big over'); toast('أصبحت زومبي: اصطد البشر'); vibrate([200, 100, 200]); }
  else qcBubble(`🧟 ${nameOf(id)} صار زومبي`);
});
// ---------- أبطال اليوم بالصفحة الرئيسية ----------
async function loadTop() {
  try {
    const t = await (await fetch('/api/top')).json(); $('topBox').hidden = !t.length;
    $('topList').innerHTML = t.slice(0, 5).map(e => `<li><i style="background:${esc(e.color)}"></i><b>${esc(e.name)}</b><small>Lv ${e.lvl || 0}</small><span>${e.kills} قتلة</span></li>`).join('');
  } catch {}
}
loadTop(); setInterval(() => { if ($('home').classList.contains('on')) loadTop(); }, 60000);
$('copyLink').onclick = copyInvite;
// لما يطلع من اللعب: منطفّي الكاميرا والمايك والفحص (بيوفر بطارية وما بيضل الضو الأخضر شغال)
// بين المباريات: منوقف الفحص بس، والكاميرا والمايك بيضلّوا مفتوحين عشان سفاري ما يرجع يسأل
function pauseCamera() {
  detecting = false;
  try { if (torchOn) camTrack?.applyConstraints({ advanced: [{ torch: false }] }); } catch {}
  torchOn = false;
}
function stopCamera() {
  detecting = false;
  try { if (torchOn) camTrack?.applyConstraints({ advanced: [{ torch: false }] }); } catch {}
  camStream?.getTracks().forEach(t => t.stop()); camStream = null; camTrack = null; torchOn = false;
  try { video.srcObject = null; } catch {}
  setSession('playback');
}
addEventListener('pagehide', stopCamera);
// برا اللعب: الكاميرا والمايك بينطفوا بعد 40 ثانية (كانوا يضلّوا شغالين بالرئيسية = سخونة وشحن)
{ let idle = 0; setInterval(() => {
  const busyCam = !$('shirtModal').hidden || !$('faceModal').hidden || recording?.();
  if (!camStream || playing || roomCode || busyCam) { idle = 0; return; } // بالغرفة: الكاميرا بتضل جاهزة عشان أول ما تبلّش الجولة تكون شغّالة (مش سودا)
  if ((idle += 5) >= 40) { idle = 0; stopCamera(); }
}, 5000); }
// التطبيق راح عالخلفية (قفلت الشاشة أو طلعت): منطفي الكاميرا بعد 20 ثانية إذا مش عم تلعب
{ let hT = 0; document.addEventListener('visibilitychange', () => { clearTimeout(hT); if (document.hidden) hT = setTimeout(() => { if (document.hidden && !playing) stopCamera(); }, 20000); }); }
// إذا طفى الشاشة: لما يرجع منرجّعه لنفس الغرفة
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  const away = hiddenAt ? Date.now() - hiddenAt : 0; hiddenAt = 0;
  // طفى الشاشة أو طلع شوي: منرجّعه لنفس الغرفة واللعبة (مش عالقائمة)
  if (away > 3000 && roomCode && !practice) { rejoinRoom(); if (away > 25000) toast('رجعناك للعبة ✓'); }
});
function goHome() {
 stopWinSong();  store.set('lastRoom', null); renderRejoin(); pauseCamera();
  playing = false; practice = false; roomCode = null; room = null; zoomOff();
  history.replaceState(null, '', '/');
  releaseWake();
  show('home'); loadTop();
}
// إذا الرابط مفتوح من جوّا إنستغرام/فيسبوك/تيك توك: الشاشة غالباً ما بتلف، فبنقله يفتحه بكروم أو سفاري
// جوّا إنستغرام/فيسبوك/تيك توك/سناب: التطبيق بيقفل الشاشة على الطول وما بتلف.
// الحل: زر بيفتح اللعبة بسفاري (آيفون) أو كروم (أندرويد) مباشرة، أو بيكمّل هون واللعبة بتشتغل بالطول.
const inApp = /Instagram|FBAN|FBAV|FB_IAB|FBIOS|TikTok|musical_ly|Bytedance|Snapchat|Line\/|Twitter|LinkedInApp|GSA\//i.test(navigator.userAgent);
if (inApp) {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent), path = location.host + location.pathname + location.search;
  document.body.classList.add('inapp');
  $('rotHint').innerHTML = 'أنت تفتح اللعبة من داخل تطبيق (مثل إنستغرام)، وهنا لا تدور الشاشة.<br>اضغط الزر لتفتح في ' + (ios ? 'سفاري' : 'كروم') + '، أو من <b>⋯</b> في الأعلى اختر <b>فتح في المتصفح</b>.';
  $('inappBtns').hidden = false; $('openExt').textContent = ios ? '🧭 انتقل إلى سفاري' : '🌐 انتقل إلى كروم';
  // رابط حقيقي (مش من الكود) عشان إنستغرام يسمح فيه؛ إذا ما فتح خلال ثانية: منسخ الرابط ومنبين سهم على ⋯
  $('openExt').href = ios ? 'x-safari-https://' + path : 'intent://' + path + '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(location.href) + ';end';
  $('openExt').addEventListener('click', () => {
    try { navigator.clipboard?.writeText(location.href); } catch {}
    setTimeout(() => { if (!document.hidden) $('extGuide').hidden = false; }, 1200);
  });
  $('egClose').onclick = () => { $('extGuide').hidden = true; };
  $('inappBar').hidden = false; $('openExt2').href = $('openExt').href; $('openExt2').textContent = ios ? 'انتقل إلى سفاري' : 'انتقل إلى كروم';
  $('openExt2').addEventListener('click', () => { try { navigator.clipboard?.writeText(location.href); } catch {} setTimeout(() => { if (!document.hidden) $('extGuide').hidden = false; }, 1200); });
  $('playPortrait').onclick = () => { document.body.classList.add('portraitOK'); sessionStorage.setItem('portraitOK', '1'); };
  if (sessionStorage.getItem('portraitOK')) document.body.classList.add('portraitOK');
}
// شاشة كاملة، وبنقفل التلفون على العرض (متل الفيلم) لو المتصفح بيسمح
// شاشة كاملة + قفل بالعرض. بترجع وعد بيخلص لما الشاشة تخلص تكبر (أو بعد 700ms)،
// عشان ما نشغّل الكاميرا والتصويب بنص حركة التكبير (هاد اللي كان يخلي الشاشة تبين نصها وتعلق)
function goFull(lockIt = true) {
  // أندرويد: أول ما يفوت يلعب الشاشة بتلف لحالها بالعرض (متل ألعاب التلفون). القوائم والسكان بالطول عادي
  const lock = () => { try { if (lockIt) screen.orientation?.lock?.('landscape').catch(() => {}); else screen.orientation?.unlock?.(); } catch {} };
  const el = document.documentElement;
  if (document.fullscreenElement || document.webkitFullscreenElement) { lock(); return Promise.resolve(); }
  return new Promise(res => {
    let done = false; const fin = () => { if (done) return; done = true; lock(); setTimeout(() => { relayout(); res(); }, 120); };
    document.addEventListener('fullscreenchange', fin, { once: true });
    document.addEventListener('webkitfullscreenchange', fin, { once: true });
    setTimeout(fin, 700);
    try {
      const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen?.();
      if (p?.catch) p.catch(fin); else if (!el.requestFullscreen && !el.webkitRequestFullscreen) fin();
    } catch { fin(); }
  });
}

// ---------- الدخول للعب ----------
function enterGame(title) {
  enterGame.t = performance.now();
  setTimeout(() => { if (playing) loadRL(me.weapon || loadRL.wait); }, 2500); // صور التعبئة بعد ما اللعبة تشتغل وتستقر
  refillMags();
  playing = true; streak = 0; marks.clear(); if (!room || (room.round || 1) <= 1) { bestStreak = 0; matchXp = 0; } nextRoundAt = 0; lastBeep = -1; warned = {};
  $('feed').innerHTML = '';
  $('stage').appendChild(video);
  // الكاميرا لازم تكون شغّالة من أول لحظة (كانت تطلع سودا كم ثانية): إذا انطفت منرجّع نشغّلها فورًا
  { const live = camStream && camStream.getVideoTracks().some(t => t.readyState === 'live');
    if (!live) startCamera().then(() => { video.play().catch(() => {}); if (!detecting) startDetectLoop(); }).catch(() => {});
    else video.play().catch(() => {}); }
  show('game'); relayout(); goFull(); // بتلف لحالها بالعرض (أندرويد). الآيفون: «أدر الهاتف بالعرض»
  if (!store.get('coachDone', false)) setTimeout(startCoach, 900);
  if (room?.mode === 'teams' && !practice) {
    const mt = myTeam(), mates = room.players.filter(p => p.team === mt && p.id !== meId).map(p => p.name);
    setTimeout(() => toast(`أنت بالفريق ${mt ? 'الأزرق' : 'الأحمر'}${mates.length ? ' — معك: ' + mates.join('، ') : ''}`), 1200);
  }
  $('dead').hidden = true; $('pause').hidden = true; $('end').classList.remove('on');
  buildWeapons(); setGun(me.weapon || 'pistol', true); renderHud(); renderScore(); renderComms();
  if (title !== null) { if (practice) { sfx.start(); announce('تدريب'); } else announce(title); }
  document.body.classList.toggle('dead', !me.alive && !practice);
  if (!me.alive && !practice) { $('dead').hidden = false; $('deadBy').textContent = 'دخلت والجولة شغالة'; renderSpec(); }
  requestWake(); if (!practice) startGeo();
  resizeFx();
}

// ---------- الأسلحة ----------
function enabledWeapons() { return cfg ? Object.entries(cfg.weapons).filter(([, w]) => w.enabled) : []; }
function buildWeapons() {
  if (!cfg) return;
  // مربعات صغيرة تحت، كل واحد عليه شكل السلاح
  $('weapons').innerHTML = enabledWeapons().map(([id, w]) => `<button type="button" data-w="${id}" aria-pressed="${id === me.weapon}" aria-label="${esc(w.name)}"><svg viewBox="${id === 'knife' ? '0 0 300 160' : fitBox(GUNS_SVG[id] || GUNS_SVG.pistol)}">${GUNS_SVG[id] || GUNS_SVG.pistol}</svg><span>${esc(w.name.split(' ')[0])}</span></button>`).join('');
  const ns = $('nade').querySelector('svg'); if (ns && !ns.dataset.fit) { ns.dataset.fit = 1; ns.setAttribute('viewBox', fitBox(ns.innerHTML, ns.getAttribute('viewBox'))); }
}
// أيقونات الأسلحة تعبّي مربعها لآخره (متل السكين): منقيس حدود الرسمة ومنقصّ الفاضي حواليها
const fitCache = {};
function fitBox(inner, vb0 = '0 0 300 160') {
  if (fitCache[inner]) return fitCache[inner];
  try {
    const NS = 'http://www.w3.org/2000/svg', sv = document.createElementNS(NS, 'svg');
    sv.setAttribute('viewBox', vb0); sv.style.cssText = 'position:fixed;left:-9999px;top:0;width:300px;height:160px;visibility:hidden';
    sv.innerHTML = inner; document.body.appendChild(sv);
    const b = sv.getBBox(); sv.remove();
    if (!b.width || !b.height) return vb0;
    // نفس نسبة المربع (300:160) عشان ما تتمطّ، وهامش صغير
    const R = 300 / 160, pad = 4; let w = b.width + pad * 2, h = b.height + pad * 2;
    if (w / h < R) w = h * R; else h = w / R;
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    return (fitCache[inner] = `${(cx - w / 2).toFixed(1)} ${(cy - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
  } catch { return vb0; }
}
$('weapons').addEventListener('click', e => { const id = e.target.closest('[data-w]')?.dataset.w; if (id && id !== me.weapon) setGun(id); });
// مكان فوهة كل سلاح بالصورة (نسبة من العرض والطول) عشان ضو الطلقة يطلع منها
// كل الأسلحة متل القناصة: السلاح ظاهر بالجنب، ولما تقرّب بتطلع العدسة
const GUN_IMG = { pistol: { mx: .523, my: .56 }, rifle: { mx: .483, my: .65 }, smg: { mx: .511, my: .643 }, shotgun: { mx: .474, my: .576 }, sniper: { mx: .468, my: .579 }, knife: { mx: .3, my: .1 } };
// نحمّل الصور من البداية عشان ما يصير تأخير لما يبدّل
// لما تصوّب (غير القناصة): بيرجع شكل التصويب القديم (السلاح من ورا بالإيدين مع العدسة الصغيرة)
const GUN_ADS = { pistol: '/img/fp/pistol-sight.svg', rifle: '/img/fp/rifle-sight.svg', smg: '/img/fp/smg-sight.svg', shotgun: '/img/fp/shotgun-sight.svg' };
for (const k of Object.keys(GUN_IMG)) { const im = new Image(); im.src = GUN_IMG[k].src || `/img/fp/${k}.webp`; }
for (const k of Object.keys(GUN_ADS)) { const im = new Image(); im.src = GUN_ADS[k]; }
// الزوم الجديد: السلاح من ورا (3D) والنيشان بنص الشاشة، والقناصة العدسة بتبين جوّاها الصورة مكبّرة
const ADS3D = { pistol: 1, smg: 1, rifle: 1, shotgun: 1, sniper: 1 };
// منخلّيها محفوظة ومفكوكة جاهزة، عشان ما يختفي السلاح لحظة لما تتبدّل صورته
const ADS_KEEP = [...Object.keys(ADS3D).flatMap(k => [`${k}-ads`, `${k}-mid`]), 'pistol-adsc'].map(n => { const im = new Image(); im.src = `/img/fp/${n}.webp`; im.decode?.().catch(() => {}); return im; });
function gunLook(ads) {
  const id = me.weapon, rear = ads && GUN_ADS[id];
  const gi = $('gunImg'), m = rear ? { mx: .5, my: .3 } : (GUN_IMG[id] || GUN_IMG.pistol);
  const src = rear || `/img/fp/${GUN_IMG[id] ? id : 'pistol'}.webp`;
  if (!gi.src.endsWith(src)) gi.src = src;
  $('viewmodel').style.setProperty('--mx', m.mx * 100 + '%'); $('viewmodel').style.setProperty('--my', m.my * 100 + '%');
  document.body.dataset.gun = id === 'knife' ? 'knife' : rear ? id : 'sniper';
  document.body.dataset.w = id;
}
initViewmodel($('viewmodel')); vmStart();
function setGun(id, silent) {
  if (!cfg?.weapons[id]) id = enabledWeapons()[0]?.[0] || 'pistol';
  me.weapon = id; zoomOff();
  if (!silent) { send('weapon', id); sfx.swap(); }
  $('gunSvg').innerHTML = FP[id] || FP.pistol;
  // صور الأسلحة الحقيقية بالإيدين (وإذا ما تحملت الصورة منرجع للرسمة)
  const gi = $('gunImg'), m = GUN_IMG[id] || GUN_IMG.pistol;
  gi.onload = () => document.body.classList.add('fpimg');
  gi.onerror = () => document.body.classList.remove('fpimg');
  void m; gunLook(false); // عادي: كل الأسلحة بالجنب متل القناصة
  document.body.dataset.weapon = id; document.body.classList.toggle('g3', G3.has(id)); vmSetGun(id); rlStop(); loadRL(id);
  for (const b of $('weapons').children) b.setAttribute('aria-pressed', b.dataset.w === id);
  renderHud();
}
const W = () => cfg.weapons[me.weapon];

// ---------- الإطلاق ----------
let lastFire = 0, held = false, autoT = null, bloom = 0;
function canShoot() { return playing && me.alive && $('pause').hidden && Date.now() >= goAtLocal; }
function fireOnce() {
  if (!canShoot()) return false;
  const w = W(), t = performance.now();
  if (t - lastFire < w.fireIntervalMs) return false;
  if (Date.now() < me.reloadUntil) return false;
  if (!w.melee && (me.ammo[me.weapon] ?? 0) <= 0) { sfx.empty(); vibrate(10); renderHud(); return false; }
  lastFire = t;
  if (!w.melee && !cfg.game.infiniteAmmo) me.ammo[me.weapon]--;
  sfx.shot(me.weapon);
  kick(w); vmFire();
  // نقاط الإصابة: الطلقة مع انحراف عشوائي (الشوزن عدة خردقات)
  const rect = $('game').getBoundingClientRect();
  const s0 = coverScale();
  const spread = (w.spread * (adsOn ? 0.35 : 1) + bloom) * Math.min(rect.width, rect.height);
  const pellets = Math.max(1, w.pellets);
  const per = new Map();
  for (let i = 0; i < pellets; i++) {
    const [gx, gy] = gauss();
    const dx = gx * spread * 0.5, dy = gy * spread * 0.5;
    const nx = 0.5 + dx / (vis.vw * s0 || 1), ny = 0.5 + dy / (vis.vh * s0 || 1);
    const h = hitAt(nx, ny);
    if (!h) continue;
    const cur = per.get(h.pose) || { n: 0, zones: {}, size: h.size, pose: h.pose };
    cur.n++; cur.zones[h.zone] = (cur.zones[h.zone] || 0) + 1;
    per.set(h.pose, cur);
  }
  bloom = Math.min(0.06, bloom + w.spread * 0.5 + (w.auto ? 0.004 : 0.008));
  // نص الدائرة (المؤشر) هو اللي بيقرّر: إذا مصوّب عالراس بالزبط → راس (كانت الطلقة تنحرف عالجسم وما يموت)
  const c0 = hitAt(0.5, 0.5);
  if (c0) { const cur = per.get(c0.pose) || { n: 0, zones: {}, size: c0.size, pose: c0.pose }; cur.n += 2; cur.center = c0.zone; per.set(c0.pose, cur); }
  let best = null; for (const v of per.values()) if (!best || v.n > best.n) best = v;
  const who0 = best ? identify(best.pose) : null;
  { const [gx, gy] = gauss(); const hitIt = !!best && !(w.melee && best.size < cfg.game.meleeMinSize) && !!who0 && !who0.none && !who0.ally && !who0.unsure;
    addShotFx(gx * spread * 0.4, gy * spread * 0.4, hitIt, best?.zones?.head > 0 || best?.center === 'head', w.melee);
    if (hitIt) (w.melee ? sfx.stab : sfx.impact)(); else if (!w.melee) sfx.ricochet(); }
  const msg = {};
  if (best && w.melee && best.size < cfg.game.meleeMinSize) { toast('اقترب أكثر لتضرب بالسكين'); best = null; }
  if (best) {
    const who = who0;
    if (who?.unsure) { toast(who.same && !who.face ? '👕 لابسين نفس اللون — غيّروا الألوان أو صوّروا وجوهكم' : '🙂 وجّه على وجهه لحظة حتى تعرفه اللعبة'); }
    if (who?.ally) { toast('هذا من فريقك!'); }
    else if (who?.none) { notPlayerToast(); }
    else if (who) {
      const zone = best.center === 'head' || best.zones.head ? 'head' : best.center || Object.entries(best.zones).sort((a, b) => b[1] - a[1])[0]?.[0] || 'body';
      Object.assign(msg, { target: who.id, zone, size: +best.size.toFixed(3), pellets: best.n });
      // إظهار الإصابة فوراً على تلفونك بدون ما نستنى السيرفر
      predicted = performance.now();
      const hm = $('hitmark'); hm.className = ''; void hm.offsetWidth; hm.className = 'go' + (zone === 'head' ? ' hs' : '');
      zone === 'head' ? sfx.head() : sfx.hit();
    } else toast('لم نتعرّف عليه — تأكد أن لون ملابسه واضح');
  }
  send('shoot', msg);
  renderHud();
  return true;
}
function gauss() { const u = Math.random() || 1e-9, v = Math.random(); const r = Math.sqrt(-2 * Math.log(u)); return [r * Math.cos(2 * Math.PI * v), r * Math.sin(2 * Math.PI * v)]; }
function kick(w) {
  const vm = document.body.classList.contains('ads3d') ? $('adsGun') : $('viewmodel'); vm.classList.remove('kick'); void vm.offsetWidth; vm.classList.add('kick');
  setTimeout(() => vm.classList.remove('kick'), Math.min(90, w.fireIntervalMs * 0.6));
  if (document.body.classList.contains('gm')) { const mf = $('midGun').firstElementChild; mf.classList.remove('go'); void mf.offsetWidth; mf.classList.add('go'); }
  const mz = document.body.classList.contains('ads3d') ? $('adsFlash') : $('muzzle');
  if (mz.id === 'adsFlash') { const [fx, fy] = muzzlePt(); mz.style.left = fx + 'px'; mz.style.top = fy + 'px'; }
  mz.classList.remove('go'); void mz.offsetWidth; mz.classList.add('go');
  if (me.weapon === 'shotgun' || me.weapon === 'sniper') { $('stage').classList.remove('shake'); void $('stage').offsetWidth; $('stage').classList.add('shake'); }
  vibrate(me.weapon === 'sniper' || me.weapon === 'shotgun' ? 40 : 15);
}
function startHold() {
  if (held) return; held = true; $('fire').classList.add('held');
  initAudio();
  fireOnce();
  if (W()?.auto) {
    const loop = () => { if (!held) return; fireOnce(); autoT = setTimeout(loop, Math.max(16, W().fireIntervalMs - (performance.now() - lastFire) + 2)); };
    autoT = setTimeout(loop, W().fireIntervalMs);
  }
}
function endHold() { held = false; clearTimeout(autoT); $('fire').classList.remove('held'); }
$('fire').addEventListener('pointerdown', e => { e.preventDefault(); try { $('fire').setPointerCapture(e.pointerId); } catch {} startHold(); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) $('fire').addEventListener(ev, endHold);
$('stage').addEventListener('pointerdown', e => { if (prefs.tap) { e.preventDefault(); startHold(); } });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('stage').addEventListener(ev, () => prefs.tap && endHold());
document.addEventListener('keydown', e => {
  if (!playing) return;
  if (e.code === 'Space' && !e.repeat) startHold();
  if (e.key === 'r' || e.key === 'R') doReload();
  if (e.key === 'g' || e.key === 'G') throwNade();
  const n = parseInt(e.key); if (n >= 1 && n <= 9) { const w = enabledWeapons()[n - 1]; if (w) setGun(w[0]); }
});
document.addEventListener('keyup', e => { if (e.code === 'Space') endHold(); });

// التعبئة بالصورة: المخزن بيطلع من السلاح ويوقع، والإيد بتطلع بمخزن جديد وبتركّبه (الخرطوش: خرطوشات بتنحط)
// المستطيل = مكان المخزن بصورة السلاح (نسبة من الصورة)
// الإيد التانية مقصوصة كاملة (مع الأصابع) من صورة السلاح، وصورة السلاح بدونها
const HANDS = { pistol: 1, rifle: 1, smg: 1, sniper: 1, shotgun: 1 };
const HANDS_IMG = {}; // بنحمّلهم من أول، وما بنستعملهم إلا لما يكونوا جاهزين (عشان ما يختفي السلاح لحظة)
for (const k in HANDS) HANDS_IMG[k] = (k === 'shotgun' ? ['hand', 'nohand'] : ['hand', 'nohand', 'mag']).map(v => { const im = new Image(); im.decoding = 'async'; im.src = `img/fp/${k}-${v}.webp`; return im; });
const handsReady = k => HANDS_IMG[k]?.every(im => im.complete && im.naturalWidth);
const MAG_AT = { pistol: [.38, .76, .12, .13], smg: [.30, .55, .115, .42], rifle: [.355, .6, .1, .35], sniper: [.35, .5, .1, .18] };
let magT = 0;

// التعبئة الواقعية: صور متتالية للإيدين والسلاح (img/rl) بتتشغّل مكان السلاح، بتتحمّل بس للسلاح اللي بإيدك
// الأسلحة الـ3D: صورة السلاح العادية هي أول صورة من التعبئة (نفس الشكل والمكان)، فالتعبئة بتبلّش وبتخلص بدون أي قفزة
const G3 = new Set(['pistol', 'smg', 'rifle', 'shotgun', 'sniper']);
// وقت التعبئة الطبيعي للحركة الـ3D (أسرع شوي من الفيديو): ما منضغطها بوقت أقصر عشان ما تقطّع
const G3_MS = { pistol: 2300, smg: 2400, rifle: 2400, shotgun: 2400, sniper: 2600 };
const reloadMsOf = id => G3_MS[id] || cfg?.weapons[id]?.reloadMs || 0;
const RL = { pistol: [58, []], rifle: [60, []], smg: [60, []], shotgun: [59, []], sniper: [60, []] };
const RL_IMG = {};
function loadRL(id) {
  if (!RL[id] || RL_IMG[id] || !G3.has(id)) return;
  // قبل اللعب (فتح اللعبة/سكان الوجه) ما منحمّل صور التعبئة: كانت تاكل ذاكرة الآيفون وقت الفتح وتعلّقه
  if (!playing) { loadRL.wait = id; return; }
  // وحدة ورا وحدة (مش كلهم مرة وحدة) عشان ما يعلق التلفون. بعد السلاح اللي بإيدك منحمّل باقي الأسلحة الـ3D
  // عشان أول تعبئة لما تبدّل سلاح تشتغل من أول مرة
  // بالذاكرة بس صور السلاح اللي بإيدك (كانت الأربعة مع بعض: 240 صورة، تقيلة عالآيفون وبتعلّق)
  for (const k in RL_IMG) if (k !== id) { for (const im of RL_IMG[k]) { im.onload = im.onerror = null; im.src = ''; } delete RL_IMG[k]; }
  const ims = RL_IMG[id] = Array.from({ length: RL[id][0] }, () => new Image());
  const ord = [0, 1, 2, 3].flatMap(r => ims.map((_, i) => i).filter(i => i % 4 === r)); // كل رابع صورة أول: إذا تعبّى قبل ما يخلص بتطلع التعبئة كاملة بس أقل نعومة
  let n = 0; const next = () => { if (RL_IMG[id] !== ims) return; if (n >= ims.length) { return; } const im2 = ims[ord[n]]; im2.decoding = 'async'; im2.onload = im2.onerror = () => setTimeout(next, 30); im2.src = `img/rl/${id}-${ord[n++]}.webp`; };
  next(); next();
}
const rlReady = id => RL_IMG[id]?.every(im => im.complete && im.naturalWidth);
let rlRaf = 0, rlT = 0;
function rlStop() { cancelAnimationFrame(rlRaf); clearTimeout(rlT); document.body.classList.remove('rlvid', 'rlon'); const v = $('rlv'); if (v) { v.hidden = true; v.classList.remove('g3'); } }
function rlPlay(id, ms, partial) {
  rlStop();
  const v = $('rlv'), a = v.querySelector('.a'), b = v.querySelector('.b');
  let ims = RL_IMG[id], [n, keys] = RL[id];
  if (partial) { ims = ims.filter(im => im.complete && im.naturalWidth); n = ims.length; keys = []; }
  // كل صورة بتدوب بالصورة اللي بعدها (بدون قفزات)، والصور الأساسية بتطوّل شوي بس
  const wt = ims.map((_, i) => keys.includes(i) ? 1.6 : 1), sum = wt.reduce((x, y) => x + y, 0);
  const IN = 130, play = Math.max(300, ms - IN * 2), at = []; let acc = 0;
  for (const x of wt) { at.push(acc); acc += x / sum * play; } at.push(play);
  v.dataset.gun = id; a.src = ims[0].src; b.src = ims[1 % n].src; b.style.opacity = 0; v.hidden = false;
  // 3D: الصور جوّا نفس صندوق السلاح (بتتحرك معه)، وبتغطي صورته بالضبط
  const g3 = G3.has(id), vm = $('viewmodel'); v.classList.toggle('g3', g3);
  if (g3 && v.parentNode !== vm) vm.appendChild(v); else if (!g3 && v.parentNode === vm) vm.after(v);
  document.body.classList.add('rlvid'); if (g3) document.body.classList.add('rlon'); else requestAnimationFrame(() => document.body.classList.add('rlon'));
  const t0 = performance.now() + IN; let cur = 0;
  const tick = now => {
    const t = Math.max(0, now - t0); let k = 0; while (k + 1 < n && at[k + 1] <= t) k++;
    if (k !== cur) { cur = k; a.src = ims[k].src; b.src = ims[(k + 1) % n].src; }
    const f = Math.min(1, Math.max(0, (t - at[k]) / (at[k + 1] - at[k] || 1)));
    b.style.opacity = f.toFixed(3);
    if (t < play) rlRaf = requestAnimationFrame(tick);
    else { b.style.opacity = 0; a.src = ims[0].src; document.body.classList.remove('rlon', 'rlvid'); rlT = setTimeout(rlStop, IN); }
  };
  rlRaf = requestAnimationFrame(tick);
}

function magFx(id, ms) {
  const vm = $('viewmodel'), gi = $('gunImg'); clearTimeout(magT);
  if (document.body.classList.contains('fpimg') && rlReady(id)) { vm.querySelectorAll('.magfx').forEach(e => e.remove()); rlPlay(id, ms); return; }
  loadRL(id);
  if (G3.has(id)) { const got = RL_IMG[id].filter(im => im.complete && im.naturalWidth).length; if (got >= 6) { vm.querySelectorAll('.magfx').forEach(e => e.remove()); rlPlay(id, ms, true); } return; } // لسا بتتحمّل: منشغّل اللي جاهز منها // صور الـ3D لسا بتتحمّل: ما منعرض القصّ القديم لأنه شكله غير
  document.body.classList.add('reloading'); setTimeout(() => document.body.classList.remove('reloading'), Math.max(300, ms - 160)); // السلاح بيقرب للنص وبيطلع لفوق
  vm.querySelectorAll('.magfx').forEach(e => e.remove()); gi.classList.remove('magout');
  if (!document.body.classList.contains('fpimg') || document.body.classList.contains('vweak')) return;
  const d = document.createElement('div'); d.className = 'magfx'; d.style.setProperty('--dur', ms + 'ms');
  const src = gi.currentSrc || gi.src, base = src.replace(/-nohand(?=\.webp)/, '');
  const pos = `left:${gi.offsetLeft}px;top:${gi.offsetTop}px;width:${gi.offsetWidth}px`;
  const m = MAG_AT[id], hd = HANDS[id] && handsReady(id);
  if (m) {
    const [x, y, w, h] = m, clip = `clip-path:inset(${y * 100}% ${(1 - x - w) * 100}% ${(1 - y - h) * 100}% ${x * 100}%)`;
    const mag = hd ? `<img alt="" src="${base.replace(/\.webp$/, '-mag.webp')}" style="${pos}">` : `<img alt="" src="${base}" style="${pos};${clip}">`; // المخزن كله (مقصوص على شكله)
    // المخزن القديم بيوقع؛ الإيد كلها بتنشال، بترجع ماسكة مخزن جديد، بتدفشه لجوّا، وبترجع لمكانها
    d.innerHTML = `<b class="mOld">${mag}</b><b class="carry">${mag.replace('<img', '<img class="nMag"')}${hd ? `<img class="hImg" alt="" src="${base.replace(/\.webp$/, '-hand.webp')}" style="${pos}">` : ''}</b>`;
    if (hd) { gi.src = base.replace(/\.webp$/, '-nohand.webp'); d.classList.add('real'); }
    if (!hd) gi.style.setProperty('--mk', 'linear-gradient(#000,#000),linear-gradient(#000,#000)');
    gi.style.setProperty('--ms', `100% 100%,${w * 100}% ${h * 100}%`);
    gi.style.setProperty('--mpp', `0 0,${(x / (1 - w) * 100).toFixed(2)}% ${(y / (1 - h) * 100).toFixed(2)}%`);
    if (!hd) gi.classList.add('magout');
  } else if (id === 'shotgun' && hd) {
    // الخرطوش: الإيد بتترك المضخة، بتجيب طلقة وبتدفشها من تحت مرتين، بترجع للمضخة وبتشدها
    gi.src = base.replace(/\.webp$/, '-nohand.webp'); d.classList.add('real', 'sgun');
    d.innerHTML = `<b class="carry"><i class="shell"></i><img class="hImg" alt="" src="${base.replace(/\.webp$/, '-hand.webp')}" style="${pos}"></b>`;
    d.querySelector('.shell').style.cssText = `left:${gi.offsetLeft + gi.offsetWidth * .255}px;top:${gi.offsetTop + gi.offsetHeight * .30}px;width:${gi.offsetWidth * .045}px;height:${gi.offsetWidth * .02}px`;
  } else if (id === 'shotgun') {
    d.classList.add('shells'); d.style.cssText += ';inset:auto!important;left:44%!important;top:48%!important;width:8%!important;height:16%!important';
    d.innerHTML = '<b class="sh1"></b><b class="sh2"></b><b class="sh3"></b>';
  } else return;
  vm.appendChild(d);
  magT = setTimeout(() => { if (hd) gi.src = base; d.remove(); gi.classList.remove('magout'); }, ms);
}
function doReload() {
  if (!me.alive) return;
  const w = W();
  if (w.melee || me.ammo[me.weapon] >= w.magazine || Date.now() < me.reloadUntil) return;
  // التدريب: لازم تعبّي، بس المخازن ما بتخلص أبداً (ما في استنى طلق عالأرض)
  if (!practice && !mags[me.weapon]) { vibrate(30); toast('نفد الطلق — انتظر قليلًا وسيظهر طلق على الأرض'); return; }
  if (!practice) mags[me.weapon]--;
  const rms = reloadMsOf(me.weapon);
  const backAds = adsOn, rw = me.weapon; zoomOff(); // التعبئة بتبين من غير زوم
  if (backAds) setTimeout(() => { if (me.alive && me.weapon === rw && !adsOn && playing) zoomOn(); }, rms + 60); // كان عالعدسة: بيرجع عليها بعد التعبئة
  me.reloadUntil = Date.now() + rms;
  sfx.reload(rms, me.weapon); if (!G3.has(me.weapon)) vmReload(rms); magFx(me.weapon, rms); // الـ3D: التعبئة كلها بالصور، بدون حركة السلاح القديمة فوقها
  send('reload');
  renderHud();
  setTimeout(renderHud, rms + 30);
}
$('reload').onclick = doReload;

// ---------- التقريب ----------
let adsOn = false, cropZoom = 1;
$('ads').onclick = () => { autoAds = false; adsOn ? zoomOff() : zoomOn(); };
function zoomOn() {
  for (const im of ADS_KEEP) if (im.src.includes(`/${me.weapon}-`)) im.decode?.().catch(() => {});
  if (W()?.melee) return;
  const z = Math.max(1.25, W()?.zoom || 1.25);
  adsOn = true; vmAds(true); $('ads').classList.add('on'); $('markBtn').classList.add('on'); document.body.classList.add('ads');
  if (hwZoom) { try { camTrack.applyConstraints({ advanced: [{ zoom: Math.min(hwZoom.max, Math.max(hwZoom.min, z)) }] }); } catch {} cropZoom = 1; video.style.transform = ''; }
  else { cropZoom = z; video.style.transform = `scale(${z})`; }
  const a3 = ADS3D[me.weapon];
  if (a3) { const src = vmAdsSrc(); if (!$('adsGun').src.endsWith(src)) $('adsGun').src = src; document.body.classList.add('ads3d'); $('scope').hidden = true; document.body.classList.remove('scoped'); return; }
  gunLook(true);
  $('scope').hidden = me.weapon !== 'sniper'; document.body.classList.toggle('scoped', me.weapon === 'sniper');
}
function zoomOff() {
  if (!adsOn) return;
  adsOn = false; vmAds(false); $('ads').classList.remove('on'); $('markBtn').classList.remove('on'); document.body.classList.remove('ads');
  if (hwZoom) { try { camTrack.applyConstraints({ advanced: [{ zoom: Math.max(hwZoom.min, 1) }] }); } catch {} }
  cropZoom = 1; video.style.transform = ''; $('scope').hidden = true; $('adsSight').hidden = true; document.body.classList.remove('scoped', 'ads3d'); gunLook(false);
}

// ---------- القنبلة ----------
// ---------- القنبلة: امسك الزر شوي، صوّب بسهم نقاط شفاف، وافلت لترميها ----------
let nadeBusy = false, nadeAim = null, nadeFly = null, nadeBoomFx = null;
const NADE_MIN_HOLD = 260;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const nb = $('nade');
nb.addEventListener('pointerdown', e => {
  e.preventDefault();
  // الآيفون: إذا حساس الحركة مش واصل، منطلب الإذن هون (لازم يكون من ضغطة زر)
  if (oriA == null) try { DeviceOrientationEvent?.requestPermission?.().catch(() => {}); } catch {}
  if (!canShoot() || nadeBusy || me.grenades <= 0) { if (me.grenades <= 0) toast('نفدت القنابل'); return; }
  try { nb.setPointerCapture(e.pointerId); } catch {}
  nadeAim = { t0: performance.now(), y0: e.clientY, x0: e.clientX, power: 0.55, dx: 0 };
  sfx.pin(); vibrate(15);
});
nb.addEventListener('pointermove', e => {
  if (!nadeAim) return;
  // لفوق = أبعد، لتحت = أقرب، يمين/شمال = الاتجاه
  nadeAim.power = clamp(0.55 + (nadeAim.y0 - e.clientY) / (innerHeight * 0.4), 0.08, 1);
  nadeAim.dx = clamp((e.clientX - nadeAim.x0) * 2.2, -innerWidth * 0.45, innerWidth * 0.45);
});
function endAim(e) {
  if (!nadeAim) return;
  const a = nadeAim; nadeAim = null;
  if (e.type === 'pointercancel') return;
  // كبسة سريعة = رمية سريعة لقدّام (على مكان التصويب). مسكة = تصويب بالقوس
  if (performance.now() - a.t0 < NADE_MIN_HOLD && Math.abs(a.power - 0.55) < 0.05 && Math.abs(a.dx) < 20) return throwNade(snapLanding({ x: innerWidth / 2, y: innerHeight * 0.56 }));
  throwNade(snapLanding(aimLanding(a)));
}
nb.addEventListener('pointerup', endAim);
nb.addEventListener('pointercancel', endAim);
nb.addEventListener('contextmenu', e => e.preventDefault());
const aimStart = () => ({ x: innerWidth * 0.5, y: innerHeight * 0.95 });
// القنبلة بتنرمى لبعيد كثير: لفوق لحد قريب من الأفق
const aimLanding = a => ({ x: clamp(innerWidth / 2 + a.dx, 20, innerWidth - 20), y: innerHeight * (0.86 - a.power * 0.74) });
function arcAt(s, l, t) {
  // القوس بيضل جوّا الشاشة: أعلى نقطة مش أعلى من 10% من فوق
  const peak = Math.max(innerHeight * 0.1, Math.min(s.y, l.y) - innerHeight * 0.06 - (s.y - l.y) * 0.18);
  const cx = (s.x + l.x) / 2, cy = 2 * peak - (s.y + l.y) / 2;
  const u = 1 - t;
  return { x: u * u * s.x + 2 * u * t * cx + t * t * l.x, y: u * u * s.y + 2 * u * t * cy + t * t * l.y };
}
// أماكن الأشخاص اللي بالكاميرا (عند رجليهم) عشان تعرف وين ترمي القنبلة بالزبط
function nadeTargets() {
  const out = [];
  vis.poses.forEach((p, i) => {
    const who = identify(i); if (who?.ally) return;
    const [x, y] = toScreen((p.box.x0 + p.box.x1) / 2, Math.min(0.85, p.box.y0 + (p.box.y1 - p.box.y0) * 0.55));
    out.push({ x, y, name: who?.name || '' });
  });
  return out;
}
function snapLanding(l) {
  let best = null, bd = Math.min(innerWidth, innerHeight) * 0.16;
  for (const t of nadeTargets()) { const d = Math.hypot(t.x - l.x, t.y - l.y); if (d < bd) { bd = d; best = t; } }
  return best ? { x: best.x, y: best.y, on: true } : l;
}
function drawNade(now) {
  if (nadeFly) flowStep();
  if (nadeAim) {
    // دائرة حمرا على كل شخص: إذا القوس نازل عليه بتصير خضرا (على الهدف)
    const s = aimStart(), l0 = aimLanding(nadeAim), l = snapLanding(l0);
    for (const t of nadeTargets()) {
      const on = l.on && t.x === l.x && t.y === l.y, pr = 26 + 5 * Math.sin(now / 140);
      g.strokeStyle = on ? 'rgba(57,255,106,.95)' : 'rgba(255,60,40,.9)'; g.lineWidth = 4;
      g.beginPath(); g.ellipse(t.x, t.y, pr * 1.7, pr * 0.7, 0, 0, Math.PI * 2); g.stroke();
      g.fillStyle = on ? '#39ff6a' : '#ff5a4a'; g.font = 'bold 15px Cairo,sans-serif'; g.textAlign = 'center';
      g.fillText(on ? T('🎯 على الهدف') : (t.name ? '🎯 ' + t.name : '🎯'), t.x, t.y - pr - 8);
    }
    g.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 1; i <= 22; i++) { const p = arcAt(s, l, i / 22); g.beginPath(); g.arc(p.x, p.y, 2.2 + (i / 22) * 2, 0, Math.PI * 2); g.fill(); }
    const pulse = 18 + 4 * Math.sin(now / 120);
    g.strokeStyle = 'rgba(255,77,46,.75)'; g.lineWidth = 2.5; g.setLineDash([6, 5]);
    g.beginPath(); g.ellipse(l.x, l.y, pulse * 1.6, pulse * 0.7, 0, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  }
  if (nadeFly) {
    const t = Math.min(1, (now - nadeFly.t0) / 650);
    const L = nadeNow(nadeFly.l), p = arcAt(nadeFly.s, L, t);
    if (t >= 1 && (L.x < -60 || L.x > innerWidth + 60 || L.y < -60 || L.y > innerHeight + 60)) return; // لفّيت عنها: برا الشاشة
    g.fillStyle = '#3d4a2e'; g.strokeStyle = '#111'; g.lineWidth = 2;
    g.beginPath(); g.arc(p.x, p.y, 9 - t * 3, 0, Math.PI * 2); g.fill(); g.stroke();
    if (t >= 1) { g.strokeStyle = `rgba(255,77,46,${0.5 + 0.4 * Math.sin(now / 90)})`; g.beginPath(); g.ellipse(L.x, L.y, 26, 11, 0, 0, Math.PI * 2); g.stroke(); }
  }
  if (nadeBoomFx) {
    const age = now - nadeBoomFx.t; if (age > 700) { nadeBoomFx = null; return; }
    const k = age / 700, R = 40 + k * Math.min(innerWidth, innerHeight) * 0.45;
    const gr = g.createRadialGradient(nadeBoomFx.x, nadeBoomFx.y, 0, nadeBoomFx.x, nadeBoomFx.y, R);
    gr.addColorStop(0, `rgba(255,240,200,${1 - k})`); gr.addColorStop(0.35, `rgba(255,140,40,${0.85 * (1 - k)})`); gr.addColorStop(1, 'rgba(60,30,10,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(nadeBoomFx.x, nadeBoomFx.y, R, 0, Math.PI * 2); g.fill();
  }
}
// القنبلة بتضل بمكانها بالعالم: لما تلف أو ترفع/تنزّل التلفون، مكانها عالشاشة بيتحرك بعكس الحركة (ما بتلحقك)
// وين الكاميرا الخلفية متجهة (يمين/شمال وفوق/تحت) من حساس التلفون نفسه — ما بدها بوصلة، فبتشتغل عالآيفون دايماً
let oriA = null, oriB = null, oriG = null;
addEventListener('deviceorientation', e => { if (e.alpha != null) { oriA = e.alpha; oriB = e.beta; oriG = e.gamma; } }, { passive: true });
function camLook() {
  if (oriA == null) return { h: heading, el: 0, ok: compassOk };
  const r = Math.PI / 180, sA = Math.sin(oriA * r), cA = Math.cos(oriA * r), sB = Math.sin(oriB * r), cB = Math.cos(oriB * r), sG = Math.sin(oriG * r), cG = Math.cos(oriG * r);
  const dx = -(cG * sA * sB + cA * sG), dy = -(sA * sG - cA * cG * sB), dz = -cB * cG; // اتجاه الكاميرا بالعالم
  return { h: Math.atan2(dx, dy) / r, el: Math.asin(clamp(dz, -1, 1)) / r, ok: true };
}
function nadePxPerDeg() { return Math.max(innerWidth, innerHeight) / 62; }
// بدون حساس: منتابع حركة صورة الكاميرا نفسها (قديش انزاحت الصورة يمين/شمال/فوق/تحت) — صورة صغيرة 96×54، رخيصة
const flow = { x: 0, y: 0, prev: null, c: null, t: 0 };
function flowStep() {
  const now = performance.now(); if (now - flow.t < 45 || !video.videoWidth) return; flow.t = now;
  const W = 96, H = 54;
  if (!flow.c) { flow.c = document.createElement('canvas'); flow.c.width = W; flow.c.height = H; flow.g = flow.c.getContext('2d', { willReadFrequently: true }); }
  flow.g.drawImage(video, 0, 0, W, H);
  const d = flow.g.getImageData(0, 0, W, H).data, cur = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) cur[i] = (d[i * 4] + d[i * 4 + 1] * 2 + d[i * 4 + 2]) >> 2;
  const pv = flow.prev; flow.prev = cur; if (!pv) return;
  let best = 0, bx = 0, by = 0, M = 12, MY = 8;
  for (let sy = -MY; sy <= MY; sy++) for (let sx = -M; sx <= M; sx++) {
    let sad = 0, n = 0;
    for (let y = MY; y < H - MY; y += 2) { const r0 = y * W, r1 = (y + sy) * W + sx; for (let x = M; x < W - M; x += 2) { sad += Math.abs(cur[r1 + x] - pv[r0 + x]); n++; } }
    sad /= n; if (sx === -M && sy === -MY || sad < best) { best = sad; bx = sx; by = sy; }
  }
  const k = (video.videoWidth * screenScale()) / W; // من بكسل الصورة الصغيرة لبكسل الشاشة
  flow.x += bx * k; flow.y += by * k; // الصورة انزاحت: النقطة بالعالم بتنزاح معها
}
// السلاح بيتحرك مع حركة التلفون: إذا حساس الحركة مش واصل، منقيس الحركة من صورة الكاميرا (صورة صغيرة 64×36 كل 80ms — رخيصة)
const sway = { prev: null, c: null, t: 0 };
setInterval(() => {
  if (oriA != null || !playing || document.hidden || !video.videoWidth || nadeFly) return;
  const W = 64, H = 36;
  if (!sway.c) { sway.c = document.createElement('canvas'); sway.c.width = W; sway.c.height = H; sway.g = sway.c.getContext('2d', { willReadFrequently: true }); }
  sway.g.drawImage(video, 0, 0, W, H);
  const d = sway.g.getImageData(0, 0, W, H).data, cur = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) cur[i] = (d[i * 4] + d[i * 4 + 1] * 2 + d[i * 4 + 2]) >> 2;
  const pv = sway.prev; sway.prev = cur; if (!pv) return;
  let best = 1e9, bx = 0, by = 0; const M = 8, MY = 5;
  for (let sy = -MY; sy <= MY; sy++) for (let sx = -M; sx <= M; sx++) {
    let sad = 0;
    for (let y = MY; y < H - MY; y += 2) { const r0 = y * W, r1 = (y + sy) * W + sx; for (let x = M; x < W - M; x += 2) sad += Math.abs(cur[r1 + x] - pv[r0 + x]); }
    if (sad < best) { best = sad; bx = sx; by = sy; }
  }
  if (!bx && !by) return;
  const deg = (video.videoWidth * screenScale() / W) / nadePxPerDeg(); // بكسل الصورة الصغيرة → درجات
  vmLook(bx * deg, by * deg);
}, 110);
function nadeAnchor(l) { const c = camLook(); return { x: l.x, y: l.y, h: c.h, el: c.el, on: l.on, fx: flow.x, fy: flow.y }; }
function nadeNow(a) {
  const c = camLook(), k = nadePxPerDeg();
  if (!c.ok || oriA == null) return { x: a.x + flow.x - (a.fx || 0), y: a.y + flow.y - (a.fy || 0) }; // ما في حساس: من حركة الصورة
  const dh = c.ok ? ((c.h - a.h + 540) % 360) - 180 : 0;
  return { x: a.x - dh * k, y: a.y + (c.el - a.el) * k };
}
function throwNade(land) {
  if (!canShoot() || nadeBusy || me.grenades <= 0) return;
  land = land || aimLanding({ power: 0.55, dx: 0 });
  nadeBusy = true; me.grenades--; renderHud();
  send('grenadeThrow');
  sfx.swap(); vibrate(25);
  flow.prev = null; flow.t = 0; flowStep(); // صورة جديدة كبداية
  land = nadeAnchor(land);
  nadeFly = { s: aimStart(), l: land, t0: performance.now() };
  setTimeout(() => sfx.land?.(), 650);
  const fuse = cfg.grenade.fuseMs, t0 = performance.now();
  const box = $('nadeTimer'), c = box.querySelector('circle'), b = box.querySelector('b');
  box.hidden = false;
  let lastSec = -1;
  const tick = () => {
    const left = fuse - (performance.now() - t0);
    if (left <= 0) { box.hidden = true; nadeBusy = false; nadeFly = null; boom(land); return; }
    c.style.strokeDashoffset = 107 * (1 - left / fuse);
    const sec = Math.ceil(left / 1000);
    if (sec !== lastSec) { lastSec = sec; b.textContent = sec; sfx.beep(sec === 1); }
    requestAnimationFrame(tick);
  };
  tick();
}
function boom(land) {
  if (land.h != null) land = nadeNow(land); // مكانها الحالي بالشاشة (إذا لفّيت عنها ما بتصيب اللي قدامك)
  sfx.boom(); vibrate([60, 40, 120]);
  nadeBoomFx = { x: land.x, y: land.y, t: performance.now() };
  const f = $('flash'); f.style.transition = 'none'; f.style.opacity = 0.6; requestAnimationFrame(() => { f.style.transition = 'opacity .6s'; f.style.opacity = 0; });
  $('stage').classList.remove('shake'); void $('stage').offsetWidth; $('stage').classList.add('shake');
  // مكان الانفجار بإحداثيات صورة الفحص
  const s0 = coverScale();
  const nx = 0.5 + (land.x - innerWidth / 2) / (vis.vw * s0 || 1), ny = 0.5 + (land.y - innerHeight / 2) / (vis.vh * s0 || 1);
  const direct = hitAt(nx, ny);
  const hits = [], seen = new Set();
  vis.poses.forEach((p, i) => {
    const who = identify(i);
    if (!who || who.ally || who.none || seen.has(who.id)) return;
    let k;
    if (direct && direct.pose === i) k = 1;                       // نزلت عليه: بيموت
    else {
      const bh = Math.max(0.05, p.box.y1 - p.box.y0);
      const dx = Math.max(p.box.x0 - nx, 0, nx - p.box.x1), dy = Math.max(p.box.y0 - ny, 0, ny - p.box.y1);
      const d = Math.hypot(dx * (vis.vw / vis.vh), dy) / bh;      // البعد نسبةً لطول جسمه
      k = d === 0 ? 0.85 : clamp(1 - d / 0.9, 0, 0.8);
    }
    if (k > 0.05) { seen.add(who.id); hits.push({ target: who.id, k: +k.toFixed(3) }); }
  });
  send('grenadeBoom', { hits });
}

// ---------- مين هذا؟ (حسب لون التيشيرت) ----------
let npT = 0; function notPlayerToast() { if (Date.now() - npT > 3000) { npT = Date.now(); toast('هذا ليس لاعبًا (لون ملابسه لا يطابق أحدًا)'); } }
const idCache = new Map();
// ---------- التعرّف بالوجه ----------
// كل شوي منقرأ وجه الشخص اللي بالنص ومنقارنه بوجوه اللاعبين المحفوظة
const faceHit = new Map(); // poseIdx → {id, t, x, y}
let faceBusy = false;
let faceNeedT = 0, faceNeedV = false;
function faceNeeded() {
  if (performance.now() - faceNeedT < 5000) return faceNeedV;
  faceNeedT = performance.now();
  const ps = (room?.players || []).filter(p => p.color && p.alive !== false);
  faceNeedV = ps.some((a, i) => ps.some((b, j) => j > i && colorDist(hexRgb(a.color), b.color) < 25)) || ps.some(p => p.id !== meId && Array.isArray(p.face)); // أي لاعب عنده وجه محفوظ: الوجه بيأكّد مين هو
  return faceNeedV;
}
const faceAim = new Map(); // من إيمتى عم تصوّب على هالشخص (عشان الوجه يلحق ينقرى)
const faceMiss = new Map(); // أشخاص قرينا وجههم وطلعوا مش من اللاعبين (حتى لو لابسين نفس اللون)
const facePlayers = () => (room?.players || []).filter(p => p.id !== meId && Array.isArray(p.face));
async function faceTick() {
  if (faceBusy || !playing || practice || !me.alive || !video.videoWidth || document.hidden) return;
  const cands = facePlayers(); if (!cands.length || !vis.poses.length) return;
  // التعرّف بالوجه بيتعب التلفون: منشغّله بس إذا في لاعبين لابسين ألوان متشابهة (غير هيك اللون بيكفي)
  if (!faceNeeded()) return;
  if (!faceReady()) { loadFace().catch(() => {}); return; }
  // الشخص المقفول عليه، وإلا الأقرب لنص الشاشة
  // بس لما تكون مصوّب على شخص (عشان ما نتعب التلفون ونعلّقه)
  const idx = lockInfo.pose;
  if (!(idx >= 0) || !vis.poses[idx] || performance.now() - lockInfo.t > 1500) return;
  const fh = faceHit.get(idx); if (fh && performance.now() - fh.t < 1800) return; // عرفناه من شوي
  const gapF = document.body.classList.contains('vweak') || vis.ms > 120 ? 3500 : 1600; if (performance.now() - (faceTick.last || 0) < gapF) return; // الوجه تقيل: مش أكثر من مرة كل ثانية ونص (والضعيف كل 3.5)
  faceTick.last = performance.now();
  const box = headBox(idx); if (!box) return;
  const p0 = vis.poses[idx], hx = p0.head.x / vis.w, hy = p0.head.y / vis.h;
  faceBusy = true;
  try {
    const d = await faceDescriptor(video, box);
    if (!d) return;
    const sc = cands.map(p => ({ p, d: faceDist(d, p.face) })).sort((a, b) => a.d - b.d);
    const b = sc[0], s2 = sc[1];
    if (b.d < 0.55 && (!s2 || s2.d - b.d > 0.06)) { faceHit.set(idx, { id: b.p.id, t: performance.now(), x: hx, y: hy }); faceMiss.delete(idx); idCache.delete(idx); }
    else if (b.d > 0.62) { faceMiss.set(idx, { t: performance.now(), x: hx, y: hy }); faceHit.delete(idx); idCache.delete(idx); } // وجه غريب: مش من اللاعبين
  } catch (e) { console.warn('face', e); } finally { faceBusy = false; }
}
setInterval(() => { if (document.body.classList.contains('vweak') && performance.now() - (faceTick.lastW || 0) < 2500) return; faceTick.lastW = performance.now(); faceTick(); }, 900);
// التعرّف الثابت: منتذكّر آخر قراءات لنفس الشخص. إذا مرة طلع «معك» ومرة «ضدك» خلال ثانية ونص
// منعتبره مش أكيد (ما منطخ زميلك بالغلط، وما بيقلب الاسم كل شوي)
const idHist = new Map();
function identify(poseIdx) {
  const raw = identifyRaw(poseIdx);
  if (!raw || practice || raw.viaFace || raw.none || raw.unsure || !raw.id) return raw;
  const pp = vis.poses[poseIdx], now = performance.now();
  const cx = pp ? (pp.box.x0 + pp.box.x1) / 2 : 0.5, cy = pp ? (pp.box.y0 + pp.box.y1) / 2 : 0.5;
  let h = (idHist.get(poseIdx) || []).filter(e => now - e.t < 1500 && Math.hypot(e.x - cx, e.y - cy) < 0.15);
  h.push({ id: raw.id, ally: !!raw.ally, t: now, x: cx, y: cy }); if (h.length > 6) h.shift();
  idHist.set(poseIdx, h);
  if (h.some(e => e.ally) && h.some(e => !e.ally)) return { unsure: true, ally: true };
  // نفس الجهة: منختار الاسم اللي تكرر أكثر
  const cnt = {}; for (const e of h) cnt[e.id] = (cnt[e.id] || 0) + 1;
  const top = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
  if (top === raw.id) return raw;
  const tp = room?.players.find(p => p.id === top);
  return tp ? (raw.ally ? { ally: true, ...tp } : tp) : raw;
}
function identifyRaw(poseIdx) {
  if (!room) return null;
  const enemies = room.players.filter(p => p.id !== meId && p.alive !== false && !p.offline && (room.mode !== 'teams' || p.team !== myTeam()));
  const allies = room.players.filter(p => p.id !== meId && teamish() && p.team === myTeam());
  if (practice) return { id: 'dummy', name: 'هدف تدريب' };
  // الوجه أول: إذا عرفنا وجهه (حتى لو نفس اللبس) هو هو
  const fc = faceHit.get(poseIdx), pp = vis.poses[poseIdx];
  if (fc && performance.now() - fc.t < 2500 && pp?.head && Math.hypot(pp.head.x / vis.w - fc.x, pp.head.y / vis.h - fc.y) < 0.15) {
    const fp = room.players.find(p => p.id === fc.id && p.id !== meId);
    if (fp) { if (enemies.includes(fp)) return { ...fp, viaFace: true }; if (allies.includes(fp)) return { ally: true, ...fp, viaFace: true }; }
  }
  const fm = faceMiss.get(poseIdx);
  if (fm && performance.now() - fm.t < 3000 && pp?.head && Math.hypot(pp.head.x / vis.w - fm.x, pp.head.y / vis.h - fm.y) < 0.15) return { none: true }; // وجهه مش وجه حدا من اللاعبين
  const rgb = torsoColor(video, poseIdx);
  if (!rgb) return null; // ما شفنا التيشيرت منيح: ما منحسبها على حدا
  const scored = [...enemies.map(p => ({ p, ally: false })), ...allies.map(p => ({ p, ally: true }))]
    .map(o => ({ ...o, d: shirtDist(rgb, o.p.raw || o.p.color) })).sort((a, b) => a.d - b.d);
  const best = scored[0];
  if (!best) return null;
  const thr = o => chroma(o.p.raw || o.p.color) < 18 ? 17 : (enemies.length === 1 ? 30 : 27); // أدق: ناس برا اللعبة لابسين ألوان قريبة ما ينحسبوا
  if (best.d >= thr(best)) return { none: true }; // ما بيشبه حدا من اللاعبين
  // إذا في لاعب ثاني لونه قريب كثير من نفس القراءة: ما منخاطر نصيب الشخص الغلط (كان يموت زميلك بدالك)
  const second = scored[1];
  if (second && second.d - best.d < 10 && second.ally !== best.ally) return { unsure: true, ally: best.ally || second.ally, face: !!(best.p.face && second.p.face) };
  // نفس اللبس بين عدوين وعندهم وجوه محفوظة: ما منخمّن، منستنى الوجه
  // لاعبين لابسين نفس اللون تقريبًا: ما منخمّن أبدًا (كان يموت الثاني بدال اللي طخيته)
  if (second && second.p !== best.p && second.d - best.d < 9) return { unsure: true, face: !!(best.p.face && second.p.face), same: true };
  // أسود/أبيض/رمادي: لون كثير ناس لابسينه → لازم الوجه يأكّد إنه هو (إذا عنده وجه محفوظ)
  // إذا عنده وجه محفوظ: الوجه لازم يأكّد إنه هو (ناس برا اللعبة لابسين نفس اللون ما ينحسبوا)
  if (Array.isArray(best.p.face) && !best.ally) {
    const now = performance.now(), fa = faceAim.get(poseIdx);
    const st = fa && now - fa.last < 1500 ? fa.start : now; faceAim.set(poseIdx, { start: st, last: now });
    faceNeedV = true; faceNeedT = now;
    // الأسود/الأبيض/الرمادي: دايمًا لازم الوجه. غيره: إذا الوجه ما انقرى بعد 2.5 ثانية (ضهره إلك مثلًا) منعتمد عاللون
    if (chroma(best.p.raw || best.p.color) < 22 || now - st < 2500) return { unsure: true, face: true };
  }
  if (best.ally) return { ally: true, ...best.p };
  return best.p;
}

const myTeam = () => room?.players.find(p => p.id === meId)?.team ?? 0;

// ---------- أحداث من السيرفر ----------
let predicted = 0;
function onHitConfirm({ target, amount, zone, kind, kill }) {
  const fresh = kind !== 'grenade' && performance.now() - predicted < 400;
  if (!fresh || kill) { const hm = $('hitmark'); hm.className = ''; void hm.offsetWidth; hm.className = 'go' + (zone === 'head' ? ' hs' : '') + (kill ? ' kill' : ''); }
  if (kill) { killFx(); killConfirm(); sfx.lqm(); setTimeout(() => sfx.ouch(), 120); streak++; bestStreak = Math.max(bestStreak, streak); vibrate([30, 30, 60]); streakAnnounce(); addXp(zone === 'head' ? 15 : 10); }
  else if (!fresh) { if (zone === 'head') sfx.head(); else sfx.hit(); }
  dmgNum(Math.round(amount * HP_X), zone === 'head' ? 'hs' : kill ? 'kill' : '');
  if (kind === 'grenade') toast(`قنبلتك صابت ${nameOf(target)} (${amount})`);
}
function killFx() {
  const b = document.body; b.classList.remove('winfx'); void b.offsetWidth; b.classList.add('winfx'); setTimeout(() => b.classList.remove('winfx'), 1600);
  announce('ELIMINATED', 'big win');
}
function streakAnnounce() {
  const map = { 2: 'قتل مزدوج', 3: 'قتل ثلاثي', 5: 'سلسلة ٥ — لا يوقف', 7: 'وحش الساحة', 10: 'أسطورة' };
  if (map[streak]) { announce(map[streak]); sfx.streak(); }
}
let lowHpT = null;
// سهم أحمر حوالين النص: من وين إجت الطلقة (rel بالدرجات: 0 = قدامك، 90 = يمينك، 180 = وراك)
function hitDir(rel) {
  const el = document.createElement('div'); el.className = 'hitDir'; el.style.setProperty('--a', `${Math.round(rel)}deg`);
  el.innerHTML = '<i></i>'; $('dmgLayer').appendChild(el); setTimeout(() => el.remove(), 1600);
}
window.__hitDir = hitDir;
function hurtBearing(from) {
  if (!from || !compassOk) return null;
  if (myPos) { // من مكانه بالـGPS إذا بعيد كفاية
    const cosL = Math.cos(myPos.lat * Math.PI / 180), dx = (from.lon - myPos.lon) * 111320 * cosL, dy = (from.lat - myPos.lat) * 111320;
    if (Math.hypot(dx, dy) > Math.max(10, (from.acc || 30) + (myPos.acc || 30)) * 0.6) return Math.atan2(dx, dy) * 180 / Math.PI;
  }
  return from.hd != null ? from.hd + 180 : null; // قريب: هو كان متجه عليك، يعني إنت قدامه
}
function onHurt({ by, amount, zone, kind, from }) {
  { const b = hurtBearing(from); if (b != null) hitDir(((b - heading) % 360 + 540) % 360 - 180); }
  heartbeat(); // دقات القلب لما تنضرب
  sfx.hurt(); vibrate(kind === 'grenade' ? [100, 50, 150] : 80);
  { const el = document.createElement('b'); el.className = 'hurtN'; el.textContent = Math.round(amount * HP_X); $('dmgLayer').appendChild(el); setTimeout(() => el.remove(), 900);
    const f = $('flash'); f.style.transition = 'none'; f.style.background = 'radial-gradient(ellipse at center, rgba(255,20,20,.25), #c40000 90%)'; f.style.opacity = 0.6; requestAnimationFrame(() => { f.style.transition = 'opacity .45s'; f.style.opacity = 0; setTimeout(() => { f.style.background = ''; }, 500); }); }
  const v = $('vignette'); v.style.opacity = Math.min(1, 0.35 + amount / 60);
  setTimeout(() => { v.style.opacity = me.hp < 35 && me.alive ? 0.45 : 0; }, 350);
  $('stage').classList.remove('shake'); void $('stage').offsetWidth; $('stage').classList.add('shake');
  if (zone === 'head') toast(`${nameOf(by)} صابك براسك!`);
}
function onDeath() {
  zoomOff(); endHold(); streak = 0;
  sfx.ouch(0.95); sfx.lqm(); vibrate([200, 80, 200]);
  // كل ما تموت: صوت اللقم وبعده المصري الحزين
  setTimeout(() => sfx.egy?.(), 1300);
  stopHeart();
  $('dead').hidden = false; document.body.classList.add('dead'); renderSpec(); respTick();
}
// عدّاد الرجوع للعب
let respT = 0;
function respTick() {
  clearTimeout(respT);
  if (me.alive || !playing) return;
  const left = me.respawnAt ? Math.max(0, Math.ceil((me.respawnAt - clockOff - Date.now()) / 1000)) : 0;
  const ri = $('respIn'); if (ri) ri.textContent = left;
  if (left > 0) respT = setTimeout(respTick, 250);
}
// تدوير عالأرض: وجّه الكاميرا لتحت (التلفون مسطّح) ثانية وشوي = +1 MAGAZINE. الكمبيوتر: بعد 3 ثواني لحاله
let floorT = 0, lastBeta = null, lastGamma = null;
addEventListener('deviceorientation', e => { lastBeta = e.beta; lastGamma = e.gamma; }, { passive: true });
// الهيل: +50 صحة
$('heal').addEventListener('click', () => {
  if (!playing || !me.alive || !(me.medkits > 0) || me.hp >= cfg.game.maxHp) return;
  send('heal'); sfx.swap(); vibrate([15, 40, 15]); popMsg('+' + (cfg.game.medkitHeal || 50) + ' صحة');
  const f = document.createElement('div'); f.className = 'healfx'; document.body.appendChild(f); setTimeout(() => f.remove(), 700);
});
// أغراض على الأرض: لما يخلص الطلق (أو الإسعاف والصحة ناقصة) بنستنى شوي، وبيطلع غرض على الأرض:
// وجّه الكاميرا للأسفل لتلاقيه، واكبس لتاخذه. (ما في صناديق عشوائية)
const DROP = { ammo: { wait: 4000, ico: '🔫', msg: 'في طلق مرمي على الأرض!', btn: 'اكبس لتاخذ الطلق' }, med: { wait: 9000, ico: '🩹', msg: 'في ضمادة مرمية على الأرض!', btn: 'اكبس لتاخذ الضمادة' } };
// رسمة الغرض وهو مرمي عالأرض (مخزن ورصاصات جنبه / ضمادة) — مش صندوق
const bullet = (x, y, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="-13" y="-4.5" width="17" height="9" rx="1.5" fill="url(#dp-brass)"/><path d="M4 -4.5h6a6 4.5 0 0 1 0 9H4z" fill="url(#dp-lead)"/><rect x="-14" y="-5" width="2.5" height="10" rx="1" fill="#8a6a1e"/></g>`;
const DROP_ART = {
  ammo: `<svg viewBox="0 0 220 120" aria-hidden="true"><defs><linearGradient id="dp-brass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset=".5" stop-color="#d4a237"/><stop offset="1" stop-color="#8a6a1e"/></linearGradient><linearGradient id="dp-lead" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6b07a"/><stop offset="1" stop-color="#9a5a2a"/></linearGradient><linearGradient id="dp-mag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a5f66"/><stop offset=".5" stop-color="#2c3036"/><stop offset="1" stop-color="#15181c"/></linearGradient><radialGradient id="dp-sh"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>
    <ellipse cx="110" cy="92" rx="98" ry="20" fill="url(#dp-sh)"/>
    <g transform="rotate(-8 100 70)"><rect x="46" y="54" width="108" height="30" rx="5" fill="url(#dp-mag)" stroke="#0c0e10" stroke-width="2"/><rect x="54" y="60" width="70" height="4" rx="2" fill="#7a8088" opacity=".6"/><rect x="146" y="50" width="16" height="38" rx="3" fill="#24282d"/><g transform="translate(150 52)">${bullet(0, 0, 0)}</g></g>
    ${bullet(60, 98, 20)}${bullet(150, 100, -14)}${bullet(176, 82, 70)}</svg>`,
  med: `<svg viewBox="0 0 220 120" aria-hidden="true"><defs><radialGradient id="dp-sh2"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient><linearGradient id="dp-roll" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d9dde0"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#c7cbce"/></linearGradient></defs>
    <ellipse cx="110" cy="92" rx="90" ry="18" fill="url(#dp-sh2)"/><path d="M118 80c30 4 60 2 84 8l-4 10c-26-5-54-3-84-8z" fill="#eef0f1" stroke="#c4c8cb"/>
    <ellipse cx="96" cy="70" rx="40" ry="22" fill="url(#dp-roll)" stroke="#b9bec2" stroke-width="2"/><ellipse cx="96" cy="70" rx="14" ry="8" fill="#b9bec2"/><rect x="82" y="40" width="28" height="10" rx="2" fill="#e53935" transform="rotate(-6 96 45)"/><rect x="91" y="31" width="10" height="28" rx="2" fill="#e53935" transform="rotate(-6 96 45)"/></svg>`,
};
let drop = null, dropNeedSince = { ammo: 0, med: 0 }, boxT = 0;
function needOf(k) {
  if (!playing || !me.alive) return false;
  const w = W(); if (!w) return false;
  if (practice && k === 'med') return false;
  if (k === 'ammo') return !practice && !w.melee && (me.ammo?.[me.weapon] ?? 1) <= 0 && Date.now() >= me.reloadUntil && !mags[me.weapon];
  return !(me.medkits > 0) && me.hp < cfg.game.maxHp;
}
function showDrop(k) {
  // الغرض بيطلع بمكان واحد ثابت (باتجاه معيّن بالغرفة حسب البوصلة) وبيضل هناك لحد ما تاخذه
  drop = { k, until: Date.now() + 5 * 60000, w: me.weapon, dir: compassOk ? (heading + 90 + Math.random() * 180) % 360 : null }; boxT = 0;
  $('boxMsg').querySelector('b').textContent = `${DROP[k].ico} ${DROP[k].msg}`;
  $('boxOpen').querySelector('.bx').innerHTML = DROP_ART[k]; $('boxBtn').textContent = DROP[k].btn;
  $('boxMsg').hidden = false; $('boxOpen').hidden = true;
  sfx.swap(); vibrate([30, 60, 30]);
}
function hideDrop() { drop = null; $('boxMsg').hidden = true; $('boxOpen').hidden = true; }
setInterval(() => {
  const t = Date.now();
  if (drop) {
    if (!needOf(drop.k) || t > drop.until) return hideDrop();
    if (!$('boxMsg').hidden) {
      const flat = lastBeta == null ? true : Math.abs(lastBeta) < 40 && Math.abs(lastGamma) < 40;
      let facing = true, hint = 'وجّه الكاميرا للأسفل لتجده';
      if (drop.dir != null && compassOk) {
        const d = ((drop.dir - heading + 540) % 360) - 180; // سالب = يسار، موجب = يمين
        facing = Math.abs(d) < 35;
        hint = facing ? 'هنا! وجّه الكاميرا للأسفل' : Math.abs(d) > 140 ? 'استدر للخلف ↻' : d > 0 ? 'استدر لليمين ←' : 'استدر لليسار →';
      }
      const sm = $('boxMsg').querySelector('small'); if (sm.textContent !== hint) sm.textContent = hint;
      const down = flat && facing;
      boxT = down ? boxT + 200 : Math.max(0, boxT - 200);
      const need = lastBeta == null ? 1500 : 1000;
      $('boxBar').style.width = Math.min(100, boxT / need * 100) + '%';
      if (boxT >= need) { $('boxMsg').hidden = true; $('boxOpen').hidden = false; vibrate(25); }
    }
    return;
  }
  for (const k of ['ammo', 'med']) {
    if (!needOf(k)) { dropNeedSince[k] = 0; continue; }
    if (!dropNeedSince[k]) dropNeedSince[k] = t;
    if (t - dropNeedSince[k] >= DROP[k].wait) { dropNeedSince[k] = 0; showDrop(k); break; }
  }
}, 200);
$('boxOpen').querySelector('.bx').addEventListener('click', () => $('boxBtn').click()); // كبسة عالطلق نفسه بتاخذه
$('boxBtn').addEventListener('click', () => {
  if (!drop) return;
  const k = drop.k;
  $('boxBtn').disabled = true; $('boxOpen').classList.add('opening');
  const done = ok => setTimeout(() => { $('boxBtn').disabled = false; $('boxOpen').classList.remove('opening'); hideDrop(); if (!ok) return; sfx.swap(); vibrate([20, 30, 20]); }, 350);
  if (k === 'ammo') { mags[me.weapon] = (mags[me.weapon] || 0) + 2; popMsg('+2 مخزن'); done(true); setTimeout(() => { doReload(); renderHud(); }, 400); }
  else socket.emit('pickMed', {}, res => { if (res?.ok) popMsg('+1 ضمادة'); done(!!res?.ok); });
});
function popMsg(t) { const el = document.createElement('div'); el.className = 'popMsg'; el.textContent = t; document.body.appendChild(el); setTimeout(() => el.remove(), 1600); }
// رقم الضرر طاير جنب المنظار
function dmgNum(n, cls) {
  const el = document.createElement('b'); el.className = 'dmgN ' + (cls || ''); el.textContent = n;
  el.style.setProperty('--dx', (20 + Math.random() * 50) + 'px'); el.style.setProperty('--dy', (-10 - Math.random() * 30) + 'px');
  $('dmgLayer').appendChild(el); setTimeout(() => el.remove(), 900);
}
function onRespawn() { renderSpec.manualOff = false; stopHeart(); refillMags(); $('dead').hidden = true; document.body.classList.remove('dead'); stopWatching(); sfx.spawn(); $('vignette').style.opacity = 0; }
function onRoundEnd({ round, rounds, winner, teamWins, over, nextIn }) {
  endHold(); zoomOff(); stopWatching();
  nextRoundAt = over ? 0 : Date.now() + (nextIn || 6000);
  // ربحت: VICTORY أخضر — خسرت: GAME OVER — تعادل: DRAW
  const won = winner && (winner.team != null ? winner.team === myTeam() : winner.id === meId);
  if (!over) announce(!winner ? 'DRAW' : won ? 'VICTORY' : 'GAME OVER', 'big ' + (!winner ? 'draw' : won ? 'win' : 'over'));
  // تأثير أخضر عالشاشة لما تربح
  if (won) { const b = document.body; b.classList.remove('winfx'); void b.offsetWidth; b.classList.add('winfx'); setTimeout(() => b.classList.remove('winfx'), 2200); }
  if (!over && nextIn) roundCountdown(nextIn);
  if (winner && winner.team != null) setTimeout(() => toast(`${teamWins[0]} - ${teamWins[1]}`), 1800);
  if (!winner) sfx.streak(); else if (won) { sfx.win(); setTimeout(() => line('win'), 900); } else { sfx.lose(); setTimeout(() => Math.random() < 0.5 ? sfx.funny('lose') : line('lose'), 1300); }
  // "انتهت الجولة الأولى / الثانية…" مكتوبة كبيرة بعد النتيجة
  const ORD = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة'];
  const done = `انتهت الجولة ${ORD[round - 1] || round}` + (rounds > 1 ? ` من ${rounds}` : '');
  setTimeout(() => { announce(done, 'big'); toast(done); }, over ? 300 : 1500);
  if (!over) setTimeout(() => toast(`الجولة ${ORD[round] || round + 1} بعد ${Math.max(1, Math.round((nextIn || 6000) / 1000) - 3)} ثواني…`), 3200);
}
// عدّاد واضح بين الجولات: النتيجة، وبعدين 3-2-1 (العد 3-2-1 بيجي من GAME START)
function roundCountdown(ms) {
  const el = $('nextRound'); if (!el) return;
  const end = Date.now() + ms; el.hidden = false;
  const tick = () => {
    const left = Math.ceil((end - Date.now()) / 1000);
    if (left <= 0 || playing === false) { el.hidden = true; return; }
    el.querySelector('b').textContent = left; setTimeout(tick, 200);
  };
  tick();
}
function onFeed({ killer, victim, weapon, zone }) {
  const wn = weapon === 'grenade' ? 'قنبلة' : cfg.weapons[weapon]?.name || weapon;
  const li = document.createElement('li');
  if (zone === 'head') li.className = 'hs';
  li.textContent = `${nameOf(killer)} ⟵ ${wn}${zone === 'head' ? ' · راس' : ''} ⟵ ${nameOf(victim)}`;
  $('feed').prepend(li);
  while ($('feed').children.length > 4) $('feed').lastChild.remove();
  setTimeout(() => li.remove(), 6000);
  if (victim === meId) $('deadBy').textContent = `قتلك ${nameOf(killer)} بـ${wn}${zone === 'head' ? ' (طلقة براسك)' : ''}`;
}
function onEnded({ reason, board }) {
  stopHeart();
  playing = false; endHold(); zoomOff(); releaseWake();
  const win = board[0];
  if (arguments[0].mode === 'teams' || arguments[0].mode === 'zombie') {
    const tw = arguments[0].teamWins || [0, 0];
    $('endTitle').textContent = tw[0] === tw[1] ? `تعادل ${tw[0]} - ${tw[1]}` : ((tw[0] > tw[1] ? 0 : 1) === myTeam() ? 'فريقك ربح المباراة!' : 'فريقك خسر') + ` (${tw[0]} - ${tw[1]})`;
  } else $('endTitle').textContent = win?.id === meId ? 'ربحت المباراة!' : `الفايز: ${win?.name || '-'}`;
  $('endSub').textContent = $('endTitle').textContent;
  const tw = arguments[0].teamWins || [0, 0];
  const iWon = (arguments[0].mode === 'teams' || arguments[0].mode === 'zombie') ? (tw[0] !== tw[1] && (tw[0] > tw[1] ? 0 : 1) === myTeam()) : win?.id === meId;
  $('endTitle').textContent = iWon ? 'VICTORY' : 'GAME OVER';
  $('endTitle').classList.toggle('win', iWon);
  const md = arguments[0].mode, np = board.length;
  $('endSub').textContent = (md === 'zombie' ? 'ZOMBIE INFECTION' : md === 'teams' ? 'TEAM DEATHMATCH' : md === 'duel' ? '1 VS 1' : 'FREE FOR ALL') + ` - ${np} PLAYERS`;
  $('end').classList.toggle('vic', iWon);
  // إحصائياتك بآخر المباراة + نقاط الخبرة
  addXp(20 + (iWon ? 50 : 0));
  { const mine = board.find(p => p.id === meId); const acc = mine?.shots ? Math.round(mine.hits / mine.shots * 100) : 0;
    $('myStats').innerHTML = mine ? `<span>🎯 دقتك <b>${acc}%</b></span><span>💀 قتلات <b>${mine.kills}</b></span><span>🧠 بالراس <b>${mine.heads || 0}</b></span><span>🔥 أطول سلسلة <b>${bestStreak}</b></span><span>⭐ <b>+${matchXp} XP</b></span>` : ''; }
  $('board').innerHTML = board.map((p, i) => {
    const acc = p.shots ? Math.round(p.hits / p.shots * 100) : 0;
    return `<li><span class="pos">${i + 1}</span><span class="sw" style="background:${esc(p.color)}"></span><b>${i === 0 && p.kills ? '<span class="crownk">♛ </span>' : ''}${esc(p.name)}${p.id === meId ? ' (أنت)' : ''}</b>
      <span class="stats"><span>قتل <b>${p.kills}</b></span><span>موت <b>${p.deaths}</b></span><span>طلقات <b>${p.shots}</b></span><span>إصابات <b>${p.hits}</b></span><span>راس <b>${p.heads}</b></span><span>دقة <b>${acc}%</b></span><span>جولات <b>${p.roundWins}</b></span></span></li>`;
  }).join('');
  $('dead').hidden = true; document.body.classList.remove('dead');
  // GAME OVER فوق الكاميرا، وبعدين شاشة النتيجة
  // أكثر واحد قتل بالمباراة
  { const top = board[0]; const m = $('mvp');
    if (top && top.kills > 0) { m.hidden = false; m.innerHTML = `<span class="mvpC">🏆</span><span><small>أكثر واحد قتل</small><b><i style="background:${esc(top.color)}"></i>${esc(top.name)}${top.id === meId ? ' (أنت)' : ''}</b></span><em>${top.kills} قتلة</em>`; }
    else m.hidden = true; }
  if (iWon) { announce('VICTORY', 'big win'); sfx.win(); } else { announce('GAME OVER', 'big over'); sfx.lose(); }
  // أغنية الفوز بتشتغل للكل لما تخلص كل الجولات
  setTimeout(() => { if (!winSong()) (iWon ? line('win') : sfx.funny('lose')); }, 1200);
  setTimeout(() => show('end'), 2600);
}
$('again').onclick = () => { stopWinSong(); if (practice) return goHome(); show('lobby'); renderLobby(); };
$('endHome').onclick = () => { stopWinSong(); send('leave'); goHome(); };
const nameOf = id => id === meId ? 'أنت' : esc(room?.players.find(p => p.id === id)?.name || '؟');

// ---------- واجهة اللعب ----------
const HP_X = 5; // الصحة بتنعرض من 500 (والضرر كمان ×5)
// المخازن الاحتياط: لما يخلصوا لازم تدوّر عالأرض (SCAN THE FLOOR FOR AMMO)
const MAGS = 3; let mags = {};
function refillMags() { mags = {}; for (const id of Object.keys(cfg?.weapons || {})) mags[id] = MAGS; }
function renderHud() {
  if (!cfg) return;
  const w = W(); if (!w) return;
  const a = me.ammo?.[me.weapon] ?? w.magazine;
  const reloading = Date.now() < me.reloadUntil;
  $('ammo').textContent = w.melee ? '∞' : reloading ? '··' : a;
  $('ammo').classList.toggle('low', !w.melee && a <= Math.ceil(w.magazine * 0.25));
  $('mag').textContent = w.melee ? '' : '/ ' + w.magazine;
  $('reload').disabled = !!w.melee; $('ads').disabled = !!w.melee;
  $('ads').hidden = prefs.auto && me.weapon !== 'sniper';
  const empty = !w.melee && !reloading && a <= 0 && me.alive;
  $('reloadHint').hidden = !empty || !playing;
  $('reload').classList.toggle('need', empty || (!w.melee && !reloading && a <= Math.ceil(w.magazine * 0.25)));
  $('wname').textContent = w.name;
  const hp = Math.max(0, Math.round(me.hp)), max = cfg.game.maxHp;
  $('hpBar').firstElementChild.style.width = (hp / max * 100) + '%';
  $('hpBar').firstElementChild.style.height = (hp / max * 100) + '%';
  $('hpBar').classList.toggle('low', hp < max * 0.35);
  $('hpBar').classList.toggle('mid', hp >= max * 0.35 && hp < max * 0.6);
  $('hpTxt').textContent = hp * HP_X;
  // شريط الطلقات العمودي: مربع لكل طلقة
  const segs = $('ammoSegs');
  if (w.melee) segs.innerHTML = '';
  else {
    const n = w.magazine, cur = reloading ? 0 : a;
    if (segs.childElementCount !== n) segs.innerHTML = '<i></i>'.repeat(n);
    [...segs.children].forEach((el, i) => el.classList.toggle('off', i >= cur));
  }
  if (mags[me.weapon] == null) mags[me.weapon] = MAGS;
  $('magsLeft').textContent = w.melee ? '' : (practice ? '× ∞' : `× ${mags[me.weapon]}`);
  $('scanMsg').hidden = true;
  $('nadeN').textContent = me.grenades;
  $('nade').disabled = me.grenades <= 0;
  $('healN').textContent = me.medkits || 0;
  $('heal').disabled = !(me.medkits > 0) || !me.alive || hp >= max;
  clearInterval(lowHpT);
  if (me.alive && hp < max * 0.35 && playing) { $('vignette').style.opacity = 0.45; lowHpT = setInterval(() => sfx.heartbeat(), 900); }
  else if (me.alive) $('vignette').style.opacity = 0;
}
function renderScore() {
  if (!room || !playing) return;
  const ps = room.players;
  if (teamish()) {
    const s = room.teamWins || [0, 0]; const Z = room.mode === 'zombie';
    const al = [0, 1].map(t => ps.filter(p => p.team === t && p.alive && !p.offline).length);
    const mt = myTeam();
    $('score').innerHTML = Z ? `<span class="tR${mt === 0 ? ' mine' : ''}">👤 بشر ${al[0]}</span><span class="rnd">${room.round}/${room.rounds}</span><span class="tB${mt === 1 ? ' mine' : ''}">🧟 زومبي ${al[1]}</span>`
      : `<span class="tR${mt === 0 ? ' mine' : ''}">أحمر ${s[0]}</span><span class="rnd">${room.round}/${room.rounds}</span><span class="tB${mt === 1 ? ' mine' : ''}">أزرق ${s[1]}</span>`;
    // مين معك بالفريق (باسمه ولون تيشيرته)
    const mates = ps.filter(p => p.team === mt && p.id !== meId);
    $('teamBar').hidden = false;
    $('teamBar').innerHTML = `<b class="t${mt}">${Z ? (mt ? '🧟 زومبي' : '👤 بشر') : mt ? 'الأزرق' : 'الأحمر'}</b>` + (mates.length ? mates.map(p => `<span class="${p.alive && !p.offline ? '' : 'off'}"><i style="background:${esc(p.color)}"></i>${esc(p.name)}</span>`).join('') : '<span>وحدك</span>');
  } else {
    $('teamBar').hidden = true;
    const alive = ps.filter(p => p.alive && !p.offline).length;
    const mine = ps.find(p => p.id === meId);
    const opp = room.mode === 'duel' && ps.find(p => p.id !== meId);
    $('score').innerHTML = practice ? '' : opp
      ? `<span class="mine">أنت ${mine?.roundWins ?? 0}</span><span class="rnd">${room.round}/${room.rounds}</span><span class="tR">${esc(opp.name)} ${opp.roundWins ?? 0}</span>`
      : `<span class="rnd">الجولة ${room.round}/${room.rounds}</span><span class="mine">ربحت ${mine?.roundWins ?? 0}</span>`;
  }
  $('pauseBoard').innerHTML = `<div class="brow head"><span></span><span>اللاعب</span><span>قتل</span><span>موت</span><span>طلقات</span></div>` +
    [...ps].sort((a, b) => b.kills - a.kills).map(p => `<div class="brow"><span class="sw" style="background:${esc(p.color)}"></span><span>${esc(p.name)}${p.offline ? ' · منقطع' : ''}</span><b>${p.kills}</b><b>${p.deaths}</b><b>${p.shots ?? 0}</b></div>`).join('');
}
function announce(t, cls = '') { const a = $('announce'); a.textContent = t; a.className = cls; void a.offsetWidth; a.classList.add('go'); }
function floatDmg(n, zone) {
  const lt = $('lockTag'); lt.textContent = (zone === 'head' ? 'راس! ' : '') + '-' + n; lt.classList.add('on');
  lt.dataset.mode = 'dmg';
  lt.style.color = zone === 'head' ? 'var(--gold)' : '#fff';
  clearTimeout(floatDmg.t); floatDmg.t = setTimeout(() => { lt.classList.remove('on'); lt.dataset.mode = ''; }, 700);
}
$('menuBtn').onclick = () => { renderScore(); $('stopMatch').hidden = practice || room?.host !== meId; $('pause').hidden = false; endHold(); };
$('resume').onclick = () => { $('pause').hidden = true; };
$('openSet2').onclick = () => { loadSettings(); openModal('setModal'); };
$('gameSet').onclick = () => { loadSettings(); openModal('setModal'); endHold(); };
$('stopMatch').onclick = () => { send('stop'); $('pause').hidden = true; };
$('quit').onclick = () => { $('pause').hidden = true; const code = roomCode; send('leave'); goHome(); if (code) { store.set('lastRoom', { code, t: Date.now(), quit: true }); renderRejoin(); } }; // بيقدر يرجع لنفس الغرفة من زر «ارجع»

// ---------- الرسم فوق الكاميرا (تحديد الأهداف) ----------
const fx = $('fx'), g = fx.getContext('2d');
let dpr = 1, fxLast = 0, fxClear = false;
function resizeFx() { dpr = Math.min(devKind === 'pc' ? 2 : 1.5, devicePixelRatio || 1); fx.width = innerWidth * dpr; fx.height = innerHeight * dpr; }
addEventListener('resize', resizeFx);
// بعد اللف أو التكبير المتصفح أحياناً بيعطي مقاسات قديمة: منعيد الحساب كم مرة لحد ما تثبت
function relayout() { resizeFx(); for (const d of [60, 250, 600]) setTimeout(resizeFx, d); }
for (const ev of ['orientationchange', 'fullscreenchange', 'webkitfullscreenchange', 'pageshow']) addEventListener(ev, relayout);
document.addEventListener('fullscreenchange', relayout);
window.visualViewport?.addEventListener('resize', resizeFx);
const FAR_CROP = 2;
// من صورة الفحص لبكسل الشاشة: إذا الفحص مقرّب أكتر من الصورة اللي عالشاشة (FAR_CROP) منصغّر
// الفيديو كامل عالشاشة (للقنبلة وحركة الكاميرا): بدون تقريب الفحص
function screenScale() { const vw = vis.vw || video.videoWidth || 1, vh = vis.vh || video.videoHeight || 1; return Math.max(innerWidth / vw, innerHeight / vh); }
function coverScale() { const vw = vis.vw || video.videoWidth || 1, vh = vis.vh || video.videoHeight || 1; return Math.max(innerWidth / vw, innerHeight / vh) * (cropZoom || 1) / (vis.crop || 1); }
// نسخة من الشخص بمكانه المتوقّع هلق (عشان الإطار يمشي معه وما يعلق وراه)
function shiftPose(p) {
  const [dx, dy] = predShift(p); if (!dx && !dy) return p;
  const W2 = vis.w || 1, H2 = vis.h || 1, mv = q => ({ ...q, x: q.x + dx * W2, y: q.y + dy * H2 });
  return { ...p, box: { x0: p.box.x0 + dx, x1: p.box.x1 + dx, y0: p.box.y0 + dy, y1: p.box.y1 + dy },
    head: p.head && mv(p.head), torso: p.torso && p.torso.map(mv), lm: p.lm && p.lm.map(q => ({ ...q, x: q.x + dx, y: q.y + dy })) };
}
function toScreen(nx, ny) { const s = coverScale(); return [innerWidth / 2 + (nx - 0.5) * vis.vw * s, innerHeight / 2 + (ny - 0.5) * vis.vh * s]; }
let lockInfo = { pose: -1, who: null, t: 0 };
let lockStart = 0, lastOnTarget = 0, autoAds = false;
const shotFx = [];
// طخة واقعية: لهب قصير مسنّن من فم السلاح، دخان خفيف، والفشكة بتطير من جنب السلاح
function realShot(f, age, cx, cy) {
  const [mx, my] = f.m, S = Math.min(innerWidth, innerHeight) / 400 * (f.ads ? 0.75 : 1), ang = Math.atan2(cy - my, cx - mx);
  if (age < 60) { // اللهب (لمحة)
    const a = 1 - age / 60, R = (f.big ? 46 : 34) * S;
    g.save(); g.translate(mx, my); g.rotate(f.rot); g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, R * 1.5); gr.addColorStop(0, `rgba(255,250,225,${a})`); gr.addColorStop(0.25, `rgba(255,210,110,${0.9 * a})`); gr.addColorStop(0.6, `rgba(255,120,30,${0.45 * a})`); gr.addColorStop(1, 'rgba(255,90,20,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R * 1.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = `rgba(255,225,150,${0.85 * a})`;
    for (const sp of f.spikes) { const L = R * sp.l, w = R * 0.16; g.save(); g.rotate(sp.a); g.beginPath(); g.moveTo(0, -w); g.lineTo(L, 0); g.lineTo(0, w); g.closePath(); g.fill(); g.restore(); }
    g.restore();
    g.save(); g.translate(mx, my); g.rotate(ang); g.globalCompositeOperation = 'lighter'; // لسان لقدّام
    const L2 = R * (f.big ? 3 : 2.2), g3 = g.createLinearGradient(0, 0, L2, 0); g3.addColorStop(0, `rgba(255,235,170,${a})`); g3.addColorStop(1, 'rgba(255,140,40,0)');
    g.fillStyle = g3; g.beginPath(); g.moveTo(0, -R * 0.35); g.quadraticCurveTo(L2 * 0.5, -R * 0.5, L2, 0); g.quadraticCurveTo(L2 * 0.5, R * 0.5, 0, R * 0.35); g.fill(); g.restore();
  }
  for (const p of f.smoke) { // دخان
    const t = (age - p.d) / 1000; if (t < 0 || t > 0.9) continue;
    const r = (8 + 60 * t) * S * p.s, x = mx + Math.cos(ang) * p.v * t * S + p.vx * t * S, y = my + Math.sin(ang) * p.v * t * S - 38 * t * S;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(210,210,210,${0.38 * (1 - t / 0.9)})`); gr.addColorStop(1, 'rgba(215,215,215,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const c = f.shell; if (c) { const t = (age - c.d) / 1000; if (t >= 0 && t < 0.75) { // الفشكة
    const x = c.x + c.vx * t * S, y = c.y + (c.vy * t + 900 * t * t) * S;
    g.save(); g.translate(x, y); g.rotate(c.spin * t); g.globalAlpha = Math.min(1, (0.75 - t) * 5);
    g.fillStyle = c.red ? '#b3261e' : '#d9a441'; g.fillRect(-c.l * S / 2, -c.w * S / 2, c.l * S, c.w * S);
    g.fillStyle = c.red ? '#c9a13a' : '#f3d27a'; g.fillRect(-c.l * S / 2, -c.w * S / 2, c.l * S * 0.3, c.w * S);
    g.restore(); } }
}
function drawShots(now) {
  for (let i = shotFx.length - 1; i >= 0; i--) {
    const f = shotFx[i], age = now - f.t;
    const arr = f.m ? 30 : 0; // أثر الإصابة بيبين لما توصل الطلقة (الطلقة الحقيقية ما بتنشاف)
    if (age > Math.max(220 + arr, f.m ? 1100 : 0)) { shotFx.splice(i, 1); continue; }
    const k = Math.max(0, 1 - Math.max(0, age - arr) / 220), cx = innerWidth / 2 + f.dx, cy = innerHeight / 2 + f.dy;
    if (f.m) realShot(f, age, cx, cy);
    // أثر الإصابة: دم أحمر على الجسم، أو شرار/غبار إذا ما صاب
    if (age >= arr && k > 0) for (const p of f.parts) {
      const d = (age - arr) / 1000 * p.v;
      g.fillStyle = f.hit ? `rgba(${f.head ? '255,40,40' : '200,0,0'},${k})` : `rgba(230,220,200,${k * 0.8})`;
      g.beginPath(); g.arc(cx + Math.cos(p.a) * d, cy + Math.sin(p.a) * d + d * d * 0.002, p.r * k + 0.5, 0, Math.PI * 2); g.fill();
    }
  }
}
// وين فم السلاح عالشاشة (من وين بتطلع الطلقة)
const ADS_MZ = { pistol: 46, smg: 62, rifle: 72, shotgun: 62, sniper: 120 }; // بالزوم: تحت النيشان (بكسل بصورة 1280×720)
const ADS_MZX = { pistol: -82, smg: -115, rifle: -150, shotgun: -110, sniper: -165 }; // بلال: اللهب بالزوم عالجهة الشمال، ما بيغطي العدسة
function muzzlePt() {
  if (document.body.classList.contains('ads3d')) { const s = Math.max(innerWidth / 1280, innerHeight / 720); return [innerWidth / 2 + (ADS_MZX[me.weapon] || -170) * s, innerHeight / 2 + (ADS_MZ[me.weapon] || 60) * s]; }
  const r = $('muzzle').getBoundingClientRect();
  return r.width ? [r.left + r.width / 2, r.top + r.height / 2] : [innerWidth * 0.62, innerHeight * 0.8];
}
function addShotFx(dx, dy, hit, head, melee) {
  const n = hit ? (head ? 16 : 10) : 6;
  const wid = me.weapon, ads = document.body.classList.contains('ads3d'), m = melee ? null : muzzlePt(), S0 = Math.min(innerWidth, innerHeight) / 400;
  const big = wid === 'shotgun' || wid === 'sniper', rnd = (a, b) => a + Math.random() * (b - a);
  const ej = !m ? null : ads ? [innerWidth / 2 + 60 * S0, innerHeight / 2 + 70 * S0] : [m[0] + 40 * S0, m[1] - 4 * S0]; // فتحة الفشك (ورا فم السلاح، عاليمين)
  const fx = !m ? {} : { ads, big, rot: Math.random() * Math.PI, spikes: Array.from({ length: 5 + (Math.random() * 3 | 0) }, (_, i) => ({ a: i / 6 * Math.PI * 2 + rnd(-0.3, 0.3), l: rnd(0.9, big ? 2.4 : 1.8) })),
    smoke: Array.from({ length: big ? 5 : 3 }, (_, i) => ({ d: 30 + i * 40, v: rnd(20, 60), vx: rnd(-15, 15), s: rnd(0.7, 1.3) * (big ? 1.4 : 1) })),
    shell: { x: ej[0], y: ej[1], vx: rnd(130, 210), vy: rnd(-430, -330), spin: rnd(12, 22), d: wid === 'shotgun' ? 300 : wid === 'sniper' ? 650 : 0, l: wid === 'shotgun' ? 17 : wid === 'pistol' ? 10 : 13, w: wid === 'shotgun' ? 7 : 4.2, red: wid === 'shotgun' } };
  shotFx.push({ t: performance.now(), dx, dy, hit, head, melee, m, ...fx, parts: Array.from({ length: n }, () => ({ a: Math.random() * Math.PI * 2, v: 60 + Math.random() * 180, r: 1.5 + Math.random() * 3 })) });
}
function drawFx() {
  // برا اللعب: ما منرسم 60 مرة بالثانية عالفاضي (سخونة وشحن)، منتفقّد كل نص ثانية بس
  if (!playing || document.hidden) { fxPrev = 0; setTimeout(() => requestAnimationFrame(drawFx), 500); return; }
  requestAnimationFrame(drawFx);
  // توفير بطارية وحرارة: التلفون بيرسم 30 مرة بالثانية بس (شاشات الآيفون 120Hz كانت ترسم 120 مرة)
  const tf = performance.now(); fxJankNote(tf);
  if (tf - fxLast < (devKind === 'pc' ? 0 : document.body.classList.contains('vweak') ? 50 : 33)) return;
  fxLast = tf;
  // ما في ناس ولا طلقات ولا قنبلة وكانت الشاشة فاضية: ما في داعي نرسم
  const idle = !vis.poses.length && !shotFx.length && !nadeFly && !nadeAim && !nadeBoomFx && bloom < 0.002 && !(adsOn && autoAds);
  if (idle && fxClear) return;
  fxClear = idle;
  bloom *= 0.9;
  const xh = $('xhair');
  const w = W();
  const gap = 8 + ((w?.spread || 0.01) * (adsOn ? 0.35 : 1) + bloom) * Math.min(innerWidth, innerHeight) * 0.5;
  xh.style.setProperty('--g', gap.toFixed(1) + 'px');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, innerWidth, innerHeight);
  drawShots(performance.now());
  drawNade(performance.now());
  if (!vis.w) return;
  const h = me.alive ? hitAt(0.5, 0.5) : null;
  const now = performance.now();
  if (h && (h.pose !== lockInfo.pose || now - lockInfo.t > 300)) lockInfo = { pose: h.pose, who: identify(h.pose), t: now };
  if (!h) lockInfo.pose = -1;
  xh.className = h ? (lockInfo.who?.ally ? 'ally' : lockInfo.who?.none ? '' : 'on') : '';
  // تقريب تلقائي: أول ما توجّه على عدو السلاح بيرتفع على المنظار، ولما تبعد بيرجع
  if (prefs.auto && me.weapon !== 'sniper' && !W()?.melee && me.alive) {
    const enemy = h && !lockInfo.who?.ally && !lockInfo.who?.none;
    if (enemy) { lastOnTarget = now; if (!lockStart) lockStart = now; if (!adsOn && now - lockStart > 180) { zoomOn(); autoAds = true; } }
    else { lockStart = 0; if (adsOn && autoAds && now - lastOnTarget > 700) { zoomOff(); autoAds = false; } }
  }
  const lt = $('lockTag');
  if (lt.dataset.mode === 'dmg') { /* رقم الضرر ظاهر */ }
  else if (h) {
    {
      lt.dataset.mode = 'lock';
      lt.textContent = lockInfo.who?.none ? 'ليس لاعبًا' : lockInfo.who?.unsure ? (lockInfo.who.face ? '🙂 جارٍ التعرّف على وجهه…' : '⚠ لونه يشبه لاعبًا آخر') : (lockInfo.who ? (lockInfo.who.ally ? '✋ من فريقك: ' : '') + lockInfo.who.name : 'هدف غير معروف') + (h.zone === 'head' ? ' · راس' : '');
      lt.style.color = lockInfo.who?.ally ? 'var(--ally)' : h.zone === 'head' ? 'var(--gold)' : '#fff';
      lt.classList.add('on');
    }
  } else if (lt.dataset.mode === 'lock') { lt.classList.remove('on'); lt.dataset.mode = ''; }

  vis.poses.forEach((p0, i) => {
    const p = shiftPose(p0);
    const showFrame = false; // بلال: بدون مربعات حمرا ودائرة الراس — اللعبة طبيعية
    const locked = h && h.pose === i;
    const col = locked ? (lockInfo.who?.ally ? '#39d0ff' : '#ff4d2e') : 'rgba(255,255,255,.55)';
    if (showFrame) {
    const [x0, y0] = toScreen(p.box.x0, p.box.y0), [x1, y1] = toScreen(p.box.x1, p.box.y1);
    const pad = 10, L = Math.min(22, (x1 - x0) / 4);
    g.strokeStyle = col; g.lineWidth = locked ? 3 : 2;
    g.beginPath();
    for (const [cx, cy, sx, sy] of [[x0 - pad, y0 - pad, 1, 1], [x1 + pad, y0 - pad, -1, 1], [x0 - pad, y1 + pad, 1, -1], [x1 + pad, y1 + pad, -1, -1]]) {
      g.moveTo(cx + sx * L, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + sy * L);
    }
    g.stroke();
    if (locked && p.head) {
      const [hx, hy] = toScreen(p.head.x / vis.w, p.head.y / vis.h);
      const r = p.head.r / vis.w * vis.vw * coverScale();
      g.setLineDash([4, 4]); g.beginPath(); g.arc(hx, hy, r, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    }
    }
    // اللبس والعلامة: منعرف مين الشخص كل 400ms
    let ic = idCache.get(i);
    if (!ic || now - ic.t > 400) { ic = { who: identify(i), t: now }; idCache.set(i, ic); }
    const who = ic.who;
    if (who && !practice) {
      const s0 = coverScale();
      const geo = {
        head: p.head && (() => { const [hx, hy] = toScreen(p.head.x / vis.w, p.head.y / vis.h); return { x: hx, y: hy, r: p.head.r / vis.w * vis.vw * s0, ang: p.head.ang }; })(),
        torso: p.torso && p.torso.map(q => { const [sx, sy] = toScreen(q.x / vis.w, q.y / vis.h); return { x: sx, y: sy }; }),
      };
      // الشخص بيضل متل ما هو بالواقع، ما منلبّسه إشي
      if ((marks.get(who.id) || 0) > now && geo.head) {
        const y = geo.head.y - geo.head.r * 2.4, x = geo.head.x, k = 12;
        g.fillStyle = '#ff4d2e'; g.beginPath(); g.moveTo(x, y + k); g.lineTo(x + k, y); g.lineTo(x, y - k); g.lineTo(x - k, y); g.closePath(); g.fill();
        g.fillStyle = '#fff'; g.font = '800 13px Cairo,sans-serif'; g.textAlign = 'center'; g.fillText(T('محدد'), x, y - k - 6);
      }
    }
    if (prefs.skel) {
      g.fillStyle = col;
      for (const q of p.lm) { const [sx, sy] = toScreen(q.x, q.y); g.fillRect(sx - 2, sy - 2, 4, 4); }
      if (p.torso) { g.beginPath(); p.torso.forEach((q, k) => { const [sx, sy] = toScreen(q.x / vis.w, q.y / vis.h); k ? g.lineTo(sx, sy) : g.moveTo(sx, sy); }); g.closePath(); g.stroke(); }
    }
  });
}
requestAnimationFrame(drawFx);

// المؤقت
let nextRoundAt = 0, lastBeep = -1, warned = {};
// تنبيه قبل ما تخلص اللعبة (أو الجولة): 5 دقايق، 3، دقيقة، 30 ثانية — شريط فوق + صوت إنذار
function timeWarn(sec) {
  if (practice || !room || !room.endsAt) return;
  const len = Math.max(0.5, (room.minutes || 10) / (room.rounds || 1)) * 60; // طول الجولة
  const last = (room.round || 1) >= (room.rounds || 1);
  for (const th of [300, 180, 60, 30]) {
    if (sec > th || sec <= th - 5 || warned[th] || len < th + 20) continue;
    warned[th] = 1;
    const t = th >= 60 ? (th === 60 ? 'دقيقة' : th / 60 + ' دقايق') : '30 ثانية';
    showWarn(`⏰ ضايل ${t} وبتخلص ${last ? 'اللعبة' : 'الجولة'}!`, th <= 60);
    break;
  }
}
function showWarn(text, urgent) {
  const el = $('timeWarn'); el.querySelector('b').textContent = T(text); el.classList.toggle('urgent', !!urgent);
  el.hidden = false; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  sfx.alarm(); vibrate([200, 100, 200]);
  clearTimeout(showWarn.t); showWarn.t = setTimeout(() => { el.hidden = true; }, 4200);
}
let practiceT0 = 0;
const mmss = sec => { const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60; return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m).padStart(2, '0')) + `:${String(s).padStart(2, '0')}`; };
setInterval(() => {
  if (!playing) { practiceT0 = 0; return; }
  if (practice) {
    if (!practiceT0) practiceT0 = Date.now();
    $('modeTitle').textContent = 'تدريب'; $('timerLbl').textContent = ''; $('timer').textContent = mmss(Math.floor((Date.now() - practiceT0) / 1000));
    if (Date.now() >= me.reloadUntil && $('ammo').textContent === '··') renderHud();
    return;
  }
  if (!room?.endsAt) return;
  const between = nextRoundAt > Date.now();
  const left = between ? nextRoundAt - Date.now() : Math.max(0, room.endsAt - (Date.now() + clockOff));
  const sec = Math.ceil(left / 1000);
  const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60;
  // فوق: حجم المباراة (متل 4 ضد 4)، وبالتدريب بتضل "تدريب"
  const tc = [0, 1].map(t => room.players.filter(p => p.team === t).length);
  $('modeTitle').textContent = room.mode === 'zombie' ? `🧟 ${tc[0]} بشر ضد ${tc[1]} زومبي` : room.mode === 'teams' ? `${tc[1]} ضد ${tc[0]}` : room.players.length === 2 ? '1 ضد 1' : 'الكل ضد الكل';
  $('timerLbl').textContent = between ? 'الجاية بعد' : '';
  $('timer').textContent = mmss(sec);
  $('timer').classList.toggle('hurry', !practice && !between && sec <= 10);
  // آخر 10 ثواني بس: رقم كبير بالنص + صوت، وبعدها بيوقف
  if (!between) timeWarn(sec);
  const endCd = $('endCd');
  if (!practice && !between && sec <= 10 && sec > 0) {
    if (sec !== lastBeep) { lastBeep = sec; sfx.beep(sec <= 3); endCd.textContent = sec; endCd.hidden = false; endCd.classList.remove('go'); void endCd.offsetWidth; endCd.classList.add('go'); }
  } else if (!endCd.hidden) endCd.hidden = true;
  if (Date.now() >= me.reloadUntil && $('ammo').textContent === '··') renderHud();
}, 250);
// قياس التأخير
setInterval(() => {
  if (!socket.connected || !playing || practice) return;
  const t = performance.now();
  socket.emit('ping2', t, () => { const ms = Math.round(performance.now() - t); $('ping').textContent = `${ms} ms · ${Math.round(vis.ms)} ms فحص`; });
}, 3000);

// ---------- الموقع والرادار ----------
let geoId = null, myPos = null, heading = 0, radarOthers = [], lastPosSent = 0;
function startGeo() {
  if (geoId != null || !navigator.geolocation) { if (!navigator.geolocation) $('gpsNote').textContent = 'بدون GPS'; return; }
  geoId = navigator.geolocation.watchPosition(p => {
    const c = p.coords, acc = Math.max(3, c.accuracy || 50);
    // القراءة الضعيفة (دقتها أسوأ بكثير من اللي معنا) منتجاهلها، والباقي منعمل إلها معدّل حسب الدقة
    if (myPos && myPos.acc < 25 && acc > myPos.acc * 2.5 && Date.now() - (myPos.t || 0) < 8000) return;
    if (!myPos || !myPos.t || Date.now() - myPos.t > 15000) myPos = { lat: c.latitude, lon: c.longitude, acc, t: Date.now() };
    else {
      const k = myPos.acc * myPos.acc / (myPos.acc * myPos.acc + acc * acc); // وزن القراءة الجديدة
      myPos = { lat: myPos.lat + (c.latitude - myPos.lat) * k, lon: myPos.lon + (c.longitude - myPos.lon) * k, acc: Math.max(3, Math.sqrt((1 - k)) * myPos.acc + 1), t: Date.now() };
    }
    $('gpsNote').textContent = `±${Math.round(acc)}م`;
    if (p.coords.heading != null && !isNaN(p.coords.heading) && p.coords.speed > 1 && !compassOk) heading = p.coords.heading;
    const t = Date.now();
    if (!practice && t - lastPosSent > 1000) { lastPosSent = t; socket.emit('pos', { lat: myPos.lat, lon: myPos.lon, acc: myPos.acc, hd: compassOk ? Math.round(heading) : null }); }
  }, () => { $('gpsNote').textContent = 'GPS مطفي'; }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
}
// إذا اللاعب واقف بمكانه التلفون ما بيبعث موقع جديد، فمنعيد إرسال آخر موقع كل 3 ثواني
setInterval(() => { if (playing && !practice && myPos && geoId != null && Date.now() - lastPosSent > 2500) { lastPosSent = Date.now(); socket.emit('pos', { lat: myPos.lat, lon: myPos.lon, acc: myPos.acc, hd: compassOk ? Math.round(heading) : null }); } }, 1000);
function stopGeo() { if (geoId != null) navigator.geolocation.clearWatch(geoId); geoId = null; }
let compassOk = false;
function startCompass() {
  if (startCompass.on) return; startCompass.on = true;
  // اتجاه الكاميرا الخلفية (وين التلفون مصوّب) من حساسات التلفون، مش اتجاه راس التلفون.
  // كان قبل يزيد زاوية الشاشة (90°) على البوصلة، فلما تمسك التلفون واقف بالعرض الرادار كان يلف ربع دورة
  // وتطلع مكان زميلك بجهة غلط.
  let iosOff = null, absSeen = false;
  const D = Math.PI / 180;
  const camHeading = (al, be, ga) => {
    const x = be * D, y = ga * D, z = al * D, cX = Math.cos(x), cY = Math.cos(y), cZ = Math.cos(z), sX = Math.sin(x), sY = Math.sin(y), sZ = Math.sin(z);
    const Vx = -cZ * sY - sZ * sX * cY, Vy = -sZ * sY + cZ * sX * cY; // اتجاه ظهر التلفون على الأرض
    if (Math.hypot(Vx, Vy) < 0.35) return null; // التلفون نايم: ما في اتجاه للكاميرا
    return (Math.atan2(Vx, Vy) / D + 360) % 360;
  };
  const h = (e, isAbs) => {
    if (e.alpha == null || e.beta == null) {
      if (e.webkitCompassHeading != null) { heading = e.webkitCompassHeading; compassOk = true; }
      return;
    }
    let alphaN = null;
    if (e.webkitCompassHeading != null) {
      // آيفون: alpha نسبي. منعايره بالبوصلة لما يكون التلفون شبه نايم (هناك البوصلة دقيقة)
      if (Math.abs(e.beta) < 50 && Math.abs(e.gamma) < 50) iosOff = (360 - e.webkitCompassHeading - e.alpha + 720) % 360;
      if (iosOff != null) alphaN = (e.alpha + iosOff) % 360;
    } else if (isAbs || e.absolute) { alphaN = e.alpha; absSeen = true; }
    else if (absSeen) return; // في قراءة مطلقة: ما منخلطها بالنسبية
    let hd = alphaN != null ? camHeading(alphaN, e.beta, e.gamma) : null;
    if (hd == null) {
      if (e.webkitCompassHeading != null && iosOff == null) hd = e.webkitCompassHeading; // آيفون بدون معايرة لسا
      else if (alphaN != null) hd = (360 - alphaN + (screen.orientation?.angle || 0) + 360) % 360; // التلفون نايم: راس التلفون
    }
    if (hd == null) return;
    // تنعيم بسيط عشان الرادار ما يرجف
    if (!compassOk) heading = hd; else { let d = ((hd - heading + 540) % 360) - 180; heading = (heading + d * 0.35 + 360) % 360; }
    compassOk = true;
  };
  addEventListener('deviceorientationabsolute', e => h(e, true));
  addEventListener('deviceorientation', e => h(e, false));
}
const rc = $('radar'), rg = rc.getContext('2d');
// علامة لاعب عالرادار: لون بلوزته من جوّا، وحلقة زرقا = معك، حمرا = ضدك، وأول حرف من اسمه
function radarMark(x, y, id, ally, al, far) {
  const p = room?.players.find(q => q.id === id), col = p?.color || (ally ? '#39d0ff' : '#ff4d2e');
  const r = far ? 22 : 30;
  rg.save(); rg.globalAlpha = al;
  rg.fillStyle = ally ? '#39d0ff' : '#ff3b2a'; rg.beginPath(); rg.arc(x, y, r + 9, 0, Math.PI * 2); rg.fill();
  rg.fillStyle = '#fff'; rg.beginPath(); rg.arc(x, y, r + 2.5, 0, Math.PI * 2); rg.fill();
  rg.fillStyle = col; rg.beginPath(); rg.arc(x, y, r, 0, Math.PI * 2); rg.fill();
  const [cr, cg2, cb] = hexRgb(col); const light = cr * 0.3 + cg2 * 0.59 + cb * 0.11 > 150;
  rg.fillStyle = light ? '#111' : '#fff'; rg.font = `900 ${far ? 26 : 36}px Cairo,sans-serif`; rg.textAlign = 'center'; rg.textBaseline = 'middle';
  rg.fillText(((p?.name || '?').trim()[0] || '?').toUpperCase(), x, y + 1);
  rg.restore();
}
function drawRadar() {
  setTimeout(() => requestAnimationFrame(drawRadar), !playing || document.hidden ? 1000 : document.body.classList.contains('vweak') || devKind !== 'pc' ? 150 : 66);
  if (!playing || document.hidden) return;
  const S = rc.width, C = S / 2, R = C - 4, RANGE = 60;
  rg.clearRect(0, 0, S, S);
  rg.strokeStyle = 'rgba(255,255,255,.18)'; rg.lineWidth = 2;
  for (const f of [1 / 3, 2 / 3]) { rg.beginPath(); rg.arc(C, C, R * f, 0, Math.PI * 2); rg.stroke(); }
  rg.beginPath(); rg.moveTo(C, 4); rg.lineTo(C, S - 4); rg.moveTo(4, C); rg.lineTo(S - 4, C); rg.stroke();
  // مسح دوّار
  const a = (performance.now() / 1600) % (Math.PI * 2);
  const grd = rg.createConicGradient ? rg.createConicGradient(a - 0.9, C, C) : null;
  if (grd) { grd.addColorStop(0, 'rgba(91,227,138,0)'); grd.addColorStop(0.14, 'rgba(91,227,138,.28)'); grd.addColorStop(0.15, 'rgba(91,227,138,0)'); rg.fillStyle = grd; rg.beginPath(); rg.arc(C, C, R, 0, Math.PI * 2); rg.fill(); }
  // اتجاه الشمال
  const nh = -heading * Math.PI / 180;
  rg.fillStyle = 'rgba(255,255,255,.75)'; rg.font = 'bold 26px Rajdhani,sans-serif'; rg.textAlign = 'center'; rg.textBaseline = 'middle';
  rg.fillText('N', C + Math.sin(nh) * (R - 18), C - Math.cos(nh) * (R - 18));
  if (myPos) {
    const cosL = Math.cos(myPos.lat * Math.PI / 180);
    for (const o of radarOthers.filter(x => x.ally)) {
      const dx = (o.lon - myPos.lon) * 111320 * cosL, dy = (o.lat - myPos.lat) * 111320;
      const d = Math.hypot(dx, dy); const br = Math.atan2(dx, dy) - heading * Math.PI / 180;
      const rr = Math.min(1, d / RANGE) * (R - 10);
      const x = C + Math.sin(br) * rr, y = C - Math.cos(br) * rr;
      radarMark(x, y, o.id, true, 1, d > RANGE);
      if (o.marked) { rg.strokeStyle = '#fff'; rg.lineWidth = 3; rg.beginPath(); rg.arc(x, y, 16 + 4 * Math.sin(performance.now() / 150), 0, Math.PI * 2); rg.stroke(); }
    }
  }
  // العدو: نقطة حمرا بتضوي فجأة وبتختفي
  if (myPos) {
    const cosL = Math.cos(myPos.lat * Math.PI / 180), now = performance.now();
    for (const [id, o] of enemyPings) {
      const age = now - o.t; if (age > PING_MS) { enemyPings.delete(id); continue; }
      const dx = (o.lon - myPos.lon) * 111320 * cosL, dy = (o.lat - myPos.lat) * 111320;
      const d = Math.hypot(dx, dy), br = Math.atan2(dx, dy) - heading * Math.PI / 180, rr = Math.min(1, d / RANGE) * (R - 10);
      const x = C + Math.sin(br) * rr, y = C - Math.cos(br) * rr, al = 1 - age / PING_MS;
      radarMark(x, y, id, false, Math.max(0.35, al), d > RANGE);
      if (age < 900) { const k = age / 900; rg.strokeStyle = `rgba(255,80,60,${1 - k})`; rg.lineWidth = 4; rg.beginPath(); rg.arc(x, y, 12 + k * 30, 0, Math.PI * 2); rg.stroke(); }
    }
  }
  // مكان القنبلة اللي انرمت عليك (بينبض أحمر لحد ما تنفجر)
  if (nadeWarn && Date.now() < nadeWarn.until) {
    let x = C, y = C;
    if (nadeWarn.at && myPos) {
      const cosL = Math.cos(myPos.lat * Math.PI / 180);
      const dx = (nadeWarn.at.lon - myPos.lon) * 111320 * cosL, dy = (nadeWarn.at.lat - myPos.lat) * 111320;
      const d = Math.hypot(dx, dy), br = Math.atan2(dx, dy) - heading * Math.PI / 180, rr = Math.min(1, d / RANGE) * (R - 10);
      x = C + Math.sin(br) * rr; y = C - Math.cos(br) * rr;
    }
    const ph = (performance.now() / 260) % 1;
    rg.strokeStyle = `rgba(255,60,40,${1 - ph})`; rg.lineWidth = 5; rg.beginPath(); rg.arc(x, y, 12 + ph * 40, 0, Math.PI * 2); rg.stroke();
    rg.fillStyle = '#ff3b2e'; rg.beginPath(); rg.arc(x, y, 12, 0, Math.PI * 2); rg.fill();
    rg.fillStyle = '#fff'; rg.font = 'bold 20px sans-serif'; rg.fillText('💣', x, y + 1);
  }
  // أنا بالنص
  rg.fillStyle = '#fff'; rg.beginPath(); rg.moveTo(C, C - 16); rg.lineTo(C + 11, C + 12); rg.lineTo(C, C + 6); rg.lineTo(C - 11, C + 12); rg.closePath(); rg.fill();
}
drawRadar();
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));

/* البوصلة (مش ظاهرة بالتصميم الجديد) (بتلف مع اتجاه التلفون)
const cc = $('compass'), cg = cc.getContext('2d');
function drawCompass() {
  setTimeout(() => requestAnimationFrame(drawCompass), 80);
  if (!playing) return;
  const Wd = cc.width, Hd = cc.height, span = 120; // درجات ظاهرة
  cg.clearRect(0, 0, Wd, Hd);
  cg.textAlign = 'center'; cg.textBaseline = 'alphabetic'; cg.font = 'bold 22px Rajdhani,sans-serif';
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = Math.ceil((heading - span / 2) / 5) * 5; d <= heading + span / 2; d += 5) {
    const x = Wd / 2 + (d - heading) / span * Wd, n = ((d % 360) + 360) % 360;
    const fade = 1 - Math.abs(x - Wd / 2) / (Wd / 2);
    cg.globalAlpha = Math.max(0.1, fade);
    cg.fillStyle = '#e8f4ff';
    if (names[n]) { cg.fillText(names[n], x, 24); cg.fillRect(x - 1, 34, 2, 16); }
    else cg.fillRect(x - 1, n % 15 === 0 ? 38 : 42, 2, n % 15 === 0 ? 12 : 8);
  }
  cg.globalAlpha = 1; cg.fillStyle = '#7fd6ff';
  cg.beginPath(); cg.moveTo(Wd / 2 - 7, Hd); cg.lineTo(Wd / 2 + 7, Hd); cg.lineTo(Wd / 2, Hd - 9); cg.closePath(); cg.fill();
}
drawCompass(); */

// ---------- خريطة الفريق ----------
let lmap = null, myMarker = null, mateMarkers = new Map();
$('radarBox').onclick = () => { openModal('mapModal'); sfx.sonar(); setTimeout(updateMap, 50); };
function distM(a, b) { const k = Math.cos(a.lat * Math.PI / 180); return Math.hypot((b.lon - a.lon) * 111320 * k, (b.lat - a.lat) * 111320); }
function updateMap() {
  const mates = radarOthers.filter(o => o.ally);
  $('mateList').innerHTML = mates.length ? mates.map(o => {
    const p = room?.players.find(x => x.id === o.id);
    const d = myPos ? Math.round(distM(myPos, o)) + ' م' : '';
    return `<li class="ml-ally"><span><i style="background:${p?.color || '#39d0ff'}"></i>${esc(p?.name || '؟')}</span><span dir="ltr">${d}</span></li>`;
  }).join('') : '<li>لا يظهر أحد من فريقك الآن (يجب تفعيل الموقع عندهم)</li>';
  if (!window.L || !myPos) return;
  if (!lmap) {
    lmap = L.map('map', { zoomControl: true, attributionControl: true }).setView([myPos.lat, myPos.lon], 18);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(lmap);
  }
  lmap.invalidateSize();
  const pin = (color, name, kind = 'ally') => L.divIcon({ className: 'mate-pin ' + kind, html: `<b style="background:${color}">${kind === 'me' ? '' : esc(((name || '?').replace('⚠ ', '').trim()[0] || '?').toUpperCase())}</b><span>${esc(name)}</span>`, iconSize: [34, 34], iconAnchor: [17, 17] });
  if (!myMarker) myMarker = L.marker([myPos.lat, myPos.lon], { icon: pin(prefs.color || '#ffffff', 'إنت', 'me') }).addTo(lmap);
  else myMarker.setLatLng([myPos.lat, myPos.lon]);
  const seen = new Set();
  for (const o of mates) {
    seen.add(o.id);
    const p = room?.players.find(x => x.id === o.id);
    const icon = pin(p?.color || '#39d0ff', p?.name || '؟', 'ally');
    let mk = mateMarkers.get(o.id);
    if (!mk) { mk = L.marker([o.lat, o.lon], { icon }).addTo(lmap); mateMarkers.set(o.id, mk); }
    else { mk.setLatLng([o.lat, o.lon]); mk.setIcon(icon); }
  }
  for (const [id, o] of enemyPings) {
    if (performance.now() - o.t > PING_MS) continue;
    const key = 'e' + id; seen.add(key);
    const p = room?.players.find(x => x.id === id);
    const icon = pin(p?.color || '#ff2a1a', p?.name || 'عدو', 'enemy');
    let mk = mateMarkers.get(key);
    if (!mk) { mk = L.marker([o.lat, o.lon], { icon }).addTo(lmap); mateMarkers.set(key, mk); } else mk.setLatLng([o.lat, o.lon]);
  }
  for (const [id, mk] of mateMarkers) if (!seen.has(id)) { mk.remove(); mateMarkers.delete(id); }
}
setInterval(() => { if (!$('mapModal').hidden) updateMap(); }, 1000);

// ---------- إبقاء الشاشة شغالة ----------
let wake = null;
async function requestWake() { try { wake = await navigator.wakeLock?.request('screen'); } catch {} }
function releaseWake() { try { wake?.release(); } catch {} wake = null; }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && playing) requestWake(); });

// ---------- التقاط لون التيشيرت ----------
let shirtRaw = null, shirtStream = null, shirtRgb = null, shirtT = null, shirtDone = null;
// الكاميرا بتطلّع الألوان أغمق من الحقيقة: الملوّن منفتّحه شوي (بنفس اللون) عشان يطلع متل ما بتشوفه.
// الأسود والأبيض والرمادي منخليهم متل ما هم.
function trueShirt(c) {
  const mx = Math.max(...c), mn = Math.min(...c);
  if (mx < 50 || (mx - mn) / mx < 0.3) return c; // أسود/أبيض/رمادي/بيج: متل ما هو
  const k = Math.min(1.2, 215 / mx); // تفتيح خفيف بس (كان لحد 1.45 ويطلّع ألوان غريبة)
  return k > 1 ? c.map(v => Math.round(Math.min(255, v * k))) : c;
}
$('pickShirt').onclick = async () => {
  try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch {} // أندرويد: بيوقف لحاله للسكان
  openModal('shirtModal');
  try {
    const live = camStream && camStream.getVideoTracks().some(t => t.readyState === 'live');
    shirtStream = live ? new MediaStream(camStream.getVideoTracks()) : await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, height: { ideal: 720 } }, audio: false });
    if (!live) { camStream = shirtStream; camTrack = shirtStream.getVideoTracks()[0]; }
    $('shirtCam').srcObject = shirtStream; await $('shirtCam').play();
    // منعمل معدّل لآخر 6 قراءات عشان اللون يثبت وما يرجف
    const hist = [];
    shirtT = setInterval(() => {
      const c = centerColor($('shirtCam')); if (!c) return;
      hist.push(c); if (hist.length > 6) hist.shift();
      shirtRaw = [0, 1, 2].map(k => Math.round(hist.reduce((a, h) => a + h[k], 0) / hist.length)); shirtRgb = trueShirt(shirtRaw);
      $('shirtSw').style.background = rgbHex(shirtRgb);
    }, 150);
  } catch { toast('تعذّر فتح الكاميرا'); closeShirt(); }
};
// ---------- صورة الوجه (مرة وحدة، وبتنحفظ) ----------
let faceStream = null;
function releaseRearCam() { if (!camStream) return; camStream.getVideoTracks().forEach(t => t.stop()); try { if (video.srcObject === camStream) video.srcObject = null; } catch {} camStream = null; camTrack = null; torchOn = false; }
function renderFaceBtn() { const b = $('faceBtn'); if (!b) return; const ok = !!store.get('face', null); b.classList.toggle('done', ok); b.textContent = ok ? '✅ وجهك محفوظ — إعادة' : '🙂 صوّر وجهك'; }
renderFaceBtn();
// ننزّل ملفات قارئ الوجه بالخلفية أول ما تفتح اللعبة (تنزيل بس، بدون تشغيل، فما بيعلّق) — بتصير جاهزة لخطوة الوجه
// قارئ الوجه بيتجهّز كامل بالخلفية أول ما اللعبة تفتح (كان يتحمّل بس لما تفتح السكان = 6+ ثواني استنى).
// هيك لما توصل لسكان الوجه بيكون جاهز وبياخذ ثانية. (ما منحمّله إذا إنت بنص اللعب)
// بس إذا سكان الوجه جاي بهالزيارة (مش راجع لنص مباراة): تحميله بنص اللعب بيبطّئ التصويب كم ثانية
// (كان يبلّش أول ما تنفتح الصفحة — وقت الفتح نفسه تقيل عالآيفون. هلأ بيبلّش بخطوة لون الأواعي، قبل السكان بشوي)
let faceThen = null;
// هل الكاميرا عم تعطي صورة فعلاً (مش سودا)؟
async function camLive(v, ms) {
  const c = document.createElement('canvas'); c.width = c.height = 16; const g2 = c.getContext('2d', { willReadFrequently: true }); const t0 = performance.now();
  while (performance.now() - t0 < ms) {
    if (v.videoWidth && v.readyState >= 2) {
      try { g2.drawImage(v, 0, 0, 16, 16); const d = g2.getImageData(0, 0, 16, 16).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]; if (sum / (d.length / 4) > 12) return true; } catch { return true; }
    }
    await new Promise(r => setTimeout(r, 150));
  }
  return false;
}
async function openFace(then, required) {
  faceThen = then || null;
  // أول مرة: لازم يصوّر (زر «لاحقًا» بيطلع بس إذا صار خطأ)
  $('faceClose').hidden = !!required; // إجباري كل دخلة. «لاحقًا» بيطلع بس إذا ما زبط خلال 15 ثانية (عشان ما يعلق)
  $('faceModal').querySelector('h2').textContent = required ? 'الخطوة 2: صوّر وجهك' : 'صوّر وجهك';
  try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch {} // أندرويد: بيوقف لحاله للسكان
  openModal('faceModal'); $('faceP').innerHTML = 'اتّبع الخطوات، وبيتصوّر وجهك لحاله:';
  $('faceTake').disabled = false; delete $('faceTake').dataset.tries; delete $('faceTake').dataset.busy;
  // زر «لاحقًا» بيطلع بعد 12 ثانية مهما صار (حتى لو الكاميرا علقت أو ضلت سودا)
  clearTimeout(openFace.t); openFace.t = setTimeout(() => { if (!$('faceModal').hidden) $('faceClose').hidden = false; }, 12000);
  try {
    // الآيفون ما بيقدر يشغّل كاميرتين مع بعض: منسكّر الخلفية أول ومنستنى شوي لحد ما تتسكّر فعلاً (كانت الأمامية تطلع سودا)
    releaseRearCam();
    const cam = $('faceCam'), wait = ms => new Promise(r => setTimeout(r, ms));
    for (let tryN = 0; tryN < 2; tryN++) {
      await wait(tryN ? 700 : 350);
      faceStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', height: { ideal: 480 } }, audio: false });
      cam.srcObject = faceStream; await cam.play().catch(() => {});
      loadFace().catch(() => {}); // بلّش تحميل قارئ الوجه بنفس وقت ما الكاميرا عم تشتغل (بيوفّر ثواني)
      if (await camLive(cam, 2500)) break;
      if (tryN === 0) { faceStream.getTracks().forEach(t => t.stop()); faceStream = null; cam.srcObject = null; } // سودا: منسكّرها ومنجرّب كمان مرة
    }
    if ($('faceModal').hidden) return;
    faceGuide(); // التعرّف عالوجه بيتحمّل بس بعد ما الكاميرا تشتغل (مش بنفس اللحظة، عشان ما يعلق التلفون)
  } catch { toast('تعذّر فتح الكاميرا الأمامية'); $('faceClose').hidden = false; closeFace(); }
}
// الدائرة: بيضا لحد ما يكون وجهك جوّاها وقريب، بعدين بتصير خضرا وزر «اضغط» بيشتغل
let faceGuideOn = false, faceSnap = null;
// نسخة من الصورة (رخيصة) عشان نقرأ الوجه منها بعدين بدون ما نوقّف الشاشة
function snapFrame(v, c) { const w = v.videoWidth, h = v.videoHeight; if (!w) return c; const k = Math.min(1, 480 / Math.max(w, h)); c = c || document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); return c; }
// صوت بيحكي التعليمات (للأطفال اللي ما بيقروا): من صوت التلفون نفسه، بدون ملفات
let sayLast = '', sayT = 0;
function faceSay(txt, force) {
  try {
    const ss = window.speechSynthesis; if (!ss || !txt) return Promise.resolve();
    if (!force && (txt === sayLast || performance.now() - sayT < 2600 || ss.speaking)) return Promise.resolve();
    sayLast = txt; sayT = performance.now();
    const u = new SpeechSynthesisUtterance(T(txt)); u.lang = lang === 'en' ? 'en-US' : 'ar-SA'; u.rate = lang === 'en' ? 1 : 0.95;
    const v = ss.getVoices().find(v => v.lang?.toLowerCase().startsWith(lang === 'en' ? 'en' : 'ar')); if (v) u.voice = v;
    if (force) ss.cancel();
    return new Promise(res => { u.onend = u.onerror = () => res(); ss.speak(u); setTimeout(res, 7000); });
  } catch { return Promise.resolve(); }
}
addEventListener('pointerdown', () => { try { const ss = window.speechSynthesis; if (ss && !faceSay.unlocked) { faceSay.unlocked = 1; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; ss.speak(u); } } catch {} }, { capture: true, passive: true });
async function faceGuide() {
  if (faceGuideOn) return; faceGuideOn = true;
  const ov = document.querySelector('.face-oval'), b = $('faceTake'), cam = $('faceCam');
  const set = (st, txt) => { ov.dataset.st = st; const hn = $('faceHint'); hn.textContent = st === 'ok' ? '✅ تم' : st === 'try' ? 'حط وجهك بنص الدائرة' : txt; hn.dataset.st = st; if (!b.dataset.busy) { if (st === 'ok' || st === 'try') b.dataset.ready = '1'; b.disabled = !b.dataset.ready; b.textContent = b.dataset.ready ? '📸 اضغط الآن' : txt; } };
  b.dataset.ready = '1'; faceSnap = null; set('wait', 'ضع وجهك داخل الدائرة'); // الزر شغّال من أول لحظة
  faceSay('قرّب أو بعّد التلفون، لحد ما وجهك كله يعبّي الدائرة', true);
  try { await loadFaceLite(); loadFace().catch(() => {}); } catch { set('bad', 'تعذّر التحميل — تأكد من الإنترنت'); $('faceClose').hidden = false; faceGuideOn = false; return; }
  // لازم يقرأ الوجه كامل مرتين ورا بعض (ونفس الشخص) قبل ما يحفظ — مش عين أو نص وجه
  const t0 = performance.now(); const good = []; let miss = 0; let skipShown = false;
  const VOICE = { none: 'حط وجهك جوّا الدائرة', weak: 'روح لمكان فيه ضو', far: 'قرّب التلفون من وجهك', close: 'بعّد التلفون شوي', turn: 'طلّع قدّام عالكاميرا', partial: 'خلّي وجهك كله يبيّن', left: 'زيح وجهك شوي لليسار', right: 'زيح وجهك شوي لليمين', up: 'ارفع التلفون شوي', down: 'نزّل التلفون شوي' };
  // وين لازم يتحرّك (الصورة معكوسة متل المراية)
  const where = q => { if (!q) return 'none'; const sx = 1 - q.cx; if (Math.abs(sx - 0.5) > Math.abs(q.cy - 0.5)) return sx > 0.5 ? 'left' : 'right'; return q.cy < 0.5 ? 'up' : 'down'; };
  const MSG = { left: '⬅️ زيح وجهك شوي لليسار', right: '➡️ زيح وجهك شوي لليمين', up: '⬆️ ارفع التلفون شوي', down: '⬇️ نزّل التلفون شوي', none: '📱 حط وجهك كله جوّا الدائرة (إذا قريب كتير بعّد شوي)', weak: '💡 روح لمكان فيه ضو', center: '🎯 خلّي وجهك بنص الدائرة', far: '⬆️ قرّب التلفون من وجهك', close: '⬇️ بعّد التلفون شوي', turn: '👀 طلّع قدّام عالكاميرا، لا تلف وجهك', partial: '📱 لازم يبيّن وجهك كله: الحواجب والتم والحنك' };
  const STEP = { none: 1, weak: 1, center: 2, far: 2, close: 2, partial: 2, turn: 3 };
  const mark = n => document.querySelectorAll('#faceSteps li').forEach((li, i) => { li.classList.toggle('on', i + 1 === n); li.classList.toggle('done', i + 1 < n); });
  while (!$('faceModal').hidden && faceStream) {
    if (!skipShown && performance.now() - t0 > 15000) { skipShown = true; $('faceClose').hidden = false; } // بعد 15 ثانية: «لاحقًا» عشان ما يعلق
    try {
      // فحص خفيف أول (سريع)، والفحص الكامل التقيل بس لما الوجه يكون بمكانه — عشان ما يعلق التلفون
      // فحص خفيف (كاشف الوجه بس) كل مرة، والفحص التقيل (البصمة) بس لما الوجه يكون بمكانه — عشان ما يعلق ويسخّن التلفون
      const q = cam.videoWidth ? await faceBox(cam) : null;
      const pre = !q ? 'none' : Math.abs(q.cx - 0.5) > 0.36 || Math.abs(q.cy - 0.5) > 0.38 ? 'center' : (q.w < 0.12 && q.h < 0.12) ? 'far' : (q.w > 0.75 && q.h > 0.95) ? 'close' : null;
      // قارئ البصمة (6MB) لسا عم يتحمّل (نت بطيء): ما منوقف — الدائرة بتضل تتابع وجهك بالكاشف الخفيف
      if (!pre && !faceReady()) { miss = 0; mark(3); set('bad', '👌 ممتاز، خليك ثابت… لحظة عم نجهّز'); await new Promise(r => setTimeout(r, 200)); continue; }
      let r = pre ? { why: pre } : await faceFull(cam);
      if (r.why === 'center') r = { why: where(r.cx != null ? r : q) };
      if (!r.d) faceSay(VOICE[r.why] || VOICE.none);
      if (!r.d) { if (++miss >= 2) good.length = 0; set(good.length ? 'bad' : 'bad', good.length ? '👌 ممتاز، خليك ثابت…' : MSG[r.why] || MSG.none); if (!good.length) mark(STEP[r.why] || 1); } // قراءة وحدة غلط ما بترجّعه من الأول
      else {
        if (good.length && faceDist(good[good.length - 1], r.d) > 0.5) good.length = 0; // مش نفس الوجه: من الأول
        miss = 0; good.push(r.d); if (good.length < 2) faceSay('ممتاز، خليك ثابت');
        mark(good.length >= 2 ? 4 : 3); set(good.length >= 2 ? 'ok' : 'bad', good.length >= 2 ? '✅ تم' : '👌 ممتاز، خليك ثابت…');
        if (good.length >= 2 || r.score >= 0.55) { // وجه واضح: قراءة وحدة بتكفي
          const avg = good[0].map((_, k) => Math.round(good.reduce((a, d) => a + d[k], 0) / good.length * 1000) / 1000);
          store.set('face', avg); renderFaceBtn(); if (roomCode) send('profile', { face: avg });
          vibrate?.(30); toast('تم حفظ وجهك ✅'); faceSay('تمام! حفظنا وجهك', true); await new Promise(r => setTimeout(r, 450)); closeFace(); break;
        }
      }
    } catch (e) { console.warn(e); set('bad', MSG.none); }
    await new Promise(r => setTimeout(r, 150)); // استراحة للتلفون بين فحص وفحص
  }
  faceGuideOn = false;
}
const sideways = () => matchMedia('(orientation:landscape) and (pointer:coarse) and (max-height:540px)').matches; // تلفون بالعرض
function closeFace() { try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch {} faceStream?.getTracks().forEach(t => t.stop()); faceStream = null; try { $('faceCam').srcObject = null; } catch {} $('faceModal').hidden = true; $('faceClose').hidden = false; const t = faceThen; faceThen = null; if (t) setTimeout(t, 0); }
$('faceBtn').onclick = () => { sfx.click?.(); openFace(); };
$('faceClose').onclick = closeFace;
$('faceTake').onclick = () => {
  return; // الوجه بيتسجّل لحاله بس لما يبيّن كامل (faceGuide)
  const b = $('faceTake'); if (b.dataset.busy) return; b.dataset.busy = '1';
  // كبسة وحدة بتكفي: منصوّر هلق ومنكمّل فوراً، وقراءة الوجه بتصير بالخلفية
  const shots = [faceSnap, snapFrame($('faceCam'))].filter(Boolean);
  faceSnap = null; delete b.dataset.busy; vibrate?.(30); toast('📸 تم! جارٍ حفظ وجهك…', 1800); closeFace();
  (async () => {
    try {
      await loadFace();
      const got = [];
      for (const c of shots) { const d = await faceDescriptor(c).catch(() => null); if (d) got.push(d); }
      if (got.length) {
        const avg = got[0].map((_, i) => Math.round(got.reduce((a, d) => a + d[i], 0) / got.length * 1000) / 1000);
        store.set('face', avg); renderFaceBtn(); if (roomCode) send('profile', { face: avg });
        toast('تم حفظ وجهك ✅');
      } else toast('ما انقرأ وجهك بوضوح — بتقدر تعيده من الغرفة', 3500);
    } catch (e) { console.warn(e); }
  })();
};
function closeShirt() { try { if ($('devModal').hidden || !$('devModal').classList.contains('colorstep')) screen.orientation?.lock?.('landscape').catch(() => {}); } catch {} const d = shirtDone; shirtDone = null; setTimeout(() => d?.(), 0); clearInterval(shirtT); shirtStream = null; try { $('shirtCam').srcObject = null; } catch {} $('shirtModal').hidden = true; }
$('shirtClose').onclick = closeShirt;
$('shirtTake').onclick = () => {
  if (shirtRgb) { prefs.color = rgbHex(shirtRgb); store.set('color', prefs.color); store.set('rawColor', shirtRaw ? rgbHex(shirtRaw) : null); store.set('colorSet', true); store.set('shirtAt', Date.now()); renderSwatches(); if (roomCode) send('profile', { color: prefs.color, raw: store.get('rawColor', null) }); toast('تم حفظ لون أواعيك ✅', 2200); }
  closeShirt();
};

// ---------- المشاهدة ----------
let watching = null, specWatchers = 0;
function renderSpec() {
  if (!room || me.alive) return;
  const out = room.death === 'out' && room.mode !== 'duel' && room.mode !== 'zombie';
  const can = room.players.filter(p => p.id !== meId && p.alive && !p.offline && (teamish() ? p.team === myTeam() : out));
  // طالع من الجولة: منبلّش نفرّجه لحاله على أول واحد من فريقه
  if (out && !watching && can.length && !renderSpec.manualOff) { watching = can[0].id; send('spectate', watching); $('dead').classList.add('watching'); }
  $('dead').querySelector('.wait').innerHTML = out ? 'خرجت من هالجولة — تفرّج على فريقك لحد ما تخلص' : 'انتظر… تعود للعب بعد <b id="respIn">5</b> ثواني';
  $('specList').innerHTML = !teamish() && !out ? '<span>المشاهدة بوضع الفرق (على فريقك)</span>' : can.length
    ? can.map(p => `<button type="button" data-spec="${esc(p.id)}" aria-pressed="${p.id === watching}"><i style="background:${esc(p.color)}"></i>${esc(p.name)}</button>`).join('') + (watching ? '<button type="button" data-spec="">إيقاف</button>' : '')
    : '<span>لا يوجد لاعب حي لمشاهدته</span>';
}
$('specList').addEventListener('click', e => {
  const b = e.target.closest('[data-spec]'); if (!b) return;
  const id = b.dataset.spec || null;
  renderSpec.manualOff = !id;
  watching = id; send('spectate', id);
  $('dead').classList.toggle('watching', !!id);
  if (!id) $('specView').hidden = true;
  renderSpec();
});
function stopWatching() { $('specTag')?.remove(); if (watching) send('spectate', null); watching = null; $('specView').hidden = true; $('dead').classList.remove('watching'); }
// لما حدا عم يتفرج علي: ببعث لقطات صغيرة من كاميرتي (5 بالثانية)
const shot = document.createElement('canvas');
setInterval(() => {
  if (!specWatchers || !playing || !me.alive || practice || !video.videoWidth) return;
  const w = 400, h = Math.round(w * video.videoHeight / video.videoWidth);
  shot.width = w; shot.height = h;
  shot.getContext('2d').drawImage(video, 0, 0, w, h);
  shot.toBlob(b => b && b.arrayBuffer().then(a => socket.volatile.emit('frame', a)), 'image/jpeg', 0.6);
}, 200);

// ---------- التحديد واللاسلكي ----------
const marks = new Map();
// كبسة الإيم (يمين): تكبير/تصغير الإيم بس، بدون ما يلزم يكون في حدا (وما بتكشف العدو لحدا).
// AIM: امسك = تصويب، وافلت = برجع. كبسة سريعة = بيضل مصوّب لحد الكبسة الجاية
{
  let t0 = 0, was = false;
  const mb = $('markBtn');
  mb.addEventListener('pointerdown', e => {
    e.preventDefault(); if (W()?.melee) return toast('لا يوجد تقريب مع السكين');
    try { mb.setPointerCapture(e.pointerId); } catch {}
    t0 = performance.now(); was = adsOn; autoAds = false; if (!adsOn) zoomOn(); sfx.click?.();
  });
  const up = () => { if (!t0) return; const held = performance.now() - t0; t0 = 0; if (held > 280 || was) zoomOff(); mb.classList.toggle('on', adsOn); };
  mb.addEventListener('pointerup', up); mb.addEventListener('pointercancel', up);
}
let leadMode = false;
function amLeader() { return !!room && room.mode === 'teams' && room.players.length > 2 && room.leaders?.[myTeam()] === meId; }
function renderComms() {
  if (!room) return;
  const duel = room.players.length === 2;          // واحد ضد واحد: ما في قائد
  const teams = room.mode === 'teams' && !duel;
  const lead = teams && amLeader();
  if (!lead) leadMode = false;
  $('talkTeamLbl').textContent = duel ? 'خصمك' : !teams ? 'الكل' : lead ? (leadMode ? 'قائد العدو' : 'فريقي / العدو') : 'فريقي';
  $('talkLead').disabled = !lead;
  $('talkLead').classList.toggle('enemy', leadMode);
  $('comms').classList.toggle('enemy', leadMode);
}
let talkCoolUntil = 0, talkSince = 0, talkLast = 0, talkTick = null;
const talkMax = () => (cfg?.game?.talkMaxSec || 20) * 1000, talkCool = () => (cfg?.game?.talkCoolSec || 10) * 1000;
function talkBadge(t) { let b = $('talkTeam').querySelector('.tk-t'); if (!b) { b = document.createElement('i'); b.className = 'tk-t'; $('talkTeam').append(b); } b.textContent = t; b.hidden = !t; }
function startCoolUI() {
  clearInterval(talkTick); $('talkTeam').classList.add('cool');
  talkTick = setInterval(() => { const l = Math.ceil((talkCoolUntil - Date.now()) / 1000); if (l <= 0) { clearInterval(talkTick); talkBadge(''); $('talkTeam').classList.remove('cool'); } else talkBadge(l + 's'); }, 250);
}
socket.on('talkBusy', ({ by }) => { $('talkTeam').dispatchEvent(new Event('talkoff')); vibrate(60); toast(`${nameOf(by)} يتكلم الآن، انتظر حتى ينتهي`); });
socket.on('talkCool', ({ ms }) => { talkCoolUntil = Date.now() + ms; $('talkTeam').dispatchEvent(new Event('talkoff')); startCoolUI(); });
function bindTalk(btn, chFn) {
  let holding = false;
  const down = async e => {
    e.preventDefault();
    if (Date.now() < talkCoolUntil) { vibrate(40); return toast(`انتظر ${Math.ceil((talkCoolUntil - Date.now()) / 1000)} ثوانٍ ثم تكلّم`); }
    holding = true;
    if (Date.now() - talkLast > 3000) talkSince = Date.now();
    clearInterval(talkTick);
    talkTick = setInterval(() => {
      const left = Math.ceil((talkMax() - (Date.now() - talkSince)) / 1000);
      talkBadge(left > 0 ? left + '' : '');
      if (left <= 0) { talkCoolUntil = Date.now() + talkCool(); up(); startCoolUI(); toast('انتهى وقتك، انتظر ' + talkCool() / 1000 + ' ثواني'); }
    }, 250);
    btn.classList.add('on'); vibrate(10);
    await initVoice(getCtx);
    const ok = await startTalk(chFn(), m => socket.emit('voice', m));
    if (!ok) { btn.classList.remove('on'); holding = false; clearInterval(talkTick); talkBadge(''); return toast('المايك غير مسموح. اسمح به من إعدادات المتصفح (القفل بجانب الرابط)'); }
    if (!holding) { stopTalk(); socket.emit('talkEnd'); } // فلت الزر قبل ما يجهز المايك
  };
  const up = () => { if (!holding) return; holding = false; talkLast = Date.now(); if (Date.now() >= talkCoolUntil) { clearInterval(talkTick); talkBadge(''); } stopTalk(); btn.classList.remove('on'); socket.emit('talkEnd'); };
  // كبسة وحدة بتشغّل اللاسلكي، وكبسة ثانية بتطفيه (وبعد 20 ثانية بيطفي لحاله وبيستريح 10 ثواني)
  // كبسة وحدة بتشغّل وكبسة بتطفّي؛ الكبسات المتلاحقة (أقل من نص ثانية) منتجاهلها عشان ما يصير تشويش
  let lastTap = 0;
  btn.addEventListener('pointerdown', e => { e.preventDefault(); const t = Date.now(); if (t - lastTap < 500) return; lastTap = t; if (holding) up(); else if (btn.id === 'talkTeam' && talkNeedPick() && e.isTrusted) talkPick(); else down(e); });
  btn.addEventListener('talkstart', () => { if (!holding) down({ preventDefault() {} }); });
  btn.addEventListener('talkoff', up);
  btn.addEventListener('contextmenu', e => e.preventDefault());
}
// القائد بيختار: يحكي مع فريقه أو مع قائد العدو (كبسة على "فريقي / العدو")
const talkCh = () => teamish() && room.players.length > 2 ? (leadMode && amLeader() ? 'leaders' : 'team') : 'all';
bindTalk($('talkTeam'), talkCh);
// باللابتوب/الكمبيوتر: امسك زر T (أو V) عالكيبورد واحكي
{
  const tb = $('talkTeam'); let kd = false;
  addEventListener('keydown', e => { if (kd || e.repeat || !playing || !/^(t|v|ف|ر)$/i.test(e.key) || e.target.closest?.('input,textarea')) return; kd = true; if (!tb.classList.contains('on')) tb.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 99, bubbles: true })); });
  addEventListener('keyup', e => { if (!kd || !/^(t|v|ف|ر)$/i.test(e.key)) return; kd = false; tb.dispatchEvent(new Event('talkoff')); });
}
$('talkLead').onclick = () => { if (!amLeader()) return; leadMode = true; $('talkLead').classList.remove('incoming'); renderComms(); sfx.click(); $('talkTeam').dispatchEvent(new Event('talkstart')); }; // العدو بيحكي: كبسة وبترد عليه
// اللاسلكي: بتكبس عليه ← بيطلعلك تختار «فريقي» ولا «العدو» ← بعدها بيفتح المايك (القائد بس بيقدر يحكي مع العدو)
const talkNeedPick = () => teamish() && room?.players.length > 2 && amLeader();
function talkPick() {
  let m = $('talkPick');
  if (!m) {
    m = document.createElement('div'); m.id = 'talkPick';
    m.innerHTML = `<button type="button" data-ch="team"><span>👥</span>فريقي</button><button type="button" data-ch="enemy"><span>⚔️</span>العدو</button>`;
    $('game').append(m);
    m.addEventListener('click', e => { const b = e.target.closest('[data-ch]'); if (!b) return; leadMode = b.dataset.ch === 'enemy'; m.hidden = true; renderComms(); sfx.click(); $('talkTeam').dispatchEvent(new Event('talkstart')); });
    addEventListener('pointerdown', e => { if (!m.hidden && !e.target.closest('#talkPick,#talkTeam')) m.hidden = true; }, true);
  }
  const r = $('talkTeam').getBoundingClientRect(), left = r.left < innerWidth / 2;
  m.style.top = Math.max(8, r.top) + 'px';
  m.style.left = left ? r.right + 8 + 'px' : 'auto'; m.style.right = left ? 'auto' : innerWidth - r.left + 8 + 'px';
  m.hidden = false; sfx.click();
  clearTimeout(talkPick.t); talkPick.t = setTimeout(() => { m.hidden = true; }, 5000);
}
// نجهز تشغيل اللاسلكي المستلم من أول كبسة
document.addEventListener('pointerdown', () => initVoice(getCtx));
// ممنوع الزوم بالغلط (الآيباد/الآيفون بيتجاهلوا user-scalable): منمنع حركة القرص والدبل تاب
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1 || (e.scale && e.scale !== 1)) e.preventDefault(); }, { passive: false });
let lastTouchEnd = 0;
document.addEventListener('touchend', e => { const n = Date.now(); if (n - lastTouchEnd < 320 && !e.target.closest('button,input,select,textarea,a,label,[role=button]')) e.preventDefault(); lastTouchEnd = n; }, { passive: false });
document.addEventListener('touchend', () => wakeAudio(), { passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) wakeAudio(); });
// الدور مع غيرك: استنى لحد ما يخلص وبعدين بيوصل صوتك لحاله
socket.on('floorBusy', ({ by }) => {
  const el = $('talking'); el.textContent = `⏳ انتظر… ${nameOf(by)} يتكلم`; el.style.color = 'var(--gold)';
  el.classList.add('on'); clearTimeout(talkT); talkT = setTimeout(() => el.classList.remove('on'), 1200); vibrate([20, 40, 20]);
});
let talkT;
function showTalker(id, ch) {
  const el = $('talking');
  el.textContent = `🎙 ${nameOf(id)}${ch === 'leaders' ? ' (قائد العدو)' : ''}`;
  el.style.color = ch === 'leaders' ? 'var(--gold)' : '#fff';
  el.classList.add('on'); clearTimeout(talkT); talkT = setTimeout(() => el.classList.remove('on'), 400);
}

// ---------- شرح الأزرار (أول مرة بس، وكل خطوة لازم يكبس "تم") ----------
const COACH = [
  ['fire', 'زر الإطلاق', 'ضع الدائرة على خصمك واضغط هنا. اضغط مطوّلًا للإطلاق المتواصل.'],
  ['markBtn', 'التصويب', 'اضغط لتقريب الصورة وإظهار عدسة السلاح، واضغط مرة ثانية للرجوع.'],
  ['reload', 'التعبئة', 'اضغط هنا لتعبئة المخزن.'],
  ['heal', 'العلاج', 'يعيد لك الصحة. معك علاجان في كل حياة.'],
  ['nade', 'القنبلة', 'ضغطة سريعة لرميها، أو اسحب لتختار مكان سقوطها.'],
  ['weapons', 'الأسلحة', 'اختر سلاحك من هنا.'],
  ['talkTeam', 'اللاسلكي', 'اضغط لتتكلم، واضغط مرة ثانية لتتوقف.'],
  ['radarBox', 'الرادار', 'يُظهر مكان فريقك. اضغط عليه لفتح الخريطة.'],
  ['lightBtn', 'الفلاش', 'يشغّل ضوء الهاتف في المكان المظلم.'],
  ['menuBtn', 'خروج', 'اكبس الباب لتطلع من اللعبة أو توقّف.'],
  ['gameSet', 'الإعدادات', 'الصوت والجودة وباقي الإعدادات.'],
];
function startCoach() {
  if (!playing || !$('coach').hidden) return;
  const steps = COACH.filter(([id]) => { const el = $(id); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; });
  if (!steps.length) return;
  let i = 0; const box = $('coach'), ring = box.querySelector('.co-ring'), tip = box.querySelector('.co-tip');
  box.hidden = false;
  const place = () => {
    const [id, t, d] = steps[i], r = $(id).getBoundingClientRect(), pad = 8;
    Object.assign(ring.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
    box.querySelector('.co-n').textContent = `${i + 1} من ${steps.length}`;
    box.querySelector('.co-t').textContent = t; box.querySelector('.co-d').textContent = d;
    box.querySelector('.co-ok').textContent = i === steps.length - 1 ? 'تم، لنلعب ✓' : 'تم ✓';
    // الشرح بيطلع بالمكان الفاضي جنب الزر
    const tw = tip.offsetWidth, th = tip.offsetHeight, cx = r.left + r.width / 2;
    let left = cx < innerWidth / 2 ? r.right + 18 : r.left - tw - 18;
    let top = Math.min(innerHeight - th - 10, Math.max(10, r.top + r.height / 2 - th / 2));
    if (left < 10 || left + tw > innerWidth - 10) { left = Math.min(innerWidth - tw - 10, Math.max(10, cx - tw / 2)); top = r.top > innerHeight / 2 ? r.top - th - 18 : r.bottom + 18; }
    tip.style.left = left + 'px'; tip.style.top = Math.max(10, top) + 'px';
  };
  box.querySelector('.co-ok').onclick = () => {
    sfx.click?.(); i++;
    if (i >= steps.length) { box.hidden = true; store.set('coachDone', true); toast('أنت جاهز للعب!'); return; }
    place();
  };
  place();
  addEventListener('resize', () => { if (!box.hidden) place(); });
}

// ---------- وضع التدريب (بدون سيرفر) ----------
function practiceServer(ev, data) {
  const w = W();
  if (ev === 'reload') setTimeout(() => { me.ammo[me.weapon] = w.magazine; me.reloadUntil = 0; renderHud(); }, reloadMsOf(me.weapon));
  if (ev === 'shoot' && data.target) {
    const mult = data.zone === 'head' ? w.headMult : data.zone === 'limb' ? w.limbMult : 1;
    let amount = Math.min(cfg.game.maxHitDamage, Math.round(w.damage * mult * (data.pellets || 1)));
    if (data.zone === 'head' && !w.melee) amount = w.headKill ? cfg.game.maxHitDamage : Math.min(cfg.game.headshotMax ?? 90, Math.max(cfg.game.headshotDamage ?? 50, w.damage * (data.pellets || 1) * 2));
    onHitConfirm({ target: 'dummy', amount, zone: data.zone, kind: me.weapon, kill: amount >= cfg.game.maxHitDamage });
  }
  if (ev === 'grenadeBoom') for (const h of data.hits) { const amount = Math.round(cfg.grenade.maxDamage * h.k); onHitConfirm({ target: h.target, amount, zone: 'blast', kind: 'grenade', kill: amount >= cfg.game.maxHitDamage }); }
  if (ev === 'leave') { practice = false; }
}

// إعدادات أولية من السيرفر لو ما وصلت بالسوكيت
fetch('/api/config').then(r => r.json()).then(c => { if (!cfg) { cfg = c; buildWeapons(); } }).catch(() => {});

// ---------- تسجيل اللقطات ----------
{
  const btn = $('recBtn'), sv = $('recSave'); let clip = null, svT = 0;
  if (!canRecord()) btn.hidden = true;
  const fmt = n => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
  const stop = async (byTap) => {
    btn.setAttribute('aria-pressed', 'false'); btn.classList.remove('on'); $('recTime').textContent = '';
    const r = await stopRec(); if (!r || !r.blob.size) return toast('ما انحفظ شي');
    clip = r.blob; sv.textContent = `💾 احفظ اللقطة (${r.sec} ث)`;
    // أول ما يوقف التسجيل: منفتح الحفظ لحاله (على الآيفون بتطلع «حفظ الفيديو» ← بتنزل عالصور)
    if (byTap === true) {
      const res = await saveClip(clip).catch(() => 'fail');
      if (res === 'shared' || res === 'download') { toast(res === 'shared' ? 'اختار «حفظ الفيديو» ✅' : 'انحفظت اللقطة ✅'); return; }
    }
    sv.hidden = false; clearTimeout(svT); svT = setTimeout(() => { sv.hidden = true; }, 20000);
  };
  btn.onclick = () => {
    sfx.click?.();
    if (recording()) return stop(true);
    const ok = startRec({
      video, fx: $('fx'), gun: $('gunImg'), mid: $('midGun').lastElementChild, ads: $('adsGun'), audio: recAudio,
      hud: () => { const mp = room?.players.find(p => p.id === meId); return `❤ ${Math.max(0, Math.round((me.hp || 0) * 5))}    ☠ ${mp?.kills || 0}`; },
      onTick: s => { $('recTime').textContent = fmt(s); if (s >= 180) stop(); } // أقصى شي 3 دقايق
    });
    if (!ok) return toast('التسجيل مش مدعوم على هاد المتصفح');
    sv.hidden = true; btn.setAttribute('aria-pressed', 'true'); btn.classList.add('on'); $('recTime').textContent = '00:00'; toast('بلّش التسجيل — اكبس الزر مرة ثانية لتوقف');
  };
  sv.onclick = async () => { if (!clip) return; const r = await saveClip(clip); if (r !== 'cancel') { sv.hidden = true; toast(r === 'shared' ? 'اختار «حفظ الفيديو» ✅' : 'انحفظت اللقطة ✅'); } };
  // لما تطلع من اللعب: منوقف التسجيل لحاله
  setInterval(() => { if (recording() && !$('game').classList.contains('on')) stop(); }, 1000);
}

// ---------- اللغة: عربي / English ----------
for (const id of ['langBtn', 'langBtn2', 'langBtn3']) { const b = $(id); if (!b) continue; b.querySelector('b').textContent = lang === 'en' ? 'عربي' : 'English'; b.onclick = () => { sfx.click?.(); setLang(lang === 'en' ? 'ar' : 'en'); }; }

// ---------- اختيار اللغة: أول مرة بس، بعد كبسة START ----------
function askLang() {
  return new Promise(done => {
    const m = $('langModal'); m.hidden = false;
    const guess = localStorage.getItem('tt.lang') ? lang : (/^ar\b/i.test(navigator.language || '') ? 'ar' : 'en');
    m.querySelectorAll('[data-l]').forEach(b => { b.classList.toggle('on', b.dataset.l === guess); b.onclick = () => {
      sfx.click?.(); store.set('langAsked', true); m.hidden = true;
      if (b.dataset.l === 'en') liveEn(); else if (lang !== 'ar') return setLang('ar');
      document.querySelectorAll('.lang-chip b, #langBtn2 b').forEach(x => x.textContent = lang === 'en' ? 'عربي' : 'English');
      done();
    }; });
  });
}
// اللعبة جهزت: شاشة التحميل بتختفي
window.__bootDone?.();
// قارئ الوجه: منزّل ملفاته (تنزيل بس، بدون تشغيل — ما بيعلّق التلفون) بعد ما الصفحة تفتح بشوي،
// عشان لما تفتح تصوير الوجه يكون جاهز فوراً حتى لو النت بطيء
setTimeout(() => { const go = () => ['face-api.esm.js', 'tiny_face_detector_model.bin', 'face_landmark_68_tiny_model.bin', 'face_recognition_model.bin'].forEach(f => fetch('/vendor/face/' + f, { priority: 'low' }).catch(() => {})); window.requestIdleCallback ? requestIdleCallback(go, { timeout: 3000 }) : go(); }, 4000);
