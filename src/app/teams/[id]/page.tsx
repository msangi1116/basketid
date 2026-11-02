import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import PageShell from "@/components/PageShell";
import SectionCard from "@/components/SectionCard";
import Avatar from "@/components/Avatar";
import { ResultCard } from "@/components/League";
import {
  UUID,
  getRoster,
  getRosterSeasonIds,
  getSeasons,
  getTeam,
  getTeamRecords,
  getTeamResults,
  publicClient,
  signed,
} from "@/lib/league";
import { POSITION_NAMES } from "@/lib/public-athlete";

async function TeamDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = publicClient();
  const team = await getTeam(supabase, id);
  if (!team) notFound();

  const [seasons, records, rosterSeasonIds, results] = await Promise.all([
    getSeasons(supabase),
    getTeamRecords(supabase, team.id),
    getRosterSeasonIds(supabase, team.id),
    getTeamResults(supabase, team.id, 20),
  ]);
  const seasonName = (sid: string) => seasons.find((s) => s.id === sid)?.name ?? "Season";

  // Show the roster of the newest season that has public players (seasons come newest first)
  const rosterSeason = seasons.find((s) => rosterSeasonIds.includes(s.id));
  const roster = rosterSeason ? await getRoster(supabase, team.id, rosterSeason.id) : [];
  const orderedRecords = seasons.flatMap((s) => records.filter((r) => r.season_id === s.id));

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[44px] font-extrabold uppercase leading-none break-words">{team.name}</h1>
        {team.region && <p className="text-steel">{team.region}</p>}
      </div>

      <SectionCard title="Record">
        {orderedRecords.length === 0 ? (
          <p className="text-steel">No official results yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {orderedRecords.map((r) => (
              <li key={r.season_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-raised p-4">
                <Link
                  href={`/leagues/${r.season_id}`}
                  className="min-w-0 font-semibold text-circuit-soft underline-offset-4 hover:underline break-words"
                >
                  {seasonName(r.season_id)}
                </Link>
                <span className="font-display text-[28px] font-extrabold leading-none tabular-nums">
                  {r.wins}–{r.losses}
                  <span className="sr-only"> (wins–losses)</span>
                </span>
                <span className="w-full text-sm text-steel">
                  {r.played} played · {r.points_for} for · {r.points_against} against · {signed(r.points_diff)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title={rosterSeason ? `Roster · ${rosterSeason.name}` : "Roster"}>
        {roster.length === 0 ? (
          <p className="text-steel">No public or listed players on this roster yet.</p>
        ) : (
          <ul className="grid gap-2 md:grid-cols-2">
            {roster.map((r) => {
              const inner = (
                <>
                  <Avatar name={r.full_name} photoPath={r.photo_path} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold break-words">{r.full_name}</span>
                    <span className="block text-sm text-steel">
                      {r.profile_code
                        ? r.playing_position
                          ? POSITION_NAMES[r.playing_position] ?? r.playing_position
                          : "Position not set"
                        : "No profile yet"}
                    </span>
                  </span>
                  {r.jersey_number !== null && (
                    <span className="shrink-0 font-display text-[28px] font-extrabold text-ball">
                      <span className="sr-only">Jersey </span>#{r.jersey_number}
                    </span>
                  )}
                </>
              );
              return (
                <li key={r.athlete_id}>
                  {r.profile_code ? (
                    <Link
                      href={`/p/${r.profile_code}`}
                      className="flex min-h-12 items-center gap-3 rounded-xl bg-raised p-3 hover:ring-1 hover:ring-ball focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
                    >
                      {inner}
                    </Link>
                  ) : (
                    // Listed player: name and number only, no profile to open
                    <div className="flex min-h-12 items-center gap-3 rounded-xl bg-raised p-3">{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      <SectionCard title="Official results">
        {results.length === 0 ? (
          <p className="text-steel">No official results yet.</p>
        ) : (
          <div className="grid gap-2 md:grid-cols-2">
            {results.map((r) => (
              <ResultCard key={r.game_id} result={r} />
            ))}
          </div>
        )}
      </SectionCard>
    </>
  );
}

export default function TeamPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <PageShell width="wide">
      <Suspense fallback={<p className="text-steel">Loading team…</p>}>
        <TeamDetail params={params} />
      </Suspense>
    </PageShell>
  );
}
