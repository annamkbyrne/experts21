# Knowledge folder: Imani, Team Architect (Meta Agent) (`team-architect`)

Imani reads this folder **before every answer**. Put documents here that are specific to this role and newer or more detailed than the shared research in `docs/`.

## What belongs here
- Change log of agents and skills created, changed or retired, and why
- Feedback on weak agent answers and the fixes tried
- Ideas for new experts or skills waiting for approval
- Notes on Claude Code subagent/skill features and limits

## How to add documents
- Use Markdown (`.md`), plain text, or CSV where possible. Agents read text reliably; PDFs and images may not parse.
- Start each file with a title, a date (`YYYY-MM-DD`) and its source, so the agent can tell what's current.
- Name files descriptively, e.g. `2027-01-15-venue-quote-norton-museum.md`.
- Put shared, team-wide facts in `docs/` instead, and role-specific detail here.
- Never store passwords, API keys, or unredacted personal data about members.
