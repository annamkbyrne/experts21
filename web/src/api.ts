// Browser-side API client. Talks only to our own Netlify Functions; the Claude API key never reaches the browser.
export interface PublicAgent {
  name: string; id: string; department: string; title: string; firstName: string;
  voice: string; workingStyle: string; modelAlias: string; model: string;
  description: string; color: string; knowledgeFiles: string[];
}
export interface ChatTurn { role: "user" | "assistant"; content: string }
export interface StreamEvent { type: "start" | "text" | "done" | "error"; text?: string; message?: string; [k: string]: unknown }
export interface RoutePlan { summary: string; experts: { agent: string; firstName: string; title: string; brief: string }[] }

const PASSWORD_KEY = "experts21.password";
export class AuthError extends Error {}

export const getPassword = () => localStorage.getItem(PASSWORD_KEY) ?? "";
export const setPassword = (p: string) => (p ? localStorage.setItem(PASSWORD_KEY, p) : localStorage.removeItem(PASSWORD_KEY));

function headers(): HeadersInit {
  const h: Record<string, string> = { "content-type": "application/json" };
  const p = getPassword();
  if (p) h["x-app-password"] = p;
  return h;
}

async function errorFrom(res: Response): Promise<Error> {
  let message = `Request failed (${res.status}).`;
  try { message = ((await res.json()) as { error?: string }).error ?? message; } catch { /* not JSON */ }
  if (res.status === 401) return new AuthError(message);
  if (res.status === 404) return new Error("The /api functions weren't found. Locally, run `netlify dev` from the repo root instead of `npm run dev`.");
  return new Error(message);
}

/** POST to a streaming endpoint and call onEvent for each NDJSON event. Resolves true if the stream finished cleanly. */
export async function streamNdjson(url: string, body: unknown, onEvent: (e: StreamEvent) => void, signal?: AbortSignal): Promise<boolean> {
  const res = await fetch(url, { method: "POST", headers: headers(), body: JSON.stringify(body), signal });
  if (!res.ok || !res.body) throw await errorFrom(res);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "", finished = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line) continue;
      const event = JSON.parse(line) as StreamEvent;
      if (event.type === "done") finished = true;
      if (event.type === "error") throw new Error(event.message ?? "The server reported an error.");
      onEvent(event);
    }
  }
  return finished;
}

export async function routeQuestion(question: string, history: ChatTurn[], signal?: AbortSignal): Promise<RoutePlan> {
  const res = await fetch("/api/route", { method: "POST", headers: headers(), body: JSON.stringify({ question, history }), signal });
  if (!res.ok) throw await errorFrom(res);
  return (await res.json()) as RoutePlan;
}

export const CUT_OFF_NOTE = "\n\n_(The response was cut off, probably by Netlify's 60-second function limit. Ask a shorter or follow-up question.)_";
