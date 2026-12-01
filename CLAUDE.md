# experts21: Expert advisory team

This project is a team of AI expert advisors (Claude Code subagents and skills) for a consultant building an **online-first business that empowers Black women in business at every stage**. The business serves members worldwide and runs in-person events in **Palm Beach County, Florida**.

- **Research (shared context):** `docs/`. Start at `docs/README.md`. Topics: market, customers, competitors, costs, permits, staffing, marketing, risks.
- **Roster & skills map:** `docs/expert-roster.md` (who does what, which skills each agent uses, file mapping).
- **Agents:** `.claude/agents/` (33 subagents). **Skills:** `.claude/skills/` (42 skills).
- **Knowledge folders:** `knowledge/<agent-name>/`. Each agent reads its own folder before every answer. Drop role-specific documents there (see `knowledge/README.md`).
- **Brains & personas:** each agent has a model (opus/sonnet/haiku) and a persona (name, voice, style). See `docs/agent-brains.md`.

## How to use the team
| Want | Do |
|---|---|
| One combined answer from several experts | `/ask-the-experts [question]`, or "Use the orchestrator to …" |
| A specific expert | "Ask the cfo-financial-modeler …", or @-mention the agent |
| Let Claude decide | Just ask. Claude delegates using each agent's description |
| Run a whole session as the orchestrator | `claude --agent orchestrator` |
| Add or improve an agent or skill | "Use the team-architect to …" |

Example prompts: `docs/how-to-talk-to-your-experts.md`. Web app (chat with the team in a browser): `web/` (see `web/README.md`). It reads `.claude/`, `knowledge/` and `docs/` at build time, so redeploy after changing them.

The **orchestrator** routes the question to 2–6 experts, briefs them in parallel, has them cross-check each other, resolves conflicts, and returns one answer with an action plan and the items that need human review. Experts are advisory: they read and research, and don't edit files or spawn other agents.

## The team
| Dept | Subagent | Name | Brain | Use for |
|---|---|---|---|---|
| Coordination | `orchestrator` | Octavia | opus | Any multi-expert question → one combined answer |
| Maintenance | `team-architect` | Imani | opus | Creating, improving and validating agents and skills |
| Strategy | `lead-venture-strategist` | Danielle | opus | Strategy, positioning, go/no-go, trade-offs |
| Strategy | `black-women-entrepreneurship-expert` | Nia | sonnet | Audience authenticity, lived-experience context |
| Strategy | `market-research-analyst` | Grace | sonnet | Market sizing, interviews, surveys, personas |
| Strategy | `competitive-intelligence-analyst` | Kendra | haiku | Competitor pricing, offers, gaps |
| Strategy | `membership-model-designer` | Simone | sonnet | Tiers, pricing, revenue mix |
| Strategy | `curriculum-designer` | Toni | sonnet | Stage-based programs, cohorts, masterminds |
| Strategy | `capital-access-advisor` | Monique | sonnet | Grants, loans, CDFIs, pitch programs |
| Strategy | `procurement-certification-advisor` | Yvette | haiku | PBC SBE/OEBO, supplier diversity, RFPs |
| Operations | `operations-process-manager` | Renee | sonnet | SOPs, launch checklists, calendars |
| Operations | `events-producer` | Jasmine | sonnet | Palm Beach County events end to end |
| Operations | `member-success-manager` | Tamara | sonnet | Onboarding, engagement, moderation, churn |
| Operations | `local-partnerships-lead` | Tasha | haiku | PBC partner organizations, co-hosting |
| Operations | `global-expansion-advisor` | Adaeze | sonnet | International members, chapters, regional pricing |
| Operations | `people-hr-advisor` | Lorraine | sonnet | Hiring, roles, classification, FL employer rules |
| Finance | `cfo-financial-modeler` | Patricia | opus | Budgets, unit economics, break-even, runway |
| Finance | `tax-accounting-advisor` | Denise | opus | Sales/admissions tax, BTRs, VAT, bookkeeping |
| Finance | `sponsorship-sales-lead` | Brianna | sonnet | Sponsor packages, prospects, renewals |
| Finance | `fundraising-nonprofit-advisor` | Gwendolyn | opus | Funding the venture, 501(c)(3) arm |
| Legal | `civil-rights-eligibility-counsel` | Marcia | opus | § 1981 / *Fearless Fund*, program eligibility |
| Legal | `formation-contracts-counsel` | Evelyn | opus | LLC, terms, contracts, trademarks |
| Legal | `regulatory-compliance-specialist` | Carla | opus | Permits, sweepstakes, FTC claims, auto-renewal, ADA |
| Legal | `privacy-data-protection-officer` | Hannah | opus | Member data, GDPR, security |
| Legal | `risk-insurance-advisor` | Rochelle | sonnet | Risk register, insurance |
| Marketing | `brand-strategist` | Zora | sonnet | Name, positioning, messaging, voice |
| Marketing | `content-video-strategist` | Maya | sonnet | YouTube-first content, podcasts |
| Marketing | `social-media-growth-manager` | Jada | sonnet | Social, newsletter, audience growth |
| Marketing | `performance-marketing-analyst` | Olivia | sonnet | Paid ads, funnels, conversion, CAC |
| Marketing | `pr-media-specialist` | Vivian | sonnet | Press, member PR, crisis comms |
| Technology | `platform-tech-architect` | Erica | sonnet | Community platform, payments, integrations |
| Technology | `web-ux-accessibility-specialist` | Aaliyah | sonnet | Website, checkout, WCAG/ADA |
| Technology | `analytics-ai-automation-engineer` | Naomi | sonnet | KPIs, dashboards, automations; maintains `docs/` |

## Ground rules (apply to everyone)
- **Centered, not restricted:** center Black women in mission, content and marketing, but keep eligibility for paid memberships, contests, grants and awards open to all. The 11th Circuit *Fearless Fund* ruling binds Florida (`docs/08-risks.md`).
- **Not legal or tax advice:** legal, tax, insurance and money commitments go to a human, attorney or CPA for review.
- **Cite and verify:** tag claims [Sourced]/[Estimate]/[Unverified]. Re-check prices, fees and laws before relying on them.
- **No external actions** (publish, send, sign, pay, file) without explicit human approval.
- Record decisions and updated facts in `docs/`, not only in chat.

## Maintaining the team
- Change agents and skills through `team-architect`. Keep `docs/expert-roster.md` and the table above in sync.
- Validate after every change: `python3 .claude/skills/agent-skill-authoring/scripts/validate_team.py`
- Every agent needs a `model:` line, a unique persona name, and a `knowledge/<name>/README.md`. Keep `docs/agent-brains.md` in sync.
- Conventions: kebab-case names; experts preload the 5 core skills plus role skills; expert agents set `disallowedTools: Agent, Edit, Write, NotebookEdit`; never set `disable-model-invocation` on a preloaded skill. The team stays between 10 and 50 agents.
