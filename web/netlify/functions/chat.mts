// POST /api/chat: streams one agent's answer as newline-delimited JSON events.
//   { mode: "chat",      agent, messages }                      normal 1:1 chat with an expert
//   { mode: "expert",    agent, question, brief }               one expert's part of a team answer
//   { mode: "synthesis", question, reports, history? }          orchestrator combines the team's reports
// Events: {"type":"start"} {"type":"text","text":"..."} {"type":"done",...} {"type":"error","message":"..."}
// Netlify streaming functions stop after 60 seconds, so team answers are split into several calls.
import type { Config } from "@netlify/functions";
import type Anthropic from "@anthropic-ai/sdk";
import {
  EFFORT, MAX_TOKENS, ORCHESTRATOR, HttpError, type Mode,
  checkAccess, cleanMessages, friendlyError, getAgent, getClient, json, readJson,
  requireString, supportsFallback, systemFor, agents, LIMITS, withKnowledgePdfs,
} from "../../server/team.ts";

export const config: Config = { path: "/api/chat" };

function buildRequest(body: Record<string, unknown>) {
  const mode = (body.mode ?? "chat") as Mode;
  if (!["chat", "expert", "synthesis"].includes(mode)) throw new HttpError(400, "Unknown mode.");

  if (mode === "chat") {
    const agent = getAgent(body.agent);
    return { mode, agent, messages: cleanMessages(body.messages) };
  }
  if (mode === "expert") {
    const agent = getAgent(body.agent);
    if (agent.name === ORCHESTRATOR) throw new HttpError(400, "The orchestrator can't be an expert.");
    const question = requireString(body.question, "question");
    const brief = requireString(body.brief, "brief");
    return {
      mode, agent,
      messages: [{ role: "user", content: `Consultant's question:\n${question}\n\nYour brief from Octavia (orchestrator):\n${brief}` }] as Anthropic.MessageParam[],
    };
  }
  // synthesis
  const agent = getAgent(ORCHESTRATOR);
  const question = requireString(body.question, "question");
  if (!Array.isArray(body.reports) || body.reports.length === 0) throw new HttpError(400, "reports are required.");
  const reports = body.reports.slice(0, LIMITS.maxExpertsPerQuestion + 1).map((r) => {
    const a = getAgent((r as { agent?: unknown }).agent);
    const text = requireString((r as { text?: unknown }).text, "report text");
    return `<report agent="${a.name}" name="${a.firstName}" role="${a.title}">\n${text}\n</report>`;
  });
  const history = Array.isArray(body.history) && body.history.length
    ? cleanMessages([...body.history, { role: "user", content: "(next question)" }]).slice(0, -1)
    : [];
  return {
    mode, agent,
    messages: [...history, { role: "user", content: `Consultant's question:\n${question}\n\nExpert reports:\n\n${reports.join("\n\n")}` }] as Anthropic.MessageParam[],
  };
}

export default async (req: Request) => {
  let built;
  try {
    checkAccess(req);
    built = buildRequest(await readJson(req));
    getClient(); // fail fast with a clear message if the key is missing
  } catch (err) {
    const { status, message } = friendlyError(err);
    return json({ error: message }, status);
  }
  const { mode, agent, messages } = built;
  const client = getClient();
  const params = {
    model: agent.model,
    max_tokens: MAX_TOKENS[mode],
    system: systemFor(agent, mode),
    messages: withKnowledgePdfs(agent, messages),
    output_config: { effort: EFFORT[mode] },
  } satisfies Anthropic.MessageCreateParams;

  // Opus/Sonnet 5.5: opt into server-side refusal fallbacks ("default" routes by refusal category).
  const stream = supportsFallback(agent.model)
    ? client.beta.messages.stream({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" })
    : client.messages.stream(params);

  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: Record<string, unknown>) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      try {
        send({ type: "start", agent: agent.name, model: agent.model });
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            send({ type: "text", text: event.delta.text });
          }
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === "refusal") {
          send({ type: "text", text: "\n\n_The model declined to answer this request._" });
        } else if (final.stop_reason === "max_tokens") {
          send({ type: "text", text: "\n\n_(Answer reached its length limit. Ask a follow-up to continue.)_" });
        }
        const u = final.usage;
        send({
          type: "done", stopReason: final.stop_reason, servedBy: final.model,
          usage: { input: u.input_tokens, output: u.output_tokens, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 },
        });
      } catch (err) {
        send({ type: "error", message: friendlyError(err).message });
      } finally {
        controller.close();
      }
    },
    cancel() { stream.abort(); },
  });

  return new Response(body, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-agent": agents[agent.name].name },
  });
};
