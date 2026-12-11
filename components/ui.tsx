"use client";

import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import type { SyncStatus } from "@/lib/sync-types";

// Shared class strings so buttons and fields look the same everywhere (dense layout).
export const btnPrimary =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-semibold text-accent-contrast hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60";
export const btnSecondary =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-border bg-surface px-3.5 text-sm font-medium text-text hover:bg-ground disabled:cursor-not-allowed disabled:opacity-60";
export const btnDanger =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-danger bg-surface px-3.5 text-sm font-semibold text-danger hover:bg-ground disabled:cursor-not-allowed disabled:opacity-60";
export const inputClass =
  "block min-h-10 w-full min-w-0 rounded-md border border-border bg-surface px-3 text-sm text-text placeholder:text-muted aria-[invalid=true]:border-danger";
export const labelClass = "text-sm font-medium text-text";
export const cardClass = "rounded-lg border border-border bg-surface";
export const h2Class = "font-display text-base font-semibold";

/** Select with one 16 px chevron, vertically centred, never the browser's default arrow. */
export function Select({ className = "", children, ...rest }: ComponentProps<"select">) {
  return (
    <div className="relative">
      <select {...rest} className={`${inputClass} appearance-none pr-10 ${className}`}>
        {children}
      </select>
      <svg
        aria-hidden
        viewBox="0 0 16 16"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 6l4 4 4-4" />
      </svg>
    </div>
  );
}

// Moves keyboard focus to the new view's heading after in-app navigation,
// but not on the very first page load.
let hasNavigated = false;

export function PageHeading({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (hasNavigated) ref.current?.focus();
    hasNavigated = true;
  }, []);
  return (
    <h1 ref={ref} tabIndex={-1} className={`font-display text-2xl leading-tight font-semibold tracking-tight sm:text-3xl ${className}`}>
      {children}
    </h1>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm font-medium text-danger">
      {message}
    </p>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={`size-4 animate-spin ${className}`} fill="none">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

const pillTone: Record<SyncStatus, string> = {
  in_crm: "border-success text-success",
  failed: "border-danger text-danger",
  held: "border-danger text-danger",
  retrying: "border-accent text-accent",
  on_its_way: "border-border text-accent",
  waiting: "border-border text-muted",
  not_in_crm: "border-dashed border-border text-muted",
};

export function StatusPill({ status, label }: { status: SyncStatus; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-sm border bg-surface px-2 py-0.5 text-xs font-medium ${pillTone[status]}`}>
      {(status === "on_its_way" || status === "retrying") && <Spinner className="size-3" />}
      {label}
    </span>
  );
}

export function CrmChip({ mode }: { mode: "hubspot" | "not_connected" }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-sm border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-text">
      <span aria-hidden className={`size-2 rounded-full ${mode === "hubspot" ? "bg-success" : "bg-danger"}`} />
      {mode === "hubspot" ? "HubSpot: test account" : "HubSpot: not connected"}
    </span>
  );
}

/** Shown instead of the sync when HUBSPOT_ACCESS_TOKEN isn't set on the server. No fake data. */
export function NotConnectedBanner() {
  return (
    <div role="status" className={`${cardClass} flex flex-col gap-2 border-danger p-5`}>
      <p className="font-display text-lg font-semibold">HubSpot not connected: the server has no access key yet.</p>
      <p className="text-sm text-muted">
        This demo writes to a free HubSpot test account. Until the key is set, nothing is sent and nothing is shown. Once it&apos;s
        set, new customers and orders start reaching HubSpot by themselves.
      </p>
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className={`${cardClass} flex flex-col items-start gap-3 p-5`}>
      <p className="font-medium text-danger">{message}</p>
      <p className="text-sm text-muted">Nothing was lost. The sync keeps running on the server.</p>
      <button type="button" onClick={onRetry} className={btnPrimary}>
        Try again
      </button>
    </div>
  );
}
