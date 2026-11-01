import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import PageShell from "@/components/PageShell";
import SectionCard from "@/components/SectionCard";
import StatTile from "@/components/StatTile";
import ProvenanceChip, { type ProvenanceKind } from "@/components/ProvenanceChip";

// Only columns the anon role may read. Never add date_of_birth here.
const PUBLIC_COLUMNS =
  "id, full_name, playing_position, secondary_position, dominant_hand, height_cm, wingspan_cm, weight_kg, jersey_number, region, bio, playing_style, former_clubs, leagues, international_ready, availability";

const POSITION_NAMES: Record<string, string> = {
  PG: "Point guard",
  SG: "Shooting guard",
  SF: "Small forward",
  PF: "Power forward",
  C: "Center",
};
const HAND_LABELS: Record<string, string> = { right: "Right", left: "Left", both: "Both" };
const AVAILABILITY_LABELS: Record<string, string> = {
  available: "Available",
  open_to_offers: "Open to offers",
  not_available: "Not available",
};
const PROVENANCE_KINDS: ProvenanceKind[] = ["player_provided", "team_verified", "game_derived"];
const LEGEND: [ProvenanceKind, string][] = [
  ["player_provided", "The player entered this themselves."],
  ["team_verified", "The player's team has checked and confirmed it."],
  ["game_derived", "Worked out from official game records."],
];

type PublicAthlete = {
  id: string;
  full_name: string;
  playing_position: string | null;
  secondary_position: string | null;
  dominant_hand: string | null;
  height_cm: number | null;
  wingspan_cm: number | null;
  weight_kg: number | null;
  jersey_number: number | null;
  region: string | null;
  bio: string | null;
  playing_style: string | null;
  former_clubs: string | null;
  leagues: string | null;
  international_ready: boolean;
  availability: string;
};

// Anything missing or unexpected is shown as Player-Provided, never as a stronger label
function toKind(value: string | null | undefined): ProvenanceKind {
  return PROVENANCE_KINDS.includes(value as ProvenanceKind) ? (value as ProvenanceKind) : "player_provided";
}

function isHttpsUrl(value: string) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function feetInches(cm: number) {
  const totalInches = Math.round(cm / 2.54);
  return `${Math.floor(totalInches / 12)}'${totalInches % 12}"`;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const letters = parts.length === 1 ? parts[0][0] : parts[0][0] + parts[parts.length - 1][0];
  return letters.toUpperCase();
}

const positionText = (p: string) => `${POSITION_NAMES[p] ?? p} (${p})`;

// Small status pill for age group and availability (not a trust label)
function StatusChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full border border-outline bg-raised px-3 py-1 text-xs font-semibold">
      {children}
    </span>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-steel">{label}</dt>
      <dd className="flex flex-wrap items-center gap-2 break-words">{children}</dd>
    </div>
  );
}

async function PublicProfile({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const { data } = await supabase
    .from("athlete")
    .select(PUBLIC_COLUMNS)
    .eq("profile_code", code)
    .maybeSingle();

  if (!data) notFound();
  const athlete = data as PublicAthlete;

  const [ageGroupResult, achievementResult, highlightResult, provResult] = await Promise.all([
    supabase.rpc("athlete_age_group", { p_athlete: athlete.id }),
    supabase
      .from("achievement")
      .select("title, description, achieved_on, provenance")
      .eq("athlete_id", athlete.id)
      .order("achieved_on", { ascending: false }),
    supabase.from("highlight_link").select("title, url").eq("athlete_id", athlete.id),
    supabase
      .from("field_provenance")
      .select("field_name, provenance")
      .eq("table_name", "athlete")
      .eq("record_id", athlete.id)
      // Newest first, so the first row found for a field is its current label
      .order("set_at", { ascending: false }),
  ]);

  const ageGroup = (ageGroupResult.data as string | null) ?? null;
  const achievements =
    (achievementResult.data as
      | { title: string; description: string | null; achieved_on: string | null; provenance: string | null }[]
      | null) ?? [];
  // Never link to anything that is not https, even if it somehow reached the database
  const highlights = ((highlightResult.data as { title: string; url: string }[] | null) ?? []).filter((h) =>
    isHttpsUrl(h.url)
  );
  const prov = provResult.data ?? [];

  // A field with no provenance row counts as Player-Provided
  const kind = (field: string) => toKind(prov.find((x) => x.field_name === field)?.provenance);

  const availability =
    athlete.availability && athlete.availability !== "not_set"
      ? AVAILABILITY_LABELS[athlete.availability]
      : null;

  const tiles = [
    athlete.height_cm && {
      label: `Height (${feetInches(athlete.height_cm)})`,
      value: athlete.height_cm,
      unit: "cm",
      field: "height_cm",
    },
    athlete.wingspan_cm && {
      label: `Wingspan (${feetInches(athlete.wingspan_cm)})`,
      value: athlete.wingspan_cm,
      unit: "cm",
      field: "wingspan_cm",
    },
    athlete.weight_kg && { label: "Weight", value: athlete.weight_kg, unit: "kg", field: "weight_kg" },
    athlete.dominant_hand && {
      label: "Dominant hand",
      value: HAND_LABELS[athlete.dominant_hand] ?? athlete.dominant_hand,
      field: "dominant_hand",
    },
    // The age group is worked out from the date of birth inside the database
    ageGroup && { label: "Age group", value: ageGroup, field: "date_of_birth" },
  ].filter(Boolean) as { label: string; value: string | number; unit?: string; field: string }[];

  const hasCareer = athlete.former_clubs || athlete.leagues || athlete.international_ready;

  return (
    <>
      {/* 1. Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-line bg-surface p-4">
        {athlete.jersey_number !== null && (
          <span
            aria-hidden
            className="pointer-events-none absolute -top-2 right-2 font-display text-[88px] font-extrabold leading-none text-transparent [-webkit-text-stroke:2px_#FF8A3D] opacity-60"
          >
            {athlete.jersey_number}
          </span>
        )}
        <div className="relative flex flex-col gap-4">
          <div className="flex items-center gap-4">
            <span
              aria-hidden
              className="flex size-16 shrink-0 items-center justify-center rounded-full border-[3px] border-ball bg-raised font-display text-2xl font-extrabold"
            >
              {initials(athlete.full_name)}
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-[32px] font-extrabold uppercase leading-tight break-words">
                {athlete.full_name}
              </h1>
              {athlete.jersey_number !== null && (
                <p className="text-sm text-steel">Jersey #{athlete.jersey_number}</p>
              )}
            </div>
          </div>
          <dl className="grid gap-3">
            {athlete.playing_position && (
              <Fact label="Position">
                {positionText(athlete.playing_position)}
                {athlete.secondary_position && ` · also ${positionText(athlete.secondary_position)}`}
                <ProvenanceChip kind={kind("playing_position")} />
              </Fact>
            )}
            {athlete.region && (
              <Fact label="Region">
                {athlete.region}
                <ProvenanceChip kind={kind("region")} />
              </Fact>
            )}
          </dl>
          <div className="flex flex-wrap items-center gap-2">
            <ProvenanceChip kind={kind("full_name")} />
            {ageGroup && <StatusChip>Age group: {ageGroup}</StatusChip>}
            {availability && <StatusChip>{availability}</StatusChip>}
          </div>
        </div>
      </section>

      {/* 2. Key facts */}
      {tiles.length > 0 && (
        <SectionCard title="Key facts">
          <div className="grid grid-cols-2 gap-2">
            {tiles.map((t) => (
              <StatTile key={t.field} label={t.label} value={t.value} unit={t.unit} chip={kind(t.field)} />
            ))}
          </div>
        </SectionCard>
      )}

      {/* 3. Career and leagues */}
      {hasCareer && (
        <SectionCard title="Career and leagues">
          <dl className="grid gap-4">
            {athlete.former_clubs && (
              <Fact label="Former clubs">
                {athlete.former_clubs}
                <ProvenanceChip kind={kind("former_clubs")} />
              </Fact>
            )}
            {athlete.leagues && (
              <Fact label="Leagues">
                {athlete.leagues}
                <ProvenanceChip kind={kind("leagues")} />
              </Fact>
            )}
            {athlete.international_ready && (
              <Fact label="International ready">
                Yes, holds a valid passport
                <ProvenanceChip kind={kind("international_ready")} />
              </Fact>
            )}
          </dl>
        </SectionCard>
      )}

      {/* 4. Playing style and About */}
      {athlete.playing_style && (
        <SectionCard title="Playing style">
          <p className="mb-3 whitespace-pre-line break-words">{athlete.playing_style}</p>
          <ProvenanceChip kind={kind("playing_style")} />
        </SectionCard>
      )}
      {athlete.bio && (
        <SectionCard title="About">
          <p className="mb-3 whitespace-pre-line break-words">{athlete.bio}</p>
          <ProvenanceChip kind={kind("bio")} />
        </SectionCard>
      )}

      {/* 5. Achievements */}
      {achievements.length > 0 && (
        <SectionCard title="Achievements">
          <ul className="flex flex-col gap-3">
            {achievements.map((a, i) => (
              <li key={i} className="flex gap-4 rounded-xl bg-raised p-4">
                {a.achieved_on && (
                  <span className="w-12 shrink-0 font-display text-xl font-extrabold text-ball">
                    {a.achieved_on.slice(0, 4)}
                  </span>
                )}
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="font-semibold break-words">{a.title}</p>
                  {a.description && <p className="text-sm text-steel break-words">{a.description}</p>}
                  <span className="mt-1">
                    <ProvenanceChip kind={toKind(a.provenance)} />
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {/* 6. Highlights */}
      {highlights.length > 0 && (
        <SectionCard title="Highlights">
          <ul className="flex flex-col gap-2">
            {highlights.map((h, i) => (
              <li key={i}>
                <a
                  href={h.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-raised px-4 py-3 text-circuit-soft underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
                >
                  <span className="min-w-0 break-words">{h.title}</span>
                  <span aria-hidden>↗</span>
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {/* 7. Request contact */}
      <SectionCard title="Request contact">
        <p className="text-steel">
          Contact requests are coming soon. Scouts and teams will be able to send a request
          through BasketID, and the player decides whether to reply.
        </p>
      </SectionCard>

      {/* 8. Legend */}
      <SectionCard title="How to read this profile">
        <ul className="grid gap-4">
          {LEGEND.map(([k, meaning]) => (
            <li key={k} className="flex flex-col items-start gap-1">
              <ProvenanceChip kind={k} />
              <span className="text-sm text-steel">{meaning}</span>
            </li>
          ))}
        </ul>
      </SectionCard>
    </>
  );
}

export default function PublicProfilePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  return (
    <PageShell>
      <Suspense fallback={<p className="text-steel">Loading…</p>}>
        <PublicProfile params={params} />
      </Suspense>
    </PageShell>
  );
}
