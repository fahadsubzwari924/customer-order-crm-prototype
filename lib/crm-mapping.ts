// "Same fields every time": the one config that turns an app customer or order into
// CRM fields. /crm shows MAPPING_TABLE so the client can check it line by line.

import type { ContactInput, DealInput } from "@/lib/crm/adapter";
import { productById, type Customer, type Order, type OrderStatus } from "@/lib/demo-data";
import { amountString } from "@/lib/format";

export const MAPPING_TABLE: { app: string; crm: string }[] = [
  { app: "First name", crm: "Contact firstname" },
  { app: "Last name", crm: "Contact lastname" },
  { app: "Email (match key)", crm: "Contact email" },
  { app: "Phone", crm: "Contact phone (empty stays empty)" },
  { app: "Company", crm: "Contact company (empty stays empty)" },
  { app: "Customer ID", crm: "Contact app_customer_id (\"demo-\" + id)" },
  { app: "Order number (match key)", crm: "Deal app_order_id" },
  { app: "\"[Demo] Order ORD-2001 · Kraft mailer box (pack of 50) × 2\"", crm: "Deal dealname" },
  { app: "Total (GBP)", crm: "Deal amount (2 decimals)" },
  { app: "Order date", crm: "Deal closedate" },
  { app: "Status: Paid / Awaiting payment / Cancelled", crm: "Deal dealstage: closedwon / contractsent / closedlost" },
  { app: "Customer", crm: "Deal linked to the contact" },
];

const STAGE: Record<OrderStatus, DealInput["dealstage"]> = {
  Paid: "closedwon",
  "Awaiting payment": "contractsent",
  Cancelled: "closedlost",
};

export function toContact(c: Customer): ContactInput {
  const out: ContactInput = {
    email: c.email.trim().toLowerCase(),
    firstname: c.firstName,
    lastname: c.lastName,
    app_customer_id: `demo-${c.id}`,
  };
  if (c.phone) out.phone = c.phone;
  if (c.company) out.company = c.company;
  return out;
}

export function dealName(o: Order): string {
  const p = productById(o.productId);
  return `[Demo] Order ${o.id} · ${p?.name ?? "Item"} × ${o.quantity}`;
}

export function toDeal(o: Order): DealInput {
  return {
    app_order_id: o.id,
    dealname: dealName(o),
    amount: amountString(o.totalPence),
    closedate: `${o.date}T12:00:00.000Z`,
    dealstage: STAGE[o.status],
  };
}
