"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase-browser";
import Button from "./Button";

// Only changes which buttons are shown. The database rules decide what each role may really do.

type Account = { signedIn: boolean; role: string | null };

const SIGNED_OUT: Account = { signedIn: false, role: null };

// Reads the signed-in user and their app_user role. Starts as signed out, so pages
// show the signed-out buttons while loading and nothing jumps around.
export function useAccount() {
  const [account, setAccount] = useState<Account>(SIGNED_OUT);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from("app_user").select("role").eq("id", user.id).maybeSingle();
      setAccount({ signedIn: true, role: (data?.role as string | undefined) ?? null });
    })();
  }, []);

  return account;
}

// Team pages don't exist yet, so this looks like a button but does nothing.
function MyTeamSoon({ size }: { size: "sm" | "md" }) {
  return (
    <Button size={size} disabled title="The team page is coming soon">
      My team{" "}
      {size === "sm" ? (
        <>
          <span className="sm:hidden">(soon)</span>
          <span className="hidden sm:inline">(coming soon)</span>
        </>
      ) : (
        "(coming soon)"
      )}
    </Button>
  );
}

// Buttons for the top bar (PageShell `actions`)
export default function AccountNav() {
  const { signedIn, role } = useAccount();

  if (!signedIn) {
    return (
      <>
        <Button href="/auth" variant="secondary" size="sm">
          Sign in
        </Button>
        <Button href="/auth" size="sm">
          Create profile
        </Button>
      </>
    );
  }

  return (
    <>
      <Button href="/auth" variant="secondary" size="sm">
        Account
      </Button>
      {role === "player" && (
        <Button href="/profile" size="sm">
          My profile
        </Button>
      )}
      {role === "team_manager" && <MyTeamSoon size="sm" />}
      {role === "league_admin" && (
        <Button href="/admin" size="sm">
          Admin
        </Button>
      )}
    </>
  );
}

// The main button in the home page hero
export function HeroAccountButton() {
  const { signedIn, role } = useAccount();

  if (signedIn && role === "player") return <Button href="/profile">My profile</Button>;
  if (signedIn && role === "team_manager") return <MyTeamSoon size="md" />;
  if (signedIn && role === "league_admin") return <Button href="/admin">Admin</Button>;
  return <Button href="/auth">Create my profile</Button>;
}
