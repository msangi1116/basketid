import { useId } from "react";

// Original basketball artwork, drawn in code (no image files, so it loads fast on slow phones).
// The artwork is a deliberate exception to "use the colour tokens": it keeps its own court colours in both
// the dark and the light theme, like the printed Player Card.

const BALL_ORANGE = "#FF8A3D";
const BALL_DEEP = "#D9601A";
const SEAM = "#06121F";

// A basketball drawn inside another SVG, centred on (cx, cy)
export function BallShape({ cx, cy, r, idPrefix }: { cx: number; cy: number; r: number; idPrefix: string }) {
  const grad = `${idPrefix}-ball-g`;
  const clip = `${idPrefix}-ball-c`;
  const s = r / 24;
  return (
    <g transform={`translate(${cx - r} ${cy - r}) scale(${s})`}>
      <defs>
        <radialGradient id={grad} cx="35%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#FFB070" />
          <stop offset="55%" stopColor={BALL_ORANGE} />
          <stop offset="100%" stopColor={BALL_DEEP} />
        </radialGradient>
        <clipPath id={clip}>
          <circle cx="24" cy="24" r="24" />
        </clipPath>
      </defs>
      <circle cx="24" cy="24" r="24" fill={`url(#${grad})`} />
      <g clipPath={`url(#${clip})`} stroke={SEAM} strokeWidth="1.7" fill="none" opacity="0.85" strokeLinecap="round">
        <path d="M24 -2V50" />
        <path d="M-2 24H50" />
        <path d="M9 3Q21 24 9 45" />
        <path d="M39 3Q27 24 39 45" />
      </g>
      <circle cx="24" cy="24" r="23.2" fill="none" stroke={SEAM} strokeWidth="1.2" opacity="0.5" />
    </g>
  );
}

// A basketball as a small stand-alone picture, for buttons, lists and empty states
export function BasketballIcon({ size = 48, className = "" }: { size?: number; className?: string }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      <BallShape cx={24} cy={24} r={24} idPrefix={id} />
    </svg>
  );
}

// Half-court markings seen from above: the key, free-throw circle, three-point arc and basket
export function CourtLines({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 300" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className={className} aria-hidden>
      <rect x="6" y="6" width="388" height="288" rx="4" />
      <rect x="130" y="6" width="140" height="150" />
      <path d="M130 156a70 70 0 0 0 140 0" />
      <path d="M130 156a70 70 0 0 1 140 0" strokeDasharray="6 8" />
      <path d="M44 6v52a156 156 0 0 0 312 0V6" />
      <path d="M170 6h60" strokeWidth="5" />
      <circle cx="200" cy="34" r="9" />
      <path d="M150 294a50 50 0 0 1 100 0" />
    </svg>
  );
}

// A basketball jersey with a number, for the player card and the guide
export function Jersey({ number = "7", className = "" }: { number?: string; className?: string }) {
  return (
    <svg viewBox="0 0 120 140" className={className} aria-hidden>
      <path
        d="M34 4h16c2 18 18 18 20 0h16c4 26 14 36 18 46v76c0 6-6 10-12 10H28c-6 0-12-4-12-10V50C20 40 30 30 34 4z"
        fill="#FFC72C"
      />
      <path d="M34 4h16c2 18 18 18 20 0h16" fill="none" stroke="#06121F" strokeWidth="3" strokeLinejoin="round" />
      <path d="M16 50c0 0 8-4 12-10M104 50c0 0-8-4-12-10" fill="none" stroke="#06121F" strokeWidth="3" strokeLinecap="round" />
      <path d="M16 118h88" stroke="#06121F" strokeWidth="3" />
      <path d="M16 124h88" stroke="#FF8A3D" strokeWidth="3" />
      <text
        x="60"
        y="94"
        textAnchor="middle"
        fontSize="52"
        fontWeight="800"
        fill="#06121F"
        style={{ fontFamily: "var(--font-barlow), 'Arial Narrow', sans-serif" }}
      >
        {number}
      </text>
    </svg>
  );
}

// A whistle, a clipboard and a trophy-like badge are drawn small, as icons for the feature cards
export function ShieldTick({ className = "", size = 32 }: { className?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
      <path d="M8.5 12l2.5 2.5 4.5-5" />
    </svg>
  );
}
