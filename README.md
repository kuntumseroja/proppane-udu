# proppane-udu

WhatsApp agent for quiet money/lead capture under rules: it speaks only when a person must act or can use a result.

> **Warning:** installs default to `observe` mode — it records decisions but sends nothing. Switching to `auto` is an explicit opt-in.

**Docs:** [Operating guide](docs/ops-guide.md) · [Pilot checklist](docs/pilot-checklist.md)

## Architecture

Monorepo packages: `core` (policy + tickets + ledger), `source-whatsapp` (webhook + send), `host` (wire loop + store), `panel` (operator UI).

```mermaid
flowchart TB
  subgraph channels [Channels]
    WA[WhatsApp Cloud API]
  end

  subgraph runtime [proppane-udu]
    SRC[source-whatsapp]
    HOST[host]
    CORE[core]
    PANEL[panel Next.js]
    STORE[(MemoryStore / Postgres)]
  end

  WA -->|inbound webhook| SRC
  SRC -->|Trigger| HOST
  HOST --> CORE
  CORE -->|Decision / Ticket / Mandate| HOST
  HOST --> STORE
  PANEL --> HOST
  PANEL -->|Setujui kirim / Tandai lunas| HOST
  HOST -->|SendPort in-session only| SRC
  SRC -->|outbound| WA
  PANEL -->|Captured today / tickets| STORE
```

### Package map

| Package | Role |
|---------|------|
| `@proppane/core` | Types, roster CSV, policy Eval (`off` / `observe` / `auto`), SOP pack, executor, capture ledger |
| `@proppane/source-whatsapp` | Parse inbound 1:1 chats, normalize phone, in-session Cloud API send |
| `@proppane/host` | Webhook HTTP, `processTriggers`, kill-switch, `approveAndSend`, store |
| `@proppane/panel` | Operator UI + `/api/*` (embeds host in-process for pilot) |

## Flow

End-to-end capture loop (dsh-style: Source → Eval → Ticket → Executor → Channel).

```mermaid
flowchart LR
  A[WA inbound] --> B[parseInboundWebhook]
  B --> C{1:1 chat?}
  C -->|group| Z[drop]
  C -->|yes| D[lookupParty phone]
  D --> E[Eval + SOP rules]
  E --> F{Decision}
  F -->|ignore| G[recorded]
  F -->|observe_would_accept| H[record would-do]
  F -->|needs_human| I[open Ticket]
  F -->|accept| I
  I --> J[Panel queue]
  J --> K{Owner}
  K -->|Setujui kirim| L[Executor]
  L --> M{Gates}
  M -->|kill-switch / expired / unfilled template| N[block + keep or restore status]
  M -->|ok| O[SendPort → WA]
  K -->|Tandai lunas / Lead booked| P[Capture ledger]
  P --> Q[Captured today streak]
```

### Policy modes

```mermaid
stateDiagram-v2
  [*] --> observe: default install
  observe --> auto: owner flips one SOP after review
  auto --> observe: noisy or unsafe
  observe --> off: pause inferred work
  off --> observe: resume recording
```

## Pilot quick start (30-day wedge)

> **LOCALHOST ONLY.** Panel pages and `/api/*` have no auth and the webhook does not yet verify `X-Hub-Signature-256`. Do not expose either to the internet. See [docs/pilot-checklist.md](docs/pilot-checklist.md).

### Run

```bash
pnpm install
pnpm -r test

# Host (standalone HTTP via tsx, default :3000)
KILL_SWITCH=0 WHATSAPP_VERIFY_TOKEN=<token> pnpm --filter @proppane/host start

# Panel (Next.js; also embeds the host in-process and serves /api/webhook/whatsapp)
pnpm --filter @proppane/panel dev      # http://localhost:3000 (pick another port if host is also running: -p 3001)
```

Optional env: `DATABASE_URL` (Postgres), `WHATSAPP_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID` (both required for outbound sends), `LLM_API_KEY`, `KILL_SWITCH=1` (halts all sends).

### Outbound sends (current limits)

- Approve-to-send uses the Cloud API in-session sender only when `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` are both set. Without them the approve returns `blocked_send_unconfigured` with the reason; the ticket stays open.
- `auto` never sends on its own: every send still needs an owner click on *Setujui kirim*, inside the 24h session window.
- Template fill (`{nama}`, `{unit}`, …) is not built yet. Any text that still contains a `{placeholder}` is refused (`blocked_unfilled_template`), so the shipped SOP templates cannot be sent until template fill lands.
- A failed send returns `send_failed` with the Cloud API error and puts the ticket back to `open`.

### Pilot loop

1. **Import roster CSV** on the panel `/roster` page. Header must be exactly `phone,room,due_date,amount_idr,status`; one row per phone (1:1 join, duplicates rejected).
2. **Connect a WhatsApp test number** (Meta Cloud API test number). Webhook callback: `<panel>/api/webhook/whatsapp`, verify token = `WHATSAPP_VERIFY_TOKEN`. Use a tunnel only for the test number, with no real tenant data, until signature verification lands.
3. **Stay in `observe`** (default). Message the test number from roster phones; tickets and decisions appear on `/`. Nothing is sent.
4. Review a week of decisions. Only then consider flipping the mode toggle to `auto` per SOP.
5. **Confirm one payment on the ledger**: after the owner sees the money arrive, record `owner_confirmed_payment` with the amount (panel capture confirm / `POST /api/captures/confirm`). Duplicates are rejected.
