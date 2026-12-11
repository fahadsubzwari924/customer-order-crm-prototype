import type { NextRequest } from "next/server";
import { allowCrmWrite, clientIp } from "@/lib/crm/write-limit";
import { productById } from "@/lib/demo-data";
import { simulate } from "@/lib/simulate";
import { addOrder, MAX_ORDERS } from "@/lib/sync";
import { MSG, parseQuantity, type OrderErrors } from "@/lib/validation";
import { getWorkspace, jsonBody } from "@/lib/workspace-request";

// POST /api/orders: "Place order" in the sample app. Queued for the CRM at once; it waits for its customer if needed.
export async function POST(req: NextRequest) {
  const simulated = await simulate(req, "Couldn't place the order. Please try again.");
  if (simulated) return simulated;
  const ws = await getWorkspace(req);
  const body = await jsonBody(req);

  const errors: OrderErrors = {};
  const customerId = typeof body.customerId === "string" ? body.customerId : "";
  const productId = typeof body.productId === "string" ? body.productId : "";
  if (!ws.customers.some((c) => c.id === customerId)) errors.customerId = MSG.customer;
  const product = productById(productId);
  if (!product || !product.orderable) errors.productId = MSG.product;
  const quantity = parseQuantity(body.quantity);
  if (quantity === null) errors.quantity = MSG.quantity;

  const keys = Object.keys(errors) as (keyof OrderErrors)[];
  if (keys.length || quantity === null) {
    return Response.json({ message: errors[keys[0]] ?? MSG.quantity, errors }, { status: 400 });
  }
  if (ws.orders.length >= MAX_ORDERS) {
    return Response.json(
      { message: `This demo holds up to ${MAX_ORDERS} orders. Click Reset demo on the Sync page to start again.` },
      { status: 400 },
    );
  }
  const held = ws.mode === "hubspot" && !allowCrmWrite(clientIp(req.headers));
  const o = addOrder(ws, customerId, productId, quantity, held);
  return Response.json({ order: { id: o.id } }, { status: 201 });
}
