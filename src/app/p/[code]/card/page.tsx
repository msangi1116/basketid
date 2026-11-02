import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { connection } from "next/server";
import QRCode from "qrcode";
import PageShell from "@/components/PageShell";
import ProvenanceChip, { type ProvenanceKind } from "@/components/ProvenanceChip";
import PrintButton from "@/components/PrintButton";
import { publicClient } from "@/lib/league";
import { photoUrl } from "@/lib/photos";
import { socialLinks } from "@/lib/social";
import {
  HAND_LABELS,
  feetInches,
  getFieldLabels,
  getPublicAthlete,
  getStatLines,
  initials,
  positionText,
  seasonAverages,
} from "@/lib/public-athlete";

// A print-ready A5 Player Card. Uses only what the public may read: never date of birth, phone or email.

// On paper: A5 portrait, white background, dark text; gold kept for the border and jersey number,
// and a dark gold for accent text so it stays readable on white (6.4:1)
const PRINT_CSS = `
@page { size: A5 portrait; margin: 8mm; }
@media print {
  html, body { background: #fff !important; }
  main { padding: 0 !important; max-width: none !important; }
  .pc-card { background: #fff !important; color: #111 !important; border-color: #E0A800 !important;
             max-width: none !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .pc-card * { color: #111 !important; }
  .pc-card .pc-muted { color: #444 !important; }
  .pc-card .pc-accent { color: #7A5A00 !important; }
  .pc-card .pc-tile { background: #f4f4f5 !important; }
  /* Cover band stays in colour on paper, a little shorter to keep the card on one page */
  .pc-card .pc-cover { height: 24mm !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  /* One A5 page: facts in three columns and the whole card slightly smaller */
  .pc-card { zoom: 0.85; break-inside: avoid; }
  .pc-card .pc-facts { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
  .pc-card .pc-jersey { -webkit-text-stroke-color: #E0A800 !important; color: transparent !important; }
}
`;

async function siteUrl() {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "");
  if (fromEnv) return fromEnv;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

function Tile({ label, value, chip }: { label: string; value: string; chip?: ProvenanceKind }) {
  return (
    <div className="pc-tile flex min-w-0 flex-col gap-1 rounded-xl bg-raised p-3">
      <dt className="pc-muted text-xs text-steel">{label}</dt>
      <dd className="font-display text-[24px] font-extrabold leading-none break-words">{value}</dd>
      {chip && (
        <dd>
          <ProvenanceChip kind={chip} />
        </dd>
      )}
    </div>
  );
}

async function PlayerCard({ params }: { params: Promise<{ code: string }> }) {
  await connection(); // the card shows today's date, so it is made per request
  const { code } = await params;
  const supabase = publicClient();
  const athlete = await getPublicAthlete(supabase, code);
  if (!athlete) notFound();

  const [ageGroupResult, label, lines, base] = await Promise.all([
    supabase.rpc("athlete_age_group", { p_athlete: athlete.id }),
    getFieldLabels(supabase, athlete.id),
    getStatLines(supabase, athlete.id),
    siteUrl(),
  ]);
  const ageGroup = (ageGroupResult.data as string | null) ?? null;
  const averages = seasonAverages(lines);
  const profileUrl = `${base}/p/${encodeURIComponent(code)}`;
  const qr = await QRCode.toDataURL(profileUrl, { width: 240, margin: 1 });
  const photo = photoUrl(athlete.photo_path);
  const cover = photoUrl(athlete.cover_path);
  const handles = socialLinks(athlete);
  const generated = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  const facts = [
    athlete.height_cm && { label: `Height (${feetInches(athlete.height_cm)})`, value: `${athlete.height_cm} cm`, field: "height_cm" },
    athlete.wingspan_cm && { label: "Wingspan", value: `${athlete.wingspan_cm} cm`, field: "wingspan_cm" },
    athlete.weight_kg && { label: "Weight", value: `${athlete.weight_kg} kg`, field: "weight_kg" },
    athlete.dominant_hand && {
      label: "Dominant hand",
      value: HAND_LABELS[athlete.dominant_hand] ?? athlete.dominant_hand,
      field: "dominant_hand",
    },
    // Worked out from the date of birth inside the database; the date itself never leaves it
    ageGroup && { label: "Age group", value: ageGroup, field: "date_of_birth" },
  ].filter(Boolean) as { label: string; value: string; field: string }[];

  return (
    <>
      <style>{PRINT_CSS}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={`/p/${encodeURIComponent(code)}`}
          className="inline-flex min-h-12 items-center font-semibold text-circuit-soft underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
        >
          ← Back to profile
        </Link>
        <PrintButton />
      </div>

      <article className="pc-card relative mx-auto flex w-full max-w-[460px] flex-col gap-4 overflow-hidden rounded-3xl border-2 border-ball bg-surface p-5">
        {cover && (
          // Header band with a fixed height, so nothing moves while the picture loads
          <div aria-hidden className="pc-cover -mx-5 -mt-5 h-32 overflow-hidden bg-raised">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cover} alt="" width={1600} height={900} className="size-full object-cover" />
          </div>
        )}
        {athlete.jersey_number !== null && (
          <span
            aria-hidden
            className="pc-jersey pointer-events-none absolute right-4 top-2 font-display text-[96px] font-extrabold leading-none text-transparent [-webkit-text-stroke:2px_var(--color-ball)] opacity-70"
          >
            {athlete.jersey_number}
          </span>
        )}

        <header className="relative flex items-center gap-4 pr-16">
          <span className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-ball bg-raised font-display text-4xl font-extrabold">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt={`Photo of ${athlete.full_name}`} width={96} height={96} className="size-full object-cover" />
            ) : (
              <span aria-hidden>{initials(athlete.full_name)}</span>
            )}
          </span>
          <div className="min-w-0">
            <h1 className="font-display text-[30px] font-extrabold uppercase leading-none break-words">{athlete.full_name}</h1>
            {athlete.playing_position && (
              <p className="pc-muted mt-1 text-sm text-steel">
                {positionText(athlete.playing_position)}
                {athlete.secondary_position && ` · also ${athlete.secondary_position}`}
              </p>
            )}
            {athlete.region && <p className="pc-muted text-sm text-steel">{athlete.region}</p>}
            {athlete.jersey_number !== null && <p className="sr-only">Jersey number {athlete.jersey_number}</p>}
          </div>
        </header>

        {facts.length > 0 && (
          <section aria-labelledby="pc-facts">
            <h2 id="pc-facts" className="pc-accent mb-2 font-display text-[18px] uppercase tracking-wider text-ball">
              Key facts
            </h2>
            <dl className="pc-facts grid grid-cols-2 gap-2">
              {facts.map((f) => (
                <Tile key={f.field} label={f.label} value={f.value} chip={label(f.field)} />
              ))}
            </dl>
          </section>
        )}

        {averages && (
          <section aria-labelledby="pc-avg">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 id="pc-avg" className="pc-accent font-display text-[18px] uppercase tracking-wider text-ball">
                Season averages
              </h2>
              <ProvenanceChip kind="game_derived" />
            </div>
            <dl className="grid grid-cols-4 gap-2">
              <Tile label="Games" value={String(averages.games)} />
              <Tile label="PPG" value={averages.points} />
              <Tile label="RPG" value={averages.rebounds} />
              <Tile label="APG" value={averages.assists} />
            </dl>
            <p className="pc-muted mt-1 text-xs text-steel">From Official games only.</p>
          </section>
        )}

        <section aria-label="Profile link" className="flex items-center gap-4 border-t border-line pt-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={qr}
            alt={`QR code that opens the profile of ${athlete.full_name}`}
            width={112}
            height={112}
            className="shrink-0 rounded-lg bg-white p-1"
          />
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-sm font-semibold">Scan for the full, live profile</p>
            <p className="pc-muted break-all text-xs text-steel">{profileUrl.replace(/^https?:\/\//, "")}</p>
            {handles.length > 0 && (
              <p className="pc-muted text-xs text-steel break-words">
                {handles.map((h) => `${h.label} @${h.handle}`).join(" · ")}
              </p>
            )}
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs">
          <span className="font-semibold">
            Verified on <span className="pc-accent text-ball">Basket</span>
            <span className="text-circuit">ID</span>
          </span>
          <span className="pc-muted text-steel">Generated {generated}</span>
        </footer>
      </article>
    </>
  );
}

export default function PlayerCardPage({ params }: { params: Promise<{ code: string }> }) {
  return (
    <PageShell>
      <Suspense fallback={<p className="text-steel">Loading card…</p>}>
        <PlayerCard params={params} />
      </Suspense>
    </PageShell>
  );
}
