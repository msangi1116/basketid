"use client";

import { useEffect, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

type Profile = { full_name: string; role: string };

export default function AuthPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("player");
  const [message, setMessage] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);

  async function loadProfile() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    setSignedInEmail(user?.email ?? null);
    if (!user) {
      setProfile(null);
      return;
    }
    const { data } = await supabase
      .from("app_user")
      .select("full_name, role")
      .eq("id", user.id)
      .single();
    setProfile(data);
  }

  useEffect(() => {
    (async () => {
      await loadProfile();
    })();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    if (mode === "signup") {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName, role } },
      });
      setMessage(error ? error.message : "Account created.");
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      setMessage(error ? error.message : "Signed in.");
    }
    await loadProfile();
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    setMessage("Signed out.");
    await loadProfile();
  }

  const box = { display: "grid", gap: 12, maxWidth: 360 } as const;
  const field = {
    padding: 8,
    color: "#000",
    background: "#fff",
    border: "1px solid #888",
    borderRadius: 4,
  } as const;

  return (
    <main style={{ padding: 24 }}>
      <h1>BasketID account</h1>

      {signedInEmail ? (
        <div style={box}>
          <p>Signed in as {signedInEmail}</p>
          <p>Name: {profile?.full_name || "(none)"}</p>
          <p>Role: {profile?.role ?? "(loading)"}</p>
          <button onClick={handleSignOut} style={{ padding: 8 }}>
            Sign out
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} style={box}>
          <p>{mode === "signup" ? "Create an account" : "Sign in"}</p>
          {mode === "signup" && (
            <>
              <input
                style={field}
                placeholder="Full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
              <select
                style={field}
                value={role}
                onChange={(e) => setRole(e.target.value)}
              >
                <option value="player">Player</option>
                <option value="team_manager">Team Manager</option>
              </select>
            </>
          )}
          <input
            style={field}
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            style={field}
            type="password"
            placeholder="Password (8+ characters)"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button type="submit" style={{ padding: 8 }}>
            {mode === "signup" ? "Sign up" : "Sign in"}
          </button>
          <button
            type="button"
            onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
            style={{ padding: 8 }}
          >
            {mode === "signup"
              ? "I already have an account"
              : "I need an account"}
          </button>
        </form>
      )}

      {message && <p style={{ marginTop: 16 }}>{message}</p>}
    </main>
  );
}