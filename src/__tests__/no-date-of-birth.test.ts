import fs from "node:fs";
import path from "node:path";
import { PUBLIC_COLUMNS } from "@/lib/public-athlete";

// Everything a visitor who is not signed in can reach
const PUBLIC_FILES = [
  "src/app/page.tsx",
  "src/app/p/[code]/page.tsx",
  "src/app/p/[code]/card/page.tsx",
  "src/app/players/page.tsx",
  "src/app/teams/page.tsx",
  "src/app/teams/[id]/page.tsx",
  "src/app/leagues/page.tsx",
  "src/app/leagues/[id]/page.tsx",
  "src/components/League.tsx",
  "src/components/GalleryLightbox.tsx",
  "src/components/FollowLinks.tsx",
  "src/components/Avatar.tsx",
  "src/lib/league.ts",
  "src/lib/public-athlete.ts",
];

// The text of every .select("...") call in a file
function selectedColumns(source: string) {
  return [...source.matchAll(/\.select\(\s*(["'`])([\s\S]*?)\1/g)].map((m) => m[2]);
}

describe("date of birth never leaves the database on public pages", () => {
  test("the public athlete columns do not include it", () => {
    expect(PUBLIC_COLUMNS).not.toMatch(/date_of_birth/);
    expect(PUBLIC_COLUMNS).not.toMatch(/email|phone|address/);
  });

  test.each(PUBLIC_FILES)("%s never selects it (or everything with *)", (file) => {
    const source = fs.readFileSync(path.join(process.cwd(), file), "utf8");
    for (const columns of selectedColumns(source)) {
      expect(columns).not.toMatch(/date_of_birth|\*/);
    }
  });

  test("the age group comes from the database function, not from a date", () => {
    const source = fs.readFileSync(path.join(process.cwd(), "src/app/p/[code]/page.tsx"), "utf8");
    expect(source).toMatch(/rpc\("athlete_age_group"/);
  });
});
