import T from "@/components/T";
import { BrushStroke, Halftone, Silhouette } from "@/components/Scene";

// Three poster-style cards: play, get checked, get noticed. Original artwork drawn in code.
const POSTERS: {
  key: string;
  title: [string, string];
  text: [string, string];
  pose: "dunk" | "dribble" | "shoot";
  bg: string;
  stroke: string;
  fig: string;
  ink: string;
}[] = [
  {
    key: "play",
    title: ["Play your game", "Cheza mchezo wako"],
    text: ["Every Official game adds to your record, automatically.", "Kila mechi Rasmi huongeza rekodi yako, moja kwa moja."],
    pose: "dunk",
    bg: "linear-gradient(160deg,#FF8A3D,#B8480F 70%,#5E2208)",
    stroke: "#FFC72C",
    fig: "#06121F",
    ink: "#FFF6E2",
  },
  {
    key: "checked",
    title: ["Get checked", "Kaguliwa"],
    text: ["Your team confirms the details that matter, and the label shows who checked.", "Timu yako inathibitisha maelezo muhimu, na lebo inaonyesha nani alikagua."],
    pose: "dribble",
    bg: "linear-gradient(160deg,#0E6B45,#0A4F34 60%,#06261A)",
    stroke: "#B8F44A",
    fig: "#06121F",
    ink: "#F6F8F2",
  },
  {
    key: "noticed",
    title: ["Get noticed", "Onekana"],
    text: ["Scouts open one link and see proof, not promises.", "Skauti hufungua kiungo kimoja na kuona uthibitisho, si ahadi."],
    pose: "shoot",
    bg: "linear-gradient(160deg,#133251,#0A2640 60%,#06121F)",
    stroke: "#FFC72C",
    fig: "#06121F",
    ink: "#F6F8F2",
  },
];

export default function Posters() {
  return (
    <section aria-label="From the court to the scouts" className="reveal grid gap-4 md:grid-cols-3">
      {POSTERS.map((p) => (
        <article
          key={p.key}
          tabIndex={0}
          className="poster relative isolate flex min-h-[360px] flex-col justify-between overflow-hidden rounded-3xl border border-line p-6 focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit md:min-h-[420px]"
          style={{ background: p.bg, color: p.ink }}
        >
          <Halftone className="-z-10 inset-0 h-full w-full" color={p.stroke} opacity={0.25} fade="to bottom left" />
          <BrushStroke className="absolute -right-6 bottom-4 -z-10 h-[62%] w-[88%] opacity-95" color={p.stroke} />
          <div aria-hidden className="poster-fig pointer-events-none absolute bottom-0 right-2 -z-10 h-[78%] w-[62%]" style={{ color: p.fig }}>
            <Silhouette pose={p.pose} className="h-full w-full" />
          </div>
          <div className="flex max-w-[70%] flex-col gap-2">
            <h3 className="font-display text-[34px] font-extrabold uppercase leading-[0.95] break-words">
              <T en={p.title[0]} sw={p.title[1]} />
            </h3>
            <p className="text-[15px] leading-snug opacity-90">
              <T en={p.text[0]} sw={p.text[1]} />
            </p>
          </div>
        </article>
      ))}
    </section>
  );
}
