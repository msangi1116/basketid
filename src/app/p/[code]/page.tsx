import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@supabase/supabase-js";

const LABELS: Record<string, string> = {
  player_provided: "Player-Provided",
  team_verified: "Team-Verified",
  game_derived: "Game-Derived",
};

async function PublicProfile({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const { data: athlete } = await supabase
    .from("athlete")
    .select("id, full_name, playing_position, height_cm, region, bio")
    .eq("profile_code", code)
    .maybeSingle();

  if (!athlete) notFound();

  const { data: prov } = await supabase
    .from("field_provenance")
    .select("field_name, provenance")
    .eq("table_name", "athlete")
    .eq("record_id", athlete.id);

  const label = (field: string) => {
    const p = prov?.find((x) => x.field_name === field);
    return p ? LABELS[p.provenance] : "Unverified";
  };

  const rows: [string, string | number | null, string][] = [
    ["Position", athlete.playing_position, "playing_position"],
    [
      "Height",
      athlete.height_cm ? `${athlete.height_cm} cm` : null,
      "height_cm",
    ],
    ["Region", athlete.region, "region"],
    ["About", athlete.bio, "bio"],
  ];

  return (
    <div style={{ maxWidth: 520 }}>
      <h1>{athlete.full_name}</h1>
      <p style={{ opacity: 0.7 }}>{label("full_name")}</p>
      <dl style={{ display: "grid", gap: 12, marginTop: 16 }}>
        {rows.map(([title, value, field]) =>
          value ? (
            <div key={field}>
              <dt style={{ opacity: 0.7 }}>{title}</dt>
              <dd>
                {value}{" "}
                <small style={{ opacity: 0.7 }}>[{label(field)}]</small>
              </dd>
            </div>
          ) : null
        )}
      </dl>
    </div>
  );
}

export default function PublicProfilePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  return (
    <main style={{ padding: 24 }}>
      <Suspense fallback={<p>Loading…</p>}>
        <PublicProfile params={params} />
      </Suspense>
    </main>
  );
}
