---
name: agent-skill-authoring
description: Create, update and validate Claude Code project subagents (.claude/agents/*.md) and skills (.claude/skills/<name>/SKILL.md) for the experts21 team, following team conventions. Use when adding, improving, renaming or retiring an agent or skill.
user-invocable: false
---

# Agent & skill authoring

## Subagent files: `.claude/agents/<name>.md`
- Frontmatter starts on line 1. Required: `name` (lowercase-hyphens, unique, no `:`) and `description` (when to delegate; keep it short, since all descriptions share a 15K-token budget).
- Team conventions: `skills:` lists the 5 core skills + role skills (max 32 preloaded). `color` by department (strategy purple, operations orange, finance green, legal red, marketing pink, technology cyan, orchestrator blue, meta yellow).
- Experts are advisory: `disallowedTools: Agent, Edit, Write, NotebookEdit`. Only the orchestrator gets `Agent`. Only meta and the knowledge-base maintainer write files.
- `model:` is required on this team. Use `opus` for deep strategy, legal and finance judgment (and coordination or maintenance); `sonnet` for most specialist work; `haiku` for fast, simple lookups. Record the choice and reason in `docs/agent-brains.md`.
- Body = system prompt: first line `Roster ID: XXX-NN`, then role, a **Your persona** section (unique first name, voice, working style, sign-off), a **Before every answer: read your knowledge folder** section pointing to `knowledge/<name>/`, then focus, key docs, how you work, boundaries. Return output in the structured-reporting format.
- Every agent has a knowledge folder, `knowledge/<name>/README.md`, saying what documents belong there. Create it with the agent, and list it in `knowledge/README.md`.

## Skill files: `.claude/skills/<skill-name>/SKILL.md`
- Directory name = skill name (lowercase-hyphens). Frontmatter: `name`, `description` (key use case first; description + `when_to_use` ≤ 1,536 chars).
- Never set `disable-model-invocation: true` on a skill that agents preload. Use `user-invocable: false` for background-knowledge skills.
- Keep the body concise (< 500 lines). Put long references in supporting files linked from SKILL.md.
- Entry-point task skills can use `context: fork` + `agent: <name>`.

## Change procedure
1. Check `docs/expert-roster.md` for overlap. Reuse or extend existing skills before creating new ones.
2. Write or update files. Wire skills into every agent that needs them (both directions).
3. Update `docs/expert-roster.md` (roster, skills map, per-agent table, implementation map), `docs/agent-brains.md` (model, name, voice, style), `knowledge/README.md`, and the team table in `CLAUDE.md`.
4. Validate: `python3 .claude/skills/agent-skill-authoring/scripts/validate_team.py` (and `claude plugin validate .claude/agents` / `.claude/skills` if the CLI is available).
5. Report what changed and why. Don't delete agents or skills without explicit human confirmation.

## Improving an agent or skill
Gather evidence (failed or weak answers, user feedback, overlaps) → diagnose (description not triggering? missing knowledge? wrong tools? too long?) → make the smallest effective edit → re-validate → log the change in the report.
