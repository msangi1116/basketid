import { Suspense } from "react";
import Link from "next/link";
import PageShell from "@/components/PageShell";
import { getTeamsWithCounts, publicClient } from "@/lib/league";

async function TeamList() {
  const teams = await getTeamsWithCounts(publicClient());
  if (teams.length === 0) return <p className="text-steel">No teams yet.</p>;
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {teams.map((t) => (
        <li key={t.id}>
          <Link
            href={`/teams/${t.id}`}
            className="flex min-h-12 flex-col gap-1 rounded-2xl border border-line bg-surface p-4 hover:border-ball focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
          >
            <span className="font-display text-[24px] font-extrabold uppercase leading-tight break-words">{t.name}</span>
            <span className="text-sm text-steel">
              {t.region ?? "Region not set"} · {t.publicPlayers} public {t.publicPlayers === 1 ? "player" : "players"}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function TeamsPage() {
  return (
    <PageShell width="wide">
      <h1 className="font-display text-[44px] font-extrabold uppercase leading-none">Teams</h1>
      <p className="text-steel">Only players who have made their profile public are counted and shown.</p>
      <Suspense fallback={<p className="text-steel">Loading teams…</p>}>
        <TeamList />
      </Suspense>
    </PageShell>
  );
}
