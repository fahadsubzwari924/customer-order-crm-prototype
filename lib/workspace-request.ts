// Finds (or starts) this browser's demo workspace from the demo_ws cookie.

import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { createWorkspace, ensureWorker, findWorkspace, type Workspace } from "@/lib/sync";

const WS_COOKIE = "demo_ws";

export async function getWorkspace(req: NextRequest): Promise<Workspace> {
  ensureWorker();
  const jar = await cookies();
  const existing = findWorkspace(jar.get(WS_COOKIE)?.value);
  if (existing) {
    existing.lastSeen = Date.now();
    return existing;
  }
  const ws = createWorkspace();
  const secure = req.headers.get("x-forwarded-proto") === "https";
  jar.set(WS_COOKIE, ws.id, { httpOnly: true, sameSite: "lax", path: "/", secure, maxAge: 60 * 60 * 24 });
  return ws;
}

/** Reads a JSON body; returns {} when it is missing or not an object. */
export async function jsonBody(req: NextRequest): Promise<Record<string, unknown>> {
  const body: unknown = await req.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
}
