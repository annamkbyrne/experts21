// POST /api/route  { question, history? }
// Step 1 of "Ask the whole team": the orchestrator (Octavia) picks the experts and writes their briefs.
// Returns JSON: { summary, experts: [{ agent, firstName, title, brief }] }
import type { Config } from "@netlify/functions";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import {
  EFFORT, MAX_TOKENS, ORCHESTRATOR, LIMITS, agents, expertNames,
  checkAccess, cleanMessages, friendlyError, getAgent, getClient, json, readJson, requireString, systemFor, withKnowledgePdfs,
} from "../../server/team.ts";

export const config: Config = { path: "/api/route" };

const RoutingPlan = z.object({
  summary: z.string().describe("One sentence: what the question is really deciding and why these experts."),
  experts: z.array(z.object({
    agent: z.string().describe("Exact agent name from the list"),
    brief: z.string().describe("Self-contained brief for this expert"),
  })),
});

export default async (req: Request) => {
  try {
    checkAccess(req);
    const body = await readJson(req);
    const question = requireString(body.question, "question");
    const history = Array.isArray(body.history) && body.history.length
      ? cleanMessages([...body.history, { role: "user", content: "(next question)" }]).slice(0, -1)
      : [];
    const orchestrator = getAgent(ORCHESTRATOR);
    const client = getClient();

    const response = await client.messages.parse({
      model: orchestrator.model,
      max_tokens: MAX_TOKENS.route,
      system: systemFor(orchestrator, "route"),
      messages: withKnowledgePdfs(orchestrator, [...history, { role: "user", content: `Consultant's question:\n${question}` }]),
      output_config: { effort: EFFORT.route, format: zodOutputFormat(RoutingPlan) },
    });

    // Keep only valid, distinct experts; fall back to the strategist if routing came back empty.
    const seen = new Set<string>();
    const experts = (response.parsed_output?.experts ?? [])
      .filter((e) => expertNames.includes(e.agent) && !seen.has(e.agent) && seen.add(e.agent))
      .slice(0, LIMITS.maxExpertsPerQuestion)
      .map((e) => ({ agent: e.agent, firstName: agents[e.agent].firstName, title: agents[e.agent].title, brief: e.brief.trim() || question }));
    if (!experts.length) {
      const a = agents["lead-venture-strategist"] ?? agents[expertNames[0]];
      experts.push({ agent: a.name, firstName: a.firstName, title: a.title, brief: question });
    }
    return json({ summary: response.parsed_output?.summary ?? "", experts });
  } catch (err) {
    const { status, message } = friendlyError(err);
    return json({ error: message }, status);
  }
};
