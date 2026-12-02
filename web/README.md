# experts21 web app: talk to your experts

A React web app for chatting with the experts21 advisory team:

- **A sidebar listing every agent:** first name, role, personality (voice and working style) and model (opus / sonnet / haiku).
- **A chat window** for one-to-one conversations with any expert.
- **Ask the whole team:** Octavia (the orchestrator) picks 2–5 experts and writes each a brief. The experts answer in parallel, and Octavia combines their answers into one, showing where they disagreed and what needs human review.

The app reads the team from this repository **at build time**: `.claude/agents/` (prompts, models, personas), `.claude/skills/` (the skills each agent preloads), `knowledge/<agent-name>/` (each agent's knowledge folder, including PDFs) and `docs/` (shared research). Change any of those, push, and the next deploy picks it up. There's nothing to update in the app itself.

**Your Claude API key never reaches the browser.** All Claude API calls run in Netlify Functions (`web/netlify/functions/`), which read the key from the `ANTHROPIC_API_KEY` environment variable you set in Netlify. Agent prompts, skills and knowledge documents are also bundled into the functions only. The browser bundle holds just names, personas and models.

---

## Deploy to Netlify (step by step)

You need a [Netlify](https://www.netlify.com/) account (the free tier works) and a Claude API key.

### 1. Get a Claude API key
1. Go to the [Claude Console](https://platform.claude.com/) and sign in.
2. Open **API keys** and choose **Create key**. Name it something like `experts21-netlify`.
3. Copy the key (it starts with `sk-ant-`). You'll paste it into Netlify in step 3. Don't put it in any file in this repo.
4. Recommended: in the Console, set a **monthly spend limit** for your organization or workspace, so a shared link can't run up a surprise bill.

### 2. Create the site from this repository
1. In Netlify, choose **Add new site → Import an existing project → GitHub**.
2. Authorize Netlify for GitHub if asked, then pick the **`experts21`** repository.
3. On the **Review configuration** screen, **leave the build settings as Netlify fills them in.** They come from `netlify.toml` at the root of this repo:
   - Base directory: `web`
   - Build command: `npm run build`
   - Publish directory: `web/dist`
   - Functions directory: `web/netlify/functions`
4. Branch to deploy: `main`.

### 3. Add your API key as an environment variable
You can do this on the same screen (**Add environment variables**) or afterwards in **Site configuration → Environment variables → Add a variable**:

| Key | Value | Notes |
|---|---|---|
| `ANTHROPIC_API_KEY` | your `sk-ant-…` key | **Required.** Scope: at least **Functions**. If your plan offers **Contains secret values**, tick it. |
| `APP_PASSWORD` | a password you choose | **Strongly recommended.** Without it, anyone who finds your site's URL can chat with your experts, and the usage is billed to your API key. With it, the app asks for the password once per browser. |

### 4. Deploy
- Choose **Deploy**. The first build takes about a minute.
- If you added or changed environment variables after a deploy, go to **Deploys → Trigger deploy → Deploy site** so the functions pick them up.

### 5. Try it
1. Open your site's URL (something like `https://your-site-name.netlify.app`).
2. If you set `APP_PASSWORD`, enter it when asked.
3. Click an expert in the sidebar (try Danielle, the Lead Venture Strategist, who has a PDF in her knowledge folder) and ask a question. Or stay on **Ask the whole team** and ask something cross-functional, such as "Should our first event be free or $35?"

### Updating the team later
- Edit agents or skills, add documents to `knowledge/<agent-name>/`, or update `docs/`, then push to `main`. Netlify rebuilds and redeploys automatically.
- Knowledge folders: Markdown, text, CSV, JSON and YAML are included as-is. PDFs are converted to text at build time when that works cleanly. If a PDF's text can't be extracted cleanly (some PDFs use fonts without proper character maps), the app sends the PDF itself to Claude, which reads it natively. That uses more tokens, so text formats are cheaper.

---

## How it works

```
Browser (React, web/src)                      Netlify Functions (web/netlify/functions)        Claude API
────────────────────────                      ─────────────────────────────────────────        ──────────
1:1 chat ── POST /api/chat {mode:"chat"} ───▶ chat.mts: builds the agent's prompt ───────────▶ streams the answer
                                                (docs + role + skills + knowledge)
Ask the whole team:
  1. POST /api/route ───────────────────────▶ route.mts: Octavia picks experts + briefs ──────▶ structured JSON
  2. POST /api/chat {mode:"expert"} ×2–5 ───▶ chat.mts: each expert answers its brief ───────▶ streamed, in parallel
  3. POST /api/chat {mode:"synthesis"} ─────▶ chat.mts: Octavia combines the reports ────────▶ streamed
```

- **Models:** each agent's `model:` field maps to `opus` → `claude-opus-5-5`, `sonnet` → `claude-sonnet-5-5`, `haiku` → `claude-haiku-5-5`. Change an agent's model in its `.claude/agents/` file and redeploy.
- **Refusal fallbacks:** Opus and Sonnet agents opt into Claude's server-side fallback (`fallbacks: "default"`). If the model declines a request for safety reasons, the API retries on a fallback model in the same call. Haiku doesn't support this.
- **Prompt caching:** the shared docs and each agent's prompt are cached, so follow-up messages within about 5 minutes cost a fraction of the first one.
- **Why the team flow is three steps:** Netlify streaming functions stop after **60 seconds**. Splitting the team answer into a routing call, parallel expert calls and a synthesis call gives each step its own 60 seconds. If an answer does get cut off, the app says so.
- **Differences from Claude Code:** in the web app, experts can't browse the web, read files, or start other agents. Everything they'd normally read (docs, skills, knowledge folder) is already in their prompt, and they tag time-sensitive facts they can't verify as [Unverified]. The team-architect can suggest changes to agents but can't make them; use Claude Code for that.
- **Conversations** are saved in your browser's local storage only. "New chat" clears the current one.

## Design

Editorial "blush and noir", inspired by Create & Cultivate and Squarespace:
- a black sidebar with thin white type and outline model badges
- a blush main area with a hot-pink ticker and big condensed display headlines
- a bordered stats row, pill buttons and chips, rounded cards, and a pill composer with an arrow button

Fonts (Anton for display, Inter Tight for text) are bundled with the app via Fontsource (SIL Open Font License), so the site makes no requests to Google Fonts. Colours and fonts live in CSS variables at the top of `web/src/styles.css`. The ticker stops moving for visitors who prefer reduced motion.

## Costs (estimates)

Every request sends the agent's full context: about **31K–45K input tokens** (the shared docs are about 28K of that). The table is per message, at current API prices:

| | First message (writes the cache) | Follow-ups within ~5 min (cache hits) |
|---|---|---|
| Opus expert (e.g., Danielle, Patricia) | ≈ $0.15–$0.25 | ≈ $0.02–$0.05 |
| Sonnet expert | ≈ $0.08–$0.10 | ≈ $0.01–$0.03 |
| Haiku expert | under $0.01 | under $0.01 |
| **Ask the whole team** (routing + 2–5 experts + synthesis) | ≈ $0.40–$1.20 | ≈ $0.10–$0.40 |

Output tokens add to these (Opus $20, Sonnet $10, Haiku $0.50 per million). Check real usage in the Claude Console.

## Run it locally

```bash
cd web
npm install
npm test          # offline smoke test of the functions (fake Claude API, no key needed)
npm run build     # same build Netlify runs
```

To run the full app with the functions locally, use the [Netlify CLI](https://docs.netlify.com/cli/get-started/) from the **repo root**, with your key in your shell (never in a file you commit):

```bash
npm install -g netlify-cli
export ANTHROPIC_API_KEY=sk-ant-...   # your key
netlify dev
```

`npm run dev` inside `web/` starts the front end only. Its `/api` calls fail without `netlify dev`.

## Troubleshooting

| Symptom | Fix |
|---|---|
| "ANTHROPIC_API_KEY is not set" | Add it under **Site configuration → Environment variables** (scope must include Functions), then **Trigger deploy**. |
| "Claude rejected the API key" | The key is wrong or revoked. Create a new one in the Claude Console and update the variable, then redeploy. |
| Asked for a password you don't know | It's the `APP_PASSWORD` value in Netlify. Change it there and redeploy. |
| "The response was cut off…" | Netlify's 60-second function limit. Ask a narrower question, or ask the expert to continue. |
| "Rate limited by the Claude API" | Wait a minute. Team questions make several calls at once; check your API rate limits in the Claude Console. |
| A knowledge document isn't used | Check the deploy log for `WARN … skipped` lines. Unsupported file types (e.g., .docx) are skipped; export them to PDF, Markdown or text. |
| Build fails on Netlify | Open the deploy log. The build stops on TypeScript errors or on an agent file without `name`/`description`. Run `npm run build` in `web/` locally to reproduce. |

## Files

| Path | What it is |
|---|---|
| `netlify.toml` (repo root) | Netlify build settings: base `web`, build command, publish and functions folders, Node 22 |
| `web/scripts/build-team-data.mjs` | Build step: reads agents, skills, knowledge and docs, then writes `src/generated/agents.json` (public) and `server/generated/team.json` (functions only) |
| `web/server/team.ts` | Server-only: prompt assembly, validation, password check, Claude client |
| `web/netlify/functions/chat.mts` | `POST /api/chat`: streams an answer (chat, expert or synthesis mode) |
| `web/netlify/functions/route.mts` | `POST /api/route`: Octavia chooses experts and briefs (structured output) |
| `web/src/` | React UI (`App.tsx`, `api.ts`, `styles.css`) |
| `web/scripts/smoke-test.mts` | Offline test of the functions with a fake Claude API |
