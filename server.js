// خادم لعبة "طخطخة" — غرف متعددة، حساب الضرر على السيرفر، ولوحة تحكم للمدير.
'use strict';
const path = require('path');
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const compression = require('compression');
const { Server } = require('socket.io');

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const CONFIG_PATH = process.env.CONFIG_PATH || path.join(__dirname, 'config.json');
const DEFAULT_CONFIG = require('./config.default.json');

// ---------- الإعدادات (قابلة للتعديل من لوحة المدير) ----------
let config = loadConfig();
function loadConfig() {
  try {
    const saved = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    return mergeConfig(DEFAULT_CONFIG, saved);
  } catch {
    return structuredClone(DEFAULT_CONFIG);
  }
}
function mergeConfig(base, over) {
  const out = structuredClone(base);
  if (!over || typeof over !== 'object') return out;
  if (over.game) for (const k of Object.keys(out.game)) if (typeof over.game[k] === typeof out.game[k]) out.game[k] = over.game[k];
  if (over.grenade) for (const k of Object.keys(out.grenade)) if (typeof over.grenade[k] === typeof out.grenade[k]) out.grenade[k] = over.grenade[k];
  if (over.weapons) for (const id of Object.keys(out.weapons)) {
    const w = over.weapons[id];
    if (!w) continue;
    for (const k of Object.keys(out.weapons[id])) if (typeof w[k] === typeof out.weapons[id][k]) out.weapons[id][k] = w[k];
  }
  return out;
}
// تسجيل الدخول بجوجل: بيشتغل لما تحط GOOGLE_CLIENT_ID بإعدادات Render (Environment)
const GOOGLE_CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || '').trim();
function publicConfig() {
  return { game: config.game, grenade: config.grenade, weapons: config.weapons, maintenance: config.game.maintenance, googleClientId: GOOGLE_CLIENT_ID || null };
}

// ---------- HTTP ----------
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));
// ضغط الملفات (أهمها محرك التصويب 15MB بيصير تقريباً ثلثه): التحميل أسرع بكثير
app.use(compression({ threshold: 1024, filter: (req, res) => /\.(wasm|js|mjs|css|html|json|svg)$/.test(req.path) || req.path === '/' || compression.filter(req, res) }));
// عشان جوجل يلاقي اللعبة لما حدا يكتب "طخطخة"
app.get('/robots.txt', (req, res) => res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: https://${req.get('host')}/sitemap.xml\n`));
app.get('/sitemap.xml', (req, res) => res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://${req.get('host')}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url></urlset>`));
app.use('/vendor/leaflet', express.static(path.join(__dirname, 'node_modules/leaflet/dist'), { maxAge: '30d' }));
app.use('/vendor/mediapipe', express.static(path.join(__dirname, 'node_modules/@mediapipe/tasks-vision'), { maxAge: '30d', immutable: true }));
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders(res, p) {
    if (p.includes(path.sep + 'vendor' + path.sep + 'face' + path.sep)) res.setHeader('Cache-Control', 'public, max-age=2592000'); // مكتبة الوجه (8MB) بتنحفظ عالتلفون، الدخول التاني فوري
    else if (p.endsWith('.task')) res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
    else res.setHeader('Cache-Control', 'no-cache');
  }
}));
app.get('/api/config', (_req, res) => res.json(publicConfig()));
// بنتأكد من جوجل إنه الدخول حقيقي، وبنرجّع رقم الحساب الثابت (sub) والاسم والصورة
// نسخة احتياطية من إعدادات اللاعب (الحساب، الجهاز...) بكوكي طويلة العمر، عشان ما يرجع ينسأل
app.get('/api/top', (_req, res) => {
  const d = new Date().toISOString().slice(0, 10); if (d !== topDay) { topDay = d; top = new Map(); }
  res.json([...top.values()].sort((a, b) => b.kills - a.kills || b.wins - a.wins).slice(0, 10));
});
app.post('/api/remember', (req, res) => {
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  const v = encodeURIComponent(JSON.stringify(b));
  if (v.length > 3500) return res.status(413).end();
  res.cookie('ttb', v, { maxAge: 2 * 365 * 864e5, sameSite: 'lax', secure: req.secure || req.get('x-forwarded-proto') === 'https', path: '/', encode: x => x });
  res.status(204).end();
});
// الأسماء ما بتتكرر: كل اسم إله صاحب واحد (رقم الحساب)
const NAMES_PATH = path.join(__dirname, 'names.json');
let names = {}; try { names = JSON.parse(fs.readFileSync(NAMES_PATH, 'utf8')) || {}; } catch {}
const normName = n => String(n || '').trim().replace(/\s+/g, ' ').toLowerCase().slice(0, 16);
let namesT = null;
function saveNames() { clearTimeout(namesT); namesT = setTimeout(() => { try { fs.writeFileSync(NAMES_PATH, JSON.stringify(names)); } catch {} }, 500); }
// الاسم بيتحرر إذا صاحبه ما استعمله 30 يوم (مثلاً مسح المتصفح وضاع حسابه)
const NAME_TTL = 30 * 864e5;
const owner = k => { const v = names[k]; if (!v) return null; const o = typeof v === 'string' ? { id: v, t: Date.now() } : v; if (Date.now() - o.t > NAME_TTL) { delete names[k]; return null; } return o; };
app.post('/api/name', (req, res) => {
  const n = normName(req.body?.name), id = String(req.body?.id || '').slice(0, 64);
  if (!n || !id) return res.status(400).json({ ok: false });
  const o = owner(n);
  if (o && o.id !== id) return res.json({ ok: false, taken: true });
  for (const [k, v] of Object.entries(names)) if ((v.id || v) === id && k !== n) delete names[k]; // الاسم القديم بيتحرر
  names[n] = { id, t: Date.now() }; saveNames(); res.json({ ok: true });
});
app.post('/api/google', async (req, res) => {
  try {
    const cred = String(req.body?.credential || '');
    if (!GOOGLE_CLIENT_ID || !cred || cred.length > 4096) return res.status(400).json({ error: 'غير متاح' });
    const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(cred));
    const t = await r.json();
    if (!r.ok || t.aud !== GOOGLE_CLIENT_ID || !t.sub || Number(t.exp) * 1000 < Date.now()) return res.status(401).json({ error: 'ما زبط الدخول' });
    res.json({ sub: t.sub, name: String(t.given_name || t.name || '').slice(0, 16), picture: /^https:\/\//.test(t.picture || '') ? t.picture : '' });
  } catch { res.status(500).json({ error: 'ما زبط الدخول' }); }
});
// رقم النسخة: عشان نعرف إذا Render نزّل آخر تعديل
let VERSION = (process.env.RENDER_GIT_COMMIT || '').slice(0, 7);
if (!VERSION) try { VERSION = require('child_process').execSync('git rev-parse --short HEAD', { cwd: __dirname }).toString().trim(); } catch { VERSION = 'dev'; }
app.get('/api/version', (_req, res) => res.json({ v: VERSION }));
app.get('/healthz', (_req, res) => res.json({ ok: true, v: VERSION, rooms: rooms.size, players: io.engine.clientsCount }));

function adminOnly(req, res, next) {
  const key = req.get('x-admin-key') || '';
  if (!ADMIN_KEY) return res.status(503).json({ error: 'ADMIN_KEY غير مضبوط على السيرفر' });
  const a = Buffer.from(key), b = Buffer.from(ADMIN_KEY);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: 'مفتاح خاطئ' });
  next();
}
app.get('/api/admin/state', adminOnly, (_req, res) => {
  res.json({
    config,
    rooms: [...rooms.values()].map(r => ({
      code: r.code, phase: r.phase, players: [...r.players.values()].map(p => ({ id: p.id, name: p.name, kills: p.kills, deaths: p.deaths, hp: p.hp }))
    }))
  });
});
app.put('/api/admin/config', adminOnly, (req, res) => {
  config = mergeConfig(DEFAULT_CONFIG, req.body);
  try { fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2)); } catch (e) { console.error('save config', e.message); }
  io.emit('config', publicConfig());
  res.json({ ok: true, config });
});
app.post('/api/admin/reset', adminOnly, (_req, res) => {
  config = structuredClone(DEFAULT_CONFIG);
  try { fs.unlinkSync(CONFIG_PATH); } catch {}
  io.emit('config', publicConfig());
  res.json({ ok: true, config });
});
app.post('/api/admin/close-room', adminOnly, (req, res) => {
  const r = rooms.get(String(req.body.code || '').toUpperCase());
  if (!r) return res.status(404).json({ error: 'الغرفة غير موجودة' });
  io.to(r.code).emit('kicked', 'أغلق المدير الغرفة');
  for (const id of r.players.keys()) io.sockets.sockets.get(id)?.leave(r.code);
  clearTimers(r);
  rooms.delete(r.code);
  res.json({ ok: true });
});

const server = http.createServer(app);
// بصمة الوجه: 128 رقم صغير (للتعرّف على اللاعبين لما يكونوا لابسين نفس اللبس)
const isFace = f => Array.isArray(f) && f.length === 128 && f.every(v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 2);
const io = new Server(server, {
  transports: ['websocket'],      // بدون long-polling: أسرع وأقل تعليق
  perMessageDeflate: false,
  // اللابتوب والآيباد بيعلقوا كم ثانية وهني عم يحمّلوا نظام التصويب: ما منفصلهم بسرعة
  pingInterval: 15000,
  pingTimeout: 30000,
  maxHttpBufferSize: 96 * 1024
});

// ---------- الغرف ----------
const rooms = new Map();
const MAX_PLAYERS = 20; // لحد 20 لاعب بالغرفة
const COLORS = ['#e53935', '#1e88e5', '#43a047', '#fdd835', '#8e24aa', '#fb8c00', '#212121', '#f5f5f5'];

function newCode() {
  const abc = '0123456789'; // أرقام بس: أسهل للصغار يكتبوها
  let c;
  do { c = Array.from({ length: 6 }, () => abc[crypto.randomInt(abc.length)]).join(''); } while (rooms.has(c));
  return c;
}
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const isHex = c => /^#[0-9a-f]{6}$/i.test(c);
const SKINS = ['none', 'soldier', 'ninja', 'knight', 'king', 'astro', 'pirate'];
const OFFLINE_MS = 180000; // 3 دقايق: لو طفى شاشة التلفون بيضل بالغرفة ويرجع
const TEAM_MAX = 10; // لحد 10 ضد 10
const teamCap = r => r.mode === 'teams' ? (r.teamSize || TEAM_MAX) : TEAM_MAX;

// زومبي: فريق 0 = بشر، فريق 1 = زومبي. بيتعامل متل الفرق (ما في طخ على زملاءك)
const teamish = r => r.mode === 'teams' || r.mode === 'zombie';
const MODES = ['teams', 'duel', 'zombie'];
// أبطال اليوم (بالذاكرة، بيتصفّر كل يوم)
let topDay = '', top = new Map();
function topAdd(p, k, v) {
  const d = new Date().toISOString().slice(0, 10); if (d !== topDay) { topDay = d; top = new Map(); }
  const key = p.token || p.name; const e = top.get(key) || { name: p.name, color: p.color, kills: 0, wins: 0, lvl: p.lvl || 0 };
  e.name = p.name; e.color = p.color; e.lvl = p.lvl || e.lvl; e[k] += v; top.set(key, e);
}
function makePlayer(socket, name, color) {
  return {
    id: socket.id, name, color, team: 0, ready: false, skin: 'none',
    hp: config.game.maxHp, alive: true, kills: 0, deaths: 0, damage: 0,
    weapon: 'pistol', ammo: {}, reloadUntil: 0, lastShot: {}, grenades: config.grenade.perLife,
    lastGrenade: 0, respawnAt: 0, spawnProtectUntil: 0, pos: null, revealUntil: 0
  };
}
function resetLoadout(p) {
  p.hp = config.game.maxHp; p.alive = true; p.reloadUntil = 0; p.grenades = config.grenade.perLife; p.medkits = config.game.medkitsPerLife || 0;
  p.boxAt = Date.now() + (config.game.boxEverySec || 45) * 1000 * (0.5 + Math.random() * 0.5); p.box = 0;
  for (const [id, w] of Object.entries(config.weapons)) p.ammo[id] = w.magazine;
  p.spawnProtectUntil = Date.now() + config.game.spawnProtectSec * 1000;
}
function roomView(r) {
  return {
    code: r.code, host: r.host, phase: r.phase, mode: r.mode, teamSize: r.teamSize || 10, readyAt: r.readyAt || 0, now: Date.now(), minutes: r.minutes, rounds: r.rounds, death: r.death || 'respawn', round: r.round, teamWins: r.teamWins, leaders: [leaderOf(r, 0), leaderOf(r, 1)], endsAt: r.endsAt,
    players: [...r.players.values()].map(p => ({
      id: p.id, name: p.name, color: p.color, raw: p.raw || null, face: p.face || null, team: p.team, skin: p.skin, vote: p.vote || null, ready: p.ready, hp: p.hp, alive: p.alive,
      kills: p.kills, deaths: p.deaths, damage: p.damage, roundWins: p.roundWins || 0, shots: p.shots || 0, hits: p.hits || 0, respawnAt: p.respawnAt, weapon: p.weapon, offline: !!p.offline, lvl: p.lvl || 0
    }))
  };
}
// قائد كل فريق: اللي اختاروه، وإلا أول واحد بالفريق
// قائد كل فريق بالتصويت: كل لاعب بيختار واحد من زملاءه (مش حاله). الأكثر أصوات بيصير القائد.
function leaderOf(r, team) {
  const members = [...r.players.values()].filter(q => q.team === team);
  if (!members.length) return null;
  const tally = new Map();
  for (const q of members) {
    const t = q.vote && r.players.get(q.vote);
    if (t && t.team === team) tally.set(t.id, (tally.get(t.id) || 0) + 1);
  }
  let best = null, n = 0;
  for (const q of members) { const c = tally.get(q.id) || 0; if (c > n) { best = q.id; n = c; } }
  return best || members[0].id;
}
function votesMissing(r) {
  if (r.mode !== 'teams') return [];
  const out = [];
  for (const t of [0, 1]) {
    const m = [...r.players.values()].filter(q => q.team === t && !q.offline);
    if (m.length < 2) continue;
    for (const q of m) { const v = q.vote && r.players.get(q.vote); if (!v || v.team !== t) out.push(q.name); }
  }
  return out;
}
function selfView(p) {
  return { hp: p.hp, alive: p.alive, waiting: !!p.waiting, ammo: p.ammo, reloadUntil: p.reloadUntil, grenades: p.grenades, medkits: p.medkits || 0, weapon: p.weapon, respawnAt: p.respawnAt, spawnProtectUntil: p.spawnProtectUntil };
}
// تجميع التحديثات: بث واحد كل 50ms بدل بث لكل حدث => أقل ضغط على الشبكة.
// (كان في مهلة دقيقة للجاهزية — انشالت)
const READY_MS = 60000;
function readyCheck(r) {
  // بطلب بلال: ما في وقت محدد بالغرفة — كل واحد بيستنى صاحبه قد ما بده، وبدون صوت إنذار
  if (r.readyAt) { clearTimeout(r.readyT); r.readyAt = 0; }
  if (true) return;
  const ps = [...r.players.values()].filter(p => !p.offline);
  // صاحب الغرفة ما بيحتاج يكبس جاهز: كبسة «ابدأ» هي جاهز تبعه
  const need = r.phase === 'lobby' && ps.length >= 2 && ps.some(p => !p.ready && p.id !== r.host);
  if (need && !r.readyAt) { r.readyAt = Date.now() + READY_MS; clearTimeout(r.readyT); r.readyT = setTimeout(() => readyExpire(r), READY_MS); }
  else if (!need && r.readyAt) { clearTimeout(r.readyT); r.readyAt = 0; }
}
function readyExpire(r) {
  r.readyAt = 0;
  if (r.phase !== 'lobby' || !rooms.has(r.code)) return;
  for (const p of [...r.players.values()]) {
    if (p.ready || p.offline || p.id === r.host) continue;
    io.to(p.id).emit('kicked', 'طلعت من الغرفة لأنك ما كبست جاهز خلال دقيقة');
    const s = io.sockets.sockets.get(p.id); if (s) { s.leave(r.code); s.data.room = null; }
    removePlayer(r, p.id);
  }
  if (rooms.has(r.code)) dirty(r);
}
function dirty(r) {
  readyCheck(r);
  if (r.flush) return;
  r.flush = setTimeout(() => { r.flush = null; io.to(r.code).volatile.emit('room', roomView(r)); }, 50 + Math.min(150, r.players.size * 8));
}
function sendSelf(p) { io.to(p.id).emit('self', selfView(p)); }
function clearTimers(r) { clearTimeout(r.readyT); clearTimeout(r.aloneT); clearInterval(r.radar); clearTimeout(r.flush); clearTimeout(r.timer); for (const t of r.respawnTimers.values()) clearTimeout(t); r.respawnTimers.clear(); }

// الرادار: كل لاعب بيشوف زملاءه دائماً، والأعداء بس لما يطخوا (أو إذا المدير فعّل إظهار الكل).
function radarTick(r) {
  if (r.phase !== 'playing') return;
  const now = Date.now();
  const list = [...r.players.values()];
  const g = config.game;
  for (const p of list) {
    if (p.alive && p.hp < g.maxHp && now - (p.lastHurt || 0) > g.regenDelaySec * 1000 && g.regenPerSec > 0) {
      p.hp = Math.min(g.maxHp, p.hp + g.regenPerSec); sendSelf(p); dirty(r);
    }
  }
  // صندوق عالأرض: كل شوي بيطلع للاعب صندوق، بيوجّه الكاميرا لتحت وبيفتحه
  if (g.boxEverySec > 0) for (const p of list) {
    if (!p.alive || p.offline) continue;
    if (p.box && now > p.box) p.box = 0;
    if (!p.box && now > (p.boxAt || 0)) { p.box = now + g.boxLifeSec * 1000; p.boxAt = now + g.boxEverySec * 1000 * (0.8 + Math.random() * 0.5); io.to(p.id).emit('boxSpawn', { ms: g.boxLifeSec * 1000 }); }
  }
  // كل كم ثانية العدو بيبين نقطة حمرا لحظة (مش لايف)
  r.pingN = (r.pingN || 0) + 1;
  const ping = g.enemyPingSec > 0 && r.pingN % g.enemyPingSec === 0;
  for (const me of list) {
    const out = [];
    for (const o of list) {
      if (o === me || !o.pos || !o.alive || now - o.pos.t > 15000) continue;
      const ally = teamish(r) && o.team === me.team;
      const marked = (o.markedBy?.[me.team] || 0) > now;
      // زملاءك دايماً، والعدو بس نقطة بتومض كل كم ثانية.
      if (ally) out.push({ id: o.id, lat: o.pos.lat, lon: o.pos.lon, acc: o.pos.acc, ally });
      else if (ping || o.revealUntil > now) out.push({ id: o.id, lat: o.pos.lat, lon: o.pos.lon, ally: false, ping: true });
    }
    io.to(me.id).volatile.emit('radar', out);
  }
}

// ===== الجولات على الوقت (متل كول أوف ديوتي): اللي بيموت بيرجع بعد ثواني، والجولة ما بتخلص إلا لما يخلص التايمر =====
const respawnMs = () => (config.game.respawnSec ?? 10) * 1000;
// خيار المضيف «عند الموت»: respawn = بيرجع بعد 5 ثواني، out = بيطلع من الجولة وبيتفرج على فريقه
const outMode = r => r.death === 'out' && r.mode !== 'duel' && r.mode !== 'zombie';
const deathMs = r => r.death === 'respawn5' || r.death === 'respawn' ? 5000 : respawnMs();
function checkWipe(r) {
  if (!outMode(r) || r.phase !== 'playing') return;
  const live = [...r.players.values()].filter(p => p.alive && !p.offline);
  const ended = teamish(r) ? [0, 1].some(t => !live.some(p => p.team === t)) : live.length <= 1;
  if (ended) setTimeout(() => endRound(r, 'wiped'), 900);
}
function scheduleRespawn(r, p, ms = respawnMs()) {
  const old = r.respawnTimers.get(p.id); if (old) clearTimeout(old);
  p.respawnAt = Date.now() + ms;
  r.respawnTimers.set(p.id, setTimeout(() => {
    r.respawnTimers.delete(p.id);
    if (r.phase !== 'playing' || !r.players.has(p.id) || p.alive) return;
    if (p.spectating) { io.to(p.id).emit('specEnd', p.spectating); p.spectating = null; }
    resetLoadout(p); p.respawnAt = 0; sendSelf(p);
    // اللي ناطرين يفوتوا: بيفوتوا مع هاد اللي رجع
    for (const q of r.players.values()) if (q.waiting && !q.alive && !q.offline) { q.waiting = false; resetLoadout(q); q.respawnAt = 0; q.spawnProtectUntil = Date.now() + 2000; sendSelf(q); io.to(q.id).emit('toast', 'فُتّ معهم! 🎯'); }
    dirty(r);
  }, ms));
}
function startMatch(r) {
  clearTimers(r);
  r.round = 0; r.teamWins = [0, 0];
  for (const p of r.players.values()) { p.kills = 0; p.deaths = 0; p.damage = 0; p.roundWins = 0; p.shots = 0; p.hits = 0; p.heads = 0; p.weapon = 'pistol'; }
  r.radar = setInterval(() => radarTick(r), 1000);
  startRound(r);
}
// المشاهدة: الميت بيختار لاعب حي ويتفرج على كاميرته
function specCount(r, id) { let n = 0; for (const q of r.players.values()) if (q.spectating === id) n++; return n; }
function stopSpectatorsOf(r, id) {
  for (const q of r.players.values()) if (q.spectating === id) { q.spectating = null; io.to(q.id).emit('specEnd', id); }
  io.to(id).emit('specCount', 0);
}
function startRound(r) {
  clearTimeout(r.timer);
  for (const p of r.players.values()) { if (p.spectating) io.to(p.id).emit('specEnd', p.spectating); p.spectating = null; io.to(p.id).emit('specCount', 0); }
  for (const t of r.respawnTimers.values()) clearTimeout(t); r.respawnTimers.clear();
  r.round++;
  r.phase = 'playing';
  // المضيف بيختار مدة اللعبة كلها، وبتتقسم على عدد الجولات (ساعة ÷ 9 جولات = كل جولة 6:40)
  const mins = Math.max(0.5, (r.minutes || config.game.matchMinutes) / Math.max(1, r.rounds || 1));
  r.goAt = Date.now() + 3600;           // عد تنازلي 3-2-1 قبل الجولة (ممنوع الطخ)
  r.endsAt = r.goAt + mins * 60000;
  if (r.mode === 'zombie') { // كل جولة: زومبي واحد عشوائي والباقي بشر
    const ps = [...r.players.values()].filter(p => !p.offline); for (const p of r.players.values()) p.team = 0;
    const z = ps[Math.floor(Math.random() * ps.length)]; if (z) { z.team = 1; r.firstZ = z.id; }
  }
  for (const p of r.players.values()) { p.respawnAt = 0; p.rk = 0; p.markedBy = {}; p.waiting = false; resetLoadout(p); p.spawnProtectUntil = r.goAt; sendSelf(p); }
  r.timer = setTimeout(() => endRound(r, 'time'), r.endsAt - Date.now());
  io.to(r.code).emit('started', { endsAt: r.endsAt, goAt: r.goAt, now: Date.now(), round: r.round, rounds: r.rounds });
  dirty(r);
}
function sidesAlive(r) {
  const alive = [...r.players.values()].filter(p => p.alive && !p.offline);
  if (teamish(r)) return [0, 1].map(t => alive.filter(p => p.team === t));
  return alive.map(p => [p]);
}
function checkRoundEnd(r) {
  if (r.phase !== 'playing') return;
  // الجولة ما بتخلص لما حدا يموت، بس على الوقت
}
function endRound(r, reason) {
  if (r.phase !== 'playing') return;
  clearTimeout(r.timer);
  r.phase = 'between';
  let winner = null; // {team} أو {id}
  for (const t of r.respawnTimers.values()) clearTimeout(t); r.respawnTimers.clear();
  // الفايز بالجولة: اللي قتل أكتر فيها (أو الفريق اللي قتل أكتر)
  const ps = [...r.players.values()];
  const liveP = ps.filter(p => p.alive && !p.offline);
  if (reason === 'wiped' && liveP.length) { // الفريق (أو اللاعب) اللي ضل عايش ربح
    if (teamish(r)) { winner = { team: liveP[0].team }; r.teamWins[winner.team]++; for (const p of ps) if (p.team === winner.team) topAdd(p, 'wins', 1); }
    else { const w = liveP[0]; winner = { id: w.id, name: w.name }; w.roundWins++; topAdd(w, 'wins', 1); }
  } else if (r.mode === 'zombie') { // البشر بيربحوا إذا ضل منهم حدا لآخر الوقت
    winner = { team: ps.some(p => p.team === 0 && !p.offline) ? 0 : 1 }; r.teamWins[winner.team]++;
    for (const p of ps) if (p.team === winner.team) topAdd(p, 'wins', 1);
  } else if (r.mode === 'teams') {
    const k = [0, 1].map(t => ps.filter(p => p.team === t).reduce((a, p) => a + (p.rk || 0), 0));
    if (k[0] !== k[1]) winner = { team: k[0] > k[1] ? 0 : 1 };
    if (winner) r.teamWins[winner.team]++;
  } else {
    const top = ps.sort((x, y) => (y.rk || 0) - (x.rk || 0));
    if (top.length && (top[0].rk || 0) > 0 && (top.length === 1 || top[0].rk > (top[1].rk || 0))) winner = { id: top[0].id, name: top[0].name };
    if (winner) { r.players.get(winner.id).roundWins++; topAdd(r.players.get(winner.id), 'wins', 1); }
  }
  const need = Math.floor(r.rounds / 2) + 1;
  const best = teamish(r) ? Math.max(...r.teamWins) : Math.max(0, ...[...r.players.values()].map(p => p.roundWins));
  const over = r.round >= r.rounds; // منلعب كل الجولات اللي اختارها المضيف (ما بتخلص بكير)
  void need; void best;
  // انتظار أقصر بين الجولات: النتيجة 3 ثواني (1 ضد 1) أو 4، وبعدين عد 3-2-1 وبتبلش لحالها
  const wait = r.mode === 'duel' ? 3000 : 4000;
  io.to(r.code).emit('roundEnd', { round: r.round, rounds: r.rounds, reason, winner, teamWins: r.teamWins, over, nextIn: over ? 0 : wait, mode: r.mode });
  dirty(r);
  if (over) r.timer = setTimeout(() => endMatch(r, 'rounds'), 3500);
  else r.timer = setTimeout(() => { if (r.phase === 'between') startRound(r); }, wait);
}
function endMatch(r, reason) {
  if (r.phase !== 'playing' && r.phase !== 'between') return;
  clearTimers(r);
  r.phase = 'ended';
  const board = [...r.players.values()].sort((a, b) => b.kills - a.kills || b.hits - a.hits || a.deaths - b.deaths || b.damage - a.damage)
    .map(p => ({ id: p.id, name: p.name, color: p.color, team: p.team, kills: p.kills, deaths: p.deaths, damage: Math.round(p.damage), roundWins: p.roundWins,
      shots: p.shots || 0, hits: p.hits || 0, heads: p.heads || 0 }));
  io.to(r.code).emit('ended', { reason, board, mode: r.mode, teamWins: r.teamWins });
  for (const p of r.players.values()) p.ready = false;
  dirty(r);
}

function removePlayer(r, id) {
  if (!r.players.delete(id)) return;
  const t = r.respawnTimers.get(id); if (t) { clearTimeout(t); r.respawnTimers.delete(id); }
  if (r.players.size === 0) { clearTimers(r); rooms.delete(r.code); return; }
  if (r.host === id) r.host = r.players.keys().next().value;
  // إذا ضل لاعب واحد: منستنى دقيقة ونص يمكن حدا يرجع، وبعدين بتخلص
  const alone = () => (r.phase === 'playing' || r.phase === 'between') && [...r.players.values()].filter(p => !p.offline).length < 2;
  if (alone()) { clearTimeout(r.aloneT); r.aloneT = setTimeout(() => { if (rooms.has(r.code) && alone()) endMatch(r, 'alone'); }, 90000); }
  else checkRoundEnd(r);
  dirty(r);
}

function applyDamage(r, shooter, target, amount, kind, zone) {
  const now = Date.now();
  if (!target.alive || now < target.spawnProtectUntil) return false;
  if (teamish(r) && shooter.team === target.team) return false;
  amount = Math.max(0, Math.min(amount, config.game.maxHitDamage, target.hp)); // أي إصابة ما بتتعدى 100
  target.hp -= amount;
  target.lastHurt = now;
  shooter.damage += amount;
  if (kind !== 'grenade') { shooter.hits = (shooter.hits || 0) + 1; if (zone === 'head') shooter.heads = (shooter.heads || 0) + 1; }
  const sp = shooter.pos && now - shooter.pos.t < 20000 ? shooter.pos : null; // عشان السهم الأحمر: من وين إجت الطلقة
  io.to(target.id).emit('hurt', { by: shooter.id, amount: Math.round(amount), zone, kind, from: sp ? { lat: sp.lat, lon: sp.lon, acc: sp.acc, hd: sp.hd } : null });
  io.to(shooter.id).emit('hitConfirm', { target: target.id, amount: Math.round(amount), zone, kind, kill: target.hp <= 0 });
  if (target.hp <= 0) {
    target.alive = false; target.hp = 0; target.deaths++; shooter.kills++; shooter.rk = (shooter.rk || 0) + 1;
    io.to(r.code).emit('feed', { killer: shooter.id, victim: target.id, weapon: kind, zone });
    topAdd(shooter, 'kills', 1);
    if (r.mode === 'zombie' && shooter.team === 1 && target.team === 0) {
      target.team = 1; io.to(r.code).emit('infected', { id: target.id, by: shooter.id });
      if (![...r.players.values()].some(p => p.team === 0 && !p.offline)) setTimeout(() => endRound(r, 'infected'), 800);
    }
    stopSpectatorsOf(r, target.id);
    if (r.mode === 'duel') setTimeout(() => endRound(r, 'kill'), 600); // 1 ضد 1: أول قتلة بتنهي الجولة
    else if (outMode(r)) checkWipe(r); // خرج من الجولة: ما في رجوع لحد الجولة الجاية
    else scheduleRespawn(r, target, deathMs(r));
  }
  sendSelf(target);
  dirty(r);
  return true;
}

// تحديد معدل الرسائل لكل لاعب: يمنع الإغراق والغش البسيط.
function rateOk(socket, max = 40) {
  const now = Date.now();
  const s = socket.data;
  if (now - (s.winStart || 0) > 1000) { s.winStart = now; s.count = 0; }
  return ++s.count <= max;
}

io.on('connection', socket => {
  socket.emit('config', publicConfig());

  const ctx = () => {
    const r = rooms.get(socket.data.room);
    return r ? { r, p: r.players.get(socket.id) } : {};
  };

  socket.on('create', (msg, ack) => {
    if (typeof ack !== 'function' || !rateOk(socket, 5)) return;
    if (config.game.maintenance) return ack({ error: 'اللعبة تحت الصيانة حالياً' });
    leave();
    const code = newCode();
    const r = { rounds: 1, death: 'respawn', round: 0, teamWins: [0, 0], leaders: [null, null], code, host: socket.id, phase: 'lobby', minutes: config.game.matchMinutes, mode: MODES.includes(msg?.mode) ? msg.mode : 'ffa', players: new Map(), respawnTimers: new Map(), endsAt: 0 };
    if (r.mode === 'duel') r.rounds = 5;
    rooms.set(code, r);
    join(r, msg, ack);
  });
  socket.on('join', (msg, ack) => {
    if (typeof ack !== 'function' || !rateOk(socket, 5)) return;
    if (config.game.maintenance) return ack({ error: 'اللعبة تحت الصيانة حالياً' });
    const r = rooms.get(clean(msg?.code, 6).toUpperCase());
    if (!r) return ack({ error: 'ما في غرفة بهالرمز' });
    leave();
    join(r, msg, ack);
  });
  function join(r, msg, ack) {
    const token = clean(msg?.token, 40);
    // نفس اللاعب رجع (حتى لو السيرفر لسا فاكر اتصاله القديم شغال — الآيفون بيرجع أسرع من ما ينقطع القديم)
    const back = token && [...r.players.values()].find(x => x.token === token && x.id !== socket.id);
    if (back) {
      const oldId = back.id;
      clearTimeout(back.dropTimer);
      if (!back.offline) { const os = io.sockets.sockets.get(oldId); if (os) { os.data.room = null; os.leave(r.code); os.disconnect(true); } }
      r.players.delete(oldId);
      back.id = socket.id; back.offline = false;
      r.players.set(socket.id, back);
      const t = r.respawnTimers.get(oldId); if (t) { r.respawnTimers.delete(oldId); r.respawnTimers.set(socket.id, t); }
      if (r.host === oldId) r.host = socket.id;
      socket.join(r.code); socket.data.room = r.code;
      ack({ ok: true, code: r.code, me: socket.id, resumed: true });
      sendSelf(back);
      if (r.phase === 'playing' || r.phase === 'between') socket.emit('started', { endsAt: r.endsAt, goAt: r.goAt, now: Date.now(), round: r.round, rounds: r.rounds, resumed: true });
      return dirty(r);
    }
    if (r.players.size >= MAX_PLAYERS) return ack({ error: 'الغرفة مليانة' });
    if (r.mode === 'duel' && r.players.size >= 2) return ack({ error: 'الغرفة مليانة (1 ضد 1)' });
    if (r.mode === 'teams' && r.players.size >= teamCap(r) * 2) return ack({ error: `الغرفة مليانة (${teamCap(r)} ضد ${teamCap(r)})` });
    const name = clean(msg?.name, 16) || 'لاعب';
    let color = isHex(msg?.color) ? msg.color.toLowerCase() : COLORS[r.players.size % COLORS.length];
    const p = makePlayer(socket, name, color);
    p.token = token; p.lvl = Math.max(0, Math.min(99, msg?.lvl | 0)); if (isHex(msg?.raw)) p.raw = msg.raw.toLowerCase();
    if (isFace(msg?.face)) p.face = msg.face;
    if (SKINS.includes(msg?.skin)) p.skin = msg.skin;
    p.team = r.mode === 'teams' ? ([...r.players.values()].filter(x => x.team === 0).length <= [...r.players.values()].filter(x => x.team === 1).length ? 0 : 1) : 0;
    resetLoadout(p);
    r.players.set(socket.id, p);
    socket.join(r.code);
    socket.data.room = r.code;
    ack({ ok: true, code: r.code, me: socket.id });
    sendSelf(p);
    if (r.phase === 'playing' || r.phase === 'between') {
      // الجولة شغّالة: بيستنى. بيفوت معهم أول ما حدا يرجع للعب بعد ما يموت، أو مع الجولة الجاية
      p.alive = false; p.hp = 0; p.waiting = true; sendSelf(p);
      socket.emit('waitJoin');
      socket.emit('started', { endsAt: r.endsAt, goAt: r.goAt, now: Date.now(), round: r.round, rounds: r.rounds, resumed: true });
    }
    dirty(r);
  }
  function leave() {
    const { r } = ctx();
    if (!r) return;
    socket.leave(r.code);
    socket.data.room = null;
    removePlayer(r, socket.id);
  }
  socket.on('leave', leave);
  // انقطاع النت أثناء الجولة: منستنى 30 ثانية قبل ما نشيله، وإذا رجع بيكمل بنفس نتيجته.
  socket.on('disconnect', () => {
    const { r, p } = ctx();
    if (!r) return;
    // إذا طفى التلفون أو طلع من اللعبة: منستنى 25 ثانية، إذا ما رجع منطلّعه من الغرفة وبتكمل اللعبة عادي للباقي
    if (p) {
      p.offline = true;
      const id = socket.id;
      p.dropTimer = setTimeout(() => { if (r.players.get(id)?.offline) { removePlayer(r, id); io.to(r.code).emit('toast', `${p.name} طلع من اللعبة`); } }, OFFLINE_MS);
      checkRoundEnd(r);
      dirty(r);
    }
  });

  socket.on('profile', msg => {
    const { r, p } = ctx(); if (!p || !rateOk(socket, 10)) return;
    if (msg?.name) p.name = clean(msg.name, 16) || p.name;
    if (isHex(msg?.color)) { p.color = msg.color.toLowerCase(); p.raw = isHex(msg?.raw) ? msg.raw.toLowerCase() : null; }
    if (isFace(msg?.face)) p.face = msg.face; else if (msg?.face === null) p.face = null;
    if (SKINS.includes(msg?.skin)) p.skin = msg.skin;
    if (r.mode === 'teams' && (msg?.team === 0 || msg?.team === 1) && r.phase !== 'playing' && msg.team !== p.team) {
      if ([...r.players.values()].filter(x => x.team === msg.team).length >= teamCap(r)) socket.emit('toast', `هالفريق مليان (${teamCap(r)} لاعبين)`);
      else { p.team = msg.team; p.vote = null; }
    }
    if (typeof msg?.ready === 'boolean') p.ready = msg.ready;
    dirty(r);
  });
  socket.on('mode', mode => {
    const { r } = ctx(); if (!r || r.host !== socket.id || r.phase === 'playing') return;
    const size = { teams2: 2, teams4: 4, teams: 10 }[mode];
    if (size) {
      if (r.players.size > size * 2) return socket.emit('toast', `في ${r.players.size} لاعبين، ما بيزبطوا ${size} ضد ${size}`);
      const same = r.mode === 'teams';
      r.teamSize = size; mode = 'teams';
      if (same) { // نفس الفرق بس منظبط إذا فريق صار أكبر من المسموح
        const t = [0, 1].map(k => [...r.players.values()].filter(p => p.team === k));
        for (const k of [0, 1]) while (t[k].length > size) { const p = t[k].pop(); p.team = 1 - k; t[1 - k].push(p); }
        for (const p of r.players.values()) p.ready = false;
        return dirty(r);
      }
    }
    if (mode === r.mode) return; // نفس الوضع: ما منغيّر الفرق اللي اختاروها
    if (mode === 'duel' && r.players.size > 2) return socket.emit('toast', 'وضع 1 ضد 1 بس للاعبين اثنين');
    r.mode = MODES.includes(mode) ? mode : 'ffa';
    for (const p of r.players.values()) p.ready = false; // تغيّر الوضع: كل واحد يرجع يكبس جاهز
    if (r.mode === 'duel' && r.rounds < 3) r.rounds = 5; // 1 ضد 1: أحسن من 5 جولات
    let i = 0; for (const p of r.players.values()) { p.team = r.mode === 'teams' ? (i++ % 2) : 0; p.vote = null; }
    if (r.mode === 'zombie' && r.rounds < 3) r.rounds = 3;
    dirty(r);
  });
  // المضيف بيختار مدة الجولة
  socket.on('duration', m => {
    const { r } = ctx(); if (!r || r.host !== socket.id || r.phase === 'playing') return;
    if ([3, 5, 10, 15, 20, 30, 45, 60, 90, 120].includes(m)) { r.minutes = m; dirty(r); }
  });
  socket.on('death', v => {
    const { r } = ctx(); if (!r || r.host !== socket.id || r.phase === 'playing' || r.phase === 'between') return;
    if (v === 'respawn' || v === 'out') { r.death = v; dirty(r); }
  });
  socket.on('rounds', n => {
    const { r } = ctx(); if (!r || r.host !== socket.id || r.phase === 'playing' || r.phase === 'between') return;
    if ([1, 3, 5, 7, 9].includes(n)) { r.rounds = n; dirty(r); }
  });
  socket.on('start', () => {
    const { r } = ctx(); if (!r || r.host !== socket.id || r.phase === 'playing' || r.phase === 'between') return;
    if (r.players.size < 2) return socket.emit('toast', 'لازم لاعبين على الأقل');
    if (r.mode === 'duel' && r.players.size !== 2) return socket.emit('toast', '1 ضد 1 بدها لاعبين بالزبط');
    const notReady = [...r.players.values()].filter(p => !p.ready && !p.offline && p.id !== r.host);
    if (notReady.length) return socket.emit('toast', `لازم الكل يكبس جاهز. لسا: ${notReady.map(p => p.name).join('، ')}`);
    if (r.mode === 'teams') {
      const n = [0, 1].map(t => [...r.players.values()].filter(p => p.team === t).length);
      if (!n[0] || !n[1]) return socket.emit('toast', 'لازم يكون في لاعب واحد على الأقل بكل فريق');
      const miss = votesMissing(r);
      if (miss.length) return socket.emit('toast', `لازم كل واحد يختار قائد فريقه. لسا: ${miss.join('، ')}`);
    }
    startMatch(r);
  });
  socket.on('stop', () => { const { r } = ctx(); if (r && r.host === socket.id) endMatch(r, 'host'); });

  socket.on('weapon', id => {
    const { r, p } = ctx(); if (!p || !config.weapons[id] || !config.weapons[id].enabled) return;
    p.weapon = id; p.reloadUntil = 0; sendSelf(p); dirty(r);
  });
  socket.on('reload', () => {
    const { p } = ctx(); if (!p || !p.alive) return;
    const w = config.weapons[p.weapon];
    if (p.ammo[p.weapon] >= w.magazine || Date.now() < p.reloadUntil) return;
    p.reloadUntil = Date.now() + w.reloadMs;
    const wid = p.weapon;
    setTimeout(() => { if (p.weapon === wid && p.reloadUntil && Date.now() >= p.reloadUntil - 5) { p.ammo[wid] = w.magazine; p.reloadUntil = 0; sendSelf(p); } }, w.reloadMs);
    sendSelf(p);
  });

  // الطلقة: العميل يحدد (بالكاميرا) هل في جسم تحت المؤشر ووين (راس/جسم/أطراف) ومين صاحبه.
  // السيرفر يتحقق من سرعة الإطلاق والذخيرة والحالة ويحسب الضرر بنفسه.
  socket.on('shoot', msg => {
    const { r, p } = ctx(); if (!p || r.phase !== 'playing' || !p.alive || !rateOk(socket) || Date.now() < r.goAt) return;
    const w = config.weapons[p.weapon]; if (!w || !w.enabled) return;
    const now = Date.now();
    if (now < p.reloadUntil) return;
    if (now - (p.lastShot[p.weapon] || 0) < w.fireIntervalMs * 0.85) return;
    if (!w.melee && p.ammo[p.weapon] <= 0) return;
    p.lastShot[p.weapon] = now;
    if (!w.melee && !config.game.infiniteAmmo) p.ammo[p.weapon]--; // الطلق فل دايماً وما بيخلص
    p.shots = (p.shots || 0) + 1;
    p.revealUntil = now + config.game.radarRevealSec * 1000; // الطخ بيكشف مكانك عالرادار
    sendSelf(p);
    if (now < p.spawnProtectUntil) p.spawnProtectUntil = 0; // لما تطخ بتخسر حماية البداية
    const target = msg && r.players.get(msg.target);
    if (!target || target === p) return;
    const zone = ['head', 'body', 'limb'].includes(msg.zone) ? msg.zone : null; if (!zone) return;
    // السكين: بس إذا الهدف قريب كثير (جسمه مالي الشاشة تقريباً)
    if (w.melee && !(Number(msg.size) >= config.game.meleeMinSize)) return;
    // الطلقة بالراس بتقتل من أول مرة
    // الراس: ضعف الجسم (أقل شي 50، وأكثر شي 90) — ولا سلاح بيقتل من طلقة وحدة، عشان اللعبة تطول وتكون ممتعة
    if (zone === 'head' && !w.melee) { const n = Math.max(1, Math.min(w.pellets || 1, Number(msg.pellets) || 1)); return applyDamage(r, p, target, w.headKill ? config.game.maxHp : Math.min(config.game.headshotMax ?? 90, Math.max(config.game.headshotDamage ?? 50, w.damage * n * 2)), p.weapon, zone); }
    const mult = zone === 'head' ? w.headMult : zone === 'limb' ? w.limbMult : 1;
    // المسافة تقريبية من طول جسم الهدف بالصورة (0..1)، وكل سلاح إله مدى.
    const size = Math.min(1, Math.max(0.02, Number(msg.size) || 0.3));
    const distM = Math.min(150, 1.7 / (size * 0.9)); // تقدير بالأمتار لزاوية كاميرا تلفون عادية
    let falloff = 1;
    if (w.melee) return applyDamage(r, p, target, w.damage * mult, p.weapon, zone);
    if (w.maxM && distM > w.maxM) return; // الخرطوش من قريب بس، والمسدس أبعد منه بشوي
    if (distM > w.rangeM) falloff = Math.max(w.minFalloff, 1 - (distM - w.rangeM) / (w.rangeM * 1.5));
    const pellets = Math.max(1, Math.min(w.pellets, Number(msg.pellets) || 1));
    applyDamage(r, p, target, w.damage * mult * falloff * pellets, p.weapon, zone);
  });

  // الهيل: إسعاف +50 صحة (عددهم محدود بكل حياة)
  socket.on('heal', () => {
    const { r, p } = ctx(); if (!p || r.phase !== 'playing' || !p.alive) return;
    const g = config.game;
    if (!(p.medkits > 0) || p.hp >= g.maxHp || Date.now() - (p.lastHeal || 0) < 2500) return;
    p.medkits--; p.lastHeal = Date.now(); p.hp = Math.min(g.maxHp, p.hp + (g.medkitHeal || 50));
    sendSelf(p); dirty(r);
  });
  // فتح الصندوق: جايزة عشوائية (صحة كاملة / هيل / قنبلة)
  // ضمادة على الأرض: بتطلع بس لما يخلص الإسعاف (وفي فاصل بين كل وحدة والثانية)
  socket.on('pickMed', (_m, ack) => {
    const { r, p } = ctx(); const cb = typeof ack === 'function' ? ack : () => {};
    if (!p || r.phase !== 'playing' || !p.alive || (p.medkits || 0) > 0 || Date.now() - (p.lastPickMed || 0) < 8000) return cb({ ok: false });
    p.lastPickMed = Date.now(); p.medkits = 1; sendSelf(p); dirty(r); cb({ ok: true });
  });
  socket.on('boxOpen', (_m, ack) => {
    const { r, p } = ctx(); const cb = typeof ack === 'function' ? ack : () => {};
    if (!p || r.phase !== 'playing' || !p.alive || !p.box || Date.now() > p.box) return cb({ ok: false });
    p.box = 0;
    const roll = Math.random(); let prize;
    if (roll < 0.4) { prize = 'med'; p.medkits = (p.medkits || 0) + 1; }
    else if (roll < 0.75) { prize = 'nade'; p.grenades++; }
    else { prize = 'hp'; p.hp = config.game.maxHp; }
    sendSelf(p); dirty(r); cb({ ok: true, prize });
  });
  // القنبلة: تنفجر بعد مهلة؛ العميل يرسل مين كان ظاهر بالكاميرا لحظة الانفجار وقديش قريب.
  socket.on('grenadeThrow', () => {
    const { r, p } = ctx(); if (!p || r.phase !== 'playing' || !p.alive || Date.now() < r.goAt) return;
    if (p.grenades <= 0 || Date.now() - p.lastGrenade < config.grenade.fuseMs) return;
    p.grenades--; p.lastGrenade = Date.now(); p.grenadeArmed = true; sendSelf(p);
    // تنبيه للأعداء القريبين: "اهرب اهرب، المكان فيه قنبلة" + مكان الرمية على الرادار.
    // إذا في GPS: بس اللي ضمن 40 متر. إذا ما في: كل الأعداء (احتياط).
    const fresh = q => q.pos && Date.now() - q.pos.t < 20000;
    for (const q of r.players.values()) {
      if (q === p || q.offline || !q.alive) continue;
      if (teamish(r) && q.team === p.team) continue;
      let d = null;
      if (fresh(p) && fresh(q)) {
        const k = Math.cos(p.pos.lat * Math.PI / 180);
        d = Math.hypot((q.pos.lon - p.pos.lon) * 111320 * k, (q.pos.lat - p.pos.lat) * 111320);
        if (d > 40) continue;
      }
      io.to(q.id).emit('nadeWarn', { fuseMs: config.grenade.fuseMs, d: d == null ? null : Math.round(d), at: fresh(p) ? { lat: p.pos.lat, lon: p.pos.lon } : null });
    }
  });
  socket.on('grenadeBoom', msg => {
    const { r, p } = ctx(); if (!p || r.phase !== 'playing' || !p.grenadeArmed) return;
    if (Date.now() - p.lastGrenade < config.grenade.fuseMs - 400) return;
    p.grenadeArmed = false;
    const hits = Array.isArray(msg?.hits) ? msg.hits.slice(0, MAX_PLAYERS) : [];
    const seen = new Set();
    for (const h of hits) {
      const t = r.players.get(h?.target);
      if (!t || t === p || seen.has(t.id)) continue;
      seen.add(t.id);
      // k: قديش الانفجار قريب منه (1 = نزلت عليه بالزبط = موت)
      const k = Math.min(1, Math.max(0, Number(h.k) || 0));
      if (k <= 0) continue;
      const dmg = config.grenade.maxDamage * k;
      applyDamage(r, p, t, dmg, 'grenade', 'blast');
    }
  });

  // موقع GPS من التلفون (اختياري). ما بينبعث لحد إلا ضمن الغرفة وأثناء الجولة.
  socket.on('pos', msg => {
    const { p } = ctx(); if (!p || !rateOk(socket, 10)) return;
    const lat = Number(msg?.lat), lon = Number(msg?.lon), acc = Number(msg?.acc);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) { p.pos = null; return; }
    const hd = Number(msg?.hd);
    p.pos = { lat, lon, acc: Math.min(500, Math.max(1, acc || 30)), t: Date.now(), hd: Number.isFinite(hd) ? ((hd % 360) + 360) % 360 : null };
  });

  // تحديد عدو: بيظهر لفريقك عالرادار وبالكاميرا لمدة 10 ثواني
  socket.on('mark', id => {
    const { r, p } = ctx(); if (!p || r.phase !== 'playing' || !p.alive || !rateOk(socket, 3)) return;
    const t = r.players.get(id);
    if (!t || t === p || (teamish(r) && t.team === p.team)) return;
    const now = Date.now();
    if (now - (p.lastMark || 0) < 3000) return;
    p.lastMark = now;
    t.markedBy = t.markedBy || {};
    t.markedBy[p.team] = now + 10000;
    for (const q of r.players.values()) {
      if (q === t) continue;
      if (r.mode !== 'teams' || q.team === p.team) io.to(q.id).emit('marked', { by: p.id, target: t.id, until: 10000 });
    }
    io.to(t.id).emit('toast', 'انكشف مكانك! حدا حددك');
  });

  // التصويت على قائد الفريق (من الزملاء بس، ومش حالك)
  socket.on('vote', id => {
    const { r, p } = ctx(); if (!p || r.mode !== 'teams' || r.phase === 'playing' || r.phase === 'between') return;
    const t = r.players.get(id);
    if (!t || t.team !== p.team) return; // بتقدر تصوّت لحالك كمان
    p.vote = t.id; dirty(r);
  });

  // اللاسلكي: صوت مباشر (PCM 16kHz) بينبعث بقطع صغيرة. الفريق مع بعض، والقادة مع بعض.
  // رسائل سريعة (يلا، ساعدوني، هون العدو...): لفريقك، أو للكل إذا مش فرق
  socket.on('qc', i => {
    const { r, p } = ctx(); if (!p || !rateOk(socket, 3) || !Number.isInteger(i) || i < 0 || i > 7) return;
    for (const q of r.players.values()) if (q !== p && (!teamish(r) || q.team === p.team)) io.to(q.id).emit('qc', { from: p.id, i });
  });
  // رسالة مكتوبة: لفريقك بس (أو للكل إذا مش فرق)
  socket.on('qt', t => {
    const { r, p } = ctx(); if (!p || !rateOk(socket, 3) || typeof t !== 'string') return;
    t = t.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60); if (!t) return;
    for (const q of r.players.values()) if (q !== p && (!teamish(r) || q.team === p.team)) io.to(q.id).emit('qt', { from: p.id, t });
  });
  socket.on('voice', (msg) => {
    const { r, p } = ctx(); if (!p || !rateOk(socket, 60)) return;
    const data = msg?.d;
    if (!(data instanceof Buffer) || data.length > 8000) return;
    const ch = msg.ch;
    // الدور: واحد بس بيحكي بكل قناة. إذا زميلك عم يحكي، انت بتستنى لحد ما يخلص
    const fkey = ch === 'team' && teamish(r) && r.players.size > 2 ? 'T' + p.team : ch === 'leaders' ? 'L' : 'A';
    r.floor ||= new Map();
    { const f0 = r.floor.get(fkey);
      if (f0 && f0.id !== p.id && Date.now() - f0.t < 1200 && r.players.has(f0.id)) {
        if (Date.now() - (p.busyTold || 0) > 1500) { p.busyTold = Date.now(); io.to(p.id).emit('talkBusy', { by: f0.id }); }
        return;
      } }
    // تايمر اللاسلكي: كل واحد بيحكي لحد talkMaxSec ثانية، وبعدها بيستنى talkCoolSec ثواني
    { const g = config.game, now = Date.now();
      if (now < (p.talkBlockUntil || 0)) return;
      if (!p.talkStart || now - (p.lastVoice || 0) > 3000) p.talkStart = now;
      p.lastVoice = now;
      if (g.talkMaxSec > 0 && now - p.talkStart > g.talkMaxSec * 1000 + 500) {
        p.talkBlockUntil = now + (g.talkCoolSec || 10) * 1000; p.talkStart = 0;
        io.to(p.id).emit('talkCool', { ms: (g.talkCoolSec || 10) * 1000 }); return;
      } }
    // الدور بالحكي: كل قناة إلها "دور" واحد. اللي عم يحكي بيمسك الدور لحد ما يسكت ~0.9 ثانية،
    // وبعدها اللي بعده بيآخذ الدور لحاله. اللي بيحكي بنص كلام غيره بيوصله "استنى".
    r.floor.set(fkey, { id: p.id, t: Date.now() });
    const out = { from: p.id, ch, d: data, s: msg.s | 0 };
    for (const q of r.players.values()) {
      if (q === p || q.offline) continue;
      let ok = false;
      const oneVsOne = r.players.size === 2;
      if (r.mode !== 'teams' || oneVsOne) ok = ch === 'all';   // واحد ضد واحد: بدون قائد، بيحكوا مع بعض عادي
      else if (ch === 'team') ok = q.team === p.team;
      else if (ch === 'leaders') ok = leaderOf(r, p.team) === p.id && leaderOf(r, q.team) === q.id;
      if (ok) io.to(q.id).emit('voice', out);
    }
  });

  // خلص حكي: منفك الدور فوراً للي بعده
  socket.on('talkEnd', () => {
    const { r, p } = ctx(); if (!p || !r.floor) return;
    for (const [k, f] of r.floor) if (f.id === p.id) r.floor.delete(k);
  });

  socket.on('spectate', id => {
    const { r, p } = ctx(); if (!p || p.alive || !rateOk(socket, 5)) return;
    const old = p.spectating;
    const t = id && r.players.get(id);
    const allowed = t && t !== p && t.alive && !t.offline && (teamish(r) ? t.team === p.team : outMode(r)); // فريقك بس (وبكل واحد لحاله: أي حدا لما تكون طالع)
    p.spectating = allowed ? t.id : null;
    if (old && old !== p.spectating) io.to(old).emit('specCount', specCount(r, old));
    if (p.spectating) io.to(p.spectating).emit('specCount', specCount(r, p.spectating));
    else if (id) socket.emit('toast', 'ما بتقدر تتفرج على هاللاعب');
  });
  socket.on('frame', buf => {
    const { r, p } = ctx(); if (!p || !p.alive || !(buf instanceof Buffer) || buf.length > 90000) return;
    for (const q of r.players.values()) if (q.spectating === p.id) io.to(q.id).volatile.emit('frame', { from: p.id, d: buf });
  });

  socket.on('ping2', (t, ack) => typeof ack === 'function' && ack(t));
});

// أي غلط بسيط ما بيوقّف السيرفر كله (كان يطلّع كل اللاعبين ويخرّب اللعبة)
process.on('uncaughtException', e => console.error('خطأ (السيرفر كمّل):', e));
process.on('unhandledRejection', e => console.error('خطأ (السيرفر كمّل):', e));
// Render المجاني بينيّم السيرفر بعد 15 دقيقة بدون زوار، وبعدها بياخد دقيقة ليفتح (وبيبين صفحة Render).
// منخلي السيرفر يزور حاله كل 10 دقايق عشان يضل صاحي دايماً.
const SELF_URL = process.env.RENDER_EXTERNAL_URL || process.env.SELF_URL;
if (SELF_URL) setInterval(() => { fetch(SELF_URL.replace(/\/$/, '') + '/healthz').catch(() => {}); }, 10 * 60 * 1000);
server.on('error', e => { console.error('السيرفر ما قدر يشتغل:', e.message); process.exit(1); }); // Render بيعيد تشغيله لحاله
server.listen(PORT, () => console.log(`طخطخة شغالة على http://localhost:${PORT}  (لوحة المدير: /admin.html${ADMIN_KEY ? '' : ' — اضبط ADMIN_KEY'})`));
