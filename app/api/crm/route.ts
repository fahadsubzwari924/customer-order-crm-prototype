import type { NextRequest } from "next/server";
import { CrmError } from "@/lib/crm/adapter";
import { simulate } from "@/lib/simulate";
import { adapterFor } from "@/lib/sync";
import { getWorkspace } from "@/lib/workspace-request";

// GET /api/crm: what the CRM holds right now, read back from the active adapter.
// ?simulate=empty returns empty lists (QA for the empty state).
export async function GET(req: NextRequest) {
  const simulated = await simulate(req, "Couldn't load the CRM records.");
  if (simulated) return simulated;
  const ws = await getWorkspace(req);
  if (req.nextUrl.searchParams.get("simulate") === "empty") {
    return Response.json({ crm: ws.mode, contacts: [], deals: [] });
  }
  try {
    const adapter = adapterFor(ws);
    const [contacts, deals] = await Promise.all([adapter.listContacts(), adapter.listDeals()]);
    return Response.json({ crm: ws.mode, contacts, deals }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    const message =
      err instanceof CrmError && err.kind === "auth"
        ? "Couldn't load the CRM records. The CRM refused the access key."
        : "Couldn't load the CRM records.";
    return Response.json({ message }, { status: 502 });
  }
}
