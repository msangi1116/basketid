import { Suspense } from "react";
import Link from "next/link";
import PageShell from "@/components/PageShell";
import { formatDate, getSeasons, publicClient } from "@/lib/league";

async function SeasonList() {
  const seasons = await getSeasons(publicClient());
  if (seasons.length === 0) return <p className="text-steel">No leagues yet.</p>;
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {seasons.map((s) => (
        <li key={s.id}>
          <Link
            href={`/leagues/${s.id}`}
            className="flex min-h-12 flex-col gap-1 rounded-2xl border border-line bg-surface p-4 hover:border-ball focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
          >
            <span className="font-display text-[24px] font-extrabold uppercase leading-tight break-words">{s.name}</span>
            <span className="text-sm text-steel">
              {[formatDate(s.start_date), formatDate(s.end_date)].filter(Boolean).join(" to ")}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function LeaguesPage() {
  return (
    <PageShell width="wide">
      <h1 className="font-display text-[44px] font-extrabold uppercase leading-none">Leagues</h1>
      <p className="text-steel">Standings, results and top players from Official games.</p>
      <Suspense fallback={<p className="text-steel">Loading leagues…</p>}>
        <SeasonList />
      </Suspense>
    </PageShell>
  );
}
