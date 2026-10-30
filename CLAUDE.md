@AGENTS.md

# BasketID

Final-year project (USIU-Africa, Cyber Security and Forensics): a secure,
athlete-centred digital identity and career record platform for emerging
basketball players in Tanzania.

## Stack
Next.js (App Router), React, TypeScript (strict), Tailwind, Zod, Supabase
(Postgres, Auth, RLS), QR codes via the `qrcode` package, hosted on Vercel.

## Security rules (never break these)
- Row-level security stays ON for every table. Never disable it.
- Never put a service-role or secret key in client code or in any NEXT_PUBLIC_ variable.
- Never print, log or commit anything from `.env.local`. `.env*` stays git-ignored.
- Validate all user input with Zod. Public pages may only show safe columns
  (never date of birth).
- The database is already created. Schema and rules live in basketid_schema.sql
  (not in this repo). Do not change table structure without asking me first.

## Design
- Roles: Player, Team Manager, League Administrator, Public Viewer/Scout.
- Provenance labels: Player-Provided, Team-Verified, Game-Derived.
- Reconciliation states: Pending, Reconciled, Disputed, Official.
- Target: low-cost Android phones on slow networks; keep pages light (profile page under 250 KB).

## How to work
- Make small changes, then run `npm run lint` and `npm run build` and fix errors.
- Explain what you changed in plain words. Do not commit or push unless I ask.