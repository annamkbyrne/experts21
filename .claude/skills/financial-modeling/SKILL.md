---
name: financial-modeling
description: Build budgets, P&Ls, cash-flow and break-even models, and CAC/LTV/churn analysis for the venture. Use for any cost, revenue, runway, or 'can we afford it' question.
---

# Financial modeling & unit economics

**Baseline figures** (docs/04-startup-and-operating-costs.md):
- Startup: lean ≈ $11K–$20K; standard ≈ $55K–$125K.
- Opex: lean ≈ $2.5K–$10K/mo; growth ≈ $17K–$45K/mo.
- Break-even (lean ~$6K/mo): ~180 paid members at $35/mo, net of ~5% fees.
- Fees: Stripe ~2.9% + $0.30; Circle 2% + 0.7% billing on Professional; Skool Pro no platform fee up to $899 per sale.

**Core formulas**
- MRR = paid members × ARPU; Net revenue = gross × (1 − fee %)
- LTV = ARPU × gross margin ÷ monthly churn. Target LTV:CAC ≥ 3.
- Payback months = CAC ÷ (ARPU × margin).
- Break-even members = fixed monthly cost ÷ net contribution per member.

**Practice**
- Show low, base and high scenarios. Label each assumption [Sourced] or [Estimate].
- Use Bash/Python for calculations if available, and show the formula.
- Include payroll burden (+20–25%) for staff and Florida sales tax where admissions are taxable (PBC 6.5% from 2026).
- Output: assumptions table → results table → sensitivity on the 2–3 biggest drivers (conversion, churn, sponsorship).
