# BasketID design guide ("Electric Court", was "Tanzania Night")

Claude Code: read this file before changing any page. Keep the code you already have working. Only change how pages look and how information is arranged. Do not change database tables or security rules.

## 1. Colours (Tailwind v4 tokens)

> **Update, December 2026: "Electric Court".** The live colours are in `src/app/globals.css`, which is the source of truth; the block below is the first version. Changes: page `#06121F` (midnight court), cards `#0C2236`, tiles `#133251`, borders `#2B4C69`, input borders `#7597B3`, secondary text `#BCCBD8`; gold `ball` and orange `circuit` are unchanged; new lime accent `pulse` `#B8F44A` (highlights, "live" dots, tips) and court greens `pitch` `#0E6B45` / `pitch-deep` `#0A4F34` (artwork and gradients only, never text). Measured contrast on cards: off-white 15.1:1, secondary text 9.8:1 (7.9:1 on tiles), gold 10.4:1, orange-soft 9.2:1, lime 12.4:1, input border 5.3:1. Light mode now uses midnight ink `#0C2238` (15.2:1 on paper), `ink-soft` `#456076` (6.2:1) and deep lime `#2F6A12` (6.2:1) as the light `pulse`. The basketball artwork (`src/components/Art.tsx`, `HeroCourt.tsx`) keeps its own fixed colours in both themes, like the printed Player Card.

Put this in `src/app/globals.css` (keep the existing `@import "tailwindcss";` at the top):

```css
@theme inline {
  --color-court: #07140F;        /* page background: deep forest night */
  --color-surface: #0D2119;      /* cards */
  --color-raised: #14301F;       /* tiles, selected cards */
  --color-line: #2E4D41;         /* card borders: muted green-grey */
  --color-outline: #62877A;      /* input borders (4.2:1 on cards) */
  --color-chalk: #F4F1E8;        /* main text: off-white */
  --color-steel: #B5C5BC;        /* secondary text (7.9:1 on tiles) */
  --color-ball: #FFC72C;         /* primary accent, gold: main buttons, headings, Game-Derived */
  --color-ball-soft: #FFD866;    /* gold text on dark chips */
  --color-circuit: #FF8A3D;      /* secondary accent, orange: links, focus, Team-Verified */
  --color-circuit-soft: #FFB283; /* orange text and links on dark backgrounds */
  --color-player: #CBD5CF;       /* Player-Provided chip text (neutral) */
  --color-player-line: #93A99F;  /* Player-Provided chip border */
  --font-display: var(--font-barlow), "Arial Narrow", sans-serif;
  --font-sans: var(--font-inter), system-ui, sans-serif;
}
body { background: var(--color-court); color: var(--color-chalk); font-family: var(--font-sans); }
```

The token names come from the first palette ("Courtside Night"): `ball` now means the **primary accent (gold)** and `circuit` the **secondary accent (orange)**. Change colours only here; components must use the tokens, never hex values (the only exceptions are the green/red success and error message colours and the print-only colours of the Player Card).

Measured contrast (WCAG AA needs 4.5:1 for text, 3:1 for borders): off-white on page 16.7:1, secondary text on tiles 7.9:1, dark text on gold buttons 12.1:1, on orange 8.0:1, gold chip text 9.0:1, orange chip text 7.9:1, orange links on cards 9.6:1, input borders 4.2:1.

Rules: dark theme only for now. Text on `court`, `surface` and `raised` must stay at least 4.5:1. Dark text (`court`) on `ball` and `circuit` buttons. Never use colour alone to carry meaning.

## 2. Fonts

In `src/app/layout.tsx` load two Google fonts with `next/font/google`, `display: "swap"`, Latin subset only:
- Barlow Condensed, weights 700 and 800, variable name `--font-barlow` (names, big numbers, section titles, often uppercase)
- Inter, weights 400, 500, 600 and 700, variable name `--font-inter` (everything else)

Put both variables on `<html className=...>`. Body text is 16px minimum 14px. Section titles: `font-display text-[22px] tracking-wider uppercase text-ball`. Big stat numbers: `font-display text-[40px] font-extrabold`.

## 3. Layout

- Mobile first. Design at 390px. One column. 16px side padding. Spacing in steps of 8 (8, 16, 24, 32).
- On wider screens, centre content in a 640px column (profile pages) or a 1160px container (home page).
- Cards: `rounded-2xl border border-line bg-surface p-4`. Inputs and buttons: `rounded-xl`, minimum height 48px.
- Primary button: `bg-ball text-court font-bold`. Secondary: `border border-circuit text-circuit-soft`. Focus ring: 2px `circuit`.
- Every input has a visible `<label>`. Use real `<button>`, `<a>`, `<input>`.
- No photos by default. Monogram avatar (initials in a circle with a gold `ball` ring) plus the jersey number as a large outlined number in the card corner. Keep each page under 250 KB.

## 4. Trust labels (component `ProvenanceChip`)

Props: `kind: "player_provided" | "team_verified" | "game_derived"`. Rounded pill, 12px semibold text, 14px icon.
- Player-Provided (neutral): 1px border `player-line`, text `player`, person icon
- Team-Verified (secondary accent, orange): border `circuit`, bg `circuit/12%`, text `circuit-soft`, shield-with-tick icon
- Game-Derived (primary accent, gold): border `ball`, bg `ball/14%`, text `ball-soft`, circle-with-cross (ball) icon

Every public fact on the public profile shows its chip. Source of truth: the `field_provenance` table; a field with no row shows "Player-Provided". Never let the browser write `team_verified` or `game_derived` for a player (the database already blocks it).

## 5. Reusable components to create in `src/components/`

`Logo` (mark + wordmark), `ProvenanceChip`, `StatTile` (label, value, unit, chip), `SectionCard`, `FormField` (label + input + hint), `Button`, `PageShell` (top bar with the logo).

## 6. Pages

**Home `/`**: nav (logo, How it works, For scouts, Sign in, Create profile). Hero headline "Your basketball record. Verified." with two buttons and a sample profile card. Three steps (Build, Get verified, Share with a scan). Who it is for (Players, Team managers, Scouts). Footer.

**Auth `/auth`**: logo, headline, segmented control (Create account | Sign in), role cards (Player | Team Manager) shown only when creating an account, full name, email, password, primary button, privacy note ("private until you make it public; we never show your date of birth, phone or address").

**My profile `/profile`**: progress card (percent of fields filled), Identity card (name, date of birth with lock hint "Private. Scouts only see your age group.", position, height, region), About card with character counter, Visibility card (public toggle with consent wording), Save button, then "My public page" card with QR code, "Open my public profile" and "Download QR code", then a note about the Player-Provided label.

**Public profile `/p/[code]`** (what a scout sees), in this order: hero card (monogram, name, position, region, status chips), Key facts (2 x N grid of StatTiles: height, wingspan, weight, age group; each with its chip), season averages card in the primary accent (`ball`, gold) (Points, Rebounds, Assists, then steals, blocks, minutes; Game-Derived; only Official games), About, Achievements (year, title, chip), Career timeline (from `roster_entry`), Highlights (https links only), "Request contact" card (no phone number or address anywhere), and "How to read this profile" legend.

**Privacy rules for the public page**: never show date of birth (show an age group such as U20, worked out on the server), phone, email or address. Public data comes only through the columns the `anon` role may read.

## 7. Items that need a database change first (ask before doing them)

Age group (derived from date of birth on the server), wingspan, weight, secondary position, dominant hand, availability status, profile photo (Supabase Storage with consent), contact requests. Show a field only when its column exists.

## 8. Done means

`npm run lint` and `npm run build` pass; every page works at 390px wide with no sideways scroll; text contrast is at least 4.5:1; the QR code still works; `.env.local` untouched.

## 9. Brand files and print

- Favicon `src/app/icon.svg` and the logo marks in `public/brand/` use the palette: background `#07140F`, gold `#FFC72C` and orange `#FF8A3D`. Update them by hand if the palette changes.
- Printed Player Card (`/p/[code]/card`): white paper, dark text, gold `#E0A800` for the border and jersey number, and dark gold `#7A5A00` for accent text (6.4:1 on white).

## 10. Language (English / Kiswahili)

- Text is written as a pair next to where it is shown: `<T en="Sign in" sw="Ingia" />` (also fine inside server components) or `const t = useT(); t("Sign in", "Ingia")` for attributes. A page without pairs simply stays in English. The choice is kept in `localStorage` (`basketid-lang`), defaults to Kiswahili when the browser is set to it, and sets `<html lang>`. The button is `LanguageToggle` in the top bar.
- Translated so far: home, menu, footer, `/how-it-works`, sign-in, dashboard shell and player dashboard, trust label names. Still English: profile, team, admin and upload forms, chart text, and the manager and admin dashboard bodies.
- Step-by-step guide text, trust label texts, game states and FAQ live in `src/lib/guide-content.ts` so the home page and the guide share one source.

## 11. Artwork and motion

- No photos: the court, hoop, ball, jersey and scoreboard are SVG drawn in code (`Art.tsx`, `HeroCourt.tsx`). Tap the ball on the home page to take a shot.
- Motion is CSS only and stops with "reduce motion" (see the end of `globals.css`). Small helpers: scroll progress bar and back-to-top button (`SiteChrome`), count-up numbers (`CountUp`), ticker, tabs (`RoleTabs`), FAQ with `<details>`.
- Poster artwork (`Scene.tsx`): `Silhouette` (dunk, dribble, shoot; one colour, follows the text colour), `Sunburst` (CSS rays), `Halftone` (dots that fade), `BrushStroke` (painted blob), `WoodFloor` (court floor in perspective) and `KindArt` (one picture for each kind of board post). Used on the home page (hero, three poster cards, closing call to action) and the board header. Like `Art.tsx`, these keep their own colours in light and dark.
- To use real photos later, add a `next/image` slot and keep the same sizes; nothing else depends on the artwork.

## 12. News and opportunities board

- Pages: `/board` (public, filters and search), `/board/manage` (managers submit; administrators publish, review, pin, remove). A short teaser sits on the home page and the dashboard menus link to it.
- Database: `db/15_news_and_opportunities_board.sql` adds one table, `board_post` (kind, title, body, source_name, location, deadline, link_url, status, pinned), with RLS. Managers' posts are always `pending` until an administrator publishes them; the database forces this, not the app. Scouts have no account type, so an administrator posts for them and writes their organisation in `source_name`.
- Safety: text is shown as plain text (React escapes it), links must start with `https://` and open with `rel="noopener noreferrer nofollow ugc"`, an opportunity card reminds readers to check with the organiser before paying or travelling, and each person may have at most 5 posts waiting for review.
- Inserts from the app must not ask for the new row back (`.insert(...).select()`): a manager cannot read a pending row of someone else's, and Postgres applies the read rules to the returned row. The author can read his own posts.
