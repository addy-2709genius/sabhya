"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatDate } from "@/lib/dates";
import type { Coordination } from "@/lib/engine/types";
import type { ContentItem, Message, Snapshot } from "@/lib/runs";
import { browserClient } from "@/lib/supabase/browser";

type State = "waiting" | "working" | "done" | "stopped";
const STATE_LABEL: Record<State, string> = { waiting: "Waiting", working: "Working", done: "Done", stopped: "Did not finish" };
const TABS = ["Agents", "Conversation", "Drafts"] as const;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Names the AI that finished a step and, if it was not the main one, why. */
function usedAi(s: Snapshot["steps"][number]) {
  if (!s.provider) return null;
  const name = s.provider === "groq" ? "Groq" : s.model?.includes("lite") ? "Gemini Lite" : "Gemini";
  if (!s.status_note) return name === "Groq" ? "Used the backup AI, Groq" : `Used ${name}`;
  return `Used ${name === "Groq" ? "the backup AI, Groq" : name}. Reason: ${s.status_note}`;
}

function teamState(s: Snapshot) {
  const { run, steps, agents } = s;
  const now = steps.filter((x) => x.epoch === run.epoch || x.stage === "coordinate" || x.stage === "research");
  const picks = (now.find((x) => x.stage === "coordinate" && x.status === "done")?.output as Coordination | undefined)?.picks ?? [];
  const state = (slug: string | null) => {
    const mine = now.filter((x) => x.agent_slug === slug);
    const last = mine.at(-1);
    const st: State =
      !last || last.status === "waiting" ? "waiting" : last.status === "failed" ? "stopped" : last.status === "working" ? "working" : "done";
    return { state: st, note: last && last.status !== "done" ? last.status_note : null, usedAi: last?.status === "done" ? usedAi(last) : null };
  };
  return [
    { key: "coordinator", name: "Coordinator", reason: "Chooses the agents for your goal.", ...state(null) },
    ...picks.map((p) => ({ key: p.agent, name: agents.find((a) => a.slug === p.agent)?.name ?? p.agent, reason: p.reason, ...state(p.agent) })),
  ];
}

export function LiveRoom({ initial }: { initial: Snapshot }) {
  const [data, setData] = useState(initial);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Conversation");
  const [offline, setOffline] = useState(false);
  const id = initial.run.id;
  const { run } = data;

  const latest = useRef(0);
  const refresh = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const res = await fetch(`/api/runs/${id}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const next = await res.json();
      if (turn === latest.current) setData(next);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [id]);

  // Saved changes arrive through Supabase Realtime. A slow check covers a dropped connection.
  useEffect(() => {
    const db = browserClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 150);
    };
    const channel = db.channel(`run-${id}`);
    for (const [table, column] of [["runs", "id"], ["run_steps", "run_id"], ["messages", "run_id"], ["content_items", "run_id"]])
      channel.on("postgres_changes", { event: "*", schema: "public", table, filter: `${column}=eq.${id}` }, soon);
    channel.subscribe();
    return () => {
      clearTimeout(timer);
      void db.removeChannel(channel);
    };
  }, [id, refresh]);
  useEffect(() => {
    if (run.status === "completed") return;
    const t = setInterval(refresh, 4000);
    return () => clearInterval(t);
  }, [run.status, refresh]);

  // While this page is open and the run is active, ask the server for one step after another.
  useEffect(() => {
    if (run.status !== "running") return;
    let active = true;
    void (async () => {
      while (active) {
        try {
          const res = await fetch(`/api/runs/${id}/advance`, { method: "POST" });
          if (!res.ok) throw new Error();
          const { result } = await res.json();
          await refresh();
          if (result === "stopped" || result === "completed") return;
          if (result === "busy") await wait(3000);
        } catch {
          setOffline(true);
          await wait(5000);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [run.status, id, refresh]);

  const team = teamState(data);
  const show = (t: (typeof TABS)[number]) => (tab === t ? "block" : "hidden lg:block");

  return (
    <main className="mx-auto max-w-[88rem] px-4 sm:px-6">
      <div className="border-b border-line py-5 lg:flex lg:items-end lg:justify-between lg:gap-8">
        <div className="min-w-0">
          <Link href="/home" className="link inline-flex min-h-11 items-center text-[0.9375rem] text-muted">All runs</Link>
          <h1 className="break-words text-2xl">{run.goal}</h1>
          <p className="mt-1 text-[0.9375rem] text-muted">Posting {formatDate(run.post_from)} to {formatDate(run.post_until, true)}</p>
        </div>
        <dl className="mt-4 flex shrink-0 gap-8 text-[0.9375rem] tabular-nums lg:mt-0">
          <div><dt className="text-muted">AI calls used</dt><dd className="font-medium">{run.calls_used} of {run.call_limit}</dd></div>
          <div><dt className="text-muted">Tokens used</dt><dd className="font-medium">{run.tokens_used.toLocaleString("en-IN")} of {run.token_limit.toLocaleString("en-IN")}</dd></div>
        </dl>
      </div>

      {offline && <p role="alert" className="border-b border-line py-3 text-alert">The connection dropped. Trying again. Finished steps are saved.</p>}
      <RunNotice data={data} refresh={refresh} />

      <div role="group" aria-label="Show" className="grid grid-cols-3 border-b border-line lg:hidden">
        {TABS.map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)} className={`-mb-px min-h-12 border-b-2 ${tab === t ? "border-green font-medium" : "border-transparent text-muted"}`}>
            {t}{t === "Drafts" && data.items.length > 0 && ` (${data.items.length})`}
          </button>
        ))}
      </div>

      <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)_minmax(0,1.15fr)] lg:divide-x lg:divide-line">
        <section aria-labelledby="agents-h" className={`${show("Agents")} py-6 lg:pr-6`}>
          <h2 id="agents-h">Agents</h2>
          <ul className="mt-4 space-y-5" aria-live="polite">
            {team.map((a) => (
              <li key={a.key}>
                <p className="font-medium leading-snug">{a.name}</p>
                <p className={`flex items-center gap-2 text-[0.9375rem] ${a.state === "stopped" ? "text-alert" : a.state === "waiting" ? "text-muted" : "text-green"}`}>
                  <span aria-hidden className={`size-2 rounded-full border border-current ${a.state === "working" ? "working-dot bg-current" : a.state === "done" ? "bg-current" : ""}`} />
                  {STATE_LABEL[a.state]}
                </p>
                <p className="mt-0.5 text-[0.9375rem] leading-snug text-muted">{a.note ?? a.reason}</p>
                {a.usedAi && <p className="mt-0.5 text-[0.9375rem] leading-snug text-muted">{a.usedAi}</p>}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="talk-h" className={`${show("Conversation")} py-6 lg:px-6`}>
          <h2 id="talk-h">Conversation</h2>
          <Conversation data={data} />
          {run.status !== "completed" && <Controls data={data} refresh={refresh} />}
        </section>

        <section aria-labelledby="drafts-h" className={`${show("Drafts")} py-6 lg:pl-6`}>
          <h2 id="drafts-h">Drafts</h2>
          {data.items.length ? (
            <>
              <p className="mt-1 text-[0.9375rem] text-muted">To use a draft, copy it and post it yourself. Editing and approval are not built yet.</p>
              <div className="mt-4 divide-y divide-line border-y border-line">{data.items.map((i) => <Draft key={i.id} item={i} />)}</div>
            </>
          ) : (
            <p className="mt-3 text-muted">{run.status === "running" ? "Drafts appear here after the research and plan are done." : "There are no drafts yet."}</p>
          )}
        </section>
      </div>
    </main>
  );
}

async function send(id: string, body: object): Promise<string | null> {
  try {
    const res = await fetch(`/api/runs/${id}/control`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return res.ok ? null : ((await res.json().catch(() => ({}))).error ?? "That did not work. Try again.");
  } catch {
    return "The connection dropped. Try again.";
  }
}

function RunNotice({ data, refresh }: { data: Snapshot; refresh: () => Promise<void> }) {
  const { run } = data;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const act = async (action: "pause" | "resume") => {
    setBusy(true);
    setError(await send(run.id, { action }));
    await refresh();
    setBusy(false);
  };
  const limit = run.pause_reason === "call_limit" || run.pause_reason === "token_limit";
  const flagged = data.items.filter((i) => i.status === "needs_changes").length;
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line py-3">
      <p className="max-w-3xl">
        {run.status === "running" && "The agents are working, one after another. Keep this page open. If you leave, the run waits for you."}
        {run.status === "paused" && (run.pause_message ?? "This run is paused.")}
        {run.status === "completed" && (flagged ? `The run is finished. Drafts that need a change before you use them: ${flagged} of ${data.items.length}.` : "The run is finished. Read each draft before you post it.")}
        {error && <span role="alert" className="block text-alert">{error}</span>}
      </p>
      {run.status === "running" && <button className="btn" disabled={busy} onClick={() => act("pause")}>Pause</button>}
      {run.status === "paused" && !limit && <button className="btn btn-main" disabled={busy} onClick={() => act("resume")}>Resume</button>}
      {(run.status === "completed" || limit) && <Link href="/home" className="btn">Start a new run</Link>}
    </div>
  );
}

function Conversation({ data }: { data: Snapshot }) {
  const who = (m: Message) =>
    m.author === "owner" ? (m.kind === "redirect" ? "You changed the direction" : "You") : m.author === "system" ? "Coordinator" : (data.agents.find((a) => a.slug === m.agent_slug)?.name ?? "Agent");
  if (!data.messages.length)
    return <p className="mt-3 text-muted">{data.run.status === "running" ? "The coordinator is choosing the agents for your goal." : "Nothing has been said yet."}</p>;
  return (
    <ol className="mt-4 space-y-5" aria-live="polite">
      {data.messages.map((m) => {
        const step = data.steps.find((s) => s.stage === "research" && s.agent_slug === m.agent_slug);
        return (
          <li key={m.id} className={m.author === "owner" ? "rounded-md bg-green-soft px-4 py-3" : ""}>
            <p className="font-medium">{who(m)}</p>
            <p className="whitespace-pre-line break-words">{m.body}</p>
            {step && m.author === "agent" && <p className="mt-1 text-[0.9375rem] text-muted">Not checked against live sources.</p>}
          </li>
        );
      })}
    </ol>
  );
}

function Controls({ data, refresh }: { data: Snapshot; refresh: () => Promise<void> }) {
  const [text, setText] = useState("");
  const [state, setState] = useState<{ error?: string; notice?: string }>({});
  const [busy, setBusy] = useState(false);
  const canRedirect = data.run.call_limit - data.run.calls_used >= 4;
  const submit = async (action: "comment" | "redirect") => {
    setBusy(true);
    const error = await send(data.run.id, { action, text });
    if (!error) setText("");
    setState(error ? { error } : { notice: action === "comment" ? "Comment added. Agents will see it from the next step." : "Direction changed. The plan and drafts will be redone." });
    await refresh();
    setBusy(false);
  };
  return (
    <form className="mt-8 border-t border-line pt-5" onSubmit={(e) => { e.preventDefault(); void submit("comment"); }}>
      <label htmlFor="say" className="font-medium">Say something to the agents</label>
      <textarea id="say" rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} className="field mt-1.5" placeholder="Mention the evening bonfire" />
      <div className="mt-3 flex flex-wrap gap-3">
        <button className="btn" disabled={busy || !text.trim()}>Add comment</button>
        <button type="button" className="btn" disabled={busy || !text.trim() || !canRedirect} onClick={() => submit("redirect")}>Change direction</button>
      </div>
      <p className="mt-2 text-[0.9375rem] text-muted">
        {canRedirect ? "A comment guides the next steps. Changing direction redoes the plan and drafts, and uses at least 4 more AI calls." : "There are too few AI calls left to change direction. You can still comment."}
      </p>
      {state.error && <p role="alert" className="mt-2 text-alert">{state.error}</p>}
      {state.notice && <p role="status" className="mt-2">{state.notice}</p>}
    </form>
  );
}

const ITEM_STATUS: Record<string, string> = { draft: "Not checked yet", needs_changes: "Needs a change", ready: "Checks passed" };

function Draft({ item }: { item: ContentItem }) {
  const [copied, setCopied] = useState<string | null>(null);
  const b = item.body;
  const tags = b.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ");
  const seconds = b.scenes.reduce((n, s) => n + s.seconds, 0);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText([b.hook, b.caption, tags].filter(Boolean).join("\n\n"));
      setCopied("Copied");
    } catch {
      setCopied("Could not copy. Select the text instead.");
    }
    setTimeout(() => setCopied(null), 2500);
  };
  return (
    <article className="py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="font-semibold">{b.title}</h3>
        <p className={`text-[0.9375rem] ${item.status === "needs_changes" ? "text-alert" : item.status === "ready" ? "text-green" : "text-muted"}`}>{ITEM_STATUS[item.status] ?? item.status}</p>
      </div>
      <p className="text-[0.9375rem] text-muted">
        {item.format === "post" ? "Instagram post" : "Reel script and storyboard"}
        {item.suggested_date && `, suggested for ${formatDate(item.suggested_date)}`}
        {item.current_version > 1 && ", revised after feedback"}
      </p>
      {!!item.check_result?.issues.length && (
        <ul className="mt-4 space-y-3 border-l-2 border-alert pl-4">
          {item.check_result.issues.map((x, n) => (
            <li key={n}>
              {x.quote && <p className="font-medium">“{x.quote}”</p>}
              <p>{x.problem}</p>
              {x.suggestion && <p className="text-muted">Suggestion: {x.suggestion}</p>}
            </li>
          ))}
        </ul>
      )}
      {b.scenes.length > 0 && (
        <div className="mt-4">
          <h4 className="font-medium">Scenes, about {seconds} seconds</h4>
          <ol className="mt-2 list-decimal space-y-3 pl-5 marker:text-muted">
            {b.scenes.map((s, n) => (
              <li key={n}>
                <p>{s.shot} <span className="text-muted">({s.seconds}s)</span></p>
                {s.voice && <p className="text-muted">Voice: {s.voice}</p>}
                {s.on_screen && <p className="text-muted">On screen: {s.on_screen}</p>}
              </li>
            ))}
          </ol>
        </div>
      )}
      <div className="mt-4 max-w-prose whitespace-pre-line break-words">
        <p className="font-medium">{b.hook}</p>
        <p className="mt-2">{b.caption}</p>
        <p className="mt-2 text-muted">{tags}</p>
      </div>
      <p className="mt-4 text-[0.9375rem]"><span className="font-medium">{item.format === "post" ? "Photo to take: " : "Cover photo: "}</span>{b.image_idea}</p>
      <button className="btn mt-4" onClick={copy}>{item.format === "post" ? "Copy post" : "Copy caption"}</button>
      <span role="status" className="ml-3 text-[0.9375rem]">{copied}</span>
    </article>
  );
}
