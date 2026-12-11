"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { request } from "@/lib/request";
import type { Snapshot } from "@/lib/sync-types";

export type SyncState = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: Snapshot };

const POLL_MS = 1500;
const LOAD_ERROR = "Couldn't load the sync status.";

/**
 * Loads /api/state and, when `poll` is on, asks again 1.5 s after each answer
 * (never overlapping, so a slow server gets one request at a time).
 * A ?crm=simulated|auto in the page URL is sent once, then removed from the address bar.
 */
export function useSyncState({ poll }: { poll: boolean }) {
  const [state, setState] = useState<SyncState>({ kind: "loading" });
  const timer = useRef<number | null>(null);
  const alive = useRef(true);
  const crmParam = useRef<string | null>(null);
  const gen = useRef(0); // only the newest request may schedule the next poll

  const load = useCallback(
    async (showLoading: boolean) => {
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = null;
      if (showLoading) setState({ kind: "loading" });
      const mine = ++gen.current;
      const crm = crmParam.current;
      const r = await request<Snapshot>(crm ? `/api/state?crm=${encodeURIComponent(crm)}` : "/api/state", LOAD_ERROR);
      if (!alive.current || mine !== gen.current) return;
      if (crm) {
        crmParam.current = null;
        const url = new URL(window.location.href);
        url.searchParams.delete("crm");
        window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
      }
      if (!r.ok) {
        setState({ kind: "error", message: LOAD_ERROR });
        return;
      }
      setState({ kind: "ready", data: r.data });
      if (poll) timer.current = window.setTimeout(() => void load(false), POLL_MS);
    },
    [poll],
  );

  useEffect(() => {
    alive.current = true;
    const crm = new URLSearchParams(window.location.search).get("crm");
    crmParam.current = crm === "simulated" || crm === "auto" ? crm : null;
    void load(true);
    return () => {
      alive.current = false;
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [load]);

  /** Show a snapshot an action returned right away, then keep polling. */
  const apply = useCallback(
    (data: Snapshot) => {
      gen.current += 1; // an in-flight poll answer is older than this; drop it
      setState({ kind: "ready", data });
      if (timer.current) window.clearTimeout(timer.current);
      if (poll) timer.current = window.setTimeout(() => void load(false), POLL_MS);
    },
    [load, poll],
  );

  return { state, reload: () => void load(true), refresh: () => void load(false), apply };
}
