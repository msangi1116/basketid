import { Suspense } from "react";
import Link from "next/link";
import PageShell from "@/components/PageShell";
import Logo from "@/components/Logo";
import Button from "@/components/Button";
import SectionCard from "@/components/SectionCard";
import Avatar from "@/components/Avatar";
import ProvenanceChip, { type ProvenanceKind } from "@/components/ProvenanceChip";
// The only client code on this page: the button that depends on who is signed in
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

const sectionTitle = "font-display text-[32px] font-extrabold uppercase leading-tight tracking-wide md:text-[40px]";
const eyebrow = "text-sm font-semibold uppercase tracking-widest text-circuit-soft";
const card = "rounded-2xl border border-line bg-surface p-5";

const TRUST: [ProvenanceKind, string][] = [
  ["player_provided", "The player entered it. Every new detail starts here."],
  ["team_verified", "The player's team manager has checked and confirmed it."],
  ["game_derived", "Worked out from Official game records, like points and rebounds."],
];

export default function Home() {
  return (
    <PageShell width="wide">
      <div className="flex flex-col gap-20 pb-4">
        <Hero />

        {/* Real numbers; streams in after the rest of the page */}
        <Suspense fallback={<LiveStrip counts={null} />}>
          <LiveNumbers />
        </Suspense>

        {/* League: empty (and hidden) when there is no season yet */}
        <div id="league" className="scroll-mt-20 empty:hidden">
          <Suspense fallback={<p className="text-steel">Loading the league…</p>}>
            <LatestLeague />
          </Suspense>
        </div>

        <HowItWorks />
        <TrustLabels />
        <Audiences />
        <PrivacyPromise />
        <Footer />
      </div>
    </PageShell>
  );
}

// ---------- hero ----------

function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative isolate grid items-center gap-10 pt-4 md:grid-cols-[1.1fr_1fr] md:pt-12">
      {/* Soft court glow behind the hero; decoration only */}
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-x-4 -top-10 -z-10 h-[560px] bg-[radial-gradient(60%_50%_at_20%_20%,color-mix(in_srgb,var(--color-ball)_16%,transparent),transparent_70%),radial-gradient(50%_45%_at_85%_60%,color-mix(in_srgb,var(--color-circuit)_12%,transparent),transparent_70%)]"
      />
      <div className="rise flex flex-col gap-6">
        <p className={eyebrow}>Basketball records for Tanzania</p>
        <h1 id="hero-title" className="font-display text-[48px] font-extrabold uppercase leading-[0.95] md:text-[72px]">
          Your game.
          <br />
          Your record.
          <br />
          <span className="text-ball">Verified.</span>
        </h1>
        <p className="max-w-xl text-lg text-steel">
          Verified basketball records for Tanzania&apos;s players, checked by their teams and built from Official
          games, so scouts can trust what they see.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <HeroAccountButton />
          <Button href="/leagues" variant="secondary">
            Explore the league
          </Button>
        </div>
      </div>

      <div className="rise rise-delay">
        <SampleCard />
      </div>
    </section>
  );
}

// A fixed QR-like pattern so the sample looks like the real card; it is not scannable
const FAKE_QR = [
  "111111101",
  "100000101",
  "101110100",
  "101110111",
  "100000001",
  "111111101",
  "000100010",
  "110101011",
  "101011101",
];

// Made-up example of a Player Card, built with CSS only. Not real data.
function SampleCard() {
  return (
    <figure
      aria-label="Sample Player Card with made-up data"
      className="relative mx-auto w-full max-w-[400px] overflow-hidden rounded-3xl border-2 border-ball bg-surface p-5 shadow-[0_30px_60px_-30px_color-mix(in_srgb,var(--color-ball)_45%,transparent)] md:rotate-[1.5deg]"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute right-4 top-2 font-display text-[96px] font-extrabold leading-none text-transparent opacity-60 [-webkit-text-stroke:2px_var(--color-ball)]"
      >
        7
      </span>
      <figcaption className="relative mb-4">
        <span className="inline-flex rounded-full border border-ball bg-ball/14 px-3 py-1 text-xs font-bold uppercase tracking-widest text-ball-soft">
          Sample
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
          <p className="font-display text-[28px] font-extrabold uppercase leading-none">Sample Player</p>
          <p className="mt-1 text-sm text-steel">Point guard (PG) · Dar es Salaam</p>
        </div>
      </div>

      <dl className="relative mt-5 grid grid-cols-2 gap-2">
        <SampleFact label="Height" value="193 cm" kind="team_verified" />
        <SampleFact label="Age group" value="U20" kind="team_verified" />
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
              <span key={i} className={c === "1" ? "bg-court" : "bg-white"} />
            ))}
        </span>
        <p className="text-xs text-steel">
          Scan to open the live profile.
          <br />
          <span className="font-semibold text-chalk">
            Verified on <span className="text-ball">Basket</span>
            <span className="text-circuit">ID</span>
          </span>
        </p>
      </div>
    </figure>
  );
}

function SampleFact({ label, value, kind }: { label: string; value: string; kind: ProvenanceKind }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-raised p-3">
      <dt className="text-xs text-steel">{label}</dt>
      <dd className="font-display text-[22px] font-extrabold leading-none">{value}</dd>
      <dd>
        <ProvenanceChip kind={kind} />
      </dd>
    </div>
  );
}

// ---------- live numbers ----------

async function LiveNumbers() {
  return <LiveStrip counts={await getLiveCounts(publicClient())} />;
}

// counts = null while loading: same layout with dashes, so nothing jumps
function LiveStrip({ counts }: { counts: { games: number; players: number; teams: number } | null }) {
  const items: [string, number | undefined][] = [
    ["Official games played", counts?.games],
    ["Public players", counts?.players],
    ["Teams", counts?.teams],
  ];
  return (
    <section aria-label="BasketID in numbers" className="reveal">
      <dl className="grid grid-cols-3 divide-x divide-line rounded-2xl border border-line bg-surface">
        {items.map(([label, value]) => (
          <div key={label} className="flex flex-col items-center gap-1 px-2 py-5 text-center">
            {/* Label first for screen readers; the number is shown on top */}
            <dt className="order-2 text-xs text-steel md:text-sm">{label}</dt>
            <dd className="order-1 font-display text-[40px] font-extrabold leading-none text-ball md:text-[56px]">
              {value ?? "–"}
            </dd>
          </div>
        ))}
      </dl>
    </section>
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
        <p className={eyebrow}>The league</p>
        <h2 id="league-title" className={`${sectionTitle} break-words`}>
          {season.name}
        </h2>
      </div>

      {standings.length === 0 ? (
        <p className={`${card} text-steel`}>No official results yet.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <SectionCard title="Standings">
            <StandingsTable rows={standings.slice(0, 5)} />
          </SectionCard>
          <SectionCard title="Top players">
            <div className="mb-3">
              <OfficialNote />
            </div>
            <TopPlayerList title="Points per game" statKey="ppg" rows={leaders} />
          </SectionCard>
        </div>
      )}

      {featured.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="font-display text-[22px] font-bold uppercase tracking-wider">Featured players</h3>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {featured.map((p) => {
              const inner = (
                <>
                  <Avatar name={p.full_name} photoPath={p.photo_path} size={72} />
                  <span className="font-semibold break-words">{p.full_name}</span>
                  <span className="text-xs text-steel">
                    {p.profile_code
                      ? p.playing_position
                        ? POSITION_NAMES[p.playing_position] ?? p.playing_position
                        : "Player"
                      : "No profile yet"}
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
        See the full league
      </Button>
    </section>
  );
}

// ---------- how it works ----------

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

const STEPS = [
  {
    title: "Build your profile",
    text: "Positions, size, clubs, achievements, highlights and photos, in one place.",
    icon: (
      <svg {...icon}>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <circle cx="9" cy="11" r="2.5" />
        <path d="M5.5 16.5c.8-1.6 2-2.5 3.5-2.5s2.7.9 3.5 2.5M15 10h3M15 13h3" />
      </svg>
    ),
  },
  {
    title: "Your coach verifies it",
    text: "Your team manager confirms your details and enters every game, so the facts hold up.",
    icon: (
      <svg {...icon}>
        <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
        <path d="M8.5 12l2.5 2.5 4.5-5" />
      </svg>
    ),
  },
  {
    title: "Scouts see trusted stats",
    text: "Your QR code opens a public profile where every fact shows where it came from.",
    icon: (
      <svg {...icon}>
        <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
      </svg>
    ),
  },
];

function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="reveal scroll-mt-20">
      <p className={eyebrow}>How it works</p>
      <h2 id="how-title" className={`${sectionTitle} mb-6`}>
        Three steps to be seen
      </h2>
      <ol className="grid gap-4 md:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className={`${card} lift flex flex-col gap-3`}>
            <div className="flex items-center gap-3">
              <span className="flex size-12 items-center justify-center rounded-xl bg-ball/14 text-ball">{s.icon}</span>
              <span aria-hidden className="font-display text-[40px] font-extrabold leading-none text-line">
                {i + 1}
              </span>
            </div>
            <h3 className="font-display text-[22px] font-bold uppercase tracking-wider">
              <span className="sr-only">Step {i + 1}: </span>
              {s.title}
            </h3>
            <p className="text-steel">{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

// ---------- trust labels ----------

function TrustLabels() {
  return (
    <section aria-labelledby="trust-title" className="reveal">
      <p className={eyebrow}>Trust labels</p>
      <h2 id="trust-title" className={`${sectionTitle} mb-2`}>
        Know where every fact comes from
      </h2>
      <p className="mb-6 text-steel">Every detail on a public profile carries one of these labels.</p>
      <ul className="grid gap-4 md:grid-cols-3">
        {TRUST.map(([kind, text]) => (
          <li key={kind} className={`${card} lift flex flex-col items-start gap-3`}>
            <ProvenanceChip kind={kind} />
            <p className="text-steel">{text}</p>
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
        <p className={eyebrow}>For scouts</p>
        <h2 className="font-display text-[28px] font-extrabold uppercase leading-tight">
          Find players you can trust
        </h2>
        <p className="text-steel">
          Search public players by name, position and region. Every stat shows whether the player entered it, the
          team confirmed it, or it came from Official games.
        </p>
        <Button href="/players" className="mt-auto self-start">
          Players directory
        </Button>
      </div>
      <div className="lift flex flex-col gap-4 rounded-2xl border border-ball/50 bg-surface p-6">
        <p className="text-sm font-semibold uppercase tracking-widest text-ball-soft">For coaches</p>
        <h2 className="font-display text-[28px] font-extrabold uppercase leading-tight">
          Put your team on the record
        </h2>
        <p className="text-steel">
          Manage your roster, verify your players&apos; details and enter box scores. When both teams agree, the
          game becomes Official.
        </p>
        <Button href="/auth" variant="secondary" className="mt-auto self-start">
          Sign up as a team manager
        </Button>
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
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-circuit/12 text-circuit">
        <svg {...icon}>
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
      </span>
      <div className="flex flex-col gap-2">
        <h2 id="privacy-title" className="font-display text-[24px] font-bold uppercase tracking-wider text-ball">
          Our privacy promise
        </h2>
        <p className="text-lg">
          Your profile stays private until you choose to make it public. We never show your date of birth or phone
          number publicly; scouts only see your age group.
        </p>
      </div>
    </section>
  );
}

// ---------- footer ----------

const FOOTER_LINKS = [
  ["/leagues", "Leagues"],
  ["/teams", "Teams"],
  ["/players", "Players"],
  ["/auth", "Sign in"],
];

function Footer() {
  return (
    <footer className="flex flex-col gap-6 border-t border-line pt-8 text-sm text-steel md:flex-row md:items-start md:justify-between">
      <div className="flex flex-col gap-2">
        <Logo size={28} />
        <p>Verified basketball records for Tanzania.</p>
        <p>A final-year project at USIU-Africa.</p>
      </div>
      <nav aria-label="Footer">
        <ul className="grid grid-cols-2 gap-x-6 sm:flex sm:gap-2">
          {FOOTER_LINKS.map(([href, label]) => (
            <li key={href}>
              <Link
                href={href}
                className="inline-flex min-h-12 items-center rounded-lg px-1 font-semibold text-circuit-soft underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit sm:px-3"
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </footer>
  );
}
