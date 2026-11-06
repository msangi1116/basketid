"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase-browser";
import PageShell from "@/components/PageShell";
import FormField from "@/components/FormField";
import Button from "@/components/Button";
import StatusMessage, { type Msg } from "@/components/StatusMessage";
import { HOME_FOR_ROLE } from "@/lib/roles";
import { RESET_SENT_MESSAGE, resetRedirectUrl, resetRequestSchema } from "@/lib/auth-forms";

const ROLE_TRIES = 12;
const ROLE_WAIT_MS = 800;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// The role is read the same way the navigation bar does: the signed-in user, then their app_user row.
// Right after sign-up the row can take a moment to appear, so this waits for it instead of guessing.
// Returns null when nobody is signed in, or "unknown" if the role never shows up.
async function findHomePage(isCancelled: () => boolean) {
  for (let i = 0; i < ROLE_TRIES && !isCancelled(); i++) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;
    const { data } = await supabase.from("app_user").select("role").eq("id", user.id).maybeSingle();
    const role = data?.role as string | undefined;
    if (role && HOME_FOR_ROLE[role]) return HOME_FOR_ROLE[role];
    await wait(ROLE_WAIT_MS);
  }
  return "unknown";
}

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signup");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("player");
  const [message, setMessage] = useState<Msg>(null);
  // "checking" until we know whether someone is already signed in; "redirecting" while sending them on
  const [stage, setStage] = useState<"checking" | "form" | "redirecting">("checking");
  const going = useRef(false);

  // Sends a signed-in user to their own page. Safe to call more than once.
  async function sendHome() {
    if (going.current) return;
    going.current = true;
    setStage("redirecting");
    setMessage(null);
    let cancelled = false;
    const stop = () => cancelled;
    window.addEventListener("pagehide", () => (cancelled = true), { once: true });
    const page = await findHomePage(stop);
    if (page === null) {
      going.current = false;
      setStage("form");
      return;
    }
    if (page === "unknown") {
      going.current = false;
      setStage("form");
      setMessage({
        kind: "error",
        text: "You are signed in, but your account role could not be read yet. Refresh this page in a moment.",
      });
      return;
    }
    // replace, so the Back button does not return to the sign-in form
    router.replace(page);
  }

  useEffect(() => {
    // Already signed in when opening /auth, or arriving from an email confirmation link
    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session) return sendHome();
      setStage("form");
      // The email link may come back with an error, for example when it has expired
      const params = new URLSearchParams(window.location.search + window.location.hash.replace(/^#/, "&"));
      const linkError = params.get("error_description");
      if (linkError) setMessage({ kind: "error", text: `${linkError} Try signing in again.` });
    })();

    // A link from a confirmation email finishes signing in after the page has loaded
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") setTimeout(sendHome, 0);
    });


    return () => data.subscription.unsubscribe();
    // sendHome only reads refs and setters, so it does not need to re-run this
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (mode === "forgot") {
      const parsed = resetRequestSchema.safeParse({ email: email.trim() });
      if (!parsed.success) return setMessage({ kind: "error", text: parsed.error.issues[0].message });
      const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
        redirectTo: resetRedirectUrl(process.env.NEXT_PUBLIC_SITE_URL, window.location.origin),
      });
      // Only problems such as "too many requests" are shown; never whether the email has an account
      if (error && error.status === 429) return setMessage({ kind: "error", text: error.message });
      return setMessage({ kind: "success", text: RESET_SENT_MESSAGE });
    }
    if (mode === "signup") {
      // The confirmation link brings people back to /auth, which then sends them to their own page
      const site = (process.env.NEXT_PUBLIC_SITE_URL || window.location.origin).replace(/\/+$/, "");
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName, role }, emailRedirectTo: `${site}/auth` },
      });
      if (error) return setMessage({ kind: "error", text: error.message });
      if (data.session) return sendHome();
      setMessage({
        kind: "success",
        text: "Account created. Check your email and open the confirmation link to finish signing in.",
      });
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) return setMessage({ kind: "error", text: error.message });
      await sendHome();
    }
  }

  return (
    <PageShell>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[44px] font-extrabold uppercase leading-none">
          Your basketball record. <span className="text-ball">Verified.</span>
        </h1>
        <p className="text-steel">One trusted profile for players, teams and scouts.</p>
      </div>

      {stage !== "form" ? (
        <p role="status" className="rounded-2xl border border-line bg-surface p-4 text-steel">
          {stage === "redirecting" ? "Signing you in…" : "Loading…"}
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          {mode === "forgot" ? (
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-[26px] font-extrabold uppercase leading-none">Reset your password</h2>
              <p className="text-sm text-steel">Enter your email and we will send you a link to choose a new password.</p>
            </div>
          ) : (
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
          )}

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
            {mode !== "forgot" && (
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
            )}
          </div>

          <Button type="submit" className="w-full">
            {mode === "signup" ? "Create account" : mode === "signin" ? "Sign in" : "Send reset link"}
          </Button>

          {mode !== "signup" && (
            <button
              type="button"
              onClick={() => {
                setMessage(null);
                setMode(mode === "signin" ? "forgot" : "signin");
              }}
              className="min-h-12 self-center font-semibold text-circuit-soft underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
            >
              {mode === "signin" ? "Forgot password?" : "Back to sign in"}
            </button>
          )}
        </form>
      )}

      {message && <StatusMessage msg={message} />}

      {stage === "form" && (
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
