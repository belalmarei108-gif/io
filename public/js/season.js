// زينة الموسم: تتغير تلقائيًا حسب التاريخ (الرئيسية فقط، خفيفة على الجهاز)
const SEASONS = {
  xmas:   { fx: ['❄', '❅', '❆'], n: 40, cls: 'ss-xmas',   badge: '🎄 عيد ميلاد مجيد' },
  winter: { fx: ['❄', '❅', '❆'], n: 22, cls: 'ss-winter' },
  spring: { fx: ['🌸', '🌼'],     n: 12, cls: 'ss-spring' },
  summer: { fx: ['✨'],           n: 10, cls: 'ss-summer' },
  autumn: { fx: ['🍂', '🍁', '🍂', '🍃'], n: 34, cls: 'ss-autumn' },
};
export function seasonOf(d = new Date()) {
  const m = d.getMonth() + 1, day = d.getDate();
  if ((m === 12 && day >= 10) || (m === 1 && day <= 7)) return 'xmas';
  if (m === 12 || m <= 2) return 'winter';
  if (m <= 5) return 'spring';
  if (m <= 8) return 'summer';
  return 'autumn';
}
export function applySeason(weakDev = false) {
  const q = new URLSearchParams(location.search).get('season');
  const key = SEASONS[q] ? q : seasonOf();
  const s = SEASONS[key], home = document.getElementById('home');
  if (!home) return key;
  document.body.classList.add(s.cls);
  const weak = weakDev || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (weak) document.body.classList.add('ss-still');
  const box = document.createElement('div');
  box.className = 'ss-fx'; box.setAttribute('aria-hidden', 'true');
  const n = weak ? 0 : s.n; // الأجهزة الضعيفة: زينة ثابتة بس، بدون ثلج نازل
  for (let i = 0; i < n; i++) {
    const e = document.createElement('i');
    e.textContent = s.fx[i % s.fx.length];
    e.style.cssText = `left:${Math.random() * 100}%;font-size:${10 + Math.random() * 14}px;animation-duration:${7 + Math.random() * 8}s,${2.5 + Math.random() * 2}s;animation-delay:-${Math.random() * 14}s,-${Math.random() * 3}s;opacity:${.45 + Math.random() * .5}`;
    box.appendChild(e);
  }
  home.appendChild(box);
  // الجندي بلبس الموسم (شاشة البداية + كبسة إنشاء غرفة)
  const sol = { xmas: 'xmas', winter: 'winter', autumn: 'autumn', summer: 'summer' }[key];
  if (sol) for (const img of document.querySelectorAll('.gt2-sol, #home .h2-create img')) img.src = `/img/soldier-${sol}.svg`;
  const gate = document.getElementById('gate');
  if (gate && n) gate.appendChild(box.cloneNode(true));
  const logo = home.querySelector('.h2-logo');
  const add = (html, el = home) => el && el.insertAdjacentHTML('beforeend', html);
  if (key === 'xmas') {
    add(HAT, logo);
    add(`<div class="ss-garland" aria-hidden="true">${BALLS}</div>`);
    add(`<div class="ss-corner ss-l" aria-hidden="true">${TREE}</div><div class="ss-corner ss-r" aria-hidden="true">${SANTA}</div>`);
    add(`<div class="ss-badge">${s.badge}</div>`);
  } else if (key === 'summer') {
    add(GLASSES, logo);
    add(`<div class="ss-sun" aria-hidden="true">${SUN}</div><div class="ss-heat" aria-hidden="true"></div>`);
    add(`<div class="ss-corner ss-l" aria-hidden="true">${PALM}</div><div class="ss-corner ss-r" aria-hidden="true">${BEACH}</div>`);
    add('<div class="ss-badge ss-sum">☀️ صيف حار!</div>');
  } else if (key === 'autumn') {
    add('<span class="ss-leaf" aria-hidden="true">🍁</span>', logo);
    add(`<div class="ss-garland ss-leaves" aria-hidden="true">${LEAVES}</div>`);
    add('<div class="ss-lv ss-l" aria-hidden="true"><i>🍁</i><i>🍂</i><i>🍁</i></div><div class="ss-lv ss-r" aria-hidden="true"><i>🍂</i><i>🍁</i><i>🍂</i></div>');
    add('<div class="ss-pile" aria-hidden="true">' + '🍂🍁🍂🍃🍁🍂🍁🍂🍃🍂🍁🍂🍁🍂🍃🍂🍁🍂🍂🍁'.repeat(2) + '</div>');
    add('<div class="ss-badge ss-aut">🍁 خريف</div>');
  } else if (key === 'spring') {
    add('<span class="ss-leaf" aria-hidden="true">🌸</span>', logo);
  } else if (key === 'winter') {
    add('<span class="ss-cap" aria-hidden="true"></span>', logo);
  }
  return key;
}

const HAT = '<svg class="ss-hat" viewBox="0 0 64 56" aria-hidden="true"><path d="M6 44 C14 20 30 6 50 8 C44 16 46 28 52 40 Z" fill="#d81e2c"/><path d="M50 8 C56 10 58 14 57 18" fill="none" stroke="#d81e2c" stroke-width="6" stroke-linecap="round"/><circle cx="57" cy="21" r="6" fill="#fff"/><rect x="2" y="40" width="54" height="12" rx="6" fill="#fff"/></svg>';
const GLASSES = '<svg class="ss-glasses" viewBox="0 0 80 28" aria-hidden="true"><path d="M2 6h76" stroke="#fff" stroke-width="3"/><path d="M6 6h28l-3 14a6 6 0 0 1-6 5H15a6 6 0 0 1-6-5z" fill="#111"/><path d="M46 6h28l-3 14a6 6 0 0 1-6 5H55a6 6 0 0 1-6-5z" fill="#111"/><path d="M12 9l6 0M52 9l6 0" stroke="#7fd4ff" stroke-width="3" stroke-linecap="round"/></svg>';
const SUN = '<svg viewBox="0 0 100 100"><g stroke="#ffc83d" stroke-width="6" stroke-linecap="round">' + Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return `<line x1="${50 + Math.cos(a) * 30}" y1="${50 + Math.sin(a) * 30}" x2="${50 + Math.cos(a) * 44}" y2="${50 + Math.sin(a) * 44}"/>`; }).join('') + '</g><circle cx="50" cy="50" r="22" fill="#ffd34d"/></svg>';
const BCOL = ['#e8333f', '#ffc83d', '#3fa9f5', '#5be38a', '#c86bff'];
const BALLS = Array.from({ length: 11 }, (_, i) => `<i style="--c:${BCOL[i % 5]};--d:${(i % 3) * 8 + 6}px;animation-delay:-${i * .4}s"></i>`).join('');
const TREE = '<svg viewBox="0 0 100 130"><rect x="43" y="106" width="14" height="18" rx="2" fill="#6b3d1f"/><path d="M50 18 L82 64 H66 L90 98 H10 L34 64 H18 Z" fill="#1f8a4c"/><path d="M50 18 L82 64 H66 L90 98 H50 Z" fill="#17733e"/><path d="M28 80 Q50 90 74 76" fill="none" stroke="#ffc83d" stroke-width="3"/><path d="M34 56 Q50 64 64 52" fill="none" stroke="#ffc83d" stroke-width="3"/><circle cx="36" cy="88" r="4" fill="#e8333f"/><circle cx="62" cy="84" r="4" fill="#3fa9f5"/><circle cx="46" cy="66" r="3.5" fill="#ffc83d"/><circle cx="58" cy="62" r="3.5" fill="#e8333f"/><circle cx="72" cy="92" r="3.5" fill="#c86bff"/><path d="M50 4 l4 9 10 1 -8 6 3 10 -9 -6 -9 6 3 -10 -8 -6 10 -1z" fill="#ffd34d"/></svg>';
const SANTA = '<svg viewBox="0 0 100 130"><ellipse cx="50" cy="100" rx="34" ry="28" fill="#d81e2c"/><rect x="16" y="96" width="68" height="9" fill="#2a1a12"/><rect x="44" y="95" width="12" height="11" rx="2" fill="#ffc83d"/><path d="M50 74 V126" stroke="#fff" stroke-width="7"/><circle cx="50" cy="56" r="20" fill="#f4c7a1"/><path d="M28 58 Q50 104 72 58 Q62 68 50 66 Q38 68 28 58Z" fill="#fff"/><path d="M40 64 Q50 60 60 64" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="43" cy="52" r="2.4" fill="#2a1a12"/><circle cx="57" cy="52" r="2.4" fill="#2a1a12"/><circle cx="50" cy="58" r="3.4" fill="#e88a7a"/><path d="M28 44 Q40 8 72 18 Q66 30 72 44Z" fill="#d81e2c"/><rect x="26" y="40" width="48" height="9" rx="4.5" fill="#fff"/><circle cx="74" cy="18" r="6" fill="#fff"/></svg>';

const LEAVES = Array.from({ length: 13 }, (_, i) => `<i style="--d:${(i % 3) * 7 + 4}px;animation-delay:-${i * .37}s">${['🍁', '🍂', '🍃'][i % 3]}</i>`).join('');
const ATREE = '<svg viewBox="0 0 100 130"><path d="M46 126 L48 80 L36 64 M48 84 L62 66 M47 100 L52 70" stroke="#5a3418" stroke-width="7" stroke-linecap="round" fill="none"/><circle cx="34" cy="52" r="24" fill="#c8501e"/><circle cx="64" cy="48" r="26" fill="#e0782a"/><circle cx="50" cy="30" r="24" fill="#f2a33a"/><circle cx="28" cy="34" r="14" fill="#d9622a"/><circle cx="74" cy="66" r="14" fill="#b8401a"/><circle cx="42" cy="44" r="5" fill="#ffd27a" opacity=".7"/><circle cx="62" cy="30" r="4" fill="#ffd27a" opacity=".7"/></svg>';
const PALM = '<svg viewBox="0 0 100 130"><path d="M52 128 Q46 90 56 46" stroke="#8a5a2b" stroke-width="8" fill="none" stroke-linecap="round"/><g fill="#2fae5a"><path d="M56 44 Q30 26 6 40 Q30 34 56 50Z"/><path d="M56 44 Q82 24 98 42 Q78 34 56 50Z"/><path d="M56 44 Q44 12 22 10 Q44 22 54 48Z"/><path d="M56 44 Q72 10 90 14 Q70 22 58 48Z"/><path d="M56 46 Q60 70 78 82 Q64 64 58 46Z"/></g><circle cx="52" cy="50" r="5" fill="#6b3d1f"/><circle cx="60" cy="52" r="5" fill="#6b3d1f"/></svg>';
const BEACH = '<svg viewBox="0 0 100 130" overflow="visible"><g class="ss-umb"><path d="M50 40 V126" stroke="#eee" stroke-width="4"/><path d="M6 46 Q50 -6 94 46 Z" fill="#ff5a4a"/><path d="M28 46 Q50 -6 72 46 Z" fill="#fff"/><path d="M42 46 Q50 -6 58 46 Z" fill="#ffc83d"/></g><g class="ss-ball"><circle cx="76" cy="112" r="14" fill="#fff"/><path d="M62 112 A14 14 0 0 1 76 98 V112Z" fill="#3fa9f5"/><path d="M76 126 A14 14 0 0 0 90 112 H76Z" fill="#ff5a4a"/></g></svg>';

// أغنية الموسم للرئيسية: بس بالكريسماس، وباقي المواسم الموسيقى العادية
export function seasonSong() {
  const q = new URLSearchParams(location.search).get('season');
  const key = SEASONS[q] ? q : seasonOf();
  return key === 'xmas' ? '/audio/season/xmas.mp3' : '';
}
