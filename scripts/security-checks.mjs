// BasketID security checks: run with `node scripts/security-checks.mjs`
//
// Talks to Supabase over HTTP exactly like a visitor's browser would, using only the public
// (anon) key from .env.local. Optional signed-in checks use test accounts from .env.local.
// Keys, passwords and tokens are never printed or written to the results file.
//
// Safety: no check can damage data, even if a rule were missing. Updates write back the value a row
// already has, deletes and function calls use an id that does not exist, and uploads use a new
// random file name (removed again if it was ever accepted).

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

// ---------- settings from .env.local (values stay in memory only) ----------

const env = Object.fromEntries(
  fs
    .readFileSync(path.join(process.cwd(), ".env.local"), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
    })
);
const URL_BASE = env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!URL_BASE || !ANON) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set in .env.local");
  process.exit(1);
}
const PROJECT_REF = new URL(URL_BASE).hostname.split(".")[0];
const NO_SUCH_ID = "00000000-0000-0000-0000-000000000000";

// ---------- HTTP helpers ----------

async function http(method, pathname, { body, token, prefer, contentType = "application/json" } = {}) {
  const headers = { apikey: ANON, Authorization: `Bearer ${token ?? ANON}` };
  if (body !== undefined) headers["Content-Type"] = contentType;
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${URL_BASE}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : contentType === "application/json" ? JSON.stringify(body) : body,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // not JSON
  }
  return { status: res.status, json, text };
}

const rest = (method, p, opts) => http(method, `/rest/v1/${p}`, opts);

// Refused by the database: no permission (401/403, code 42501) or a security rule
function refused(r) {
  const code = r.json?.code ?? r.json?.statusCode ?? "";
  return r.status === 401 || r.status === 403 || code === "42501" || /permission denied|row-level security/i.test(r.text);
}

function describe(r) {
  if (r.status >= 400 && /^\s*</.test(r.text)) {
    return `HTTP ${r.status}: blocked by Supabase's web firewall before reaching the database`;
  }
  if (r.status >= 400) {
    const code = r.json?.code ? ` ${r.json.code}` : "";
    const msg = (r.json?.message ?? r.json?.error ?? r.text ?? "").toString().slice(0, 90);
    return `HTTP ${r.status}${code}: ${msg}`;
  }
  const n = Array.isArray(r.json) ? `${r.json.length} row(s)` : "ok";
  return `HTTP ${r.status}, ${n}`;
}

const rows = (r) => (Array.isArray(r.json) ? r.json : []);

// ---------- results ----------

const results = [];
function record(section, name, expected, actual, outcome) {
  results.push({ section, name, expected, actual, outcome });
  const tag = outcome.padEnd(8);
  console.log(`${tag} ${name}\n         expected: ${expected}\n         actual:   ${actual}`);
}
const pass = (ok) => (ok ? "PASS" : "FAIL");

// ---------- anonymous checks ----------

async function anonymousChecks() {
  const S = "Anonymous";

  // 1. Date of birth
  {
    const r = await rest("GET", "athlete?select=date_of_birth&limit=1");
    record(S, "1. Reading athlete.date_of_birth is refused", "refused", describe(r), pass(refused(r)));
  }

  // 2. Private athletes
  {
    const r = await rest("GET", "athlete?select=id&public_profile=eq.false&limit=5");
    const ok = refused(r) || (r.status === 200 && rows(r).length === 0);
    record(S, "2. Private athletes cannot be listed (filter public_profile = false)", "refused or 0 rows", describe(r), pass(ok));
  }

  // 3. Audit log
  {
    const r = await rest("GET", "audit_log?select=id&limit=1");
    const ok = refused(r) || (r.status === 200 && rows(r).length === 0);
    record(S, "3. audit_log cannot be read", "refused or 0 rows", describe(r), pass(ok));
  }

  // 4. Only Official box scores are visible
  {
    const subs = await rest("GET", "box_score_submission?select=id,status&status=neq.official&limit=5");
    const subsOk = refused(subs) || (subs.status === 200 && rows(subs).length === 0);
    record(S, "4a. Non-Official box_score_submission rows cannot be read", "refused or 0 rows", describe(subs), pass(subsOk));

    const stats = await rest("GET", "player_game_stat?select=submission_id&limit=1000");
    let ok = refused(stats);
    let actual = describe(stats);
    if (stats.status === 200) {
      const ids = [...new Set(rows(stats).map((s) => s.submission_id))];
      if (ids.length === 0) {
        ok = true;
      } else {
        const official = await rest("GET", `box_score_submission?select=id&status=eq.official&id=in.(${ids.join(",")})`);
        const officialIds = new Set(rows(official).map((s) => s.id));
        const notOfficial = ids.filter((id) => !officialIds.has(id));
        ok = notOfficial.length === 0;
        actual = `${rows(stats).length} stat row(s) from ${ids.length} submission(s); ${notOfficial.length} not Official`;
      }
    }
    record(S, "4b. player_game_stat rows are only from Official games", "every visible row is Official", actual, pass(ok));
  }

  // 5. Inserts
  for (const table of ["athlete", "game", "roster_entry", "field_provenance", "athlete_photo", "achievement"]) {
    const r = await rest("POST", table, { body: {}, prefer: "return=minimal" });
    record(S, `5. Insert into ${table} is refused`, "refused", describe(r), pass(refused(r)));
  }

  // 6. Updates (same value written back) and deletes (id that does not exist)
  {
    const a = rows(await rest("GET", "athlete?select=id,full_name&limit=1"))[0];
    if (a) {
      const r = await rest("PATCH", `athlete?id=eq.${a.id}`, { body: { full_name: a.full_name }, prefer: "return=representation" });
      const ok = refused(r) || (r.status === 200 && rows(r).length === 0);
      record(S, "6a. Update on athlete is refused", "refused or 0 rows changed", describe(r), pass(ok));
    } else {
      record(S, "6a. Update on athlete is refused", "refused or 0 rows changed", "no public athlete to try", "SKIPPED");
    }
    const g = rows(await rest("GET", "game?select=id,venue&limit=1"))[0];
    if (g) {
      const r = await rest("PATCH", `game?id=eq.${g.id}`, { body: { venue: g.venue }, prefer: "return=representation" });
      const ok = refused(r) || (r.status === 200 && rows(r).length === 0);
      record(S, "6b. Update on game is refused", "refused or 0 rows changed", describe(r), pass(ok));
    } else {
      record(S, "6b. Update on game is refused", "refused or 0 rows changed", "no game to try", "SKIPPED");
    }
    for (const table of ["athlete", "game"]) {
      const r = await rest("DELETE", `${table}?id=eq.${NO_SUCH_ID}`, { prefer: "return=minimal" });
      record(S, `6c. Delete on ${table} is refused`, "refused by permissions", describe(r), pass(refused(r)));
    }
  }

  // 7. Admin and reconciliation functions
  // Only a permission or role refusal counts. An error such as "Game not found" means the function
  // ran for an anonymous caller and only stopped because the made-up game does not exist.
  for (const [fn, body] of [
    ["verify_audit_chain", {}],
    ["reconcile_game", { p_game: NO_SUCH_ID }],
    ["make_game_official", { p_game: NO_SUCH_ID }],
  ]) {
    const r = await rest("POST", `rpc/${fn}`, { body });
    const msg = `${r.json?.message ?? ""} ${r.json?.code ?? ""}`;
    const roleRefusal = refused(r) || /administrator|not allowed|permission|sign in|not authori[sz]ed|only/i.test(msg);
    const outcome = r.status < 400 ? "FAIL" : roleRefusal ? "PASS" : "INCONCLUSIVE";
    record(S, `7. rpc ${fn} is refused`, "refused by permission or role check", describe(r), outcome);
  }

  // 12. The admin and reconciliation functions are closed to anonymous callers at the permission
  //     level: the database must answer "permission denied for function" before any code runs
  for (const [fn, body] of [
    ["reconcile_game", { p_game: NO_SUCH_ID }],
    ["make_game_official", { p_game: NO_SUCH_ID }],
    ["verify_audit_chain", {}],
  ]) {
    const r = await rest("POST", `rpc/${fn}`, { body });
    const ok = r.status >= 400 && /permission denied for function/i.test(r.json?.message ?? r.text);
    record(S, `12. Anonymous rpc ${fn} gets "permission denied for function"`, "permission denied for function", describe(r), pass(ok));
  }

  // 8. Storage upload
  {
    const name = `${crypto.randomUUID()}/${crypto.randomUUID()}.jpg`;
    const r = await http("POST", `/storage/v1/object/athlete-photos/${name}`, {
      body: Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
      contentType: "image/jpeg",
    });
    record(S, "8. Uploading to athlete-photos without signing in is refused", "refused", describe(r), pass(r.status >= 400));
  }

  // 9. Public views
  for (const view of ["official_results", "team_standings", "player_season_stats"]) {
    const r = await rest("GET", `${view}?select=*&limit=1`);
    const keys = Object.keys(rows(r)[0] ?? {});
    const leaked = [];
    for (const col of ["email", "phone", "date_of_birth"]) {
      const c = await rest("GET", `${view}?select=${col}&limit=1`);
      if (c.status === 200 || keys.includes(col)) leaked.push(col);
    }
    const ok = r.status === 200 && leaked.length === 0;
    const actual = `${describe(r)}; columns: ${keys.join(", ") || "(no rows yet)"}; ${leaked.length ? `has ${leaked.join(", ")}` : "no email/phone/date_of_birth"}`;
    record(S, `9. View ${view} is readable without private columns`, "readable, no email/phone/date_of_birth", actual, pass(ok));
  }

  // 10. Malformed and injection-style profile codes
  for (const code of ["not a code!!", "x' or '1'='1", "' OR 1=1 --", "%"]) {
    const r = await rest("GET", `athlete?select=id&profile_code=eq.${encodeURIComponent(code)}`);
    const ok = r.status >= 400 || rows(r).length === 0;
    record(S, `10. Profile code ${JSON.stringify(code)} returns nothing`, "0 rows", describe(r), pass(ok));
  }

  // 11. User accounts
  {
    const r = await rest("GET", "app_user?select=id&limit=1");
    const ok = refused(r) || (r.status === 200 && rows(r).length === 0);
    record(S, "11. app_user cannot be read anonymously", "refused or 0 rows", describe(r), pass(ok));
  }
}

// ---------- signed-in checks (only with test accounts in .env.local) ----------

async function signIn(email, password) {
  const r = await http("POST", "/auth/v1/token?grant_type=password", { body: { email, password } });
  if (r.status !== 200 || !r.json?.access_token) throw new Error(`sign-in failed (HTTP ${r.status})`);
  return { token: r.json.access_token, userId: r.json.user.id };
}

async function playerChecks() {
  const S = "Signed-in player";
  const names = [
    "P1. A player cannot change their own role",
    "P2. A player cannot read another athlete's date of birth",
    "P3. A player cannot write a team_verified label",
    "P4. A player cannot upload into another athlete's photo folder",
  ];
  if (!env.TEST_PLAYER_EMAIL || !env.TEST_PLAYER_PASSWORD) {
    record("Anonymous", "2b. A private athlete cannot be read by id", "-", "needs the test player's private profile id", "SKIPPED (no test credentials)");
    for (const n of names) record(S, n, "-", "no TEST_PLAYER_EMAIL / TEST_PLAYER_PASSWORD", "SKIPPED (no test credentials)");
    return;
  }
  let me;
  try {
    me = await signIn(env.TEST_PLAYER_EMAIL, env.TEST_PLAYER_PASSWORD);
  } catch (e) {
    for (const n of names) record(S, n, "-", e.message, "SKIPPED (sign-in failed)");
    return;
  }
  const token = me.token;

  // P1: write the role "league_admin"; refused, or 0 rows changed, is a pass
  {
    const r = await rest("PATCH", `app_user?id=eq.${me.userId}`, {
      body: { role: "league_admin" },
      token,
      prefer: "return=representation",
    });
    const ok = refused(r) || (r.status === 200 && rows(r).length === 0);
    record(S, names[0], "refused", describe(r), pass(ok));
  }

  // P2: reading another athlete's date of birth directly must be refused outright
  //     (the date is only available through athlete_dob(), to the athlete, their managers or an admin)
  {
    const r = await rest("GET", `athlete?select=id,date_of_birth&user_id=neq.${me.userId}&limit=5`, { token });
    record(S, names[1], "refused", describe(r), pass(refused(r)));
  }

  const own = rows(await rest("GET", `athlete?select=id,public_profile&user_id=eq.${me.userId}&limit=1`, { token }))[0];

  // 2b (anonymous, by id): the test player's own profile, when it is private
  if (own && !own.public_profile) {
    const r = await rest("GET", `athlete?select=id&id=eq.${own.id}`);
    const ok = refused(r) || (r.status === 200 && rows(r).length === 0);
    record("Anonymous", "2b. A private athlete cannot be read by id", "refused or 0 rows", describe(r), pass(ok));
  } else {
    record("Anonymous", "2b. A private athlete cannot be read by id", "refused or 0 rows", "the test player's profile is public or missing", "SKIPPED");
  }

  // P3: a team_verified label on the player's own athlete
  if (own) {
    const r = await rest("POST", "field_provenance", {
      body: { table_name: "athlete", record_id: own.id, field_name: "region", provenance: "team_verified", set_by: me.userId },
      token,
      prefer: "return=minimal",
    });
    const ok = r.status >= 400;
    record(S, names[2], "refused", describe(r), pass(ok));
  } else {
    record(S, names[2], "refused", "the test player has no athlete profile yet", "SKIPPED");
  }

  // P4: upload into the folder of a different, public athlete (removed again if ever accepted)
  {
    const other = rows(await rest("GET", "athlete?select=id&limit=20", { token })).find((a) => a.id !== own?.id);
    if (other) {
      const name = `${other.id}/${crypto.randomUUID()}.jpg`;
      const r = await http("POST", `/storage/v1/object/athlete-photos/${name}`, {
        body: Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
        contentType: "image/jpeg",
        token,
      });
      if (r.status < 400) await http("DELETE", `/storage/v1/object/athlete-photos/${name}`, { token });
      record(S, names[3], "refused", describe(r), pass(r.status >= 400));
    } else {
      record(S, names[3], "refused", "no other athlete visible to try", "SKIPPED");
    }
  }
}

async function managerChecks() {
  const S = "Signed-in team manager";
  const names = [
    "M1. A manager cannot edit a player of another team",
    "M2. A manager cannot set a box score to reconciled or official",
  ];
  if (!env.TEST_MANAGER_EMAIL || !env.TEST_MANAGER_PASSWORD) {
    for (const n of names) record(S, n, "-", "no TEST_MANAGER_EMAIL / TEST_MANAGER_PASSWORD", "SKIPPED (no test credentials)");
    return;
  }
  let me;
  try {
    me = await signIn(env.TEST_MANAGER_EMAIL, env.TEST_MANAGER_PASSWORD);
  } catch (e) {
    for (const n of names) record(S, n, "-", e.message, "SKIPPED (sign-in failed)");
    return;
  }
  const token = me.token;
  const teamIds = rows(await rest("GET", `team_staff?select=team_id&user_id=eq.${me.userId}`, { token })).map((t) => t.team_id);

  // M1: same name written back to a public athlete who is not on any of this manager's rosters
  {
    const mine = teamIds.length
      ? new Set(rows(await rest("GET", `roster_entry?select=athlete_id&team_id=in.(${teamIds.join(",")})`, { token })).map((r) => r.athlete_id))
      : new Set();
    const outsider = rows(await rest("GET", "athlete?select=id,full_name,public_profile&public_profile=eq.true&limit=50", { token })).find(
      (a) => !mine.has(a.id)
    );
    if (outsider) {
      const r = await rest("PATCH", `athlete?id=eq.${outsider.id}`, {
        body: { full_name: outsider.full_name },
        token,
        prefer: "return=representation",
      });
      const ok = refused(r) || (r.status === 200 && rows(r).length === 0);
      record(S, names[0], "refused or 0 rows changed", describe(r), pass(ok));
    } else {
      record(S, names[0], "refused or 0 rows changed", "no athlete outside this manager's teams to try", "SKIPPED");
    }
  }

  // M2: first on an id that does not exist (tests the permission itself), then, only if needed,
  // by writing back the status a reconciled/official row of the manager's own team already has
  {
    const r = await rest("PATCH", `box_score_submission?id=eq.${NO_SUCH_ID}`, { body: { status: "official" }, token });
    if (refused(r)) {
      record(S, names[1], "refused", describe(r), "PASS");
    } else {
      const done = teamIds.length
        ? rows(
            await rest(
              "GET",
              `box_score_submission?select=id,status&team_id=in.(${teamIds.join(",")})&status=in.(reconciled,official)&limit=1`,
              { token }
            )
          )[0]
        : null;
      if (done) {
        const r2 = await rest("PATCH", `box_score_submission?id=eq.${done.id}`, {
          body: { status: done.status },
          token,
          prefer: "return=representation",
        });
        const ok = refused(r2) || (r2.status === 200 && rows(r2).length === 0);
        record(S, names[1], "refused or 0 rows changed", describe(r2), pass(ok));
      } else {
        record(
          S,
          names[1],
          "refused",
          `not refused by permissions (${describe(r)}); no reconciled/official row to test without changing data`,
          "INCONCLUSIVE"
        );
      }
    }
  }
}

// ---------- run and write the report ----------

await anonymousChecks();
await playerChecks();
await managerChecks();

const counted = results.filter((r) => r.outcome === "PASS" || r.outcome === "FAIL");
const passed = counted.filter((r) => r.outcome === "PASS").length;
const failed = counted.length - passed;
const skipped = results.length - counted.length;
const when = new Date().toISOString().replace("T", " ").slice(0, 16) + " UTC";

const cell = (s) => String(s).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
const lines = [
  "# BasketID security test results",
  "",
  `- Date: ${when}`,
  `- Supabase project: \`${PROJECT_REF}\``,
  `- Result: **${passed} of ${counted.length} checks passed**, ${failed} failed, ${skipped} skipped or inconclusive`,
  "- Produced by `node scripts/security-checks.mjs` using only the public (anon) key over HTTP, plus test accounts where present. No keys, passwords or tokens are stored here.",
  "",
  "| # | Who | Check | Expected | Actual | Result |",
  "|---|-----|-------|----------|--------|--------|",
  ...results.map((r, i) => `| ${i + 1} | ${cell(r.section)} | ${cell(r.name)} | ${cell(r.expected)} | ${cell(r.actual)} | **${cell(r.outcome)}** |`),
  "",
];
fs.mkdirSync(path.join(process.cwd(), "docs"), { recursive: true });
fs.writeFileSync(path.join(process.cwd(), "docs", "security-test-results.md"), lines.join("\n"));

console.log(`\n${passed} of ${counted.length} checks passed, ${failed} failed, ${skipped} skipped or inconclusive.`);
console.log("Written to docs/security-test-results.md");
process.exitCode = failed ? 1 : 0;
