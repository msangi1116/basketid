"use client";

import { useEffect, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import PageShell from "@/components/PageShell";
import HomeLink from "@/components/HomeLink";
import FormField from "@/components/FormField";
import Button from "@/components/Button";
import SectionCard from "@/components/SectionCard";
import { roleLabel } from "@/lib/roles";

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

  // Every message that is not one of our own success messages came from Supabase as an error.
  const isError = message !== "" && !SUCCESS_MESSAGES.includes(message);

  return (
    <PageShell actions={<HomeLink />}>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[44px] font-extrabold uppercase leading-none">
          Your basketball record. <span className="text-ball">Verified.</span>
        </h1>
        <p className="text-steel">
          One trusted profile for players, teams and scouts.
        </p>
      </div>

      {signedInEmail ? (
        <SectionCard title="You are signed in">
          <dl className="grid gap-3">
            <div>
              <dt className="text-sm text-steel">Email</dt>
              <dd className="break-all">{signedInEmail}</dd>
            </div>
            <div>
              <dt className="text-sm text-steel">Name</dt>
              <dd>{profile?.full_name || "(none)"}</dd>
            </div>
            <div>
              <dt className="text-sm text-steel">Role</dt>
              <dd>
                {profile ? roleLabel(profile.role) : "(loading)"}
              </dd>
            </div>
          </dl>
          <div className="mt-6 flex flex-col gap-3">
            {profile?.role === "player" && <Button href="/profile">Go to my profile</Button>}
            {profile?.role === "team_manager" && <Button href="/team">Go to my team</Button>}
            {profile?.role === "league_admin" && (
              <Button href="/admin" variant="secondary">
                Go to admin
              </Button>
            )}
            <Button variant="secondary" onClick={handleSignOut}>
              Sign out
            </Button>
          </div>
        </SectionCard>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          <div
            role="group"
            aria-label="Choose create account or sign in"
            className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface p-1"
          >
            {(["signup", "signin"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={`min-h-12 rounded-lg border font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit ${
                  mode === m
                    ? "border-circuit bg-raised text-chalk"
                    : "border-transparent text-steel hover:text-chalk"
                }`}
              >
                {m === "signup" ? "Create account" : "Sign in"}
              </button>
            ))}
          </div>

          {mode === "signup" && (
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-sm font-semibold">I am a</legend>
              {ROLES.map((r) => (
                <label
                  key={r.value}
                  className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-circuit ${
                    role === r.value
                      ? "border-ball bg-raised"
                      : "border-line bg-surface"
                  }`}
                >
                  <input
                    type="radio"
                    name="role"
                    value={r.value}
                    checked={role === r.value}
                    onChange={(e) => setRole(e.target.value)}
                    className="mt-1 size-5 accent-ball"
                  />
                  <span className="flex flex-col gap-1">
                    <span className="font-semibold">{r.label}</span>
                    <span className="text-sm text-steel">{r.description}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}

          <div className="flex flex-col gap-4">
            {mode === "signup" && (
              <FormField
                label="Full name"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            )}
            <FormField
              label="Email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <FormField
              label="Password"
              type="password"
              hint="At least 8 characters."
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <Button type="submit" className="w-full">
            {mode === "signup" ? "Create account" : "Sign in"}
          </Button>
        </form>
      )}

      {message && (
        <div
          role={isError ? "alert" : "status"}
          className={`rounded-2xl border bg-surface p-4 text-sm ${
            isError ? "border-[#FF8F8F] text-[#FFA3A3]" : "border-[#6EE7A8] text-[#8EF0BE]"
          }`}
        >
          <span className="font-semibold">{isError ? "Error: " : "Success: "}</span>
          {message}
        </div>
      )}

      {!signedInEmail && (
        <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 text-sm text-steel">
          <svg
            width={20}
            height={20}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
            className="mt-0.5 shrink-0 text-circuit"
          >
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          <p>
            Your profile is private until you choose to make it public. We never
            show your date of birth, phone number or address.
          </p>
        </div>
      )}
    </PageShell>
  );
}

const SUCCESS_MESSAGES = ["Account created.", "Signed in.", "Signed out."];

const ROLES = [
  {
    value: "player",
    label: "Player",
    description: "Build your record and share it with scouts.",
  },
  {
    value: "team_manager",
    label: "Team Manager",
    description: "Manage your roster and verify your players' details.",
  },
];

