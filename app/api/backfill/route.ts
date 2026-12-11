import type { NextRequest } from "next/server";
import { snapshot, startMove } from "@/lib/sync";
import { getWorkspace } from "@/lib/workspace-request";

// POST /api/backfill: the one-time move of records from before the sync went live.
// Picks only records that are "Not in CRM yet" and sends them through the same queue and keys,
// so running it again can't create duplicates.
export async function POST(req: NextRequest) {
  const ws = await getWorkspace(req);
  const started = startMove(ws);
  if (!started.ok) return Response.json({ message: started.message }, { status: 409 });
  return Response.json(snapshot(ws));
}
