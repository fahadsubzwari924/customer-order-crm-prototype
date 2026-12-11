"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { btnSecondary, cardClass, ErrorBox, h2Class, PageHeading, Spinner, StatusPill } from "@/components/ui";
import { stamp } from "@/lib/format";
import { request } from "@/lib/request";
import type { RecordDetail } from "@/lib/sync-types";

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "missing" }
  | { kind: "ready"; data: RecordDetail };

const LOAD_ERROR = "Couldn't load this record.";
const POLL_MS = 2000;

export function RecordView({ id }: { id: string }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const alive = useRef(true);

  const load = useCallback(
    async (showLoading: boolean) => {
      if (timer.current) window.clearTimeout(timer.current);
      if (showLoading) setState({ kind: "loading" });
      const r = await request<RecordDetail>(`/api/records/${encodeURIComponent(id)}`, LOAD_ERROR);
      if (!alive.current) return;
      if (!r.ok) {
        setState(r.status === 404 ? { kind: "missing" } : { kind: "error", message: LOAD_ERROR });
        return;
      }
      setState({ kind: "ready", data: r.data });
      // Keep watching while the record is still moving through the queue.
      if (["on_its_way", "retrying", "waiting"].includes(r.data.status)) {
        timer.current = window.setTimeout(() => void load(false), POLL_MS);
      }
    },
    [id],
  );

  useEffect(() => {
    alive.current = true;
    void load(true);
    return () => {
      alive.current = false;
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [load]);

  async function resend() {
    if (pending) return;
    setPending(true);
    setActionError(null);
    const r = await request<unknown>(`/api/records/${encodeURIComponent(id)}/resend`, "Couldn't resend. Please try again.", {
      method: "POST",
      body: {},
    });
    setPending(false);
    if (r.ok) void load(false);
    else setActionError(r.message);
  }

  const kindWord = id.startsWith("CUS") ? "Customer" : "Order";

  return (
    <div className="flex flex-col gap-5">
      <Link href="/" className="w-fit text-sm font-medium text-accent underline-offset-2 hover:underline">
        Back to the sync
      </Link>
      <PageHeading>
        {kindWord} <span className="font-mono">{id}</span>
      </PageHeading>

      {state.kind === "loading" && (
        <div aria-busy="true" className="flex flex-col gap-4">
          <p className="flex items-center gap-2 text-sm text-muted">
            <Spinner className="text-accent" /> Loading this record
          </p>
          <div className="h-40 animate-pulse rounded-lg bg-border" />
        </div>
      )}
      {state.kind === "error" && <ErrorBox message={state.message} onRetry={() => void load(true)} />}
      {state.kind === "missing" && (
        <div className={`${cardClass} flex flex-col items-start gap-3 p-5`}>
          <p className="font-medium">We can&apos;t find that record in your demo.</p>
          <p className="text-sm text-muted">It may have been cleared by Reset demo.</p>
          <Link href="/" className={btnSecondary}>
            Back to the sync
          </Link>
        </div>
      )}
      {state.kind === "ready" && (
        <>
          <section className={`${cardClass} flex flex-col gap-4 p-4 sm:p-5`}>
            <div className="flex flex-wrap items-center gap-3">
              <p dir="auto" className="text-lg font-semibold break-words">
                {state.data.name}
              </p>
              <StatusPill status={state.data.status} label={state.data.statusLabel} />
              <span className="text-sm text-muted">Tries {state.data.tries}</span>
            </div>
            {state.data.reason && (
              <p dir="auto" className={`text-sm font-medium break-words ${state.data.status === "failed" || state.data.status === "held" ? "text-danger" : ""}`}>
                {state.data.reason}
              </p>
            )}
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {state.data.fields.map((f) => (
                <div key={f.label} className="flex min-w-0 flex-col">
                  <dt className="text-xs text-muted">{f.label}</dt>
                  <dd dir="auto" className="break-words">
                    {f.value || "None"}
                  </dd>
                </div>
              ))}
            </dl>
            {state.data.canResend && (
              <div className="flex flex-col items-start gap-1.5">
                <button type="button" onClick={() => void resend()} disabled={pending} className={btnSecondary}>
                  {pending ? <Spinner /> : null}
                  {pending ? "Resending" : "Resend"}
                </button>
                {actionError && <p className="text-sm font-medium text-danger">{actionError}</p>}
              </div>
            )}
          </section>

          <section aria-labelledby="tries-heading" className={`${cardClass} flex flex-col`}>
            <h2 id="tries-heading" className={`${h2Class} border-b border-border px-4 py-3 sm:px-5`}>
              Every try
            </h2>
            {state.data.attempts.length === 0 ? (
              <p className="px-4 py-4 text-sm sm:px-5">Not sent yet.</p>
            ) : (
              <ol className="divide-y divide-border">
                {state.data.attempts.map((a, i) => {
                  const newRound = i > 0 && a.round !== state.data.attempts[i - 1].round;
                  return (
                    <Fragment key={`${a.round}-${a.n}`}>
                      {newRound && (
                        <li className="bg-ground px-4 py-1.5 text-xs font-medium text-muted sm:px-5">Resent by you, tries start again</li>
                      )}
                      <li className="flex flex-col gap-0.5 px-4 py-2.5 text-sm sm:flex-row sm:items-baseline sm:gap-4 sm:px-5">
                        <span className="w-14 shrink-0 font-medium">Try {a.n}</span>
                        <span className="shrink-0 text-xs text-muted">{stamp(a.at)}</span>
                        <span className={`font-medium ${a.ok ? "text-success" : "text-danger"}`}>{a.result}</span>
                      </li>
                    </Fragment>
                  );
                })}
              </ol>
            )}
          </section>
        </>
      )}
    </div>
  );
}
