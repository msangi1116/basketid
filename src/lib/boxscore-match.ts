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

// ---------- near matches ("Did you mean ...?") ----------

// Letters that must change to turn a into b (insert, delete or replace one letter at a time)
export function editDistance(a: string, b: string) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

// Spaces, case, accents and word order don't count
const compact = (name: string) => normaliseName(name).replace(/ /g, "");
const compactSorted = (name: string) => tokenKey(name).replace(/ /g, "");

// How many letters may differ: two for names of 8 letters or more, one for 5 to 7, none for shorter names
const allowedDifference = (length: number) => (length >= 8 ? 2 : length >= 5 ? 1 : 0);

export type Candidate = { athlete_id: string; full_name: string; jersey_number: number | null; source: "roster" | "earlier" };
export type NearMatch = Candidate & { difference: number };

// Players whose names are the same or nearly the same as the sheet's, closest first. For example
// "SAM AGUTU" finds "Sam Gutu" (one letter). `exclude` holds players already matched to another row.
export function nearMatches(name: string, candidates: Candidate[], exclude: Set<string> = new Set()): NearMatch[] {
  const a = compact(name);
  const aSorted = compactSorted(name);
  if (!a) return [];
  const seen = new Set<string>();
  const out: NearMatch[] = [];
  for (const c of candidates) {
    if (exclude.has(c.athlete_id) || seen.has(c.athlete_id)) continue;
    const difference = Math.min(editDistance(a, compact(c.full_name)), editDistance(aSorted, compactSorted(c.full_name)));
    if (difference <= allowedDifference(Math.min(a.length, compact(c.full_name).length))) {
      seen.add(c.athlete_id);
      out.push({ ...c, difference });
    }
  }
  // Closest first; on a tie, players on this season's roster before earlier ones
  return out.sort((x, y) => x.difference - y.difference || (x.source === y.source ? 0 : x.source === "roster" ? -1 : 1));
}
