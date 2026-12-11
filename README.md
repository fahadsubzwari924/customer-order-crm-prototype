# OrderSync: pitch prototype

Demo data only. The sample app resets on every deploy and restart. Live demo: see the link in this repository's About section.

## What it shows
Every new customer and order in a web app reaches the CRM once, by itself, and anything that doesn't go through shows up in a "Needs attention" list where the team can send it again. Hero flow: open the sync overview, move the records from before the sync (hand-entered contacts are matched, not duplicated), fix the one customer the CRM won't take, sign up a customer and place an order in the sample app, then turn on "CRM is down" and watch an order retry, fail and go through on "Resend", still as one record.

## Run locally
Requirements: Node >= 20.9

    npm install
    npm run dev            # http://localhost:3000

## Production

    npm run build && npm start   # binds 0.0.0.0:$PORT

## Health
GET /api/health -> {"status":"ok","crm":"simulated"}   ("hubspot" when the token variable is set; the token itself is never shown)

## Environment variables
See .env.example. Names only; values live in Railway variables.
- HUBSPOT_ACCESS_TOKEN (optional): a HubSpot private app token. With it, the sync writes to a free HubSpot test account; without it, a built-in simulated CRM with the same interface is used. Read only by server code.

## How the sync works
- Queue: every new customer and order adds a queue item; a worker sends due items every second. An order waits until its customer is in the CRM.
- No duplicates: contacts are "update or create" by email, deals by the app's order number (`app_order_id`). A resend, a retry after a lost reply and a repeated move all land on the same CRM record.
- Temporary errors (timeout, 429, 5xx) retry after 2, 4 and 8 s (demo timings), then show as "Failed" under Needs attention. Bad data (an email the CRM won't take) is never sent and waits for a fix.
- One config file maps app fields to CRM fields: `lib/crm-mapping.ts`. CRM adapters: `lib/crm/adapter.ts` (interface), `lib/crm/hubspot.ts`, `lib/crm/simulated.ts`.
- In your app this queue is a table in your PostgreSQL, written in the same transaction as the customer or order, so a restart can't lose a record. The demo keeps it in memory, one workspace per browser.

## Demo flags
?simulate=slow  (4 s delay)   ?simulate=error  (500 from the API)   ?crm=simulated  (fresh demo on the simulated CRM)   ?crm=auto  (fresh demo on the server's CRM mode)   /crm?simulate=empty  (empty CRM tables)

## Scope
Included: live sync of new sign-ups and orders; failures you can see and resend ("CRM is down" switch, "Lose the CRM's next reply"); one-time move of existing records with no duplicates.
Not included: auth, payments, the real app and database, the client's own CRM, syncing edits or deletes, failure alerts by email or Slack.
Next steps: the outbox table in PostgreSQL, the adapter for the client's CRM, alerts.

## Verification
Checked by hand in Chrome on 2026-12-11 (desktop and mobile 375 px). No automated tests by design.
