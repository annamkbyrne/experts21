# How to Talk to Your Experts

This guide shows how to use the experts21 agent team in Claude Code. There are three ways to ask:

| You want… | Use | Who answers |
|---|---|---|
| One combined answer from several experts | `/ask-the-experts [question]` or "Use the orchestrator to…" | The **orchestrator** picks the experts, coordinates them, and merges their answers |
| A focused answer from one specialist | Name or @-mention that agent | That one expert |
| A whole working session with the team | `claude --agent orchestrator` | Every message you send goes to the orchestrator |

The full list of agents is in [`CLAUDE.md`](../CLAUDE.md) and [`expert-roster.md`](expert-roster.md).

---

## 1. Example prompts that bring several experts together

Each of these is designed to cross departments, so the orchestrator will bring in several experts, have them check each other's work, and return **one** answer. That answer includes an action plan, any disagreements between experts, and items that need human review. The "Likely experts" lists are what the orchestrator's routing table points to. It decides the final line-up itself.

### Example A: 90-day launch plan
```
/ask-the-experts Build our 90-day launch plan. We have $15,000 and the founder working full-time, with no staff. Cover what to set up legally first, which community platform to use, our founding-member offer and price, our first two Palm Beach County events, and how we'll find our first 100 paying members. End with a week-by-week checklist.
```
**Likely experts:** lead-venture-strategist, formation-contracts-counsel, platform-tech-architect, membership-model-designer, cfo-financial-modeler, events-producer, social-media-growth-manager, operations-process-manager

### Example B: Sponsor-funded pitch competition
```
/ask-the-experts A local bank wants to sponsor a $10,000 pitch competition at our first annual summit. Design the competition so it serves Black women founders, stays legally safe in Florida after the Fearless Fund ruling, and gives the sponsor a clear return on investment. Include eligibility rules, judging criteria, the sponsor package, and the budget.
```
**Likely experts:** civil-rights-eligibility-counsel, sponsorship-sales-lead, capital-access-advisor, events-producer, cfo-financial-modeler, regulatory-compliance-specialist (Florida game-promotion rules), brand-strategist

### Example C: Pricing and tiers
```
/ask-the-experts Recommend our membership tiers and prices for launch. Compare us against BossBabe, Dreamers & Doers, The 10th House and Sistahbiz. Show how many paying members we need to break even at each price, and make sure the auto-renewal and cancellation terms are compliant. Keep it under 500 words with one summary table.
```
**Likely experts:** membership-model-designer, competitive-intelligence-analyst, cfo-financial-modeler, regulatory-compliance-specialist, black-women-entrepreneurship-expert

### Example D: Opening to members outside the U.S.
```
/ask-the-experts We have 40 people on the waitlist from the UK and Nigeria. Should we open membership to them now? If yes, what changes: pricing in local currency, VAT, data privacy, event times, and how we market to them? Give me a go or no-go recommendation and the first five steps.
```
**Likely experts:** global-expansion-advisor, tax-accounting-advisor (VAT), privacy-data-protection-officer (GDPR), platform-tech-architect (payments), performance-marketing-analyst, lead-venture-strategist

### Tips for better team answers
- **Give your constraints:** budget, timeline, team size, what's already decided.
- **Say what you want back:** a word limit, a table, a checklist, or a go/no-go call.
- **Ask for a decision, not just information.** "Should we…?" and "Recommend…" get sharper answers than "Tell me about…".
- **Cost:** a team question runs several experts at once, so it takes a few minutes and costs several times more than asking one expert. A four-expert test question cost about $1.20. Use a single expert when the question is clearly in one lane.
- **Follow up:** you can reply with "Now have the cfo-financial-modeler stress-test that budget" or "Ask the civil-rights-eligibility-counsel to double-check the eligibility rules."

---

## 2. How to ask one specific expert

Use this when the question clearly belongs to one specialist. There are three ways, from lightest to strongest.

**a) Name the agent in plain language.** Claude will delegate to it:
```
Ask the cfo-financial-modeler: if we charge $39/month and 6% of members cancel each month, how many members do we need by month 12 to cover $8,000/month in costs?
```
```
Have the civil-rights-eligibility-counsel review this scholarship idea: free premium membership for 10 women founders who were turned down for a bank loan in the last year.
```
```
Use the events-producer to plan a 40-person networking brunch in Delray Beach in March with a $1,500 budget.
```

**b) @-mention the agent.** This guarantees that agent handles the task. Type `@`, start typing the name, and pick it from the list:
```
@"brand-strategist (agent)" give me 10 name ideas for the community, with a quick trademark-risk note for each
```

**c) Talk to one expert for a whole session.** Start Claude Code as that agent:
```bash
claude --agent tax-accounting-advisor
```
Every message you send then goes to that expert until you exit.

### Which expert for what (quick picks)
| Question about… | Ask |
|---|---|
| Money, budgets, break-even | `cfo-financial-modeler` |
| Prices and membership tiers | `membership-model-designer` |
| Who can join, grants, contests (legal risk) | `civil-rights-eligibility-counsel` |
| Contracts, LLC, trademarks | `formation-contracts-counsel` |
| Sales tax, business tax receipts, VAT | `tax-accounting-advisor` |
| Events in Palm Beach County | `events-producer` |
| Sponsors | `sponsorship-sales-lead` |
| Funding for members (grants, loans) | `capital-access-advisor` |
| Brand and name | `brand-strategist` |
| Social media and newsletter | `social-media-growth-manager` |
| Website and accessibility | `web-ux-accessibility-specialist` |
| Community platform and payments | `platform-tech-architect` |

The full list of 31 experts is in [`CLAUDE.md`](../CLAUDE.md).

---

## 3. How to ask the whole team

There are three ways to send a question to the orchestrator, which decides which experts it needs.

**a) The slash command (recommended).** Put it at the start of your message:
```
/ask-the-experts What are the five biggest decisions we need to make before launch, and what does the team recommend for each?
```

**b) Plain language:**
```
Use the orchestrator to review our first-year plan and tell me where the experts disagree.
```

**c) A whole session with the orchestrator:**
```bash
claude --agent orchestrator
```
Every question you ask in that session is routed to the right experts automatically.

**What you get back:** a direct answer up front, then the integrated recommendation, key numbers (marked as sourced or estimated), where the experts disagreed and how that was settled, risks, an action plan with owners, the items that need a human (attorney, CPA, founder) to review, and the list of experts consulted.

---

## 4. Changing the team itself

To add a new expert, add a skill, or improve an agent that gives weak answers, ask the meta agent:
```
Use the team-architect to add a "Speaker & Talent Booking" expert who finds and books keynote speakers for our events, and wire it into the orchestrator.
```
```
Use the team-architect to improve the social-media-growth-manager: its answers are too generic. Add Palm Beach County–specific tactics.
```
The team-architect updates the agent and skill files, the roster, and `CLAUDE.md`, then runs the validator. It won't delete or rename anything without asking you first.

---

## 5. Give an expert its own documents

Every agent has a knowledge folder, `knowledge/<agent-name>/`, and reads it **before every answer**. Drop role-specific material there, such as venue quotes for `events-producer`, a CPA's email for `tax-accounting-advisor`, or sponsor decks for `sponsorship-sales-lead`. The expert will use it next time. Each folder's `README.md` lists what belongs there. Agents also have names and personalities (Patricia the CFO, Jasmine the events producer…) and a model suited to their work. See [agent-brains.md](agent-brains.md). You can address them by role or by name: "Ask Patricia, the cfo-financial-modeler…"

## 6. Use the web app instead of Claude Code

The `web/` folder holds a browser app with the same team. It has a sidebar of every expert (name, personality, model), one-to-one chat, and an **Ask the whole team** mode run by Octavia. Deploy it to Netlify by following [`web/README.md`](../web/README.md). It reads the agents, skills, knowledge folders and docs from this repo when it builds, so push your changes and Netlify redeploys automatically.

## Good to know
- **The experts give advice; they don't act.** They don't publish, email, sign, pay, or file anything, and legal and tax answers are research, not professional advice. Check those with an attorney or CPA.
- **Saving answers:** answers appear in the chat. To keep one, say "Save that answer to `docs/decisions/…`", or ask the `analytics-ai-automation-engineer` to record the decision in `docs/`.
- **The research behind the answers** is in [`docs/`](README.md). When facts change, update the docs so every expert works from the same information.
