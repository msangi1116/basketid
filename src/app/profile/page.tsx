"use client";

import { useEffect, useId, useState } from "react";
import QRCode from "qrcode";
import { z } from "zod";
import { supabase } from "@/lib/supabase-browser";
import DashboardShell from "@/components/DashboardShell";
import SectionCard from "@/components/SectionCard";
import FormField, { inputClass } from "@/components/FormField";
import Button from "@/components/Button";
import ProvenanceChip from "@/components/ProvenanceChip";
import { roleLabel } from "@/lib/roles";
import { fetchDateOfBirth } from "@/lib/athlete-dob";
import PhotoUploader from "@/components/PhotoUploader";
import GalleryEditor from "@/components/GalleryEditor";
import { isPhotoPath, photoUrl } from "@/lib/photos";
import { SOCIAL, type SocialKey, cleanHandle, isValidHandle } from "@/lib/social";
import VerificationPanel from "./VerificationPanel";
import OutsideStatsPanel from "./OutsideStatsPanel";

const POSITIONS = ["PG", "SG", "SF", "PF", "C"] as const;
const POSITION_NAMES: Record<string, string> = {
  PG: "Point guard",
  SG: "Shooting guard",
  SF: "Small forward",
  PF: "Power forward",
  C: "Center",
};
const HANDS = ["right", "left", "both"] as const;
const AVAILABILITY = ["not_set", "available", "open_to_offers", "not_available"] as const;

type Athlete = {
  id: string;
  full_name: string;
  playing_position: string | null;
  secondary_position: string | null;
  dominant_hand: string | null;
  height_cm: number | null;
  wingspan_cm: number | null;
  weight_kg: number | null;
  jersey_number: number | null;
  region: string | null;
  former_clubs: string | null;
  leagues: string | null;
  playing_style: string | null;
  international_ready: boolean;
  availability: string;
  bio: string | null;
  public_profile: boolean;
  profile_code: string;
  photo_path: string | null;
  cover_path: string | null;
  instagram: string | null;
  tiktok: string | null;
  youtube: string | null;
  x_handle: string | null;
};

type Achievement = { id: string; title: string; description: string | null; achieved_on: string | null };
type Highlight = { id: string; title: string; url: string };

// Rows in the form. `id` is missing until the row has been saved.
type AchievementRow = { key: string; id?: string; title: string; when: string; description: string };
type HighlightRow = { key: string; id?: string; title: string; url: string };

const COLUMNS =
  "id, full_name, playing_position, secondary_position, dominant_hand, height_cm, wingspan_cm, weight_kg, jersey_number, region, former_clubs, leagues, playing_style, international_ready, availability, bio, public_profile, profile_code, photo_path, cover_path, instagram, tiktok, youtube, x_handle";
const ACHIEVEMENT_COLUMNS = "id, title, description, achieved_on";
const HIGHLIGHT_COLUMNS = "id, title, url";

const emptyForm = {
  fullName: "",
  dob: "",
  region: "",
  jersey: "",
  position: "",
  secondary: "",
  hand: "",
  style: "",
  height: "",
  wingspan: "",
  weight: "",
  formerClubs: "",
  leagues: "",
  international: false,
  availability: "not_set",
  bio: "",
  isPublic: false,
  instagram: "",
  tiktok: "",
  youtube: "",
  xHandle: "",
};
type Form = typeof emptyForm;

const SOCIAL_FIELDS: [SocialKey, "instagram" | "tiktok" | "youtube" | "xHandle"][] = [
  ["instagram", "instagram"],
  ["tiktok", "tiktok"],
  ["youtube", "youtube"],
  ["x_handle", "xHandle"],
];

const numText = (n: number | null) => (n === null ? "" : String(n));

// The date of birth is read separately through athlete_dob(), never selected
function toForm(a: Athlete, dob: string | null): Form {
  return {
    fullName: a.full_name,
    dob: dob ?? "",
    region: a.region ?? "",
    jersey: numText(a.jersey_number),
    position: a.playing_position ?? "",
    secondary: a.secondary_position ?? "",
    hand: a.dominant_hand ?? "",
    style: a.playing_style ?? "",
    height: numText(a.height_cm),
    wingspan: numText(a.wingspan_cm),
    weight: numText(a.weight_kg),
    formerClubs: a.former_clubs ?? "",
    leagues: a.leagues ?? "",
    international: a.international_ready,
    availability: a.availability ?? "not_set",
    bio: a.bio ?? "",
    isPublic: a.public_profile,
    instagram: a.instagram ?? "",
    tiktok: a.tiktok ?? "",
    youtube: a.youtube ?? "",
    xHandle: a.x_handle ?? "",
  };
}

const text = (s: string) => s.trim() || null;
const num = (s: string) => (s.trim() === "" ? null : Number(s));

function toValues(f: Form) {
  return {
    full_name: f.fullName.trim(),
    date_of_birth: f.dob || null,
    region: text(f.region),
    jersey_number: num(f.jersey),
    playing_position: f.position || null,
    secondary_position: f.secondary || null,
    dominant_hand: f.hand || null,
    playing_style: text(f.style),
    height_cm: num(f.height),
    wingspan_cm: num(f.wingspan),
    weight_kg: num(f.weight),
    former_clubs: text(f.formerClubs),
    leagues: text(f.leagues),
    international_ready: f.international,
    availability: f.availability,
    bio: text(f.bio),
    public_profile: f.isPublic,
    // Handles only: a pasted link or a leading @ is stripped
    instagram: text(cleanHandle(f.instagram)),
    tiktok: text(cleanHandle(f.tiktok)),
    youtube: text(cleanHandle(f.youtube)),
    x_handle: text(cleanHandle(f.xHandle)),
  };
}

// ---------- validation ----------

const whole = (label: string, min: number, max: number, unit = "") =>
  z
    .number(`${label} must be a number`)
    .int(`${label} must be a whole number`)
    .min(min, `${label} must be between ${min} and ${max}${unit}`)
    .max(max, `${label} must be between ${min} and ${max}${unit}`)
    .nullable();

const maxText = (label: string, max: number) =>
  z.string().max(max, `${label} can be at most ${max} characters`).nullable();

// Same patterns as the database
const handle = (key: SocialKey) =>
  z
    .string()
    .regex(SOCIAL[key].pattern, `${SOCIAL[key].label} handle can only use ${SOCIAL[key].rule}`)
    .nullable();

const athleteSchema = z
  .object({
    full_name: z
      .string()
      .min(1, "Full name is required")
      .max(100, "Full name can be at most 100 characters"),
    date_of_birth: z.iso
      .date("Date of birth is not a valid date")
      .refine((d) => d <= new Date().toISOString().slice(0, 10), "Date of birth can't be in the future")
      .nullable(),
    region: maxText("Region", 100),
    jersey_number: whole("Jersey number", 0, 99),
    playing_position: z.enum(POSITIONS).nullable(),
    secondary_position: z.enum(POSITIONS).nullable(),
    dominant_hand: z.enum(HANDS).nullable(),
    playing_style: maxText("Playing style", 500),
    height_cm: whole("Height", 100, 260, " cm"),
    wingspan_cm: whole("Wingspan", 100, 300, " cm"),
    weight_kg: whole("Weight", 30, 200, " kg"),
    former_clubs: maxText("Former clubs", 300),
    leagues: maxText("Leagues", 300),
    international_ready: z.boolean(),
    availability: z.enum(AVAILABILITY),
    bio: maxText("About me", 1000),
    public_profile: z.boolean(),
    instagram: handle("instagram"),
    tiktok: handle("tiktok"),
    youtube: handle("youtube"),
    x_handle: handle("x_handle"),
  })
  .refine((v) => !v.secondary_position || v.secondary_position !== v.playing_position, {
    message: "Secondary position must be different from your main position",
    path: ["secondary_position"],
  });

function isHttpsUrl(value: string) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && u.hostname.includes(".");
  } catch {
    return false;
  }
}

const achievementSchema = z.object({
  title: z
    .string()
    .min(1, "Each achievement needs a title")
    .max(120, "Achievement titles can be at most 120 characters"),
  // A year ("2024") or a full date ("2024-05-12"); a year is stored as 1 January of that year.
  achieved_on: z
    .string()
    .regex(/^\d{4}(-\d{2}-\d{2})?$/, "Achievement dates must be a year (2024) or a full date (2024-05-12)")
    .refine((s) => s.length === 4 || !Number.isNaN(Date.parse(s)), "Achievement date is not a real date")
    .transform((s) => (s.length === 4 ? `${s}-01-01` : s))
    .nullable(),
  description: maxText("Achievement descriptions", 300),
});

const highlightSchema = z.object({
  title: z
    .string()
    .min(1, "Each highlight needs a title")
    .max(120, "Highlight titles can be at most 120 characters"),
  url: z
    .string()
    .max(500, "Highlight links can be at most 500 characters")
    .refine(isHttpsUrl, "Highlight links must be full https:// web addresses"),
});

// ---------- small helpers ----------

let rowCounter = 0;
const newKey = () => `new-${++rowCounter}`;

function toAchievementRow(a: Achievement): AchievementRow {
  const when = a.achieved_on ?? "";
  return {
    key: a.id,
    id: a.id,
    title: a.title,
    // Show just the year when only a year was entered
    when: when.endsWith("-01-01") ? when.slice(0, 4) : when,
    description: a.description ?? "",
  };
}

const toHighlightRow = (h: Highlight): HighlightRow => ({ key: h.id, ...h });

function feetInches(cmText: string) {
  const cm = Number(cmText);
  if (!cmText || !Number.isFinite(cm) || cm <= 0) return "";
  const totalInches = Math.round(cm / 2.54);
  return `${cm} cm = ${Math.floor(totalInches / 12)}'${totalInches % 12}"`;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const letters = parts.length === 1 ? parts[0][0] : parts[0][0] + parts[parts.length - 1][0];
  return letters.toUpperCase();
}

// Fields counted by the progress bar
function filledCount(f: Form, hasPhoto: boolean) {
  const checks = [
    hasPhoto ? "yes" : "",
    f.fullName,
    f.dob,
    f.region,
    f.jersey,
    f.position,
    f.secondary,
    f.hand,
    f.style,
    f.height,
    f.wingspan,
    f.weight,
    f.formerClubs,
    f.leagues,
    f.availability !== "not_set" ? "yes" : "",
    f.bio,
  ];
  return { filled: checks.filter((c) => c.trim() !== "").length, total: checks.length };
}

const isFilled = (v: unknown) => v !== null && v !== "" && v !== undefined;

// ---------- page ----------

export default function ProfilePage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [athlete, setAthlete] = useState<Athlete | null>(null);
  const [dobLoaded, setDobLoaded] = useState(true);
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [coverPath, setCoverPath] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(emptyForm);
  const [achievements, setAchievements] = useState<AchievementRow[]>([]);
  const [highlights, setHighlights] = useState<HighlightRow[]>([]);
  const [removedAchievements, setRemovedAchievements] = useState<string[]>([]);
  const [removedHighlights, setRemovedHighlights] = useState<string[]>([]);
  const [qr, setQr] = useState("");
  const [publicUrl, setPublicUrl] = useState("");
  const [copied, setCopied] = useState("");
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function makeQr(a: Athlete) {
    if (!a.public_profile) {
      setQr("");
      return;
    }
    // Use the public site address so phones can open the QR code; localhost only as a fallback.
    const siteUrl = (
      process.env.NEXT_PUBLIC_SITE_URL || window.location.origin
    ).replace(/\/+$/, "");
    const url = `${siteUrl}/p/${a.profile_code}`;
    setPublicUrl(url);
    setQr(await QRCode.toDataURL(url, { width: 240, margin: 2 }));
  }

  async function loadExtras(athleteId: string) {
    const [ach, hl] = await Promise.all([
      supabase
        .from("achievement")
        .select(ACHIEVEMENT_COLUMNS)
        .eq("athlete_id", athleteId)
        .order("achieved_on", { ascending: false }),
      supabase.from("highlight_link").select(HIGHLIGHT_COLUMNS).eq("athlete_id", athleteId),
    ]);
    if (ach.error || hl.error) {
      throw new Error((ach.error ?? hl.error)!.message);
    }
    setAchievements((ach.data as Achievement[]).map(toAchievementRow));
    setHighlights((hl.data as Highlight[]).map(toHighlightRow));
    setRemovedAchievements([]);
    setRemovedHighlights([]);
    return {
      achievements: ach.data as Achievement[],
      highlights: hl.data as Highlight[],
    };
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
      // Only players have a player profile; other roles get a short note instead of the form
      const { data: appUser } = await supabase.from("app_user").select("role").eq("id", user.id).maybeSingle();
      const userRole = (appUser?.role as string | undefined) ?? null;
      setRole(userRole);
      if (userRole !== "player") {
        setLoading(false);
        return;
      }
      const { data, error } = await supabase
        .from("athlete")
        .select(COLUMNS)
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) {
        setMessage({ kind: "error", text: `Could not load your profile: ${error.message}` });
      } else if (data) {
        const a = data as Athlete;
        setAthlete(a);
        setPhotoPath(a.photo_path);
        setCoverPath(a.cover_path);
        let dob: string | null = null;
        try {
          dob = await fetchDateOfBirth(supabase, a.id);
        } catch (err) {
          // Saving will leave the stored date of birth untouched, rather than clearing it
          setDobLoaded(false);
          setMessage({ kind: "error", text: `Could not load your date of birth: ${(err as Error).message}` });
        }
        setForm(toForm(a, dob));
        await makeQr(a);
        try {
          await loadExtras(a.id);
        } catch (err) {
          setMessage({ kind: "error", text: `Could not load achievements or highlights: ${(err as Error).message}` });
        }
      }
      setLoading(false);
    })();
  }, []);

  // Record "player_provided" for every filled athlete field that has no provenance row yet.
  // Only ever writes player_provided: team_verified and game_derived come from teams and games.
  // Achievements carry their own provenance column and highlights have none, so only athlete rows go here.
  async function addMissingProvenance(athleteId: string, values: Record<string, unknown>) {
    if (!userId) return;
    const { data: existing, error } = await supabase
      .from("field_provenance")
      .select("field_name")
      .eq("table_name", "athlete")
      .eq("record_id", athleteId);
    if (error) throw new Error(error.message);

    const have = new Set(existing.map((p) => p.field_name));
    const rows = Object.entries(values)
      .filter(([field, v]) => isFilled(v) && !have.has(field))
      .map(([field]) => ({
        table_name: "athlete",
        record_id: athleteId,
        field_name: field,
        provenance: "player_provided",
        set_by: userId,
      }));
    if (rows.length === 0) return;
    const { error: insertError } = await supabase.from("field_provenance").insert(rows);
    if (insertError) throw new Error(insertError.message);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    setMessage(null);

    // 1. Validate everything before writing anything
    const parsed = athleteSchema.safeParse(toValues(form));
    if (!parsed.success) {
      setMessage({ kind: "error", text: parsed.error.issues[0].message });
      return;
    }
    // If the date of birth could not be loaded, leave the stored one as it is instead of overwriting it
    const { date_of_birth, ...rest } = parsed.data;
    const values = dobLoaded ? { ...rest, date_of_birth } : rest;

    const achievementInput = achievements.filter((r) => r.title.trim() || r.when.trim() || r.description.trim());
    const parsedAchievements = [];
    for (const r of achievementInput) {
      const p = achievementSchema.safeParse({
        title: r.title.trim(),
        achieved_on: text(r.when),
        description: text(r.description),
      });
      if (!p.success) {
        setMessage({ kind: "error", text: p.error.issues[0].message });
        return;
      }
      parsedAchievements.push({ id: r.id, ...p.data });
    }

    const highlightInput = highlights.filter((r) => r.title.trim() || r.url.trim());
    const parsedHighlights = [];
    for (const r of highlightInput) {
      const p = highlightSchema.safeParse({ title: r.title.trim(), url: r.url.trim() });
      if (!p.success) {
        setMessage({ kind: "error", text: p.error.issues[0].message });
        return;
      }
      parsedHighlights.push({ id: r.id, ...p.data });
    }

    setSaving(true);
    try {
      // 2. Save the athlete row (update if it exists, insert on first save)
      let saved: Athlete;
      if (athlete) {
        const { data, error } = await supabase
          .from("athlete")
          .update(values)
          .eq("id", athlete.id)
          .select(COLUMNS)
          .single();
        if (error) throw new Error(error.message);
        saved = data as Athlete;
      } else {
        const { data, error } = await supabase
          .from("athlete")
          .insert({ ...values, user_id: userId, created_by: userId })
          .select(COLUMNS)
          .single();
        if (error) throw new Error(error.message);
        saved = data as Athlete;
      }
      setAthlete(saved);
      await makeQr(saved);

      // 3. Achievements and highlights: delete removed rows, update kept rows, insert new rows
      const jobs: PromiseLike<{ error: { message: string } | null }>[] = [];
      if (removedAchievements.length) {
        jobs.push(supabase.from("achievement").delete().in("id", removedAchievements));
      }
      if (removedHighlights.length) {
        jobs.push(supabase.from("highlight_link").delete().in("id", removedHighlights));
      }
      const newAchievements = [];
      for (const { id, ...rest } of parsedAchievements) {
        if (id) jobs.push(supabase.from("achievement").update(rest).eq("id", id));
        else newAchievements.push({ ...rest, athlete_id: saved.id });
      }
      const newHighlights = [];
      for (const { id, ...rest } of parsedHighlights) {
        if (id) jobs.push(supabase.from("highlight_link").update(rest).eq("id", id));
        else newHighlights.push({ ...rest, athlete_id: saved.id });
      }
      if (newAchievements.length) jobs.push(supabase.from("achievement").insert(newAchievements));
      if (newHighlights.length) jobs.push(supabase.from("highlight_link").insert(newHighlights));

      for (const result of await Promise.all(jobs)) {
        if (result.error) throw new Error(`Your profile was saved, but achievements or highlights were not: ${result.error.message}`);
      }

      // 4. Reload rows so new ones get their ids, then label every newly filled athlete field
      await loadExtras(saved.id);
      await addMissingProvenance(saved.id, {
        ...values,
        // A visibility setting is not a fact about the player, so it gets no label
        public_profile: null,
        availability: values.availability === "not_set" ? null : values.availability,
        international_ready: values.international_ready || null,
        // Social handles are links, not facts to verify, so they get no label
        instagram: null,
        tiktok: null,
        youtube: null,
        x_handle: null,
      });

      setMessage({ kind: "success", text: "Saved." });
    } catch (err) {
      setMessage({ kind: "error", text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied("Link copied.");
    } catch {
      setCopied(`Could not copy. Your link is ${publicUrl}`);
    }
  }

  function downloadQr() {
    const a = document.createElement("a");
    a.href = qr;
    a.download = "basketid-qr.png";
    a.click();
  }

  if (loading) {
    return (
      <DashboardShell>
        <p className="text-steel">Loading…</p>
      </DashboardShell>
    );
  }

  if (!userId) {
    return (
      <DashboardShell>
        <SectionCard title="Sign in first">
          <p className="mb-4 text-steel">You need an account to build your player profile.</p>
          <Button href="/auth">Sign in</Button>
        </SectionCard>
      </DashboardShell>
    );
  }

  if (role !== "player") {
    return (
      <DashboardShell>
        <SectionCard title="Not a player account">
          <p className="mb-4">
            Player profiles are for players. Your role is {role ? roleLabel(role) : "not set"}.
          </p>
          <Button href="/auth" variant="secondary">
            Back to my account
          </Button>
        </SectionCard>
      </DashboardShell>
    );
  }

  const { filled, total } = filledCount(form, isPhotoPath(photoPath));
  const previewPhoto = photoUrl(photoPath);
  const percent = Math.round((filled / total) * 100);

  return (
    <DashboardShell>
      {/* 1. Live preview */}
      <section
        aria-label="Preview of your profile card"
        className="relative overflow-hidden rounded-2xl border border-line bg-surface p-4"
      >
        {form.jersey && (
          <span
            aria-hidden
            className="pointer-events-none absolute -top-2 right-2 font-display text-[88px] font-extrabold leading-none text-transparent [-webkit-text-stroke:2px_var(--color-ball)] opacity-60"
          >
            {form.jersey}
          </span>
        )}
        <div className="relative flex items-center gap-4">
          <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-[3px] border-ball bg-raised font-display text-2xl font-extrabold">
            {previewPhoto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previewPhoto} alt="" width={64} height={64} className="size-full object-cover" />
            ) : (
              initials(form.fullName)
            )}
          </span>
          <div className="min-w-0">
            <p className="font-display text-[28px] font-extrabold uppercase leading-tight break-words">
              {form.fullName.trim() || "Your name"}
            </p>
            <p className="text-steel">
              {form.position ? `${POSITION_NAMES[form.position]} (${form.position})` : "Position not set"}
              {form.jersey && ` · #${form.jersey}`}
            </p>
          </div>
        </div>
      </section>

      {/* 2. Progress */}
      <SectionCard title="Profile progress">
        <p className="mb-2 flex justify-between text-sm">
          <span>
            {filled} of {total} fields filled
          </span>
          <span className="font-semibold">{percent}%</span>
        </p>
        <div
          role="progressbar"
          aria-label="Profile completed"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-3 overflow-hidden rounded-full bg-raised"
        >
          <div className="h-full rounded-full bg-ball transition-[width]" style={{ width: `${percent}%` }} />
        </div>
      </SectionCard>

      {/* Photos: saved straight away, separate from the Save button */}
      <SectionCard title="Photos">
        {athlete ? (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">Profile photo</h3>
              <PhotoUploader
                athleteId={athlete.id}
                photoPath={photoPath}
                name={form.fullName}
                onChange={setPhotoPath}
              />
            </div>
            <div className="flex flex-col gap-2 border-t border-line pt-4">
              <h3 className="text-sm font-semibold">Cover picture</h3>
              <p className="text-sm text-steel">Shown behind your name at the top of your public profile and Player Card.</p>
              <PhotoUploader
                variant="cover"
                athleteId={athlete.id}
                photoPath={coverPath}
                name={form.fullName}
                onChange={setCoverPath}
              />
            </div>
            <div className="flex flex-col gap-2 border-t border-line pt-4">
              <h3 className="text-sm font-semibold">Gallery</h3>
              <GalleryEditor athleteId={athlete.id} name={form.fullName} />
            </div>
          </div>
        ) : (
          <p className="text-steel">Create your profile first (press Create profile below), then you can add photos.</p>
        )}
      </SectionCard>

      <form onSubmit={handleSave} className="flex flex-col gap-4">
        {/* 3. Identity */}
        <SectionCard title="Identity">
          <div className="flex flex-col gap-4">
            <FormField
              label="Full name"
              autoComplete="name"
              maxLength={100}
              value={form.fullName}
              onChange={(e) => set("fullName", e.target.value)}
              required
            />
            <FormField
              label="Date of birth"
              type="date"
              hint="Private. Scouts only see your age group."
              value={form.dob}
              onChange={(e) => set("dob", e.target.value)}
            />
            <FormField
              label="Region"
              maxLength={100}
              value={form.region}
              onChange={(e) => set("region", e.target.value)}
            />
            <FormField
              label="Jersey number"
              type="number"
              inputMode="numeric"
              min={0}
              max={99}
              hint="0 to 99"
              value={form.jersey}
              onChange={(e) => set("jersey", e.target.value)}
            />
          </div>
        </SectionCard>

        {/* 4. Playing */}
        <SectionCard title="Playing">
          <div className="flex flex-col gap-6">
            <Chips
              legend="Main position"
              value={form.position}
              onChange={(v) => {
                set("position", v);
                if (v && v === form.secondary) set("secondary", "");
              }}
            />
            <Chips
              legend="Second position"
              value={form.secondary}
              disabledValue={form.position}
              onChange={(v) => set("secondary", v)}
            />
            <RadioCards
              legend="Dominant hand"
              name="hand"
              value={form.hand}
              onChange={(v) => set("hand", v)}
              options={[
                { value: "right", label: "Right" },
                { value: "left", label: "Left" },
                { value: "both", label: "Both" },
              ]}
              columns={3}
            />
            <TextArea
              label="Playing style"
              hint="For example: fast break finisher, strong on defence."
              max={500}
              rows={3}
              value={form.style}
              onChange={(v) => set("style", v)}
            />
          </div>
        </SectionCard>

        {/* 5. Physical */}
        <SectionCard title="Physical">
          <div className="flex flex-col gap-4">
            <FormField
              label="Height (cm)"
              type="number"
              inputMode="numeric"
              min={100}
              max={260}
              hint={feetInches(form.height) || "100 to 260 cm"}
              value={form.height}
              onChange={(e) => set("height", e.target.value)}
            />
            <FormField
              label="Wingspan (cm)"
              type="number"
              inputMode="numeric"
              min={100}
              max={300}
              hint={feetInches(form.wingspan) || "Fingertip to fingertip, arms out. 100 to 300 cm"}
              value={form.wingspan}
              onChange={(e) => set("wingspan", e.target.value)}
            />
            <FormField
              label="Weight (kg)"
              type="number"
              inputMode="numeric"
              min={30}
              max={200}
              hint="30 to 200 kg"
              value={form.weight}
              onChange={(e) => set("weight", e.target.value)}
            />
          </div>
        </SectionCard>

        {/* 6. Career */}
        <SectionCard title="Career">
          <div className="flex flex-col gap-4">
            <FormField
              label="Former clubs"
              hint="Separate clubs with commas."
              maxLength={300}
              value={form.formerClubs}
              onChange={(e) => set("formerClubs", e.target.value)}
            />
            <FormField
              label="Leagues played"
              hint="Separate leagues with commas."
              maxLength={300}
              value={form.leagues}
              onChange={(e) => set("leagues", e.target.value)}
            />
            <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-line bg-raised px-4 py-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-circuit">
              <input
                type="checkbox"
                checked={form.international}
                onChange={(e) => set("international", e.target.checked)}
                className="size-6 shrink-0 accent-ball"
              />
              <span>I hold a valid passport and can play internationally</span>
            </label>
          </div>
        </SectionCard>

        {/* 7. Availability */}
        <SectionCard title="Availability">
          <RadioCards
            legend="Are you looking for a team?"
            name="availability"
            value={form.availability}
            onChange={(v) => set("availability", v)}
            options={[
              { value: "available", label: "Available", description: "Ready to join a team now." },
              { value: "open_to_offers", label: "Open to offers", description: "Happy where I am, but will listen." },
              { value: "not_available", label: "Not available", description: "Not looking right now." },
            ]}
          />
        </SectionCard>

        {/* 8. About */}
        <SectionCard title="About me">
          <TextArea
            label="About me"
            max={1000}
            rows={5}
            value={form.bio}
            onChange={(v) => set("bio", v)}
          />
        </SectionCard>

        {/* Social media */}
        <SectionCard title="Social media">
          <p className="mb-4 text-sm text-steel">
            Your handle only, without the @. You can also paste a link to your profile and we&apos;ll keep just the
            handle.
          </p>
          <div className="flex flex-col gap-4">
            {SOCIAL_FIELDS.map(([key, formKey]) => {
              const cleaned = cleanHandle(form[formKey]);
              const invalid = cleaned !== "" && !isValidHandle(key, cleaned);
              return (
                <FormField
                  key={key}
                  label={SOCIAL[key].label}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={200}
                  aria-invalid={invalid}
                  className={invalid ? "border-bad-line" : ""}
                  hint={invalid ? `Error: only ${SOCIAL[key].rule}.` : `Only ${SOCIAL[key].rule}.`}
                  value={form[formKey]}
                  onChange={(e) => set(formKey, e.target.value)}
                  onBlur={() => set(formKey, cleaned)}
                />
              );
            })}
          </div>
        </SectionCard>

        {/* 9. Achievements */}
        <SectionCard title="Achievements">
          <div className="flex flex-col gap-4">
            {achievements.length === 0 && <p className="text-steel">No achievements yet.</p>}
            {achievements.map((row, i) => (
              <fieldset key={row.key} className="flex flex-col gap-3 rounded-xl border border-line bg-raised p-4">
                <legend className="px-1 text-sm font-semibold">Achievement {i + 1}</legend>
                <FormField
                  label="Title"
                  maxLength={120}
                  value={row.title}
                  onChange={(e) => updateRow(setAchievements, row.key, { title: e.target.value })}
                />
                <FormField
                  label="Year or date"
                  placeholder="2024 or 2024-05-12"
                  inputMode="numeric"
                  maxLength={10}
                  value={row.when}
                  onChange={(e) => updateRow(setAchievements, row.key, { when: e.target.value })}
                />
                <FormField
                  label="Short description"
                  maxLength={300}
                  value={row.description}
                  onChange={(e) => updateRow(setAchievements, row.key, { description: e.target.value })}
                />
                <Button
                  variant="secondary"
                  onClick={() => {
                    if (row.id) setRemovedAchievements((ids) => [...ids, row.id!]);
                    setAchievements((rows) => rows.filter((r) => r.key !== row.key));
                  }}
                >
                  Remove achievement {i + 1}
                </Button>
              </fieldset>
            ))}
            {achievements.length < 20 && (
              <Button
                variant="secondary"
                onClick={() =>
                  setAchievements((rows) => [...rows, { key: newKey(), title: "", when: "", description: "" }])
                }
              >
                + Add achievement
              </Button>
            )}
          </div>
        </SectionCard>

        {/* 10. Highlights */}
        <SectionCard title="Highlights">
          <div className="flex flex-col gap-4">
            {highlights.length === 0 && <p className="text-steel">No highlight links yet.</p>}
            {highlights.map((row, i) => {
              const badUrl = row.url.trim() !== "" && !isHttpsUrl(row.url.trim());
              return (
                <fieldset key={row.key} className="flex flex-col gap-3 rounded-xl border border-line bg-raised p-4">
                  <legend className="px-1 text-sm font-semibold">Highlight {i + 1}</legend>
                  <FormField
                    label="Title"
                    maxLength={120}
                    value={row.title}
                    onChange={(e) => updateRow(setHighlights, row.key, { title: e.target.value })}
                  />
                  <FormField
                    label="Link"
                    type="url"
                    inputMode="url"
                    placeholder="https://"
                    maxLength={500}
                    hint={badUrl ? "Error: the link must start with https://" : "Only https:// links are accepted."}
                    aria-invalid={badUrl}
                    className={badUrl ? "border-bad-line" : ""}
                    value={row.url}
                    onChange={(e) => updateRow(setHighlights, row.key, { url: e.target.value })}
                  />
                  <Button
                    variant="secondary"
                    onClick={() => {
                      if (row.id) setRemovedHighlights((ids) => [...ids, row.id!]);
                      setHighlights((rows) => rows.filter((r) => r.key !== row.key));
                    }}
                  >
                    Remove highlight {i + 1}
                  </Button>
                </fieldset>
              );
            })}
            {highlights.length < 10 && (
              <Button
                variant="secondary"
                onClick={() => setHighlights((rows) => [...rows, { key: newKey(), title: "", url: "" }])}
              >
                + Add highlight link
              </Button>
            )}
          </div>
        </SectionCard>

        {/* 11. Visibility */}
        <SectionCard id="visibility" title="Visibility">
          <label className="flex cursor-pointer items-start gap-4">
            <input
              type="checkbox"
              role="switch"
              checked={form.isPublic}
              onChange={(e) => set("isPublic", e.target.checked)}
              className="peer sr-only"
            />
            <span
              aria-hidden
              className="relative mt-0.5 inline-flex h-8 w-14 shrink-0 items-center rounded-full border border-outline bg-court transition-colors peer-checked:border-ball peer-checked:bg-ball peer-focus-visible:ring-2 peer-focus-visible:ring-circuit peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-surface [&>span]:translate-x-1 peer-checked:[&>span]:translate-x-7 peer-checked:[&>span]:bg-court"
            >
              <span className="size-6 rounded-full bg-steel transition-transform" />
            </span>
            <span className="flex flex-col gap-1">
              <span className="font-semibold">{form.isPublic ? "Public" : "Private"}</span>
              <span className="text-sm text-steel">
                I agree to make my profile public so scouts can see my name, positions, height,
                wingspan, weight, playing hand, region, clubs, leagues, availability,
                achievements, highlights, playing style and about text. We never show my date
                of birth, phone or address; scouts only see my age group. You can turn this off
                at any time.
              </span>
            </span>
          </label>
        </SectionCard>

        {/* 12. Sticky save bar */}
        <div className="sticky bottom-0 z-10 -mx-4 flex flex-col gap-2 border-t border-line bg-court/95 px-4 py-3 backdrop-blur">
          {message && <Message kind={message.kind} text={message.text} />}
          <Button type="submit" disabled={saving} className="w-full">
            {saving ? "Saving…" : athlete ? "Save changes" : "Create profile"}
          </Button>
        </div>
      </form>

      {/* 13. Outside-league stats and technical evaluation (fix 14; saved on their own, not with the form) */}
      {athlete && <OutsideStatsPanel athleteId={athlete.id} />}

      {/* 14. PDF, profile type and verification requests (saved on their own, not with the form) */}
      {athlete && <VerificationPanel athleteId={athlete.id} />}

      {/* 15. Public page */}
      {athlete?.public_profile && qr && (
        <SectionCard id="public-page" title="My public page">
          <div className="flex flex-col items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qr}
              alt="QR code that opens my public profile"
              width={240}
              height={240}
              className="rounded-xl bg-white"
            />
            <p className="break-all text-center text-sm text-steel">{publicUrl}</p>
            <div className="flex w-full flex-col gap-3">
              <Button href={`/p/${athlete.profile_code}`}>Open my public profile</Button>
              <Button variant="secondary" onClick={copyLink}>
                Copy link
              </Button>
              <Button variant="secondary" onClick={downloadQr}>
                Download QR code (PNG)
              </Button>
              <Button variant="secondary" href={`/p/${athlete.profile_code}/card`}>
                Download Player Card
              </Button>
            </div>
            {copied && (
              <p role="status" className="text-sm text-steel">
                {copied}
              </p>
            )}
            <p className="flex flex-wrap items-center gap-2 text-sm text-steel">
              Everything you enter here shows as <ProvenanceChip kind="player_provided" /> until your
              team, or a coach you choose, verifies it.
            </p>
          </div>
        </SectionCard>
      )}
    </DashboardShell>
  );
}

function updateRow<T extends { key: string }>(
  setRows: React.Dispatch<React.SetStateAction<T[]>>,
  key: string,
  patch: Partial<T>
) {
  setRows((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
}

// ---------- small form pieces used only on this page ----------

function Message({ kind, text }: { kind: "success" | "error"; text: string }) {
  const isError = kind === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      className={`rounded-xl border bg-surface px-4 py-3 text-sm ${
        isError ? "border-bad-line text-bad" : "border-ok-line text-ok"
      }`}
    >
      {isError ? (
        <>
          <span className="font-semibold">Error: </span>
          {text}
        </>
      ) : (
        <span className="font-semibold">{text}</span>
      )}
    </div>
  );
}

function TextArea({
  label,
  hint,
  max,
  rows,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  max: number;
  rows: number;
  value: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        maxLength={max}
        aria-describedby={`${id}-count`}
        className={inputClass}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <p id={`${id}-count`} className="flex justify-between gap-4 text-sm text-steel">
        <span>{hint}</span>
        <span className="shrink-0">
          {value.length} / {max}
        </span>
      </p>
    </div>
  );
}

function Chips({
  legend,
  value,
  disabledValue,
  onChange,
}: {
  legend: string;
  value: string;
  disabledValue?: string;
  onChange: (v: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      <div className="grid grid-cols-5 gap-2">
        {POSITIONS.map((p) => {
          const active = value === p;
          const disabled = disabledValue === p;
          return (
            <button
              key={p}
              type="button"
              aria-pressed={active}
              aria-label={`${POSITION_NAMES[p]} (${p})`}
              disabled={disabled}
              // Tapping the selected chip again clears it
              onClick={() => onChange(active ? "" : p)}
              className={`min-h-12 rounded-xl border-2 font-display text-lg font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit disabled:cursor-not-allowed disabled:opacity-40 ${
                active ? "border-ball bg-raised text-chalk" : "border-line bg-court text-steel"
              }`}
            >
              {p}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function RadioCards({
  legend,
  name,
  value,
  options,
  columns = 1,
  onChange,
}: {
  legend: string;
  name: string;
  value: string;
  options: { value: string; label: string; description?: string }[];
  columns?: 1 | 3;
  onChange: (v: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      <div className={`grid gap-2 ${columns === 3 ? "grid-cols-3" : "grid-cols-1"}`}>
        {options.map((o) => (
          <label
            key={o.value}
            className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border-2 p-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-circuit ${
              value === o.value ? "border-ball bg-raised" : "border-line bg-court"
            }`}
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={(e) => onChange(e.target.value)}
              className="mt-0.5 size-5 shrink-0 accent-ball"
            />
            <span className="flex min-w-0 flex-col gap-1">
              <span className="font-semibold">{o.label}</span>
              {o.description && <span className="text-sm text-steel">{o.description}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
