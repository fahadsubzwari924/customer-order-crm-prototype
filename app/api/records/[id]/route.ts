import type { NextRequest } from "next/server";
import { simulate } from "@/lib/simulate";
import { recordDetail } from "@/lib/sync";
import { getWorkspace } from "@/lib/workspace-request";

// GET /api/records/:id: one record's sync status and every try with its result.
export async function GET(req: NextRequest, ctx: RouteContext<"/api/records/[id]">) {
  const simulated = await simulate(req, "Couldn't load this record.");
  if (simulated) return simulated;
  const { id } = await ctx.params;
  const ws = await getWorkspace(req);
  const detail = recordDetail(ws, id);
  if (!detail) return Response.json({ message: "We can't find that record." }, { status: 404 });
  return Response.json(detail, { headers: { "cache-control": "no-store" } });
}
