"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase-browser";
import Button from "./Button";

// Only changes which buttons are shown. The database rules decide what each role may really do.

type Account = { loading: boolean; signedIn: boolean; role: string | null };

// Reads the signed-in user and their app_user role, and again whenever they sign in or out.
export function useAccount() {
  const [account, setAccount] = useState<Account>({ loading: true, signedIn: false, role: null });

  useEffect(() => {
    async function read() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setAccount({ loading: false, signedIn: false, role: null });
        return;
      }
      const { data } = await supabase.from("app_user").select("role").eq("id", user.id).maybeSingle();
      setAccount({ loading: false, signedIn: true, role: (data?.role as string | undefined) ?? null });
    }

    (async () => {
      await read();
    })();
    // Supabase advises not to call it again inside this callback directly, hence the timeout
    const { data } = supabase.auth.onAuthStateChange(() => {
      setTimeout(read, 0);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return account;
}

// The main button in the home page hero. Shows the signed-out button while loading so nothing jumps.
export function HeroAccountButton() {
  const { signedIn, role } = useAccount();

  if (signedIn && role === "player") return <Button href="/profile">My profile</Button>;
  if (signedIn && role === "team_manager") return <Button href="/team">My team</Button>;
  if (signedIn && role === "league_admin") return <Button href="/admin">Admin</Button>;
  return <Button href="/auth">Create your profile</Button>;
}
