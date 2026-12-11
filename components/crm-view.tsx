"use client";

import { useCallback, useEffect, useState } from "react";
import { btnSecondary, cardClass, CrmChip, ErrorBox, h2Class, NotConnectedBanner, PageHeading, Spinner } from "@/components/ui";
import { MAPPING_TABLE } from "@/lib/crm-mapping";
import { money } from "@/lib/format";
import { request } from "@/lib/request";
import type { CrmContact, CrmDeal, CrmMode } from "@/lib/sync-types";

type Data = { crm: CrmMode; contacts: CrmContact[]; deals: CrmDeal[] };
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: Data };

const LOAD_ERROR = "Couldn't load the HubSpot records.";

function amount(text: string): string {
  const n = Number(text);
  return text !== "" && Number.isFinite(n) ? money(Math.round(n * 100)) : text;
}

export function CrmView() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (showLoading: boolean) => {
    if (showLoading) setState({ kind: "loading" });
    else setRefreshing(true);
    const r = await request<Data>("/api/crm", LOAD_ERROR);
    setRefreshing(false);
    if (r.ok) setState({ kind: "ready", data: r.data });
    else setState({ kind: "error", message: r.message.startsWith(LOAD_ERROR) ? r.message : LOAD_ERROR });
  }, []);

  useEffect(() => {
    void load(true);
  }, [load]);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {state.kind === "ready" ? <CrmChip mode={state.data.crm} /> : <span aria-hidden className="h-6 w-40 rounded-sm bg-border" />}
        </div>
        <PageHeading>What HubSpot holds</PageHeading>
        <p className="max-w-3xl text-sm text-muted sm:text-base">
          Read back from HubSpot itself, so you can check that each customer and order is there once, with the same fields every
          time.
        </p>
        {state.kind === "ready" && state.data.crm === "hubspot" && (
          <p className="max-w-3xl text-sm">HubSpot test account, shared by every visitor. Its search can take up to 10 s to catch up.</p>
        )}
        <div>
          <button type="button" onClick={() => void load(false)} disabled={refreshing || state.kind === "loading"} className={btnSecondary}>
            {refreshing ? <Spinner /> : null}
            Refresh
          </button>
        </div>
      </section>

      {state.kind === "loading" && (
        <div aria-busy="true" className="flex flex-col gap-4">
          <p className="flex items-center gap-2 text-sm text-muted">
            <Spinner className="text-accent" /> Loading HubSpot records
          </p>
          <div className="h-64 animate-pulse rounded-lg bg-border" />
          <div className="h-64 animate-pulse rounded-lg bg-border" />
        </div>
      )}
      {state.kind === "error" && <ErrorBox message={state.message} onRetry={() => void load(true)} />}
      {state.kind === "ready" && state.data.crm !== "hubspot" && <NotConnectedBanner />}
      {state.kind === "ready" && state.data.crm === "hubspot" && (
        <>
          <section aria-labelledby="contacts-heading" className={`${cardClass} min-w-0`}>
            <h2 id="contacts-heading" className={`${h2Class} border-b border-border px-4 py-3 sm:px-5`}>
              Contacts: {state.data.contacts.length}
            </h2>
            {state.data.contacts.length === 0 ? (
              <p className="px-4 py-4 text-sm sm:px-5">No records in HubSpot yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[44rem] text-left text-sm">
                  <thead className="text-xs text-muted">
                    <tr className="border-b border-border">
                      {["Name", "Email", "Company", "Customer ID"].map((h) => (
                        <th key={h} scope="col" className="px-4 py-2 font-medium first:sm:pl-5">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {state.data.contacts.map((c) => (
                      <tr key={c.id} className="align-top">
                        <td dir="auto" className="max-w-[16rem] px-4 py-2 font-medium break-words sm:pl-5">
                          {c.name}
                        </td>
                        <td className="max-w-[16rem] px-4 py-2 break-all">{c.email}</td>
                        <td dir="auto" className="max-w-[16rem] px-4 py-2 break-words text-muted">
                          {c.company || "None"}
                        </td>
                        <td className="px-4 py-2 font-mono text-xs whitespace-nowrap">{c.customerId || "Not set"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-labelledby="deals-heading" className={`${cardClass} min-w-0`}>
            <h2 id="deals-heading" className={`${h2Class} border-b border-border px-4 py-3 sm:px-5`}>
              Deals: {state.data.deals.length}
            </h2>
            {state.data.deals.length === 0 ? (
              <p className="px-4 py-4 text-sm sm:px-5">No records in HubSpot yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[44rem] text-left text-sm">
                  <thead className="text-xs text-muted">
                    <tr className="border-b border-border">
                      {["Deal name", "Order number", "Amount", "Stage", "Contact"].map((h) => (
                        <th key={h} scope="col" className={`px-4 py-2 font-medium first:sm:pl-5 ${h === "Amount" ? "text-right" : ""}`}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {state.data.deals.map((d) => (
                      <tr key={d.id} className="align-top">
                        <td dir="auto" className="max-w-[20rem] px-4 py-2 break-words sm:pl-5">
                          {d.dealname}
                        </td>
                        <td className="px-4 py-2 font-mono text-xs whitespace-nowrap">{d.orderId}</td>
                        <td className="px-4 py-2 text-right font-mono whitespace-nowrap tabular-nums">{amount(d.amount)}</td>
                        <td className="px-4 py-2 whitespace-nowrap">{d.stage}</td>
                        <td dir="auto" className="max-w-[14rem] px-4 py-2 break-words">
                          {d.contact || "Not linked"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      <section aria-labelledby="mapping-heading" className={`${cardClass} min-w-0`}>
        <div className="border-b border-border px-4 py-3 sm:px-5">
          <h2 id="mapping-heading" className={h2Class}>
            Same fields every time
          </h2>
          <p className="mt-1 text-xs text-muted">One mapping file decides what goes where. The two match keys are what stop duplicates.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="text-xs text-muted">
              <tr className="border-b border-border">
                <th scope="col" className="px-4 py-2 font-medium sm:pl-5">
                  App field
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  HubSpot field
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {MAPPING_TABLE.map((m) => (
                <tr key={m.app}>
                  <td className="px-4 py-2 sm:pl-5">{m.app}</td>
                  <td className="px-4 py-2 font-mono text-xs">{m.crm}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="max-w-3xl text-sm text-muted">
        In your app this queue is a table in your PostgreSQL, written in the same transaction as the customer or order, so a restart
        can&apos;t lose a record.
      </p>
    </div>
  );
}
