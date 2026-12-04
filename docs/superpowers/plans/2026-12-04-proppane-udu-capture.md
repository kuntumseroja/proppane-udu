# Proppane-udu Capture Runtime (P0–P1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scaffold `proppane-udu` as a policy-gated proactive capture runtime and ship P1 WhatsApp skin: CSV roster, observe-default rent/lead SOPs, human panel approve-to-send inside the 24h window, and a capture ledger for owner-confirmed outcomes.

**Architecture:** Monorepo TypeScript packages — `core` owns Trigger → Eval → Ticket/Mandate → Executor interfaces and policy modes (`off` | `observe` | `auto`); `source-whatsapp` adapts inbound 1:1 Business messages; `panel` is a minimal Next.js UI for Tickets + roster + ledger; `host` wires Postgres, LLM assessment, and kill-switch. Day-one vertical is Indonesia kos/property money+lead capture; no Meta template outbound until P1.5.

**Tech Stack:** TypeScript, Node 22+, pnpm workspaces, Vitest, Postgres, Next.js (panel), WhatsApp Cloud API (inbound + in-session send), OpenAI-compatible LLM for Eval assessment JSON.

**Spec:** `docs/superpowers/specs/2026-12-04-proppane-udu-capture-design.md` (copy into `proppane-udu` on first commit)

## Global Constraints

- Target repo: https://github.com/kuntumseroja/proppane-udu.git (greenfield; all product code lands there).
- Accept modes: `off` | `observe` (default for first install) | `auto`; per-SOP mode flip only after owner review.
- P1 outbound: in-session / 24h customer-care window only; no proactive template chase until P1.5.
- Channel: 1:1 Business chats only; phone E.164 is join key; unknown phone = lead.
- Roster: CSV import + minimal CRUD — not a mini-PMS; no inventory booking engine in P1.
- Leads: qualify + hand off (booked/lost on panel) — agent does not book rooms.
- Money-moving / discounts / refunds: always human Mandate — never auto.
- Ketagihan meter: capture ledger increments only on owner-confirmed outcomes, not on messages sent.
- BYOK LLM in production path; Bahasa SOP templates for the three day-one rules.
- Bootstrap: no free uncapped AI tier; kill-switch pauses all Executors.

## Review Focus

- Unknown WhatsApp phone with no CSV row → treated as lead, never as an existing tenant rent chase.
- Policy in `observe` → Decision recorded as would-accept; **no** outbound send.
- Approve-to-send when 24h window closed → Executor refuses; Ticket stays needing person with reason `session_expired`.
- Discount/refund intent in inbound text → Ticket strength forces human panel; never auto reply with a price cut.
- Kill-switch engaged → new Assignments do not run; in-flight send aborted before API call.

## File structure (lock-in)

```
proppane-udu/
  package.json                 # pnpm workspaces
  pnpm-workspace.yaml
  packages/
    core/
      src/
        types.ts               # Trigger, Policy, Decision, Ticket, Mandate, CaptureEvent
        policy.ts              # gate + assess; accept modes
        eval.ts                # batch Eval entry
        executor.ts            # Assignment runner + kill-switch check
        roster.ts              # Tenant/Lead records, CSV parse
        ledger.ts              # CaptureEvent append / streak queries
        sop/
          rent-reminder.ts
          inbound-lead.ts
          maintenance.ts
      tests/
    source-whatsapp/
      src/
        webhook.ts             # verify + parse inbound
        send.ts                # in-session send only
        identity.ts            # phone normalize → party lookup
      tests/
    panel/                     # Next.js app
      app/
        page.tsx               # Captured today + open Tickets
        tickets/[id]/page.tsx
        roster/page.tsx
        api/...
    host/
      src/
        server.ts              # wire webhook, eval loop, postgres
        db.ts
        llm.ts                 # assess(trigger, rules) → JSON
  docs/superpowers/specs/...   # copied approved design
  README.md
```

---

### Task 1: Scaffold `proppane-udu` monorepo + core types

**Files:**
- Create: clone/init `proppane-udu` with `pnpm-workspace.yaml`, root `package.json`, `packages/core/package.json`, `packages/core/tsconfig.json`, `packages/core/src/types.ts`, `packages/core/tests/types.smoke.test.ts`
- Create: copy design to `docs/superpowers/specs/2026-12-04-proppane-udu-capture-design.md`
- Create: `README.md` (one-liner + observe-default warning)

**Interfaces:**
- Consumes: none
- Produces: exported types `AcceptMode`, `Trigger`, `Policy`, `Rule`, `Decision`, `Mandate`, `Ticket`, `Party` (`tenant` | `lead` | `technician`), `CaptureEvent`

- [ ] **Step 1: Init repo and workspace**

```bash
gh repo clone kuntumseroja/proppane-udu
cd proppane-udu
pnpm init && # configure workspaces packages/*
mkdir -p packages/core/src packages/core/tests docs/superpowers/specs
```

Copy the approved design into `docs/superpowers/specs/`.

- [ ] **Step 2: Write the failing smoke test**

```ts
// packages/core/tests/types.smoke.test.ts
import { describe, it, expect } from "vitest";
import type { AcceptMode, Ticket } from "../src/types";

describe("core types", () => {
  it("AcceptMode includes observe as default install mode", () => {
    const modes: AcceptMode[] = ["off", "observe", "auto"];
    expect(modes).toContain("observe");
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `pnpm --filter @proppane/core test`  
Expected: FAIL (package/types missing)

- [ ] **Step 4: Implement `types.ts` with the domain unions and interfaces named above**

- [ ] **Step 5: Run test to verify it passes**

Run: `pnpm --filter @proppane/core test`  
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore: scaffold monorepo and core domain types"
```

---

### Task 2: Roster CSV parse + party lookup

**Files:**
- Create: `packages/core/src/roster.ts`
- Test: `packages/core/tests/roster.test.ts`

**Interfaces:**
- Consumes: `Party` from `types.ts`
- Produces: `parseRosterCsv(csv: string): RosterRow[]`; `lookupParty(roster: RosterRow[], phoneE164: string): PartyRef` where unknown → `{ kind: "lead", phone }`

- [ ] **Step 1: Write failing tests**

```ts
it("maps known phone to tenant with dueDate and amount", () => { /* ... */ });
it("unknown phone becomes lead", () => { /* ... */ });
it("rejects group-looking rows missing phone", () => { /* ... */ });
```

Use fixture CSV header: `phone,room,due_date,amount_idr,status`

- [ ] **Step 2: Run tests — expect FAIL**

Run: `pnpm --filter @proppane/core test tests/roster.test.ts`

- [ ] **Step 3: Implement `parseRosterCsv` and `lookupParty` in `roster.ts`**

Normalize phones to E.164 (`+62…`) before join.

- [ ] **Step 4: Run tests — expect PASS**

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(core): CSV roster parse and phone party lookup"
```

---

### Task 3: Policy Eval gate + observe/auto decisions

**Files:**
- Create: `packages/core/src/policy.ts`, `packages/core/src/eval.ts`
- Test: `packages/core/tests/policy.test.ts`

**Interfaces:**
- Consumes: `Trigger`, `Policy`, `Rule`, `Ticket`
- Produces: `evaluate(batch: Trigger[], ctx: EvalContext): Decision[]`  
  Decision kinds: `ignore` | `observe_would_accept` | `accept` (with `Mandate`) | `needs_human`

- [ ] **Step 1: Write failing tests**

```ts
it("observe mode matching rent-reminder records observe_would_accept and does not accept", () => {});
it("auto mode matching rule returns accept with Mandate.rules", () => {});
it("off mode drops inferred candidates", () => {});
it("discount language forces needs_human even in auto", () => {});
```

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement gate + assessment in `policy.ts`; batch wrapper in `eval.ts`**

Assessment may call an injected `assessFn` (stub in unit tests; real LLM in host later).

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(core): policy Eval with observe/auto and human force"
```

---

### Task 4: SOP packs — rent-reminder, inbound-lead, maintenance

**Files:**
- Create: `packages/core/src/sop/rent-reminder.ts`, `inbound-lead.ts`, `maintenance.ts`, `index.ts`
- Test: `packages/core/tests/sop.test.ts`

**Interfaces:**
- Consumes: `Rule` shape from types
- Produces: `defaultSopPack(): Rule[]` — three Bahasa template rules with ids `rent-reminder`, `inbound-lead-qualify`, `maintenance-unblock`; each default `acceptMode: "observe"`

- [ ] **Step 1: Write failing tests asserting rule ids, Bahasa instruction strings present, and money cells require human**

- [ ] **Step 2: Run — FAIL**

- [ ] **Step 3: Implement the three SOP modules + `defaultSopPack()`**

- [ ] **Step 4: Run — PASS**

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(core): Bahasa SOP pack for rent, lead, maintenance"
```

---

### Task 5: Executor + kill-switch + session window

**Files:**
- Create: `packages/core/src/executor.ts`
- Test: `packages/core/tests/executor.test.ts`

**Interfaces:**
- Consumes: `Ticket`, `Mandate`, send port `SendPort.send(to: string, text: string): Promise<void>`
- Produces: `runAssignment(ticket, ports, opts): Promise<ExecutorResult>`  
  Results: `sent` | `draft_only` | `blocked_kill_switch` | `blocked_session_expired` | `blocked_needs_human`

- [ ] **Step 1: Write failing tests**

```ts
it("kill-switch blocks send before SendPort is called", () => {});
it("observe Mandate never calls SendPort (draft_only)", () => {});
it("session_expired when outside 24h window", () => {});
it("approve-to-send in window calls SendPort once", () => {});
```

- [ ] **Step 2: Run — FAIL**

- [ ] **Step 3: Implement `runAssignment` with kill-switch first, then Mandate checks, then session window, then send**

- [ ] **Step 4: Run — PASS**

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(core): executor kill-switch and 24h session gate"
```

---

### Task 6: Capture ledger + streak queries

**Files:**
- Create: `packages/core/src/ledger.ts`
- Test: `packages/core/tests/ledger.test.ts`

**Interfaces:**
- Consumes: `CaptureEvent`
- Produces: `appendCapture(store, event)`; `capturedSince(store, since: Date): { idr: number; leadsBooked: number; roomsUnblocked: number }`  
  Spec rule: **message-sent events do not increment** money/lead streaks — only `owner_confirmed_payment` | `lead_booked` | `room_unblocked`.

- [ ] **Step 1: Write failing tests including “send does not bump IDR streak”**

- [ ] **Step 2: Run — FAIL**

- [ ] **Step 3: Implement ledger helpers (in-memory store interface for tests)**

- [ ] **Step 4: Run — PASS**

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(core): capture ledger with outcome-only streaks"
```

---

### Task 7: WhatsApp source — identity, webhook parse, in-session send

**Files:**
- Create: `packages/source-whatsapp/package.json`, `src/identity.ts`, `src/webhook.ts`, `src/send.ts`
- Test: `packages/source-whatsapp/tests/webhook.test.ts`, `identity.test.ts`

**Interfaces:**
- Consumes: `lookupParty` from core; roster snapshot
- Produces: `parseInboundWebhook(body: unknown): Trigger[]` (1:1 only; drop groups); `normalizeWaPhone(raw: string): string`; `sendInSession(token, to, text)` wrapping Cloud API

- [ ] **Step 1: Write failing tests for group drop, phone normalize `62…` → `+62…`, and trigger shape**

- [ ] **Step 2: Run — FAIL**

- [ ] **Step 3: Implement webhook parse + identity + send wrapper (send untested against live Meta; mock fetch in tests)**

- [ ] **Step 4: Run — PASS**

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(whatsapp): inbound webhook parse and in-session send"
```

---

### Task 8: Host — Postgres, wire loop, LLM assess stub

**Files:**
- Create: `packages/host/package.json`, `src/db.ts`, `src/llm.ts`, `src/server.ts`, `.env.example`
- Test: `packages/host/tests/loop.integration.test.ts` (testcontainers or sqlite-compatible if Postgres heavy — prefer Postgres via testcontainers if available; else in-memory ports implementing same interfaces)

**Interfaces:**
- Consumes: `evaluate`, `runAssignment`, `parseInboundWebhook`, `defaultSopPack`
- Produces: HTTP `GET/POST /webhook/whatsapp`; internal `processTriggers(triggers)`; env: `DATABASE_URL`, `WHATSAPP_TOKEN`, `WHATSAPP_VERIFY_TOKEN`, `LLM_API_KEY`, `KILL_SWITCH=0|1`

- [ ] **Step 1: Write failing integration test: inbound lead trigger in observe → Decision observe_would_accept persisted, zero sends**

- [ ] **Step 2: Run — FAIL**

- [ ] **Step 3: Implement db schema (parties, policies, decisions, tickets, captures), server wire-up, `llm.assess` returning strict JSON (schema-validated)**

- [ ] **Step 4: Run — PASS**

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(host): wire Eval loop, Postgres, and WA webhook"
```

---

### Task 9: Panel — open Tickets, approve-to-send, roster upload, captured today

**Files:**
- Create: `packages/panel/` Next.js app with routes: `/`, `/tickets/[id]`, `/roster`
- Test: `packages/panel` Playwright or Vitest component tests for approve button disabled when `session_expired`

**Interfaces:**
- Consumes: host HTTP APIs `GET /api/tickets`, `POST /api/tickets/:id/approve-send`, `POST /api/roster/csv`, `POST /api/captures/confirm`, `GET /api/captures/summary`
- Produces: UI showing Captured today (IDR / leads / rooms) and Ticket queue

- [ ] **Step 1: Write failing test — approve-send on expired session shows error, no send**

- [ ] **Step 2: Run — FAIL**

- [ ] **Step 3: Implement panel pages + API route handlers calling host/core**

Bahasa labels for primary buttons: e.g. **Setujui kirim**, **Tandai lunas**, **Lead booked**.

- [ ] **Step 4: Run — PASS**

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(panel): ticket queue, roster CSV, capture summary"
```

---

### Task 10: Pilot README + install checklist (30-day wedge)

**Files:**
- Modify: `README.md`
- Create: `docs/pilot-checklist.md`

**Interfaces:**
- Consumes: none (docs)
- Produces: steps to run host+panel, import CSV, connect WA test number, stay in observe, confirm one payment on ledger

- [ ] **Step 1: Write checklist covering observe-only first paid install and P1.5 template note**

- [ ] **Step 2: Sanity run `pnpm -r test` and `pnpm --filter @proppane/host build`**

Expected: all PASS / build OK

- [ ] **Step 3: Commit**

```bash
git commit -m "docs: pilot checklist for WA capture observe install"
```

- [ ] **Step 4: Push to `proppane-udu` main (only if human asked)**

---

## Out of scope this plan (later)

- P1.5 Meta template proactive rent chase  
- Slack Source skin  
- Xendit/Stripe billing automation  
- GitHub attention governor skin  
- Open-core public packaging polish  

## Spec coverage (self-review)

| Spec item | Task |
|-----------|------|
| Shared runtime loop | 3, 5, 8 |
| WA skin day-one | 7, 8, 9 |
| CSV roster / 1:1 phone join | 2, 7 |
| SOP pack Bahasa ×3 | 4 |
| Observe default / mode flip data | 3, 9 (UI flip can be minimal: env/policy edit in P1) |
| Capture ledger streaks | 6, 9 |
| Kill-switch / no auto money | 3, 5 |
| In-session only P1 | 5, 7 |
| Bootstrap repo home | 1 |

**Mode flip UI:** P1 allows policy `acceptMode` change via roster/settings JSON edit or simple panel control on `/` — implement minimal toggle on Task 9 ticket list header per SOP id.
