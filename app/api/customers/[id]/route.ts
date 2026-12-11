import type { NextRequest } from "next/server";
import { resend } from "@/lib/sync";
import { emailError, MSG } from "@/lib/validation";
import { getWorkspace, jsonBody } from "@/lib/workspace-request";

// PATCH /api/customers/:id { email }: fix an email the CRM won't take, then resend ("Save and resend").
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/customers/[id]">) {
  const { id } = await ctx.params;
  const ws = await getWorkspace(req);
  const customer = ws.customers.find((c) => c.id === id);
  const item = ws.items.get(id);
  if (!customer || !item) return Response.json({ message: "We can't find that customer." }, { status: 404 });
  if (item.status === "in_crm") {
    return Response.json({ message: "This customer is already in HubSpot. Nothing to resend." }, { status: 409 });
  }
  const body = await jsonBody(req);
  const email = typeof body.email === "string" ? body.email.trim() : "";
  let error = emailError(email);
  if (!error && ws.customers.some((c) => c.id !== id && c.email.trim().toLowerCase() === email.toLowerCase())) {
    error = MSG.emailTaken;
  }
  if (error) return Response.json({ message: error, errors: { email: error } }, { status: 400 });
  customer.email = email;
  resend(ws, id);
  return Response.json({ ok: true });
}
