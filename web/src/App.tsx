import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import agentsData from "./generated/agents.json";
import meta from "./generated/meta.json";
import {
  AuthError, CUT_OFF_NOTE, getPassword, routeQuestion, setPassword, streamNdjson,
  type ChatTurn, type PublicAgent,
} from "./api";

const AGENTS = agentsData as PublicAgent[];
const BY_NAME = Object.fromEntries(AGENTS.map((a) => [a.name, a]));
const ORCHESTRATOR = BY_NAME["orchestrator"];
const TEAM = "__team__";

type Msg = ChatTurn & { pending?: boolean; error?: string };
type ExpertStatus = "waiting" | "streaming" | "done" | "error";
interface ExpertRun { agent: string; firstName: string; title: string; brief: string; text: string; status: ExpertStatus; error?: string }
interface TeamTurn {
  question: string; summary?: string; experts: ExpertRun[]; answer: string;
  status: "routing" | "experts" | "synthesizing" | "done" | "error"; error?: string;
}

const STORE_KEY = "experts21.conversations.v1";
function loadStore(): { chats: Record<string, Msg[]>; team: TeamTurn[] } {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) ?? "") as { chats: Record<string, Msg[]>; team: TeamTurn[] };
    // Anything still marked in-progress was interrupted by a reload.
    for (const msgs of Object.values(s.chats)) for (const m of msgs) if (m.pending) { m.pending = false; m.error ??= "Interrupted."; }
    for (const t of s.team) if (t.status !== "done" && t.status !== "error") { t.status = "error"; t.error = "Interrupted."; }
    return s;
  } catch { return { chats: {}, team: [] }; }
}

const Markdown = ({ text }: { text: string }) => (
  <div className="md"><ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown></div>
);
const ModelBadge = ({ alias }: { alias: string }) => <span className={`badge badge-${alias}`} title={`Model: ${alias}`}>{alias}</span>;

const PILLARS = ["Capital", "Customers", "Community", "Credibility", "Care"];
/** Decorative ticker band (Create & Cultivate-style). Hidden from screen readers; stops for reduced motion. */
const Ticker = () => {
  const items = [...PILLARS, "Every stage", "Palm Beach roots", "Global community"];
  const run = items.map((w, i) => <span key={i}>{w}<i>✦</i></span>);
  return (
    <div className="ticker" aria-hidden="true">
      <div className="ticker-track">{run}{run}</div>
    </div>
  );
};

const TEAM_PROMPTS = [
  "Should our first Palm Beach County event be free or $35?",
  "Build our 90-day launch plan with a $15,000 budget.",
  "Design a sponsor-funded pitch competition that stays legal in Florida.",
  "Recommend our membership tiers and prices for launch.",
];

/** Starter prompts for one expert, built from the "Use for …" part of its description. */
function starterPrompts(a: PublicAgent): string[] {
  const topics = (a.description.split(". Use for ")[1] ?? "").replace(/\.$/, "").split(/,\s*/).filter(Boolean);
  return topics.slice(0, 3).map((topic) => {
    const clean = topic.replace(/^'|'$/g, "");
    return `${clean.charAt(0).toUpperCase()}${clean.slice(1)}: where should we start?`;
  });
}

export default function App() {
  const initial = useMemo(loadStore, []);
  const [selected, setSelected] = useState<string>(TEAM);
  const [chats, setChats] = useState<Record<string, Msg[]>>(initial.chats);
  const [team, setTeam] = useState<TeamTurn[]>(initial.team);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState("");
  const [needPassword, setNeedPassword] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const usePrompt = (text: string) => { setInput(text); inputRef.current?.focus(); };
  const abortRef = useRef<Record<string, AbortController>>({});

  useEffect(() => { localStorage.setItem(STORE_KEY, JSON.stringify({ chats, team })); }, [chats, team]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [chats, team, selected]);

  const agent = selected === TEAM ? null : BY_NAME[selected];
  const isBusy = !!busy[selected];

  const groups = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = AGENTS.filter((a) => a.name !== "orchestrator")
      .filter((a) => !q || [a.firstName, a.title, a.name, a.voice, a.department].join(" ").toLowerCase().includes(q));
    const out: [string, PublicAgent[]][] = [];
    for (const a of list) {
      const g = out.find(([d]) => d === a.department);
      if (g) g[1].push(a); else out.push([a.department, [a]]);
    }
    return out;
  }, [filter]);

  const handleError = (err: unknown): string => {
    if (err instanceof AuthError) { setNeedPassword(true); return "This site is password-protected. Enter the password and try again."; }
    if (err instanceof DOMException && err.name === "AbortError") return "Stopped.";
    return err instanceof Error ? err.message : String(err);
  };

  // ---------------------------------------------------------------- 1:1 chat
  async function sendChat(name: string, text: string) {
    const history: Msg[] = [...(chats[name] ?? []), { role: "user", content: text }];
    setChats((c) => ({ ...c, [name]: [...history, { role: "assistant", content: "", pending: true }] }));
    const update = (fn: (m: Msg) => Msg) =>
      setChats((c) => { const msgs = [...(c[name] ?? [])]; msgs[msgs.length - 1] = fn(msgs[msgs.length - 1]); return { ...c, [name]: msgs }; });
    const ctrl = new AbortController(); abortRef.current[name] = ctrl;
    setBusy((b) => ({ ...b, [name]: true }));
    try {
      const apiMessages = history.filter((m) => !m.error && m.content.trim()).map(({ role, content }) => ({ role, content }));
      const finished = await streamNdjson("/api/chat", { mode: "chat", agent: name, messages: apiMessages },
        (e) => { if (e.type === "text" && e.text) update((m) => ({ ...m, content: m.content + e.text })); }, ctrl.signal);
      update((m) => ({ ...m, pending: false, content: finished ? m.content : m.content + CUT_OFF_NOTE }));
    } catch (err) {
      const msg = handleError(err);
      update((m) => ({ ...m, pending: false, error: msg }));
    } finally {
      setBusy((b) => ({ ...b, [name]: false }));
    }
  }

  // ---------------------------------------------------------------- whole team
  async function askTeam(question: string) {
    const idx = team.length;
    const prior = team.filter((t) => t.status === "done").slice(-3)
      .flatMap((t): ChatTurn[] => [{ role: "user", content: t.question }, { role: "assistant", content: t.answer }]);
    const patch = (fn: (t: TeamTurn) => TeamTurn) => setTeam((all) => all.map((t, i) => (i === idx ? fn(t) : t)));
    const patchExpert = (agentName: string, fn: (e: ExpertRun) => ExpertRun) =>
      patch((t) => ({ ...t, experts: t.experts.map((e) => (e.agent === agentName ? fn(e) : e)) }));

    setTeam((all) => [...all, { question, experts: [], answer: "", status: "routing" }]);
    const ctrl = new AbortController(); abortRef.current[TEAM] = ctrl;
    setBusy((b) => ({ ...b, [TEAM]: true }));
    try {
      // 1. Octavia picks the experts and writes their briefs
      const plan = await routeQuestion(question, prior, ctrl.signal);
      patch((t) => ({ ...t, summary: plan.summary, status: "experts",
        experts: plan.experts.map((e) => ({ ...e, text: "", status: "waiting" as ExpertStatus })) }));

      // 2. Experts answer in parallel (each is its own function call, so each gets the full 60 seconds)
      const results = await Promise.all(plan.experts.map(async (e) => {
        let text = "";
        try {
          patchExpert(e.agent, (x) => ({ ...x, status: "streaming" }));
          const finished = await streamNdjson("/api/chat", { mode: "expert", agent: e.agent, question, brief: e.brief },
            (ev) => { if (ev.type === "text" && ev.text) { text += ev.text; patchExpert(e.agent, (x) => ({ ...x, text })); } }, ctrl.signal);
          if (!finished) text += CUT_OFF_NOTE;
          patchExpert(e.agent, (x) => ({ ...x, text, status: "done" }));
          return { agent: e.agent, text };
        } catch (err) {
          if (err instanceof AuthError) throw err;
          patchExpert(e.agent, (x) => ({ ...x, status: "error", error: handleError(err) }));
          return null;
        }
      }));
      const reports = results.filter((r): r is { agent: string; text: string } => !!r && !!r.text.trim());
      if (!reports.length) throw new Error("None of the experts returned an answer.");

      // 3. Octavia synthesizes one combined answer
      patch((t) => ({ ...t, status: "synthesizing" }));
      let answer = "";
      const finished = await streamNdjson("/api/chat", { mode: "synthesis", question, reports, history: prior },
        (ev) => { if (ev.type === "text" && ev.text) { answer += ev.text; patch((t) => ({ ...t, answer })); } }, ctrl.signal);
      patch((t) => ({ ...t, answer: finished ? answer : answer + CUT_OFF_NOTE, status: "done" }));
    } catch (err) {
      const msg = handleError(err);
      patch((t) => ({ ...t, status: "error", error: msg }));
    } finally {
      setBusy((b) => ({ ...b, [TEAM]: false }));
    }
  }

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const text = input.trim();
    if (!text || isBusy) return;
    setInput("");
    if (selected === TEAM) void askTeam(text); else void sendChat(selected, text);
  }

  function newChat() {
    abortRef.current[selected]?.abort();
    if (selected === TEAM) setTeam([]); else setChats((c) => ({ ...c, [selected]: [] }));
  }

  function choose(name: string) { setSelected(name); setSidebarOpen(false); }

  const messages = agent ? chats[agent.name] ?? [] : [];

  return (
    <div className={`app ${sidebarOpen ? "sidebar-open" : ""}`}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-title">experts<span>21</span></div>
          <div className="brand-sub">Your advisory team for Black women in business</div>
        </div>

        <button className={`team-card ${selected === TEAM ? "active" : ""}`} onClick={() => choose(TEAM)}>
          <div className="team-card-title">Ask the whole team <span aria-hidden="true">→</span></div>
          <div className="team-card-sub">
            {ORCHESTRATOR?.firstName ?? "The orchestrator"} picks the right experts and combines their answers{" "}
            {ORCHESTRATOR && <ModelBadge alias={ORCHESTRATOR.modelAlias} />}
          </div>
        </button>

        <input className="search" placeholder="Search experts…" value={filter} onChange={(e) => setFilter(e.target.value)} />

        <nav className="agent-list">
          {groups.map(([dept, list]) => (
            <div key={dept} className="dept">
              <div className="dept-name">{dept}</div>
              {list.map((a) => (
                <button key={a.name} className={`agent ${selected === a.name ? "active" : ""}`} onClick={() => choose(a.name)}
                  title={`${a.title}\n\nVoice: ${a.voice}\n\nWorking style: ${a.workingStyle}`}>
                  <div className="agent-top">
                    <span className={`avatar c-${a.color}`}>{a.firstName[0]}</span>
                    <span className="agent-name">{a.firstName}</span>
                    <ModelBadge alias={a.modelAlias} />
                  </div>
                  <div className="agent-title">{a.title}</div>
                  <div className="agent-voice">{a.voice}</div>
                </button>
              ))}
            </div>
          ))}
          {!groups.length && <div className="empty-small">No experts match “{filter}”.</div>}
        </nav>
      </aside>

      <main className="main">
        <Ticker />
        <header className="chat-header">
          <button className="menu" onClick={() => setSidebarOpen((o) => !o)} aria-label="Show experts">☰</button>
          {agent ? (
            <div className="who">
              <div className="who-line">
                <span className={`avatar big c-${agent.color}`}>{agent.firstName[0]}</span>
                <div>
                  <div className="who-name">{agent.firstName} <span className="who-title">· {agent.title}</span> <ModelBadge alias={agent.modelAlias} /></div>
                  <div className="who-meta"><b>Voice:</b> {agent.voice}</div>
                  <div className="who-meta"><b>Working style:</b> {agent.workingStyle}</div>
                  <div className="who-meta knowledge">
                    <b>Knowledge folder:</b>{" "}
                    {agent.knowledgeFiles.filter((f) => f !== "README.md").length
                      ? agent.knowledgeFiles.filter((f) => f !== "README.md").join(", ")
                      : "only the README so far"}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="who">
              <div className="who-line">
                {ORCHESTRATOR && <span className={`avatar big c-${ORCHESTRATOR.color}`}>{ORCHESTRATOR.firstName[0]}</span>}
                <div>
                  <div className="who-name">
                    {ORCHESTRATOR?.firstName ?? "Orchestrator"} <span className="who-title">· {ORCHESTRATOR?.title ?? "Expert Team Orchestrator"}</span>{" "}
                    {ORCHESTRATOR && <ModelBadge alias={ORCHESTRATOR.modelAlias} />}
                  </div>
                  <div className="who-meta">
                    Chooses 2–5 experts, runs them in parallel, and writes one combined answer. Team answers take a minute or two
                    and cost more than asking one expert.
                  </div>
                </div>
              </div>
            </div>
          )}
          <button className="new-chat" onClick={newChat} disabled={selected === TEAM ? !team.length : !messages.length}>New chat</button>
        </header>

        <section className="messages">
          {agent && !messages.length && (
            <div className="hero hero-agent">
              <div className="eyebrow">{agent.department} · {agent.id}</div>
              <h1 className="display">{agent.firstName}</h1>
              <p className="hero-lede">{agent.title}</p>
              <p className="hero-voice">“{agent.voice}”</p>
              <div className="chips">
                {starterPrompts(agent).map((p) => (
                  <button key={p} className="chip" onClick={() => usePrompt(p)}>{p} <span aria-hidden="true">→</span></button>
                ))}
              </div>
            </div>
          )}
          {agent && messages.map((m, i) => (
            <div key={i} className={`msg ${m.role}`}>
              <div className="msg-author">{m.role === "user" ? "You" : agent.firstName}</div>
              <div className="bubble">
                {m.content ? <Markdown text={m.content} /> : m.pending ? <span className="typing">{agent.firstName} is thinking…</span> : null}
                {m.error && <div className="error">{m.error}</div>}
              </div>
            </div>
          ))}

          {!agent && !team.length && (
            <div className="hero">
              <div className="eyebrow">Your advisory team · Black women in business, every stage</div>
              <h1 className="display">Ask the<br />whole team</h1>
              <p className="hero-lede">
                {ORCHESTRATOR?.firstName} picks the right experts, they answer side by side, and you get one combined answer
                with an action plan.
              </p>
              <div className="stats">
                <div><b>{meta.experts}</b><span>Experts</span></div>
                <div><b>{meta.skills}</b><span>Skills</span></div>
                <div><b>{meta.models}</b><span>Brains</span></div>
              </div>
              <div className="chips">
                {TEAM_PROMPTS.map((p) => (
                  <button key={p} className="chip" onClick={() => usePrompt(p)}>{p} <span aria-hidden="true">→</span></button>
                ))}
              </div>
            </div>
          )}
          {!agent && team.map((t, i) => (
            <div key={i} className="team-turn">
              <div className="msg user"><div className="msg-author">You</div><div className="bubble"><Markdown text={t.question} /></div></div>
              {t.status === "routing" && <div className="status">{ORCHESTRATOR?.firstName} is choosing the experts…</div>}
              {t.summary && <div className="status">{ORCHESTRATOR?.firstName}: {t.summary}</div>}
              {!!t.experts.length && (
                <div className="experts">
                  {t.experts.map((e) => {
                    const a = BY_NAME[e.agent];
                    return (
                      <details key={e.agent} className={`expert ${e.status}`} open={e.status === "streaming"}>
                        <summary>
                          <span className={`avatar c-${a?.color}`}>{e.firstName[0]}</span>
                          <b>{e.firstName}</b> <span className="muted">{e.title}</span> {a && <ModelBadge alias={a.modelAlias} />}
                          <span className={`pill ${e.status}`}>{e.status === "streaming" ? "answering…" : e.status}</span>
                        </summary>
                        <div className="brief"><b>Brief:</b> {e.brief}</div>
                        {e.text && <Markdown text={e.text} />}
                        {e.error && <div className="error">{e.error}</div>}
                      </details>
                    );
                  })}
                </div>
              )}
              {(t.status === "synthesizing" || t.answer) && (
                <div className="msg assistant final">
                  <div className="msg-author">{ORCHESTRATOR?.firstName}: combined answer</div>
                  <div className="bubble">{t.answer ? <Markdown text={t.answer} /> : <span className="typing">Combining the experts' answers…</span>}</div>
                </div>
              )}
              {t.error && <div className="error">{t.error}</div>}
            </div>
          ))}
          <div ref={bottomRef} />
        </section>

        <form className="composer" onSubmit={submit}>
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
            placeholder={agent ? `Message ${agent.firstName}…` : "Ask the whole team…"}
            rows={1}
          />
          {isBusy
            ? <button type="button" className="stop" onClick={() => abortRef.current[selected]?.abort()}>Stop</button>
            : <button type="submit" disabled={!input.trim()} aria-label="Send">{agent ? "Send" : "Ask"} <span aria-hidden="true">→</span></button>}
        </form>
        <div className="footnote">Advice from AI experts is research, not legal, tax or financial advice. Confirm important decisions with a professional.</div>
      </main>

      {needPassword && (
        <div className="modal-backdrop">
          <form className="modal" onSubmit={(e) => {
            e.preventDefault();
            setPassword(String(new FormData(e.currentTarget).get("password") ?? ""));
            setNeedPassword(false);
          }}>
            <h2>Password required</h2>
            <p>This site is protected. Enter the password set in Netlify as <code>APP_PASSWORD</code>.</p>
            <input name="password" type="password" autoFocus defaultValue={getPassword()} />
            <button type="submit">Save</button>
          </form>
        </div>
      )}
    </div>
  );
}
