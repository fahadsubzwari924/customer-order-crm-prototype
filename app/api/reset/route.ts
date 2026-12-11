import type { NextRequest } from "next/server";
import { resetWorkspace, snapshot } from "@/lib/sync";
import { getWorkspace } from "@/lib/workspace-request";

// POST /api/reset: the app side of this browser's demo goes back to seed v1. Records already
// sent to the HubSpot test account stay there. Other visitors are untouched.
export async function POST(req: NextRequest) {
  const ws = await getWorkspace(req);
  const fresh = resetWorkspace(ws);
  return Response.json(snapshot(fresh));
}
