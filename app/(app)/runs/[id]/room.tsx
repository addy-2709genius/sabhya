"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatDate } from "@/lib/dates";
import { agentName } from "@/lib/engine/names";
import { REDO_CALLS } from "@/lib/engine/select";
import type { Coordination } from "@/lib/engine/types";
import type { Message, Snapshot } from "@/lib/runs";
import { currentSteps } from "@/lib/engine/plan";
import { browserClient } from "@/lib/supabase/browser";
import { Sabha, type SeatState } from "@/components/sabha";
import { Drafts } from "./drafts";
import { Questions } from "./questions";

type State = "waiting" | "working" | "done" | "stopped" | "unused";
const STATE_LABEL: Record<State, string> = { waiting: "Waiting", working: "Working", done: "Done", stopped: "Did not finish", unused: "Not needed" };
const SEAT: Record<State, SeatState> = { waiting: "waiting", working: "working", done: "done", stopped: "stopped", unused: "idle" };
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
  const now = currentSteps(run, steps);
  const picks = (now.find((x) => x.stage === "coordinate" && x.status === "done")?.output as Coordination | undefined)?.picks ?? [];
  const state = (slug: string | null) => {
    const mine = now.filter((x) => x.agent_slug === slug);
    const last = mine.at(-1);
    const st: State =
      !last ? (run.status === "completed" ? "unused" : "waiting") : last.status === "waiting" ? "waiting" : last.status === "failed" ? "stopped" : last.status === "working" ? "working" : "done";
    return { state: st, note: last && last.status !== "done" ? last.status_note : null, usedAi: last?.status === "done" ? usedAi(last) : null };
  };
  return [
    { key: "coordinator", name: "Sabhya", reason: "Chooses the agents by their rules and makes the final check.", ...state(null) },
    ...picks.map((p) => ({ key: p.agent, name: agentName(p.agent, agents), reason: p.reason, ...state(p.agent) })),
  ];
}

export function LiveRoom({ initial }: { initial: Snapshot }) {
  const [data, setData] = useState(initial);
  const [tab, setTab] = useState<(typeof TABS)[number]>(initial.run.status === "completed" ? "Drafts" : "Conversation");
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
    <main id="main" className="mx-auto max-w-[88rem] px-4 pb-20 sm:px-6">
      <div className="border-b border-line py-5 lg:flex lg:items-end lg:justify-between lg:gap-8">
        <div className="min-w-0">
          <Link href="/campaigns" className="link inline-flex min-h-11 items-center text-[0.9375rem] text-muted">All campaigns</Link>
          <h1 className="break-words">{run.goal}</h1>
          <p className="mt-1 text-[0.9375rem] text-muted">Posting {formatDate(run.post_from)} to {formatDate(run.post_until, true)}</p>
        </div>
        <dl className="mt-4 flex shrink-0 flex-wrap gap-x-8 gap-y-2 text-[0.9375rem] tabular-nums lg:mt-0">
          <div><dt className="text-muted">AI calls used</dt><dd className="font-medium">{run.calls_used} of {run.call_limit}</dd></div>
          <div><dt className="text-muted">Tokens used</dt><dd className="font-medium">{run.tokens_used.toLocaleString("en-IN")} of {run.token_limit.toLocaleString("en-IN")}</dd></div>
          <div><dt className="text-muted">Reasons</dt><dd><Link href={`/runs/${id}/decisions`} className="link inline-block font-medium">Decision log</Link></dd></div>
        </dl>
      </div>

      {offline && <p role="alert" className="border-b border-line py-3 text-alert">The connection dropped. Trying again. Finished steps are saved.</p>}
      <RunNotice data={data} refresh={refresh} />
      {data.questions.length > 0 && <Questions key={data.questions.map((q) => q.text).join()} data={data} send={(answers) => send(id, { action: "answer", answers })} refresh={refresh} />}

      <div role="group" aria-label="Show" className="grid grid-cols-3 border-b border-line lg:hidden">
        {TABS.map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)} className={`-mb-px min-h-12 border-b-2 ${tab === t ? "border-green font-medium" : "border-transparent text-muted"}`}>
            {t}{t === "Drafts" && data.items.length > 0 && ` (${data.items.length})`}
          </button>
        ))}
      </div>

      <div className="lg:grid lg:grid-cols-[17rem_minmax(0,1fr)_minmax(0,1.15fr)] lg:divide-x lg:divide-line">
        <section aria-labelledby="agents-h" className={`${show("Agents")} py-6 lg:pr-6`}>
          <h2 id="agents-h">Agents</h2>
          <Sabha className="mt-4 max-w-72 max-lg:mx-auto" people={team.slice(1).map((a) => ({ name: a.name, state: SEAT[a.state] }))} />
          <p className="small mt-3 max-w-72 text-center max-lg:mx-auto text-muted">{team.filter((a) => a.state === "done").length} of {team.length} finished</p>
          <ul className="mt-6 space-y-5" aria-live="polite">
            {team.map((a) => (
              <li key={a.key}>
                <p className="font-medium leading-snug">{a.name}</p>
                <p className={`flex items-center gap-2 text-[0.9375rem] ${a.state === "stopped" ? "text-alert" : a.state === "waiting" || a.state === "unused" ? "text-muted" : "text-green"}`}>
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
            <Drafts data={data} refresh={refresh} />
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
        {run.status === "completed" && (flagged ? `The run is finished. Drafts that need a change before you use them: ${flagged} of ${data.items.length}.` : "The run is finished. Read each draft, then approve, edit or reject it.")}
        {error && <span role="alert" className="block text-alert">{error}</span>}
      </p>
      {run.status === "running" && <button className="btn" disabled={busy} onClick={() => act("pause")}>Pause</button>}
      {run.status === "paused" && !limit && !data.questions.length && <button className="btn btn-main" disabled={busy} onClick={() => act("resume")}>Resume</button>}
      {(run.status === "completed" || limit) && <Link href="/campaigns/new" className="btn">Start a new campaign</Link>}
    </div>
  );
}

function Conversation({ data }: { data: Snapshot }) {
  const who = (m: Message) =>
    m.author === "owner" ? (m.kind === "redirect" ? "You changed the direction" : m.kind === "note" ? "You answered" : "You") : agentName(m.author === "system" ? null : m.agent_slug, data.agents);
  if (!data.messages.length)
    return <p className="mt-3 text-muted">{data.run.status === "running" ? "Sabhya is choosing the agents for your goal." : "Nothing has been said yet."}</p>;
  return (
    <ol className="mt-4 space-y-5" aria-live="polite">
      {data.messages.map((m) => {
        const step = data.steps.find((s) => (s.stage === "discover" || s.stage === "research") && s.agent_slug === m.agent_slug);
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
  const canRedirect = data.run.call_limit - data.run.calls_used >= REDO_CALLS[data.run.mode];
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
        {canRedirect ? `A comment guides the next steps. Changing direction redoes the plan and drafts, and can use ${REDO_CALLS[data.run.mode]} more AI calls.` : "There are too few AI calls left to change direction. You can still comment."}
      </p>
      {state.error && <p role="alert" className="mt-2 text-alert">{state.error}</p>}
      {state.notice && <p role="status" className="mt-2">{state.notice}</p>}
    </form>
  );
}
