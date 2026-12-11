"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useSyncState } from "@/components/use-sync-state";
import {
  btnPrimary,
  btnSecondary,
  cardClass,
  CrmChip,
  ErrorBox,
  FieldError,
  h2Class,
  inputClass,
  labelClass,
  NotConnectedBanner,
  PageHeading,
  Spinner,
  StatusPill,
} from "@/components/ui";
import { day, stamp } from "@/lib/format";
import { request } from "@/lib/request";
import type { AttentionItem, Snapshot } from "@/lib/sync-types";

export function SyncOverview() {
  const { state, reload, refresh, apply } = useSyncState({ poll: true });

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {state.kind === "ready" ? (
            <CrmChip mode={state.data.crm} />
          ) : (
            <span className="h-6 w-40 rounded-sm bg-border" aria-hidden />
          )}
        </div>
        <PageHeading>Every new customer and order reaches HubSpot once</PageHeading>
        <p className="max-w-3xl text-sm text-muted sm:text-base">
          Demo: new customers and orders reach HubSpot by themselves, with sample data
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/app" className={btnSecondary}>
            Open your app
          </Link>
          <Link href="/crm" className={btnSecondary}>
            See what HubSpot holds
          </Link>
        </div>
      </section>

      {state.kind === "loading" && <OverviewSkeleton />}
      {state.kind === "error" && <ErrorBox message={state.message} onRetry={reload} />}
      {state.kind === "ready" && state.data.crm !== "hubspot" && <NotConnectedBanner />}
      {state.kind === "ready" && state.data.crm === "hubspot" && <OverviewReady data={state.data} apply={apply} refresh={refresh} />}
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <p className="flex items-center gap-2 text-sm text-muted">
        <Spinner className="text-accent" /> Loading sync status
      </p>
      <div className="grid animate-pulse gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="h-20 rounded-lg bg-border" />
        ))}
      </div>
      <div className="grid animate-pulse gap-4 lg:grid-cols-[1fr_22rem]">
        <div className="h-48 rounded-lg bg-border" />
        <div className="h-48 rounded-lg bg-border" />
      </div>
      <div className="h-80 animate-pulse rounded-lg bg-border" />
    </div>
  );
}

type Apply = (d: Snapshot) => void;

function OverviewReady({ data, apply, refresh }: { data: Snapshot; apply: Apply; refresh: () => void }) {
  const counters = [
    { label: "In HubSpot", value: data.counters.inCrm, tone: "text-success" },
    { label: "On its way", value: data.counters.onItsWay, tone: "text-accent" },
    { label: "Needs attention", value: data.counters.needsAttention, tone: data.counters.needsAttention ? "text-danger" : "text-text" },
  ];
  return (
    <>
      <dl className="grid grid-cols-3 gap-2 sm:gap-3">
        {counters.map((c) => (
          <div key={c.label} className={`${cardClass} p-3 sm:p-4`}>
            <dt className="text-xs text-muted sm:text-sm">{c.label}</dt>
            <dd className={`mt-1 font-mono text-2xl font-medium tabular-nums ${c.tone}`}>{c.value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <ExistingCard data={data} apply={apply} />
          <NeedsAttention items={data.attention} refresh={refresh} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <FailurePanel data={data} apply={apply} />
          <RealVsMocked />
        </div>
      </div>

      <SyncActivity data={data} apply={apply} />
    </>
  );
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

function ExistingCard({ data, apply }: { data: Snapshot; apply: Apply }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = data.move.state === "running";

  async function move() {
    if (pending || running) return;
    setPending(true);
    setError(null);
    const r = await request<Snapshot>("/api/backfill", "Couldn't start the move. Please try again.", { method: "POST", body: {} });
    setPending(false);
    if (r.ok) apply(r.data);
    else setError(r.message);
  }

  const { customers, orders } = data.existing;
  return (
    <section aria-labelledby="existing-heading" className={`${cardClass} flex flex-col gap-3 p-4 sm:p-5`}>
      <h2 id="existing-heading" className={h2Class}>
        Records from before the sync
      </h2>
      {data.move.state === "idle" && (
        <p className="text-sm">
          {plural(customers, "customer", "customers")} and {plural(orders, "order", "orders")} from before the sync aren&apos;t in
          HubSpot yet.
        </p>
      )}
      {running && (
        <p role="status" className="flex items-center gap-2 text-sm">
          <Spinner className="text-accent" /> Moving existing records. Customers go first, then their orders.
        </p>
      )}
      {data.move.state === "done" && data.move.summary && (
        <p role="status" className="rounded-md border border-border bg-ground p-3 text-sm font-medium">
          {data.move.summary}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void move()} disabled={pending || running} className={btnPrimary}>
          {pending ? <Spinner /> : null}
          {data.move.runs === 0 ? "Move existing records" : "Run the move again"}
        </button>
        <p className="text-xs text-muted">
          Matches customers by email and orders by order number, so running it twice can&apos;t create duplicates.
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </section>
  );
}

function NeedsAttention({ items, refresh }: { items: AttentionItem[]; refresh: () => void }) {
  return (
    <section aria-labelledby="attention-heading" className={`${cardClass} flex flex-col`}>
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <h2 id="attention-heading" className={h2Class}>
          Needs attention
        </h2>
        <span className="font-mono text-sm text-muted">{items.length}</span>
      </div>
      {items.length === 0 ? (
        <p className="flex items-center gap-2 px-4 py-4 text-sm sm:px-5">
          <svg aria-hidden viewBox="0 0 16 16" className="size-4 shrink-0 text-success" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 8.5l3 3 7-7" />
          </svg>
          Nothing needs attention. Every record went through.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((item) => (
            <AttentionRow key={item.id} item={item} refresh={refresh} />
          ))}
        </ul>
      )}
    </section>
  );
}

function AttentionRow({ item, refresh }: { item: AttentionItem; refresh: () => void }) {
  const [email, setEmail] = useState(item.email ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const fieldId = `fix-${item.id}`;

  async function run(path: string, method: string, body: unknown, fallback: string) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    const r = await request<unknown>(path, fallback, { method, body });
    busy.current = false;
    setPending(false);
    if (r.ok) refresh();
    else setError(r.errors?.email ?? r.message);
  }

  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:px-5">
      <p dir="auto" className="text-sm font-medium break-words">
        {item.title} · {item.reason}
      </p>
      <p className="text-xs text-muted">
        Tries {item.tries}
        {" · "}
        <Link href={`/records/${item.id}`} className="font-medium text-accent underline-offset-2 hover:underline">
          See every try
        </Link>
      </p>
      {item.waitingOrders.length > 0 && (
        <p className="text-xs text-muted">
          {item.waitingOrders.length === 1 ? `Order ${item.waitingOrders[0]} is` : `Orders ${item.waitingOrders.join(", ")} are`} waiting
          for this customer.
        </p>
      )}
      {item.canFixEmail ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void run(`/api/customers/${item.id}`, "PATCH", { email }, "Couldn't save the email. Please try again.");
          }}
          className="flex flex-col gap-1.5"
        >
          <label htmlFor={fieldId} className={labelClass}>
            Email
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id={fieldId}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${fieldId}-error` : undefined}
              className={`${inputClass} sm:flex-1`}
            />
            <button type="submit" disabled={pending} className={btnPrimary}>
              {pending ? <Spinner /> : null}
              {pending ? "Saving" : "Save and resend"}
            </button>
          </div>
          <FieldError id={`${fieldId}-error`} message={error ?? undefined} />
        </form>
      ) : item.canResend ? (
        <div className="flex flex-col items-start gap-1.5">
          <button
            type="button"
            disabled={pending}
            onClick={() => void run(`/api/records/${item.id}/resend`, "POST", {}, "Couldn't resend. Please try again.")}
            className={btnSecondary}
          >
            {pending ? <Spinner /> : null}
            {pending ? "Resending" : "Resend"}
          </button>
          {error && <p className="text-sm font-medium text-danger">{error}</p>}
        </div>
      ) : null}
    </li>
  );
}

function FailurePanel({ data, apply }: { data: Snapshot; apply: Apply }) {
  const [pending, setPending] = useState<"outage" | "lose" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(body: object, which: "outage" | "lose") {
    if (pending) return;
    setPending(which);
    setError(null);
    const r = await request<Snapshot>("/api/failure-mode", "Couldn't change the switch. Please try again.", { method: "POST", body });
    setPending(null);
    if (r.ok) apply(r.data);
    else setError(r.message);
  }

  return (
    <section aria-labelledby="failure-heading" className={`${cardClass} flex flex-col gap-4 p-4 sm:p-5`}>
      <div>
        <h2 id="failure-heading" className={h2Class}>
          Test the failure handling
        </h2>
        <p className="mt-1 text-xs text-muted">These switches only change your own demo, not anyone else&apos;s.</p>
      </div>

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p id="outage-label" className="text-sm font-medium">
            HubSpot is down
          </p>
          <p id="outage-help" className="mt-0.5 text-xs text-muted">
            Every call to HubSpot gets a 503 before it leaves the app. Records retry after 2, 4 and 8 s, then show under Needs attention.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={data.outage}
          aria-labelledby="outage-label"
          aria-describedby="outage-help"
          disabled={pending === "outage"}
          onClick={() => void send({ outage: !data.outage }, "outage")}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors disabled:opacity-60 ${
            data.outage ? "border-danger bg-danger" : "border-border bg-ground"
          }`}
        >
          <span
            aria-hidden
            className={`inline-block size-5 rounded-full bg-surface shadow-sm transition-transform ${data.outage ? "translate-x-6" : "translate-x-1"}`}
          />
        </button>
      </div>
      {data.outage && (
        <p role="status" className="text-xs font-medium text-danger">
          HubSpot is down for your demo. New records will retry, then fail.
        </p>
      )}

      <div className="flex flex-col items-start gap-1.5 border-t border-border pt-4">
        <button
          type="button"
          disabled={data.loseNextReply || pending === "lose"}
          onClick={() => void send({ loseNextReply: true }, "lose")}
          className={btnSecondary}
        >
          Lose HubSpot&apos;s next reply
        </button>
        <p className="text-xs text-muted">
          {data.loseNextReply
            ? "Ready: HubSpot will save the next record, but its answer won't arrive."
            : "HubSpot really saves the next record, then its answer is dropped. The retry updates that same record instead of making a second one."}
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </section>
  );
}

function RealVsMocked() {
  return (
    <section aria-labelledby="real-heading" className={`${cardClass} flex flex-col gap-2 p-4 text-sm sm:p-5`}>
      <h2 id="real-heading" className={h2Class}>
        What&apos;s real and what&apos;s mocked
      </h2>
      <p className="font-semibold">HubSpot stands in for your CRM.</p>
      <p>
        <span className="font-semibold">Real:</span> the sync rules (queue, retries, match keys, resend) and every write to a free HubSpot
        test account.
      </p>
      <p>
        <span className="font-semibold">Mocked:</span> &quot;Your app&quot; is a sample stand-in for your Node.js app; customers and
        orders are sample data; the two failure switches act just before the HubSpot call.
      </p>
      <p>
        <span className="font-semibold">In your build:</span> the queue lives in your PostgreSQL and the target is your own system&apos;s REST
        API.
      </p>
    </section>
  );
}

function SyncActivity({ data, apply }: { data: Snapshot; apply: Apply }) {
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reset() {
    if (pending) return;
    setPending(true);
    setError(null);
    const r = await request<Snapshot>("/api/reset", "Couldn't reset the demo. Please try again.", { method: "POST", body: {} });
    setPending(false);
    setAsking(false);
    if (r.ok) apply(r.data);
    else setError(r.message);
  }

  return (
    <section aria-labelledby="activity-heading" className={`${cardClass} flex min-w-0 flex-col`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex items-baseline gap-2">
          <h2 id="activity-heading" className={h2Class}>
            Sync activity
          </h2>
          <span className="text-xs text-muted">{plural(data.rows.length, "record", "records")}, newest first</span>
        </div>
        {asking ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm">Reset the app side of your demo to the sample data? Records already in HubSpot stay there.</span>
            <button type="button" onClick={() => void reset()} disabled={pending} className={btnPrimary}>
              {pending ? <Spinner /> : null}
              Yes, reset
            </button>
            <button type="button" onClick={() => setAsking(false)} disabled={pending} className={btnSecondary}>
              Keep my demo
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setAsking(true)} className={btnSecondary}>
            Reset demo
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="px-4 pt-3 text-sm font-medium text-danger sm:px-5">
          {error}
        </p>
      )}
      {data.rows.length === 0 ? (
        <p className="px-4 py-4 text-sm text-muted sm:px-5">
          Nothing sent yet. Create an account or place an order in{" "}
          <Link href="/app" className="font-medium text-accent underline underline-offset-2">
            Your app
          </Link>
          .
        </p>
      ) : (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="text-xs text-muted">
            <tr className="border-b border-border">
              <th scope="col" className="px-4 py-2 font-medium sm:px-5">
                Record
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Type
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Status
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Tries
              </th>
              <th scope="col" className="px-4 py-2 font-medium sm:px-5">
                Last update
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.rows.map((r) => (
              <tr key={r.id} className="align-top">
                <td className="max-w-[22rem] px-4 py-2 sm:px-5">
                  <Link href={`/records/${r.id}`} className="font-mono text-xs font-medium text-accent underline-offset-2 hover:underline">
                    {r.id}
                  </Link>
                  <p dir="auto" className="truncate font-medium">
                    {r.name}
                  </p>
                  {r.detail && (
                    <p dir="auto" className="truncate text-xs text-muted">
                      {r.detail}
                    </p>
                  )}
                </td>
                <td className="px-3 py-2 text-muted">{r.kind === "customer" ? "Customer" : "Order"}</td>
                <td className="px-3 py-2">
                  <StatusPill status={r.status} label={r.statusLabel} />
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">{r.tries}</td>
                <td className="px-4 py-2 text-xs whitespace-nowrap text-muted sm:px-5">
                  {r.updatedAt ? stamp(r.updatedAt) : day(r.date)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
    </section>
  );
}
