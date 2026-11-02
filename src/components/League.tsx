import Link from "next/link";
import ProvenanceChip from "./ProvenanceChip";
import { type PlayerStat, type Result, type Standing, type StatKey, formatDate, signed } from "@/lib/league";

// Server-rendered league blocks shared by the home page and /leagues/[id]

const num = "px-2 py-3 text-right tabular-nums";
// Team names link to their team page; underlined on hover so they read as text until then
const teamLink =
  "rounded underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit";
const headBase = "px-2 py-2 text-xs font-semibold uppercase tracking-wider text-steel";
const head = `${headBase} text-right`;
const headLeft = `${headBase} text-left`;

// On phones only rank, team, W, L and difference get columns; the rest sit under the team name
export function StandingsTable({ rows }: { rows: Standing[] }) {
  return (
    <table className="w-full table-fixed border-collapse text-sm">
      <caption className="sr-only">Standings: sorted by wins, then points difference</caption>
      <thead>
        <tr className="border-b border-line">
          <th scope="col" className={`${headLeft} w-8`}>
            <abbr title="Rank" className="no-underline">#</abbr>
          </th>
          <th scope="col" className={headLeft}>
            Team
          </th>
          <th scope="col" className={`${head} hidden w-12 sm:table-cell`}>
            <abbr title="Played" className="no-underline">P</abbr>
          </th>
          <th scope="col" className={`${head} w-10`}>
            <abbr title="Wins" className="no-underline">W</abbr>
          </th>
          <th scope="col" className={`${head} w-10`}>
            <abbr title="Losses" className="no-underline">L</abbr>
          </th>
          <th scope="col" className={`${head} hidden w-16 sm:table-cell`}>
            <abbr title="Points for" className="no-underline">PF</abbr>
          </th>
          <th scope="col" className={`${head} hidden w-16 sm:table-cell`}>
            <abbr title="Points against" className="no-underline">PA</abbr>
          </th>
          <th scope="col" className={`${head} w-14`}>
            <abbr title="Points difference" className="no-underline">+/-</abbr>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.team_id} className="border-b border-line last:border-0">
            <td className="px-2 py-3 font-display text-lg font-extrabold text-ball">{i + 1}</td>
            <th scope="row" className="px-2 py-3 text-left font-semibold">
              <Link href={`/teams/${r.team_id}`} className={`${teamLink} block break-words`}>
                {r.team_name}
              </Link>
              <span className="block text-xs font-normal text-steel sm:hidden">
                P {r.played} · PF {r.points_for} · PA {r.points_against}
              </span>
            </th>
            <td className={`${num} hidden sm:table-cell`}>{r.played}</td>
            <td className={`${num} font-semibold`}>{r.wins}</td>
            <td className={num}>{r.losses}</td>
            <td className={`${num} hidden sm:table-cell`}>{r.points_for}</td>
            <td className={`${num} hidden sm:table-cell`}>{r.points_against}</td>
            <td className={num}>{signed(r.points_diff)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ResultLine({ name, teamId, score, won }: { name: string; teamId: string; score: number; won: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Link
        href={`/teams/${teamId}`}
        className={`${teamLink} min-w-0 break-words ${won ? "font-semibold text-chalk" : "text-steel"}`}
      >
        {name}
        {won && <span className="sr-only"> (winner)</span>}
      </Link>
      <span
        className={`shrink-0 font-display text-[28px] font-extrabold leading-none tabular-nums ${
          won ? "text-ball" : "text-chalk"
        }`}
      >
        {score}
      </span>
    </div>
  );
}

// One Official game. The winner gets an orange score and a bold name, so colour is not the only cue.
export function ResultCard({ result }: { result: Result }) {
  const homeWon = result.home_score > result.away_score;
  const awayWon = result.away_score > result.home_score;
  return (
    <article className="flex flex-col gap-2 rounded-xl border border-line bg-raised p-4">
      <p className="text-sm text-steel">
        {formatDate(result.game_date)}
        {result.venue && ` · ${result.venue}`}
      </p>
      <ResultLine name={result.home_name} teamId={result.home_team_id} score={result.home_score} won={homeWon} />
      <ResultLine name={result.away_name} teamId={result.away_team_id} score={result.away_score} won={awayWon} />
    </article>
  );
}

export function TopPlayerList({ title, statKey, rows }: { title: string; statKey: StatKey; rows: PlayerStat[] }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2 rounded-xl bg-raised p-4">
      <h3 className="font-display text-[20px] font-bold uppercase tracking-wider">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-steel">No players yet.</p>
      ) : (
        <ol className="flex flex-col">
          {rows.map((p, i) => (
            <li key={p.athlete_id} className="flex items-center gap-3 border-b border-line py-2 last:border-0">
              <span className="w-5 shrink-0 font-display text-lg font-extrabold text-ball">{i + 1}</span>
              <div className="min-w-0 flex-1">
                {p.profile_code ? (
                  <Link
                    href={`/p/${p.profile_code}`}
                    className="inline-flex min-h-12 items-center font-semibold text-circuit-soft underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit break-words"
                  >
                    {p.full_name}
                  </Link>
                ) : (
                  // Listed player: name only, there is no profile to open
                  <p className="flex min-h-12 flex-wrap items-center gap-x-2 font-semibold break-words">
                    {p.full_name}
                    <span className="text-xs font-normal text-steel">No profile yet</span>
                  </p>
                )}
                <p className="text-xs text-steel">
                  {p.team_name ? `${p.team_name} · ` : ""}
                  {p.games} {p.games === 1 ? "game" : "games"}
                </p>
              </div>
              <span className="shrink-0 font-display text-[28px] font-extrabold leading-none tabular-nums">
                {Number(p[statKey]).toFixed(1)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function OfficialNote() {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-steel">
      <ProvenanceChip kind="game_derived" />
      <span>Calculated from Official games only.</span>
    </div>
  );
}
