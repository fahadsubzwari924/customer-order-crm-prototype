# OrderSync: customers and orders reach HubSpot by themselves, once

**What this is:** a small demo of a sample web app where customers sign up and place orders. Each new customer and order goes to HubSpot by itself, exactly once, and anything that doesn't go through waits in a list where your team can send it again.

**Live demo:** https://web-production-57466df2.up.railway.app

## How it works

```mermaid
flowchart TD
    A["Customer signs up or places an order"] --> B["Your app saves it, plus a 'to send' entry"]
    B --> C["Sync sends it to HubSpot"]
    C --> D{"HubSpot looks it up by key<br/>email or order number"}
    D -->|"found"| E["Update it"]
    D -->|"not found"| F["Create it"]
    E --> G["Status: In HubSpot, one record"]
    F --> G
    C -->|"HubSpot down or no reply"| H["Tries again by itself<br/>after 2, 4 and 8 s"]
    H -->|"works"| D
    H -->|"still failing after 4 tries"| I["Needs attention list"]
    I -->|"you press Resend"| C
```

The one-time move of your existing records uses the same path:

```mermaid
flowchart LR
    M["Move existing records"] --> K{"Same key already in HubSpot?"}
    K -->|"yes, typed in by hand"| U["Matched and updated, not copied"]
    K -->|"no"| N["Created once"]
    K -->|"bad data, like a broken email"| X["Needs attention: fix it, then Save and resend"]
```

## What you asked for, and where to see it

| What you asked for | Where to see it in the demo | What to click |
|---|---|---|
| A new customer or order shows up in HubSpot within minutes, with the same fields every time | "Your app (sample)", then "HubSpot" | Create account, Place order, then open HubSpot: one contact and one deal, every field filled. The field list is at the bottom of the HubSpot page |
| Existing records moved over once, without duplicates | "Sync" page, "Records from before the sync" | Move existing records, then Run the move again: nothing new is added, and contacts already typed into HubSpot by hand are matched, not doubled |
| Anything that doesn't go through is visible, and your team can send it again | "Sync" page, "Needs attention" | Turn on "HubSpot is down", place an order, wait about 20 s, turn it off, press Resend |

## Try it in 2 minutes

1. Open "Your app (sample)". Sign up a customer with any name and an email ending in @example.com, then place an order for them.
2. Open "HubSpot". The new contact and deal are there, once.
3. Back on "Sync", turn on "HubSpot is down". Place another order. Within about 20 s it shows "Failed" with the reason, under "Needs attention".
4. Turn "HubSpot is down" off and press Resend. It goes through, and the HubSpot page still shows that order once.
5. Press "Move existing records". Older customers and orders go over once; one customer with a broken email waits for you to fix it.

HubSpot stands in for your CRM. The demo writes to a free HubSpot test account, and everything is sample data. "Reset demo" on the Sync page resets the app side; records already in HubSpot stay there.

---

## For developers

- Stack: Next.js 16 (App Router, TypeScript), one service, writing to a HubSpot test account. No database: the demo keeps the queue in memory, one workspace per browser. In a real build the "to send" entry is a table in your PostgreSQL, written in the same transaction as the customer or order, so a restart can't lose a record.
- Run locally (Node >= 20.9): `npm install`, then `npm run dev` (http://localhost:3000). Production: `npm run build && npm start` (binds 0.0.0.0:$PORT).
- Health: `GET /api/health` returns `{"status":"ok","crm":"hubspot"}`, or `"not_connected"` when the key isn't set.
- Environment variables (names only, see `.env.example`): `HUBSPOT_ACCESS_TOKEN`, required. It's the HubSpot access key, sent as a Bearer header by server code only. Without it the app shows "HubSpot: not connected" and sends nothing.
- Where the logic lives:
  - `lib/sync.ts`: queue, worker, retries, resend, the one-time move.
  - `lib/crm/adapter.ts`: the interface the sync talks to. `lib/crm/hubspot.ts` implements it; a different target system means one more file like that one.
  - `lib/crm/write-limit.ts`: the public demo's cap (30 new records per visitor a day, 300 in total).
  - `lib/crm-mapping.ts`: the one place that maps app fields to HubSpot fields.
- Demo flags: `?simulate=slow` (4 s delay), `?simulate=error` (API error), `/crm?simulate=empty`.
- Checked by hand in Chrome on 2026-12-11 (desktop and 375 px mobile). No automated tests by design.
