import { Suspense } from "react";
import { notFound } from "next/navigation";
import PageShell from "@/components/PageShell";
import HomeLink from "@/components/HomeLink";
import SectionCard from "@/components/SectionCard";
import { OfficialNote, ResultCard, StandingsTable, TopPlayerList } from "@/components/League";
import { formatDate, getResults, getSeason, getStandings, getTopPlayers, publicClient } from "@/lib/league";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function League({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // A malformed id can't be a season, and would only make the database complain
  if (!UUID.test(id)) notFound();

  const supabase = publicClient();
  const season = await getSeason(supabase, id);
  if (!season) notFound();

  const [standings, results, points, rebounds, assists] = await Promise.all([
    getStandings(supabase, season.id),
    getResults(supabase, season.id, 10),
    getTopPlayers(supabase, season.id, "ppg", 5),
    getTopPlayers(supabase, season.id, "rpg", 5),
    getTopPlayers(supabase, season.id, "apg", 5),
  ]);
  const dates = [formatDate(season.start_date), formatDate(season.end_date)].filter(Boolean).join(" to ");

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[44px] font-extrabold uppercase leading-none break-words md:text-[56px]">
          {season.name}
        </h1>
        {dates && <p className="text-steel">{dates}</p>}
      </div>

      {results.length === 0 ? (
        <SectionCard title="Results">
          <p className="text-steel">No official results yet.</p>
        </SectionCard>
      ) : (
        <>
          <SectionCard title="Standings">
            <StandingsTable rows={standings} />
            <p className="mt-3 text-xs text-steel">Sorted by wins, then points difference.</p>
          </SectionCard>

          <SectionCard title="Latest results">
            <div className="grid gap-2 md:grid-cols-2">
              {results.map((r) => (
                <ResultCard key={r.game_id} result={r} />
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Top players">
            <div className="mb-4">
              <OfficialNote />
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              <TopPlayerList title="Points per game" statKey="ppg" rows={points} />
              <TopPlayerList title="Rebounds per game" statKey="rpg" rows={rebounds} />
              <TopPlayerList title="Assists per game" statKey="apg" rows={assists} />
            </div>
          </SectionCard>
        </>
      )}
    </>
  );
}

export default function LeaguePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <PageShell width="wide" actions={<HomeLink />}>
      <Suspense fallback={<p className="text-steel">Loading league…</p>}>
        <League params={params} />
      </Suspense>
    </PageShell>
  );
}
