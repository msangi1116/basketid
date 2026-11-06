"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase-browser";
import PageShell from "@/components/PageShell";
import FormField from "@/components/FormField";
import Button from "@/components/Button";
import StatusMessage, { type Msg } from "@/components/StatusMessage";
import { newPasswordSchema } from "@/lib/auth-forms";

// The link in the reset email opens this page. Supabase signs the person in for this purpose only,
// then they choose a new password. Without that sign-in the form is not shown.

const LINK_WAIT_MS = 8000;
const BAD_LINK =
  "This reset link has expired, was already used, or was opened in a different browser. Ask for a new one from the sign-in page.";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [stage, setStage] = useState<"checking" | "form" | "invalid" | "done">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let ready = false;
    const open = () => {
      ready = true;
      setStage((s) => (s === "checking" ? "form" : s));
    };

    // The link may come back with an error, for example when it has expired
    const params = new URLSearchParams(window.location.search + window.location.hash.replace(/^#/, "&"));
    const linkError = params.get("error_description");

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN")) open();
    });
    const timer = setTimeout(() => {
      if (!ready) setStage((s) => (s === "checking" ? "invalid" : s));
    }, LINK_WAIT_MS);

    (async () => {
      if (linkError) {
        setStage("invalid");
        return;
      }
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session) open();
    })();

    return () => {
      clearTimeout(timer);
      data.subscription.unsubscribe();
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    const parsed = newPasswordSchema.safeParse({ password, confirm });
    if (!parsed.success) return setMessage({ kind: "error", text: parsed.error.issues[0].message });
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
    setBusy(false);
    if (error) return setMessage({ kind: "error", text: error.message });
    setPassword("");
    setConfirm("");
    setStage("done");
    // /auth sends a signed-in person on to their own page
    setTimeout(() => router.replace("/auth"), 1500);
  }

  return (
    <PageShell>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[44px] font-extrabold uppercase leading-none">
          New <span className="text-ball">password</span>
        </h1>
        <p className="text-steel">Choose a new password for your BasketID account.</p>
      </div>

      {stage === "checking" && (
        <p role="status" className="rounded-2xl border border-line bg-surface p-4 text-steel">
          Checking your reset link…
        </p>
      )}

      {stage === "invalid" && (
        <>
          <StatusMessage msg={{ kind: "error", text: BAD_LINK }} />
          <Button href="/auth" variant="secondary" className="w-full sm:w-auto sm:self-start">
            Go to sign in
          </Button>
        </>
      )}

      {stage === "done" && (
        <StatusMessage msg={{ kind: "success", text: "Password changed. Taking you to your page…" }} />
      )}

      {stage === "form" && (
        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          <div className="flex flex-col gap-4">
            <FormField
              label="New password"
              type="password"
              hint="At least 8 characters."
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <FormField
              label="Type it again"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
            />
          </div>
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "Saving…" : "Save new password"}
          </Button>
          {message && <StatusMessage msg={message} />}
        </form>
      )}
    </PageShell>
  );
}
