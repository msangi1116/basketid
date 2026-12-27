"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase-browser";
import { useAccount } from "@/components/AccountNav";
import Button from "@/components/Button";
import FormField, { inputClass } from "@/components/FormField";
import SectionCard from "@/components/SectionCard";
import SelectField from "@/components/SelectField";
import StatusMessage, { type Msg } from "@/components/StatusMessage";
import { useLang, useT } from "@/components/T";
import {
  authorLabel,
  BOARD_KINDS,
  formatBoardDate,
  KIND_LABELS,
  makePostSchema,
  type BoardKindName,
  type MyPost,
  type QueuePost,
} from "@/lib/board";

type Live = { id: string; kind: BoardKindName; title: string; pinned: boolean; published_at: string | null; status: string };

type Form = {
  kind: BoardKindName;
  title: string;
  body: string;
  source_name: string;
  location: string;
  deadline: string;
  link_url: string;
};
const EMPTY: Form = { kind: "news", title: "", body: "", source_name: "", location: "", deadline: "", link_url: "" };

const STATUS_TEXT: Record<string, [string, string]> = {
  pending: ["Waiting for review", "Inasubiri ukaguzi"],
  published: ["Published", "Imechapishwa"],
  rejected: ["Not accepted", "Haikukubaliwa"],
  removed: ["Removed", "Imeondolewa"],
};

export default function ManageBoard() {
  const t = useT();
  const lang = useLang();
  const { loading, signedIn, role } = useAccount();
  const isAdmin = role === "league_admin";
  const canPost = isAdmin || role === "team_manager";

  const [form, setForm] = useState<Form>(EMPTY);
  const [editing, setEditing] = useState<{ id: string; status: string } | null>(null);
  const [publishNow, setPublishNow] = useState(true);
  const [pin, setPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [mine, setMine] = useState<MyPost[]>([]);
  const [queue, setQueue] = useState<QueuePost[]>([]);
  const [live, setLive] = useState<Live[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const reload = useCallback(async () => {
    if (!canPost) return;
    const [m, q, l] = await Promise.all([
      supabase.rpc("my_board_posts"),
      isAdmin ? supabase.rpc("board_review_queue") : Promise.resolve({ data: [] }),
      isAdmin
        ? supabase
            .from("board_post")
            .select("id, kind, title, pinned, published_at, status")
            .eq("status", "published")
            .order("published_at", { ascending: false })
            .limit(50)
        : Promise.resolve({ data: [] }),
    ]);
    setMine((m.data ?? []) as MyPost[]);
    setQueue((q.data ?? []) as QueuePost[]);
    setLive((l.data ?? []) as Live[]);
  }, [canPost, isAdmin]);

  useEffect(() => {
    // The lists are read from the database once we know who the person is
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const parsed = makePostSchema(t).safeParse(form);
    if (!parsed.success) {
      setMsg({ kind: "warning", text: parsed.error.issues[0].message });
      return;
    }
    setBusy(true);
    // The database rules decide the rest: a manager's post is always held for review
    const { error } = editing
      ? await supabase.from("board_post").update(parsed.data).eq("id", editing.id)
      : await supabase
          .from("board_post")
          .insert({ ...parsed.data, status: isAdmin && publishNow ? "published" : "pending", pinned: isAdmin && pin });
    setBusy(false);
    if (error) {
      setMsg({ kind: "error", text: error.message });
      return;
    }
    setMsg({
      kind: "success",
      text: editing
        ? isAdmin && editing.status === "published"
          ? t("Changes saved.", "Mabadiliko yamehifadhiwa.")
          : t("Saved. It is waiting for review again.", "Imehifadhiwa. Inasubiri ukaguzi tena.")
        : isAdmin && publishNow
          ? t("Published. It is on the board now.", "Imechapishwa. Ipo kwenye ubao sasa.")
          : t("Sent. A league administrator will check it before it goes live.", "Imetumwa. Msimamizi wa ligi ataikagua kabla ya kuchapishwa."),
    });
    setForm(EMPTY);
    setEditing(null);
    setPin(false);
    await reload();
  }

  async function act(fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string) {
    setMsg(null);
    const { error } = await fn();
    setConfirmId(null);
    if (error) setMsg({ kind: "error", text: error.message });
    else {
      setMsg({ kind: "success", text: ok });
      await reload();
    }
  }

  const startEdit = (p: { id: string; kind: BoardKindName; title: string; body: string; source_name: string | null; location: string | null; deadline: string | null; link_url: string | null; status: string }) => {
    setEditing({ id: p.id, status: p.status });
    setForm({
      kind: p.kind,
      title: p.title,
      body: p.body,
      source_name: p.source_name ?? "",
      location: p.location ?? "",
      deadline: p.deadline ?? "",
      link_url: p.link_url ?? "",
    });
    setMsg(null);
    document.getElementById("new")?.scrollIntoView({ behavior: "smooth" });
  };

  if (loading) return <p className="text-steel">{t("Loading…", "Inapakia…")}</p>;
  if (!signedIn)
    return (
      <SectionCard title={t("Sign in to post", "Ingia ili kuchapisha")}>
        <p className="mb-4 text-steel">{t("Team managers and league administrators can post to the board.", "Mameneja wa timu na wasimamizi wa ligi wanaweza kuchapisha kwenye ubao.")}</p>
        <Button href="/auth">{t("Sign in", "Ingia")}</Button>
      </SectionCard>
    );
  if (!canPost)
    return (
      <SectionCard title={t("Reading only", "Kusoma tu")}>
        <p className="mb-4 text-steel">
          {t(
            "Only team managers and league administrators can post. As a player you can read everything on the board. Scouts and organisations can ask a league administrator to post an opportunity for them.",
            "Mameneja wa timu na wasimamizi wa ligi pekee ndio wanaweza kuchapisha. Kama mchezaji unaweza kusoma kila kitu kwenye ubao. Skauti na mashirika wanaweza kumwomba msimamizi wa ligi achapishe fursa kwa niaba yao.",
          )}
        </p>
        <Button href="/board">{t("Open the board", "Fungua ubao")}</Button>
      </SectionCard>
    );

  const kindOptions = BOARD_KINDS.map((k) => ({ value: k, label: `${t(KIND_LABELS[k].en, KIND_LABELS[k].sw)} - ${t(KIND_LABELS[k].hint[0], KIND_LABELS[k].hint[1])}` }));

  return (
    <>
      {msg && <StatusMessage msg={msg} />}

      <SectionCard id="new" title={editing ? t("Edit post", "Hariri chapisho") : t("New post", "Chapisho jipya")}>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          {!isAdmin && (
            <p className="rounded-xl border border-line bg-court px-4 py-3 text-sm text-steel">
              {t(
                "A league administrator reads every post before it appears on the board. You can have up to 5 posts waiting at once.",
                "Msimamizi wa ligi husoma kila chapisho kabla ya kuonekana kwenye ubao. Unaweza kuwa na machapisho hadi 5 yanayosubiri kwa wakati mmoja.",
              )}
            </p>
          )}
          <SelectField label={t("What are you posting?", "Unachapisha nini?")} options={kindOptions} value={form.kind} onChange={(v) => set("kind", v as BoardKindName)} />
          <FormField label={t("Title", "Kichwa")} value={form.title} maxLength={120} onChange={(e) => set("title", e.target.value)} required />
          <div className="flex flex-col gap-2">
            <label htmlFor="board-body" className="text-sm font-semibold">
              {t("Details", "Maelezo")}
            </label>
            <textarea
              id="board-body"
              rows={6}
              maxLength={4000}
              value={form.body}
              onChange={(e) => set("body", e.target.value)}
              className={inputClass}
              aria-describedby="board-body-hint"
              required
            />
            <p id="board-body-hint" className="text-sm text-steel">
              {t(`${form.body.length} of 4000 characters. Plain text only.`, `Herufi ${form.body.length} kati ya 4000. Maandishi matupu tu.`)}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label={form.kind === "opportunity" ? t("Organisation (optional)", "Shirika (si lazima)") : t("From (optional)", "Kutoka (si lazima)")}
              value={form.source_name}
              maxLength={120}
              onChange={(e) => set("source_name", e.target.value)}
              hint={isAdmin ? t("For a scout or club you post for, write their name here.", "Kwa skauti au klabu unayochapishia, andika jina lao hapa.") : undefined}
            />
            <FormField label={t("Place (optional)", "Mahali (si lazima)")} value={form.location} maxLength={120} onChange={(e) => set("location", e.target.value)} />
            <FormField label={t("Closing date (optional)", "Tarehe ya kufunga (si lazima)")} type="date" value={form.deadline} onChange={(e) => set("deadline", e.target.value)} />
            <FormField
              label={t("Link (optional)", "Kiungo (si lazima)")}
              type="url"
              inputMode="url"
              placeholder="https://"
              value={form.link_url}
              maxLength={300}
              onChange={(e) => set("link_url", e.target.value)}
              hint={t("Must start with https://", "Lazima kianze na https://")}
            />
          </div>

          {isAdmin && !editing && (
            <fieldset className="flex flex-col gap-2 rounded-xl border border-line p-4">
              <legend className="px-1 text-sm font-semibold">{t("As administrator", "Kama msimamizi")}</legend>
              <label className="flex min-h-12 items-center gap-3 text-sm">
                <input type="checkbox" className="size-5 accent-[var(--color-ball)]" checked={publishNow} onChange={(e) => setPublishNow(e.target.checked)} />
                {t("Publish now (otherwise keep it as a draft in the queue)", "Chapisha sasa (vinginevyo iache kwenye foleni kama rasimu)")}
              </label>
              <label className="flex min-h-12 items-center gap-3 text-sm">
                <input type="checkbox" className="size-5 accent-[var(--color-ball)]" checked={pin} onChange={(e) => setPin(e.target.checked)} />
                {t("Pin to the top of the board", "Bandika juu ya ubao")}
              </label>
            </fieldset>
          )}

          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={busy}>
              {busy ? t("Saving…", "Inahifadhi…") : editing ? t("Save changes", "Hifadhi mabadiliko") : isAdmin && publishNow ? t("Publish", "Chapisha") : t("Send for review", "Tuma kukaguliwa")}
            </Button>
            {editing && (
              <Button
                variant="secondary"
                onClick={() => {
                  setEditing(null);
                  setForm(EMPTY);
                }}
              >
                {t("Cancel", "Ghairi")}
              </Button>
            )}
          </div>
        </form>
      </SectionCard>

      {isAdmin && (
        <SectionCard id="review" title={`${t("Waiting for review", "Inasubiri ukaguzi")} (${queue.length})`}>
          {queue.length === 0 ? (
            <p className="text-steel">{t("Nothing is waiting. Well done.", "Hakuna kinachosubiri. Hongera.")}</p>
          ) : (
            <ul className="flex flex-col gap-4">
              {queue.map((p) => (
                <li key={p.id} className="flex flex-col gap-3 rounded-xl border border-line bg-court p-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-circuit-soft">
                    <span>{t(KIND_LABELS[p.kind].en, KIND_LABELS[p.kind].sw)}</span>
                    <span className="text-steel">
                      · {p.author_name ?? t("Unknown", "Haijulikani")} ({t(...authorLabel(p.author_role))}) · {formatBoardDate(p.created_at, lang)}
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-extrabold uppercase break-words">{p.title}</h3>
                  <p className="whitespace-pre-line break-words text-sm text-steel">{p.body}</p>
                  <p className="text-sm text-steel">
                    {[p.source_name, p.location, p.deadline && `${t("Closes", "Inafungwa")} ${formatBoardDate(p.deadline, lang)}`].filter(Boolean).join(" · ")}
                  </p>
                  {p.link_url && (
                    <p className="break-all text-sm">
                      {t("Link:", "Kiungo:")}{" "}
                      <a href={p.link_url} target="_blank" rel="noopener noreferrer nofollow ugc" className="text-circuit-soft underline">
                        {p.link_url}
                      </a>{" "}
                      <span className="text-steel">{t("(check it before you approve)", "(kiangalie kabla ya kukubali)")}</span>
                    </p>
                  )}
                  <div className="flex flex-col gap-2">
                    <label htmlFor={`note-${p.id}`} className="text-sm font-semibold">
                      {t("Reason if you do not accept it (optional)", "Sababu ukikataa (si lazima)")}
                    </label>
                    <input id={`note-${p.id}`} className={inputClass} maxLength={300} value={notes[p.id] ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [p.id]: e.target.value }))} />
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Button size="sm" onClick={() => act(() => supabase.from("board_post").update({ status: "published" }).eq("id", p.id), t("Published.", "Imechapishwa."))}>
                      {t("Approve", "Kubali")}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => act(() => supabase.from("board_post").update({ status: "published", pinned: true }).eq("id", p.id), t("Published and pinned.", "Imechapishwa na kubandikwa."))}>
                      {t("Approve and pin", "Kubali na kubandika")}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => act(() => supabase.from("board_post").update({ status: "rejected", review_note: (notes[p.id] ?? "").trim() || null }).eq("id", p.id), t("Not accepted. The author can see it.", "Haikukubaliwa. Mwandishi anaweza kuona."))}>
                      {t("Do not accept", "Kataa")}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      )}

      {isAdmin && (
        <SectionCard id="live" title={`${t("Live on the board", "Zilizo kwenye ubao")} (${live.length})`}>
          {live.length === 0 ? (
            <p className="text-steel">{t("No live posts yet.", "Hakuna machapisho hai bado.")}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {live.map((p) => (
                <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="break-words font-semibold">
                      {p.pinned && <span aria-hidden>📌 </span>}
                      {p.title}
                    </p>
                    <p className="text-sm text-steel">
                      {t(KIND_LABELS[p.kind].en, KIND_LABELS[p.kind].sw)} · {formatBoardDate(p.published_at, lang)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={() => act(() => supabase.from("board_post").update({ pinned: !p.pinned }).eq("id", p.id), p.pinned ? t("Unpinned.", "Imeondolewa kwenye bandiko.") : t("Pinned to the top.", "Imebandikwa juu."))}>
                      {p.pinned ? t("Unpin", "Ondoa bandiko") : t("Pin", "Bandika")}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={async () => {
                      const { data } = await supabase.from("board_post").select("id, kind, title, body, source_name, location, deadline, link_url, status").eq("id", p.id).maybeSingle();
                      if (data) startEdit(data as Parameters<typeof startEdit>[0]);
                    }}>
                      {t("Edit", "Hariri")}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => (confirmId === p.id ? act(() => supabase.from("board_post").update({ status: "removed" }).eq("id", p.id), t("Removed from the board.", "Imeondolewa kwenye ubao.")) : setConfirmId(p.id))}>
                      {confirmId === p.id ? t("Tap again to remove", "Gusa tena kuondoa") : t("Remove", "Ondoa")}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      )}

      <SectionCard id="mine" title={t("My posts", "Machapisho yangu")}>
        {mine.length === 0 ? (
          <p className="text-steel">{t("You have not posted anything yet.", "Bado hujachapisha chochote.")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {mine.map((p) => {
              const editable = p.status === "pending" || p.status === "rejected";
              return (
                <li key={p.id} className="flex flex-col gap-2 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                        p.status === "published" ? "border-ok-line text-ok" : p.status === "rejected" ? "border-bad-line text-bad" : "border-line text-steel"
                      }`}
                    >
                      {t(...STATUS_TEXT[p.status])}
                    </span>
                    <span className="text-xs uppercase tracking-wider text-steel">{t(KIND_LABELS[p.kind].en, KIND_LABELS[p.kind].sw)}</span>
                  </div>
                  <p className="break-words font-semibold">{p.title}</p>
                  {p.status === "rejected" && p.review_note && (
                    <p className="text-sm text-steel">
                      {t("Reason:", "Sababu:")} {p.review_note}
                    </p>
                  )}
                  {p.status === "published" && (
                    <p className="text-sm text-steel">
                      <Link href="/board" className="text-circuit-soft underline">
                        {t("See it on the board", "Iangalie kwenye ubao")}
                      </Link>{" "}
                      {t("· To change it, ask a league administrator.", "· Ili kuibadilisha, mwombe msimamizi wa ligi.")}
                    </p>
                  )}
                  {editable && (
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="secondary" onClick={() => startEdit(p)}>
                        {p.status === "rejected" ? t("Fix and send again", "Rekebisha na utume tena") : t("Edit", "Hariri")}
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => (confirmId === p.id ? act(() => supabase.from("board_post").delete().eq("id", p.id), t("Deleted.", "Imefutwa.")) : setConfirmId(p.id))}>
                        {confirmId === p.id ? t("Tap again to delete", "Gusa tena kufuta") : t("Delete", "Futa")}
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>
    </>
  );
}
