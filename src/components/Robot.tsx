export function Robot({ talking }: { talking: boolean }) {
  return (
    <div className={`ian-bot ${talking ? "is-talking" : ""}`} aria-hidden="true">
      <svg className="ian-figure" viewBox="0 0 220 280" width="200" height="254">
        <ellipse className="ian-ground" cx="110" cy="268" rx="46" ry="8" fill="#0B1F4D" opacity="0.16" />
        <g className="ian-float">
        <line x1="110" y1="28" x2="110" y2="14" stroke="#0B1F4D" strokeWidth="4" strokeLinecap="round" />
        <circle className="ian-ball" cx="110" cy="10" r="9" fill="#D4001A" />
        <circle cx="38" cy="92" r="16" fill="#F3F6FF" stroke="#0B1F4D" strokeWidth="4" />
        <circle cx="182" cy="92" r="16" fill="#F3F6FF" stroke="#0B1F4D" strokeWidth="4" />
        <g className="ian-arm ian-arm-left">
          <rect x="40" y="168" width="22" height="58" rx="11" fill="#0B1F4D" />
        </g>
        <g className="ian-arm ian-arm-right">
          <rect x="158" y="168" width="22" height="58" rx="11" fill="#0B1F4D" />
        </g>
        <rect x="58" y="162" width="104" height="78" rx="36" fill="#D4001A" />
        <circle cx="110" cy="196" r="12" fill="#FFFFFF" />
        <ellipse cx="86" cy="246" rx="16" ry="9" fill="#0B1F4D" />
        <ellipse cx="134" cy="246" rx="16" ry="9" fill="#0B1F4D" />
        <circle cx="110" cy="96" r="68" fill="#F3F6FF" stroke="#0B1F4D" strokeWidth="5" />
        <rect x="58" y="70" width="104" height="64" rx="30" fill="#0B1F4D" />
        <g className="ian-eye">
          <ellipse cx="86" cy="100" rx="16" ry="18" fill="#FFFFFF" />
          <circle cx="89" cy="104" r="7" fill="#0B1F4D" />
          <circle cx="93" cy="99" r="3" fill="#FFFFFF" />
          <ellipse className="ian-lid" cx="86" cy="100" rx="16" ry="18" fill="#0B1F4D" />
        </g>
        <g className="ian-eye">
          <ellipse cx="134" cy="100" rx="16" ry="18" fill="#FFFFFF" />
          <circle cx="137" cy="104" r="7" fill="#0B1F4D" />
          <circle cx="141" cy="99" r="3" fill="#FFFFFF" />
          <ellipse className="ian-lid" cx="134" cy="100" rx="16" ry="18" fill="#0B1F4D" />
        </g>
        <ellipse cx="50" cy="118" rx="8" ry="5" fill="#F7B6C8" />
        <ellipse cx="170" cy="118" rx="8" ry="5" fill="#F7B6C8" />
        <path className="ian-smile" d="M96 122 Q110 132 124 122" fill="none" stroke="#F3F6FF" strokeWidth="3" strokeLinecap="round" />
        <ellipse className="ian-talk" cx="110" cy="124" rx="8" ry="6" fill="#F3F6FF" />
        </g>
      </svg>
    </div>
  );
}
