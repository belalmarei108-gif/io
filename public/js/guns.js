// رسومات الأسلحة (منظر من اليد) — SVG بسيط بألوان معدنية. الفوهة باتجاه نص الشاشة.
const M = '#2b2f33', D = '#16191c', H = '#4a5157', A = '#6b4f2e';
const wrap = (body) => `<defs><linearGradient id="gm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${H}"/><stop offset=".5" stop-color="${M}"/><stop offset="1" stop-color="${D}"/></linearGradient></defs><g transform="rotate(-14 150 120)">${body}</g>`;
export const GUNS_SVG = {
  knife: wrap(`<path d="M20 74 L170 60 L176 84 L40 86 Z" fill="#cfd6dc"/><path d="M20 74 L170 60 L172 68 Z" fill="#fff" opacity=".6"/>
    <rect x="170" y="52" width="14" height="40" rx="3" fill="${D}"/><rect x="184" y="62" width="90" height="22" rx="8" fill="${D}"/>
    <rect x="196" y="66" width="66" height="3" fill="${H}"/>`),
  pistol: wrap(`<rect x="70" y="58" width="150" height="34" rx="5" fill="url(#gm)"/><rect x="62" y="64" width="14" height="16" rx="2" fill="${D}"/>
    <path d="M170 90h46l14 70h-48z" fill="${D}"/><path d="M150 90q6 22 26 22" stroke="${D}" stroke-width="6" fill="none"/>
    <rect x="80" y="54" width="8" height="6" fill="${D}"/><rect x="200" y="54" width="12" height="6" fill="${D}"/><rect x="90" y="66" width="110" height="3" fill="${H}" opacity=".6"/>`),
  rifle: wrap(`<rect x="10" y="66" width="70" height="10" rx="2" fill="${D}"/><rect x="60" y="56" width="120" height="30" rx="4" fill="url(#gm)"/>
    <rect x="96" y="40" width="70" height="16" rx="3" fill="${D}"/><rect x="104" y="34" width="10" height="8" fill="${M}"/><rect x="150" y="34" width="10" height="8" fill="${M}"/>
    <path d="M130 86h26l-8 52h-22z" fill="${D}"/><path d="M175 60h70l30 14v40h-26l-20-24h-54z" fill="url(#gm)"/><path d="M190 86h24l10 60h-26z" fill="${D}"/>`),
  smg: wrap(`<rect x="40" y="66" width="50" height="12" rx="3" fill="${D}"/><rect x="80" y="54" width="120" height="34" rx="6" fill="url(#gm)"/>
    <path d="M110 88h22l-4 66h-20z" fill="${D}"/><path d="M175 88h24l10 50h-26z" fill="${D}"/><rect x="200" y="62" width="70" height="10" rx="3" fill="${M}"/>
    <rect x="96" y="46" width="60" height="10" rx="2" fill="${D}"/>`),
  shotgun: wrap(`<rect x="0" y="58" width="190" height="14" rx="4" fill="url(#gm)"/><rect x="20" y="74" width="120" height="14" rx="5" fill="${A}"/>
    <rect x="150" y="56" width="70" height="34" rx="5" fill="url(#gm)"/><path d="M210 62h60l20 30v30h-24l-24-30h-32z" fill="${A}"/><path d="M180 90h22l8 30h-22z" fill="${D}"/>`),
  sniper: wrap(`<rect x="-30" y="64" width="160" height="10" rx="3" fill="url(#gm)"/><rect x="100" y="56" width="110" height="28" rx="4" fill="url(#gm)"/>
    <rect x="96" y="28" width="110" height="20" rx="10" fill="${D}"/><rect x="86" y="24" width="18" height="28" rx="5" fill="${M}"/><rect x="198" y="26" width="16" height="24" rx="5" fill="${M}"/>
    <rect x="140" y="46" width="8" height="12" fill="${D}"/><path d="M200 60h60l30 20v34h-30l-20-26h-40z" fill="url(#gm)"/><path d="M170 84h22l8 44h-24z" fill="${D}"/>`),
};

// منظر التصويب (لما تعمل زوم): السلاح بيرتفع لنص الشاشة والمنظار على نقطة الطخ بالزبط
export const SIGHTS = {
  pistol: `<svg viewBox="0 0 400 300"><path d="M110 300 L130 170 H270 L290 300 Z" fill="#202427"/><rect x="128" y="150" width="144" height="34" rx="6" fill="#2b3034"/>
    <path d="M150 150 h40 v-22 h-14 v14 h-12 v-14 h-14z M210 150 h40 v-22 h-14 v14 h-12 v-14 h-14z" fill="#16191b"/><rect x="194" y="112" width="12" height="40" fill="#16191b"/><circle cx="200" cy="114" r="3" fill="#7dff8a"/></svg>`,
  rifle: `<svg viewBox="0 0 400 300"><path d="M120 300 L140 190 H260 L280 300 Z" fill="#202427"/><rect x="110" y="70" width="180" height="120" rx="16" fill="none" stroke="#1a1d20" stroke-width="16"/>
    <rect x="118" y="78" width="164" height="104" rx="10" fill="rgba(120,180,255,.10)"/><circle cx="200" cy="130" r="4" fill="#ff2a2a"/><circle cx="200" cy="130" r="9" fill="rgba(255,40,40,.25)"/></svg>`,
  smg: `<svg viewBox="0 0 400 300"><path d="M125 300 L145 195 H255 L275 300 Z" fill="#202427"/><circle cx="200" cy="130" r="62" fill="rgba(120,180,255,.08)" stroke="#1a1d20" stroke-width="14"/>
    <circle cx="200" cy="130" r="22" fill="none" stroke="#ff2a2a" stroke-width="2"/><circle cx="200" cy="130" r="3" fill="#ff2a2a"/></svg>`,
  shotgun: `<svg viewBox="0 0 400 300"><path d="M150 300 L175 140 H225 L250 300 Z" fill="#2b2f33"/><rect x="186" y="128" width="28" height="18" rx="4" fill="#1b1e21"/><circle cx="200" cy="130" r="6" fill="#ffd23f"/></svg>`,
};
