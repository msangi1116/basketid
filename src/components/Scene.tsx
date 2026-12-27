import { useId } from "react";
import { BallShape } from "./Art";

// Poster-style artwork for backgrounds and cards. All of it is drawn in code (no image files), so it
// stays light on slow phones. Like Art.tsx it keeps its own court colours in both themes, except where a
// component says it follows `currentColor`.

type Pose = "dunk" | "dribble" | "shoot";

type P = [number, number];

// One tapered piece of a body (an upper arm, a thigh, the torso): two circles joined by straight sides
function seg(a: P, ra: number, b: P, rb: number) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * 1;
  const ny = (dx / len) * 1;
  const pts = [
    [a[0] + nx * ra, a[1] + ny * ra],
    [b[0] + nx * rb, b[1] + ny * rb],
    [b[0] - nx * rb, b[1] - ny * rb],
    [a[0] - nx * ra, a[1] - ny * ra],
  ]
    .map((q) => q.map((n) => n.toFixed(1)).join(","))
    .join(" ");
  return (
    <g fill="currentColor" key={`${a}-${b}`}>
      <polygon points={pts} />
      <circle cx={a[0]} cy={a[1]} r={ra} />
      <circle cx={b[0]} cy={b[1]} r={rb} />
    </g>
  );
}

// An arm or a leg through three joints, thinner at the far end
const arm = (s: P, e: P, w: P) => [seg(s, 6.5, e, 5), seg(e, 5, w, 3.8), <circle key={`h${w}`} cx={w[0]} cy={w[1]} r={5} fill="currentColor" />];
const leg = (h: P, k: P, a: P, toe: P) => [seg(h, 11, k, 7.5), seg(k, 7.5, a, 4.6), seg(a, 4.6, toe, 3.4)];

const head = (c: P) => <circle key="head" cx={c[0]} cy={c[1]} r={11.5} fill="currentColor" />;
const torso = (s: P, h: P) => [seg(s, 14.5, h, 11.5), seg([s[0], s[1] - 6], 5.5, [s[0], s[1] - 14], 5.5)];

const POSES: Record<Pose, { body: React.ReactNode; ball: [number, number, number] }> = {
  dunk: {
    ball: [152, 12, 12.5],
    body: [
      head([113, 34]),
      torso([108, 56], [94, 108]),
      arm([112, 58], [132, 40], [147, 19]),
      arm([104, 60], [84, 70], [64, 58]),
      leg([97, 108], [126, 126], [112, 164], [127, 170]),
      leg([91, 108], [70, 134], [50, 170], [42, 182]),
    ],
  },
  dribble: {
    ball: [142, 160, 13],
    body: [
      head([106, 48]),
      torso([100, 68], [78, 114]),
      arm([106, 72], [124, 98], [136, 132]),
      arm([98, 72], [120, 80], [140, 66]),
      leg([82, 114], [108, 140], [102, 186], [118, 192]),
      leg([74, 114], [54, 142], [38, 186], [24, 192]),
    ],
  },
  shoot: {
    ball: [108, 9, 12.5],
    body: [
      head([100, 38]),
      torso([100, 58], [98, 110]),
      arm([105, 60], [124, 46], [121, 24]),
      arm([95, 60], [80, 44], [94, 24]),
      leg([102, 110], [108, 142], [100, 178], [114, 184]),
      leg([94, 110], [88, 140], [82, 168], [70, 176]),
    ],
  },
};

// A basketball player in one colour (the text colour of the parent), with an optional ball
export function Silhouette({
  pose,
  ball = true,
  className = "",
}: {
  pose: Pose;
  ball?: boolean;
  className?: string;
}) {
  const id = useId();
  const p = POSES[pose];
  return (
    <svg viewBox="0 -8 200 228" className={className} aria-hidden>
      {p.body}
      {ball && <BallShape cx={p.ball[0]} cy={p.ball[1]} r={p.ball[2]} idPrefix={id} />}
    </svg>
  );
}

// Light rays fanning out from a point, like the sunburst on a sports poster. Pure CSS, follows the colour given.
export function Sunburst({ className = "", color = "255,199,44" }: { className?: string; color?: string }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 ${className}`}
      style={{
        background: `repeating-conic-gradient(from 0deg at 72% 38%, rgba(${color},0.16) 0deg 7deg, rgba(${color},0) 7deg 16deg)`,
        maskImage: "radial-gradient(ellipse 70% 80% at 72% 38%, #000 10%, transparent 72%)",
        WebkitMaskImage: "radial-gradient(ellipse 70% 80% at 72% 38%, #000 10%, transparent 72%)",
      }}
    />
  );
}

// A field of dots that fades out, the printed-poster texture
export function Halftone({
  className = "",
  color = "#FFC72C",
  opacity = 0.35,
  fade = "to bottom left",
}: {
  className?: string;
  color?: string;
  opacity?: number;
  fade?: string;
}) {
  const id = useId();
  return (
    <svg aria-hidden className={`pointer-events-none absolute ${className}`} style={{ opacity }}>
      <defs>
        <pattern id={`${id}-d`} width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="7" cy="7" r="2.4" fill={color} />
        </pattern>
        <linearGradient id={`${id}-g`} gradientTransform={fade === "to bottom left" ? "rotate(135 .5 .5)" : "rotate(90 .5 .5)"}>
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#000" />
        </linearGradient>
        <mask id={`${id}-m`}>
          <rect width="100%" height="100%" fill={`url(#${id}-g)`} />
        </mask>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id}-d)`} mask={`url(#${id}-m)`} />
    </svg>
  );
}

// A rough painted stroke, for behind a picture or a heading
export function BrushStroke({ className = "", color = "#FFC72C" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 400 200" preserveAspectRatio="none" className={className} aria-hidden>
      <path
        fill={color}
        d="M18 78C30 30 96 14 160 22c52-12 118-14 176 6 38 12 58 40 42 74-6 14 8 26-8 44-22 24-70 16-112 22-60 10-118 20-176 6-38-8-84-2-92-46-4-22 14-34 28-50z"
      />
    </svg>
  );
}

// A wooden court floor seen from a low angle: planks, a key and a three-point arc.
// `className` sizes it; it is made to sit at the bottom of a section.
export function WoodFloor({ className = "", fade = true }: { className?: string; fade?: boolean }) {
  const id = useId();
  return (
    <div aria-hidden className={`pointer-events-none ${className}`}>
     <div className="relative h-full w-full overflow-hidden" style={{ perspective: "700px" }}>
      <div
        className="absolute inset-x-[-25%] bottom-0 h-[170%] origin-bottom"
        style={{
          transform: "rotateX(62deg)",
          background:
            "repeating-linear-gradient(90deg, #C7782F 0 46px, #B9692A 46px 47px, #D18A3E 47px 98px, #B9692A 98px 99px, #C98134 99px 150px, #B9692A 150px 151px)",
        }}
      >
        <svg viewBox="0 0 800 500" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" fill="none" stroke="#FFF6E2" strokeWidth="5" opacity="0.8">
          <rect x="300" y="0" width="200" height="270" />
          <path d="M300 270a100 100 0 0 0 200 0" />
          <path d="M120 0v150a280 280 0 0 0 560 0V0" />
          <rect x="357" y="0" width="86" height="6" fill="#FFF6E2" />
        </svg>
        {fade && <div className="absolute inset-0" style={{ background: "linear-gradient(to top, rgba(6,18,31,0) 40%, #06121F 100%)" }} data-id={id} />}
      </div>
     </div>
    </div>
  );
}

// ---------- pictures for the board's four kinds of post ----------

export type BoardKind = "news" | "highlight" | "opportunity" | "notice";

export const KIND_STYLE: Record<BoardKind, { from: string; to: string; ink: string }> = {
  news: { from: "#0E6B45", to: "#06121F", ink: "#B8F44A" },
  highlight: { from: "#FF8A3D", to: "#7A2E0B", ink: "#FFF2D6" },
  opportunity: { from: "#FFC72C", to: "#B26B00", ink: "#06121F" },
  notice: { from: "#2B4C69", to: "#06121F", ink: "#FFC72C" },
};

// A wide picture that goes at the top of a post card: a coloured scene with one drawn symbol
export function KindArt({ kind, className = "" }: { kind: BoardKind; className?: string }) {
  const s = KIND_STYLE[kind];
  const id = useId();
  return (
    <svg viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={s.from} />
          <stop offset="1" stopColor={s.to} />
        </linearGradient>
        <pattern id={`${id}-p`} width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="6" cy="6" r="1.6" fill={s.ink} opacity="0.18" />
        </pattern>
      </defs>
      <rect width="320" height="120" fill={`url(#${id}-g)`} />
      <rect width="320" height="120" fill={`url(#${id}-p)`} />
      <circle cx="262" cy="70" r="70" fill={s.ink} opacity="0.1" />
      <g transform="translate(206 18)" fill="none" stroke={s.ink} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        {kind === "news" && (
          <>
            <rect x="4" y="10" width="64" height="72" rx="6" fill={s.ink} fillOpacity="0.15" />
            <path d="M16 28h40M16 42h40M16 56h24" />
            <circle cx="62" cy="76" r="17" fill="#FF8A3D" stroke="#06121F" strokeWidth="3" />
            <path d="M62 59v34M45 76h34" stroke="#06121F" strokeWidth="2.5" />
          </>
        )}
        {kind === "highlight" && (
          <>
            <path d="M12 52c14-30 38-34 52-60-4 22 14 24 6 46 10-6 14-18 12-28 14 20 6 52-18 62-20 8-44-2-52-20z" transform="translate(0 14)" fill="#FFC72C" stroke="#7A2E0B" strokeWidth="3" />
            <circle cx="54" cy="64" r="22" fill="#FF8A3D" stroke="#06121F" strokeWidth="3" />
            <path d="M54 42v44M32 64h44" stroke="#06121F" strokeWidth="2.5" />
            <path d="M44 56l22 8-22 8z" fill="#FFF2D6" stroke="none" />
          </>
        )}
        {kind === "opportunity" && (
          <>
            <path d="M22 10h52v28c0 20-12 30-26 30S22 58 22 38z" fill={s.ink} fillOpacity="0.2" />
            <path d="M22 18H8c0 20 8 28 18 30M74 18h14c0 20-8 28-18 30" />
            <path d="M48 68v16M32 88h32" />
            <path d="M48 24l5 10 11 1-8 8 2 11-10-6-10 6 2-11-8-8 11-1z" fill={s.ink} stroke="none" />
          </>
        )}
        {kind === "notice" && (
          <>
            <path d="M10 40l54-24v64L10 56z" fill={s.ink} fillOpacity="0.2" />
            <path d="M64 16c14 4 22 14 22 24s-8 20-22 24" />
            <path d="M18 56l8 24h16l-6-20" />
            <path d="M94 24l10-8M96 40h14M94 56l10 8" />
          </>
        )}
      </g>
    </svg>
  );
}
