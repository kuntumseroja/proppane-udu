# Proppane-udu — Proactive Capture Agent Design

**Date:** 2026-12-04  
**Status:** Approved 2026-12-04  
**Home repo:** https://github.com/kuntumseroja/proppane-udu.git (empty greenfield)  
**Pattern source:** DeepSeek `dsh-superagent-prototype` (MIT research prototype; adapt, do not brand as DeepSeek)

---

## Intent and why

Build a side-revenue product that **captures money, leads, and revenue-blocking ops under strict written rules**, with as little human attention as possible.

People pay when something that should have become cash is about to slip: unpaid rent/DP, a hot inbound chat that goes cold, a maintenance ticket that keeps a room unsellable. The product’s hook is **greed with guardrails** — operators get addicted to a visible capture streak (cash/leads secured), not to chatty AI.

The DeepSeek superagent contribution is the **control plane**, not “another coding bot”: Sources → Eval (policy) → Ticket/Mandate → Executor → Channel reply, with **observe before auto**, and speech only when a person must act or can use a result.

---

## Goals

1. Ship a **shared capture runtime** (channel-agnostic) that other “skins” can reuse.
2. Ship **day-one skin: WhatsApp property/kos (and similar UMKM) money + lead capture** in Indonesia/SEA.
3. Monetize as **bootstrap side revenue**: productized install/tune → retainer → thin hosted SaaS (BYOK).
4. Make **ketagihan** about outcomes: daily/weekly “captured” meter (IDR collected, leads booked, ops unblocked) — not notification spam.
5. Keep a clear path to a second skin (Slack quiet triage / lead chase) without rewriting the core.

## Non-goals

- Competing with Copilot / Cursor / Devin as a general coding agent.
- Horizontal “do anything” coworker (Lindy-class) without vertical SOP.
- Enterprise sales cycles (Ada / 11x class) as the first GTM.
- Free uncapped AI tier that burns inference margin.
- Auto-refunds, auto-discounts, or auto-legal commitments without human approval.

## Anti-goals (failure even if “it works”)

- Noisy bot that owners mute within a week.
- FAQ-only ChatGPT wrapper with no policy DSL, observe/auto audit, or human panel.
- Scope-creep consulting that never becomes a repeatable package.
- Agents that merge code, move money, or change prices outside Mandate.

---

## Constraints

- **Founder mode:** side project / limited hours; target ~$1k–$5k/mo equivalent (service + SaaS), not venture scale.
- **Cash outlay (bootstrap):** prefer ~$500–$2k to first pilots; customer BYOK for LLM in production.
- **Compliance surface:** Meta WhatsApp Business / BSP rules; customer-held credentials; human approval for money-moving actions; kill-switch; audit log.
- **Upstream:** dsh-superagent is research code — adapt ideas (policy, observe/auto, attention), do not assume production readiness.
- **Language:** day-one UX and SOP templates in **Bahasa Indonesia** (+ English docs for architecture).
- **Repo:** all product code lands in `proppane-udu`; this design may live here until the repo is scaffolded, then copy into `docs/superpowers/specs/`.

---

## Approaches considered

| Approach | Idea | Tradeoff | Decision |
|----------|------|----------|----------|
| A | WhatsApp-only kos/money bot | Fast IDR cash; becomes a chatbot clone if no shared core | Rejected as sole architecture |
| B | Slack/CRM B2B lead capture only | Better USD ARPU; slower first dollar for SEA side cash | Deferred as skin #2 |
| **C + A** | **Shared capture runtime + WA money/lead skin first** | Slightly slower first demo; avoids rewrite; matches research | **Selected** |

**Why C+A:** The durable asset is the **policy-gated capture control plane**. WhatsApp kos/property is the fastest proof that greed+rules prints IDR; Slack becomes the architecture/USD demo later.

---

## Product shape

### One-liner

**Proppane** = quiet agent that **captures money and leads under SOP rules**, shows a human panel only when capture needs a decision, and keeps a streak of what was secured.

### Day-one vertical (Skin A)

**Buyer:** kos / small property owners and small agencies managing rooms via WhatsApp.  
**Jobs:**

1. **Money capture** — rent/DP reminders and overdue chase per written windows; never invent discounts.
2. **Lead capture** — qualify inbound (“ada kamar?”, dates, budget); book or hand off; silence after policy says stop.
3. **Ops that unblock revenue** — maintenance ticket → technician path so a room becomes sellable again (escalate, don’t spam).

### Shared runtime (Core)

Port the dsh loop into a capture domain:

```
Source (WA / later Slack / GitHub)
  → Trigger batch
  → Eval (gate + assessment against Policy rules)
  → Decision: ignore | observe-record | accept Ticket with Mandate
  → Assignment → Executor (draft / send / open human task)
  → Channel reply + Panel (“needs a person”)
  → Capture ledger (money/lead/ops outcomes)
```

**Policy accept modes:** `off` | `observe` (default) | `auto` — same discipline as dsh.  
**Strength:** explicit request vs inferred candidate; inferred never auto without a matching rule.

### Human panel (minimum)

List of open Tickets that need a person: approve draft chase, approve/deny discount request, assign technician, mark lead booked/lost.  
Quiet elsewhere.

### Ketagihan loop (product psychology)

- Home shows **Captured today / this week** (IDR reminded→paid, leads booked, rooms unblocked).
- Streak only increments on **verified or owner-confirmed** outcomes — not on messages sent.
- Agent stays quiet when nothing to capture (anti-gluttony / anti-wrath spam).

---

## Business model (base)

1. **Install + Policy Tuning** — fixed package (target band $500–$3k or IDR peer) for one WA number + SOP pack.
2. **Managed Watch retainer** — $150–$400/mo or IDR peer: monitor false positives, tune rules.
3. **Hosted SaaS (later)** — IDR monthly (comps ~Rp149k–Rp2jt/mo) + Meta fees transparent; BYOK or capped AI msgs.
4. **Open-core option** — runtime + policy examples OSS-ish or free self-host; paid hosted governance + install.

**Investment stance:** bootstrap; no outside capital required for the $1–5k path. Prefer customer-held WA + LLM keys.

---

## Technical design (builder-facing)

### Suggested stack (builder may adjust with reason)

- **Language/runtime:** TypeScript (Node) — aligns with dsh-superagent prototype ecosystem and WA/Slack SDKs.
- **Packaging:** monorepo in `proppane-udu`: `packages/core`, `packages/source-whatsapp`, `packages/panel`, `apps/host`.
- **Policy:** versioned YAML/JSON rules (windows, allowlists, templates, confidence thresholds); Mandate immutable snapshot on Ticket accept.
- **State:** Postgres (Tickets, Decisions, Capture ledger, Policy versions).
- **Panel:** simple Next.js or single-page authenticated UI — not a marketing site in v1.
- **Billing (phase 2):** Xendit (IDR) / Stripe (USD) after first paid installs manually invoiced.

### Hard safety rules

- Money-moving or price-changing actions → **always human** Mandate cell.
- Default branch / production deploy N/A for skin A; if GitHub skin appears later, never auto-merge.
- Kill-switch pauses all Executors.
- Full audit: Trigger → Decision → Mandate → messages sent.

### Day-one SOP pack (Bahasa)

Ship 3 rule templates:

1. `rent-reminder` — D-3 / D-0 / D+3 observe→auto after owner reviews.
2. `inbound-lead-qualify` — extract dates/room type; ask at most N questions; escalate if budget/negotiation.
3. `maintenance-unblock` — classify; create Ticket; notify technician template; owner panel for spend > threshold.

### 30-day wedge (success bar)

1. WA sandbox or BSP test number connected.  
2. Observe mode logs “would capture” for reminders + inbound leads.  
3. Owner panel approve/deny draft.  
4. One path: overdue → approved chase → capture ledger entry when owner marks paid.  
5. One paid pilot install (even friends/family kos) with written SOP.

---

## Phasing

| Phase | Outcome |
|-------|---------|
| P0 | Repo scaffold, core domain types, policy Eval observe-only, in-memory or Postgres, fake Source for tests |
| P1 | WhatsApp Source + panel + rent-reminder + lead-qualify SOP; first pilot |
| P2 | Capture ledger + streaks; retainer packaging; Xendit/manual billing |
| P3 | Slack Source skin (lead/ops triage); optional open-core README |
| P4 | GitHub attention governor skin only if demanded — not on critical path |

---

## Builder calls (settled in design — correct if wrong)

1. **Roster data (P1):** Not a mini-PMS. Pilot uses **CSV/spreadsheet import** (phone, room, due date, amount, status) plus minimal panel CRUD. Runtime reacts to roster + WA events; no full inventory/calendar product in P1.
2. **Lead success (P1):** **Qualify + hand off** to owner panel (booked/lost). No real-time room inventory booking engine in P1.
3. **Observe → auto:** Per-SOP (and optionally global) **mode flip** after the owner reviews observe logs for that rule — not perpetual per-message approve forever, and not a silent global flip. First paid install starts all SOPs in `observe`.
4. **Identity / channel (P1):** **1:1 Business chats only** (no groups). WA phone number is the join key; CSV maps phone→tenant; unknown inbound phone = lead until linked.

## Builder call — WhatsApp outbound (settled on approval)

- **P1 / 30-day wedge:** **In-session replies + panel drafts** (“would send” / approve-to-send only inside the 24h customer-care window). Capture ledger can still record owner-confirmed payments.
- **P1.5 (when Meta templates/BSP ready):** Enable proactive D-3/D-0/D+3 rent chase via approved templates. Do not block scaffold or pilot SOP on template approval.

## What is left to the builder

- Exact folder layout, CI, and deploy target (Fly/Railway/VPS).
- Choice of WA path (Meta Cloud API direct vs local BSP) given founder Meta access.
- LLM provider interface (OpenAI-compatible) with strict JSON outputs for Eval assessment.
- Auth for panel (magic link vs Cognito vs simple password) — pick simplest for pilots.
- Copy for install package PDF/Notion — after first delivery.

---

## References (research)

- `reports/Proactive agent side revenue products.md`
- `research_notes/Proactive agent side revenue products/`
- DeepSeek dsh docs: philosophy, domain, authorization, execution (upstream GitHub)

---

## Approval

Human partner selected **Approach C + day-one skin A** and **approved** this design on 2026-12-04.  
Implementation plan: `docs/superpowers/plans/2026-12-04-proppane-udu-capture.md`.
