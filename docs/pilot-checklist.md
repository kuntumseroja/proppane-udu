# Pilot checklist — WA capture (30-day wedge)

## Hard limits
- [ ] **LOCALHOST ONLY** until panel auth AND `X-Hub-Signature-256` webhook verification exist. No public deploy, no real tenant data through a public tunnel.
- [ ] Kill-switch known and tested: set `KILL_SWITCH=1` and restart; the executor refuses every send.
- [ ] No automatic money movement. Payment is confirmed by a human on the ledger.
- [ ] Work happens on a feature branch; **never push to `main`** as part of this task (push only on explicit human request).

## Install (observe-only first)
- [ ] `pnpm install && pnpm -r test` green.
- [ ] Start host/panel (see README). Confirm policy mode is `observe` on `/`.
- [ ] Import roster CSV (`phone,room,due_date,amount_idr,status`), expect row count back.
- [ ] Connect WA **test number**; webhook GET verify succeeds with `WHATSAPP_VERIFY_TOKEN`.
- [ ] Send inbound messages (rent, maintenance, lead). Tickets appear; no outbound message is sent.
- [ ] Run observe for the agreed period (suggest ≥ 7 days) and review decisions with the owner.

## Go-live steps (after observe review)
> Blocked until template fill, webhook signature verification and panel auth land: this build refuses any text with `{placeholders}`, and every shipped SOP template has them.
- [ ] Owner agrees SOPs (Bahasa rent / maintenance / lead) read correctly.
- [ ] Set `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID`; without both, approve-send returns `blocked_send_unconfigured`.
- [ ] Flip `acceptMode` to `auto` for one SOP only; keep the rest in `observe`. Each send still needs an owner click.
- [ ] Replies are in-session only (24h window). Proactive sends need templates — see below.

## Confirm value
- [ ] Record one `owner_confirmed_payment` with amount on the ledger; check streak/summary.

## Later (not in P1)
- **P1.5**: Meta message templates for proactive rent chase (outside 24h window).
- Auth for panel, `X-Hub-Signature-256` verification, then (and only then) any non-localhost exposure.
- Slack skin, billing automation.
