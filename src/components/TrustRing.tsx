interface TrustRingProps {
  score: number;
  verdict: 'ALLOW' | 'REQUIRE_HUMAN_APPROVAL' | 'BLOCK';
  size?: number;
}

export function TrustRing({ score, verdict, size = 68 }: TrustRingProps) {
  const strokeWidth = 5.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const dashOffset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    verdict === 'ALLOW'
      ? '#059669'
      : verdict === 'REQUIRE_HUMAN_APPROVAL'
        ? '#D97706'
        : '#E11D48';

  const trackColor =
    verdict === 'ALLOW'
      ? '#D1FAE5'
      : verdict === 'REQUIRE_HUMAN_APPROVAL'
        ? '#FEF3C7'
        : '#FFE4E6';

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-base font-bold leading-none text-[#0C0F14]">
          {clamped}
        </span>
        <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#6B7280]">
          trust
        </span>
      </div>
    </div>
  );
}
