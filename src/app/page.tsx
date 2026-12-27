import { Suspense } from "react";
import Link from "next/link";
import PageShell from "@/components/PageShell";
import Logo from "@/components/Logo";
import Button from "@/components/Button";
import SectionCard from "@/components/SectionCard";
import Avatar from "@/components/Avatar";
import T from "@/components/T";
import CountUp from "@/components/CountUp";
import HeroCourt from "@/components/HeroCourt";
import RoleTabs from "@/components/RoleTabs";
import { BasketballIcon, CourtLines } from "@/components/Art";
import { BrushStroke, Halftone, Silhouette, Sunburst, WoodFloor } from "@/components/Scene";
import Posters from "@/components/home/Posters";
import BoardTeaser from "@/components/home/BoardTeaser";
import ProvenanceChip, { type ProvenanceKind } from "@/components/ProvenanceChip";
// The only client code that depends on who is signed in
import { HeroAccountButton } from "@/components/AccountNav";
import { OfficialNote, StandingsTable, TopPlayerList } from "@/components/League";
import {
  getFeaturedPlayers,
  getLatestSeason,
  getLiveCounts,
  getStandings,
  getTopPlayers,
  publicClient,
} from "@/lib/league";
import { POSITION_NAMES } from "@/lib/public-athlete";
import { FAQ, TRUST_TEXT } from "@/lib/guide-content";

const sectionTitle = "font-display text-[34px] font-extrabold uppercase leading-tight tracking-wide md:text-[44px]";
const eyebrow = "text-sm font-semibold uppercase tracking-widest text-circuit-soft";
const card = "rounded-2xl border border-line bg-surface p-5";

const TRUST: ProvenanceKind[] = ["player_provided", "team_verified", "coach_verified", "game_derived"];

export default function Home() {
  return (
    <PageShell width="wide">
      <div className="flex flex-col gap-20 pb-4">
        <Hero />
        <Ticker />

        {/* Real numbers; streams in after the rest of the page */}
        <Suspense fallback={<LiveStrip counts={null} />}>
          <LiveNumbers />
        </Suspense>

        <Posters />
        <Features />
        <ScoutView />
        <BoardTeaser />

        {/* League: empty (and hidden) when there is no season yet */}
        <div id="league" className="scroll-mt-20 empty:hidden">
          <Suspense fallback={<p className="text-steel"><T en="Loading the league…" sw="Inapakia ligi…" /></p>}>
            <LatestLeague />
          </Suspense>
        </div>

        <HowItWorks />
        <AiSection />
        <TrustLabels />
        <Audiences />
        <Faq />
        <PrivacyPromise />
        <FinalCta />
        <Footer />
      </div>
    </PageShell>
  );
}

// ---------- icons ----------

const icon = {
  width: 28,
  height: 28,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

const ICONS = {
  profile: (
    <svg {...icon}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="9" cy="11" r="2.5" />
      <path d="M5.5 16.5c.8-1.6 2-2.5 3.5-2.5s2.7.9 3.5 2.5M15 10h3M15 13h3" />
    </svg>
  ),
  shield: (
    <svg {...icon}>
      <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
      <path d="M8.5 12l2.5 2.5 4.5-5" />
    </svg>
  ),
  chart: (
    <svg {...icon}>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </svg>
  ),
  qr: (
    <svg {...icon}>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3M21 14v.01M14 21h3M21 17v4" />
    </svg>
  ),
  printer: (
    <svg {...icon}>
      <path d="M6 9V3h12v6M6 18H4v-7h16v7h-2" />
      <rect x="6" y="14" width="12" height="7" />
    </svg>
  ),
  trophy: (
    <svg {...icon}>
      <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" />
    </svg>
  ),
  sparkle: (
    <svg {...icon}>
      <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
    </svg>
  ),
  lock: (
    <svg {...icon}>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  ),
  globe: (
    <svg {...icon}>
      <circle cx={12} cy={12} r={9} />
      <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
    </svg>
  ),
  camera: (
    <svg {...icon}>
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  ),
  eye: (
    <svg {...icon}>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ),
  people: (
    <svg {...icon}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c2 .6 3.3 2.3 3.6 5.2" />
    </svg>
  ),
} as const;

// ---------- hero ----------

function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative isolate grid items-center gap-10 pt-4 md:grid-cols-[1.05fr_1fr] md:pt-10">
      {/* Soft court glow behind the hero; decoration only */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-10 left-1/2 -z-10 h-[640px] w-screen -translate-x-1/2 [mask-image:linear-gradient(to_bottom,#000_55%,transparent)] bg-[radial-gradient(55%_50%_at_15%_15%,color-mix(in_srgb,var(--color-ball)_20%,transparent),transparent_70%),radial-gradient(45%_45%_at_90%_55%,color-mix(in_srgb,var(--color-circuit)_16%,transparent),transparent_70%),radial-gradient(40%_40%_at_55%_95%,color-mix(in_srgb,var(--color-pitch)_30%,transparent),transparent_70%)]"
      />
      <Sunburst className="-z-10" />
      <Halftone className="-z-10 right-0 top-0 hidden h-[420px] w-1/2 md:block" opacity={0.28} />
      <div className="rise flex min-w-0 flex-col gap-6">
        <p className="inline-flex items-center gap-2 self-start rounded-full border border-line bg-surface/80 px-3 py-1.5 text-xs font-semibold uppercase tracking-widest text-circuit-soft sm:text-sm">
          <span aria-hidden className="pulse-dot size-2 rounded-full bg-pulse" />
          <T en="Basketball records for Tanzania" sw="Rekodi za mpira wa kikapu Tanzania" />
        </p>
        <h1 id="hero-title" className="font-display break-words text-[40px] font-extrabold uppercase leading-[0.95] min-[400px]:text-[46px] sm:text-[64px] md:text-[78px]">
          <T en="Your game." sw="Mchezo wako." />
          <br />
          <T en="Your record." sw="Rekodi yako." />
          <br />
          <span className="bg-[linear-gradient(90deg,var(--color-ball),var(--color-circuit))] bg-clip-text text-ball [-webkit-text-fill-color:transparent]">
            <T en="Verified." sw="Imethibitishwa." />
          </span>
        </h1>
        <p className="max-w-xl text-lg text-steel">
          <T
            en="Verified basketball records for Tanzania's players, checked by their teams and built from Official games, so scouts can trust what they see."
            sw="Rekodi zilizothibitishwa za wachezaji wa mpira wa kikapu Tanzania, zikikaguliwa na timu zao na kujengwa kwa mechi Rasmi, ili skauti waamini wanachokiona."
          />
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <HeroAccountButton />
          <Button href="/leagues" variant="secondary">
            <T en="Explore the league" sw="Tazama ligi" />
          </Button>
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-steel">
          {[
            ["Checked by teams", "Imekaguliwa na timu"],
            ["Official games only", "Mechi Rasmi pekee"],
            ["Private by default", "Siri kwa chaguo-msingi"],
          ].map(([en, sw]) => (
            <li key={en} className="flex items-center gap-2">
              <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="text-pulse">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
              <T en={en} sw={sw} />
            </li>
          ))}
        </ul>
      </div>

      <div className="rise rise-delay">
        <HeroCourt />
      </div>
    </section>
  );
}

// ---------- ticker ----------

const TICKER: [string, string][] = [
  ["Checked by teams", "Imekaguliwa na timu"],
  ["Built from Official games", "Imejengwa kwa mechi Rasmi"],
  ["One QR code, one live profile", "Msimbo mmoja wa QR, wasifu mmoja hai"],
  ["Print your player card", "Chapisha kadi yako ya mchezaji"],
  ["AI reads the score sheet, people confirm", "AI husoma karatasi ya alama, watu huthibitisha"],
  ["English and Kiswahili", "Kiingereza na Kiswahili"],
  ["Your date of birth stays private", "Tarehe yako ya kuzaliwa hubaki siri"],
];

function Ticker() {
  const row = (hidden: boolean) =>
    TICKER.map(([en, sw]) => (
      <li key={`${hidden}-${en}`} aria-hidden={hidden || undefined} className="flex items-center gap-10 font-display text-xl font-bold uppercase tracking-wider">
        <span>
          <T en={en} sw={sw} />
        </span>
        <BasketballIcon size={22} />
      </li>
    ));
  return (
    <section aria-label="BasketID highlights" className="marquee overflow-hidden rounded-2xl border border-line bg-surface py-3 text-chalk">
      <ul className="marquee-track flex w-max items-center gap-10 whitespace-nowrap px-5">
        {row(false)}
        {/* The same row again, so the loop has no gap; hidden from screen readers and when motion is reduced */}
        <li aria-hidden className="marquee-dup contents">
          <ul className="flex items-center gap-10">{row(true)}</ul>
        </li>
      </ul>
    </section>
  );
}

// ---------- live numbers ----------

async function LiveNumbers() {
  return <LiveStrip counts={await getLiveCounts(publicClient())} />;
}

// counts = null while loading: same layout with dashes, so nothing jumps
function LiveStrip({ counts }: { counts: { games: number; players: number; teams: number } | null }) {
  const items: [string, string, number | undefined][] = [
    ["Official games played", "Mechi Rasmi zilizochezwa", counts?.games],
    ["Public players", "Wachezaji wa umma", counts?.players],
    ["Teams", "Timu", counts?.teams],
  ];
  return (
    <section aria-label="BasketID in numbers" className="reveal">
      <dl className="grid grid-cols-3 divide-x divide-line overflow-hidden rounded-2xl border border-line bg-[linear-gradient(135deg,var(--color-surface),var(--color-raised))]">
        {items.map(([en, sw, value]) => (
          <div key={en} className="flex flex-col items-center gap-1 px-2 py-6 text-center">
            {/* Label first for screen readers; the number is shown on top */}
            <dt className="order-2 text-xs text-steel md:text-sm">
              <T en={en} sw={sw} />
            </dt>
            <dd className="order-1 font-display text-[44px] font-extrabold leading-none text-ball md:text-[64px]">
              <CountUp value={value} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// ---------- features ----------

const FEATURES: { icon: keyof typeof ICONS; title: [string, string]; text: [string, string]; tone: "ball" | "circuit" | "pulse" }[] = [
  {
    icon: "profile",
    tone: "ball",
    title: ["A profile you can be proud of", "Wasifu unaojivunia"],
    text: [
      "Positions, size, clubs, achievements, highlights and photos in one clean page.",
      "Nafasi, vipimo, vilabu, mafanikio, video na picha kwenye ukurasa mmoja safi.",
    ],
  },
  {
    icon: "shield",
    tone: "circuit",
    title: ["Verified, not just claimed", "Imethibitishwa, si madai tu"],
    text: [
      "Ask your team manager or a coach you choose to check your details. Every fact shows who checked it.",
      "Muombe meneja wa timu yako au kocha unayemchagua akague taarifa zako. Kila taarifa inaonyesha nani alikagua.",
    ],
  },
  {
    icon: "chart",
    tone: "pulse",
    title: ["Stats from Official games", "Takwimu kutoka mechi Rasmi"],
    text: [
      "Points, rebounds and assists come from games both teams agree on.",
      "Pointi, rebaundi na asisti hutoka kwenye mechi ambazo timu zote mbili zimekubaliana.",
    ],
  },
  {
    icon: "qr",
    tone: "ball",
    title: ["Share with one scan", "Shiriki kwa kuskani mara moja"],
    text: [
      "Your QR code opens your live public profile. Nothing to install.",
      "Msimbo wako wa QR hufungua wasifu wako wa umma. Hakuna cha kupakua.",
    ],
  },
  {
    icon: "printer",
    tone: "circuit",
    title: ["Print your player card", "Chapisha kadi yako ya mchezaji"],
    text: [
      "Make a two-page PDF to print or send, with or without verification.",
      "Tengeneza PDF ya kurasa mbili ya kuchapisha au kutuma, ukiwa na uthibitisho au bila.",
    ],
  },
  {
    icon: "trophy",
    tone: "pulse",
    title: ["Stats from other leagues too", "Takwimu za ligi nyingine pia"],
    text: [
      "Add seasons from college, a club or a national team. They stay clearly separate from BasketID stats.",
      "Ongeza misimu ya chuo, klabu au timu ya taifa. Hubaki zimetengwa wazi na takwimu za BasketID.",
    ],
  },
  {
    icon: "sparkle",
    tone: "ball",
    title: ["AI that saves time", "AI inayookoa muda"],
    text: [
      "Photograph a score sheet and AI reads the numbers. A person checks every one.",
      "Piga picha karatasi ya alama na AI isome namba. Mtu hukagua kila namba.",
    ],
  },
  {
    icon: "lock",
    tone: "circuit",
    title: ["Private by design", "Faragha kwanza"],
    text: [
      "Your profile is private until you share it. Scouts see your age group, never your date of birth.",
      "Wasifu wako ni siri hadi uushiriki. Skauti huona kundi lako la umri, si tarehe yako ya kuzaliwa.",
    ],
  },
  {
    icon: "globe",
    tone: "pulse",
    title: ["Kiswahili and English", "Kiswahili na Kiingereza"],
    text: [
      "Switch language at any time. Pages are light, made for phones on slow networks.",
      "Badilisha lugha wakati wowote. Kurasa ni nyepesi, zimeundwa kwa simu zenye mtandao polepole.",
    ],
  },
];

const TONES = {
  ball: "bg-ball/14 text-ball",
  circuit: "bg-circuit/14 text-circuit",
  pulse: "bg-pulse/14 text-pulse",
};

function Features() {
  return (
    <section id="features" aria-labelledby="features-title" className="reveal scroll-mt-20">
      <p className={eyebrow}>
        <T en="Why BasketID" sw="Kwa nini BasketID" />
      </p>
      <h2 id="features-title" className={`${sectionTitle} mb-6`}>
        <T en="Everything a player needs to be seen" sw="Kila kitu mchezaji anachohitaji ili aonekane" />
      </h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <li key={f.title[0]} className={`${card} lift flex flex-col gap-3`}>
            <span className={`flex size-12 items-center justify-center rounded-xl ${TONES[f.tone]}`}>{ICONS[f.icon]}</span>
            <h3 className="font-display text-[22px] font-bold uppercase tracking-wider">
              <T en={f.title[0]} sw={f.title[1]} />
            </h3>
            <p className="text-steel">
              <T en={f.text[0]} sw={f.text[1]} />
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- what a scout sees ----------

// A fixed QR-like pattern so the sample looks like the real card; it is not scannable
const FAKE_QR = ["111111101", "100000101", "101110100", "101110111", "100000001", "111111101", "000100010", "110101011", "101011101"];

function ScoutView() {
  const points: [string, string][] = [
    ["Every fact carries a label that names its source.", "Kila taarifa ina lebo inayotaja chanzo chake."],
    ["Numbers from Official games are marked Game-Derived.", "Namba za mechi Rasmi zimewekwa alama ya Game-Derived."],
    ["Scouts see an age group such as U20, never a date of birth.", "Skauti huona kundi la umri kama U20, si tarehe ya kuzaliwa."],
    ["A QR code opens the live profile in one scan.", "Msimbo wa QR hufungua wasifu hai kwa kuskani mara moja."],
  ];
  return (
    <section aria-labelledby="scout-title" className="reveal relative grid items-center gap-10 md:grid-cols-2">
      <div className="order-2 md:order-1">
        <SampleCard />
      </div>
      <div className="order-1 flex flex-col gap-5 md:order-2">
        <p className={eyebrow}>
          <T en="What a scout sees" sw="Anachokiona skauti" />
        </p>
        <h2 id="scout-title" className={sectionTitle}>
          <T en="A profile that proves itself" sw="Wasifu unaojithibitisha wenyewe" />
        </h2>
        <ul className="flex flex-col gap-3">
          {points.map(([en, sw]) => (
            <li key={en} className="flex items-start gap-3 text-lg">
              <span aria-hidden className="mt-1.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-pulse text-court">
                <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </span>
              <span className="text-steel">
                <T en={en} sw={sw} />
              </span>
            </li>
          ))}
        </ul>
        <Button href="/players" variant="secondary" className="self-start">
          <T en="Browse players" sw="Vinjari wachezaji" />
        </Button>
      </div>
    </section>
  );
}

// Made-up example of a Player Card, built with CSS only. Not real data.
function SampleCard() {
  return (
    <figure
      aria-label="Sample Player Card with made-up data"
      className="tilt relative mx-auto w-full max-w-[400px] overflow-hidden rounded-3xl border-2 border-ball bg-surface p-5 shadow-[0_30px_60px_-30px_color-mix(in_srgb,var(--color-ball)_45%,transparent)] md:rotate-[-1.5deg]"
    >
      <CourtLines className="pointer-events-none absolute -bottom-6 -left-6 w-72 text-line opacity-50" />
      <span
        aria-hidden
        className="pointer-events-none absolute right-4 top-2 font-display text-[96px] font-extrabold leading-none text-transparent opacity-60 [-webkit-text-stroke:2px_var(--color-ball)]"
      >
        7
      </span>
      <figcaption className="relative mb-4">
        <span className="inline-flex rounded-full border border-ball bg-ball/14 px-3 py-1 text-xs font-bold uppercase tracking-widest text-ball-soft">
          <T en="Sample" sw="Mfano" />
        </span>
      </figcaption>

      <div className="relative flex items-center gap-4 pr-14">
        <span
          aria-hidden
          className="flex size-20 shrink-0 items-center justify-center rounded-full border-4 border-ball bg-[radial-gradient(circle_at_30%_30%,var(--color-line),var(--color-raised))] font-display text-3xl font-extrabold"
        >
          SP
        </span>
        <div className="min-w-0">
          <p className="font-display text-[28px] font-extrabold uppercase leading-none">
            <T en="Sample Player" sw="Mchezaji Mfano" />
          </p>
          <p className="mt-1 text-sm text-steel">
            <T en="Point guard (PG) · Dar es Salaam" sw="Point guard (PG) · Dar es Salaam" />
          </p>
        </div>
      </div>

      <dl className="relative mt-5 grid grid-cols-2 gap-2">
        <SampleFact label={["Height", "Urefu"]} value="193 cm" kind="team_verified" />
        <SampleFact label={["Age group", "Kundi la umri"]} value="U20" kind="team_verified" />
      </dl>

      <dl className="relative mt-2 grid grid-cols-3 gap-2">
        {[
          ["PPG", "14.2"],
          ["RPG", "6.1"],
          ["APG", "4.8"],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-raised p-3">
            <dt className="text-xs text-steel">{label}</dt>
            <dd className="font-display text-[26px] font-extrabold leading-none">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="relative mt-2">
        <ProvenanceChip kind="game_derived" />
      </div>

      <div className="relative mt-4 flex items-center gap-3 border-t border-line pt-4">
        <span aria-hidden className="grid size-14 shrink-0 grid-cols-9 gap-px rounded-md bg-white p-1">
          {FAKE_QR.join("")
            .split("")
            .map((c, i) => (
              <span key={i} className={c === "1" ? "bg-[#06121F]" : "bg-white"} />
            ))}
        </span>
        <p className="text-xs text-steel">
          <T en="Scan to open the live profile." sw="Skani kufungua wasifu hai." />
          <br />
          <span className="font-semibold text-chalk">
            <T en="Verified on" sw="Imethibitishwa kwenye" /> <span className="text-ball">Basket</span>
            <span className="text-circuit">ID</span>
          </span>
        </p>
      </div>
    </figure>
  );
}

function SampleFact({ label, value, kind }: { label: [string, string]; value: string; kind: ProvenanceKind }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-raised p-3">
      <dt className="text-xs text-steel">
        <T en={label[0]} sw={label[1]} />
      </dt>
      <dd className="font-display text-[22px] font-extrabold leading-none">{value}</dd>
      <dd>
        <ProvenanceChip kind={kind} />
      </dd>
    </div>
  );
}

// ---------- league ----------

// The most recent season: standings, top scorers and featured players
async function LatestLeague() {
  const supabase = publicClient();
  const season = await getLatestSeason(supabase);
  if (!season) return null;
  const [standings, leaders, featured] = await Promise.all([
    getStandings(supabase, season.id),
    getTopPlayers(supabase, season.id, "ppg", 5),
    getFeaturedPlayers(supabase, season.id, 4),
  ]);

  return (
    <section aria-labelledby="league-title" className="reveal flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <p className={eyebrow}>
          <T en="The league" sw="Ligi" />
        </p>
        <h2 id="league-title" className={`${sectionTitle} break-words`}>
          {season.name}
        </h2>
      </div>

      {standings.length === 0 ? (
        <p className={`${card} text-steel`}>
          <T en="No official results yet." sw="Bado hakuna matokeo rasmi." />
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <SectionCard title={<T en="Standings" sw="Msimamo" />}>
            <StandingsTable rows={standings.slice(0, 5)} />
          </SectionCard>
          <SectionCard title={<T en="Top players" sw="Wachezaji bora" />}>
            <div className="mb-3">
              <OfficialNote />
            </div>
            <TopPlayerList title="Points per game" statKey="ppg" rows={leaders} />
          </SectionCard>
        </div>
      )}

      {featured.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="font-display text-[22px] font-bold uppercase tracking-wider">
            <T en="Featured players" sw="Wachezaji mashuhuri" />
          </h3>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {featured.map((p) => {
              const inner = (
                <>
                  <Avatar name={p.full_name} photoPath={p.photo_path} size={72} />
                  <span className="font-semibold break-words">{p.full_name}</span>
                  <span className="text-xs text-steel">
                    {p.profile_code ? (
                      p.playing_position ? (
                        POSITION_NAMES[p.playing_position] ?? p.playing_position
                      ) : (
                        <T en="Player" sw="Mchezaji" />
                      )
                    ) : (
                      <T en="No profile yet" sw="Bado hana wasifu" />
                    )}
                  </span>
                  <span className="mt-auto font-display text-[28px] font-extrabold leading-none text-ball">
                    {Number(p.ppg).toFixed(1)}
                    <span className="ml-1 text-xs font-semibold text-steel">PPG</span>
                  </span>
                </>
              );
              const box = "flex h-full min-h-12 flex-col items-center gap-2 rounded-2xl border border-line bg-surface p-4 text-center";
              return (
                <li key={p.athlete_id}>
                  {p.profile_code ? (
                    <Link
                      href={`/p/${p.profile_code}`}
                      className={`${box} lift hover:border-ball focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit`}
                    >
                      {inner}
                    </Link>
                  ) : (
                    // Listed player: name and stats only, no profile to open
                    <div className={box}>{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <Button href={`/leagues/${season.id}`} variant="secondary" className="self-start">
        <T en="See the full league" sw="Tazama ligi nzima" />
      </Button>
    </section>
  );
}

// ---------- how it works ----------

function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="reveal scroll-mt-20">
      <p className={eyebrow}>
        <T en="How it works" sw="Jinsi inavyofanya kazi" />
      </p>
      <h2 id="how-title" className={`${sectionTitle} mb-6`}>
        <T en="Pick your role. Follow the steps." sw="Chagua nafasi yako. Fuata hatua." />
      </h2>
      <RoleTabs idPrefix="home" />
      <div className="mt-6">
        <Button href="/how-it-works" variant="secondary">
          <T en="Read the full guide" sw="Soma mwongozo kamili" />
        </Button>
      </div>
    </section>
  );
}

// ---------- AI ----------

const AI_FLOW: { icon: keyof typeof ICONS; title: [string, string]; text: [string, string]; ai?: boolean }[] = [
  {
    icon: "camera",
    title: ["Photograph the sheet", "Piga picha karatasi"],
    text: ["Upload a photo or PDF of the paper score sheet.", "Pakia picha au PDF ya karatasi ya alama."],
  },
  {
    icon: "sparkle",
    ai: true,
    title: ["AI reads the numbers", "AI inasoma namba"],
    text: ["It turns the sheet into a table of players and stats in seconds.", "Inaigeuza karatasi kuwa jedwali la wachezaji na takwimu ndani ya sekunde."],
  },
  {
    icon: "eye",
    title: ["A person checks every line", "Mtu anakagua kila mstari"],
    text: ["The team manager corrects anything wrong before saving.", "Meneja wa timu hurekebisha chochote kisicho sahihi kabla ya kuhifadhi."],
  },
  {
    icon: "shield",
    title: ["Both teams agree: Official", "Timu zote zikikubaliana: Rasmi"],
    text: ["When the two entries match, the game becomes Official.", "Maingizo mawili yakilingana, mechi inakuwa Rasmi."],
  },
];

function AiSection() {
  return (
    <section
      aria-labelledby="ai-title"
      className="reveal relative overflow-hidden rounded-3xl border border-line bg-[linear-gradient(135deg,var(--color-surface),var(--color-raised))] p-6 md:p-10"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-pulse)_22%,transparent),transparent_70%)]"
      />
      <div className="relative flex flex-col gap-3">
        <p className="inline-flex items-center gap-2 self-start rounded-full border border-pulse/50 bg-pulse/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-pulse">
          <span aria-hidden className="[&>svg]:size-4">
            {ICONS.sparkle}
          </span>
          AI
        </p>
        <h2 id="ai-title" className={sectionTitle}>
          <T en="AI reads. People decide." sw="AI inasoma. Watu wanaamua." />
        </h2>
        <p className="max-w-3xl text-lg text-steel">
          <T
            en="BasketID uses AI in one place: reading box scores. It saves managers from typing every number by hand. It never creates a trust label. Only people can verify a detail."
            sw="BasketID hutumia AI mahali pamoja: kusoma karatasi za alama. Inawaokoa mameneja kuandika kila namba kwa mkono. Haitoi lebo ya uaminifu. Watu pekee ndio wanaweza kuthibitisha taarifa."
          />
        </p>
      </div>

      <ol className="relative mt-8 grid gap-4 md:grid-cols-4">
        {AI_FLOW.map((s, i) => (
          <li
            key={s.title[0]}
            className={`flex flex-col gap-3 rounded-2xl border p-4 ${s.ai ? "border-pulse/60 bg-pulse/10" : "border-line bg-surface"}`}
          >
            <div className="flex items-center justify-between">
              <span className={`flex size-11 items-center justify-center rounded-xl ${s.ai ? "bg-pulse/20 text-pulse" : "bg-ball/14 text-ball"}`}>{ICONS[s.icon]}</span>
              <span aria-hidden className="font-display text-[34px] font-extrabold leading-none text-line">
                {i + 1}
              </span>
            </div>
            <h3 className="font-display text-xl font-bold uppercase tracking-wider">
              <span className="sr-only">
                <T en="Step" sw="Hatua" /> {i + 1}:{" "}
              </span>
              <T en={s.title[0]} sw={s.title[1]} />
            </h3>
            <p className="text-sm text-steel">
              <T en={s.text[0]} sw={s.text[1]} />
            </p>
          </li>
        ))}
      </ol>

      <p className="relative mt-6 text-sm text-steel">
        <T
          en="The reader works with a free text-recognition tool by default. The league can switch on a stronger AI reader."
          sw="Msomaji hutumia zana ya bure ya kutambua maandishi kwa chaguo-msingi. Ligi inaweza kuwasha msomaji wa AI mwenye nguvu zaidi."
        />
      </p>
    </section>
  );
}

// ---------- trust labels ----------

function TrustLabels() {
  return (
    <section aria-labelledby="trust-title" className="reveal">
      <p className={eyebrow}>
        <T en="Trust labels" sw="Lebo za uaminifu" />
      </p>
      <h2 id="trust-title" className={`${sectionTitle} mb-2`}>
        <T en="Know where every fact comes from" sw="Jua kila taarifa inatoka wapi" />
      </h2>
      <p className="mb-6 text-steel">
        <T en="Every detail on a public profile carries one of these labels." sw="Kila taarifa kwenye wasifu wa umma ina moja ya lebo hizi." />
      </p>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {TRUST.map((kind) => (
          <li key={kind} className={`${card} lift flex flex-col items-start gap-3`}>
            <ProvenanceChip kind={kind} />
            <p className="text-steel">
              <T en={TRUST_TEXT[kind].en} sw={TRUST_TEXT[kind].sw} />
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- scouts and coaches ----------

function Audiences() {
  return (
    <section aria-label="For scouts and coaches" className="reveal grid gap-4 md:grid-cols-2">
      <div className="lift flex flex-col gap-4 rounded-2xl border border-circuit/50 bg-surface p-6">
        <p className={eyebrow}>
          <T en="For scouts" sw="Kwa skauti" />
        </p>
        <h2 className="font-display text-[28px] font-extrabold uppercase leading-tight">
          <T en="Find players you can trust" sw="Tafuta wachezaji unaoweza kuwaamini" />
        </h2>
        <p className="text-steel">
          <T
            en="Search public players by name, position and region. Every stat shows whether the player entered it, the team confirmed it, or it came from Official games."
            sw="Tafuta wachezaji wa umma kwa jina, nafasi na mkoa. Kila takwimu inaonyesha kama mchezaji aliiweka, timu iliithibitisha, au ilitoka kwenye mechi Rasmi."
          />
        </p>
        <Button href="/players" className="mt-auto self-start">
          <T en="Players directory" sw="Orodha ya wachezaji" />
        </Button>
      </div>
      <div className="lift flex flex-col gap-4 rounded-2xl border border-ball/50 bg-surface p-6">
        <p className="text-sm font-semibold uppercase tracking-widest text-ball-soft">
          <T en="For coaches" sw="Kwa makocha" />
        </p>
        <h2 className="font-display text-[28px] font-extrabold uppercase leading-tight">
          <T en="Put your team on the record" sw="Weka timu yako kwenye rekodi" />
        </h2>
        <p className="text-steel">
          <T
            en="Manage your roster, verify your players' details and enter box scores. When both teams agree, the game becomes Official."
            sw="Simamia kikosi chako, thibitisha taarifa za wachezaji wako na uweke karatasi za alama. Timu zote mbili zikikubaliana, mechi inakuwa Rasmi."
          />
        </p>
        <Button href="/auth" variant="secondary" className="mt-auto self-start">
          <T en="Sign up as a team manager" sw="Jisajili kama meneja wa timu" />
        </Button>
      </div>
    </section>
  );
}

// ---------- questions ----------

function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="reveal scroll-mt-20">
      <p className={eyebrow}>
        <T en="Questions" sw="Maswali" />
      </p>
      <h2 id="faq-title" className={`${sectionTitle} mb-6`}>
        <T en="Quick answers" sw="Majibu ya haraka" />
      </h2>
      <div className="flex flex-col gap-3">
        {FAQ.map((f) => (
          <details key={f.q.en} className="group rounded-2xl border border-line bg-surface open:border-ball">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-3 text-lg font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit [&::-webkit-details-marker]:hidden">
              <span>
                <T en={f.q.en} sw={f.q.sw} />
              </span>
              <svg
                width={22}
                height={22}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
                className="shrink-0 text-ball transition-transform group-open:rotate-180"
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </summary>
            <p className="px-5 pb-5 text-steel">
              <T en={f.a.en} sw={f.a.sw} />
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}

// ---------- privacy ----------

function PrivacyPromise() {
  return (
    <section
      aria-labelledby="privacy-title"
      className="reveal flex items-start gap-4 rounded-2xl border border-line bg-[linear-gradient(135deg,var(--color-surface),var(--color-raised))] p-6"
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-circuit/12 text-circuit">{ICONS.lock}</span>
      <div className="flex flex-col gap-2">
        <h2 id="privacy-title" className="font-display text-[24px] font-bold uppercase tracking-wider text-ball">
          <T en="Our privacy promise" sw="Ahadi yetu ya faragha" />
        </h2>
        <p className="text-lg">
          <T
            en="Your profile stays private until you choose to make it public. We never show your date of birth or phone number publicly; scouts only see your age group."
            sw="Wasifu wako hubaki siri hadi uchague kuufanya wa umma. Hatuonyeshi kamwe tarehe yako ya kuzaliwa wala namba yako ya simu hadharani; skauti huona kundi lako la umri tu."
          />
        </p>
      </div>
    </section>
  );
}

// ---------- closing call to action ----------

function FinalCta() {
  return (
    <section
      aria-labelledby="cta-title"
      className="reveal relative isolate overflow-hidden rounded-3xl border border-line bg-[linear-gradient(135deg,#0A4F34,#0E6B45_55%,#0A3F5C)] p-8 pb-40 text-[#F6F8F2] md:p-12 md:pb-12"
    >
      <Sunburst color="255,255,255" className="-z-10 opacity-60" />
      <CourtLines className="pointer-events-none absolute -left-16 -top-10 -z-10 w-[420px] text-white opacity-10" />
      {/* Poster scene on the right: a gold brush stroke, a player in the air and a wooden floor */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-36 [mask-image:linear-gradient(to_top,#000_45%,transparent)] md:inset-x-auto md:right-0 md:h-[52%] md:w-1/2">
        <WoodFloor fade={false} className="h-full w-full md:[mask-image:linear-gradient(to_right,transparent,#000_30%)]" />
      </div>
      <BrushStroke className="absolute -bottom-4 -right-6 -z-10 hidden h-[80%] w-[38%] md:block" />
      <div aria-hidden className="float-y-slow pointer-events-none absolute -bottom-2 right-4 -z-10 hidden h-[100%] w-56 text-[#06121F] md:block lg:right-12">
        <Silhouette pose="dunk" className="h-full w-full" />
      </div>
      <div className="flex max-w-2xl flex-col gap-4 md:max-w-[52%] md:py-4">
        <h2 id="cta-title" className="font-display text-[40px] font-extrabold uppercase leading-none md:text-[56px]">
          <T en="Ready to take your shot?" sw="Uko tayari kupiga shuti lako?" />
        </h2>
        <p className="text-lg opacity-90">
          <T en="Create your profile in a few minutes. It is private until you decide to share it." sw="Fungua wasifu wako kwa dakika chache. Ni siri hadi uamue kuushiriki." />
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <HeroAccountButton />
          <Link
            href="/how-it-works"
            className="inline-flex min-h-12 items-center justify-center rounded-xl border-2 border-white/70 px-5 font-semibold transition-colors hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <T en="See how it works" sw="Tazama jinsi inavyofanya kazi" />
          </Link>
        </div>
      </div>
    </section>
  );
}

// ---------- footer ----------

const FOOTER_LINKS: [string, string, string][] = [
  ["/how-it-works", "How it works", "Jinsi inavyofanya kazi"],
  ["/leagues", "Leagues", "Ligi"],
  ["/teams", "Teams", "Timu"],
  ["/players", "Players", "Wachezaji"],
  ["/auth", "Sign in", "Ingia"],
];

function Footer() {
  return (
    <footer className="flex flex-col gap-6 border-t border-line pt-8 text-sm text-steel md:flex-row md:items-start md:justify-between">
      <div className="flex flex-col gap-2">
        <Logo size={28} />
        <p>
          <T en="Verified basketball records for Tanzania." sw="Rekodi zilizothibitishwa za mpira wa kikapu Tanzania." />
        </p>
        <p>
          <T en="A final-year project at USIU-Africa." sw="Mradi wa mwaka wa mwisho katika USIU-Africa." />
        </p>
      </div>
      <nav aria-label="Footer">
        <ul className="grid grid-cols-2 gap-x-6 sm:flex sm:flex-wrap sm:gap-2">
          {FOOTER_LINKS.map(([href, en, sw]) => (
            <li key={href}>
              <Link
                href={href}
                className="inline-flex min-h-12 items-center rounded-lg px-1 font-semibold text-circuit-soft underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit sm:px-3"
              >
                <T en={en} sw={sw} />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </footer>
  );
}
