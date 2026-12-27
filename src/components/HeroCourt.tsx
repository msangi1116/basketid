"use client";

import { useEffect, useId, useRef, useState } from "react";
import { BallShape } from "./Art";
import { useT } from "./T";

// The hero picture: a side view of a court with a hoop. Tap or press the ball to take a shot.
// Everything is drawn in SVG and moved with CSS (see globals.css), so it costs almost nothing to load.
// With "reduce motion" on, the ball stays still and the score still counts.

const SHOT_MS = 2700;
const RIM_AT_MS = 1050;

export default function HeroCourt() {
  const t = useT();
  const id = useId();
  const [shooting, setShooting] = useState(false);
  const [baskets, setBaskets] = useState(0);
  const [cheer, setCheer] = useState(false);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const list = timers.current;
    return () => list.forEach((x) => window.clearTimeout(x));
  }, []);

  function shoot() {
    if (shooting) return;
    setShooting(true);
    setCheer(false);
    timers.current.push(
      window.setTimeout(() => {
        setBaskets((n) => n + 1);
        setCheer(true);
      }, RIM_AT_MS),
      window.setTimeout(() => setShooting(false), SHOT_MS),
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-3xl border border-line shadow-[0_30px_70px_-35px_rgb(0_0_0/0.9)]">
        <button
          type="button"
          onClick={shoot}
          aria-label={t("Take a shot: tap the ball", "Piga shuti: gusa mpira")}
          className={`block w-full cursor-pointer focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-circuit ${shooting ? "shooting" : ""}`}
          style={{ ["--shot-dx" as string]: "290px", ["--shot-peak" as string]: "-285px", ["--shot-rim" as string]: "-196px" }}
        >
          <svg viewBox="0 0 480 380" className="block h-auto w-full" aria-hidden>
            <defs>
              <linearGradient id={`${id}-wall`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#071B2E" />
                <stop offset="1" stopColor="#0D3C4F" />
              </linearGradient>
              <linearGradient id={`${id}-floor`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#0E6B45" />
                <stop offset="1" stopColor="#0A4F34" />
              </linearGradient>
              <radialGradient id={`${id}-glow`} cx="80%" cy="25%" r="60%">
                <stop offset="0" stopColor="#FFC72C" stopOpacity="0.28" />
                <stop offset="1" stopColor="#FFC72C" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Wall, spotlight and floor */}
            <rect width="480" height="380" fill={`url(#${id}-wall)`} />
            <rect width="480" height="380" fill={`url(#${id}-glow)`} />
            <g stroke="#ffffff" strokeOpacity="0.06" strokeWidth="2">
              {[40, 100, 160, 220].map((x) => (
                <path key={x} d={`M${x} 0V268`} />
              ))}
            </g>
            <rect y="268" width="480" height="112" fill={`url(#${id}-floor)`} />
            <path d="M0 268H480" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="3" />

            {/* Court markings on the floor */}
            <g fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round">
              <path d="M150 380L206 286H356L412 380" />
              <path d="M166 380A114 38 0 0 1 396 380" strokeDasharray="2 9" />
              <path d="M28 380C70 318 150 296 258 296" strokeOpacity="0.35" />
            </g>

            {/* Scoreboard on the wall */}
            <g>
              <rect x="26" y="28" width="150" height="62" rx="10" fill="#06121F" stroke="#2B4C69" strokeWidth="2" />
              <text x="101" y="46" textAnchor="middle" fontSize="11" fontWeight="700" letterSpacing="2" fill="#FFC72C" style={{ fontFamily: "var(--font-inter), sans-serif" }}>
                OFFICIAL
              </text>
              <text x="101" y="78" textAnchor="middle" fontSize="30" fontWeight="800" fill="#B8F44A" style={{ fontFamily: "var(--font-barlow), 'Arial Narrow', sans-serif", fontVariantNumeric: "tabular-nums" }}>
                73 : 48
              </text>
            </g>

            {/* Jersey hanging on the wall */}
            <g transform="translate(212 40) scale(0.55)">
              <path d="M34 4h16c2 18 18 18 20 0h16c4 26 14 36 18 46v76c0 6-6 10-12 10H28c-6 0-12-4-12-10V50C20 40 30 30 34 4z" fill="#FFC72C" />
              <path d="M34 4h16c2 18 18 18 20 0h16" fill="none" stroke="#06121F" strokeWidth="3" strokeLinejoin="round" />
              <path d="M16 118h88" stroke="#06121F" strokeWidth="3" />
              <path d="M16 124h88" stroke="#FF8A3D" strokeWidth="3" />
              <text x="60" y="94" textAnchor="middle" fontSize="52" fontWeight="800" fill="#06121F" style={{ fontFamily: "var(--font-barlow), 'Arial Narrow', sans-serif" }}>
                7
              </text>
            </g>

            {/* Hoop: pole, arm, backboard */}
            <g>
              <rect x="436" y="86" width="9" height="196" rx="3" fill="#35506B" />
              <rect x="428" y="262" width="25" height="14" rx="4" fill="#243C54" />
              <path d="M436 112H414" stroke="#35506B" strokeWidth="7" strokeLinecap="round" />
              <rect x="404" y="40" width="10" height="100" rx="4" fill="#E8EEF2" />
              <rect x="404" y="40" width="10" height="100" rx="4" fill="none" stroke="#FFC72C" strokeWidth="2" opacity="0.8" />
            </g>

            {/* Shadow of the ball */}
            <ellipse cx="94" cy="350" rx="30" ry="6" fill="#000" className={shooting ? "" : "ball-shadow"} opacity="0.4" />

            {/* The ball: moves along the shot, bobs when waiting */}
            <g className="ball-shot-x">
              <g className="ball-shot-y">
                <g className={shooting ? "ball-rot" : "ball-bob"}>
                  <BallShape cx={94} cy={322} r={27} idPrefix={`${id}-b`} />
                </g>
              </g>
            </g>

            {/* Net (in front of the ball while it falls through) and rim */}
            <g className="net" style={{ transformBox: "fill-box" }}>
              <g stroke="#ffffff" strokeOpacity="0.85" strokeWidth="1.8" fill="none" strokeLinecap="round">
                <path d="M354 128L364 178M366 130L372 180M380 131V181M394 130L388 180M406 128L396 178" />
                <path d="M358 144H402M361 158H399M364 170H396" />
              </g>
            </g>
            <ellipse cx="380" cy="126" rx="28" ry="6" fill="none" stroke="#FF8A3D" strokeWidth="4.5" />
            <path d="M352 126A28 6 0 0 0 408 126" fill="none" stroke="#FF8A3D" strokeWidth="4.5" />

            {/* Word that pops when the ball goes in */}
            <text x="380" y="232" textAnchor="middle" fontSize="40" fontWeight="800" fill="#FFC72C" opacity="0" className="swish-text" style={{ fontFamily: "var(--font-barlow), 'Arial Narrow', sans-serif", textTransform: "uppercase" }}>
              {t("Swish!", "Kikapuni!")}
            </text>

            {/* Gold verified badge that floats */}
            <g className="float-y" style={{ transformBox: "fill-box" }}>
              <circle cx="190" cy="214" r="22" fill="#06121F" stroke="#FFC72C" strokeWidth="3" />
              <path d="M180 214l7 7 13-14" fill="none" stroke="#B8F44A" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </svg>
        </button>
      </div>

      <p className="flex flex-wrap items-center justify-between gap-2 text-sm text-steel">
        <span>{t("Tap the ball and take a shot.", "Gusa mpira upige shuti.")}</span>
        <span role="status" aria-live="polite" className="font-semibold text-chalk">
          {t("Baskets", "Vikapu")}: <span className="font-display text-lg text-ball">{baskets}</span>
          {cheer && <span className="ml-2 text-pulse">{t("Swish!", "Kikapuni!")}</span>}
        </span>
      </p>
    </div>
  );
}
