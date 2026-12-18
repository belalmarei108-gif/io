// اللبس اللي بيظهر على اللاعبين بالكاميرا (واقع معزّز): خوذ، سترات، تيجان...
export const SKINS = [
  { id: 'none', name: 'بدون' },
  { id: 'soldier', name: 'جندي' },
  { id: 'ninja', name: 'نينجا' },
  { id: 'knight', name: 'فارس' },
  { id: 'king', name: 'ملك' },
  { id: 'astro', name: 'رائد فضاء' },
  { id: 'pirate', name: 'قرصان' },
];

const shade = (hex, k) => {
  const n = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  return '#' + n.map(v => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))).toString(16).padStart(2, '0')).join('');
};

// geo: head {x,y,r,ang} و torso [كتف يسار، كتف يمين، ورك يمين، ورك يسار] بإحداثيات الشاشة
export function drawSkin(g, skin, color, geo) {
  if (!skin || skin === 'none') return;
  g.save();
  g.globalAlpha = 0.92;
  if (geo.torso) torsoGear(g, skin, color, geo.torso);
  if (geo.head) { g.translate(geo.head.x, geo.head.y); g.rotate(geo.head.ang || 0); headGear(g, skin, color, geo.head.r); }
  g.restore();
}

function poly(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); }
function lerp(a, b, t) { return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }

function torsoGear(g, skin, color, t) {
  const [a, b, c, d] = t;
  const w = Math.hypot(a.x - b.x, a.y - b.y);
  if (skin === 'soldier' || skin === 'knight' || skin === 'astro') {
    // سترة واقية
    const top1 = lerp(a, b, 0.12), top2 = lerp(a, b, 0.88);
    const bot2 = lerp(d, c, 0.9), bot1 = lerp(d, c, 0.1);
    const fill = skin === 'knight' ? '#9aa4ad' : skin === 'astro' ? '#e9edf1' : '#4b5a3a';
    const gr = g.createLinearGradient(a.x, a.y, b.x, b.y);
    gr.addColorStop(0, shade(fill, -0.35)); gr.addColorStop(0.5, fill); gr.addColorStop(1, shade(fill, -0.35));
    g.fillStyle = gr; poly(g, [[top1.x, top1.y], [top2.x, top2.y], [bot2.x, bot2.y], [bot1.x, bot1.y]]); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = Math.max(1.5, w * 0.02); g.stroke();
    // شارة الفريق/اللون
    const m = lerp(lerp(a, b, 0.5), lerp(d, c, 0.5), 0.3);
    g.fillStyle = color; g.fillRect(m.x - w * 0.12, m.y - w * 0.06, w * 0.24, w * 0.12);
    if (skin === 'soldier') { // جيوب
      g.fillStyle = 'rgba(0,0,0,.25)';
      for (const k of [0.3, 0.5, 0.7]) { const p = lerp(lerp(d, c, k), lerp(a, b, k), 0.22); g.fillRect(p.x - w * 0.08, p.y - w * 0.1, w * 0.16, w * 0.18); }
    }
    // واقيات أكتاف
    g.fillStyle = shade(fill, -0.2);
    for (const s of [a, b]) { g.beginPath(); g.ellipse(s.x, s.y, w * 0.2, w * 0.13, 0, 0, Math.PI * 2); g.fill(); }
  } else if (skin === 'king') {
    // عباءة على الأكتاف
    g.fillStyle = shade('#7b1022', 0); poly(g, [[a.x - w * 0.12, a.y], [b.x + w * 0.12, b.y], [c.x + w * 0.2, c.y + w * 0.3], [d.x - w * 0.2, d.y + w * 0.3]]);
    g.globalAlpha = 0.55; g.fill(); g.globalAlpha = 0.92;
    g.fillStyle = '#f4f1e8';
    for (const s of [a, b]) { g.beginPath(); g.ellipse(s.x, s.y, w * 0.18, w * 0.1, 0, 0, Math.PI * 2); g.fill(); }
  } else if (skin === 'ninja') {
    const p = lerp(lerp(a, b, 0.5), lerp(d, c, 0.5), 0.85);
    g.fillStyle = color; g.fillRect(p.x - w * 0.5, p.y - w * 0.05, w, w * 0.1); // حزام
  } else if (skin === 'pirate') {
    g.strokeStyle = '#5a3a1a'; g.lineWidth = w * 0.08; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(c.x, c.y); g.stroke();
  }
}

function headGear(g, skin, color, r) {
  switch (skin) {
    case 'soldier': {
      g.translate(0, r * 0.32);
      const gr = g.createLinearGradient(0, -r * 1.3, 0, 0); gr.addColorStop(0, '#6b7a52'); gr.addColorStop(1, '#3d4a2e');
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, -r * 0.25, r * 1.18, r * 1.05, 0, Math.PI, 0); g.fill();
      g.fillRect(-r * 1.25, -r * 0.3, r * 2.5, r * 0.18);
      g.fillStyle = '#222'; g.fillRect(-r * 0.7, -r * 0.92, r * 1.4, r * 0.2); // نظارات ليلية
      g.fillStyle = color; g.fillRect(-r * 0.25, -r * 1.12, r * 0.5, r * 0.2);
      break;
    }
    case 'ninja': {
      g.fillStyle = '#111'; g.beginPath(); g.arc(0, 0, r * 1.08, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#e8d4b8'; g.fillRect(-r * 0.75, -r * 0.3, r * 1.5, r * 0.32); // فتحة العيون
      g.fillStyle = color; g.fillRect(-r * 1.1, -r * 0.72, r * 2.2, r * 0.22);
      g.beginPath(); g.moveTo(r * 1.05, -r * 0.65); g.lineTo(r * 1.9, -r * 0.4); g.lineTo(r * 1.7, -r * 0.15); g.closePath(); g.fill();
      break;
    }
    case 'knight': {
      const gr = g.createLinearGradient(-r, 0, r, 0); gr.addColorStop(0, '#6e7880'); gr.addColorStop(0.5, '#d7dde2'); gr.addColorStop(1, '#6e7880');
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, r * 1.12, r * 1.25, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#111'; for (const y of [-0.25, -0.05]) g.fillRect(-r * 0.7, y * r, r * 1.4, r * 0.1);
      g.fillStyle = color; g.beginPath(); g.moveTo(0, -r * 1.2); g.quadraticCurveTo(r * 0.9, -r * 2.1, r * 0.2, -r * 2.2); g.quadraticCurveTo(-r * 0.2, -r * 1.7, 0, -r * 1.2); g.fill();
      break;
    }
    case 'king': {
      g.fillStyle = '#f2c230'; g.strokeStyle = '#8a6400'; g.lineWidth = Math.max(1, r * 0.05);
      const y0 = -r * 0.85, h = r * 0.75, w = r * 1.0;
      poly(g, [[-w, y0], [-w, y0 - h * 0.6], [-w * 0.5, y0 - h * 0.25], [0, y0 - h], [w * 0.5, y0 - h * 0.25], [w, y0 - h * 0.6], [w, y0]]); g.fill(); g.stroke();
      g.fillStyle = color; for (const x of [-0.5, 0, 0.5]) { g.beginPath(); g.arc(x * w, y0 - h * 0.12, r * 0.09, 0, Math.PI * 2); g.fill(); }
      break;
    }
    case 'astro': {
      g.fillStyle = 'rgba(240,244,248,.95)'; g.beginPath(); g.arc(0, 0, r * 1.35, 0, Math.PI * 2); g.fill();
      const gr = g.createLinearGradient(-r, -r, r, r); gr.addColorStop(0, 'rgba(255,220,120,.85)'); gr.addColorStop(1, 'rgba(30,60,120,.85)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, r * 0.95, r * 0.8, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(-r * 0.4, -r * 0.35, r * 0.25, r * 0.12, -0.6, 0, Math.PI * 2); g.fill();
      g.fillStyle = color; g.fillRect(-r * 0.2, -r * 1.35, r * 0.4, r * 0.18);
      break;
    }
    case 'pirate': {
      g.fillStyle = '#1a1a1a'; g.beginPath(); g.moveTo(-r * 1.6, -r * 0.55); g.quadraticCurveTo(0, -r * 2.3, r * 1.6, -r * 0.55); g.quadraticCurveTo(0, -r * 0.95, -r * 1.6, -r * 0.55); g.fill();
      g.fillStyle = '#f5f5f5'; g.beginPath(); g.arc(0, -r * 1.1, r * 0.16, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.arc(r * 0.35, -r * 0.15, r * 0.22, 0, Math.PI * 2); g.fill(); // عصابة عين
      g.strokeStyle = '#111'; g.lineWidth = r * 0.06; g.beginPath(); g.moveTo(-r, -r * 0.5); g.lineTo(r, r * 0.1); g.stroke();
      g.strokeStyle = color; g.lineWidth = r * 0.12; g.beginPath(); g.moveTo(-r * 1.4, -r * 0.62); g.quadraticCurveTo(0, -r * 1.0, r * 1.4, -r * 0.62); g.stroke();
      break;
    }
  }
}
