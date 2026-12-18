// أيقونات الأسلحة بالمربعات (منظر من الجنب، ملونة وواقعية) — المساحة 300×160
const G = `<defs>
 <linearGradient id="gK" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b6268"/><stop offset=".5" stop-color="#2c3136"/><stop offset="1" stop-color="#121417"/></linearGradient>
 <linearGradient id="gK2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a4046"/><stop offset="1" stop-color="#0e1012"/></linearGradient>
 <linearGradient id="gS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f7f9"/><stop offset=".5" stop-color="#b9c2c9"/><stop offset="1" stop-color="#7d8790"/></linearGradient>
 <linearGradient id="gW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c98a4e"/><stop offset=".55" stop-color="#8f5a2c"/><stop offset="1" stop-color="#5c3818"/></linearGradient>
 <linearGradient id="gP" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9aa1a7"/><stop offset=".5" stop-color="#5d646a"/><stop offset="1" stop-color="#33383d"/></linearGradient>
</defs>`;
export const GUNS_SVG = {
  knife: G + `<path d="M16 82 Q60 60 168 64 L176 92 Q90 96 16 82 Z" fill="url(#gS)"/>
    <path d="M18 81 Q62 63 168 66" stroke="#fff" stroke-width="2" fill="none" opacity=".8"/>
    <path d="M96 92 l6 -6 6 6 6 -6 6 6 6 -6 6 6 6 -6 6 6 6 -6 6 6" stroke="#6b747b" stroke-width="2" fill="none"/>
    <rect x="168" y="54" width="14" height="50" rx="3" fill="url(#gK)"/>
    <path d="M182 64 H272 Q290 66 290 79 Q290 92 272 94 H182 Z" fill="url(#gK2)"/>
    <g stroke="#000" stroke-width="3" opacity=".55"><path d="M200 66V92M214 66V92M228 66V92M242 66V92M256 66V92"/></g>
    <circle cx="281" cy="79" r="4" fill="#8c949a"/>`,
  pistol: G + `<path d="M40 44 H252 Q262 44 262 54 V78 H40 Z" fill="url(#gP)"/>
    <g stroke="#2a2e32" stroke-width="3"><path d="M210 50V74M220 50V74M230 50V74M240 50V74"/></g>
    <rect x="44" y="38" width="10" height="7" fill="#2a2e32"/><rect x="232" y="37" width="16" height="8" rx="2" fill="#2a2e32"/>
    <path d="M40 78 H250 V92 H40 Z" fill="url(#gK2)"/><rect x="28" y="58" width="14" height="12" rx="2" fill="#1d2125"/>
    <path d="M176 92 H246 L262 152 Q262 158 254 158 H202 Q194 158 192 150 Z" fill="url(#gK2)"/>
    <g fill="#000" opacity=".35"><circle cx="214" cy="116" r="2"/><circle cx="226" cy="116" r="2"/><circle cx="220" cy="128" r="2"/><circle cx="232" cy="128" r="2"/><circle cx="226" cy="140" r="2"/><circle cx="238" cy="140" r="2"/></g>
    <path d="M136 92 Q136 124 168 124 H182" stroke="#1a1d20" stroke-width="7" fill="none"/><path d="M158 92 q4 14 -2 22" stroke="#4a5157" stroke-width="5" fill="none"/>`,
  rifle: G + `<rect x="2" y="66" width="44" height="8" rx="2" fill="#1a1d20"/><rect x="2" y="61" width="8" height="18" rx="2" fill="#1a1d20"/>
    <path d="M44 56 H150 V88 H44 Z" fill="url(#gK)"/><g fill="#0c0e10" opacity=".7"><rect x="50" y="62" width="94" height="3"/><rect x="50" y="78" width="94" height="3"/></g>
    <rect x="60" y="42" width="12" height="16" fill="#1a1d20"/><rect x="58" y="40" width="16" height="5" fill="#2a2f33"/>
    <rect x="96" y="46" width="132" height="9" fill="#24292d"/><g fill="#0c0e10"><rect x="100" y="46" width="4" height="9"/><rect x="110" y="46" width="4" height="9"/><rect x="120" y="46" width="4" height="9"/><rect x="130" y="46" width="4" height="9"/><rect x="140" y="46" width="4" height="9"/><rect x="200" y="46" width="4" height="9"/><rect x="210" y="46" width="4" height="9"/><rect x="220" y="46" width="4" height="9"/></g>
    <path d="M150 54 H236 V90 H150 Z" fill="url(#gK)"/><rect x="214" y="44" width="10" height="12" fill="#1a1d20"/>
    <path d="M128 88 H154 L146 144 Q144 150 136 148 L120 144 Z" fill="url(#gK2)"/>
    <path d="M168 90 H198 L196 102 Q190 130 172 150 L158 146 Q172 122 168 98 Z" fill="url(#gK2)"/>
    <path d="M150 90 Q150 108 166 108" stroke="#1a1d20" stroke-width="5" fill="none"/>
    <path d="M236 56 H252 V88 H236 Z" fill="#2a2f33"/><path d="M252 68 H284 V76 H252 Z" fill="#1d2125"/><rect x="282" y="64" width="14" height="16" rx="2" fill="#2a2f33"/>
    <path d="M10 60 H46 V92 H24 Q12 92 10 80 Z" fill="url(#gK2)"/>`,
  smg: G + `<path d="M10 62 H60 V70 H18 V84 H60 V90 H10 Z" fill="#1d2125"/>
    <path d="M58 52 H210 Q218 52 218 60 V88 H58 Z" fill="url(#gK)"/><rect x="66" y="44" width="120" height="8" fill="#24292d"/>
    <rect x="76" y="38" width="10" height="8" fill="#1a1d20"/><rect x="170" y="38" width="10" height="8" fill="#1a1d20"/>
    <path d="M190 58 H262 V82 H190 Z" fill="url(#gK2)"/><g stroke="#000" stroke-width="2" opacity=".5"><path d="M200 62V78M210 62V78M220 62V78M230 62V78M240 62V78M250 62V78"/></g>
    <rect x="262" y="66" width="30" height="9" rx="2" fill="#2a2f33"/>
    <path d="M100 88 H124 L122 102 Q116 124 104 150 L88 146 Q100 122 100 100 Z" fill="url(#gK2)"/>
    <path d="M150 88 H174 L170 140 Q168 150 160 148 L144 146 Z" fill="url(#gK2)"/>
    <path d="M124 90 Q124 108 140 108" stroke="#1a1d20" stroke-width="5" fill="none"/>`,
  shotgun: G + `<path d="M4 70 Q4 58 18 58 L82 64 V92 L24 112 Q8 116 4 104 Z" fill="url(#gW)"/>
    <path d="M10 62 Q40 60 80 66" stroke="#e0a76a" stroke-width="2" fill="none" opacity=".6"/>
    <path d="M80 60 H146 V92 H80 Z" fill="url(#gK)"/><path d="M100 92 H124 L120 104 H104 Z" fill="#1a1d20"/>
    <path d="M100 92 Q100 108 116 108" stroke="#1a1d20" stroke-width="5" fill="none"/>
    <rect x="146" y="60" width="148" height="10" rx="3" fill="url(#gK)"/><rect x="146" y="72" width="132" height="9" rx="3" fill="url(#gK2)"/>
    <path d="M170 68 H244 Q252 68 252 76 V84 Q252 92 244 92 H170 Q162 92 162 84 V76 Q162 68 170 68 Z" fill="url(#gW)"/>
    <g stroke="#4a2c12" stroke-width="2.5"><path d="M180 70V90M190 70V90M200 70V90M210 70V90M220 70V90M230 70V90"/></g>
    <circle cx="290" cy="58" r="3" fill="#e9c56b"/>`,
  sniper: G + `<path d="M2 66 Q2 54 16 54 L70 60 V88 L20 104 Q4 106 2 94 Z" fill="url(#gK2)"/><rect x="24" y="80" width="30" height="7" rx="3" fill="#3a4046"/>
    <path d="M68 58 H160 V86 H68 Z" fill="url(#gK)"/>
    <rect x="72" y="32" width="96" height="16" rx="8" fill="url(#gK)"/><rect x="62" y="28" width="22" height="24" rx="6" fill="#1a1d20"/><rect x="160" y="26" width="26" height="28" rx="6" fill="#1a1d20"/>
    <rect x="110" y="26" width="12" height="10" rx="2" fill="#2a2f33"/><rect x="88" y="46" width="10" height="12" fill="#1a1d20"/><rect x="146" y="46" width="10" height="12" fill="#1a1d20"/>
    <path d="M150 66 L176 92" stroke="#1a1d20" stroke-width="5" stroke-linecap="round"/><circle cx="178" cy="94" r="6" fill="#2a2f33"/>
    <path d="M96 86 H118 L114 128 Q112 136 104 134 L92 132 Z" fill="url(#gK2)"/>
    <path d="M158 62 H298 V70 H158 Z" fill="url(#gK)"/><rect x="284" y="59" width="14" height="14" rx="2" fill="#24292d"/>
    <path d="M222 72 L206 120 M226 72 L242 120" stroke="#2a2f33" stroke-width="4" stroke-linecap="round"/>`,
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
