// Simulated CRM: an in-memory stand-in with the same "update or create by key"
// behaviour as a real CRM API. One per demo workspace, so visitors never share it.

import type { ContactInput, CrmAdapter, CrmContact, CrmDeal, DealInput, UpsertResult } from "@/lib/crm/adapter";
import { STAGE_LABEL } from "@/lib/crm/adapter";
import { seedHandEnteredContacts } from "@/lib/demo-data";

type StoredContact = ContactInput & { id: string; createdBy: CrmContact["createdBy"] };
type StoredDeal = DealInput & { id: string; contactId: string | null };

export type SimCrmState = {
  contacts: Map<string, StoredContact>; // key: lower-case email
  deals: Map<string, StoredDeal>; // key: app_order_id
  nextId: number;
};

export function newSimCrm(): SimCrmState {
  const state: SimCrmState = { contacts: new Map(), deals: new Map(), nextId: 501 };
  for (const h of seedHandEnteredContacts) {
    const id = String(state.nextId++);
    const c: StoredContact = {
      id,
      email: h.email,
      firstname: h.firstname,
      lastname: h.lastname,
      app_customer_id: "",
      createdBy: "Entered by hand",
    };
    if (h.phone) c.phone = h.phone;
    if (h.company) c.company = h.company;
    state.contacts.set(h.email.toLowerCase(), c);
  }
  return state;
}

export function simulatedAdapter(state: SimCrmState): CrmAdapter {
  return {
    mode: "simulated",

    async upsertContact(input: ContactInput): Promise<UpsertResult> {
      const key = input.email.toLowerCase();
      const existing = state.contacts.get(key);
      if (existing) {
        Object.assign(existing, input); // fields left out (empty phone/company) keep their value
        return { id: existing.id, created: false };
      }
      const id = String(state.nextId++);
      state.contacts.set(key, { ...input, id, createdBy: "Sync" });
      return { id, created: true };
    },

    async upsertDeal(input: DealInput): Promise<UpsertResult> {
      const existing = state.deals.get(input.app_order_id);
      if (existing) {
        Object.assign(existing, input);
        return { id: existing.id, created: false };
      }
      const id = String(state.nextId++);
      state.deals.set(input.app_order_id, { ...input, id, contactId: null });
      return { id, created: true };
    },

    async associate(dealId: string, contactId: string): Promise<void> {
      for (const d of state.deals.values()) if (d.id === dealId) d.contactId = contactId;
    },

    async listContacts(): Promise<CrmContact[]> {
      return [...state.contacts.values()]
        .sort((a, b) => Number(a.id) - Number(b.id))
        .map((c) => ({
          id: c.id,
          name: `${c.firstname} ${c.lastname}`.trim(),
          email: c.email,
          company: c.company ?? "",
          customerId: c.app_customer_id,
          createdBy: c.createdBy,
        }));
    },

    async listDeals(): Promise<CrmDeal[]> {
      const byId = new Map([...state.contacts.values()].map((c) => [c.id, c]));
      return [...state.deals.values()]
        .sort((a, b) => Number(a.id) - Number(b.id))
        .map((d) => {
          const c = d.contactId ? byId.get(d.contactId) : undefined;
          return {
            id: d.id,
            dealname: d.dealname,
            orderId: d.app_order_id,
            amount: d.amount,
            stage: STAGE_LABEL[d.dealstage] ?? d.dealstage,
            contact: c ? `${c.firstname} ${c.lastname}`.trim() : "",
          };
        });
    },
  };
}
