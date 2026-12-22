import { beforeEach, describe, expect, it } from "vitest";
import { heading, parseView, shift, toIndia, toInstant, visibleDays } from "@/lib/calendar";
import { decisions } from "@/lib/decisions";
import type { Body } from "@/lib/engine/types";
import { actionSchema, applyAction, type ItemAction, type ItemState, type ItemStore } from "@/lib/items";

const body = (over: Partial<Body> = {}): Body => ({ title: "T", hook: "H", caption: "Three rooms.", hashtags: ["#x"], image_idea: "Porch", scenes: [], ...over });

function memory(over: Partial<ItemState> = {}) {
  const s = {
    item: { id: "i", workspace_id: "w", format: "post", status: "ready", current_version: 1, posted_at: null, run: { status: "completed", pause_reason: null, facts: "₹3,500 a night", blocked: ["guaranteed"], goal: "More guests", direction: null, brand_snapshot: { name: "N", location: "L" } }, ...over } as ItemState,
    body: body(), issues: 0, versions: [{ version: 1, body: body() }], log: [] as string[], at: null as string | null, raceTo: 0,
  };
  const store: ItemStore = {
    load: async () => structuredClone(s.item),
    versions: async () => s.versions,
    addVersion: async (_, version, b) => void s.versions.push({ version, body: b }),
    removeVersion: async (_, v) => void (s.versions = s.versions.filter((x) => x.version !== v)),
    update: async (_, expected, p) => {
      if (s.raceTo) s.item.current_version = s.raceTo;
      if (s.item.current_version !== expected) return false;
      Object.assign(s.item, { status: p.status, current_version: p.current_version ?? expected });
      if (p.body) s.body = p.body;
      if (p.check_result) s.issues = p.check_result.issues.length;
      return true;
    },
    addDecision: async (_, v, d, note, user) => void s.log.push(`${d} v${v} ${note} ${user}`),
    schedule: async (_, at) => void (s.at = at),
    unschedule: async () => void (s.at = null),
    setPosted: async (_, at) => void (s.item.posted_at = at),
  };
  return { s, act: (a: ItemAction) => applyAction("i", a, "me", store) };
}

describe("the owner's changes to a draft", () => {
  let m: ReturnType<typeof memory>;
  beforeEach(() => void (m = memory()));

  it("saves an edit as a new version and keeps the old one", async () => {
    expect(await m.act({ action: "edit", version: 1, body: body({ caption: "New" }) })).toBeNull();
    expect(m.s.versions.map((v) => [v.version, v.body.caption])).toEqual([[1, "Three rooms."], [2, "New"]]);
    expect(m.s.item).toMatchObject({ current_version: 2, status: "draft" });
  });

  it("restores an old version as a new one, so nothing is lost", async () => {
    await m.act({ action: "edit", version: 1, body: body({ caption: "New" }) });
    expect(await m.act({ action: "restore", version: 2, from: 1 })).toBeNull();
    expect(m.s.versions).toHaveLength(3);
    expect(m.s.body.caption).toBe("Three rooms.");
    expect(await m.act({ action: "restore", version: 3, from: 9 })).toMatch(/not found/);
  });

  it("checks prices and wording again after an edit, and drops an earlier approval", async () => {
    await m.act({ action: "approve", version: 1 });
    await m.act({ action: "edit", version: 1, body: body({ caption: "Only ₹999, guaranteed" }) });
    expect(m.s.item.status).toBe("needs_changes");
    expect(m.s.issues).toBe(2);
  });

  it("checks an edit against the goal again", async () => {
    m.s.item.run.goal = "Plan New Year";
    await m.act({ action: "edit", version: 1, body: body({ caption: "Three quiet rooms" }) });
    expect(m.s.item.status).toBe("needs_changes");
    await m.act({ action: "edit", version: 2, body: body({ caption: "Three quiet rooms for New Year" }) });
    expect(m.s.item.status).toBe("draft");
  });

  it("records approve and reject once each, with the version and reason", async () => {
    await m.act({ action: "approve", version: 1 });
    await m.act({ action: "approve", version: 1 });
    await m.act({ action: "reject", version: 1, note: "Too long" });
    expect(m.s.log).toEqual(["approved v1 null me", "rejected v1 Too long me"]);
  });

  it("refuses a change based on an old version, and leaves no stray version behind", async () => {
    expect(await m.act({ action: "approve", version: 7 })).toMatch(/another tab/);
    m.s.raceTo = 5;
    expect(await m.act({ action: "edit", version: 1, body: body() })).toMatch(/another tab/);
    expect(m.s.versions).toHaveLength(1);
  });

  it.each([["running", null], ["paused", "owner"], ["paused", "quota"]])("refuses changes while agents may still rewrite the draft (%s, %s)", async (status, pause_reason) => {
    m.s.item.run = { ...m.s.item.run, status, pause_reason };
    expect(await m.act({ action: "edit", version: 1, body: body() })).toMatch(/not finished/);
  });

  it("allows changes when a run ended at its limit", async () => {
    m.s.item.run = { ...m.s.item.run, status: "paused", pause_reason: "call_limit" };
    expect(await m.act({ action: "approve", version: 1 })).toBeNull();
  });

  it("schedules in India time, and rejecting removes the date", async () => {
    await m.act({ action: "schedule", date: "2027-01-01", time: "00:30" });
    expect(m.s.at).toBe("2026-12-31T19:00:00.000Z");
    await m.act({ action: "reject", version: 1, note: "" });
    expect(m.s.at).toBeNull();
    expect(await m.act({ action: "schedule", date: "2027-01-01", time: "10:00" })).toMatch(/rejected/);
  });

  it("marks an approved draft as posted, then keeps it as it was until that is undone", async () => {
    expect(await m.act({ action: "posted", done: true })).toMatch(/Approve this draft/);
    await m.act({ action: "approve", version: 1 });
    expect(await m.act({ action: "posted", done: true })).toBeNull();
    expect(m.s.item.posted_at).toMatch(/^20/);
    for (const a of [{ action: "schedule", date: "2027-01-01", time: "10:00" }, { action: "edit", version: 1, body: body() }, { action: "reject", version: 1, note: "" }] as const) expect(await m.act(a)).toMatch(/marked this as posted/);
    expect(await m.act({ action: "posted", done: false })).toBeNull();
    expect(await m.act({ action: "schedule", date: "2027-01-01", time: "10:00" })).toBeNull();
  });

  it("needs a scene in a reel and valid input", async () => {
    m.s.item.format = "reel_script";
    expect(await m.act({ action: "edit", version: 1, body: body() })).toMatch(/at least one scene/);
    for (const bad of [{ action: "edit", version: 1, body: body({ caption: "" }) }, { action: "edit", version: 1, body: body({ caption: "x".repeat(2001) }) }, { action: "schedule", date: "2027-02-30", time: "10:00" }, { action: "schedule", date: "2027-02-01", time: "25:00" }, { action: "delete" }])
      expect(actionSchema.safeParse(bad).success).toBe(false);
  });
});

describe("calendar", () => {
  it("shows whole weeks from Monday", () => {
    const feb = visibleDays("month", "2027-02-14"); // starts on a Monday and has 28 days
    expect([feb[0], feb.at(-1), feb.length]).toEqual(["2027-02-01", "2027-02-28", 28]);
    const jan = visibleDays("month", "2027-01-31");
    expect([jan[0], jan.at(-1), jan.length]).toEqual(["2026-12-28", "2027-01-31", 35]);
    expect(visibleDays("week", "2027-01-03")).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
  });
  it("moves by a month without skipping short months, and by a week", () => {
    expect(shift("month", "2027-01-31", 1)).toBe("2027-02-01");
    expect(shift("month", "2027-01-31", -1)).toBe("2026-12-01");
    expect(shift("week", "2026-12-30", 1)).toBe("2027-01-06");
  });
  it("converts India time both ways and ignores bad input", () => {
    expect(toIndia(toInstant("2027-01-01", "00:30"))).toEqual({ date: "2027-01-01", time: "00:30" });
    expect(parseView("year", "nonsense").view).toBe("month");
    expect(parseView("week", "2027-01-05")).toEqual({ view: "week", date: "2027-01-05" });
    expect(heading("month", "2027-01-05")).toBe("January 2027");
  });
});

describe("decision log", () => {
  it("lists choices with reasons in order, and skips unfinished steps", () => {
    const step = (over: object) => ({ id: "s", stage: "coordinate", status: "done", agent_slug: null, output: null, provider: "gemini", model: "m", status_note: null, started_at: "2027-01-01T00:00:00Z", finished_at: null, ...over }) as never;
    const log = decisions({
      agents: [{ slug: "w", name: "Writer" }, { slug: "c", name: "Critic" }],
      steps: [
        step({ id: "1", status_note: "Gemini busy", output: { picks: [{ agent: "w", reason: "Needs words", added_by: "coordinator" }, { agent: "c", reason: "Every run", added_by: "rule" }] } }),
        step({ id: "2", stage: "critique", agent_slug: "c", started_at: "2027-01-01T00:02:00Z", output: { reviews: [{ key: "item-1", verdict: "revise", weakest_line: "Wow", fix: "Be specific" }, { key: "item-2", verdict: "pass", weakest_line: "", fix: "" }] } }),
        step({ id: "3", stage: "critique", status: "failed", agent_slug: "c", output: null }),
      ],
      redirects: [{ id: "r", body: "Couples", created_at: "2027-01-01T00:01:00Z" }],
      approvals: [{ id: "a", decision: "rejected", note: null, version: 2, created_at: "2027-01-01T00:03:00Z", title: "Pool" }],
    });
    expect(log.map((d) => [d.who, d.what])).toEqual([
      ["Coordinator", "Chose the Writer"], ["Sabhya, by rule", "Chose the Critic"], ["You", "Changed the direction"], ["Critic", "Sent draft 1 back for changes"], ["You", "Rejected “Pool”, version 2"],
    ]);
    expect(log[0]).toMatchObject({ why: "Needs words", ai: "m, because: Gemini busy" });
    expect(log[1].ai).toBeNull();
    expect(log[3].why).toContain("Be specific");
  });
});
