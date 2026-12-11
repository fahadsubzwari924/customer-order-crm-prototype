// HubSpot adapter (real mode). Used only when HUBSPOT_ACCESS_TOKEN is set on the server.
// The token is read here and nowhere else: never logged, never returned, never sent to the browser.
//
// Keys that stop duplicates:
//   contacts: batch upsert with idProperty "email"
//   deals:    batch upsert with idProperty "app_order_id" (a custom property with unique values)
// A resend, a retry after a lost reply and a repeated move all land on the same CRM record.

import {
  CrmError,
  STAGE_LABEL,
  type ContactInput,
  type CrmAdapter,
  type CrmContact,
  type CrmDeal,
  type DealInput,
  type UpsertResult,
} from "@/lib/crm/adapter";

const BASE = "https://api.hubapi.com";
const TIMEOUT_MS = 8000;

type Json = Record<string, unknown>;

function token(): string {
  return (process.env.HUBSPOT_ACCESS_TOKEN ?? "").trim();
}

function clip(text: string): string {
  return text.length > 160 ? `${text.slice(0, 157)}...` : text;
}

async function call(path: string, init: { method: string; body?: unknown }): Promise<Json | null> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method: init.method,
      headers: { authorization: `Bearer ${token()}`, "content-type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    throw timedOut
      ? new CrmError("temporary", "timeout", "CRM didn't answer within 8 s")
      : new CrmError("temporary", "network", "Couldn't reach the CRM");
  }
  const body = (await res.json().catch(() => null)) as Json | null;
  if (res.ok) return body;
  const message = typeof body?.message === "string" ? clip(body.message) : `HTTP ${res.status}`;
  if (res.status === 401 || res.status === 403) throw new CrmError("auth", String(res.status), "CRM refused the access key");
  if (res.status === 429 || res.status >= 500) throw new CrmError("temporary", String(res.status), message);
  throw new CrmError("permanent", String(res.status), message);
}

function firstResult(body: Json | null): { id: string; created: boolean } {
  const errors = Array.isArray(body?.errors) ? (body.errors as Json[]) : [];
  if (errors.length) {
    const m = typeof errors[0].message === "string" ? clip(errors[0].message) : "The CRM rejected the record";
    throw new CrmError("permanent", "400", m);
  }
  const results = Array.isArray(body?.results) ? (body.results as Json[]) : [];
  const r = results[0];
  if (!r || typeof r.id !== "string") throw new CrmError("temporary", "502", "The CRM answered without a record id");
  return { id: r.id, created: r.new === true };
}

// Custom properties the keys need. Checked once per server start (GET, create on 404).
const PROPERTIES = [
  { object: "contacts", name: "app_customer_id", label: "App customer ID", groupName: "contactinformation", unique: false },
  { object: "deals", name: "app_order_id", label: "App order ID", groupName: "dealinformation", unique: true },
] as const;

const g = globalThis as unknown as { __orderSyncHubspotReady?: Promise<void> };

async function ensureProperties(): Promise<void> {
  if (!g.__orderSyncHubspotReady) {
    g.__orderSyncHubspotReady = (async () => {
      for (const p of PROPERTIES) {
        try {
          await call(`/crm/v3/properties/${p.object}/${p.name}`, { method: "GET" });
        } catch (err) {
          if (!(err instanceof CrmError && err.code === "404")) throw err;
          await call(`/crm/v3/properties/${p.object}`, {
            method: "POST",
            body: {
              name: p.name,
              label: p.label,
              type: "string",
              fieldType: "text",
              groupName: p.groupName,
              ...(p.unique ? { hasUniqueValue: true } : {}),
            },
          });
        }
      }
    })().catch((err) => {
      g.__orderSyncHubspotReady = undefined; // try again on the next write
      throw err;
    });
  }
  return g.__orderSyncHubspotReady;
}

function props(input: object): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(input)) if (typeof v === "string" && v !== "") out[k] = v;
  return out;
}

async function upsertContactFallback(input: ContactInput): Promise<UpsertResult> {
  // Read by email first, then create or update (used if batch upsert by email is refused).
  try {
    const found = await call(`/crm/v3/objects/contacts/${encodeURIComponent(input.email)}?idProperty=email`, { method: "GET" });
    const id = typeof found?.id === "string" ? found.id : "";
    if (!id) throw new CrmError("temporary", "502", "The CRM answered without a record id");
    await call(`/crm/v3/objects/contacts/${id}`, { method: "PATCH", body: { properties: props(input) } });
    return { id, created: false };
  } catch (err) {
    if (!(err instanceof CrmError && err.code === "404")) throw err;
  }
  const made = await call(`/crm/v3/objects/contacts`, { method: "POST", body: { properties: props(input) } });
  if (typeof made?.id !== "string") throw new CrmError("temporary", "502", "The CRM answered without a record id");
  return { id: made.id, created: true };
}

async function search(object: "contacts" | "deals", key: string, properties: string[]): Promise<Json[]> {
  const body = await call(`/crm/v3/objects/${object}/search`, {
    method: "POST",
    body: {
      filterGroups: [{ filters: [{ propertyName: key, operator: "HAS_PROPERTY" }] }],
      properties,
      sorts: [{ propertyName: "createdate", direction: "ASCENDING" }],
      limit: 100,
    },
  });
  return Array.isArray(body?.results) ? (body.results as Json[]) : [];
}

function p(r: Json, name: string): string {
  const all = (r.properties ?? {}) as Record<string, unknown>;
  const v = all[name];
  return typeof v === "string" ? v : "";
}

export const hubspotAdapter: CrmAdapter = {
  mode: "hubspot",

  async upsertContact(input) {
    await ensureProperties();
    try {
      const body = await call(`/crm/v3/objects/contacts/batch/upsert`, {
        method: "POST",
        body: { inputs: [{ idProperty: "email", id: input.email, properties: props(input) }] },
      });
      return firstResult(body);
    } catch (err) {
      if (err instanceof CrmError && err.kind === "permanent") return upsertContactFallback(input);
      throw err;
    }
  },

  async upsertDeal(input: DealInput) {
    await ensureProperties();
    const body = await call(`/crm/v3/objects/deals/batch/upsert`, {
      method: "POST",
      body: {
        inputs: [{ idProperty: "app_order_id", id: input.app_order_id, properties: { ...props(input), pipeline: "default" } }],
      },
    });
    return firstResult(body);
  },

  async associate(dealId, contactId) {
    await call(`/crm/v4/objects/deals/${dealId}/associations/default/contacts/${contactId}`, { method: "PUT" });
  },

  async listContacts(): Promise<CrmContact[]> {
    const rows = await search("contacts", "app_customer_id", [
      "firstname",
      "lastname",
      "email",
      "company",
      "app_customer_id",
      "hs_object_source",
    ]);
    return rows.map((r) => ({
      id: String(r.id),
      name: `${p(r, "firstname")} ${p(r, "lastname")}`.trim(),
      email: p(r, "email"),
      company: p(r, "company"),
      customerId: p(r, "app_customer_id"),
      createdBy: p(r, "hs_object_source") === "CRM_UI" ? "Entered by hand" : "Sync",
    }));
  },

  async listDeals(): Promise<CrmDeal[]> {
    const rows = await search("deals", "app_order_id", ["dealname", "amount", "dealstage", "app_order_id"]);
    const contactOf = new Map<string, string>();
    if (rows.length) {
      try {
        const assoc = await call(`/crm/v4/associations/deals/contacts/batch/read`, {
          method: "POST",
          body: { inputs: rows.map((r) => ({ id: String(r.id) })) },
        });
        const links = Array.isArray(assoc?.results) ? (assoc.results as Json[]) : [];
        const contactIds = new Set<string>();
        const dealToContact = new Map<string, string>();
        for (const l of links) {
          const from = String((l.from as Json | undefined)?.id ?? "");
          const to = Array.isArray(l.to) ? (l.to as Json[]) : [];
          const cid = to[0]?.toObjectId;
          if (from && cid !== undefined) {
            dealToContact.set(from, String(cid));
            contactIds.add(String(cid));
          }
        }
        if (contactIds.size) {
          const read = await call(`/crm/v3/objects/contacts/batch/read`, {
            method: "POST",
            body: { properties: ["firstname", "lastname", "email"], inputs: [...contactIds].map((id) => ({ id })) },
          });
          const names = new Map<string, string>();
          for (const c of Array.isArray(read?.results) ? (read.results as Json[]) : []) {
            names.set(String(c.id), `${p(c, "firstname")} ${p(c, "lastname")}`.trim() || p(c, "email"));
          }
          for (const [deal, cid] of dealToContact) contactOf.set(deal, names.get(cid) ?? "");
        }
      } catch {
        // The contact column stays empty if the link lookup is refused; the deals still show.
      }
    }
    return rows.map((r) => ({
      id: String(r.id),
      dealname: p(r, "dealname"),
      orderId: p(r, "app_order_id"),
      amount: p(r, "amount"),
      stage: STAGE_LABEL[p(r, "dealstage")] ?? p(r, "dealstage"),
      contact: contactOf.get(String(r.id)) ?? "",
    }));
  },
};
