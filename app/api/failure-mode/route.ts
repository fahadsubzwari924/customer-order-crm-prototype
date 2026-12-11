import type { NextRequest } from "next/server";
import { snapshot } from "@/lib/sync";
import { getWorkspace, jsonBody } from "@/lib/workspace-request";

// POST /api/failure-mode { outage: boolean } or { loseNextReply: true }
// Demo switches that make the CRM side fail on purpose, for this browser only.
export async function POST(req: NextRequest) {
  const ws = await getWorkspace(req);
  const body = await jsonBody(req);
  if (typeof body.outage !== "boolean" && body.loseNextReply !== true) {
    return Response.json({ message: "Send { outage: true or false } or { loseNextReply: true }." }, { status: 400 });
  }
  if (typeof body.outage === "boolean") ws.outage = body.outage;
  if (body.loseNextReply === true) ws.loseNextReply = true;
  return Response.json(snapshot(ws));
}
