"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { supabase } from "@/lib/supabase-browser";

type Athlete = {
  id: string;
  full_name: string;
  date_of_birth: string | null;
  playing_position: string | null;
  height_cm: number | null;
  region: string | null;
  bio: string | null;
  public_profile: boolean;
  profile_code: string;
};

const COLUMNS =
  "id, full_name, date_of_birth, playing_position, height_cm, region, bio, public_profile, profile_code";

const emptyForm = {
  fullName: "",
  dob: "",
  position: "",
  height: "",
  region: "",
  bio: "",
  isPublic: false,
};

function toForm(a: Athlete) {
  return {
    fullName: a.full_name,
    dob: a.date_of_birth ?? "",
    position: a.playing_position ?? "",
    height: a.height_cm ? String(a.height_cm) : "",
    region: a.region ?? "",
    bio: a.bio ?? "",
    isPublic: a.public_profile,
  };
}

export default function ProfilePage() {
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [athlete, setAthlete] = useState<Athlete | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [qr, setQr] = useState("");
  const [message, setMessage] = useState("");

  async function makeQr(a: Athlete) {
    if (!a.public_profile) {
      setQr("");
      return;
    }
    const url = `${window.location.origin}/p/${a.profile_code}`;
    setQr(await QRCode.toDataURL(url, { width: 240, margin: 2 }));
  }

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }
      setUserId(user.id);
      const { data } = await supabase
        .from("athlete")
        .select(COLUMNS)
        .eq("user_id", user.id)
        .maybeSingle();
      if (data) {
        const a = data as Athlete;
        setAthlete(a);
        setForm(toForm(a));
        await makeQr(a);
      }
      setLoading(false);
    })();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    setMessage("");

    const values: Record<string, string | number | boolean | null> = {
      full_name: form.fullName.trim(),
      date_of_birth: form.dob || null,
      playing_position: form.position || null,
      height_cm: form.height ? Number(form.height) : null,
      region: form.region.trim() || null,
      bio: form.bio.trim() || null,
      public_profile: form.isPublic,
    };

    let saved: Athlete | null = null;

    if (athlete) {
      const { data, error } = await supabase
        .from("athlete")
        .update(values)
        .eq("id", athlete.id)
        .select(COLUMNS)
        .single();
      if (error) {
        setMessage(error.message);
        return;
      }
      saved = data as Athlete;
    } else {
      const { data, error } = await supabase
        .from("athlete")
        .insert({ ...values, user_id: userId, created_by: userId })
        .select(COLUMNS)
        .single();
      if (error) {
        setMessage(error.message);
        return;
      }
      saved = data as Athlete;

      // First save: record that the player provided these fields themselves
      const fields = [
        "full_name",
        "date_of_birth",
        "playing_position",
        "height_cm",
        "region",
        "bio",
      ].filter((f) => values[f] !== null && values[f] !== "");
      await supabase.from("field_provenance").insert(
        fields.map((f) => ({
          table_name: "athlete",
          record_id: saved!.id,
          field_name: f,
          provenance: "player_provided",
          set_by: userId,
        }))
      );
    }

    setAthlete(saved);
    await makeQr(saved);
    setMessage("Saved.");
  }

  const box = { display: "grid", gap: 12, maxWidth: 420 } as const;
  const field = {
    padding: 8,
    color: "#000",
    background: "#fff",
    border: "1px solid #888",
    borderRadius: 4,
  } as const;

  if (loading) return <main style={{ padding: 24 }}>Loading…</main>;

  if (!userId) {
    return (
      <main style={{ padding: 24 }}>
        <p>
          Please <Link href="/auth">sign in</Link> first.
        </p>
      </main>
    );
  }

  return (
    <main style={{ padding: 24 }}>
      <h1>My player profile</h1>
      <form onSubmit={handleSave} style={box}>
        <label>
          Full name
          <input
            style={{ ...field, width: "100%" }}
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            required
          />
        </label>
        <label>
          Date of birth (never shown publicly)
          <input
            style={{ ...field, width: "100%" }}
            type="date"
            value={form.dob}
            onChange={(e) => setForm({ ...form, dob: e.target.value })}
          />
        </label>
        <label>
          Position
          <select
            style={{ ...field, width: "100%" }}
            value={form.position}
            onChange={(e) => setForm({ ...form, position: e.target.value })}
          >
            <option value="">Not set</option>
            {["PG", "SG", "SF", "PF", "C"].map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label>
          Height (cm)
          <input
            style={{ ...field, width: "100%" }}
            type="number"
            min={100}
            max={260}
            value={form.height}
            onChange={(e) => setForm({ ...form, height: e.target.value })}
          />
        </label>
        <label>
          Region
          <input
            style={{ ...field, width: "100%" }}
            value={form.region}
            onChange={(e) => setForm({ ...form, region: e.target.value })}
          />
        </label>
        <label>
          About me (max 1000 characters)
          <textarea
            style={{ ...field, width: "100%" }}
            rows={4}
            maxLength={1000}
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
          />
        </label>
        <label style={{ display: "flex", gap: 8, alignItems: "start" }}>
          <input
            type="checkbox"
            checked={form.isPublic}
            onChange={(e) => setForm({ ...form, isPublic: e.target.checked })}
          />
          <span>
            I agree to make my profile public so scouts can see my name,
            position, height, region and about text. You can turn this off at
            any time.
          </span>
        </label>
        <button type="submit" style={{ padding: 8 }}>
          {athlete ? "Save changes" : "Create profile"}
        </button>
      </form>

      {message && <p style={{ marginTop: 16 }}>{message}</p>}

      {athlete?.public_profile && qr && (
        <section style={{ marginTop: 24 }}>
          <h2>My public page</h2>
          <p>
            <Link href={`/p/${athlete.profile_code}`}>
              Open my public profile
            </Link>
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={qr}
            alt="QR code that opens my public profile"
            width={240}
            height={240}
            style={{ background: "#fff" }}
          />
        </section>
      )}
    </main>
  );
}
