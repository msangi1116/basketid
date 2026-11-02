import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import PageShell from "@/components/PageShell";
import HomeLink from "@/components/HomeLink";
import { feetInches, getPublicAthlete, initials, positionText } from "@/lib/public-athlete";
import { photoUrl } from "@/lib/photos";
import { socialLinks } from "@/lib/social";
import { publicClient } from "@/lib/league";

// A compact Player Card: photo, the key facts and social handles as small text.
// Uses only what the public may read, like /p/[code].
async function PlayerCard({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const supabase = publicClient();
  const athlete = await getPublicAthlete(supabase, code);
  if (!athlete) notFound();

  const { data: ageGroup } = await supabase.rpc("athlete_age_group", { p_athlete: athlete.id });
  const photo = photoUrl(athlete.photo_path);
  const handles = socialLinks(athlete);
  const facts = [
    athlete.height_cm && ["Height", `${athlete.height_cm} cm (${feetInches(athlete.height_cm)})`],
    athlete.region && ["Region", athlete.region],
    ageGroup && ["Age group", String(ageGroup)],
  ].filter(Boolean) as [string, string][];

  return (
    <article className="relative mx-auto w-full max-w-[360px] overflow-hidden rounded-3xl border-2 border-ball bg-surface">
      {athlete.jersey_number !== null && (
        <span
          aria-hidden
          className="pointer-events-none absolute right-3 top-1 font-display text-[96px] font-extrabold leading-none text-transparent [-webkit-text-stroke:2px_#FF8A3D] opacity-60"
        >
          {athlete.jersey_number}
        </span>
      )}
      <div className="relative flex flex-col items-center gap-3 px-5 pb-5 pt-8 text-center">
        <span className="flex size-32 items-center justify-center overflow-hidden rounded-full border-4 border-ball bg-raised font-display text-5xl font-extrabold">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photo}
              alt={`Photo of ${athlete.full_name}`}
              width={128}
              height={128}
              loading="lazy"
              className="size-full object-cover"
            />
          ) : (
            <span aria-hidden>{initials(athlete.full_name)}</span>
          )}
        </span>
        <h1 className="font-display text-[34px] font-extrabold uppercase leading-none break-words">
          {athlete.full_name}
        </h1>
        {athlete.playing_position && (
          <p className="text-steel">
            {positionText(athlete.playing_position)}
            {athlete.jersey_number !== null && ` · #${athlete.jersey_number}`}
          </p>
        )}
        {facts.length > 0 && (
          <dl className="grid w-full grid-cols-3 gap-2 border-t border-line pt-3">
            {facts.map(([label, value]) => (
              <div key={label} className="flex min-w-0 flex-col gap-0.5">
                <dt className="text-xs text-steel">{label}</dt>
                <dd className="text-sm font-semibold break-words">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {handles.length > 0 && (
          <p className="text-xs text-steel break-words">
            {handles.map((h) => `${h.label} @${h.handle}`).join(" · ")}
          </p>
        )}
        <p className="font-display text-sm font-extrabold uppercase tracking-widest">
          <span className="text-ball">Basket</span>
          <span className="text-circuit">ID</span>
        </p>
      </div>
    </article>
  );
}

export default function PlayerCardPage({ params }: { params: Promise<{ code: string }> }) {
  return (
    <PageShell actions={<HomeLink />}>
      <Suspense fallback={<p className="text-steel">Loading card…</p>}>
        <PlayerCard params={params} />
      </Suspense>
      <Suspense fallback={null}>
        <FullProfileLink params={params} />
      </Suspense>
    </PageShell>
  );
}

async function FullProfileLink({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <Link
      href={`/p/${encodeURIComponent(code)}`}
      className="mx-auto inline-flex min-h-12 items-center font-semibold text-circuit-soft underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
    >
      See the full profile
    </Link>
  );
}
