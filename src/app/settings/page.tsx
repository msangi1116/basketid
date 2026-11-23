"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase-browser";
import DashboardShell from "@/components/DashboardShell";
import SectionCard from "@/components/SectionCard";
import Button from "@/components/Button";
import { roleLabel } from "@/lib/roles";

// Account settings for any signed-in user. Nothing here writes to the database directly:
// password changes go through the existing /auth/reset page.
export default function SettingsPage() {
  const router = useRouter();
  const [state, setState] = useState<{ loading: boolean; name: string; role: string | null; signedIn: boolean }>({
    loading: true,
    name: "",
    role: null,
    signedIn: false,
  });

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return setState({ loading: false, name: "", role: null, signedIn: false });
      const { data } = await supabase.from("app_user").select("role, full_name").eq("id", user.id).maybeSingle();
      setState({
        loading: false,
        signedIn: true,
        name: (data?.full_name as string | undefined) ?? "",
        role: (data?.role as string | undefined) ?? null,
      });
    })();
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  if (state.loading) {
    return (
      <DashboardShell>
        <p role="status" className="text-steel">Loading…</p>
      </DashboardShell>
    );
  }

  if (!state.signedIn) {
    return (
      <DashboardShell>
        <SectionCard title="Sign in first">
          <Button href="/auth">Sign in</Button>
        </SectionCard>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell>
      <h1 className="font-display text-[36px] font-extrabold uppercase leading-none">Settings</h1>

      <SectionCard title="Account">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-steel">Name</dt>
          <dd className="break-words">{state.name || "Not set"}</dd>
          <dt className="text-steel">Role</dt>
          <dd>{state.role ? roleLabel(state.role) : "Not set"}</dd>
        </dl>
        <p className="mt-3 text-sm text-steel">Only a league administrator can change a role.</p>
      </SectionCard>

      {state.role === "player" && (
        <SectionCard title="Privacy">
          <p className="mb-4 text-sm text-steel">
            Choose whether scouts can see your public profile. Your date of birth is never shown publicly.
          </p>
          <Button href="/profile#visibility" variant="secondary">
            Visibility settings
          </Button>
        </SectionCard>
      )}

      <SectionCard title="Password">
        <p className="mb-4 text-sm text-steel">Choose a new password for this account.</p>
        <Button href="/auth/reset" variant="secondary">
          Change password
        </Button>
      </SectionCard>

      <SectionCard title="Sign out">
        <Button variant="secondary" onClick={signOut}>
          Sign out
        </Button>
      </SectionCard>
    </DashboardShell>
  );
}
