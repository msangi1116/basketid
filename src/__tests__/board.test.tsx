import { render, screen, fireEvent } from "@testing-library/react";
import PostCard from "@/components/board/PostCard";
import { LANG_KEY } from "@/lib/lang";
import { authorLabel, deadlineState, excerpt, makePostSchema, type BoardPost } from "@/lib/board";

const en = (e: string) => e;
const schema = makePostSchema(en);
const ok = { kind: "news", title: "Season starts", body: "The season starts on Saturday at the gym.", source_name: "", location: "", deadline: "", link_url: "" };

const post = (over: Partial<BoardPost> = {}): BoardPost => ({
  id: "1",
  kind: "opportunity",
  title: "Trials in Dar",
  body: "Open trials for under 18 players. Bring your own shoes and water. ".repeat(4),
  source_name: "Federation",
  location: "Dar es Salaam",
  deadline: null,
  link_url: "https://example.org/apply",
  pinned: false,
  author_role: "league_admin",
  created_at: "2026-12-01T09:00:00Z",
  published_at: "2026-12-01T09:00:00Z",
  ...over,
});

describe("board form rules", () => {
  it("accepts a plain post and turns empty optional fields into null", () => {
    const r = schema.parse(ok);
    expect(r.source_name).toBeNull();
    expect(r.deadline).toBeNull();
    expect(r.link_url).toBeNull();
  });
  it("rejects short titles, short text and made-up kinds", () => {
    expect(schema.safeParse({ ...ok, title: "Hi" }).success).toBe(false);
    expect(schema.safeParse({ ...ok, body: "short" }).success).toBe(false);
    expect(schema.safeParse({ ...ok, kind: "advert" }).success).toBe(false);
  });
  it("only accepts https links", () => {
    expect(schema.safeParse({ ...ok, link_url: "https://example.org/a?b=1" }).success).toBe(true);
    expect(schema.safeParse({ ...ok, link_url: "http://example.org" }).success).toBe(false);
    expect(schema.safeParse({ ...ok, link_url: "javascript:alert(1)" }).success).toBe(false);
    expect(schema.safeParse({ ...ok, link_url: "https://a.org/with space" }).success).toBe(false);
  });
  it("checks the closing date", () => {
    expect(schema.safeParse({ ...ok, deadline: "2027-02-30" }).success).toBe(false);
    expect(schema.safeParse({ ...ok, deadline: "2027-02-01" }).success).toBe(true);
  });
  it("gives messages in Kiswahili when asked", () => {
    const sw = makePostSchema((_e, s) => s).safeParse({ ...ok, title: "Hi" });
    expect(sw.success).toBe(false);
    if (!sw.success) expect(sw.error.issues[0].message).toMatch(/Kichwa/);
  });
});

describe("board helpers", () => {
  const today = new Date(2026, 11, 27);
  it("tells how close a deadline is", () => {
    expect(deadlineState(null, today)).toEqual({ state: "none" });
    expect(deadlineState("2026-12-26", today)).toEqual({ state: "closed" });
    expect(deadlineState("2026-12-27", today)).toEqual({ state: "today" });
    expect(deadlineState("2027-01-05", today)).toEqual({ state: "soon", days: 9 });
    expect(deadlineState("2027-03-01", today).state).toBe("open");
  });
  it("cuts long text at a word", () => {
    const cut = excerpt("word ".repeat(100), 50);
    expect(cut.length).toBeLessThanOrEqual(52);
    expect(cut.endsWith("…")).toBe(true);
    expect(excerpt("short text")).toBe("short text");
  });
  it("names the author's role in plain words", () => {
    expect(authorLabel("team_manager")[0]).toBe("Team manager");
    expect(authorLabel("league_admin")[1]).toBe("Msimamizi wa ligi");
  });
});

describe("PostCard", () => {
  beforeEach(() => localStorage.removeItem(LANG_KEY));

  it("opens links safely in a new tab", () => {
    render(<PostCard post={post()} />);
    const link = screen.getByRole("link", { name: /apply or find out more/i });
    expect(link).toHaveAttribute("href", "https://example.org/apply");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("shows text from a post as text, never as HTML", () => {
    const { container } = render(<PostCard post={post({ title: "<img src=x onerror=alert(1)>", body: "<script>alert(1)</script>" })} />);
    expect(container.querySelector("img[src='x']")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
  });

  it("expands and collapses long text", () => {
    render(<PostCard post={post()} />);
    const button = screen.getByRole("button", { name: /read more/i });
    expect(button).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(button);
    expect(screen.getByRole("button", { name: /show less/i })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/check every opportunity with the organiser/i)).toBeInTheDocument();
  });

  it("marks pinned and closed posts", () => {
    render(<PostCard post={post({ pinned: true, deadline: "2020-01-01" })} />);
    expect(screen.getByText("Pinned")).toBeInTheDocument();
    expect(screen.getByText("Closed")).toBeInTheDocument();
  });

  it("switches to Kiswahili", () => {
    localStorage.setItem(LANG_KEY, "sw");
    render(<PostCard post={post({ kind: "notice" })} />);
    expect(screen.getByText("Tangazo")).toBeInTheDocument();
    expect(screen.getByText(/Imechapishwa na/)).toBeInTheDocument();
  });
});
