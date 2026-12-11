import type { NextRequest } from "next/server";
import { CrmError, serverCrmMode } from "@/lib/crm/adapter";
import { simulate } from "@/lib/simulate";
import { crmAdapter } from "@/lib/sync";

// GET /api/crm: what the HubSpot test account holds right now, read back from HubSpot.
// Without the key: { crm: "not_connected" } and empty lists (the page shows "CRM not connected: the server has no HubSpot key yet.").
// ?simulate=empty returns empty lists (QA for the empty state).
export async function GET(req: NextRequest) {
  const simulated = await simulate(req, "Couldn't load the HubSpot records.");
  if (simulated) return simulated;
  const crm = serverCrmMode();
  if (crm !== "hubspot" || req.nextUrl.searchParams.get("simulate") === "empty") {
    return Response.json({ crm, contacts: [], deals: [] }, { headers: { "cache-control": "no-store" } });
  }
  try {
    const adapter = crmAdapter();
    const [contacts, deals] = await Promise.all([adapter.listContacts(), adapter.listDeals()]);
    return Response.json({ crm, contacts, deals }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    const message =
      err instanceof CrmError && err.kind === "auth"
        ? "Couldn't load the HubSpot records. HubSpot refused the access key."
        : "Couldn't load the HubSpot records.";
    return Response.json({ message }, { status: 502 });
  }
}
