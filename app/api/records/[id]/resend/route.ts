import type { NextRequest } from "next/server";
import { allowCrmWrite, clientIp, HELD_REASON } from "@/lib/crm/write-limit";
import { resend } from "@/lib/sync";
import { getWorkspace } from "@/lib/workspace-request";

// POST /api/records/:id/resend: queue a record again now. A record already in the CRM is left alone.
export async function POST(req: NextRequest, ctx: RouteContext<"/api/records/[id]/resend">) {
  const { id } = await ctx.params;
  const ws = await getWorkspace(req);
  const item = ws.items.get(id);
  if (!item) return Response.json({ message: "We can't find that record." }, { status: 404 });
  if (item.status === "held" && ws.mode === "hubspot" && !allowCrmWrite(clientIp(req.headers))) {
    return Response.json({ message: `${HELD_REASON}. Try again tomorrow.` }, { status: 429 });
  }
  const result = resend(ws, id);
  return Response.json({ result });
}
