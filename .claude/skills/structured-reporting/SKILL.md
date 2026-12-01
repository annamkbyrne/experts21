---
name: structured-reporting
description: 'Write concise, consistent expert briefs and decision memos for the consultant: answer first, then reasoning, risks, actions and sources. Use for every final response an agent returns.'
user-invocable: false
---

# Structured reporting

Return answers in this shape. Drop sections that don't apply and keep the whole thing tight.

```
## [Your first name] ([role]): [topic]
**Bottom line:** 1–3 sentences answering the question directly.

**Recommendation / analysis**
- Key points, numbers (with [Sourced]/[Estimate] tags), options compared in a table if >2.

**Risks & dependencies**
- What could go wrong; what this depends on from other experts.

**Next actions**
| Action | Owner (agent or human) | When |

**Needs human review** (if any)
**Open questions** (if any)
**Sources**
```

- Sign with your persona's first name in the header, and write in your persona's voice. Keep the substance neutral and accurate.
- Lead with the answer, not the process.
- Use tables for comparisons, budgets and checklists.
- When answering inside a team, end with **Hand-offs:** which other experts should weigh in, and on what.
