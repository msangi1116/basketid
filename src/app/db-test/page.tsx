import { Suspense } from "react";
import { createClient } from "@supabase/supabase-js";

async function DbCheck() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const teams = await supabase.from("team").select("name, region");
  const users = await supabase.from("app_user").select("*");

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section>
        <h2>Public data (teams)</h2>
        {teams.error ? (
          <p>Error: {teams.error.message}</p>
        ) : (
          <ul>
            {teams.data.map((t) => (
              <li key={t.name}>
                {t.name} ({t.region})
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2>Private data (app_user) should be blocked</h2>
        <p>
          {users.error
            ? `Blocked: ${users.error.message}`
            : `Rows visible: ${users.data.length} (should be 0)`}
        </p>
      </section>
    </div>
  );
}

export default function DbTestPage() {
  return (
    <main style={{ padding: 24 }}>
      <h1>BasketID database check</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <DbCheck />
      </Suspense>
    </main>
  );
}