"use client";

import { apiUrl } from "@/lib/api";

export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; message: string; errors?: Record<string, string> };

const OFFLINE = "Can't reach the server. Check your connection and try again.";

/** Client-side JSON request through apiUrl() (forwards the page's ?simulate=). */
export async function request<T>(path: string, fallback: string, init?: { method?: string; body?: unknown }): Promise<Result<T>> {
  try {
    const res = await fetch(apiUrl(path), {
      method: init?.method ?? "GET",
      cache: "no-store",
      headers: init?.body !== undefined ? { "content-type": "application/json" } : undefined,
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    const body: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const b = (body && typeof body === "object" ? body : {}) as { message?: unknown; errors?: unknown };
      return {
        ok: false,
        status: res.status,
        message: typeof b.message === "string" ? b.message : fallback,
        errors: b.errors && typeof b.errors === "object" ? (b.errors as Record<string, string>) : undefined,
      };
    }
    return { ok: true, data: body as T };
  } catch {
    return { ok: false, status: 0, message: OFFLINE };
  }
}
