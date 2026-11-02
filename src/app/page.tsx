import { Suspense } from "react";
import Link from "next/link";
import PageShell from "@/components/PageShell";
import Logo from "@/components/Logo";
import Button from "@/components/Button";
import SectionCard from "@/components/SectionCard";
import ProvenanceChip, { type ProvenanceKind } from "@/components/ProvenanceChip";
// The only client code on this page: the buttons that depend on who is signed in
import AccountNav, { HeroAccountButton } from "@/components/AccountNav";
import { ResultCard, StandingsTable } from "@/components/League";
import { getLatestSeason, getResults, getStandings, publicClient } from "@/lib/league";

const navLink =
  "hidden min-h-12 items-center rounded-lg px-2 text-sm font-semibold text-circuit-soft hover:underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit md:inline-flex";

const sectionTitle = "font-display text-[32px] font-extrabold uppercase leading-tight tracking-wide";

const STEPS = [
  { title: "Build", text: "Create your profile: positions, size, clubs, achievements and highlights." },
  { title: "Get verified", text: "Your team confirms your details and games, so scouts know they are true." },
  { title: "Share with a scan", text: "Your QR code opens your public profile on any phone." },
];

const TRUST: [ProvenanceKind, string][] = [
  ["player_provided", "You entered it yourself. Every new detail starts here."],
  ["team_verified", "Your team manager has checked and confirmed it."],
  ["game_derived", "Worked out from official game records, like points and rebounds."],
];

const AUDIENCES = [
  { title: "Players", text: "One record of your game that follows you from team to team." },
  { title: "Team managers", text: "Confirm your players' details and keep your roster up to date." },
  { title: "Scouts", text: "Scan a code and see facts you can trust, with where each one came from." },
];

export default function Home() {
  return (
    <PageShell
      width="wide"
      actions={
        <>
          <a href="#league" className={navLink}>
            League
          </a>
          <a href="#how-it-works" className={navLink}>
            How it works
          </a>
          <a href="#for-scouts" className={navLink}>
            For scouts
          </a>
          <AccountNav />
        </>
      }
    >
      <div className="flex flex-col gap-16 pb-4">
        {/* 1. Hero */}
        <section className="grid items-center gap-8 pt-4 md:grid-cols-2 md:pt-12">
          <div className="flex flex-col gap-6">
            <h1 className="font-display text-[44px] font-extrabold uppercase leading-none md:text-[64px]">
              Your basketball record. <span className="text-ball">Verified.</span>
            </h1>
            <p className="text-lg text-steel">
              One secure profile that follows you from school courts to the league.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <HeroAccountButton />
              <Button href="#how-it-works" variant="secondary">
                See how it works
              </Button>
            </div>
          </div>

          <SampleCard />
        </section>

        {/* League: streams in after the rest of the page; empty (and hidden) when there is no season */}
        <div id="league" className="scroll-mt-4 empty:hidden">
          <Suspense fallback={<p className="text-steel">Loading the league…</p>}>
            <LatestLeague />
          </Suspense>
        </div>

        {/* 2. How it works */}
        <section id="how-it-works" aria-labelledby="how-title" className="scroll-mt-4">
          <h2 id="how-title" className={`${sectionTitle} mb-6`}>
            How it works
          </h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-4 rounded-2xl border border-line bg-surface p-4">
                <span aria-hidden className="font-display text-[56px] font-extrabold leading-none text-ball">
                  {i + 1}
                </span>
                <div className="flex flex-col gap-1">
                  <h3 className="font-display text-[22px] font-bold uppercase tracking-wider">
                    <span className="sr-only">Step {i + 1}: </span>
                    {s.title}
                  </h3>
                  <p className="text-steel">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* 3. Trust labels */}
        <section aria-labelledby="trust-title">
          <h2 id="trust-title" className={`${sectionTitle} mb-2`}>
            Know where every fact comes from
          </h2>
          <p className="mb-6 text-steel">Every detail on a public profile carries one of these labels.</p>
          <ul className="grid gap-4 md:grid-cols-3">
            {TRUST.map(([kind, text]) => (
              <li key={kind} className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-surface p-4">
                <ProvenanceChip kind={kind} />
                <p className="text-steel">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* 4. Who it is for */}
        <section id="for-scouts" aria-labelledby="who-title" className="scroll-mt-4">
          <h2 id="who-title" className={`${sectionTitle} mb-6`}>
            Who it is for
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            {AUDIENCES.map((a) => (
              <SectionCard key={a.title} title={a.title}>
                <p className="text-steel">{a.text}</p>
              </SectionCard>
            ))}
          </div>
        </section>

        {/* 5. Privacy promise */}
        <section
          aria-labelledby="privacy-title"
          className="flex items-start gap-4 rounded-2xl border border-circuit/50 bg-surface p-4 md:p-6"
        >
          <svg
            width={28}
            height={28}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
            className="mt-1 shrink-0 text-circuit"
          >
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          <div className="flex flex-col gap-2">
            <h2 id="privacy-title" className="font-display text-[22px] font-bold uppercase tracking-wider text-ball">
              Our privacy promise
            </h2>
            <p className="text-lg">
              Private until you choose to make it public. We never show your date of birth, phone
              number or address.
            </p>
          </div>
        </section>

        {/* 6. Footer */}
        <footer className="flex flex-col gap-4 border-t border-line pt-6 text-sm text-steel md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-2">
            <Logo size={24} />
            <p>A final-year project at USIU-Africa</p>
          </div>
          <Link
            href="/auth"
            className="inline-flex min-h-12 items-center font-semibold text-circuit-soft underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
          >
            Sign in or create your profile
          </Link>
        </footer>
      </div>
    </PageShell>
  );
}

// Made-up example so visitors can see what a profile looks like. Not real data.
function SampleCard() {
  return (
    <figure
      aria-label="Sample profile (made-up example)"
      className="relative overflow-hidden rounded-2xl border border-line bg-surface p-4 md:p-6"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -top-2 right-2 font-display text-[88px] font-extrabold leading-none text-transparent [-webkit-text-stroke:2px_#FF8A3D] opacity-60"
      >
        7
      </span>
      <figcaption className="relative mb-4">
        <span className="inline-flex rounded-full border border-outline bg-raised px-3 py-1 text-xs font-semibold uppercase tracking-wider">
          Sample profile
        </span>
      </figcaption>
      <div className="relative flex items-center gap-4">
        <span
          aria-hidden
          className="flex size-16 shrink-0 items-center justify-center rounded-full border-[3px] border-ball bg-raised font-display text-2xl font-extrabold"
        >
          SP
        </span>
        <div className="min-w-0">
          <p className="font-display text-[28px] font-extrabold uppercase leading-tight">Sample Player</p>
          <p className="text-steel">Point guard (PG) · #7</p>
        </div>
      </div>
      <dl className="relative mt-6 grid gap-3">
        <SampleFact label="Region" value="Dar es Salaam" kind="player_provided" />
        <SampleFact label="Height" value={`193 cm (6'4")`} kind="team_verified" />
        <SampleFact label="Points per game" value="14.2" kind="game_derived" />
      </dl>
    </figure>
  );
}

function SampleFact({ label, value, kind }: { label: string; value: string; kind: ProvenanceKind }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-raised px-4 py-3">
      <div>
        <dt className="text-sm text-steel">{label}</dt>
        <dd className="font-semibold">{value}</dd>
      </div>
      <ProvenanceChip kind={kind} />
    </div>
  );
}

// The most recent season by start date: top 5 of the standings and the 3 latest Official results
async function LatestLeague() {
  const supabase = publicClient();
  const season = await getLatestSeason(supabase);
  if (!season) return null;
  const [standings, results] = await Promise.all([
    getStandings(supabase, season.id),
    getResults(supabase, season.id, 3),
  ]);

  return (
    <section aria-labelledby="league-title" className="flex flex-col gap-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-circuit-soft">League</p>
        <h2 id="league-title" className={`${sectionTitle} break-words`}>
          {season.name}
        </h2>
      </div>
      {results.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-4 text-steel">No official results yet.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <SectionCard title="Standings">
            <StandingsTable rows={standings.slice(0, 5)} />
          </SectionCard>
          <SectionCard title="Latest results">
            <div className="flex flex-col gap-2">
              {results.map((r) => (
                <ResultCard key={r.game_id} result={r} />
              ))}
            </div>
          </SectionCard>
        </div>
      )}
      <Button href={`/leagues/${season.id}`} variant="secondary" className="self-start">
        See the full league
      </Button>
    </section>
  );
}
