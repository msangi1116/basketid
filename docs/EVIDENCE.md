# BasketID test and security evidence

This page explains how to produce the evidence for the project's evaluation, and which proposal objective each test supports. Both parts can be re-run at any time; neither changes any data.

## 1. Unit tests (application logic)

Run:

```bash
npm test
```

Jest and React Testing Library run the tests in `src/__tests__/`. They test the app's own logic without a database:

| Test file | What it proves |
|-----------|----------------|
| `season-averages.test.ts` | Averages are the sum divided by games played, rounded to one decimal; no games means no averages; only "played" lines are requested |
| `provenance.test.ts` | "Newest label wins": the newest `field_provenance` row decides a field's label; no row or an unknown value shows as Player-Provided, never stronger |
| `social.test.ts` | Instagram, TikTok, YouTube and X handles: a leading @ and pasted links are stripped; spaces, symbols and too-long handles are rejected (same patterns as the database); follow links only point to the four fixed sites |
| `photos.test.ts` | Only `<athlete_id>/<uuid>.jpg` is accepted as a photo path, so a stored value can never point outside the `athlete-photos` bucket |
| `box-scores.test.ts` | Box score checks (whole numbers, ranges), the warning when players' points differ from the team score, reconciliation status wording, and that reconciled or official entries are locked |
| `no-date-of-birth.test.ts` | No public page, component or query selects `date_of_birth` (or `*`); the age group comes from the database function |
| `athlete-columns.test.ts` | No source file selects `athlete` with `*` (or no columns) or reads `date_of_birth` with `.select`; the date of birth is read only through `athlete_dob()`, and a refusal is never mistaken for "not set" |
| `forgot-password.test.tsx` | The sign-in form has a "Forgot password?" link; the reset email links back to `/auth/reset`; the answer is the same whether or not an email has an account; new passwords need 8–72 characters, typed twice |
| `player-search.test.ts` | `/players` filters (team, height range, age group, verified) drop bad or injected values; a verification later replaced by a Player-Provided label does not count as verified; there is no birth-date filter |
| `audit-export.test.ts` | Audit filters accept only known tables, change types, ids and dates; the end date includes the whole day; the CSV keeps commas and quotes in one cell and makes formula-like text harmless |
| `career-totals.test.ts` | Career totals per season and overall; career per-game figures are career totals divided by career games; the Player Card prints at A6 (105 × 148 mm) and fits the page width |
| `components.test.tsx` | Trust labels and messages carry their meaning in words ("Team-Verified", "Error:"), not by colour alone |
| `dashboard.test.ts` | Dashboard figures: per-game averages, first 4 against last 4 games (the groups never overlap), team average and radar scales, profile completeness and checklist, trust-label mix, verification queue, box-score status groups, win-loss record, new athletes per month, open discrepancies (disputed and not yet Official) |
| `boxscore-checks.test.ts` | FIBA upload checks before Submit: players' points equal the Totals row; each player's PTS = 2×(FG − 3P) + 3×3P + FT; minutes add up to 200:00 (or the overtime length); OR + DR = TOT; FG = 2P + 3P; made ≤ attempted; every row matched; no player or jersey twice; every cell within the database's ranges. Minutes are stored as whole minutes, rounded down |
| `boxscore-match.test.ts` | Box score rows are matched to the roster by normalised name (case, accents, spacing and word order ignored), then by initial + surname only when one player fits, then by jersey number; a player is never matched twice; the manager's own table is guessed from the team name, or left to the manager when unclear |
| `boxscore-tesseract.test.ts` | The free reader's table rebuilding, from fake Tesseract output (real OCR never runs in Jest): only words are kept from the TSV; words on a slightly tilted line stay together; both team tables, their rows and Totals are found, and Team/Coach, DNP rows and the legend are left out; a cell with nothing under it stays empty; a misread cell is kept as read (and the checks then refuse it); a cell split in two is joined; starter `*` and captain `(C)` are read, but a name ending in "C" is not taken as the captain; a missed header label is placed between its neighbours; fewer than two tables is an error. Image clean-up: paper becomes white and ink black without thickening the strokes, even when ink is under 2% of the page; ruled table lines are erased but letter strokes kept. The real sheet's two-row header (group names over "M/A %") is read, the % columns are dropped, and Tesseract's own line ids keep a tilted row together. Reads marked `ocr_tesseract` cannot be submitted until db/11 is run |
| `boxscore-ocr.test.ts` | `OCR_PROVIDER` picks the reader: unset or `tesseract` gives the free reader, `anthropic` the vision API, anything else is a clear setup error. The Tesseract adapter (with Tesseract replaced by a fake) marks its reads `ocr_tesseract`, returns empty cells where nothing was read, and turns "no tables" and "Tesseract failed" into the two clear messages |
| `boxscore-fixture.test.ts` | The real sample file (`fixtures/veins-fiba-sample-2-games.pdf`): it splits into two one-page PDFs under 5 MB with different SHA-256 fingerprints, and each page goes through the real parse step with the reader faked by a hand transcription of that page (`fixtures/veins-sample-sheets.ts`). Page 1: Dar City 73, Veins 48; page 2: Magone BC 53, Veins BC 67. Veins is recognised as the manager's table on both pages, every row matches the roster (two rows whose jersey numbers are hidden by a binder clip match by name), DNP rows are left out, and every check passes for all four tables, including Dar City's minutes adding up to 200:01 (times are printed rounded). A single misread PTS is caught |
| `boxscore-gemini.test.ts` | The Gemini reader with a fake Gemini client (no real API call): it sends the page image, the same instructions and the same strict JSON shape as the Anthropic reader to the Flash model, returns the same text cells, and is stored as `ocr_vision` (allowed today). A free-tier rate limit (429) says "Try again in a minute"; a refused key, other failures, blocked or declined pages, cut-off and malformed answers each give a clear message; without `GEMINI_API_KEY` it says it is not set up |
| `boxscore-parse.test.ts` | The parse step with a mocked OCR adapter (the real vision API is never called): it only downloads the stored page and never touches a table, database function or upload; it refuses paths outside `<team_id>/<game_id>/<sha256>.pdf`, files whose SHA-256 doesn't match their name, files over 5 MB and files with more than one page; unreadable pages and service failures become clear messages; a mocked page passes matching and every check |

Not covered by unit tests:
- **Age groups (U12 to Senior):** worked out only inside the database (`athlete_age_group`), so there is no TypeScript to unit-test.
- **"Official games only":** enforced by the database rules. The security script checks it live (check 4).
- **Player points against the team score:** on the hand-entry box score form this is a warning, not a block, so the tests check that the warning appears, not that saving is refused. On the PDF upload it blocks Submit.
- **Real OCR accuracy:** Jest never calls a reader. The real sample sheets are tested with a hand transcription standing in for the reader, so the tests prove what happens to a correct reading, not how well each reader reads the photo. That is checked by hand (`scripts/try-ocr.mjs` for Tesseract; the Gemini and Anthropic readers need their API keys).
- **Drawing the PDF page on the server:** checked by hand in a production build (one page, 1600 px wide, valid JPEG), because Jest can't load the pdfjs module. Splitting pages and the previews in the browser are also checked by hand.
- **Real Tesseract recognition:** checked by hand, not in Jest. `node scripts/try-ocr.mjs` (Node 22.18 or newer) reads page 1 of `src/__tests__/fixtures/veins-fiba-sample-2-games.pdf`, or any PDF and page you name, and prints the rows it rebuilt; `--lines` also prints every line of words, `--psm` tries another Tesseract page mode. Nothing is uploaded or saved. It was also run inside a production build (`next start`) on a made-up test sheet: both tables were found, in about 9 seconds per page. On page 1 of the real sample sheet (a phone photo) it does **not** yet find the tables: it groups the rows correctly, but it drops most "/" and ":" characters ("2/10" becomes "210") and misreads the "Min" and "PTS" headers, so the page is reported as unreadable and the manager is sent to manual entry.

## 2. Security checks (database rules, live)

Run:

```bash
node scripts/security-checks.mjs
```

The script talks to Supabase over HTTP like a visitor's browser, using only the public (anon) key from `.env.local`. Each check prints PASS, FAIL, SKIPPED or INCONCLUSIVE with the expected and actual result. The table is written to [`security-test-results.md`](security-test-results.md), with the date, the number passed and the Supabase project ref; no keys are stored.

No check can change data, even if a rule were missing:
- **Updates** write back the value a row already has.
- **Deletes and function calls** use an id that does not exist.
- **Uploads** use a new random file name.

### Optional signed-in checks

Add these to `.env.local`, which is git-ignored. Use test accounts only; the values are never printed.

```
TEST_PLAYER_EMAIL=...
TEST_PLAYER_PASSWORD=...
TEST_MANAGER_EMAIL=...
TEST_MANAGER_PASSWORD=...
```

Without them, those checks show "SKIPPED (no test credentials)".

### What each result means

| Result | Meaning |
|--------|---------|
| PASS | The database refused, or returned nothing, as expected |
| FAIL | The database allowed something it should not |
| SKIPPED | Not run: test credentials or test data are missing |
| INCONCLUSIVE | The safe test could not prove the rule either way (the "actual" column says why) |

## 3. Which check supports which objective

| Check | Access control and RLS | Provenance | Reconciliation | Aggregation | Evaluation |
|-------|:---:|:---:|:---:|:---:|:---:|
| 1. Date of birth cannot be read anonymously | ✓ | | | | ✓ |
| 2 / 2b. Private athletes cannot be read | ✓ | | | | ✓ |
| 3. Audit log cannot be read anonymously | ✓ | | | | ✓ |
| 4. Only Official box scores and stat lines are public | ✓ | | ✓ | ✓ | ✓ |
| 5. Anonymous inserts are refused (athlete, game, roster, labels, photos, achievements) | ✓ | ✓ | | | ✓ |
| 6. Anonymous updates and deletes are refused | ✓ | | | | ✓ |
| 7. Admin and reconciliation functions are refused | ✓ | | ✓ | | ✓ |
| 8. Anonymous photo uploads are refused | ✓ | | | | ✓ |
| 9. Public views expose no email, phone or date of birth | ✓ | | | ✓ | ✓ |
| 10. Malformed and SQL-injection style codes return nothing | ✓ | | | | ✓ |
| 11. User accounts cannot be read anonymously | ✓ | | | | ✓ |
| 12. Anonymous calls to reconcile_game, make_game_official and verify_audit_chain get "permission denied for function" | ✓ | | ✓ | | ✓ |
| P1. A player cannot change their own role | ✓ | | | | ✓ |
| P2. A player is refused when reading another athlete's date of birth directly | ✓ | | | | ✓ |
| P3. A player cannot write a Team-Verified label | ✓ | ✓ | | | ✓ |
| P4. A player cannot upload into another athlete's folder | ✓ | | | | ✓ |
| M1. A manager cannot edit another team's player | ✓ | ✓ | | | ✓ |
| M2. A manager cannot set a box score to reconciled or official | ✓ | | ✓ | | ✓ |
| Unit: newest label wins, labels never stronger than stored | | ✓ | | | ✓ |
| Unit: box score checks and status wording | | | ✓ | | ✓ |
| Unit: season averages and rounding | | | | ✓ | ✓ |
| Unit: no date of birth on public pages | ✓ | | | | ✓ |
| Unit: no source file selects athlete with `*` or reads date_of_birth with `.select`; it is read only through `athlete_dob()` | ✓ | | | | ✓ |
| Unit: handle and photo path checks | ✓ | | | | ✓ |
| Unit: dashboard calculations (averages, improvement, record, discrepancies) | | ✓ | ✓ | ✓ | ✓ |
| Unit: FIBA upload arithmetic checks block Submit | | | ✓ | ✓ | ✓ |
| Unit: roster matching by name, then jersey number | | ✓ | ✓ | | ✓ |
| Unit: the parse step never writes, and refuses wrong paths, hashes, sizes and page counts | ✓ | ✓ | | | ✓ |
| Unit: the free reader leaves unread cells empty and never guesses; its reads are labelled `ocr_tesseract`, not `ocr_vision` | | ✓ | ✓ | | ✓ |
