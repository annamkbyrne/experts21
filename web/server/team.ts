// Server-only helpers shared by the Netlify Functions: team data, prompt assembly,
// request validation, auth and the Claude client. Never imported by the browser bundle.
import { timingSafeEqual } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import teamData from "./generated/team.json" with { type: "json" };

// ---------------------------------------------------------------- types & data
export interface KnowledgeDoc { path: string; text: string }
export interface KnowledgePdf { path: string; pages: number; data: string }
export interface Agent {
  name: string; id: string; department: string; title: string; firstName: string;
  voice: string; workingStyle: string; modelAlias: string; model: string; description: string;
  systemPrompt: string; skills: string[]; knowledge: KnowledgeDoc[]; knowledgePdfs: KnowledgePdf[];
}
interface Skill { name: string; description: string; body: string }
interface TeamData { agents: Record<string, Agent>; skills: Record<string, Skill>; docs: KnowledgeDoc[] }

const team = teamData as unknown as TeamData;
export const ORCHESTRATOR = "orchestrator";
export const agents = team.agents;
export const expertNames = Object.keys(agents).filter((n) => n !== ORCHESTRATOR && n !== "team-architect");

// ---------------------------------------------------------------- limits
export const LIMITS = {
  maxMessages: 40,          // per conversation sent to the API
  maxCharsPerMessage: 20_000,
  maxTotalChars: 120_000,
  maxExpertsPerQuestion: 5,
};
export type Mode = "chat" | "expert" | "synthesis";
export const MAX_TOKENS: Record<Mode | "route", number> = { chat: 8000, expert: 3000, synthesis: 6000, route: 2000 };
// Effort trades depth for speed. Netlify streaming functions stop after 60 seconds, so team calls run leaner.
export const EFFORT: Record<Mode | "route", "low" | "medium"> = { chat: "medium", expert: "low", synthesis: "medium", route: "low" };

// ---------------------------------------------------------------- prompt assembly
const doc = (d: KnowledgeDoc) => `<document path="${d.path}">\n${d.text}\n</document>`;

// Block 1 is identical for every agent, so it is cached once per model and shared across the team.
const SHARED_DOCS_BLOCK =
  "# Shared research for the experts21 team (docs/)\n\n" +
  "Every expert on the experts21 advisory team receives this shared research. " +
  "Your own role instructions follow after it.\n\n" +
  team.docs.map(doc).join("\n\n");

function webAppNote(a: Agent): string {
  return `## Running in the experts21 web app
You're answering in a chat web app, not in Claude Code. Here you have no tools: you can't open files, browse the web, or start other agents. Everything your instructions tell you to read is already included in this prompt: the shared research in docs/ (above), your preloaded skills, and your knowledge folder knowledge/${a.name}/ (below). Treat them as already read. When your instructions say to check your knowledge folder first, use the copy below, and tell the user which documents you relied on when they ask. Because you can't browse, tag anything time-sensitive that isn't in these documents as [Unverified]. Keep answers focused (about 600 words at most) unless the user asks for more depth.`;
}

function agentBlock(a: Agent): string {
  const skills = a.skills.map((s) => team.skills[s]).filter(Boolean)
    .map((s) => `<skill name="${s.name}">\n${s.body}\n</skill>`).join("\n\n");
  const onlyReadme = !a.knowledgePdfs.length && a.knowledge.every((k) => k.path.endsWith("/README.md"));
  const pdfNote = a.knowledgePdfs.length
    ? "\n\nThese PDFs from your knowledge folder are attached as documents at the start of the conversation: " +
      a.knowledgePdfs.map((p) => `${p.path} (${p.pages} pages)`).join(", ") + "."
    : "";
  const knowledge = (a.knowledge.length
    ? a.knowledge.map(doc).join("\n\n") + (onlyReadme ? "\n\n(The folder holds only its README: no role-specific knowledge on file yet.)" : "")
    : "(The knowledge folder is empty.)") + pdfNote;
  return [
    `# Your role: ${a.firstName}, ${a.title} (\`${a.name}\`)`,
    a.systemPrompt,
    webAppNote(a),
    `# Your preloaded skills\n\n${skills}`,
    `# Your knowledge folder (knowledge/${a.name}/)\n\n${knowledge}`,
  ].join("\n\n");
}

const EXPERT_MODE = `## This turn: you're part of a team answer
Octavia, the orchestrator, brought you in alongside other experts. Answer the brief from your role only, in the structured-reporting format, in about 350 words or fewer. Lead with your bottom line, and end with **Hand-offs** naming which other experts should weigh in and on what. The app runs the other experts; don't simulate them.`;

const SYNTHESIS_MODE = `## This turn: synthesize the team's answer
The app has already run the experts you chose; their reports are in the user message. Write ONE combined answer in your combined-answer format. Integrate, don't concatenate. Show where experts disagreed and how you resolve it (or flag it as a decision for the consultant), and keep legal and tax items under Needs human review. Credit only experts whose reports appear in the message, by first name and role. Keep it under about 700 words unless asked for more.`;

export function systemFor(a: Agent, mode: Mode | "route"): Anthropic.TextBlockParam[] {
  const blocks: Anthropic.TextBlockParam[] = [
    { type: "text", text: SHARED_DOCS_BLOCK, cache_control: { type: "ephemeral" } },
    { type: "text", text: agentBlock(a), cache_control: { type: "ephemeral" } },
  ];
  if (mode === "expert") blocks.push({ type: "text", text: EXPERT_MODE });
  if (mode === "synthesis") blocks.push({ type: "text", text: SYNTHESIS_MODE });
  if (mode === "route") blocks.push({ type: "text", text: routingInstructions() });
  return blocks;
}

function routingInstructions(): string {
  const roster = expertNames.map((n) => {
    const a = agents[n];
    return `- ${n}: ${a.firstName}, ${a.title}. ${a.description}`;
  }).join("\n");
  return `## This turn: choose the experts
In the web app, you don't spawn agents yourself. Pick the experts and write their briefs; the app runs them in parallel and then asks you to synthesize. Follow your expert-routing rules, including the mandatory add-ons (money, eligibility, contracts, tax, public claims). Choose 2 to ${LIMITS.maxExpertsPerQuestion} experts; use 1 only for a narrow single-domain question. Each brief must stand alone: the question, the expert's specific angle, constraints, and what the others are covering.

Use these exact agent names:
${roster}`;
}

/**
 * PDFs whose text couldn't be extracted cleanly at build time are sent as native PDF documents,
 * which Claude reads directly. They go at the start of the first user message so the prefix is stable
 * and cacheable (breakpoints: shared docs, agent block, last PDF = 3 of the 4 allowed).
 */
export function withKnowledgePdfs(a: Agent, messages: Anthropic.MessageParam[]): Anthropic.MessageParam[] {
  if (!a.knowledgePdfs.length) return messages;
  const docs: Anthropic.ContentBlockParam[] = a.knowledgePdfs.map((p, i) => ({
    type: "document",
    source: { type: "base64", media_type: "application/pdf", data: p.data },
    title: p.path,
    ...(i === a.knowledgePdfs.length - 1 ? { cache_control: { type: "ephemeral" as const } } : {}),
  }));
  const [first, ...rest] = messages;
  const text = typeof first.content === "string" ? [{ type: "text" as const, text: first.content }] : first.content;
  return [{ ...first, content: [...docs, ...text] } as Anthropic.MessageParam, ...rest];
}

// ---------------------------------------------------------------- validation
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export function getAgent(name: unknown): Agent {
  if (typeof name !== "string" || !Object.hasOwn(agents, name)) throw new HttpError(400, "Unknown agent.");
  return agents[name];
}

export function cleanMessages(raw: unknown): Anthropic.MessageParam[] {
  if (!Array.isArray(raw) || raw.length === 0) throw new HttpError(400, "messages must be a non-empty array.");
  const msgs = raw.slice(-LIMITS.maxMessages);
  while (msgs.length && (msgs[0] as { role?: string }).role !== "user") msgs.shift(); // must start with a user turn
  let total = 0;
  const out: Anthropic.MessageParam[] = [];
  for (const m of msgs) {
    const role = (m as { role?: unknown }).role, content = (m as { content?: unknown }).content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") throw new HttpError(400, "Each message needs role user/assistant and string content.");
    if (content.length > LIMITS.maxCharsPerMessage) throw new HttpError(413, `A message is longer than ${LIMITS.maxCharsPerMessage.toLocaleString()} characters.`);
    if (!content.trim()) continue;
    if (out.length && out[out.length - 1].role === role) throw new HttpError(400, "Messages must alternate between user and assistant.");
    total += content.length;
    out.push({ role, content });
  }
  if (total > LIMITS.maxTotalChars) throw new HttpError(413, "This conversation is too long. Start a new chat.");
  if (!out.length || out[out.length - 1].role !== "user") throw new HttpError(400, "The last message must be from the user.");
  return out;
}

export function requireString(v: unknown, field: string, max = LIMITS.maxCharsPerMessage): string {
  if (typeof v !== "string" || !v.trim()) throw new HttpError(400, `${field} is required.`);
  if (v.length > max) throw new HttpError(413, `${field} is too long.`);
  return v.trim();
}

// ---------------------------------------------------------------- auth & client
export function checkAccess(req: Request): void {
  const expected = process.env.APP_PASSWORD;
  if (!expected) return; // no password configured: open access (see README)
  const given = req.headers.get("x-app-password") ?? "";
  const a = Buffer.from(given), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new HttpError(401, "Password required.");
}

let client: Anthropic | null = null;
export function getClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new HttpError(500, "ANTHROPIC_API_KEY is not set. Add it in Netlify: Site configuration → Environment variables, then redeploy.");
  }
  client ??= new Anthropic(); // reads ANTHROPIC_API_KEY from the environment
  return client;
}

// Opus 5.5 and Sonnet 5.5 support server-side refusal fallbacks; Haiku 5.5 does not.
export const supportsFallback = (model: string) => model.startsWith("claude-opus-5-5") || model.startsWith("claude-sonnet-5-5");

export function friendlyError(err: unknown): { status: number; message: string } {
  if (err instanceof HttpError) return { status: err.status, message: err.message };
  if (err instanceof Anthropic.AuthenticationError) return { status: 502, message: "Claude rejected the API key. Check ANTHROPIC_API_KEY in Netlify." };
  if (err instanceof Anthropic.PermissionDeniedError) return { status: 502, message: "This API key doesn't have access to the requested model." };
  if (err instanceof Anthropic.RateLimitError) return { status: 429, message: "Rate limited by the Claude API. Wait a moment and try again." };
  if (err instanceof Anthropic.BadRequestError) return { status: 502, message: `The Claude API rejected the request: ${err.message}` };
  if (err instanceof Anthropic.APIError) return { status: 502, message: `Claude API error${err.status ? ` ${err.status}` : ""}. Try again.` };
  console.error(err);
  return { status: 500, message: "Something went wrong on the server." };
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  if (req.method !== "POST") throw new HttpError(405, "Use POST.");
  try { return (await req.json()) as Record<string, unknown>; } catch { throw new HttpError(400, "Body must be JSON."); }
}
