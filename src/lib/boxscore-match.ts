import type { SheetTeam } from "./boxscore-sheet";

// Matching box score rows to the team's roster, and guessing which of the two tables is the manager's team.

export type RosterOption = { athlete_id: string; full_name: string; jersey_number: number | null };
export type Match = { athleteId: string | null; how: "name" | "jersey" | null };

// Case, accents, punctuation and spacing don't matter: "  MUSSA,  Ali-Juma " -> "mussa ali juma"
export function normaliseName(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// "Mussa, Ali" and "Ali Mussa" are the same name; so is "ALI MUSSA"
const tokenKey = (name: string) => normaliseName(name).split(" ").filter(Boolean).sort().join(" ");

// "A. Mussa" (initial and surname, as many FIBA sheets print it)
function initialKey(name: string) {
  const raw = name.includes(",") ? name.split(",").reverse().join(" ") : name;
  const parts = normaliseName(raw).split(" ").filter(Boolean);
  if (parts.length < 2) return null;
  return `${parts[0][0]} ${parts[parts.length - 1]}`;
}

const jerseyOf = (no: string) => {
  const t = no.trim();
  return /^\d{1,2}$/.test(t) ? Number(t) : null;
};

// Each row gets at most one roster player and each roster player at most one row.
// Order: same normalised name, then initial + surname (only when unique), then jersey number (only when unique).
export function matchRows(rows: { no: string; name: string }[], roster: RosterOption[]): Match[] {
  const result: Match[] = rows.map(() => ({ athleteId: null, how: null }));
  const used = new Set<string>();
  const free = () => roster.filter((p) => !used.has(p.athlete_id));
  const take = (i: number, p: RosterOption, how: "name" | "jersey") => {
    result[i] = { athleteId: p.athlete_id, how };
    used.add(p.athlete_id);
  };

  rows.forEach((r, i) => {
    const key = tokenKey(r.name);
    const hits = free().filter((p) => tokenKey(p.full_name) === key);
    if (key && hits.length === 1) take(i, hits[0], "name");
  });

  rows.forEach((r, i) => {
    if (result[i].athleteId) return;
    const key = initialKey(r.name);
    if (!key) return;
    const hits = free().filter((p) => initialKey(p.full_name) === key);
    if (hits.length === 1) take(i, hits[0], "name");
  });

  rows.forEach((r, i) => {
    if (result[i].athleteId) return;
    const no = jerseyOf(r.no);
    if (no === null) return;
    const hits = free().filter((p) => p.jersey_number === no);
    if (hits.length === 1) take(i, hits[0], "jersey");
  });

  return result;
}

// Which of the two tables is the manager's team: the one whose name or abbreviation shares the most
// words with the team's name. null when it's a tie, so the manager must choose.
export function guessOurTable(teams: Pick<SheetTeam, "name" | "abbreviation">[], ourTeamName: string): number | null {
  const ours = new Set(normaliseName(ourTeamName).split(" ").filter((w) => w.length > 1 && !["bc", "fc", "club", "the"].includes(w)));
  const oursJoined = normaliseName(ourTeamName).replace(/\s/g, "");
  const score = (t: Pick<SheetTeam, "name" | "abbreviation">) => {
    const words = normaliseName(t.name).split(" ");
    let s = words.filter((w) => ours.has(w)).length * 2;
    if (normaliseName(t.name).replace(/\s/g, "") === oursJoined) s += 5;
    const abbr = normaliseName(t.abbreviation ?? "").replace(/\s/g, "");
    if (abbr && oursJoined.startsWith(abbr)) s += 1;
    return s;
  };
  const scores = teams.map(score);
  const best = Math.max(0, ...scores);
  if (best === 0) return null;
  const winners = scores.flatMap((s, i) => (s === best ? [i] : []));
  return winners.length === 1 ? winners[0] : null;
}
