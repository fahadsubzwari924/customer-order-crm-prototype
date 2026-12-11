import type { NextRequest } from "next/server";
import { allowCrmWrite, clientIp } from "@/lib/crm/write-limit";
import { simulate } from "@/lib/simulate";
import { addCustomer, MAX_CUSTOMERS } from "@/lib/sync";
import { cleanSignUp, MSG } from "@/lib/validation";
import { getWorkspace, jsonBody } from "@/lib/workspace-request";

// POST /api/customers: "Create account" in the sample app. The new customer is queued for the CRM at once.
export async function POST(req: NextRequest) {
  const simulated = await simulate(req, "Couldn't save the sign-up. Please try again.");
  if (simulated) return simulated;
  const ws = await getWorkspace(req);
  const { fields, errors } = cleanSignUp(await jsonBody(req));

  if (!errors.email && ws.customers.some((c) => c.email.trim().toLowerCase() === fields.email.toLowerCase())) {
    errors.email = MSG.emailTaken;
  }
  const keys = Object.keys(errors) as (keyof typeof errors)[];
  if (keys.length) {
    return Response.json({ message: errors[keys[0]], errors }, { status: 400 });
  }
  if (ws.customers.length >= MAX_CUSTOMERS) {
    return Response.json(
      { message: `This demo holds up to ${MAX_CUSTOMERS} customers. Click Reset demo on the Sync page to start again.` },
      { status: 400 },
    );
  }
  const held = ws.mode === "hubspot" && !allowCrmWrite(clientIp(req.headers));
  const c = addCustomer(ws, fields, held);
  return Response.json({ customer: { id: c.id, name: `${c.firstName} ${c.lastName}` } }, { status: 201 });
}
