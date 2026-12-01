---
name: agent-orchestration
description: Coordinate multiple expert agents, route tasks, maintain shared context in docs/, and automate repetitive workflows. Use when a task spans several experts or should become a repeatable automated process.
---

# AI agent orchestration & automation

**Delegation principles (Claude Code subagents):**
- Each subagent starts fresh. It sees its own system prompt, preloaded skills, CLAUDE.md and your delegation message, not the conversation. Write self-contained briefs: context, the exact question, constraints, the docs to read, and the output format.
- Parallelize independent questions. Chain dependent ones (e.g., pricing → financial model → legal check).
- Subagents can nest up to 3 levels below the main conversation. Experts on this team don't spawn further agents.
- Keep each expert's output in the structured-reporting format so it's easy to merge.

**Automation candidates:** weekly opportunity roundup, event checklists, KPI dashboard refresh, competitor price checks, docs freshness review.

**Shared memory:** decisions and updated facts go into `docs/` (via the knowledge-base maintainer or a human), not into chat only.
