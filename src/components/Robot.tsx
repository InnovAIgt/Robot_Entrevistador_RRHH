import { PALETTE } from "../copy/ian";

export function Robot({ talking }: { talking: boolean }) {
  const stroke = PALETTE.navyDeep;
  return (
    <div className={`ian-bot ${talking ? "is-talking" : ""}`} aria-hidden="true">
      <svg className="ian-figure" viewBox="0 0 220 310" width="200" height="282">
        <defs>
          <linearGradient id="ian-suit" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={PALETTE.white} />
            <stop offset="100%" stopColor={PALETTE.gray} />
          </linearGradient>
          <radialGradient id="ian-flame" cx="50%" cy="35%" r="65%">
            <stop offset="0%" stopColor={PALETTE.white} />
            <stop offset="42%" stopColor={PALETTE.pink} />
            <stop offset="100%" stopColor={PALETTE.pink} stopOpacity="0" />
          </radialGradient>
          <filter id="ian-glow" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="2.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="ian-flame-blur" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>
        <ellipse className="ian-ground" cx="110" cy="292" rx="52" ry="8" fill={PALETTE.navyDeep} opacity="0.55" />
        <g className="ian-float">
          <g className="ian-thrust">
            <ellipse cx="110" cy="268" rx="28" ry="16" fill="url(#ian-flame)" filter="url(#ian-flame-blur)" />
            <ellipse cx="110" cy="260" rx="8" ry="5" fill={PALETTE.white} opacity="0.95" />
          </g>
          <g className="ian-arm">
            <rect x="62" y="184" width="18" height="32" rx="9" fill="url(#ian-suit)" stroke={stroke} strokeWidth="3.5" />
          </g>
          <g className="ian-arm">
            <rect x="140" y="184" width="18" height="32" rx="9" fill="url(#ian-suit)" stroke={stroke} strokeWidth="3.5" />
          </g>
          <rect x="78" y="176" width="64" height="54" rx="22" fill="url(#ian-suit)" stroke={stroke} strokeWidth="3.5" />
          <circle cx="110" cy="198" r="10" fill={PALETTE.red} />
          <circle cx="106" cy="194" r="3.2" fill={PALETTE.white} opacity="0.9" />
          <ellipse cx="94" cy="236" rx="14" ry="8" fill="url(#ian-suit)" stroke={stroke} strokeWidth="3.5" />
          <ellipse cx="126" cy="236" rx="14" ry="8" fill="url(#ian-suit)" stroke={stroke} strokeWidth="3.5" />
          <circle cx="110" cy="112" r="72" fill="url(#ian-suit)" stroke={stroke} strokeWidth="4" />
          <ellipse cx="84" cy="78" rx="22" ry="12" fill={PALETTE.white} opacity="0.55" />
          <rect x="60" y="96" width="100" height="54" rx="26" fill={PALETTE.visor} />
          <g className="ian-eye-open" filter="url(#ian-glow)">
            <circle cx="90" cy="120" r="8" fill={PALETTE.pink} />
            <circle cx="130" cy="120" r="8" fill={PALETTE.pink} />
          </g>
          <ellipse className="ian-lid" cx="90" cy="120" rx="9" ry="9" fill={PALETTE.visor} />
          <ellipse className="ian-lid" cx="130" cy="120" rx="9" ry="9" fill={PALETTE.visor} />
          <g className="ian-happy" filter="url(#ian-glow)">
            <path d="M78 126 L90 112 L102 126" fill="none" stroke={PALETTE.pink} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M118 126 L130 112 L142 126" fill="none" stroke={PALETTE.pink} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <path className="ian-smile" d="M96 138 Q110 148 124 138" fill="none" stroke={PALETTE.pink} strokeWidth="3.5" strokeLinecap="round" filter="url(#ian-glow)" />
          <ellipse className="ian-talk" cx="110" cy="140" rx="7" ry="8" fill={PALETTE.pink} filter="url(#ian-glow)" />
        </g>
      </svg>
    </div>
  );
}
