// Finds (or starts) this browser's demo workspace from the demo_ws cookie.
// ?crm=simulated: fresh workspace in simulated mode, remembered in cookie crm_mode.
// ?crm=auto: clears crm_mode, fresh workspace in the server's mode.

import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { serverCrmMode, type CrmMode } from "@/lib/crm/adapter";
import { createWorkspace, ensureWorker, findWorkspace, type Workspace } from "@/lib/sync";

const WS_COOKIE = "demo_ws";
const MODE_COOKIE = "crm_mode";

export async function getWorkspace(req: NextRequest, opts: { allowModeSwitch?: boolean } = {}): Promise<Workspace> {
  ensureWorker();
  const jar = await cookies();
  const secure = req.headers.get("x-forwarded-proto") === "https";
  const base = { httpOnly: true, sameSite: "lax" as const, path: "/", secure };

  const crm = opts.allowModeSwitch ? req.nextUrl.searchParams.get("crm") : null;
  let mode: CrmMode;
  if (crm === "simulated") {
    jar.set(MODE_COOKIE, "simulated", { ...base, maxAge: 60 * 60 * 24 });
    mode = "simulated";
  } else if (crm === "auto") {
    jar.delete(MODE_COOKIE);
    mode = serverCrmMode();
  } else {
    const existing = findWorkspace(jar.get(WS_COOKIE)?.value);
    if (existing) {
      existing.lastSeen = Date.now();
      return existing;
    }
    mode = jar.get(MODE_COOKIE)?.value === "simulated" ? "simulated" : serverCrmMode();
  }

  const ws = createWorkspace(mode);
  jar.set(WS_COOKIE, ws.id, { ...base, maxAge: 60 * 60 * 24 });
  return ws;
}

/** Reads a JSON body; returns {} when it is missing or not an object. */
export async function jsonBody(req: NextRequest): Promise<Record<string, unknown>> {
  const body: unknown = await req.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
}
