# BasketID design guide ("Courtside Night")

Claude Code: read this file before changing any page. Keep the code you already have working. Only change how pages look and how information is arranged. Do not change database tables or security rules.

## 1. Colours (Tailwind v4 tokens)

Put this in `src/app/globals.css` (keep the existing `@import "tailwindcss";` at the top):

```css
@theme inline {
  --color-court: #0A1220;      /* page background */
  --color-surface: #111B2E;    /* cards */
  --color-raised: #18253D;     /* tiles, selected cards */
  --color-line: #2B3B5C;       /* card borders */
  --color-outline: #5C7099;    /* input borders (3.5:1) */
  --color-chalk: #EAF0FA;      /* main text */
  --color-steel: #A9B6CC;      /* secondary text */
  --color-ball: #FF8A3D;       /* orange: main buttons, headings, Game-Derived */
  --color-ball-soft: #FFB27E;  /* orange text on dark chips */
  --color-circuit: #35D0F0;    /* cyan: links, focus, Team-Verified */
  --color-circuit-soft: #7BE0F5;
  --color-player: #C3CFE3;     /* Player-Provided chip text */
  --font-display: var(--font-barlow), "Arial Narrow", sans-serif;
  --font-sans: var(--font-inter), system-ui, sans-serif;
}
body { background: var(--color-court); color: var(--color-chalk); font-family: var(--font-sans); }
```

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
- No photos by default. Monogram avatar (initials in a circle with an orange ring) plus the jersey number as a large outlined number in the card corner. Keep each page under 250 KB.

## 4. Trust labels (component `ProvenanceChip`)

Props: `kind: "player_provided" | "team_verified" | "game_derived"`. Rounded pill, 12px semibold text, 14px icon.
- Player-Provided: 1px border `#9DB0CF`, text `player`, person icon
- Team-Verified: border `circuit`, bg `circuit/12%`, text `circuit-soft`, shield-with-tick icon
- Game-Derived: border `ball`, bg `ball/14%`, text `ball-soft`, circle-with-cross (ball) icon

Every public fact on the public profile shows its chip. Source of truth: the `field_provenance` table; a field with no row shows "Player-Provided". Never let the browser write `team_verified` or `game_derived` for a player (the database already blocks it).

## 5. Reusable components to create in `src/components/`

`Logo` (mark + wordmark), `ProvenanceChip`, `StatTile` (label, value, unit, chip), `SectionCard`, `FormField` (label + input + hint), `Button`, `PageShell` (top bar with the logo).

## 6. Pages

**Home `/`**: nav (logo, How it works, For scouts, Sign in, Create profile). Hero headline "Your basketball record. Verified." with two buttons and a sample profile card. Three steps (Build, Get verified, Share with a scan). Who it is for (Players, Team managers, Scouts). Footer.

**Auth `/auth`**: logo, headline, segmented control (Create account | Sign in), role cards (Player | Team Manager) shown only when creating an account, full name, email, password, primary button, privacy note ("private until you make it public; we never show your date of birth, phone or address").

**My profile `/profile`**: progress card (percent of fields filled), Identity card (name, date of birth with lock hint "Private. Scouts only see your age group.", position, height, region), About card with character counter, Visibility card (public toggle with consent wording), Save button, then "My public page" card with QR code, "Open my public profile" and "Download QR code", then a note about the Player-Provided label.

**Public profile `/p/[code]`** (what a scout sees), in this order: hero card (monogram, name, position, region, status chips), Key facts (2 x N grid of StatTiles: height, wingspan, weight, age group; each with its chip), season averages card in orange (Points, Rebounds, Assists, then steals, blocks, minutes; Game-Derived; only Official games), About, Achievements (year, title, chip), Career timeline (from `roster_entry`), Highlights (https links only), "Request contact" card (no phone number or address anywhere), and "How to read this profile" legend.

**Privacy rules for the public page**: never show date of birth (show an age group such as U20, worked out on the server), phone, email or address. Public data comes only through the columns the `anon` role may read.

## 7. Items that need a database change first (ask before doing them)

Age group (derived from date of birth on the server), wingspan, weight, secondary position, dominant hand, availability status, profile photo (Supabase Storage with consent), contact requests. Show a field only when its column exists.

## 8. Done means

`npm run lint` and `npm run build` pass; every page works at 390px wide with no sideways scroll; text contrast is at least 4.5:1; the QR code still works; `.env.local` untouched.
