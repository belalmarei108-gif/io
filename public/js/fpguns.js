// منظر السلاح من عين اللاعب (من ورا، بالإيد) — متل ألعاب الطخ.
// المساحة 400×400، ونقطة التصويب (المنظار/الشعيرة) دايماً عند (200,110) عشان تركب على نص الشاشة بالزبط.
const defs = `<defs>
  <linearGradient id="fpM" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5d656c"/><stop offset=".45" stop-color="#2e3439"/><stop offset="1" stop-color="#15181b"/></linearGradient>
  <linearGradient id="fpMH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#121417"/><stop offset=".5" stop-color="#454c53"/><stop offset="1" stop-color="#121417"/></linearGradient>
  <linearGradient id="fpD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c3136"/><stop offset="1" stop-color="#101214"/></linearGradient>
  <linearGradient id="fpS" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9b892"/><stop offset=".55" stop-color="#c58a63"/><stop offset="1" stop-color="#8d5639"/></linearGradient>
  <linearGradient id="fpW" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3e2716"/><stop offset=".5" stop-color="#7a5232"/><stop offset="1" stop-color="#3e2716"/></linearGradient>
  <linearGradient id="fpB" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9aa3ab"/><stop offset=".5" stop-color="#f2f5f7"/><stop offset="1" stop-color="#8b949c"/></linearGradient>
  <radialGradient id="fpL" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#5f86a8"/><stop offset=".5" stop-color="#1b2a3a"/><stop offset="1" stop-color="#05080c"/></radialGradient>
</defs>`;

// الإيد الشمال (ماسكة قدام السلاح) جاي من تحت يسار
const leftHand = `<g>
  <path d="M-70 400 L-20 318 C30 292 92 268 140 250 C160 243 178 248 184 262 C190 278 182 294 166 300 C118 322 70 360 52 400 Z" fill="url(#fpS)"/>
  <path d="M-20 318 C30 292 92 268 140 250" stroke="#f3c9a6" stroke-width="3" fill="none" opacity=".5"/>
  <rect x="136" y="256" width="50" height="17" rx="8.5" fill="url(#fpS)" stroke="#7d4a30" stroke-width="1.2"/>
  <rect x="132" y="274" width="52" height="17" rx="8.5" fill="url(#fpS)" stroke="#7d4a30" stroke-width="1.2"/>
  <rect x="130" y="292" width="50" height="16" rx="8" fill="url(#fpS)" stroke="#7d4a30" stroke-width="1.2"/>
  <path d="M120 252 C140 236 166 232 186 236 C192 238 192 246 186 248 C166 248 146 252 130 262 Z" fill="url(#fpS)" stroke="#7d4a30" stroke-width="1.2"/>
</g>`;

// ستوك/أنبوب لورا لتحت (أقرب شي لعينك)
const stock = (fill = 'url(#fpMH)') => `<path d="M160 240 L240 240 L266 400 L134 400 Z" fill="${fill}"/>
  <path d="M168 270 H232 M164 300 H236 M160 330 H240" stroke="#0b0d0f" stroke-width="3" opacity=".55"/>`;

const receiver = `<path d="M144 170 L256 170 L264 238 L136 238 Z" fill="url(#fpM)"/>
  <path d="M152 176 H248" stroke="#6c757d" stroke-width="2" opacity=".6"/>
  <g fill="#0f1113" opacity=".7"><rect x="158" y="180" width="84" height="4"/><rect x="156" y="190" width="88" height="4"/><rect x="154" y="200" width="92" height="4"/></g>
  <rect x="148" y="226" width="104" height="16" rx="5" fill="#16191c"/><rect x="236" y="221" width="28" height="13" rx="4" fill="#24292d"/>`;

// شعيرة قدام (بعيدة) — راسها على نقطة التصويب
const frontPost = `<path d="M186 150 L214 150 L210 132 L190 132 Z" fill="#1d2125"/>
  <rect x="198.3" y="110" width="3.4" height="24" fill="#0c0e10"/>`;

export const FP = {
  rifle: defs + frontPost + `
    <path d="M158 150 L242 150 L246 174 L154 174 Z" fill="url(#fpM)"/>
    <path d="M162 152 L162 92 Q162 82 171 82 L178 82 L186 98 L186 152 Z" fill="url(#fpD)"/>
    <path d="M238 152 L238 92 Q238 82 229 82 L222 82 L214 98 L214 152 Z" fill="url(#fpD)"/>
    <rect x="192" y="126" width="16" height="26" fill="#14171a"/>
    <circle cx="200" cy="110" r="19" fill="none" stroke="#14171a" stroke-width="13"/>
    <circle cx="200" cy="110" r="12.5" fill="none" stroke="#4b535a" stroke-width="1.6"/>` +
    receiver + stock() + `<path d="M236 250 L264 250 L276 330 L246 330 Z" fill="#1a1d20"/>` + leftHand,

  smg: defs + `
    <path d="M150 66 H250 Q262 66 262 78 V150 H138 V78 Q138 66 150 66 Z" fill="url(#fpD)"/>
    <rect x="152" y="78" width="96" height="62" rx="7" fill="rgba(150,205,255,.13)" stroke="#5a636b" stroke-width="2"/>
    <circle cx="200" cy="110" r="9" fill="rgba(255,40,40,.28)"/><circle cx="200" cy="110" r="3.4" fill="#ff2a2a"/>
    <path d="M154 150 L246 150 L250 172 L150 172 Z" fill="url(#fpM)"/>` +
    receiver + stock() + `<path d="M232 246 L258 246 L262 360 L236 360 Z" fill="#1a1d20"/>` + leftHand,

  pistol: defs + `
    <rect x="196" y="104" width="8" height="22" fill="#121416"/><circle cx="200" cy="109" r="2.7" fill="#6dff7a"/>
    <rect x="150" y="118" width="100" height="88" rx="11" fill="url(#fpM)"/>
    <g stroke="#0d0f11" stroke-width="3" opacity=".55"><path d="M162 150 V196 M172 150 V196 M228 150 V196 M238 150 V196"/></g>
    <rect x="150" y="97" width="42" height="25" rx="3" fill="#16191b"/><rect x="208" y="97" width="42" height="25" rx="3" fill="#16191b"/>
    <circle cx="176" cy="109" r="4" fill="#eef2f4"/><circle cx="224" cy="109" r="4" fill="#eef2f4"/>
    <rect x="186" y="186" width="28" height="22" rx="4" fill="#1b1f22"/>
    <path d="M158 206 L242 206 L250 300 L150 300 Z" fill="url(#fpD)"/>
    <path d="M-60 400 L-6 322 C36 296 96 270 150 246 C164 240 176 250 172 268 L166 312 C150 352 120 384 104 400 Z" fill="url(#fpS)"/>
    <path d="M460 400 L406 322 C364 296 304 270 250 246 C236 240 224 250 228 268 L234 312 C250 352 280 384 296 400 Z" fill="url(#fpS)"/>
    <path d="M136 266 C140 238 150 214 163 202 C170 197 177 204 173 212 C165 228 158 248 155 270 Z" fill="url(#fpS)" stroke="#7d4a30" stroke-width="1.2"/>
    <path d="M264 266 C260 238 250 214 237 202 C230 197 223 204 227 212 C235 228 242 248 245 270 Z" fill="url(#fpS)" stroke="#7d4a30" stroke-width="1.2"/>
    <rect x="146" y="262" width="108" height="22" rx="11" fill="url(#fpS)" stroke="#7d4a30" stroke-width="1.2"/>
    <rect x="150" y="285" width="100" height="21" rx="10.5" fill="url(#fpS)" stroke="#7d4a30" stroke-width="1.2"/>
    <path d="M200 262 V306" stroke="#7d4a30" stroke-width="1.2"/>`,

  shotgun: defs + `
    <circle cx="200" cy="110" r="5" fill="#ffd23f"/><circle cx="198.5" cy="108.5" r="1.6" fill="#fff8d6"/>
    <path d="M190 116 L210 116 L236 172 L164 172 Z" fill="url(#fpD)"/>
    <ellipse cx="200" cy="140" rx="22" ry="8" fill="#0b0d0f" opacity=".5"/>
    <path d="M194 115 L206 115 L216 172 L184 172 Z" fill="url(#fpM)"/>
    <path d="M198 118 L202 118 L204 170 L196 170 Z" fill="#0f1113" opacity=".6"/>
    <path d="M146 170 L254 170 L262 240 L138 240 Z" fill="url(#fpM)"/>
    <rect x="152" y="196" width="96" height="6" fill="#0f1113" opacity=".6"/>` +
    stock('url(#fpW)') + `<path d="M120 236 L170 236 L176 300 L118 300 Z" fill="url(#fpW)" opacity=".95"/>` + leftHand,

  sniper: defs + `
    <rect x="174" y="146" width="52" height="26" rx="4" fill="#1a1d20"/>
    <circle cx="200" cy="110" r="42" fill="#111315" stroke="#30363b" stroke-width="7"/>
    <circle cx="200" cy="110" r="30" fill="url(#fpL)"/>
    <path d="M182 96 Q190 88 202 87" stroke="#cfe6ff" stroke-width="3" fill="none" opacity=".55"/>
    <path d="M144 172 L256 172 L264 240 L136 240 Z" fill="url(#fpM)"/>
    <path d="M254 200 L302 214" stroke="#1a1d20" stroke-width="9" stroke-linecap="round"/><circle cx="306" cy="216" r="13" fill="#24292d"/>` +
    stock('url(#fpW)') + leftHand,

  knife: defs + `
    <path d="M248 300 L204 150 Q199 134 194 151 L224 312 Z" fill="url(#fpB)"/>
    <path d="M204 150 Q199 134 194 151 L214 250" stroke="#fff" stroke-width="2" fill="none" opacity=".7"/>
    <rect x="214" y="296" width="52" height="16" rx="5" fill="#1b1e21" transform="rotate(-16 240 304)"/>
    <path d="M232 312 L262 306 L300 400 L262 400 Z" fill="#16191c"/>
    <path d="M460 400 L420 310 C390 300 330 296 280 300 C258 302 248 316 252 334 C256 352 276 362 300 362 L330 400 Z" fill="url(#fpS)"/>
    <rect x="236" y="318" width="54" height="18" rx="9" fill="url(#fpS)" stroke="#7d4a30" stroke-width="1.2" transform="rotate(-14 262 327)"/>
    <rect x="242" y="338" width="54" height="18" rx="9" fill="url(#fpS)" stroke="#7d4a30" stroke-width="1.2" transform="rotate(-14 268 347)"/>
    <rect x="250" y="358" width="50" height="17" rx="8.5" fill="url(#fpS)" stroke="#7d4a30" stroke-width="1.2" transform="rotate(-14 274 366)"/>`,
};

// أيقونات الأزرار
export const ICONS = {
  mic: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`,
  torch: `<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(-40 12 12)"><rect x="9" y="10" width="6" height="11" rx="1.5" fill="currentColor"/><path d="M7 4h10l-2 6H9z" fill="currentColor"/><rect x="11" y="13" width="2" height="3" fill="#0b0f12"/></g><path d="M3 4l2 1.5M2 8.5h2.5M6.5 1.5l.8 2.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  people: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.2" fill="currentColor"/><circle cx="5.5" cy="9.5" r="2.4" fill="currentColor"/><circle cx="18.5" cy="9.5" r="2.4" fill="currentColor"/><path d="M6 19c0-3.5 2.7-6 6-6s6 2.5 6 6zM0.5 18c0-2.6 1.9-4.6 4.6-4.6 1 0 1.8.2 2.5.7-1.4 1.1-2.2 2.6-2.4 3.9zM23.5 18c0-2.6-1.9-4.6-4.6-4.6-1 0-1.8.2-2.5.7 1.4 1.1 2.2 2.6 2.4 3.9z" fill="currentColor"/></svg>`,
  bullet: `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="ibl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9aa6b0"/><stop offset=".5" stop-color="#f4f8fb"/><stop offset="1" stop-color="#8794a0"/></linearGradient></defs><g transform="rotate(45 32 32)"><path d="M25 22 Q25 6 32 2 Q39 6 39 22 Z" fill="url(#ibl)"/><rect x="25" y="23" width="14" height="30" rx="2" fill="url(#ibl)"/><rect x="24" y="53" width="16" height="6" rx="1.5" fill="#cfd8de"/></g></svg>`,
  reload: `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M46 20 A20 20 0 1 0 52 36" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/><path d="M38 8 L54 18 L40 28 Z" fill="currentColor"/></svg>`,
  gear: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96a7 7 0 0 0-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.47.47 0 0 0-.47.41l-.36 2.54a7.4 7.4 0 0 0-1.62.94l-2.39-.96a.48.48 0 0 0-.59.22L2.74 8.87a.47.47 0 0 0 .12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54a7 7 0 0 0 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.48.48 0 0 0-.12-.61zM12 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2z"/></svg>`,
  door: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H5z" fill="currentColor" opacity=".9"/><circle cx="12.6" cy="12.5" r="1.3" fill="#c0392b"/><path d="M17 12h5m-2.2-2.6L22.4 12l-2.6 2.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  dots: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="2.3" fill="currentColor"/><circle cx="12" cy="12" r="2.3" fill="currentColor"/><circle cx="12" cy="19" r="2.3" fill="currentColor"/></svg>`,
  play: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>`,
  stop: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>`,
  exit: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor"/></svg>`,
  map: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zm0 2.2 6 2v11.6l-6-2z"/></svg>`,
  target: `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="13" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="24" cy="24" r="3" fill="currentColor"/><path d="M24 4v10M24 34v10M4 24h10M34 24h10" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`,
  grenade: `<svg viewBox="0 0 300 160" aria-hidden="true"><defs><radialGradient id="gnO" cx=".38" cy=".35" r=".75"><stop offset="0" stop-color="#9aa35c"/><stop offset=".6" stop-color="#5d6533"/><stop offset="1" stop-color="#2f3418"/></radialGradient><linearGradient id="gnM" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7d868d"/><stop offset=".5" stop-color="#e2e7ea"/><stop offset="1" stop-color="#6c757c"/></linearGradient></defs><ellipse cx="150" cy="104" rx="38" ry="46" fill="url(#gnO)"/><g stroke="#262b12" stroke-width="3" opacity=".6" fill="none"><path d="M114 92 Q150 98 186 92M112 112 Q150 118 188 112M114 132 Q150 136 186 132M150 58 V150M130 62 Q124 104 132 146M170 62 Q176 104 168 146"/></g><rect x="134" y="44" width="32" height="18" rx="3" fill="url(#gnM)"/><path d="M162 48 L194 66 L196 104 L186 100 L184 72 L160 58 Z" fill="url(#gnM)"/><circle cx="122" cy="44" r="12" fill="none" stroke="url(#gnM)" stroke-width="5"/><path d="M132 50 L140 52" stroke="#c8ced2" stroke-width="4"/></svg>`,
  radio: `<svg viewBox="0 0 40 64" aria-hidden="true"><rect x="25" y="0" width="4" height="16" rx="2" fill="currentColor"/><rect x="6" y="14" width="26" height="48" rx="6" fill="currentColor"/><rect x="10" y="19" width="18" height="12" rx="2" fill="#0b0f0c" opacity=".55"/><g fill="#0b0f0c" opacity=".55"><circle cx="13" cy="40" r="2"/><circle cx="19" cy="40" r="2"/><circle cx="25" cy="40" r="2"/><circle cx="13" cy="47" r="2"/><circle cx="19" cy="47" r="2"/><circle cx="25" cy="47" r="2"/></g></svg>`,
};
