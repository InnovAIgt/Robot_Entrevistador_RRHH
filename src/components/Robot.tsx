import { PALETTE } from "../copy/ian";

export function Robot({ talking }: { talking: boolean }) {
  const stroke = PALETTE.outline;
  return (
    <div className={`ian-bot ${talking ? "is-talking" : ""}`} aria-hidden="true">
      <svg className="ian-figure" viewBox="0 0 280 340" width="220" height="267">
        <defs>
          <linearGradient id="ian-suit" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={PALETTE.white} />
            <stop offset="78%" stopColor={PALETTE.white} />
            <stop offset="100%" stopColor={PALETTE.gray} />
          </linearGradient>
          <filter id="ian-glow" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="2.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <ellipse className="ian-ground" cx="140" cy="318" rx="58" ry="10" fill="#00A8B8" opacity="0.45" />
        <g className="ian-float">
          <g className="ian-arm ian-arm-down">
            <rect x="186" y="196" width="26" height="52" rx="13" fill="url(#ian-suit)" stroke={stroke} strokeWidth="6" />
          </g>
          <g className="ian-arm ian-arm-up" transform="rotate(64 108 198)">
            <rect x="94" y="186" width="28" height="66" rx="14" fill="url(#ian-suit)" stroke={stroke} strokeWidth="6" />
          </g>
          <path
            d="M104 196 Q92 210 98 236 Q106 272 140 276 Q174 272 182 236 Q188 210 176 196 Q158 188 140 188 Q122 188 104 196 Z"
            fill="url(#ian-suit)"
            stroke={stroke}
            strokeWidth="6"
            strokeLinejoin="round"
          />
          <ellipse cx="140" cy="228" rx="16" ry="12" fill={PALETTE.glow} filter="url(#ian-glow)" />
          <ellipse cx="135" cy="224" rx="5" ry="3" fill={PALETTE.white} opacity="0.9" />
          <circle cx="140" cy="118" r="84" fill="url(#ian-suit)" stroke={stroke} strokeWidth="7" />
          <ellipse cx="140" cy="132" rx="60" ry="54" fill={PALETTE.visor} />
          <ellipse cx="140" cy="86" rx="28" ry="16" fill={PALETTE.white} />
          <g className="ian-eyes ian-eyes-happy" filter="url(#ian-glow)">
            <path d="M104 132 Q120 114 136 132" fill="none" stroke={PALETTE.glow} strokeWidth="6" strokeLinecap="round" />
            <path d="M144 132 Q160 114 176 132" fill="none" stroke={PALETTE.glow} strokeWidth="6" strokeLinecap="round" />
          </g>
          <g className="ian-eyes ian-eyes-round" filter="url(#ian-glow)">
            <circle cx="118" cy="126" r="8" fill={PALETTE.glow} />
            <circle cx="162" cy="126" r="8" fill={PALETTE.glow} />
          </g>
          <ellipse className="ian-smile" cx="140" cy="158" rx="9" ry="8" fill={PALETTE.glow} filter="url(#ian-glow)" />
          <ellipse className="ian-talk" cx="140" cy="160" rx="11" ry="13" fill={PALETTE.glow} filter="url(#ian-glow)" />
        </g>
      </svg>
    </div>
  );
}
