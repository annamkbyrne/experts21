// Offline smoke test for the Netlify Functions. Runs the real handlers and the real Anthropic SDK,
// but replaces the network with a fake Claude API, so it needs no API key and costs nothing.
//   npm test
import assert from "node:assert/strict";

const calls: { url: string; headers: Record<string, string>; body: any }[] = [];
const realFetch = globalThis.fetch;

function sse(events: object[]): Response {
  const text = events.map((e: any) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join("");
  return new Response(text, { status: 200, headers: { "content-type": "text/event-stream" } });
}
const usage = { input_tokens: 12, output_tokens: 5, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (!url.startsWith("https://api.anthropic.com")) return realFetch(input, init);
  const headers = Object.fromEntries(new Headers(init?.headers).entries());
  const body = JSON.parse(String(init?.body));
  calls.push({ url, headers, body });
  const base = { id: "msg_test", type: "message", role: "assistant", model: body.model, stop_sequence: null };
  if (body.stream) {
    return sse([
      { type: "message_start", message: { ...base, content: [], stop_reason: null, usage } },
      { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Hello from " } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: body.model } },
      { type: "content_block_stop", index: 0 },
      { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 5 } },
      { type: "message_stop" },
    ]);
  }
  // non-streaming = routing call with structured output
  const plan = { summary: "Needs events and finance.", experts: [
    { agent: "events-producer", brief: "Plan it." }, { agent: "cfo-financial-modeler", brief: "Cost it." },
    { agent: "not-a-real-agent", brief: "x" }, { agent: "orchestrator", brief: "x" } ] };
  return Response.json({ ...base, content: [{ type: "text", text: JSON.stringify(plan) }], stop_reason: "end_turn", usage });
}) as typeof fetch;

const { default: chat } = await import("../netlify/functions/chat.mts");
const { default: route } = await import("../netlify/functions/route.mts");
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://localhost${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const readEvents = async (res: Response) => (await res.text()).trim().split("\n").map((l) => JSON.parse(l));
let passed = 0;
const ok = (name: string) => { passed++; console.log(`  ✓ ${name}`); };

// 1. missing key → clear 500
delete process.env.ANTHROPIC_API_KEY;
let res = await chat(post("/api/chat", { agent: "events-producer", messages: [{ role: "user", content: "hi" }] }));
assert.equal(res.status, 500);
assert.match((await res.json()).error, /ANTHROPIC_API_KEY is not set/);
ok("missing ANTHROPIC_API_KEY returns a clear error");

process.env.ANTHROPIC_API_KEY = "sk-test-not-real";

// 2. validation
res = await chat(post("/api/chat", { agent: "nobody", messages: [{ role: "user", content: "hi" }] }));
assert.equal(res.status, 400); ok("unknown agent rejected");
res = await chat(post("/api/chat", { agent: "events-producer", messages: [{ role: "assistant", content: "hi" }] }));
assert.equal(res.status, 400); ok("conversation must end with a user message");
res = await chat(new Request("http://localhost/api/chat", { method: "GET" }));
assert.equal(res.status, 405); ok("GET rejected");

// 3. password protection
process.env.APP_PASSWORD = "letmein";
res = await chat(post("/api/chat", { agent: "events-producer", messages: [{ role: "user", content: "hi" }] }));
assert.equal(res.status, 401); ok("APP_PASSWORD required when set");
res = await chat(post("/api/chat", { agent: "events-producer", messages: [{ role: "user", content: "hi" }] }, { "x-app-password": "wrong" }));
assert.equal(res.status, 401); ok("wrong password rejected");
const auth = { "x-app-password": "letmein" };

// 4. sonnet agent: streaming, fallbacks, caching, knowledge in prompt
res = await chat(post("/api/chat", { agent: "events-producer", messages: [{ role: "user", content: "Plan a meetup" }] }, auth));
assert.equal(res.status, 200);
let events = await readEvents(res);
assert.deepEqual(events.map((e) => e.type), ["start", "text", "text", "done"]);
assert.equal(events.filter((e) => e.type === "text").map((e) => e.text).join(""), "Hello from claude-sonnet-5-5");
let call = calls.at(-1)!;
assert.equal(call.body.model, "claude-sonnet-5-5");
assert.equal(call.body.fallbacks, "default");
assert.match(call.headers["anthropic-beta"] ?? "", /server-side-fallback-2026-07-01/);
assert.equal(call.body.output_config.effort, "medium");
assert.equal(call.body.system.length, 2);
assert.ok(call.body.system.every((b: any) => b.cache_control?.type === "ephemeral"));
assert.match(call.body.system[0].text, /docs\/08-risks\.md/);
assert.match(call.body.system[1].text, /Jasmine/);
assert.match(call.body.system[1].text, /<skill name="event-budgeting">/);
assert.match(call.body.system[1].text, /knowledge\/events-producer\/README\.md/);
assert.ok(!("thinking" in call.body), "thinking left at the model default (adaptive)");
ok("sonnet agent streams, with fallbacks, effort, caching, skills and knowledge");

// 5. opus agent with a PDF in its knowledge folder
res = await chat(post("/api/chat", { agent: "lead-venture-strategist", messages: [{ role: "user", content: "Grant?" }] }, auth));
await readEvents(res);
call = calls.at(-1)!;
assert.equal(call.body.model, "claude-opus-5-5");
assert.match(call.body.system[1].text, /Danielle-Lead-Venture-Strategist-Knowledge-Folder\.pdf/);
const firstContent = call.body.messages[0].content;
if (Array.isArray(firstContent) && firstContent[0]?.type === "document") {
  assert.equal(firstContent[0].source.media_type, "application/pdf");
  assert.equal(firstContent[0].cache_control?.type, "ephemeral");
  assert.equal(firstContent.at(-1).text, "Grant?");
  ok("opus agent gets its PDF as a native, cached document (text extraction was garbled)");
} else {
  assert.match(call.body.system[1].text, /D-004 \S? ?Structure for capital and grant programs/);
  ok("opus agent includes its PDF knowledge as clean text (Decision D-004)");
}

// 6. haiku agent: no fallbacks (unsupported)
res = await chat(post("/api/chat", { agent: "competitive-intelligence-analyst", messages: [{ role: "user", content: "Prices?" }] }, auth));
await readEvents(res);
call = calls.at(-1)!;
assert.equal(call.body.model, "claude-haiku-5-5");
assert.ok(!("fallbacks" in call.body));
ok("haiku agent runs without fallbacks");

// 7. team flow: route → expert → synthesis
res = await route(post("/api/route", { question: "Plan our first event" }, auth));
assert.equal(res.status, 200);
const plan = await res.json();
assert.deepEqual(plan.experts.map((e: any) => e.agent), ["events-producer", "cfo-financial-modeler"]);
assert.equal(plan.experts[0].firstName, "Jasmine");
call = calls.at(-1)!;
assert.equal(call.body.model, "claude-opus-5-5");
assert.equal(call.body.output_config.format.type, "json_schema");
assert.match(call.body.system[2].text, /choose the experts/);
ok("routing returns only valid experts (drops unknown names and the orchestrator)");

res = await chat(post("/api/chat", { mode: "expert", agent: "cfo-financial-modeler", question: "Plan our first event", brief: "Cost it." }, auth));
await readEvents(res);
call = calls.at(-1)!;
assert.equal(call.body.output_config.effort, "low");
assert.match(call.body.system[2].text, /part of a team answer/);
assert.match(call.body.messages[0].content, /Cost it\./);
ok("expert mode sends the brief with lean settings");

res = await chat(post("/api/chat", { mode: "synthesis", question: "Plan our first event",
  reports: [{ agent: "events-producer", text: "Venue A." }, { agent: "cfo-financial-modeler", text: "$1,550." }],
  history: [{ role: "user", content: "Earlier Q" }, { role: "assistant", content: "Earlier A" }] }, auth));
events = await readEvents(res);
assert.equal(events.at(-1).type, "done");
call = calls.at(-1)!;
assert.equal(call.body.model, "claude-opus-5-5");
assert.match(call.body.system[1].text, /Octavia/);
assert.match(call.body.system[2].text, /synthesize the team's answer/);
assert.equal(call.body.messages.length, 3);
assert.match(call.body.messages[2].content, /<report agent="cfo-financial-modeler" name="Patricia"/);
ok("synthesis streams Octavia's combined answer with reports and history");

console.log(`\nAll ${passed} smoke checks passed.`);
