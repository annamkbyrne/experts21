---
name: ask-the-experts
description: Send a question to the full experts21 advisory team. The orchestrator picks the right experts, has them collaborate, and returns one combined answer. Use when the user wants a multi-expert answer.
context: fork
agent: orchestrator
background: false
argument-hint: '[question]'
---

Answer the following question using the experts21 advisory team.

Question: $ARGUMENTS

Follow your expert-routing protocol: frame the question, brief the right expert subagents in parallel, cross-review and resolve conflicts, then return one combined answer in the combined-answer format. If the question is empty, ask what the consultant wants the team to work on.
