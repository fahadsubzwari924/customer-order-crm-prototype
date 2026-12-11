// One interface for every CRM. The sync engine only talks to this, so swapping the
// demo's HubSpot test account for the client's own CRM means one new file like
// hubspot.ts, nothing else.

// "not_connected": HUBSPOT_ACCESS_TOKEN isn't set yet, so nothing is sent (no fake CRM).
export type CrmMode = "hubspot" | "not_connected";

export type ContactInput = {
  email: string; // match key: update or create by email
  firstname: string;
  lastname: string;
  phone?: string; // left out when empty, so an existing value isn't wiped
  company?: string;
  app_customer_id: string; // "demo-CUS-1001"
};

export type DealInput = {
  app_order_id: string; // match key: update or create by the app's order number
  dealname: string;
  amount: string; // "37.00"
  closedate: string; // ISO date-time
  dealstage: "closedwon" | "contractsent" | "closedlost";
};

export type UpsertResult = { id: string; created: boolean };

export type CrmContact = {
  id: string;
  name: string;
  email: string;
  company: string;
  customerId: string; // "" when the CRM record has none yet
};

export type CrmDeal = {
  id: string;
  dealname: string;
  orderId: string;
  amount: string;
  stage: string;
  contact: string;
};

export interface CrmAdapter {
  upsertContact(c: ContactInput): Promise<UpsertResult>;
  upsertDeal(d: DealInput): Promise<UpsertResult>;
  associate(dealId: string, contactId: string): Promise<void>;
  listContacts(): Promise<CrmContact[]>;
  listDeals(): Promise<CrmDeal[]>;
}

/**
 * kind "temporary": timeout, network, 429, 5xx -> retried automatically.
 * kind "permanent": the CRM rejected the data (400) -> needs a fix, no retry.
 * kind "auth": 401/403 -> the access key is wrong or missing scopes.
 * `code` is what the UI shows in brackets: "503", "429", "timeout", "network".
 */
export class CrmError extends Error {
  constructor(
    public kind: "temporary" | "permanent" | "auth",
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "CrmError";
  }
}

/** Server config: "hubspot" when the key variable is set (any format), else "not_connected". Never exposes the value. */
export function serverCrmMode(): CrmMode {
  return (process.env.HUBSPOT_ACCESS_TOKEN ?? "").trim() ? "hubspot" : "not_connected";
}

export const STAGE_LABEL: Record<string, string> = {
  closedwon: "Closed won",
  contractsent: "Contract sent",
  closedlost: "Closed lost",
};
