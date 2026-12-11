import type { NextRequest } from "next/server";
import { simulate } from "@/lib/simulate";
import { snapshot } from "@/lib/sync";
import { getWorkspace } from "@/lib/workspace-request";

// GET /api/state: this browser's sync status (counters, queue, needs attention, activity).
// ?crm=simulated|auto starts a fresh workspace in that mode. ?simulate=slow|error for QA.
export async function GET(req: NextRequest) {
  const simulated = await simulate(req, "Couldn't load the sync status.");
  if (simulated) return simulated;
  const ws = await getWorkspace(req, { allowModeSwitch: true });
  return Response.json(snapshot(ws), { headers: { "cache-control": "no-store" } });
}
