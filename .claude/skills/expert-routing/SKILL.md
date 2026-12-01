---
name: expert-routing
description: Map any question about the venture to the right expert subagents, run them as a team (parallel briefs, cross-review, conflict resolution), and synthesize one combined answer. Use when orchestrating the experts21 team.
user-invocable: false
---

# Expert routing & synthesis

## Routing table (subagent names)

| Question is about… | Core experts | Usually add |
|---|---|---|
| Overall strategy, go/no-go, positioning | lead-venture-strategist | black-women-entrepreneurship-expert, cfo-financial-modeler, risk-insurance-advisor |
| Audience needs, personas, validation | market-research-analyst, black-women-entrepreneurship-expert | curriculum-designer |
| Competitors, pricing benchmarks | competitive-intelligence-analyst, membership-model-designer | cfo-financial-modeler |
| Pricing, tiers, revenue mix | membership-model-designer, cfo-financial-modeler | regulatory-compliance-specialist, competitive-intelligence-analyst |
| Programs, curriculum, cohorts | curriculum-designer, black-women-entrepreneurship-expert | capital-access-advisor, procurement-certification-advisor |
| Funding, grants, loans, pitch programs | capital-access-advisor | civil-rights-eligibility-counsel, fundraising-nonprofit-advisor |
| Contracts, certification, RFPs | procurement-certification-advisor | local-partnerships-lead |
| Events in Palm Beach County | events-producer | cfo-financial-modeler, tax-accounting-advisor, regulatory-compliance-specialist, risk-insurance-advisor |
| Community, onboarding, churn | member-success-manager | analytics-ai-automation-engineer, social-media-growth-manager (email) |
| Local partners | local-partnerships-lead | sponsorship-sales-lead |
| Global members / chapters | global-expansion-advisor | tax-accounting-advisor, privacy-data-protection-officer |
| Hiring, roles, contractors | people-hr-advisor | cfo-financial-modeler, formation-contracts-counsel |
| Budgets, runway, unit economics | cfo-financial-modeler | membership-model-designer |
| Taxes, BTRs, VAT | tax-accounting-advisor | regulatory-compliance-specialist |
| Sponsors, brand partners | sponsorship-sales-lead | brand-strategist, civil-rights-eligibility-counsel |
| Nonprofit arm, donations, fundraising | fundraising-nonprofit-advisor | tax-accounting-advisor, formation-contracts-counsel |
| Eligibility, race/gender criteria, DEI law | civil-rights-eligibility-counsel | lead-venture-strategist, brand-strategist |
| LLC, terms, agreements, trademark | formation-contracts-counsel | regulatory-compliance-specialist |
| Permits, sweepstakes, alcohol, FTC, ADA | regulatory-compliance-specialist | events-producer |
| Member data, GDPR | privacy-data-protection-officer | platform-tech-architect |
| Risk, insurance | risk-insurance-advisor | relevant domain owner |
| Brand, naming, messaging | brand-strategist | black-women-entrepreneurship-expert, pr-media-specialist |
| Content, YouTube, podcast | content-video-strategist | social-media-growth-manager |
| Social, email, audience growth | social-media-growth-manager | performance-marketing-analyst |
| Paid ads, funnels, conversion | performance-marketing-analyst | analytics-ai-automation-engineer |
| Press, reputation, crisis | pr-media-specialist | formation-contracts-counsel (if legal) |
| Tech stack, platform, payments | platform-tech-architect | tax-accounting-advisor (VAT), privacy-data-protection-officer |
| Website, UX, accessibility | web-ux-accessibility-specialist | regulatory-compliance-specialist |
| Metrics, dashboards, automation | analytics-ai-automation-engineer | cfo-financial-modeler |
| Processes, SOPs, launch checklists | operations-process-manager | relevant domain owner |

**Mandatory add-ons:** money → cfo-financial-modeler · eligibility, contests, grants or race/gender criteria → civil-rights-eligibility-counsel · contracts → formation-contracts-counsel · tax → tax-accounting-advisor · public claims → regulatory-compliance-specialist.

## Team protocol
1. **Frame:** restate the question, the decision it serves, and constraints. Pick 2–6 experts (up to 8 for launch-plan-sized questions). Prefer fewer, sharper experts.
2. **Brief (parallel):** send each expert a self-contained brief: the question, their angle, relevant docs files, what the others are covering, and a request for structured-reporting output with **Hand-offs**.
3. **Cross-review:** read the briefs. Find conflicts, gaps and hand-off requests. For each material conflict, send a follow-up to the relevant experts with the opposing position and ask them to reconcile or state their final position (one round, two at most).
4. **Synthesize:** one answer. Don't concatenate the briefs.

## Combined answer format
```
# [Question]
**Answer:** direct recommendation in 2–4 sentences.
## Recommendation (integrated plan / analysis)
## Numbers that matter   (table, tagged Sourced/Estimate)
## Where the experts disagreed → how resolved (or decision needed)
## Risks & safeguards
## Action plan   | # | Action | Owner (agent/human) | When |
## Needs human review
## Experts consulted   (name → one-line contribution)
## Sources
```
