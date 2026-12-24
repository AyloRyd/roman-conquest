/** Треуголка Романа (двууголка «поперёк», как носил Наполеон): в рисунке 210×100, вершина полей по центру. */
export function BicorneShape() {
  return (
    <>
      <defs>
        <linearGradient id="hat-felt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a3a3a" />
          <stop offset=".55" stopColor="#151515" />
          <stop offset="1" stopColor="#050505" />
        </linearGradient>
      </defs>
      {/* тень */}
      <path d={HAT} fill="#000" opacity=".3" transform="translate(0 5)" />
      {/* фетр: высокая дуга, концы вытянуты в стороны и чуть приподняты, снизу выемка под голову */}
      <path d={HAT} fill="url(#hat-felt)" stroke="#0a0a0a" strokeWidth="2" strokeLinejoin="round" />
      {/* золотой галун по краю полей */}
      <path d={BRAID} fill="none" stroke="#d4ad55" strokeWidth="3" strokeLinecap="round" />
      {/* блик на фетре */}
      <path d="M62 36C80 24 104 20 124 25" fill="none" stroke="#fff" strokeOpacity=".18" strokeWidth="4" strokeLinecap="round" />
      {/* петлица и кокарда слева, как у Наполеона */}
      <rect x="77" y="36" width="7" height="38" rx="3" fill="#d4ad55" />
      <circle cx="80.5" cy="40" r="12" fill="#1f3a93" />
      <circle cx="80.5" cy="40" r="8" fill="#fff" />
      <circle cx="80.5" cy="40" r="4" fill="#c8102e" />
    </>
  );
}

export const HAT = 'M3 82C18 72 38 44 68 24C88 11 122 11 142 24C172 44 192 72 207 82C178 74 152 76 140 81C124 88 86 88 70 81C58 76 32 74 3 82Z';
export const BRAID = 'M16 74C32 64 50 42 76 28C94 19 116 19 134 28C160 42 178 64 194 74';
