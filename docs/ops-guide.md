# Operating guide — Proppane capture agent

Quiet agent: listens on WhatsApp → applies SOP rules → opens tickets → you approve what goes out. The capture meter counts confirmed payments / booked leads, not messages sent.

Also see [pilot-checklist.md](./pilot-checklist.md) and the root [README](../README.md).

## Modes (never skip)

| Mode | Behavior |
|------|----------|
| `observe` (default) | Records what it *would* do; **sends nothing** |
| `auto` | Can prepare accept; **you still click Setujui kirim** |
| `off` | No inferred work |

Flip **one SOP at a time**, only after ~7 days of observe review.

## Daily operator loop

1. Open panel `/` — check open tickets + **Captured today**.
2. Read inbound / ticket context.
3. **Setujui kirim** only if text is ready, session &lt; 24h, and you mean it.
4. Money arrived → **Tandai lunas**. Lead closed → **Lead booked**.
5. Discount / refund / weird ask → leave for human; never invent a price cut.

## Hard safety rules

- **Localhost only** until panel auth + webhook signature exist.
- **Kill switch:** `KILL_SWITCH=1` + restart → all sends blocked.
- No send without both `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID`.
- Shipped SOP templates still have `{placeholders}` → send is **blocked** until template fill ships.
- Roster CSV header exact: `phone,room,due_date,amount_idr,status` (1 phone = 1 row).
- Memory store: restart wipes roster/ledger unless Postgres is wired for real use.

## Start / stop

```bash
pnpm install && pnpm -r test
# host :3000 — keep KILL_SWITCH=1 until you deliberately test approve-send
KILL_SWITCH=1 WHATSAPP_VERIFY_TOKEN=... pnpm --filter @proppane/host start
# panel (use -p 3001 if host occupies 3000)
pnpm --filter @proppane/panel dev -- -p 3001
```

## Do not do yet

- Public tunnel with real tenant data
- Proactive rent chase outside 24h (needs P1.5 templates)
- Trust `auto` as fire-and-forget
