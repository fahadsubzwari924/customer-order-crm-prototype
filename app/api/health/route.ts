import { connection } from "next/server";
import { serverCrmMode } from "@/lib/crm/adapter";

// Railway healthcheck path: /api/health
// Reports which CRM the server would use (token present or not), never the token itself.
export async function GET() {
  await connection(); // read the env at request time, not at build time
  return Response.json({ status: "ok", crm: serverCrmMode() });
}
